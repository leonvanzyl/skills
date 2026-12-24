"""The fresh-eyes QC review's scans (pipeline.md 6b): an agent can't watch video, so this measures each finished short
(its final file, its stems and its cut against the source) faster than real time and points the reviewer at what to
look at and listen to. About a minute for four shorts on the reference machine; it never changes anything.

  $PY scripts/review/qc.py s1 [s2 ...] [--work W] [--out DIR] [--final s1=<mp4>] [--cut <cut.json>] [--no-asr]
A file whose frame count differs from cut.json's END was rendered from another cut: pass that cut with --cut (or re-run
finish.sh first), or every time is off.
Reads from W (default: cwd): cut.json, shorts.json, project.json, line_align.json, clean48.wav, <sk>/final_video.mp4,
<sk>/stems/*.wav, <sk>/mix.wav, <sk>/captions.json, <sk>/sfx_log.json. Writes only into DIR (default W/review):
  <sk>/qc.txt        read first: FLAGS (each with what to look at), DISMISSED leads, the facts, the second transcript
  <sk>/qc.json       every number
  <sk>/edges_N.png   every run edge (0.3 s before .. 0.4 s after, the cut frame and its neighbours), the cover, the END
  <sk>/picture.png   two frames either side of every picture flag
  <sk>/audio_N.png   waveform + spectrogram of every audio flag (voice stem: joins red; SOURCE: the audio's bounds gold)
  <sk>/sfx.png       the frames under sounds that play over a still picture
Checks (thresholds tuned on the Ollama + Qwen 4 shorts, 2026-12-08):
  file     1080x1920, 60 fps, frames = END, AAC 48 kHz stereo, lengths, -14 LUFS / true peak, final audio vs mix.wav lag,
           a music stem that isn't silent (no music unless Leon asked)
  plan     runs <= 8.2 s, never the same layout twice in a row, all three layouts, hook split, outro fc
  picture  per-frame luma (NVDEC at 144x256): a hard cut INTO a bright frame (mean luma +60 to >= 130), WHITE (>= 200 for
           >= 0.5 s), FLASH (1-2 frames unlike both neighbours that match each other), a POP at a cut (the last frame
           before it or the first after it jumps 3x the motion around it: a camera frame from elsewhere, a graphic whose
           frame 0 isn't its landing state), SINGLE in a full visual (one frame between two still frames), the cover on frame 1
  voice    clicks in stems/voice.wav ALONE (so an SFX key can't pass for a mouth click): >3 kHz 2 ms energy 30 dB over a
           0.3 s median, at most 8 ms wide (wider bursts are sibilance), in a gap / at a word edge / in a non-sibilant word;
           digital silence our cut made (the source's own gate silence is by design)
  edges    every piece against the SOURCE (clean48.wav): a word's hiss (>4 kHz, contiguous with the word) of which the tail
           fade kept under half (a word-final s / ce cut off), energy as loud as the word right before the audio starts
           (a clipped first word), a line that ends mid-clause with no continuation
  words    a CrisperWhisper pass of the voice stem (verbatim, line by line), diffed against the plan's words;
           double words and n-grams repeated across a join; every lead re-transcribed ALONE (2.4 s) before it counts;
           captions vs the plan, caption flashes (< 0.1 s), frame 0 clean
  sfx      every sound against the picture under it (nothing changes: a sound over a still frame), samples per type,
           density, accent spacing
"""
import difflib, glob, json, os, re, site, subprocess, sys
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import soundfile as sf
from scipy.ndimage import maximum_filter, median_filter
from scipy.signal import butter, resample_poly, sosfiltfilt

FPS, SR, TW, TH = 60, 48000, 144, 256          # scan thumbs: 1080x1920 / 7.5
SY = TH / 1920                                   # canvas y -> thumb y
args = sys.argv[1:]


def opt(k, d=None):
    if k in args:
        i = args.index(k); v = args[i + 1]; del args[i:i + 2]; return v
    return d


W = os.path.abspath(opt('--work', '.'))
OUT = os.path.abspath(opt('--out', os.path.join(W, 'review')))
FINALS = {}
while '--final' in args:
    k, v = opt('--final').split('=', 1); FINALS[k] = v
CUTF = opt('--cut', 'cut.json')                 # the cut the final was rendered from (a later re-cut moves every time)
NO_WH = '--no-asr' in args
args = [x for x in args if x != '--no-asr']
J = lambda p: json.load(open(os.path.join(W, p), encoding='utf-8'))
CUT, PLAN, PROJ = J(CUTF), J('shorts.json'), J('project.json')
ALIGN = J('line_align.json') if os.path.exists(os.path.join(W, 'line_align.json')) else {}
SKS = args or list(CUT)
HF_CHARS = set('stczxfkpj')
SIB = re.compile(r"(s|ce|se|x|z|ze|sh|ch|ss|'s)$")
dbs = lambda e: 10 * np.log10(np.maximum(e, 1e-14))


# ---------------------------------------------------------------- helpers
def mono(p):
    x, sr = sf.read(p, dtype='float32', always_2d=True)
    return x.mean(1), sr


def run_at(c, t):
    for r in c['runs']:
        if r['T0'] - 1e-6 <= t < r['T1']:
            return r
    return c['runs'][-1]


def where(c, t):
    r = run_at(c, t)
    return f"run {r['i']} {r['layout']} +{t - r['T0']:.2f}/-{r['T1'] - t:.2f}"


def fades(c):
    """the tail fade cut2.py gave each piece (not stored in cut.json; same rules as its render loop)"""
    if all('tail' in p for p in c['pieces']): return [max(0.012, p['tail']) for p in c['pieces']]   # cut2.py stores its tails now
    tl, M, out = c['pieces'], {m['id']: m for m in c['lines']}, []
    for k, p in enumerate(tl):
        nxt = tl[k + 1] if k + 1 < len(tl) else None
        f = 0.17 if nxt is None else max(0.012, min(0.17, nxt['T_fl'] - p['T_end']))
        if nxt is not None and (nxt['contig'] or not nxt['first'] or M[nxt['line']].get('same_block')) \
                and nxt['T_on'] - p['T_end'] < 0.02:
            f = 0.012
        m = M[p['line']]
        if p['last'] and m.get('ns') is not None and m['ns'] >= p['src1'] - 0.005:
            f = min(f, max(0.012, m['ns'] - p['src1']))
        out.append(f)
    return out


# ---------------------------------------------------------------- picture
def frame_scan(video):
    """-> gray uint8 (N, TH, TW): NVDEC, the CPU if that yields nothing"""
    for hw in (True, False):
        vf = f'scale_cuda={TW}:{TH},hwdownload,format=nv12,format=rgb24' if hw else f'scale={TW}:{TH}:flags=area'
        cmd = ['ffmpeg', '-v', 'error'] + (['-hwaccel', 'cuda', '-hwaccel_output_format', 'cuda'] if hw else []) + \
              ['-i', video, '-vf', vf, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']
        p = subprocess.Popen(cmd, stdout=subprocess.PIPE)
        fs, out = TW * TH * 3, []
        coef = np.array([0.2126, 0.7152, 0.0722], np.float32)
        while True:
            buf = p.stdout.read(fs * 120)
            if not buf:
                break
            k = len(buf) // fs
            rgb = np.frombuffer(buf[:k * fs], np.uint8).reshape(k, TH, TW, 3)
            out.append(np.clip(rgb.astype(np.float32) @ coef + 0.5, 0, 255).astype(np.uint8))
        p.wait()
        if out:
            return np.concatenate(out)
    raise RuntimeError('could not decode ' + video)


def picture(c, g):
    n = len(g); y = g.reshape(n, -1).mean(1)
    d1 = np.zeros(n, np.float32)
    for i in range(1, n, 400):
        j = min(n, i + 400)
        d1[i:j] = np.abs(g[i:j].astype(np.int16) - g[i - 1:j - 1]).mean((1, 2))
    ev = {'jumps': [], 'white': [], 'flashes': [], 'pops': [], 'singles': []}
    for k in np.where(np.abs(np.diff(y)) >= 60)[0]:
        t = (k + 1) / FPS
        ev['jumps'].append(dict(t=round(t, 3), frm=int(k + 1), frm_luma=round(float(y[k]), 1),
                                to_luma=round(float(y[k + 1]), 1), into_bright=bool(y[k + 1] >= 130 and y[k + 1] > y[k]),
                                where=where(c, t)))
    hi, k = y >= 200, 0
    while k < n:
        if hi[k]:
            j = k
            while j < n and hi[j]:
                j += 1
            if (j - k) / FPS >= 0.5:
                ev['white'].append(dict(t0=round(k / FPS, 2), t1=round(j / FPS, 2), mean=round(float(y[k:j].mean()), 1),
                                        where=where(c, k / FPS)))
            k = j
        else:
            k += 1
    for kk in (1, 2):
        for t in range(1, n - kk - 1):
            a, b = d1[t], d1[t + kk]
            if a < 12 or b < 12:
                continue
            ref = np.abs(g[t - 1].astype(np.int16) - g[t + kk]).mean()
            if ref <= 0.35 * min(a, b):
                ev['flashes'].append(dict(t=round(t / FPS, 3), frm=t, frames=kk, d_in=round(float(a), 1),
                                          d_out=round(float(b), 1), d_across=round(float(ref), 1), where=where(c, t / FPS)))
    # pops at the cuts: the last frame before a cut, or the first after it, jumps 3x the motion around it
    cuts = [int(round(r['T0'] * FPS)) for r in c['runs'][1:]]
    for C in cuts:
        if C - 13 < 1 or C + 14 > n:
            continue
        for side, fr, ref in (('last frame before the cut', C - 1, d1[C - 12:C - 1]), ('first frame after the cut', C + 1, d1[C + 2:C + 13])):
            lim = max(4.0, 3 * float(np.median(ref)))
            if d1[fr] >= lim:
                ev['pops'].append(dict(t=round(fr / FPS, 3), frm=int(fr), side=side, d=round(float(d1[fr]), 1),
                                       typical=round(float(np.median(ref)), 1), where=where(c, fr / FPS)))
    # singles inside full visuals (graphics hold still; the camera moves all the time, so it's left out)
    for t in range(2, n - 2):
        if run_at(c, t / FPS)['layout'] == 'fv' and min(abs(t - C) for C in cuts or [-99]) > 2 and \
                d1[t] >= 4 and d1[t + 1] >= 4 and d1[t - 1] < 1.5 and d1[t + 2] < 1.5:
            ev['singles'].append(dict(t=round(t / FPS, 3), frm=t, d_in=round(float(d1[t]), 1),
                                      d_out=round(float(d1[t + 1]), 1), where=where(c, t / FPS)))
    y0, y1 = int(262 * SY), int(603 * SY)                 # the cover band: frame 1 must have lost the cover
    cover = float(np.abs(g[0, y0:y1].astype(np.int16) - g[1, y0:y1]).mean()) if n > 1 else 0.0
    return ev, round(cover, 1)


def changed_px(c, g, t0, t1):
    """max per-frame count of thumb pixels changing by >= 24 in the region a graphic or the CTA can land something in
    (no caption band, no camera); a 1 px = 7.5 canvas px square"""
    r = run_at(c, (t0 + t1) / 2)
    ya, yb = {'split': (40, 900), 'fv': (0, 1230), 'fc': (1300, 1640)}.get(r['layout'], (0, 1920))
    ya, yb = int(ya * SY), int(yb * SY)
    f0, f1 = max(1, int(t0 * FPS)), min(len(g) - 1, int(np.ceil(t1 * FPS)))
    if f1 <= f0:
        return 0
    seg = g[f0 - 1:f1 + 1, ya:yb].astype(np.int16)
    return int((np.abs(np.diff(seg, axis=0)) >= 24).sum((1, 2)).max())


# ---------------------------------------------------------------- audio
def voice_scan(c, v, X):
    words = c['words']
    ws, we = np.array([w['s'] for w in words]), np.array([w['e'] for w in words])
    joins = sorted({round(p['T_in'], 3) for p in c['pieces'][1:]})
    hp = sosfiltfilt(butter(4, 3000, 'highpass', fs=SR, output='sos'), v)
    fl = int(SR * 0.002); nf = len(hp) // fl
    e = dbs((hp[:nf * fl].reshape(nf, fl) ** 2).mean(1))
    med = median_filter(e, size=151, mode='nearest'); exc = e - med
    hits, last = [], -1
    for k in np.where((exc >= 30) & (e >= -75) & (e == maximum_filter(e, size=11)))[0]:
        t = (k + 0.5) * fl / SR
        lo = hi = k
        while lo > 0 and e[lo - 1] >= e[k] - 10:
            lo -= 1
        while hi < nf - 1 and e[hi + 1] >= e[k] - 10:
            hi += 1
        width = (hi - lo + 1) * 2
        if width > 8 or t - last < 0.03:              # wider bursts are sibilance or breath; one event = one hit
            continue
        last = t
        i_in = np.where((ws - 0.02 <= t) & (t <= we + 0.02))[0]
        pi = int(np.searchsorted(ws, t)) - 1
        d_edge = min([abs(t - ws[j]) for j in (pi, pi + 1) if 0 <= j < len(words)] +
                     [abs(t - we[j]) for j in (pi, pi + 1) if 0 <= j < len(words)] + [9])
        wt = words[i_in[0]]['w'].lower() if len(i_in) else ''
        cls = 'edge' if d_edge <= 0.06 else ('gap' if not len(i_in) else ('word-hf' if set(wt) & HF_CHARS else 'word'))
        jn = min(joins, key=lambda j: abs(j - t)) if joins else 99
        hits.append(dict(t=round(t, 3), excess=round(float(exc[k]), 1), hf=round(float(e[k]), 1), width_ms=int(width),
                         cls=cls, word=wt, d_edge=round(float(d_edge), 3), d_join=round(abs(jn - t), 3),
                         context=' '.join(w['w'] for w in words[max(0, pi - 2):pi + 3]), where=where(c, t)))
    # digital silence inside speech that the SOURCE doesn't have (a hole the cut made; a gated chain's pauses are by design)
    src_db = lambda ts: float(dbs(np.mean(X[max(0, int(ts * SR) - 240):int(ts * SR) + 240] ** 2)))
    v10 = dbs((v[:len(v) // 480 * 480].reshape(-1, 480) ** 2).mean(1)); quiet = v10 < -90; sil, k = [], 0
    pcs = list(zip(c['pieces'], fades(c)))
    while k < len(v10):
        if quiet[k]:
            j = k
            while j < len(v10) and quiet[j]:
                j += 1
            a0, b0 = k * 0.01, j * 0.01
            pi, ni = int(np.searchsorted(we, a0)) - 1, int(np.searchsorted(ws, b0))
            inside = bool(np.any((ws < b0) & (we > a0)))
            tight = 0 <= pi < len(words) and ni < len(words) and ws[ni] - we[pi] < 0.25
            if j - k >= 2 and (inside or tight):
                tm = (a0 + b0) / 2
                cov = [(p, f) for p, f in pcs if p['T_in'] <= tm <= p['T_end'] + f]
                if cov:
                    src = src_db(tm - (cov[0][0]['T_end'] - cov[0][0]['src1']))
                else:                                   # between two pieces: the source on both sides of the gap
                    pb = [(p, f) for p, f in pcs if p['T_end'] + f < tm]; pa = [p for p, f in pcs if p['T_in'] > tm]
                    src = max(src_db(pb[-1][0]['src1'] + pb[-1][1]) if pb else -140, src_db(pa[0]['a_in']) if pa else -140)
                if src > -80:
                    sil.append(dict(t0=round(a0, 2), t1=round(b0, 2), ms=round((b0 - a0) * 1000), in_word=inside,
                                    source_db=round(src, 1), context=' '.join(w['w'] for w in words[max(0, pi - 2):ni + 2])))
            k = j
        else:
            k += 1
    return hits, sil


def edge_scan(sk, c, X):
    """every piece's audio bounds against the source: what the fades and onsets cut off"""
    g = 10 ** (c['gain_db'] / 20); hp = butter(4, 4000, 'highpass', fs=SR, output='sos')
    out, M = [], {m['id']: m for m in c['lines']}
    for p, f in zip(c['pieces'], fades(c)):
        m = M[p['line']]; lw = m['words']
        s0 = max(0, int((p['src0'] - 0.6) * SR)); seg = X[s0:int((p['src1'] + 0.6) * SR)] * g
        n5 = len(seg) // 240 * 240
        hf = dbs((sosfiltfilt(hp, seg)[:n5].reshape(-1, 240) ** 2).mean(1))        # 5 ms frames
        bb = dbs((seg[:n5].reshape(-1, 240) ** 2).mean(1))
        tt = s0 / SR + (np.arange(len(hf)) + 0.5) * 0.005
        thr = max(-60.0, float(np.percentile(hf, 10)) + 10); floor_bb = float(np.percentile(bb, 10))
        # tail: the hiss contiguous with the last word after src1 (one 5 ms dip allowed), and how much of it the fade kept
        later = [w['s'] for w in lw if w['s'] > p['src1'] + 0.01]
        nxt = min(later) if later else (m.get('ns') if p['last'] else None)
        lim = min(p['src1'] + 0.3, (nxt - 0.01) if nxt else 9e9)
        idx = np.where((tt >= p['src1']) & (tt < lim))[0]
        run, dip = [], 0
        for i in idx:
            if hf[i] > thr:
                run.append(i); dip = 0
            elif dip == 0 and run:
                dip = 1
            else:
                break
        lastw = [w for w in lw if w['s'] < p['src1']]
        wpk = float(hf[(tt >= (lastw[-1]['s'] if lastw else p['src0'])) & (tt < p['src1'])].max()) if lastw else -140
        tail_ms, kept = 0, 1.0
        if run and hf[run[0]] > wpk - 30:
            tr = tt[run]; env2 = np.where(tr < p['src1'] + f, np.cos(np.pi / 2 * np.clip((tr - p['src1']) / f, 0, 1)) ** 2, 0.0)
            pw = 10 ** (hf[run] / 10); tail_ms = len(run) * 5; kept = float((pw * env2).sum() / pw.sum())
        # head: energy as loud as the word itself right before the audio starts (the last 10 ms)
        pre = (tt >= p['a_in'] - 0.01) & (tt < p['a_in']); post = (tt >= p['a_in']) & (tt < p['a_in'] + 0.12)
        pre_bb, post_bb = float(bb[pre].max()), float(bb[post].max())
        pre_hf, post_hf = float(hf[pre].max()), float(hf[post].max())
        clipped = (pre_bb >= post_bb - 20 and pre_bb > floor_bb + 15) or (pre_hf >= post_hf - 12 and pre_hf > thr)
        if p['contig']:          # connected speech is cut at the dip, so energy before it is the norm; the fault is a
            clipped = p['a_in'] < p['src0'] - 0.005      # lead-in that reaches back into the previous word
        first = [w for w in lw if w['e'] > p['src0']]
        tw = lastw[-1]['w'] if lastw else ''
        out.append(dict(line=p['line'], T_in=round(p['T_in'], 3), T_end=round(p['T_end'], 3), fade_ms=round(f * 1000),
                        src0=p['src0'], src1=p['src1'], a_in=p['a_in'], tail_word=tw,
                        sibilant=bool(SIB.search(re.sub(r"[^a-z']", '', tw.lower()))), tail_hiss_ms=tail_ms,
                        tail_kept_pct=round(kept * 100), head_word=first[0]['w'] if first else '',
                        head_pre_db=round(pre_bb - post_bb, 1), head_pre_hf_db=round(pre_hf - post_hf, 1),
                        head_clipped=bool(clipped), contig=bool(p['contig']),
                        connected=bool(nxt is not None and nxt - p['src1'] < 0.1),
                        where=where(c, p['T_end'])))
    lines, L = [], c['lines']
    for i, m in enumerate(L):
        txt = m.get('text', '').strip(); nx = L[i + 1].get('text', '').strip() if i + 1 < len(L) else ''
        if not re.search(r'[.?!]["\')]?$', txt) and not (nx[:1].islower()):
            lines.append(dict(line=m['id'], text=txt[-60:], next_line=nx[:40]))
    return out, lines


# ---------------------------------------------------------------- words
NUM = {'zero': '0', 'one': '1', 'two': '2', 'three': '3', 'four': '4', 'five': '5', 'six': '6', 'seven': '7', 'eight': '8',
       'nine': '9', 'ten': '10', 'eleven': '11', 'twelve': '12', 'fifteen': '15', 'twenty': '20', 'thirty': '30',
       'forty': '40', 'fifty': '50', 'sixty': '60', 'ninety': '90', 'hundred': '100', 'thousand': '1000'}
CONTR = {"it's": 'it is', "that's": 'that is', "we'll": 'we will', "i'll": 'i will', "you'll": 'you will', "let's": 'let us',
         "we're": 'we are', "you're": 'you are', "i'm": 'i am', "don't": 'do not', "can't": 'cannot', "there's": 'there is',
         "here's": 'here is', "what's": 'what is', "i've": 'i have', "we've": 'we have', "you've": 'you have',
         "doesn't": 'does not', "isn't": 'is not', "won't": 'will not', "didn't": 'did not', "they're": 'they are'}
FIX = {re.sub(r'[^a-z0-9]', '', k.lower()): v for k, v in (PROJ.get('asr_fixes') or {}).items()}
VERBATIM = 'Umm, so, so I- I was, like, uh, thinking... the the, you know, hmm. Okay. '


def toks(words, fix=True):
    out = []
    for i, w in enumerate(words):
        t = w['w'].lower().replace('’', "'")
        k = re.sub(r'[^a-z0-9]', '', t)
        if fix and k in FIX:
            t = FIX[k].lower()
        t = re.sub(r"[^a-z0-9'\- .$%]", '', t).replace('$', ' ').replace('%', ' percent')
        for part in re.split(r'[\s\-]+', t):
            part = part.strip(".'")
            if part:
                for q in CONTR.get(part, part).split():
                    out.append((NUM.get(q, q), i))
    return out


flat = lambda s: ''.join(t for t, _ in toks([dict(w=x) for x in s.split()]))


EAR = None


def whisper_all(sks):
    """the finished voice heard by CrisperWhisper (never plain Whisper), line by line so a long file can't invent repeats"""
    global EAR
    sys.path.insert(0, os.path.join(W, 'scripts')); from asr import Ear
    EAR, res = Ear(), {}; cut = json.load(open(os.path.join(W, 'cut.json'), encoding='utf-8'))
    for sk in sks:
        v, sr = mono(os.path.join(W, sk, 'stems', 'voice.wav')); x16 = resample_poly(v, 1, sr // 16000).astype(np.float32); ws = []
        for m in cut[sk]['lines']:
            ps = [p for p in cut[sk]['pieces'] if p['line'] == m['id']]
            ws += [dict(w=w['w'], s=w['s'], e=w['e'], p=1.0) for w in EAR.hear(x16, max(0.0, ps[0]['T_on'] - 0.1), ps[-1]['T_end'] + 0.22)[1]]
        res[sk] = dict(x16=x16, verbatim=ws, plain=ws)
    return res


def recheck(x16, t, names):
    """the window [t-1.2, t+1.2] heard ALONE"""
    return [EAR.hear(x16, max(0.0, t - 1.2), t + 1.2)[0]]


def word_checks(c, wh, caps):
    pw = c['words']; joins = sorted({p['T_in'] for p in c['pieces'][1:]}); pt = toks(pw)
    names = PROJ.get('asr_prompt') or ''
    out, leads = {}, []
    for tag in ('verbatim',):
        ww = wh[tag]; wt = toks(ww)
        sm = difflib.SequenceMatcher(None, [t for t, _ in pt], [t for t, _ in wt], autojunk=False)
        for op, a0, a1, b0, b1 in sm.get_opcodes():
            if op == 'equal':
                continue
            pi = sorted({pt[k][1] for k in range(a0, a1)}); wi = sorted({wt[k][1] for k in range(b0, b1)})
            P, H = ' '.join(pw[i]['w'] for i in pi), ' '.join(ww[i]['w'] for i in wi)
            if flat(P) == flat(H):                       # 'payslips' vs 'pay slips', '5-year' vs 'five-year'
                continue
            t0 = pw[pi[0]]['s'] if pi else ww[wi[0]]['s']
            ci = pt[min(a0, len(pt) - 1)][1]
            leads.append(dict(t=round(t0, 2), kind=f'{tag} {op}', plan=P, heard=H,
                              d_join=round(min([abs(j - t0) for j in joins] or [99]), 2),
                              context=' '.join(w['w'] for w in pw[max(0, ci - 4):ci + 5])))
        out[tag] = dict(ratio=round(sm.ratio(), 4), text=' '.join(w['w'] for w in ww))
    out['plain'] = out['verbatim']; ww = wh['verbatim']
    ptt = [(t, pw[i]['s']) for t, i in pt]
    in_plan = lambda g, t0, t1: any(tuple(x for x, _ in ptt[i:i + len(g)]) == g for i in range(len(ptt))
                                    if t0 - 1.5 <= ptt[i][1] <= t1 + 1.5)        # "dash dash", "the app ... the app"
    for k in range(1, len(ww)):
        a_, b_ = (re.sub(r"[^a-z0-9']", '', ww[i]['w'].lower()) for i in (k - 1, k))
        if a_ and a_ == b_ and ww[k]['s'] - ww[k - 1]['e'] < 1.0 and not in_plan((NUM.get(a_, a_),) * 2, ww[k - 1]['s'], ww[k]['s']):
            leads.append(dict(t=ww[k - 1]['s'], kind='double word', plan='', heard=f"{ww[k - 1]['w']} {ww[k]['w']}", context=''))
    wt = [(t, ww[i]['s']) for t, i in toks(ww)]
    stop = {('of', 'the'), ('in', 'the'), ('it', 'is'), ('this', 'is'), ('we', 'can'), ('you', 'can'), ('let', 'us')}
    for j in joins:
        bef = [t for t, s in wt if j - 3 <= s < j][-6:]; aft = [t for t, s in wt if j <= s < j + 3][:6]
        pb = [t for t, s in ptt if j - 3 <= s < j]; pa = [t for t, s in ptt if j <= s < j + 3]
        grams = lambda L, n: {tuple(L[i:i + n]) for i in range(len(L) - n + 1)}
        for n in (3, 2):
            gb = grams(bef, n)
            hit = [g for g in (tuple(aft[i:i + n]) for i in range(len(aft) - n + 1))
                   if g in gb and g not in stop and not (g in grams(pb, n) and g in grams(pa, n))]   # the plan repeats it
            if hit:
                leads.append(dict(t=round(j, 2), kind=f'{n}-gram across a join', plan='', heard=' | '.join(' '.join(h) for h in hit),
                                  context=''))
                break
    # every lead re-transcribed alone: it counts only if the window alone still disagrees with the plan
    seen = {}
    for L in sorted(leads, key=lambda d: d['t']):
        key = round(L['t'], 1)
        if key not in seen:
            seen[key] = recheck(wh['x16'], L['t'], names)
        L['alone'] = seen[key]
        win = [w['w'] for w in pw if L['t'] - 1.0 <= w['s'] <= L['t'] + 1.0]
        fp = flat(' '.join(win))
        if L['kind'] in ('double word',) or 'gram' in L['kind']:
            h = re.sub(r'[^a-z0-9 ]', '', L['heard'].lower().replace('|', ' '))
            L['confirmed'] = any(h and h in re.sub(r'[^a-z0-9 ]', '', a.lower()) for a in L['alone'])
        elif L['plan']:
            L['confirmed'] = not any(flat(L['plan']) in flat(a) for a in L['alone'])
        else:                                            # an extra word heard: does the window alone hear it more often?
            L['confirmed'] = any(flat(a).count(flat(L['heard'])) > fp.count(flat(L['heard'])) for a in L['alone'])
    out['leads'] = leads
    ct = [t for t, _ in toks([dict(w=x) for ch in caps for x in ch['text'].split()], fix=False)]
    cm = difflib.SequenceMatcher(None, [t for t, _ in toks(pw, fix=False)], ct, autojunk=False)
    out['captions'] = dict(
        diffs=[dict(op=op, plan=' '.join(t for t, _ in toks(pw, fix=False)[a0:a1]), caption=' '.join(ct[b0:b1]))
               for op, a0, a1, b0, b1 in cm.get_opcodes() if op != 'equal'],
        flashes=[dict(t=round(ch['t0'], 3), ms=round((ch['t1'] - ch['t0']) * 1000), text=ch['text'])
                 for ch in caps if ch['t1'] - ch['t0'] < 0.1],
        first_t0=round(min(ch['t0'] for ch in caps), 3) if caps else None)
    return out


# ---------------------------------------------------------------- sheets
def font(n):
    from PIL import ImageFont
    for f in ('arial.ttf', 'DejaVuSans.ttf'):
        try:
            return ImageFont.truetype(f, n)
        except OSError:
            pass
    return ImageFont.load_default()


def grab(video, frames, w=135, h=240):
    """frame numbers -> {n: HxWx3}, one decode pass (select)"""
    frames = sorted({max(0, int(f)) for f in frames})
    if not frames:
        return {}
    sel = '+'.join(f'eq(n\\,{f})' for f in frames)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', video, '-vf', f"select='{sel}',scale={w}:{h}:flags=area",
                          '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True).stdout
    k = len(raw) // (w * h * 3)
    arr = np.frombuffer(raw[:k * w * h * 3], np.uint8).reshape(k, h, w, 3)
    return {f: arr[i] for i, f in enumerate(frames[:k])}


def sheet(rows, imgs, out, w=135, h=240):
    """rows: [(title, [(frame, label), ...]), ...] -> one PNG"""
    from PIL import Image, ImageDraw
    cols = max(len(r[1]) for r in rows); rh = h + 22
    im = Image.new('RGB', (cols * (w + 3), len(rows) * rh), (36, 36, 36)); d = ImageDraw.Draw(im)
    f1, f2 = font(12), font(13)
    for ri, (title, tiles) in enumerate(rows):
        y = ri * rh
        d.text((3, y + 3), title[:150], fill=(255, 215, 110), font=f2)
        for ci, (fr, lab) in enumerate(tiles):
            x = ci * (w + 3)
            if fr in imgs:
                im.paste(Image.fromarray(imgs[fr]), (x, y + 20))
            d.rectangle([x, y + 20, x + d.textlength(lab, font=f1) + 4, y + 35], fill=(0, 0, 0))
            d.text((x + 2, y + 21), lab, fill=(255, 255, 255), font=f1)
    im.save(out)


def audio_panels(items, prefix, per=9):
    """items: [(signal, t_center, label, words [(w, s, e)], red lines, gold lines)]"""
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    from scipy.signal import spectrogram
    outs = []
    for pg in range(0, len(items), per):
        ch = items[pg:pg + per]; cols = 3; rows = (len(ch) + cols - 1) // cols
        fig, ax = plt.subplots(rows * 2, cols, figsize=(cols * 6, rows * 4), gridspec_kw={'height_ratios': [1, 2] * rows})
        ax = np.atleast_2d(ax)
        for k, (sig, tcen, lab, words, reds, golds) in enumerate(ch):
            r, cc = divmod(k, cols); aw, asg = ax[r * 2, cc], ax[r * 2 + 1, cc]
            a0 = max(0.0, tcen - 0.3); x = sig[int(a0 * SR):int((tcen + 0.3) * SR)]
            if len(x) < 512:
                continue
            a1 = a0 + len(x) / SR; tt = a0 + np.arange(len(x)) / SR
            aw.plot(tt, x, lw=0.4, color='#333'); pk = max(1e-4, float(np.abs(x).max()))
            aw.set_ylim(-pk, pk); aw.set_xlim(a0, a1); aw.set_xticks([]); aw.set_yticks([])
            aw.set_title(f'{lab}  (peak {20 * np.log10(pk):.0f} dBFS)', fontsize=8)
            fq, st, S = spectrogram(x, SR, nperseg=256, noverlap=192); S = 10 * np.log10(S + 1e-14)
            asg.pcolormesh(a0 + st, fq / 1000, S, vmin=S.max() - 80, vmax=S.max(), shading='auto', cmap='magma')
            asg.set_ylim(0, 16); asg.set_xlim(a0, a1); asg.tick_params(labelsize=6)
            for v_, col, ls in [(v, 'red', '-') for v in reds] + [(v, 'gold', '--') for v in golds]:
                if a0 <= v_ <= a1:
                    aw.axvline(v_, color=col, lw=1, ls=ls); asg.axvline(v_, color=col, lw=1, ls=ls)
            for w_, s_, e_ in words:
                if e_ >= a0 and s_ <= a1:
                    asg.axvspan(max(a0, s_), min(a1, e_), ymax=0.05, color='cyan', alpha=0.5)
                    asg.text(max(a0, s_), 14.6, w_, color='white', fontsize=7, clip_on=True)
        for k in range(len(ch), rows * cols):
            r, cc = divmod(k, cols); ax[r * 2, cc].axis('off'); ax[r * 2 + 1, cc].axis('off')
        fig.tight_layout(); o = f'{prefix}_{pg // per + 1}.png'; fig.savefig(o, dpi=72); plt.close(fig); outs.append(o)
    return outs


# ---------------------------------------------------------------- the file
def probe(video):
    s = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,'
                                   'r_frame_rate,nb_frames,sample_rate,channels,duration', '-of', 'json', video],
                                  capture_output=True, text=True).stdout)['streams']
    return {x['codec_type']: x for x in s}


def final_audio(video):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', video, '-vn', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                         capture_output=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2)


def loud(x):
    import pyloudnorm as pyln
    lufs = pyln.Meter(SR).integrated_loudness(x.astype(np.float64))
    tp = 20 * np.log10(max(float(np.abs(resample_poly(x, 4, 1, axis=0)).max()), 1e-9))
    return round(float(lufs), 2), round(tp, 2)


# ---------------------------------------------------------------- one short
def review(sk, g, fa, wh, X):
    c, pl = CUT[sk], PLAN.get(sk, {})
    D = os.path.join(OUT, sk); os.makedirs(D, exist_ok=True)
    video = FINALS.get(sk) or os.path.join(W, sk, 'final_video.mp4')
    END = c['END']; R = dict(short=sk, video=video, END=round(END, 3)); flags, dismissed = [], []
    F = lambda kind, t, msg, look='': flags.append(dict(kind=kind, t=round(t, 3), msg=msg, look=look))
    # the file
    st = probe(video); vs, au = st.get('video', {}), st.get('audio', {})
    nfr = int(vs.get('nb_frames', 0)); want = int(round(END * FPS))
    R['file'] = dict(size=f"{vs.get('width')}x{vs.get('height')}", fps=vs.get('r_frame_rate'), frames=nfr, frames_END=want,
                     scanned=len(g), audio=f"{au.get('codec_name')} {au.get('sample_rate')} Hz x{au.get('channels')}",
                     v_dur=float(vs.get('duration', 0)), a_dur=float(au.get('duration', 0)))
    if (vs.get('width'), vs.get('height'), vs.get('r_frame_rate')) != (1080, 1920, '60/1'):
        F('file', 0, f"picture is {R['file']['size']} @ {vs.get('r_frame_rate')}, not 1080x1920 @ 60")
    if abs(nfr - want) > 1 or len(g) != nfr:
        F('file', END, f'{nfr} frames in the file, {len(g)} decoded, END says {want}')
    if abs(R['file']['v_dur'] - R['file']['a_dur']) > 1.5 / FPS:
        F('file', END, f"video {R['file']['v_dur']:.3f} s vs audio {R['file']['a_dur']:.3f} s")
    lufs, tp = loud(fa); R['file'].update(lufs=lufs, true_peak=tp)
    if abs(lufs + 14) > 0.5 or tp > -1.0:
        F('loudness', 0, f'final {lufs} LUFS, true peak {tp} dBTP (want -14 +-0.5, <= -1)')
    mp = os.path.join(W, sk, 'mix.wav')
    if os.path.exists(mp):
        mx, _ = sf.read(mp, dtype='float32', always_2d=True)
        a_, b_ = fa[:SR * 20, 0].astype(np.float64), mx[:SR * 20, 0].astype(np.float64); n = min(len(a_), len(b_))
        cc = np.fft.irfft(np.fft.rfft(a_[:n], 2 * n) * np.conj(np.fft.rfft(b_[:n], 2 * n)))
        lag = int(np.argmax(np.concatenate([cc[-480:], cc[:481]]))) - 480
        R['file']['lag_vs_mix_samples'] = lag
        if lag:
            F('sync', 0, f'final audio is {lag} samples ({lag / SR * 1000:.1f} ms) off mix.wav')
    stems = {}
    for nm in ('voice', 'sfx', 'riser', 'music'):
        p = os.path.join(W, sk, 'stems', nm + '.wav')
        if os.path.exists(p):
            x, _ = sf.read(p, dtype='float32', always_2d=True); pk = float(np.abs(x).max())
            stems[nm] = dict(peak_dbfs=round(20 * np.log10(max(pk, 1e-9)), 1), lufs=loud(x)[0] if pk > 1e-5 else None)
    R['stems'] = stems
    if stems.get('music', {}).get('lufs') is not None and not (pl.get('music') or {}).get('on'):
        F('music', 0, f"music stem plays ({stems['music']['lufs']} LUFS) but shorts.json has no \"music\": {{\"on\": true}}")
    # the plan
    runs = c['runs']; lay = [r['layout'] for r in runs]
    for r in runs:
        if r['T1'] - r['T0'] > 8.2:
            F('plan', r['T0'], f"run {r['i']} {r['layout']} is {r['T1'] - r['T0']:.2f} s (> ~8 s)")
    for i in range(1, len(runs)):
        if lay[i] == lay[i - 1]:
            F('plan', runs[i]['T0'], f'runs {i - 1} and {i} share the layout {lay[i]}')
    if set(lay) != {'split', 'fc', 'fv'}:
        F('plan', 0, f'layouts used: {sorted(set(lay))} (all three expected)')
    if lay[0] != 'split' or lay[-1] != 'fc':
        F('plan', 0, f'hook is {lay[0]}, outro is {lay[-1]} (split / fc expected)')
    # the picture
    ev, cover = picture(c, g); R['picture'] = ev; R['cover_frame1_diff'] = cover
    pic = []
    if cover < 3:
        F('cover', 0, f'frame 1 is nearly frame 0 in the cover band (mean |dY| {cover}): the cover outlives frame 0?', 'edges')
    for e in ev['jumps']:
        if e['into_bright']:
            F('bright', e['t'], f"hard cut into a bright frame: mean luma {e['frm_luma']} -> {e['to_luma']} ({e['where']}); "
                                f"eye strain (graphics.md, 'Large white surfaces')", 'picture'); pic.append(e['frm'])
    for e in ev['white']:
        F('white', e['t0'], f"mean luma {e['mean']} for {e['t1'] - e['t0']:.2f} s ({e['where']}): a large white surface",
          'picture'); pic.append(int(e['t0'] * FPS))
    for e in ev['flashes']:
        F('flash', e['t'], f"{e['frames']} frame(s) unlike both neighbours (in {e['d_in']} out {e['d_out']} across "
                           f"{e['d_across']}; {e['where']})", 'picture'); pic.append(e['frm'])
    for e in ev['pops']:
        F('pop', e['t'], f"the {e['side']} jumps (|dY| {e['d']} vs {e['typical']} around it; {e['where']}): a frame from "
                         f"elsewhere?", 'picture'); pic.append(e['frm'])
    for e in ev['singles']:
        F('single', e['t'], f"one frame between two still frames (in {e['d_in']} out {e['d_out']}; {e['where']})", 'picture')
        pic.append(e['frm'])
    # the voice stem
    v, _ = mono(os.path.join(W, sk, 'stems', 'voice.wav'))
    hits, sil = voice_scan(c, v, X); R['voice'] = dict(clicks=hits, digital_silence=sil)
    aud, wl = [], [(w['w'], w['s'], w['e']) for w in c['words']]
    jl = sorted({p['T_in'] for p in c['pieces'][1:]})
    for h in hits:
        near = [w['w'].lower().strip('.,?!') for w in c['words'] if abs(w['s'] - h['t']) <= 0.06 or abs(w['e'] - h['t']) <= 0.06]
        plosive = h['cls'] == 'edge' and h['excess'] < 40 and any(w[:1] in 'pbtdkgc' or w[-1:] in 'pbtdkgc' for w in near if w)
        if not plosive and (h['cls'] in ('gap', 'edge') or (h['cls'] == 'word' and h['excess'] >= 35)):
            at = 'AT A JOIN' if h['d_join'] <= 0.15 else 'inside a line (in the source)'
            F('click', h['t'], f"{h['cls']} +{h['excess']} dB, {h['width_ms']} ms, HF {h['hf']} dBFS [{h['word']}] {at} | "
                               f"{h['context']} ({h['where']})", 'audio')
            aud.append((v, h['t'], f"voice: click {h['cls']} +{h['excess']}dB @{h['t']:.2f}", wl, jl, [h['t']]))
        else:
            dismissed.append(f"{h['t']:7.2f}  click    {h['cls']} +{h['excess']} dB at '{' '.join(near) or h['word']}': "
                             f"a plosive release or fricative onset")
    for s in sil:
        if s['ms'] >= 40 or s['source_db'] > -60:
            F('silence', s['t0'], f"{s['ms']} ms of digital silence the cut made in {s['source_db']} dBFS room tone | "
                                  f"{s['context']}", 'audio')
            aud.append((v, (s['t0'] + s['t1']) / 2, f"voice: digital silence {s['ms']} ms", wl, jl, []))
        else:
            dismissed.append(f"{s['t0']:7.2f}  silence  {s['ms']} ms hole in {s['source_db']} dBFS room tone right before a "
                             f"word (masked)")
    # the cut's edges against the source
    ed, lines = edge_scan(sk, c, X); R['edges'] = ed; R['line_ends'] = lines
    LW = {m['id']: [(w['w'], w['s'], w['e']) for w in m['words']] for m in c['lines']}     # source times
    for e in ed:
        if e['tail_hiss_ms'] >= 20 and e['tail_kept_pct'] < 50:
            F('tail', e['T_end'], f"{e['line']} '{e['tail_word']}': {e['tail_hiss_ms']} ms of its hiss (>4 kHz) after the cut, "
                                  f"the {e['fade_ms']} ms fade keeps {e['tail_kept_pct']} %"
                                  f"{' (connected speech)' if e['connected'] else ''}{' SIBILANT' if e['sibilant'] else ''}", 'audio')
            aud.append((X, e['src1'], f"SOURCE {e['src1']:.2f}: tail '{e['tail_word']}' (gold: fade start / end)",
                        LW[e['line']], [], [e['src1'], e['src1'] + e['fade_ms'] / 1000]))
        elif e['tail_hiss_ms'] >= 20:
            dismissed.append(f"{e['T_end']:7.2f}  tail     '{e['tail_word']}' hiss {e['tail_hiss_ms']} ms, the {e['fade_ms']} ms "
                             f"fade keeps {e['tail_kept_pct']} %")
        if e['head_clipped']:
            F('head', e['T_in'], f"{e['line']} '{e['head_word']}': " + (
                f"connected speech, yet the audio starts {round((e['src0'] - e['a_in']) * 1000)} ms before the dip: the previous "
                f"source word leaks in" if e['contig'] else
                f"the source 10 ms before the audio starts is {e['head_pre_db']} dB / HF {e['head_pre_hf_db']} dB against "
                f"the word: a clipped onset?"), 'audio')
            aud.append((X, e['a_in'], f"SOURCE {e['a_in']:.2f}: head '{e['head_word']}' (gold: audio starts)", LW[e['line']], [],
                        [e['a_in']]))
    for L_ in lines:
        F('clause', 0, f"{L_['line']} ends mid-clause ('...{L_['text']}') and the next line doesn't carry it on: an end that "
                       f"doesn't land?")
    # the words
    caps = json.load(open(os.path.join(W, sk, 'captions.json'), encoding='utf-8'))
    if wh:
        R['words'] = wc = word_checks(c, wh, caps)
        for L_ in wc['leads']:
            msg = (f"{L_['kind']}: plan '{L_['plan']}' vs heard '{L_['heard']}'" if L_['plan'] or L_['kind'].endswith(('insert', 'replace'))
                   else f"{L_['kind']}: {L_['heard']}") + f" | alone: '{L_['alone'][0]}'"
            if L_['confirmed']:
                F('words', L_['t'], msg + (f" (join {L_['d_join']} s)" if 'd_join' in L_ else ''))
            else:
                dismissed.append(f"{L_['t']:7.2f}  words    {msg}  -> not heard alone")
        for d in wc['captions']['diffs']:
            F('caption', 0, f"caption words '{d['caption']}' vs plan '{d['plan']}' ({d['op']})")
        for d in wc['captions']['flashes']:
            F('caption', d['t'], f"caption '{d['text']}' shows for {d['ms']} ms (a flash)")
        if wc['captions']['first_t0'] is not None and wc['captions']['first_t0'] < 1 / FPS - 1e-3:
            F('caption', 0, 'a caption on frame 0 (the cover frame stays clean)')
    # the sounds against the picture
    lp = os.path.join(W, sk, 'sfx_log.json')
    log = json.load(open(lp, encoding='utf-8')) if os.path.exists(lp) else []
    for e in log:
        e['changed_px'] = changed_px(c, g, e['t'] - 0.1, e['t'] + 0.3)
    nonkey = [e for e in log if e['type'] not in ('key', 'tick')]
    still = [e for e in nonkey if e['changed_px'] < 12 and e['type'] not in ('sting', 'riser')]
    for e in still:
        F('sfx', e['t'], f"{e['type']} ({e['sound']}) with nothing landing under it ({e['changed_px']} px change, "
                         f"{where(c, e['t'])})", 'sfx')
    acc = sorted(e['t'] for e in log if e['type'] in ('chime', 'ding', 'notification', 'sting'))
    per = Counter(e['type'] for e in nonkey)
    R['sfx'] = dict(events=log, per_min=round(len(nonkey) / END * 60, 1), keys=len(log) - len(nonkey),
                    types={t: dict(n=n, samples=dict(Counter(e['sound'] for e in nonkey if e['type'] == t))) for t, n in per.items()},
                    accents_min_gap=round(float(min(np.diff(acc))), 2) if len(acc) > 1 else None)
    # sheets: the cover, every run edge, the end; the picture flags; the sounds over a still frame
    fr = lambda t: int(round(t * FPS))
    rows = [('cover: frame 0, 1, 2 / 0.25 s / 0.5 s / 1 s', [(0, 'f0'), (1, 'f1'), (2, 'f2'), (15, '0.25'), (30, '0.50'), (60, '1.00')])]
    for r in runs[1:]:
        T = fr(r['T0'])
        rows.append((f"run {r['i'] - 1} {runs[r['i'] - 1]['layout']} -> run {r['i']} {r['layout']} at {r['T0']:.3f} s",
                     [(T - 18, '-0.30'), (T - 2, '-2f'), (T - 1, '-1f'), (T, 'CUT'), (T + 1, '+1f'), (T + 2, '+2f'),
                      (T + 9, '+0.15'), (T + 24, '+0.40')]))
    E_, O_ = nfr - 1, fr(runs[-1]['T0'])
    rows.append((f'the end: the CTA (outro from {runs[-1]["T0"]:.2f} s) to the last frame',
                 [(O_ + 30, 'out+0.5'), (O_ + 90, 'out+1.5'), (E_ - 120, '-2.0'), (E_ - 30, '-0.5'), (E_ - 2, '-2f'), (E_, 'last')]))
    prow = [(f'{f / FPS:.3f} s', [(f + k, f'{k:+d}f' if k else f'{f / FPS:.2f}') for k in (-2, -1, 0, 1, 2)]) for f in sorted(set(pic))]
    srow = [(f"{e['type']} {e['sound']} at {e['t']:.2f}", [(fr(e['t']) + k, f'{k / FPS:+.2f}') for k in (-9, 0, 9, 18)]) for e in still]
    imgs = grab(video, [f for rr in rows + prow + srow for f, _ in rr[1]])
    R['sheets'] = []
    for i in range(0, len(rows), 4):
        o = os.path.join(D, f'edges_{i // 4 + 1}.png'); sheet(rows[i:i + 4], imgs, o); R['sheets'].append(o)
    for nm, rr in (('picture', prow), ('sfx', srow)):
        if rr:
            o = os.path.join(D, f'{nm}.png'); sheet(rr[:12], imgs, o); R['sheets'].append(o)
    R['audio_sheets'] = audio_panels(aud, os.path.join(D, 'audio')) if aud else []
    R['flags'] = sorted(flags, key=lambda f: f['t']); R['dismissed'] = dismissed
    json.dump(R, open(os.path.join(D, 'qc.json'), 'w', encoding='utf-8'), indent=1, default=float, ensure_ascii=False)
    # the summary
    L = [f"QC {sk} '{pl.get('title', '')}'  END {END:.3f} s  {video}",
         f"file: {R['file']['size']} {R['file']['fps']} {nfr}/{want} frames, {R['file']['audio']}, {lufs} LUFS, "
         f"TP {tp} dBTP, lag vs mix {R['file'].get('lag_vs_mix_samples')}",
         'stems: ' + ', '.join(f"{k} {v_['lufs']} LUFS / {v_['peak_dbfs']} dBFS" for k, v_ in stems.items()),
         f"sfx: {R['sfx']['per_min']}/min without keys ({R['sfx']['keys']} keys); " +
         '; '.join(f"{t} {d['n']} from {len(d['samples'])} sample(s)" for t, d in R['sfx']['types'].items()),
         f"picture: {len(ev['jumps'])} luma jumps ({sum(e['into_bright'] for e in ev['jumps'])} into bright), "
         f"{len(ev['white'])} white runs, {len(ev['flashes'])} flashes, {len(ev['pops'])} pops at cuts, "
         f"{len(ev['singles'])} singles; cover frame0->1 diff {cover}",
         f"voice: {len(hits)} narrow HF hits {dict(Counter(h['cls'] for h in hits))}, {len(sil)} cut-made silences; "
         f"edges: {len(ed)} pieces",
         '', f'FLAGS ({len(flags)}): look at each, then call it real or a false alarm']
    L += [f"  {f['t']:7.2f}  {f['kind']:8s} {f['msg']}" + (f"  -> {f['look']}" if f['look'] else '') for f in R['flags']]
    L += ['', f'DISMISSED by the scan ({len(dismissed)}; skim them):'] + ['  ' + d for d in dismissed]
    L += ['', 'sheets: ' + ', '.join(os.path.basename(p) for p in R['sheets'] + R['audio_sheets'])]
    if wh:
        L += ['', 'SECOND TRANSCRIPT (plain; read it top to bottom as a stranger: the story test):',
              '  ' + R['words']['plain']['text'], '', 'VERBATIM PASS:', '  ' + R['words']['verbatim']['text']]
    open(os.path.join(D, 'qc.txt'), 'w', encoding='utf-8').write('\n'.join(L) + '\n')
    return L


def main():
    import time
    t0 = time.time(); os.makedirs(OUT, exist_ok=True)
    with ThreadPoolExecutor(8) as ex:
        vids = {sk: FINALS.get(sk) or os.path.join(W, sk, 'final_video.mp4') for sk in SKS}
        fg = {sk: ex.submit(frame_scan, vids[sk]) for sk in SKS}
        fa = {sk: ex.submit(final_audio, vids[sk]) for sk in SKS}
        fx = ex.submit(lambda: mono(os.path.join(W, 'clean48.wav'))[0])
        wh = {} if NO_WH else whisper_all(SKS)
        print(f'[{time.time() - t0:.0f}s] ' + ('words done' if wh else 'no word pass'), flush=True)
        X = fx.result()
        for sk in SKS:
            L = review(sk, fg[sk].result(), fa[sk].result(), wh.get(sk), X)
            print('\n'.join(L[:7]) + f'\n{L[7]}\n[{time.time() - t0:.0f}s] -> {os.path.join(OUT, sk, "qc.txt")}\n', flush=True)


if __name__ == '__main__':
    main()

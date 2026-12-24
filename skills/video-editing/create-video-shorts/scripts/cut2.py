"""The cut: aligned lines -> voice.wav + cut.json (runs, pieces, words). The rhythm and the edges follow davinci-resolve-pro-edit's
foundation cut (tighten / sibilant_fix / edge_guard), which Leon rates; the old 120 ms joins and fixed -35 dBFS edges made
"sentences end abruptly" and dropped quiet words (2026-12-22).
 - Levels are relative to HIS speech level, never absolute: a mic 12 dB down lost "all", "and", every soft s / ch / st.
 - A word ends where its sound ends (body OR hiss above 3.5 kHz) and then decays by itself; a line starts where its first sound starts.
 - Gaps: his own pause is kept up to MAXP; a longer one becomes SENT after . ? ! and CLAUSE elsewhere; joined lines get SENT / CLAUSE.
 - The picture cuts LEAD s before the next word and never holds into the next take's first sound; END leaves OUT s after the last word.
 - Where two lines run on in the recording, the audio plays STRAIGHT THROUGH (no fade): a fade there chopped his in-breath into silence.
 - A tail fade ends in the dip before his next breath, never half-way through it; a line that has its own in-breath keeps it when it fits.
 - "topic": true on a line (a new subject after a splice) gets TOPIC of air, or as much as its in-breath needs (<= 0.55 s): a new thought must
   never get less air than a sentence that carries on.
 - Gentle compression + a look-ahead limiter: a raw mic pushed to -14 LUFS clipped by up to 5 dB without it.
Per line in shorts.json (all optional, master seconds): "on" / "off" (start / end by hand), "gap" (at least this much before it), "topic" (a new subject starts),
"pause" (what a long pause of his inside the line is shortened to), "tail" (seconds of decay played after a hand-set "off"), "join": true (no gap at all: one sentence built from two takes; put "off" of the line before and "on" of this one INSIDE a closed p / t / k,
where both takes are silent. A join at a word edge in connected speech stutters: "So can you o- open up").
usage: python scripts/cut2.py  (CUT_OUT=<dir> writes a trial cut there and touches nothing else)     then scripts/listen.py check <sk> (a verbatim ear) - cut.sh runs both"""
import json, os, numpy as np, soundfile as sf, pyloudnorm as pyln
from scipy.signal import butter, sosfiltfilt
from scipy.ndimage import minimum_filter1d, uniform_filter1d
FPS, SR = 60, 48000
SENT, CLAUSE, MAXP, LEAD, OUT, TOPIC = 0.30, 0.22, 0.40, 0.07, 0.42, 0.45
CO = os.environ.get('CUT_OUT', '')
X, _ = sf.read('clean48.wav'); X = X.astype(np.float32); m = X.mean(1); n = len(m) // 480
lv = lambda x: 20 * np.log10(np.sqrt((x[:n * 480].reshape(n, 480) ** 2).mean(1)) + 1e-9)
hf = sosfiltfilt(butter(4, 3500, 'hp', fs=SR, output='sos'), m)
S = json.load(open('shorts.json', encoding='utf-8')); A = json.load(open('line_align.json', encoding='utf-8'))
DB, HF = lv(m), lv(hf); talk = DB[DB > np.percentile(DB[DB > -70], 60)]; G = -20.0 - float(np.median(talk)); DB = DB + G; HF = HF + G
SND = (DB > -41) | (HF > -46)                       # his voice, body or hiss, at a normalised level
I = lambda t: int(round(t * 100))
def end_of(ls, le, ns):
    """where the word that starts at ls really ends: the last sound before 90 ms of quiet, never into the next source word"""
    lim = I(ns) + 4 if ns else I(le + 0.6)
    i = max(I(ls) + 3, I(le) - 6); last = i; q = 0
    while i < min(lim, n):
        if SND[i]: last = i; q = 0
        else:
            q += 1
            if q >= 9: break
        i += 1
    if ns and i >= lim:                             # connected speech: cut at the dip between the two words
        a, b = I(le) - 3, I(ns) + 4; return (a + int(np.argmin(DB[a:b]))) / 100, True
    # a final s / ch / t can come after a short closure ("continue|s", "pat|ch"): a hiss that starts within 140 ms, lasts under 250 ms and
    # ends in quiet still belongs to the word (pro-edit's edge_guard)
    j = next((k for k in range(last + 1, min(last + 15, (I(ns) - 3) if ns else lim, n)) if HF[k] > -47 and HF[k] > DB[k] - 8), None)
    if j is not None:
        e = j; q = 0
        while e < min(j + 26, n) and q < 4: q = 0 if SND[e] else q + 1; e += 1
        if q >= 4: last = e - q - 1
    return (last + 1) / 100, False
def start_of(fs, pe):
    """where the first word's sound starts: back from its aligned start to 50 ms of quiet, never into the previous source word"""
    lo = I(pe) - 3 if pe is not None else I(fs - 0.4); i = I(fs) + 3; first = i; q = 0
    while i > lo:
        if SND[i]: first = i; q = 0
        else:
            q += 1
            if q >= 5: return first / 100, False
        i -= 1
    if pe is None: return first / 100, False
    a, b = I(pe) - 4, I(fs) + 4; return (a + int(np.argmin(DB[a:b]))) / 100, True
def breath_before(t, pe):
    """his own in-breath right before the word that starts at t: the time it starts, or None. It is soft (never speech), 60-600 ms long,
    stands alone (quiet before it) and starts after the previous source word"""
    k = I(t) - 1; a = k
    while k > a - 8 and DB[k] >= -60: k -= 1        # the word's own soft onset
    a = k
    while k > a - 18 and DB[k] < -58: k -= 1        # the dip between breath and word
    e = k
    while k > 3 and -62 <= DB[k] < -36 and e - k < 60: k -= 1
    if not 8 <= e - k < 60 or (DB[k - 3:k] > -60).any() or (pe is not None and (k + 1) / 100 < pe + 0.05): return None
    return (k + 1) / 100
def to_dip(i, q):
    """a tail of q frames from frame i, shortened to the dip before the level rises again (= his next breath starts)"""
    lo = i
    for j in range(i, i + q):
        if DB[j] < DB[lo]: lo = j
        elif DB[j] > DB[lo] + 6 and DB[j] > -62 and lo - i >= 2: return lo - i + 1
    return q
def dynamics(x):
    """2.5:1 above -20 dBFS on a 15 ms / 120 ms envelope, normalised to -14 LUFS, then a look-ahead limiter at -1.5 dBFS"""
    s = np.sqrt(uniform_filter1d((x.mean(1)) ** 2, int(.015 * SR)) + 1e-12); L = 20 * np.log10(s); x = x * 10 ** (12 / 20); L = L + 12
    red = np.minimum(0, -(L + 20) * (1 - 1 / 2.5)); red = np.where(L > -20, red, 0); red = uniform_filter1d(minimum_filter1d(red, int(.03 * SR)), int(.06 * SR)); x = x * (10 ** (red / 20))[:, None]
    for _ in range(3):
        x = x * 10 ** ((-14 - pyln.Meter(SR).integrated_loudness(x)) / 20); pk = np.abs(x).max(1); lim = 10 ** (-1.5 / 20)
        g = np.minimum(1, lim / np.maximum(pk, 1e-9)); g = uniform_filter1d(minimum_filter1d(g, int(.006 * SR)), int(.005 * SR)); x = x * g[:, None]
    return x.astype(np.float32), float(20 * np.log10(np.abs(x).max()))
res = {}
for sk, sv in S.items():
    M, P = [], []
    for L in sv['lines']:
        a = A[f'{sk}.{L["id"]}']; W, fi, li = a['words'], a['fi'], a['li']
        on, c0 = start_of(W[fi]['s'], W[fi - 1]['e'] if fi else None); te, c1 = end_of(W[li]['s'], W[li]['e'], W[li + 1]['s'] if li + 1 < len(W) else None)
        if L.get('on') is not None: on, c0 = float(L['on']), True
        if L.get('off') is not None: te, c1 = float(L['off']), True
        words = [dict(w=w['w'], s=w['s'], e=w['e']) for w in W[fi:li + 1]]; M.append(dict(L, on=on, te=te, contig=c0, tail_contig=c1, words=words, breath=None if c0 else breath_before(on, W[fi - 1]['e'] if fi else None)))
        i, cur, q = I(on), on, None                 # his own pauses inside the line
        segs = []
        while i < I(te):
            if not SND[i]: q = i if q is None else q
            elif q is not None:
                g = (i - q) / 100
                if g > MAXP:
                    pw = [w for w in words if w['s'] < q / 100]; keep = L.get('pause') or (SENT if pw and pw[-1]['w'][-1] in '.?!' else CLAUSE + 0.04)
                    segs.append((cur, q / 100, keep)); cur = i / 100
                q = None
            i += 1
        segs.append((cur, te, None))
        for j, (s0, s1, keep) in enumerate(segs): P.append(dict(line=L['id'], src0=s0, src1=s1, keep=keep, first=j == 0, last=j == len(segs) - 1, contig=c0 and j == 0, tcontig=c1 and j == len(segs) - 1))
    for k, p in enumerate(P):
        if k == 0: off = np.ceil((0.10 - p['src0']) * FPS) / FPS; gap = None
        else:
            r = P[k - 1]; nat = p['src0'] - r['src1']; txt = [x for x in M if x['id'] == r['line']][0]['words'][-1]['w']
            if r['keep']: gap = r['keep']
            elif 0 < nat <= MAXP: gap = max(nat, 0.10 if nat < 0.10 else nat)      # neighbouring lines in the recording keep his own pause
            else: gap = SENT if txt[-1] in '.?!' else CLAUSE
            if p['first']:
                y = [x for x in M if x['id'] == p['line']][0]; gap = max(gap, y.get('gap', 0))
                if y.get('topic') and nat != gap: gap = max(gap, TOPIC, min(0.55, p['src0'] - y['breath'] + 0.12) if y['breath'] else 0)
            off = round((r['src1'] + r['off'] + gap - p['src0']) * FPS) / FPS
            if p['first'] and [x for x in M if x['id'] == p['line']][0].get('join'): gap = 0.0; off = round((r['src1'] + r['off'] - p['src0']) * FPS) / FPS      # one word or phrase built from two takes
            p['solid'] = bool(abs(off - r['off']) < 1e-6 and 0 <= nat <= MAXP + 0.02)
        p.update(off=float(off), gap=gap, T_on=p['src0'] + off, T_end=p['src1'] + off, fl=p['src0'], ll=p['src1']); p['T_fl'], p['T_ll'] = p['T_on'], p['T_end']
    END = float(np.ceil((P[-1]['T_end'] + OUT) * FPS) / FPS); N = int(round(END * SR)); out = np.zeros((N, 2), np.float32)
    for k, p in enumerate(P):
        nx = P[k + 1] if k + 1 < len(P) else None; pv = P[k - 1] if k else None
        gb = p['T_on'] - (pv['T_end'] if pv else 0); ga = (nx['T_on'] if nx else END) - p['T_end']; i0, i1 = I(p['src0']), I(p['src1'])
        if p.get('solid'): lead = 0.0               # the recording runs on: this piece is played by the one before it
        else:                                       # lead-in: his in-breath if it fits, else the quiet right before the word
            q = 0
            while q < 6 and not SND[i0 - 1 - q]: q += 1
            if q: q = int(np.argmin(DB[i0 - q:i0][::-1])) + 1      # from the dip on: the word's soft onset whole, no piece of a breath before it
            lead = 0.0 if p['contig'] else min(q / 100, 0.06, gb * 0.4)
            br = [x for x in M if x['id'] == p['line']][0]['breath'] if p['first'] and pv else None
            if br is not None and p['src0'] - br + 0.02 <= gb - 0.09: lead = p['src0'] - br + 0.02
        if nx is not None and nx.get('solid'): tail = nx['src0'] - p['src1']
        else:
            q = 0
            while q < 20 and i1 + q < n and not SND[i1 + q]: q += 1
            q = to_dip(i1, q); tail = ([x for x in M if x['id'] == p['line']][0].get('tail', 0.0) if p['last'] else 0.0) if p['tcontig'] else min(q / 100, 0.20, ga * 0.7)
        p.update(a_in=p['src0'] - lead, T_in=p['T_on'] - lead, tail=tail, fade=0.0 if nx is not None and nx.get('solid') else 0.030 if p['tcontig'] else max(0.012, tail * 0.8))
    k = 0
    while k < len(P):                               # one stretch of recording per group of solid pieces
        j = k
        while j + 1 < len(P) and P[j + 1].get('solid'): j += 1
        p, z = P[k], P[j]; fi_ = 0.018 if p['contig'] else 0.030 if p['src0'] - p['a_in'] > 0.07 else 0.008; fo_ = z['fade']
        seg = X[int(round(p['a_in'] * SR)):int(round((z['src1'] + z['tail']) * SR))].copy(); e = np.ones(len(seg), np.float32); a_, b_ = int(fi_ * SR), int(fo_ * SR)
        e[:a_] *= np.linspace(0, 1, a_); e[-b_:] *= np.cos(np.linspace(0, np.pi / 2, b_)) ** 2; seg *= e[:, None]; i0 = max(0, int(round(p['T_in'] * SR))); i1 = min(N, i0 + len(seg)); out[i0:i1] += seg[:i1 - i0]; k = j + 1
    os.makedirs(os.path.join(CO, sk), exist_ok=True); lufs = pyln.Meter(SR).integrated_loudness(out); voice, pk = dynamics(out); sf.write(os.path.join(CO, sk, 'voice.wav'), voice, SR, subtype='PCM_24')
    c = [0.0]
    for k in range(1, len(P)):                      # picture cut: LEAD before the next sound, but inside the quiet of both takes
        p, r = P[k], P[k - 1]; g = p['T_on'] - r['T_end']; hold = g - min(LEAD, g / 2); i = I(r['src1']) + 2; q = 0
        while q < 60 and i + q < n and not SND[i + q]: q += 1                      # his next sound in the recording after this take
        c.append(round((r['T_end'] + max(0.0, min(hold, q / 100))) * FPS) / FPS)
    for k, p in enumerate(P): p['pic0'], p['pic1'] = c[k], (c[k + 1] if k + 1 < len(P) else END)
    TW, segs = [], []
    for x in M:
        ps = [p for p in P if p['line'] == x['id']]
        for w in x['words']:
            p = min(ps, key=lambda p: 0 if p['src0'] - 0.06 <= w['s'] <= p['src1'] + 0.02 else min(abs(p['src0'] - w['s']), abs(p['src1'] - w['s'])))
            TW.append(dict(w=w['w'], line=x['id'], s=round(max(w['s'], p['src0']) + p['off'], 3), e=round(min(w['e'], p['src1']) + p['off'], 3), src_s=w['s'])); w['T'] = TW[-1]['s']
        t0, cur = ps[0]['pic0'], x['layout']
        for sw in x.get('switches', []):
            w = min(x['words'], key=lambda w: abs(w['s'] - sw['t'])); T = round((w['T'] - 0.03) * FPS) / FPS
            T = next((q['pic0'] for q in ps[1:] if abs(q['pic0'] - T) < 0.25), T)      # a layout switch next to a take join happens ON it: else the next take's camera flashes for a few frames
            segs.append(dict(T0=t0, T1=T, layout=cur, line=x['id'])); t0, cur = T, sw['layout']
        segs.append(dict(T0=t0, T1=ps[-1]['pic1'], layout=cur, line=x['id']))
    runs = []
    for s_ in segs:
        if s_['T1'] - s_['T0'] < 1e-6: continue
        if runs and runs[-1]['layout'] == s_['layout']: runs[-1]['T1'] = s_['T1']; runs[-1]['lines'].append(s_['line'])
        else: runs.append(dict(T0=s_['T0'], T1=s_['T1'], layout=s_['layout'], lines=[s_['line']]))
    for q in P[1:]:                                 # the same for every join: none may sit 1-12 frames inside a run's edge
        for r in runs:
            for t in (r['T0'], r['T1']):
                if 1e-6 < abs(q['pic0'] - t) < 0.20: print(f"  LOOK {sk}: take join at {q['pic0']:.3f} is {abs(q['pic0'] - t) * FPS:.0f} frames from the layout cut at {t:.3f}")
    for i, r in enumerate(runs): r['i'] = i; r['dur'] = round(r['T1'] - r['T0'], 3); r['text'] = ' '.join(w['w'] for w in TW if r['T0'] - 0.03 <= w['s'] < r['T1'] - 0.03)
    res[sk] = dict(runs=runs, segs=segs, END=END, lufs_before=float(lufs), gain_db=float(-14 - lufs), peak_after=pk, lines=M, pieces=P, words=TW)
    print(f'== {sk} END={END:.2f}s  lufs {lufs:.1f} -> -14, peak {pk:.1f} dBFS')
    for r in runs: print(f"  RUN{r['i']:02d} {r['layout']:5s} {r['T0']:6.2f}-{r['T1']:6.2f} ({r['dur']:.2f}s) {r['text']}")
    for p in P: print(f"   {p['line']:4s} src {p['src0']:.2f}-{p['src1']:.2f} T {p['T_on']:.2f}-{p['T_end']:.2f} gap before {'-' if p['gap'] is None else format(p['gap'], '.2f')} tail {p['tail']:.2f}{' JOINED-START' if p['contig'] else ''}{' SOLID' if p.get('solid') else ''}{' BREATH' if p['src0'] - p['a_in'] > 0.07 else ''}{' JOINED-END' if p['tcontig'] else ''}")
json.dump(res, open(os.path.join(CO, 'cut.json'), 'w'), indent=1, default=float); print('level offset', round(G, 1), 'dB')

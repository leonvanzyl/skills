"""The verbatim listen (from davinci-resolve-pro-edit's foundation cut, which Leon rates for its clean sentences): every phrase of
the source transcribed ALONE by CrisperWhisper 2.0, which writes what was really said - [UM], [UH], [lipsmack], cut-off words
("bi-"), restarts. Never plain Whisper (Leon): it tidies those away, so a plan made on it keeps stumbles it cannot see. Run with the
CrisperWhisper env (~/.venvs/crisperwhisper or VEDIT_VENV; the model is cached, nothing is downloaded), cwd = W:
  $CW scripts/listen.py all [--jobs 2] [--resume] [--hotwords "A, B"]   phrases -> transcribe (N processes) -> fc/listing.txt: READ IT ALL
  $CW scripts/listen.py check s1 [s2 ...]                    the finished voice, line by line: what a verbatim ear hears vs the plan,
                                                             fillers, cut-off or doubled words, words missing at a cut (-> fc/check_<sk>.txt)
  $CW scripts/listen.py probe <t0> <t1> [...]                verbatim text + word times + loudness of source windows (master seconds)
fc/listing.txt: clip, master time, length, level | numbered words. fc/words.json: every word in master time."""
import difflib, json, os, re, subprocess, sys, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import vedit as V
SR, H = 16000, 160
GAP, PRE, POST, MINLEN = 0.40, 0.12, 0.20, 0.18


def level(x):
    n = len(x) // H; return 20 * np.log10(np.sqrt((x[:n * H].reshape(n, H) ** 2).mean(1)) + 1e-9)


def speech_level(db):
    """the median level of his speech (dBFS): every threshold is relative to it, never absolute (a quiet mic lost whole words)"""
    v = db[db > -70]; return float(np.median(v[v > np.percentile(v, 60)]))


def phrases():
    x = V.load_wav('clean16.wav'); db = level(x); thr = speech_level(db) - 22; on = db > thr
    segs, k, n = [], 0, len(on)
    while k < n:
        if on[k]:
            j = k
            while j < n and on[j]: j += 1
            if segs and k / 100 - segs[-1][1] < GAP: segs[-1][1] = j / 100
            else: segs.append([k / 100, j / 100])
            k = j
        else: k += 1
    joins = [i['t0'] for i in json.load(open('longform_program.json', encoding='utf-8')).get('items', [])] if os.path.exists('longform_program.json') else []
    items = []
    for s, e in [q for q in segs if q[1] - q[0] >= MINLEN]:
        a, b = max(0, s - PRE), min(n / 100, e + POST)
        items.append(dict(i=len(items), t0=round(a, 2), t1=round(b, 2)))
    os.makedirs('fc', exist_ok=True); json.dump(items, open('fc/phrases.json', 'w'))
    print(f'{len(items)} phrases, {sum(i["t1"] - i["t0"] for i in items) / 60:.1f} min of speech in {n / 6000:.1f} (threshold {thr:.0f} dBFS)'); return items


def shard(k, n, hot):
    """every n-th phrase, resumable: one JSON line per phrase is appended as it is done (a full GPU made four copies crawl unseen)"""
    x = V.load_wav('clean16.wav'); f = f'fc/seg_{k}.jsonl'; done = {i for g in os.listdir('fc') if g.endswith('.jsonl') for i in (json.loads(l)['i'] for l in open('fc/' + g, encoding='utf-8') if l.strip())}
    its = json.load(open('fc/phrases.json')); want = json.load(open('fc/first.json')) if os.path.exists('fc/first.json') else []      # optional [[t0, t1], ...]: these windows first
    its.sort(key=lambda it: (not any(a < it['t1'] and it['t0'] < b for a, b in want), it['i']))
    with open(f, 'a', encoding='utf-8') as out:
        for it in [i for i in its if i['i'] not in done][k::n]:
            a = x[int(it['t0'] * SR):int(it['t1'] * SR)]; text, ws = V.transcribe(a, hot, 'en', words=True)
            out.write(json.dumps(dict(it, text=text, rms=V.rms_db(a), words=[dict(w=w['w'], s=round(w['s'] + it['t0'], 3), e=round(w['e'] + it['t0'], 3)) for w in ws]), ensure_ascii=False) + '\n'); out.flush()


def listing():
    S = sorted({s['i']: s for f in os.listdir('fc') if f.endswith('.jsonl') for s in (json.loads(l) for l in open('fc/' + f, encoding='utf-8') if l.strip())}.values(), key=lambda s: s['i'])
    json.dump(S, open('fc/segments.json', 'w', encoding='utf-8'), ensure_ascii=False); json.dump([dict(w, clip=s['i']) for s in S for w in s['words']], open('fc/words.json', 'w', encoding='utf-8'), ensure_ascii=False)
    json.dump([dict(start=s['t0'], end=s['t1'], text=s['text'], words=[dict(w=' ' + w['w'], s=w['s'], e=w['e'], p=1.0) for w in s['words']]) for s in S if s['words']], open('transcript_full.json', 'w', encoding='utf-8'), ensure_ascii=False)
    open('fc/listing.txt', 'w', encoding='utf-8').write('\n'.join(f"{s['i']:4d} {int(s['t0'] // 60):02d}:{s['t0'] % 60:05.2f} ({s['t0']:7.2f}) {s['t1'] - s['t0']:5.2f}s {s['rms']:5.0f}dB | " + (' '.join(f"{k}:{w['w']}" for k, w in enumerate(s['words'])) or '(no speech)') for s in S))
    print(len(S), 'phrases ->', 'fc/listing.txt')


def check(sk):
    C = json.load(open('cut.json', encoding='utf-8'))[sk]; w16 = f'fc/{sk}_voice16.wav'; out = []; bad = 0
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{sk}/voice.wav', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', w16], check=True); x = V.load_wav(w16)
    for L in C['lines']:
        ps = [p for p in C['pieces'] if p['line'] == L['id']]; a, b = max(0, ps[0]['T_on'] - 0.10), ps[-1]['T_end'] + 0.22
        heard = V.transcribe(x[int(a * SR):int(b * SR)], None, 'en')[0]; want, got = [V.norm(t) for t in V.toks(L['text'])], [V.norm(t) for t in V.toks(heard)]; flags = []
        if '[' in heard: flags.append('filler / noise ' + ' '.join(re.findall(r'\[[^\]]+\]', heard)))
        if re.search(r"\w-(?=\s|$|[.,?!])", heard): flags.append('cut-off word')
        for op, i0, i1, j0, j1 in difflib.SequenceMatcher(None, want, got, autojunk=False).get_opcodes():
            if op == 'equal': continue
            p, g = ' '.join(want[i0:i1]), ' '.join(got[j0:j1])
            if difflib.SequenceMatcher(None, p.replace(' ', ''), g.replace(' ', '')).ratio() >= 0.75: continue
            flags.append(f'{"START " if i0 == 0 else "END " if i1 == len(want) else ""}plan "{p}" heard "{g}"')
        bad += bool(flags); out.append(f"{L['id']:4s} {a:6.2f}-{b:6.2f} {'OK  ' if not flags else 'LOOK'} {heard}" + (''.join('\n        -> ' + f for f in flags)))
    open(f'fc/check_{sk}.txt', 'w', encoding='utf-8').write('\n'.join(out)); print(f'== {sk}: {len(C["lines"])} lines, {bad} to look at'); print('\n'.join(out))


def serve():
    """the server behind asr.py: one JSON request per line on stdin -> '@@' + JSON on stdout"""
    cache = {}
    for l in sys.stdin:
        q = json.loads(l); x = cache.setdefault(q['wav'], None)
        if x is None: x = cache[q['wav']] = V.load_wav(q['wav'])
        a = max(0.0, q['t0']); y = x[int(a * SR):(int(q['t1'] * SR) if q['t1'] else None)]
        t, ws = V.transcribe(y, q.get('hot'), 'en', words=True)
        print('@@' + json.dumps(dict(text=t, words=[dict(w=w['w'], s=round(w['s'] + a, 3), e=round(w['e'] + a, 3)) for w in ws]), ensure_ascii=False), flush=True)


def probe(a, b):
    x = V.load_wav('clean16.wav'); y = x[int(a * SR):int(b * SR)]; t, ws = V.transcribe(y, None, 'en', words=True)
    print(f'{a:.2f}-{b:.2f} | {t}\n   ' + ' '.join(f"{w['w']}@{w['s'] + a:.2f}-{w['e'] + a:.2f}" for w in ws)); d = level(y)
    for k in range(0, len(d), 20): print(f'   {a + k / 100:.2f}', ' '.join(f'{int(v):4d}' for v in d[k:k + 20]))


if __name__ == '__main__':
    A = sys.argv[1:]; opt = lambda k, d: A[A.index(k) + 1] if k in A else d; hot = [h.strip() for h in opt('--hotwords', '').split(',') if h.strip()] or None
    if A[0] == 'all':
        t = time.time(); phrases(); n = int(opt('--jobs', 2)); [os.remove('fc/' + f) for f in os.listdir('fc') if f.endswith('.jsonl') and '--resume' not in A]
        ps = [subprocess.Popen([sys.executable, __file__, 'shard', str(k), str(n), '--hotwords', opt('--hotwords', '')]) for k in range(n)]
        if any(p.wait() for p in ps): sys.exit('a transcription process failed')
        listing(); print(f'{time.time() - t:.0f} s')
    elif A[0] == 'listing': listing()
    elif A[0] == 'serve': serve()
    elif A[0] == 'shard': shard(int(A[1]), int(A[2]), hot)
    elif A[0] == 'check': [check(s) for s in A[1:]]
    elif A[0] == 'probe': [probe(float(a), float(b)) for a, b in zip(A[1::2], A[2::2])]
    else: print(__doc__)

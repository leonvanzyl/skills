"""Tighten the verified foundation cut for pace ("fast-paced, retention is key").
fc/edl.json (verified ranges, webcam source frames) -> fc/tight.json [{seg, s, e}] in programme ORDER:
  - every range edge trimmed to the speech: PRE s before the first 10 ms window above ON_DB, POST s after the last
    (this trim can drop a soft word: run cut_check.py after, foundation-cut.md step 5);
  - every pause between two words that stays under SIL_DB for >= GAP_MIN s is cut down to ~0.18 s (KEEP_A after the word,
    KEEP_B before the next), only between words, never inside one, and never inside a word's 4 kHz+ hiss ("s", "f", "sh");
  - ORDER: the edl's chronological order, then the moves in fc/order.json (optional): [["after", x, y], ["before", x, y]]
    plays clip x right after / before clip y (a retake recorded later that belongs earlier).
  python scripts/sep/tighten.py         then sibilant_fix.py -> edge_guard.py -> tight_patch.py -> cut_check.py"""
import math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as K

FPS = K.FPS
ON_DB, SIL_DB = -42.0, -40.0
PRE, POST = 0.08, 0.14
GAP_MIN, KEEP_A, KEEP_B = 0.34, 0.08, 0.10
HF_DB, HF_LOOK = -58.0, 0.25

_, items, segs, edl = K.fc()
order = []
for r in edl:
    if r['seg'] not in order: order.append(r['seg'])
for how, x, y in K.jload('fc/order.json', []):
    order.remove(x); order.insert(order.index(y) + (1 if how == 'after' else 0), x)
by_seg = {}
for r in edl: by_seg.setdefault(r['seg'], []).append(r)

out = []; before = after = 0; cuts = hiss_guards = 0
for seg in order:
    for r in by_seg[seg]:
        it = items[seg]; wc = it['file']; R = K.rms_db(wc)
        a, b = r['start_frame'] / FPS, r['end_frame'] / FPS           # webcam source seconds
        before += b - a
        w0, w1 = int(a * 100), int(math.ceil(b * 100))
        loud = np.where(R[w0:w1] > ON_DB)[0]
        if len(loud):
            on = (w0 + loud[0]) / 100; off = (w0 + loud[-1] + 1) / 100
            a = max(a, on - PRE); b = min(b, off + POST)
        src0 = it['src_in'] / FPS
        ws = [dict(w, S=w['s'] + src0, E=w['e'] + src0) for w in segs[seg]['words']]
        ws = [w for w in ws if a - 0.02 <= w['S'] < b]
        pieces = []; cur = a
        for x, y in zip(ws, ws[1:]):
            if y['S'] - x['E'] < GAP_MIN: continue
            g0, g1 = int(math.ceil(x['E'] * 100)), int(y['S'] * 100)
            sil = R[g0:g1] < SIL_DB
            best = (0, 0); k = 0                                     # the longest silent run inside the gap
            while k < len(sil):
                if sil[k]:
                    j = k
                    while j < len(sil) and sil[j]: j += 1
                    if j - k > best[1] - best[0]: best = (k, j)
                    k = j
                else: k += 1
            rs, re_ = (g0 + best[0]) / 100, (g0 + best[1]) / 100
            HF = K.hf_db(wc); k0, k1 = int(rs * 100), int(re_ * 100)
            k = k0
            while k < min(k1, k0 + int(HF_LOOK * 100)) and HF[k] > HF_DB: k += 1      # the previous word's hiss tail
            j = k1 - 1
            while j > max(k, k1 - int(HF_LOOK * 100)) and HF[j] > HF_DB: j -= 1       # the next word's hiss onset
            if k > k0 or j < k1 - 1: hiss_guards += 1
            rs, re_ = k / 100, (j + 1) / 100
            if re_ - rs < GAP_MIN: continue
            c0 = math.ceil((rs + KEEP_A) * FPS) / FPS; c1 = math.floor((re_ - KEEP_B) * FPS) / FPS
            if c1 - c0 < 0.1: continue
            pieces.append((cur, c0)); cur = c1; cuts += 1
        pieces.append((cur, b))
        for p0, p1 in pieces:
            s, e = int(round(p0 * FPS)), int(round(p1 * FPS))
            if e - s >= 3: out.append(dict(seg=seg, s=s, e=e)); after += (e - s) / FPS
K.jsave(out, 'fc/tight.json')
print(f'{len(edl)} ranges -> {len(out)} pieces ({cuts} pauses shortened, {hiss_guards} hiss-guarded) | '
      f'{before / 60:.2f} -> {after / 60:.2f} min ({K.mmss(after)})')

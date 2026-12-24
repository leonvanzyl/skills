"""Read-only checks of fc/tight.json's edges (foundation-cut.md step 5), in programme time, the inserts included:
  LOST   words the verified edl range kept but no tight piece keeps (tighten.py's -42 dBFS trim drops soft words:
         "come in.", "Click") -> extend that edge in tight_patch.json, and keep the word out of the captions otherwise;
  CUTS   words a piece edge cuts through: more than 0.06 s of the word before a START edge, or 0.10 s after an END edge
         (Whisper pads word ends; under 0.10 s was padding in 41 of 53 hits on a reviewed cut): a verify edge that landed
         on a hallucinated or mistimed word;
  LOUD   speech still going within 120 ms beyond an edge (> -38 dBFS): a clipped tail or onset.
  python scripts/sep/cut_check.py         (after tight_patch.py; probe every hit with vedit.py probe before changing it)"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as K

FPS = K.FPS
tight, items, segs, edl = K.fc()
starts = K.piece_starts(tight); pos = {(p['seg'], p['s']): starts[k] for k, p in enumerate(tight)}
n = {'LOST': 0, 'CUTS': 0, 'LOUD': 0}
for r in edl:
    seg = r['seg']; c0 = items[seg]['src_in'] / FPS; a, b = r['start_frame'] / FPS, r['end_frame'] / FPS
    ps = [p for p in tight if p['seg'] == seg and r['start_frame'] - 25 <= p['s'] and p['e'] <= r['end_frame'] + 25]
    if not ps: print('  no tight piece for clip', seg, 'range', r['start_frame'], r['end_frame']); continue
    for w in segs[seg]['words']:
        s, e = w['s'] + c0, w['e'] + c0; mid = (s + e) / 2
        if not (a - 0.02 <= mid < b + 0.06) or any(p['s'] / FPS - 0.02 <= mid < p['e'] / FPS + 0.06 for p in ps): continue
        near = min(ps, key=lambda p: min(abs(p['s'] / FPS - mid), abs(p['e'] / FPS - mid)))
        at_start = abs(near['s'] / FPS - mid) < abs(near['e'] / FPS - mid)
        t = pos[(near['seg'], near['s'])] + (0 if at_start else (near['e'] - near['s']) / FPS)
        print(f"{K.mmss(t)} LOST clip {seg:4d} {'START' if at_start else 'END  '} '{w['w']}' word {s - c0:.2f}-{e - c0:.2f}s  "
              f"piece {near['s'] / FPS - c0:.2f}-{near['e'] / FPS - c0:.2f}s"); n['LOST'] += 1
for k, p in enumerate(tight):
    it = items[p['seg']]; c0 = it['src_in'] / FPS; a, b = p['s'] / FPS, p['e'] / FPS; t0 = starts[k]; t1 = t0 + b - a
    for w in segs[p['seg']]['words']:
        if w['w'].startswith('['): continue
        ws, we = w['s'] + c0, w['e'] + c0
        if ws < a < we and a - ws > 0.06: print(f"{K.mmss(t0)} CUTS clip {p['seg']:4d} START '{w['w']}' {w['s']:.2f}-{w['e']:.2f}  edge {a - c0:.2f}"); n['CUTS'] += 1
        if ws < b < we and we - b > 0.10: print(f"{K.mmss(t1)} CUTS clip {p['seg']:4d} END   '{w['w']}' {w['s']:.2f}-{w['e']:.2f}  edge {b - c0:.2f}"); n['CUTS'] += 1
    R = K.rms_db(it['file']); after = R[int(b * 100): int(b * 100) + 12].max(); before = R[max(0, int(a * 100) - 12): int(a * 100)].max()
    if after > -38:
        last = [w['w'] for w in segs[p['seg']]['words'] if w['s'] + c0 < b][-1:]
        print(f"{K.mmss(t1)} LOUD clip {p['seg']:4d} END   {after:.1f} dBFS beyond the cut  word '{''.join(last)}'"); n['LOUD'] += 1
    if before > -38:
        first = [w['w'] for w in segs[p['seg']]['words'] if w['s'] + c0 >= a - 0.02][:1]
        print(f"{K.mmss(t0)} LOUD clip {p['seg']:4d} START {before:.1f} dBFS beyond the cut  word '{''.join(first)}'"); n['LOUD'] += 1
print(n, 'of', 2 * len(tight), 'edges')

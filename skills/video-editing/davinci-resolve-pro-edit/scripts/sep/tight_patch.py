"""Hand fixes to fc/tight.json, then room tone before every body chapter. Run after edge_guard.py, before build_rows.py.
Re-runnable from tighten.py on: the fixes live in fc/tight_patch.json (all keys optional; seconds are clip-relative):
  {"patch": [[seg, "start"|"end", t, piece index or null]],   # extend a piece edge to t (null: the clip's first/last piece)
   "late":  [[seg, piece index, t]],                         # move a piece start LATER to t (after a click or an [UH])
   "set":   [[seg, s, e]],                                   # replace the clip's piece(s) by source frames [s, e)
   "pause": [[seg, seconds]],                                # room tone after the clip's last piece (where the source stays quiet)
   "breath_s": 0.30, "body_from": 0.0}                       # breath before each chapter of fc/chapter_segs.json from body_from s
Prefer length-neutral pairs on a revision (a later start + a longer tail): every later time stays valid (pipeline.md 8).
Breath: the piece before a chapter's first piece ends up to breath_s later, only where the source stays under -50 dBFS
and never into the next piece of the same clip (review: "the next chapter slammed in", "the line ended abruptly").
fc/chapter_segs.json: [{"t": programme s, "seg": the chapter's first clip}] (write it with the chapters).
  python scripts/sep/tight_patch.py"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as K

FPS = K.FPS
tight, items, _, _ = K.fc()
P = K.jload('fc/tight_patch.json', {})
for seg, side, t, k in P.get('patch', []):
    f = items[seg]['src_in'] + int(round(t * FPS)); ps = [p for p in tight if p['seg'] == seg]
    if not ps: print('patch: no piece for', seg); continue
    p = ps[k] if k is not None else (ps[-1] if side == 'end' else ps[0]); key = 'e' if side == 'end' else 's'
    old = p[key]; p[key] = max(p['e'], f) if side == 'end' else min(p['s'], f)
    print('patch', seg, side, old, '->', p[key])
for seg, k, t in P.get('late', []):
    ps = [p for p in tight if p['seg'] == seg]; f = items[seg]['src_in'] + int(round(t * FPS))
    print('late', seg, k, ps[k]['s'], '->', max(ps[k]['s'], f)); ps[k]['s'] = max(ps[k]['s'], f)


def quiet_until(p, lim):
    R = K.rms_db(items[p['seg']]['file']); e = p['e']
    while e < lim and R[int(e / FPS * 100): int(e / FPS * 100) + 2].max() < -50: e += 1
    return e


chs = [c for c in K.jload('fc/chapter_segs.json', []) if c['t'] >= P.get('body_from', 0.0)]
if not os.path.exists('fc/chapter_segs.json'): print('no fc/chapter_segs.json: no breath before chapters')
added = 0
for c in chs:
    k = next((j for j, p in enumerate(tight) if p['seg'] == c['seg']), None)
    if not k: continue
    prv = tight[k - 1]
    nxt_same = [p['s'] for p in tight if p['seg'] == prv['seg'] and p['s'] > prv['e']]
    e = quiet_until(prv, min([prv['e'] + int(P.get('breath_s', 0.30) * FPS)] + nxt_same))
    if e > prv['e']: added += e - prv['e']; prv['e'] = e
print(f'breath before {len(chs)} chapters: +{added / FPS:.2f} s')
for seg, sec in P.get('pause', []):
    p = [p for p in tight if p['seg'] == seg][-1]; e = quiet_until(p, p['e'] + int(sec * FPS))
    print('pause after', seg, f'+{(e - p["e"]) / FPS:.2f} s'); p['e'] = e
for seg, s, e in P.get('set', []):
    for p in tight:
        if p['seg'] == seg: print('set', seg, (p['s'], p['e']), '->', (s, e)); p['s'], p['e'] = s, e
K.jsave(tight, 'fc/tight.json')
print(len(tight), 'pieces,', K.mmss(sum(p['e'] - p['s'] for p in tight) / FPS))

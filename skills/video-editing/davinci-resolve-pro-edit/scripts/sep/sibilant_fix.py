"""Clipped sibilants at the tightened cut edges (Leon: "within minute" - the s of "minutes" was cut).
tighten.py trims to the -42 dBFS speech; a word-final or word-initial "s"/"f"/"sh" hisses at -44..-50 dBFS (energy above
4 kHz), so it fell outside. For every piece edge of fc/tight.json: while hiss > HF_DB continues beyond the edge (up to MAXX s,
never past the edl range the cut was verified on, never into the next/previous piece of the same clip), extend the edge
to its end (+ PAD). Writes fc/tight.json (the previous one kept as fc/tight_presib.json); --dry prints only.
  python scripts/sep/sibilant_fix.py [--dry]       (after tighten.py, before edge_guard.py)"""
import sys, os, shutil
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as K

FPS = K.FPS
HF_DB, MAXX, PAD, GAP_OK = -52.0, 0.30, 0.04, 0.03
tight, items, _, edl = K.fc()


def edl_range(seg, s, e):
    for r in edl:
        if r['seg'] == seg and r['start_frame'] <= s and e <= r['end_frame']: return r['start_frame'], r['end_frame']
    return s, e


out = []; ext = 0
for k, p in enumerate(tight):
    it = items[p['seg']]; H = K.hf_db(it['file']); lo, hi = edl_range(p['seg'], p['s'], p['e'])
    nxt = tight[k + 1] if k + 1 < len(tight) and tight[k + 1]['seg'] == p['seg'] else None
    prv = tight[k - 1] if k > 0 and tight[k - 1]['seg'] == p['seg'] else None
    s, e = p['s'], p['e']
    w = int(e / FPS * 100); lim = min(hi / FPS, (nxt['s'] / FPS) if nxt else 1e9, e / FPS + MAXX)     # END: hiss after the cut
    j = w; gap = 0
    while j < int(lim * 100) and j < len(H):
        if H[j] > HF_DB: gap = 0
        else:
            gap += 1
            if gap * 0.01 > GAP_OK: break
        j += 1
    hiss_end = (j - gap) / 100
    if hiss_end > e / FPS + 0.015 and H[w:w + 6].max() > HF_DB:
        ne = min(int(round((hiss_end + PAD) * FPS)), int(lim * FPS))
        if ne > e: print(f"#{p['seg']:<4} END   +{(ne - e) / FPS:.2f}s  (hiss to {hiss_end - it['src_in'] / FPS:.2f}s in clip)"); e = ne; ext += 1
    w = int(s / FPS * 100) - 1; lim = max(lo / FPS, (prv['e'] / FPS) if prv else -1e9, s / FPS - MAXX)  # START: hiss before it
    j = w; gap = 0
    while j > int(lim * 100) and j >= 0:
        if H[j] > HF_DB: gap = 0
        else:
            gap += 1
            if gap * 0.01 > GAP_OK: break
        j -= 1
    hiss_start = (j + gap + 1) / 100
    if hiss_start < s / FPS - 0.015 and H[max(0, w - 2):w + 1].max() > HF_DB:
        ns = max(int(round((hiss_start - PAD) * FPS)), int(np.ceil(lim * FPS)))
        if ns < s: print(f"#{p['seg']:<4} START -{(s - ns) / FPS:.2f}s  (hiss from {hiss_start - it['src_in'] / FPS:.2f}s in clip)"); s = ns; ext += 1
    out.append(dict(p, s=s, e=e))
print(ext, 'edges extended of', 2 * len(tight), '| programme',
      f"{sum(x['e'] - x['s'] for x in tight) / FPS:.2f} -> {sum(x['e'] - x['s'] for x in out) / FPS:.2f} s")
if '--dry' not in sys.argv:
    shutil.copy('fc/tight.json', 'fc/tight_presib.json'); K.jsave(out, 'fc/tight.json')

"""Split each WEBCAM file's audio into phrases at pauses -> a probe-shaped structure for `vedit.py prepare`
(foundation-cut.md step 2 with --structure phrases_structure.json). The webcam audio is the source of truth.
Phrases: 10 ms RMS > THR dBFS; pauses >= GAP s split; pads PRE / POST s; frames at the timeline fps.
  python scripts/sep/phrases.py            (needs sync.json, media_ids.json; cwd = W)"""
import sys, os
import numpy as np
from pathlib import Path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as K

THR, GAP, PRE, POST, MINLEN = -46.0, 0.40, 0.12, 0.18, 0.20
FPS = K.FPS
ids = K.jload('media_ids.json'); sync = K.jload('sync.json')
items_v, items_a, rec = [], [], 0
for st in sorted(sync):
    wc = str(Path(sync[st]['webcam']).resolve()); name = Path(wc).name
    r = K.rms_db(wc); n = len(r); on = r > THR
    segs, k = [], 0
    while k < n:                                       # runs of speech
        if on[k]:
            j = k
            while j < n and on[j]: j += 1
            segs.append([k / 100, j / 100]); k = j
        else: k += 1
    merged = []
    for s in segs:                                     # merge across short pauses
        if merged and s[0] - merged[-1][1] < GAP: merged[-1][1] = s[1]
        else: merged.append(s)
    merged = [m for m in merged if m[1] - m[0] >= MINLEN]
    nfr = int(sync[st]['dur_webcam'] * FPS) - 1; last_end = 0
    for s, e in merged:
        f0 = max(last_end, int(np.floor((s - PRE) * FPS)), 0); f1 = min(int(np.ceil((e + POST) * FPS)), nfr)
        if f1 - f0 < 5: continue
        last_end = f1
        base = {'name': name, 'media_pool_item_id': ids[name], 'file_path': wc, 'source_start': f0, 'source_end': f1,
                'source_fps': FPS, 'start': rec, 'end': rec + (f1 - f0)}
        items_v.append(dict(base, track_index=1)); items_a.append(dict(base, track_index=1)); rec += f1 - f0
    print(st, len(merged), 'phrases', f'{sum(e - s for s, e in merged) / 60:.1f} min speech of {n / 6000:.1f}')
K.jsave({'name': K.TIMELINE, 'start_frame': 0, 'start_timecode': '00:00:00:00',
         'tracks': {'video': {'tracks': [{'track_index': 1, 'items': items_v}]},
                    'audio': {'tracks': [{'track_index': 1, 'items': items_a}]}}}, 'phrases_structure.json')
print(len(items_v), 'phrases,', f'{rec / FPS / 60:.1f} min -> phrases_structure.json')

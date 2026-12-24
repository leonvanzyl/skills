"""Punch-ins on the V3 camera items of a separate-recordings clean cut (separate-sources.md: punch-ins go on V3; the
dynamic camera's FULL state uses each camera item's own punch-in). For every edit_plan.json "camera_punches" entry
{t, zoom}: the V3 item playing at t, the face in its middle frame, place.py's punch transform.
  python scripts/sep/punches.py     -> punch_ops.json [{t, v3_index, rec, face, transform}] (apply with timeline_item set_transform)"""
import os, sys, subprocess
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as K
sys.path.insert(0, 'scripts'); import faces
from place import punch_transform

FPS = K.FPS
rows = K.jload('cc_rows.json'); PL = K.jload('edit_plan.json'); sync = K.jload('sync.json')
v3 = sorted([r for r in rows if r['track'] == 3], key=lambda r: r['rec'])
inv = {v: k for k, v in K.jload('media_ids.json').items()}
path = {os.path.basename(v['webcam']): v['webcam'] for v in sync.values()}
out = []
for p in PL.get('camera_punches', []):
    n = int(round(p['t'] * FPS)); k = next(i for i, r in enumerate(v3) if r['rec'] <= n < r['rec'] + (r['e'] - r['s']))
    r = v3[k]; f = path.get(inv[r['id']], str(K.SRC / inv[r['id']])); mid = (r['s'] + r['e']) / 2 / FPS
    wh = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f],
                        capture_output=True, text=True).stdout.strip().split(',')
    w, h = int(wh[0]), int(wh[1])
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', f'{mid:.3f}', '-i', f, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'],
                         capture_output=True).stdout
    fc = faces.detect(np.frombuffer(raw, np.uint8).reshape(h, w, 3))[0][:4]
    tr = punch_transform(None, fc, p['zoom'], w, h)
    out.append(dict(t=p['t'], v3_index=k, rec=r['rec'], face=[round(x) for x in fc], transform=tr)); print(p['t'], k, [round(x) for x in fc], tr)
K.jsave(out, 'punch_ops.json', indent=1)

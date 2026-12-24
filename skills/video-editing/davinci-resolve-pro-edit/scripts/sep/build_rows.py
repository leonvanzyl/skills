"""Clean-cut rows from fc/tight.json (programme order, webcam source frames):
  V1 : the WEBCAM wherever the DESKTOP shows the script at ANY frame of the piece (deskclass.json > 0.45, a 0.5 s guard each
       side: it must never be seen), on clips listed in fc/camera_v1.json, and on takes with no DESKTOP partner; else the
       DESKTOP (+ the pair's sync offset)
  V3 : the WEBCAM on camera lines (fc/camera_lines.json: [[seg_from, seg_to], ...] inclusive: hook, intro, explainer, outro,
       the lines said to the viewer) for the dynamic camera's draft
  A1 : the WEBCAM audio (the source of truth, through the user's voice chain)
  inserts (fc/inserts.json, optional): a finished clip with its own picture and sound (a sponsor segment, the product's own
       video, a timelapse) before/after a clip: picture on V1, its audio on A<insert_audio_track> (pipeline.md 7b)
-> cc_rows.json [{id, s, e, rec, track, mt, seg}], fc/script_pieces.json (programme ranges where V1 is the webcam because of
   the script: brief the graphics with them), fc/insert_pieces.json.   Then rs_build_cc.py in Resolve.
  python scripts/sep/build_rows.py"""
import os, sys
from pathlib import Path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as K

FPS = K.FPS
tight, items, _, _ = K.fc()
ids = K.jload('media_ids.json'); sync = K.jload('sync.json'); dc = K.jload('deskclass.json', {})
cam = K.jload('fc/camera_lines.json', []); cam_v1 = set(K.jload('fc/camera_v1.json', [])); ins = K.inserts()
off = {Path(v['webcam']).name: int(round(v['offset_frames'])) for v in sync.values()}
def is_cam(seg): return any(a <= seg <= b for a, b in cam)
def shows_script(wc, s, e):
    sc = dc.get(K.desktop_of(wc))
    if not sc: return False
    t0 = (s + off[wc]) / FPS - 0.5; t1 = (e + off[wc]) / FPS + 0.5
    return any(x > 0.45 for x in sc[max(0, int(t0 * 2)): int(t1 * 2) + 1])
rows = []; rec = 0; scr = []; ipieces = []
def insert(x):
    global rec
    n = x['e'] - x['s']; xid = ids[Path(x['file']).name]
    rows.append(dict(id=xid, s=x['s'], e=x['e'], rec=rec, track=1, mt=1, seg='insert'))
    rows.append(dict(id=xid, s=x['s'], e=x['e'], rec=rec, track=K.INSERT_TRACK, mt=2, seg='insert'))
    ipieces.append([rec / FPS, (rec + n) / FPS, x.get('why', '')]); print('insert at', K.mmss(rec / FPS), f'{n / FPS:.2f} s', x.get('why', ''))
    rec += n
for k, p in enumerate(tight):
    if k == 0 or tight[k - 1]['seg'] != p['seg']:
        for x in ins:
            if x.get('before') == p['seg']: insert(x)
    wc = Path(items[p['seg']]['file']).name; dk = K.desktop_of(wc); s, e = p['s'], p['e']
    script = shows_script(wc, s, e)
    if script or p['seg'] in cam_v1 or wc not in off or dk not in ids:
        rows.append(dict(id=ids[wc], s=s, e=e, rec=rec, track=1, mt=1, seg=p['seg']))
        if script: scr.append([rec / FPS, (rec + e - s) / FPS, p['seg']])
    else:
        rows.append(dict(id=ids[dk], s=s + off[wc], e=e + off[wc], rec=rec, track=1, mt=1, seg=p['seg']))
    rows.append(dict(id=ids[wc], s=s, e=e, rec=rec, track=1, mt=2, seg=p['seg']))
    if is_cam(p['seg']): rows.append(dict(id=ids[wc], s=s, e=e, rec=rec, track=3, mt=1, seg=p['seg']))
    rec += e - s
    if k == len(tight) - 1 or tight[k + 1]['seg'] != p['seg']:
        for x in ins:
            if x.get('after') == p['seg']: insert(x)
assert all(any(r['seg'] == 'insert' and r['s'] == x['s'] and r['id'] == ids[Path(x['file']).name] for r in rows) for x in ins), 'an insert found no anchor'
K.jsave(rows, 'cc_rows.json'); K.jsave(scr, 'fc/script_pieces.json'); K.jsave(ipieces, 'fc/insert_pieces.json')
print(len(rows), 'rows', rec, 'frames', K.mmss(rec / FPS), '| script pieces (webcam on V1):', len(scr),
      f'{sum(b - a for a, b, _ in scr):.1f} s', '| inserts', len(ipieces))

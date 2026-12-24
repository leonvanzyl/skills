"""segments.json for the programme map WITHOUT a second transcription (pipeline.md section 2 / the recut in section 8):
every V1 item of the built clean cut (items.json from `vedit prepare --work .` on it) is one piece of fc/tight.json, in
programme order; its words are the foundation cut's words (fc/segments.json) that fall inside the piece, re-timed to the
piece start. Inserts (fc/inserts.json files) get no words (not the speaker's voice; early_text.py captions them).
A word whose midpoint sits on the cut was spoken in full (Whisper pads word ends; probe-checked); a word outside the kept
word ranges of fc/keep.json never shows (its timestamp can overlap the cut). Checks the item/piece alignment.
  python scripts/sep/synth_segments.py   -> segments.json, then program.py"""
import os, sys
from pathlib import Path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as K

FPS = K.FPS
items = sorted(K.jload('items.json')['items'], key=lambda it: it['rec_in'])
tight, fci, fcs, _ = K.fc()
keep = K.jload('fc/keep.json')['decisions']
ins_files = {Path(x['file']).name for x in K.inserts()}


def allowed(seg, j):
    d = keep.get(str(seg), 'all')
    if d == 'all': return True
    for a, b in d:
        lo = a if isinstance(a, int) else -1; hi = b if isinstance(b, int) else 10 ** 6
        if lo <= j <= hi: return True
    return False


is_ins = lambda it: Path(it['file']).name in ins_files
assert len(items) - sum(map(is_ins, items)) == len(tight), (len(items), sum(map(is_ins, items)), len(tight))
start = items[0]['rec_in']; out = []; rec = 0; bad = 0; pieces = iter(tight)
for it in items:
    if is_ins(it):
        if it['rec_in'] - start != rec: bad += 1; print('MISMATCH insert', it['rec_in'] - start, rec)
        out.append(dict(i=it['i'], key=f"insert:{it['rec_in']}", hotwords='', text='', words=[], fc_seg=None, sponsor=True))
        rec += it['rec_out'] - it['rec_in']; continue
    p = next(pieces); n = p['e'] - p['s']
    if it['rec_in'] - start != rec or it['rec_out'] - it['rec_in'] != n:
        bad += 1
        if bad < 6: print('MISMATCH', it['i'], it['rec_in'] - start, rec, it['rec_out'] - it['rec_in'], n)
    c0 = fci[p['seg']]['src_in'] / FPS; a, b = p['s'] / FPS, p['e'] / FPS; ws = []
    for j, w in enumerate(fcs[p['seg']]['words']):
        if not allowed(p['seg'], j): continue
        mid = (w['s'] + w['e']) / 2 + c0
        if a - 0.02 <= mid < b + 0.06:
            ws.append(dict(w=w['w'], s=round(max(0.0, w['s'] + c0 - a), 3), e=round(min(w['e'] + c0 - a, b - a), 3)))
    out.append(dict(i=it['i'], key=f"synth:{p['seg']}:{p['s']}:{p['e']}", hotwords='', text=' '.join(x['w'] for x in ws), words=ws, fc_seg=p['seg']))
    rec += n
K.jsave(out, 'segments.json')
print(len(out), 'items,', sum(len(o['words']) for o in out), 'words | mismatches', bad)

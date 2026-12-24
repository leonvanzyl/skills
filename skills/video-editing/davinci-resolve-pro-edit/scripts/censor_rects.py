"""Censor beats from demo_notes.json's rects (source px of the 2560x1440 DESKTOP frames, programme seconds): entries
whose ranges overlap or sit < 1.0 s apart become one beat (x01, x02, ...; non-overlapping, so they share "PE Censor"),
and each beat gets censor/<id>_track.json in censor.py's format - per programme frame, the union of its rect polygons
in timeline px (x1.5). censor.py render/preview and zoom.py's bake read these directly (no template tracking needed:
every rect was verified on full-resolution frames by the zoom planner). Writes the beats into edit_plan.json
atomically (replaces existing x.. beats)."""
import json, os
FPS = 50; K = 3840 / 2560; GAP = 1.0; PAD = 0.04          # +-2 frames of safety at both ends
D = json.load(open('demo_notes.json'))['censor']
ents = sorted([dict(e, f0=int(round((e['t0'] - PAD) * FPS)), f1=int(round((e['t1'] + PAD) * FPS))) for e in D], key=lambda e: e['f0'])
groups = []
for e in ents:
    if groups and e['f0'] <= groups[-1]['f1'] + int(GAP * FPS):
        g = groups[-1]; g['f1'] = max(g['f1'], e['f1']); g['ents'].append(e)
    else:
        groups.append(dict(f0=e['f0'], f1=e['f1'], ents=[e]))
os.makedirs('censor', exist_ok=True)
beats = []
for k, g in enumerate(groups, 1):
    bid = f'x{k:02d}'; frames = {}
    for e in g['ents']:
        x, y, w, h = e['rect']
        poly = [[round(x * K), round(y * K)], [round((x + w) * K), round(y * K)], [round((x + w) * K), round((y + h) * K)], [round(x * K), round((y + h) * K)]]
        for n in range(e['f0'], e['f1']):
            frames.setdefault(str(n), dict(src='rect', polys=[]))['polys'].append(poly)
    json.dump(dict(f0=g['f0'], frames=frames), open(f'censor/{bid}_track.json', 'w'))   # f0: censor.load_track re-bases after a recut
    whats = sorted({e['what'].split(':')[0] for e in g['ents']})
    beats.append(dict(id=bid, kind='censor', t0=g['f0'] / FPS, t1=g['f1'] / FPS, block=24,
                      note='private detail(s): ' + '; '.join(whats)))
    print(f"{bid} {g['f0'] / FPS:8.2f}-{g['f1'] / FPS:8.2f} ({len(g['ents'])} rects, {len(frames)} frames)")
p = json.load(open('edit_plan.json', encoding='utf-8'))
p['beats'] = sorted([b for b in p['beats'] if b['kind'] != 'censor'] + beats, key=lambda b: (b['t0'], b['id']))
json.dump(p, open('edit_plan.json.tmp', 'w', encoding='utf-8'), indent=1, ensure_ascii=False); os.replace('edit_plan.json.tmp', 'edit_plan.json')
print(len(beats), 'censor beats')

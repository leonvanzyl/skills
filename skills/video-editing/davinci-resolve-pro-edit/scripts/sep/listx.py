"""The paper-edit listing with what the DESKTOP shows (read it all before writing keep.json, foundation-cut.md step 4):
one line per clip: index, file stamp, webcam source time, duration, desktop tag, numbered words.
Desktop tag: 'SCR' = the script window on screen for >= 30 % of the phrase, 'scr' = some of it, '' = the app (deskclass.json;
no tag without it).
  python scripts/sep/listx.py [from_clip] [to_clip] [--plain]      -> fc/listx.txt (--plain: no word indices, printed)"""
import sys, os
from pathlib import Path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as K

args = [a for a in sys.argv[1:] if not a.startswith('--')]; plain = '--plain' in sys.argv
a = int(args[0]) if args else 0; b = int(args[1]) if len(args) > 1 else 10 ** 9
_, items, segs, _ = K.fc()
dc = K.jload('deskclass.json', {}); sync = K.jload('sync.json', {})
off = {Path(v['webcam']).name: v['offset_s'] for v in sync.values()}
out = []
for k, it in sorted(items.items()):
    if not (a <= k <= b): continue
    s = segs.get(k); wc = Path(it['file']).name; sc = dc.get(K.desktop_of(wc))
    tag = ''
    if sc and wc in off:
        t0, t1 = it['src_in'] / K.FPS + off[wc], it['src_out'] / K.FPS + off[wc]
        w = sc[int(t0 * 2): int(t1 * 2) + 1]; fr = sum(1 for x in w if x > 0.6) / max(1, len(w))
        tag = 'SCR' if fr >= 0.3 else ('scr' if fr > 0 else '')
    src = it['src_in'] / K.FPS
    words = (' '.join(w['w'] for w in s['words']) if plain else ' '.join(f"{j}:{w['w']}" for j, w in enumerate(s['words']))) if s else '(not yet)'
    out.append(f"{k:4d} {K.stamp(wc)} {int(src // 60):02d}:{src % 60:05.2f} {it['dur']:5.2f}s {tag:3s} | {words}")
if plain: print('\n'.join(out))
else: Path('fc/listx.txt').write_text('\n'.join(out), encoding='utf-8'); print(len(out), 'lines -> fc/listx.txt')

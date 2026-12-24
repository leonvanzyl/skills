"""scenes.json + the scene column of transcript.txt for SEPARATE recordings (instead of scenes.py): a V1 item from a WEBCAM
file is 'cam', anything else (DESKTOP, an insert) 'screen'. No PiP is baked into either file (the camera is composited
later), so pip is None and `files` is empty.
  python scripts/sep/scenes_sep.py      (after program.py)"""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as K

P = K.jload('program.json')
items = {str(it['v1']): dict(scene='cam' if it['name'].startswith(K.WEBCAM) else 'screen', pip=None) for it in P['items']}
K.jsave(dict(files={}, items=items), 'scenes.json')
out = []
for ln in open('transcript.txt', encoding='utf-8').read().splitlines():
    m = re.match(r'^\s*(\d+) (\S+)\s+(\S+s)\s+(\S*)\s*\|(.*)$', ln)
    out.append(f"{int(m.group(1)):4d} {m.group(2)} {m.group(3):>6s} {items[m.group(1)]['scene']:6s} |{m.group(5)}" if m and m.group(1) in items else ln)
open('transcript.txt', 'w', encoding='utf-8').write('\n'.join(out) + '\n')
n = sum(1 for v in items.values() if v['scene'] == 'cam'); print(len(items), 'items |', n, 'cam |', len(items) - n, 'screen')

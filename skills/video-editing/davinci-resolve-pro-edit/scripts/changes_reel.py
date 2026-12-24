"""The "what changed" reel: every changed moment of a revision, cut from the FINAL file with a few seconds of context and a
label (programme time + what changed), so the user reviews the fixes in minutes instead of re-watching the whole video.

  python scripts/changes_reel.py <final.mp4> <out.mp4> --notes notes.json [--pad 2.5] [--max 20]
notes.json: [{"t0": 1167.4, "t1": 1168.9, "text": "19:27 - designed time-skip instead of the jump cut"}, ...] (programme seconds).
Ranges closer than 2 x pad are merged into one segment (their labels stacked). A ripple range (everything after a length
change) is given as a short window around its start. Output: 1920x1080, 50 fps, H.264 + AAC (with the final mix), each
segment opening on a 0.6 s title card "<time> - <text>" over a dimmed first frame and keeping the label in the corner."""
import json, os, subprocess, sys, tempfile
a = sys.argv; FINAL, OUT = a[1], a[2]
notes = json.load(open(a[a.index('--notes') + 1], encoding='utf-8'))
PAD = float(a[a.index('--pad') + 1]) if '--pad' in a else 2.5
FONT = os.path.abspath('gfx/assets/Figtree-VF.ttf').replace('\\', '/').replace(':', '\\:')
tc = lambda t: f'{int(t // 60)}:{t % 60:05.2f}'
segs = []
for n in sorted(notes, key=lambda n: n['t0']):
    a0, b0 = max(0.0, n['t0'] - PAD), n['t1'] + PAD
    if segs and a0 <= segs[-1]['b']: segs[-1]['b'] = max(segs[-1]['b'], b0); segs[-1]['texts'].append(n['text'])
    else: segs.append(dict(a=a0, b=b0, texts=[n['text']]))
esc = lambda s: s.replace('\\', '\\\\').replace(':', '\\:').replace("'", '’').replace('%', '\\%')
tmp = tempfile.mkdtemp(prefix='reel_'); parts = []
for k, s in enumerate(segs):
    p = os.path.join(tmp, f'p{k:03d}.mp4'); label = esc(' | '.join(s['texts']))
    vf = (f"scale=1920:1080,drawbox=x=0:y=0:w=iw:h=ih:color=black@0.55:t=fill:enable='lt(t,0.6)',"
          f"drawtext=fontfile='{FONT}':text='{label}':fontcolor=white:fontsize=40:x=(w-tw)/2:y=(h-th)/2:enable='lt(t,0.6)',"
          f"drawtext=fontfile='{FONT}':text='{label}':fontcolor=white:fontsize=26:x=32:y=h-64:"
          f"box=1:boxcolor=black@0.6:boxborderw=12:enable='gte(t,0.6)'")
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{s["a"]:.3f}', '-t', f'{s["b"] - s["a"]:.3f}', '-i', FINAL, '-vf', vf,
                    '-r', '50', '-c:v', 'h264_nvenc', '-preset', 'p5', '-cq', '21', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', p], check=True)
    parts.append(p); print(f'{tc(s["a"])}-{tc(s["b"])}  {" | ".join(s["texts"])}')
lst = os.path.join(tmp, 'list.txt'); open(lst, 'w').write(''.join(f"file '{p.replace(chr(92), '/')}'\n" for p in parts))
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', '-movflags', '+faststart', OUT], check=True)
d = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', OUT], capture_output=True, text=True).stdout)
print(f'{OUT}: {len(segs)} segments, {d:.1f} s')

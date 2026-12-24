"""The "what changed" reel of a revision: every changed moment, cut from the delivered shorts with a little context and a
label, so Leon checks the fixes of several shorts in a minute instead of re-watching them all (adapted from
davinci-resolve-pro-edit for 9:16).

  $PY scripts/review/changes_reel.py <out.mp4> --notes notes.json [--pad 1.5]
notes.json: [{"file": "../edit/short-02_<slug>/final.mp4", "t0": 6.0, "t1": 7.2, "text": "short 02 0:06 - what changed"}, ...]
Notes on one file closer than 2 x pad merge into one segment (labels stacked). Each segment opens on a 0.6 s title card over
its dimmed first frame and keeps its label at the top. Output: 1080x1920, 60 fps, H.264 + AAC (the shorts' own mix)."""
import json, os, subprocess, sys, tempfile

a = sys.argv; OUT = a[1]
notes = json.load(open(a[a.index('--notes') + 1], encoding='utf-8'))
PAD = float(a[a.index('--pad') + 1]) if '--pad' in a else 1.5
font = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'fonts', 'Figtree-VF.ttf')
if not os.path.exists(font):
    font = 'fonts/Figtree-VF.ttf'
FONT = os.path.abspath(font).replace('\\', '/').replace(':', '\\:')
esc = lambda s: s.replace('\\', '\\\\').replace(':', '\\:').replace("'", '’').replace('%', '\\%')
segs = []
for n in sorted(notes, key=lambda n: (n['file'], n['t0'])):
    a0, b0 = max(0.0, n['t0'] - PAD), n['t1'] + PAD
    if segs and segs[-1]['file'] == n['file'] and a0 <= segs[-1]['b']:
        segs[-1]['b'] = max(segs[-1]['b'], b0); segs[-1]['texts'].append(n['text'])
    else:
        segs.append(dict(file=n['file'], a=a0, b=b0, texts=[n['text']]))
tmp = tempfile.mkdtemp(prefix='reel_'); parts = []
for k, s in enumerate(segs):
    p = os.path.join(tmp, f'p{k:03d}.mp4'); label = esc(' | '.join(s['texts']))
    vf = (f"scale=1080:1920,drawbox=x=0:y=0:w=iw:h=ih:color=black@0.55:t=fill:enable='lt(t,0.6)',"
          f"drawtext=fontfile='{FONT}':text='{label}':fontcolor=white:fontsize=44:x=(w-tw)/2:y=(h-th)/2:enable='lt(t,0.6)',"
          f"drawtext=fontfile='{FONT}':text='{label}':fontcolor=white:fontsize=34:x=(w-tw)/2:y=90:"
          f"box=1:boxcolor=black@0.6:boxborderw=14:enable='gte(t,0.6)'")
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f"{s['a']:.3f}", '-t', f"{s['b'] - s['a']:.3f}", '-i', s['file'], '-vf', vf,
                    '-r', '60', '-c:v', 'libx264', '-preset', 'fast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
                    '-b:a', '192k', '-ar', '48000', '-ac', '2', p], check=True)
    parts.append(p); print(f"{os.path.basename(os.path.dirname(s['file']))} {s['a']:.2f}-{s['b']:.2f}  {' | '.join(s['texts'])}")
lst = os.path.join(tmp, 'list.txt')
open(lst, 'w').write(''.join(f"file '{p.replace(chr(92), '/')}'\n" for p in parts))
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', '-movflags', '+faststart', OUT],
               check=True)
d = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', OUT],
                         capture_output=True, text=True).stdout)
print(f'{OUT}: {len(segs)} segments, {d:.1f} s')

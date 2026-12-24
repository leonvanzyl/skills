"""sheet3d.py - a labelled contact sheet of stills or of a rendered video (any beat, 2D or 3D), with the camera-window
square drawn in red so you can see what sits under the webcam.

  python scripts/sheet3d.py chk/3d/sheet.png a.png b.png c.png ...            stills (e.g. from still3d.cjs), 2 per row
  python scripts/sheet3d.py chk/3d/g12_out.png --video gfx/out/g12.mp4 [--n 8] [--full 3.2]
        n frames spread over a finished render (4 per row, 480x270, time labels); --full T also writes one
        full-resolution frame at T next to the sheet (<out>_full.png) - LOOK at it (4K detail, text, edges)
  --nocam      no camera square        --corner tr|tl|br|bl   which corner the camera window sits in (default tr)
The camera window is the separate-webcam layout's 384 px square, 40 px from the edges (layout px, 1920x1080)."""
import sys, os, subprocess
from PIL import Image, ImageDraw

a = sys.argv[1:]
if not a or a[0] in ('-h', '--help'): print(__doc__); sys.exit(0)
out = a[0]; rest = a[1:]
def opt(k, d=None):
    if k in rest: i = rest.index(k); v = rest[i + 1]; del rest[i:i + 2]; return v
    return d
video, n, full, corner = opt('--video'), int(opt('--n', '8')), opt('--full'), opt('--corner', 'tr')
nocam = '--nocam' in rest; rest = [r for r in rest if r != '--nocam']
os.makedirs(os.path.dirname(out) or '.', exist_ok=True)


def cam_box(w, h):
    k = w / 1920; s, m = 384 * k, 40 * k
    x0 = w - m - s if corner[1] == 'r' else m; y0 = m if corner[0] == 't' else h - m - s
    return [x0, y0, x0 + s, y0 + s]


def tile(im, label, tw, th):
    im = im.convert('RGB').resize((tw, th), Image.LANCZOS); d = ImageDraw.Draw(im)
    if not nocam: d.rectangle(cam_box(tw, th), outline=(255, 40, 40), width=1)
    d.rectangle([0, 0, 8 + 7 * len(label), 16], fill=(0, 0, 0)); d.text((4, 3), label, fill=(255, 220, 0))
    return im


tiles = []
if video:
    dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video], capture_output=True, text=True).stdout)
    tw, th, cols = 480, 270, 4
    for i in range(n):
        t = min(dur - 0.15, i * dur / max(1, n - 1))
        tmp = f'{out}.__{i}.png'
        for back in (0, 0.1, 0.3):                       # a seek right at the end can return no frame (low-fps drafts)
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{max(0, t - back):.3f}', '-i', video, '-frames:v', '1', tmp], check=True)
            if os.path.exists(tmp): break
        tiles.append(tile(Image.open(tmp), f'{t:.2f}s', tw, th)); os.remove(tmp)
    if full is not None:
        fo = os.path.splitext(out)[0] + '_full.png'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', full, '-i', video, '-frames:v', '1', fo], check=True); print(fo)
else:
    tw, th, cols = 960, 540, 2 if len(rest) > 1 else 1
    tiles = [tile(Image.open(f), os.path.basename(f)[:60], tw, th) for f in rest]
rows = (len(tiles) + cols - 1) // cols
S = Image.new('RGB', (tw * cols, th * rows), (40, 0, 0))
for i, im in enumerate(tiles): S.paste(im, ((i % cols) * tw, (i // cols) * th))
os.makedirs(os.path.dirname(out) or '.', exist_ok=True); S.save(out); print(out)

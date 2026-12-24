"""sheet3d.py - a labelled contact sheet of stills or of a rendered video (any composition, 2D or 3D), with the short's layout
drawn over each tile so you see what lands under the captions, the camera card or the cover title.

  python scripts/sheet3d.py chk/3d/sheet.png a.png b.png ...                    stills (e.g. from still3d.cjs), 4 per row
  python scripts/sheet3d.py chk/3d/s2_r0_out.png --video gfx/out60/s2_r0.mp4 [--n 8] [--full 3.2]
        n frames spread over a render (4 per row, time labels); --full T also writes one full-resolution frame at T next to
        the sheet (<out>_full.png) - LOOK at it (text, edges, the subject's detail)
  --mode split|fv   the layout drawn (default: split when the page name / video's run is a split in gfx/<id>.html, else fv)
  --cover           also mark the cover title card (y 262-603) and the 620 line: frame 0 of a short's run 0
  --nolines         no overlay
Overlay (1080x1920 layout px): green = the subject's area (split y 40-900, fv y 120-1230); red = what covers the graphic
(split: captions 941-1114 and the camera card from 1200; fv: captions 1290-1560)."""
import sys, os, re, subprocess
from PIL import Image, ImageDraw

a = sys.argv[1:]
if not a or a[0] in ('-h', '--help'): print(__doc__); sys.exit(0)
out = a[0]; rest = a[1:]
def opt(k, d=None):
    if k in rest: i = rest.index(k); v = rest[i + 1]; del rest[i:i + 2]; return v
    return d
def flag(k):
    if k in rest: rest.remove(k); return True
    return False
video, n, full, mode = opt('--video'), int(opt('--n', '8')), opt('--full'), opt('--mode')
cover, nolines = flag('--cover'), flag('--nolines')


def guess_mode(name):
    rid = re.sub(r'(_\d+\.\d+)?(_2x)?\.(png|mp4)$', '', os.path.basename(name))
    p = os.path.join('gfx', rid + '.html')
    if os.path.exists(p) and '"mode": "split"' in open(p, encoding='utf-8', errors='ignore').read(): return 'split'
    return 'fv' if os.path.exists(p) else 'split'


def overlay(im, m):
    if nolines: return im
    w, h = im.size; k = w / 1080
    o = Image.new('RGBA', im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(o)
    R = lambda y0, y1: [0, y0 * k, w - 1, y1 * k]
    if m == 'split':
        d.rectangle([24 * k, 40 * k, 1056 * k, 900 * k], outline=(60, 230, 120, 255), width=max(1, round(2 * k)))
        d.rectangle(R(941, 1114), fill=(255, 40, 40, 60)); d.rectangle(R(1200, 1920), fill=(255, 40, 40, 60))
    else:
        d.rectangle([24 * k, 120 * k, 1056 * k, 1230 * k], outline=(60, 230, 120, 255), width=max(1, round(2 * k)))
        d.rectangle(R(1290, 1560), fill=(255, 40, 40, 60))
    if cover:
        d.rectangle([110 * k, 262 * k, 970 * k, 603 * k], outline=(255, 200, 0, 255), width=max(1, round(2 * k)))
        d.line([0, 620 * k, w, 620 * k], fill=(255, 200, 0, 255), width=max(1, round(2 * k)))
    return Image.alpha_composite(im.convert('RGBA'), o).convert('RGB')


def tile(im, label, tw, th, m):
    im = overlay(im.convert('RGB').resize((tw, th), Image.LANCZOS), m); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 8 + 7 * len(label), 16], fill=(0, 0, 0)); d.text((4, 3), label, fill=(255, 220, 0))
    return im


tiles = []
tw, th, cols = 270, 480, 4
if video:
    m = mode or guess_mode(video)
    dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video], capture_output=True, text=True).stdout)
    for i in range(n):
        t = min(dur - 0.15, i * dur / max(1, n - 1))
        tmp = f'{out}.__{i}.png'
        for back in (0, 0.1, 0.3):                       # a seek right at the end can return no frame (low-fps drafts)
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{max(0, t - back):.3f}', '-i', video, '-frames:v', '1', tmp], check=True)
            if os.path.exists(tmp): break
        tiles.append(tile(Image.open(tmp), f'{t:.2f}s', tw, th, m)); os.remove(tmp)
    if full is not None:
        fo = os.path.splitext(out)[0] + '_full.png'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', full, '-i', video, '-frames:v', '1', fo], check=True); print(fo)
else:
    tw, th = (360, 640) if len(rest) > 1 else (540, 960)
    cols = min(4, len(rest))
    tiles = [tile(Image.open(f), os.path.basename(f)[:44], tw, th, mode or guess_mode(f)) for f in rest]
rows = (len(tiles) + cols - 1) // cols
S = Image.new('RGB', (tw * cols, th * rows), (40, 0, 0))
for i, im in enumerate(tiles): S.paste(im, ((i % cols) * tw, (i // cols) * th))
os.makedirs(os.path.dirname(out) or '.', exist_ok=True); S.save(out); print(out)

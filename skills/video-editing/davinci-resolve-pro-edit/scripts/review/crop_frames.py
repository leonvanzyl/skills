"""Full-resolution crops of single frames, tiled, for detail checks (people vs furniture, label edges, highlights).

Usage (pro-edit venv):
    python crop_frames.py <video.mp4> <out.png> <x> <y> <w> <h> <t1> [<t2> ...] [--cols 3] [--scale 1.0]
x, y, w, h in 3840x2160 pixels; times in programme seconds. Each crop is labelled with its time.
"""
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont


def main():
    a = [s for s in sys.argv[1:]]
    cols = int(a[a.index("--cols") + 1]) if "--cols" in a else 3
    scale = float(a[a.index("--scale") + 1]) if "--scale" in a else 1.0
    a = [s for i, s in enumerate(a) if s not in ("--cols", "--scale") and (i == 0 or a[i - 1] not in ("--cols", "--scale"))]
    video, out = a[0], a[1]
    x, y, w, h = map(int, a[2:6])
    times = [float(t) for t in a[6:]]
    tiles = []
    for t in times:
        f = int(round(t * 50))
        cmd = ["ffmpeg", "-v", "error", "-hwaccel", "cuda", "-ss", f"{f / 50:.4f}", "-i", video, "-frames:v", "1",
               "-vf", f"crop={w}:{h}:{x}:{y}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
        raw = subprocess.run(cmd, capture_output=True).stdout
        im = Image.fromarray(np.frombuffer(raw, np.uint8)[:w * h * 3].reshape(h, w, 3))
        if scale != 1.0:
            im = im.resize((int(w * scale), int(h * scale)), Image.LANCZOS)
        d = ImageDraw.Draw(im)
        m, s = divmod(t, 60)
        lab = f"{int(m):02d}:{s:05.2f} f{f}"
        d.rectangle([0, 0, 150, 20], fill=(0, 0, 0))
        d.text((4, 3), lab, fill=(255, 255, 0), font=ImageFont.truetype("arial.ttf", 14))
        tiles.append(im)
    tw, th = tiles[0].size
    rows = (len(tiles) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * tw + (cols - 1) * 4, rows * th + (rows - 1) * 4), (60, 60, 60))
    for k, im in enumerate(tiles):
        r, c = divmod(k, cols)
        sheet.paste(im, (c * (tw + 4), r * (th + 4)))
    sheet.save(out)
    print(out)


if __name__ == "__main__":
    main()

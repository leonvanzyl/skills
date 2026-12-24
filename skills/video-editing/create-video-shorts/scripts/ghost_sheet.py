"""confirm sheet for ghost-audit hits: per hit a row of crops (frames n-1, n, n+1) at full res around the bbox.
usage: python scripts/ghost_sheet.py file.mp4 out.png n:x0,y0,x1,y1 [n:...]   (n and bbox as ghost_audit.py prints them,
1080x1920 layout px = the output's own px)"""
import sys, subprocess, numpy as np
from PIL import Image, ImageDraw
src, out, hits = sys.argv[1], sys.argv[2], sys.argv[3:]
rows = []
for h in hits:
    n, bb = h.split(':'); n = int(n); x0, y0, x1, y1 = [int(v) for v in bb.split(',')]
    pad = 40; x0, y0 = max(0, x0 - pad), max(0, y0 - pad); x1, y1 = min(1080, x1 + pad), min(1920, y1 + pad)
    w, hh = x1 - x0, y1 - y0
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-vf', f"select='between(n\,{n - 1}\,{n + 1})',crop={w}:{hh}:{x0}:{y0}",
                          '-vsync', '0', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True).stdout
    fr = np.frombuffer(raw, np.uint8).reshape(-1, hh, w, 3)
    s = min(2.0, 900 / w, 300 / hh)
    ims = [Image.fromarray(f).resize((max(1, int(w * s)), max(1, int(hh * s))), Image.LANCZOS) for f in fr]
    row = Image.new('RGB', (sum(i.width for i in ims) + 20 * len(ims), max(i.height for i in ims) + 30), (40, 40, 40))
    d = ImageDraw.Draw(row); x = 0
    for k, i in enumerate(ims):
        row.paste(i, (x, 30)); d.text((x + 4, 6), f'frame {n - 1 + k}', fill=(255, 255, 0)); x += i.width + 20
    rows.append(row)
W_ = max(r.width for r in rows); H_ = sum(r.height + 10 for r in rows)
sheet = Image.new('RGB', (W_, H_), (20, 20, 20)); y = 0
for r in rows: sheet.paste(r, (0, y)); y += r.height + 10
sheet.save(out); print(out, sheet.size)

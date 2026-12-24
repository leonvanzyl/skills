"""Labelled contact sheets of a finished video at chosen programme times (NVDEC, one decode per time window).

Usage (pro-edit venv):
    python sheets.py <video.mp4> <edit_plan.json> <out_dir> plan [--cols 4 --tile 480]   # edges of every beat + 3D
    python sheets.py <video.mp4> <edit_plan.json> <out_dir> times <times.json> <name> [--cols 4 --tile 480]

'plan' writes, per beat of kind gfx/cta/words: edge_<id>.png (16 tiles: last 0.3 s before, first 0.5 s, last 0.5 s,
first 0.3 s after); per gfx beat whose note mentions 3D: 3d_<id>.png (12 tiles across the beat at 640 px); per pair
of zoom beats: zoom_<id1>_<id2>.png (8 tiles each: in, landing, middle, out). Tile labels: programme time, frame,
offset from the beat edge. Also writes index.json (sheet -> beat ids, times).
'times' writes <name>.png from a JSON list of times (or {"t":..,"label":..}).
"""
import json
import os
import re
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

FPS = 50.0


def arg(name, default):
    return type(default)(sys.argv[sys.argv.index(name) + 1]) if name in sys.argv else default


def decode_window(video, t0, t1, w, h):
    """Frames [t0, t1] at w x h -> (start_frame, array N,h,w,3)."""
    f0 = max(0, int(round(t0 * FPS)))
    n = int(round(t1 * FPS)) - f0 + 1
    cmd = ["ffmpeg", "-v", "error", "-hwaccel", "cuda", "-hwaccel_output_format", "cuda", "-ss", f"{f0 / FPS:.4f}",
           "-i", video, "-frames:v", str(n), "-vf", f"scale_cuda={w}:{h},hwdownload,format=nv12,format=rgb24",
           "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
    raw = subprocess.run(cmd, capture_output=True).stdout
    arr = np.frombuffer(raw, np.uint8)
    k = len(arr) // (w * h * 3)
    return f0, arr[:k * w * h * 3].reshape(k, h, w, 3)


def grab(video, times, w, h):
    """times (sec) -> list of HxWx3 frames, decoding merged windows."""
    frames = {}
    fr = sorted({int(round(t * FPS)) for t in times})
    groups, cur = [], [fr[0]]
    for f in fr[1:]:
        if f - cur[-1] <= 100:
            cur.append(f)
        else:
            groups.append(cur)
            cur = [f]
    groups.append(cur)
    for g in groups:
        f0, arr = decode_window(video, g[0] / FPS, g[-1] / FPS, w, h)
        for f in g:
            i = f - f0
            frames[f] = arr[i] if 0 <= i < len(arr) else np.zeros((h, w, 3), np.uint8)
    return [frames[int(round(t * FPS))] for t in times]


def compose(frames, labels, cols, title, out):
    h, w = frames[0].shape[:2]
    rows = (len(frames) + cols - 1) // cols
    head = 28
    img = Image.new("RGB", (cols * w + (cols - 1) * 4, head + rows * (h + 4)), (40, 40, 40))
    d = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("arial.ttf", 15)
        tfont = ImageFont.truetype("arialbd.ttf", 17)
    except OSError:
        font = tfont = ImageFont.load_default()
    d.text((6, 4), title[:200], fill=(255, 220, 120), font=tfont)
    for k, (fimg, lab) in enumerate(zip(frames, labels)):
        r, c = divmod(k, cols)
        x, y = c * (w + 4), head + r * (h + 4)
        img.paste(Image.fromarray(fimg), (x, y))
        tw = d.textlength(lab, font=font)
        d.rectangle([x, y, x + tw + 8, y + 19], fill=(0, 0, 0))
        d.text((x + 4, y + 1), lab, fill=(255, 255, 255), font=font)
    img.save(out)


def tl(t):
    m, s = divmod(t, 60)
    return f"{int(m):02d}:{s:05.2f}"


def main():
    video, plan_path, out_dir, mode = sys.argv[1:5]
    os.makedirs(out_dir, exist_ok=True)
    cols = arg("--cols", 4)
    tile = arg("--tile", 480)
    W, H = tile, tile * 9 // 16
    if mode == "times":
        times = json.load(open(sys.argv[5], encoding="utf-8"))
        name = sys.argv[6]
        times = [x if isinstance(x, dict) else {"t": x, "label": ""} for x in times]
        frs = grab(video, [x["t"] for x in times], W, H)
        compose(frs, [f"{tl(x['t'])} f{int(round(x['t'] * FPS))} {x.get('label', '')}" for x in times], cols,
                name, os.path.join(out_dir, name + ".png"))
        print(os.path.join(out_dir, name + ".png"))
        return
    beats = json.load(open(plan_path, encoding="utf-8"))["beats"]
    index = []
    for b in beats:
        if b["kind"] not in ("gfx", "cta", "words"):
            continue
        t0, t1 = b["t0"], b["t1"]
        offs = [(t0, -0.30, "in"), (t0, -0.10, "in"), (t0, -0.02, "in"), (t0, 0.0, "in"), (t0, 0.02, "in"),
                (t0, 0.10, "in"), (t0, 0.26, "in"), (t0, 0.48, "in"),
                (t1, -0.48, "out"), (t1, -0.24, "out"), (t1, -0.10, "out"), (t1, -0.04, "out"), (t1, -0.02, "out"),
                (t1, 0.0, "out"), (t1, 0.10, "out"), (t1, 0.30, "out")]
        times = [max(0.0, min(1252.98, e + o)) for e, o, _ in offs]
        frs = grab(video, times, W, H)
        labs = [f"{tl(t)} {tag}{o:+.2f}" for t, (_, o, tag) in zip(times, offs)]
        out = os.path.join(out_dir, f"edge_{b['id']}.png")
        compose(frs, labs, 4, f"{b['id']} {b['kind']} {tl(t0)}-{tl(t1)} | {b.get('note', '')[:150]}", out)
        index.append({"sheet": out, "beat": b["id"], "kind": "edge"})
        if b["kind"] == "gfx" and re.search(r"3D|three|k3d|iso\.py|Three", b.get("note", "")):
            n = 12
            times = [t0 + (t1 - t0) * (k + 0.5) / n for k in range(n)]
            frs = grab(video, times, 640, 360)
            out = os.path.join(out_dir, f"3d_{b['id']}.png")
            compose(frs, [f"{tl(t)} +{t - t0:.2f}s" for t in times], 3,
                    f"{b['id']} 3D {tl(t0)}-{tl(t1)}", out)
            index.append({"sheet": out, "beat": b["id"], "kind": "3d"})
        print(b["id"], flush=True)
    zooms = [b for b in beats if b["kind"] == "zoom"]
    for k in range(0, len(zooms), 2):
        pair = zooms[k:k + 2]
        times, labs = [], []
        for z in pair:
            t0, t1 = z["t0"], z["t1"]
            for t, lab in ((t0 - 0.04, "in-0.04"), (t0 + 0.2, "in+0.2"), (t0 + 0.6, "in+0.6"),
                           ((t0 + t1) / 2, "mid"), (t1 - 0.6, "out-0.6"), (t1 - 0.2, "out-0.2"),
                           (t1 - 0.02, "out-0.02"), (t1 + 0.04, "out+0.04")):
                times.append(max(0.0, min(1252.98, t)))
                labs.append(f"{z['id']} {tl(t)} {lab}")
        frs = grab(video, times, W, H)
        ids = "_".join(z["id"] for z in pair)
        out = os.path.join(out_dir, f"zoom_{ids}.png")
        compose(frs, labs, 4, " | ".join(f"{z['id']} {tl(z['t0'])}-{tl(z['t1'])}: {z.get('note', '')[:70]}"
                                          for z in pair), out)
        index.append({"sheet": out, "beat": ids, "kind": "zoom"})
        print(ids, flush=True)
    json.dump(index, open(os.path.join(out_dir, "index.json"), "w"), indent=1)


if __name__ == "__main__":
    main()

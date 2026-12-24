"""Decode a finished video once (NVDEC) into per-frame 160x90 thumbnails + stats for fast QC scans.

Usage (pro-edit venv):
    python frame_scan.py <video.mp4> <out_dir>

Writes into out_dir:
    thumbs_gray.npy   uint8 memmap (N, 90, 160), BT.709 luma 0-255 (full range, computed from rgb24)
    thumbs_rgb_small.npy uint8 (N, 27, 48, 3) tiny colour thumbs (for "which content is this" checks)
    frame_stats.npz   mean_y, p_white (share of px > 220), p_black (< 16), diff_prev (mean |dY|), per frame
Then run luma_report.py on out_dir. A 20:53 4K50 file takes about 2-3 minutes.
"""
import json
import os
import subprocess
import sys
import time

import cv2
import numpy as np

W, H = 160, 90


def probe_frames(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                          "stream=nb_frames,r_frame_rate", "-of", "json", path],
                         capture_output=True, text=True).stdout
    st = json.loads(out)["streams"][0]
    num, den = st["r_frame_rate"].split("/")
    return int(st["nb_frames"]), float(num) / float(den)


def main():
    src, out_dir = sys.argv[1], sys.argv[2]
    os.makedirs(out_dir, exist_ok=True)
    n, fps = probe_frames(src)
    t0 = time.time()
    gray = np.lib.format.open_memmap(os.path.join(out_dir, "thumbs_gray.npy"), mode="w+", dtype=np.uint8,
                                     shape=(n, H, W))
    tiny = np.zeros((n, 27, 48, 3), np.uint8)
    mean_y = np.zeros(n, np.float32)
    p_white = np.zeros(n, np.float32)
    p_black = np.zeros(n, np.float32)
    cmd = ["ffmpeg", "-v", "error", "-hwaccel", "cuda", "-hwaccel_output_format", "cuda", "-i", src,
           "-vf", f"scale_cuda={W}:{H},hwdownload,format=nv12,format=rgb24", "-f", "rawvideo", "-pix_fmt",
           "rgb24", "-"]
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, bufsize=W * H * 3 * 64)
    fsz = W * H * 3
    i = 0
    coef = np.array([0.2126, 0.7152, 0.0722], np.float32)
    while i < n:
        buf = p.stdout.read(fsz)
        if len(buf) < fsz:
            break
        rgb = np.frombuffer(buf, np.uint8).reshape(H, W, 3)
        y = rgb.astype(np.float32) @ coef
        gray[i] = np.clip(y + 0.5, 0, 255).astype(np.uint8)
        tiny[i] = cv2.resize(rgb, (48, 27), interpolation=cv2.INTER_AREA)
        mean_y[i] = y.mean()
        p_white[i] = (y > 220).mean()
        p_black[i] = (y < 16).mean()
        i += 1
        if i % 5000 == 0:
            print(f"{i}/{n} frames, {time.time() - t0:.0f}s", flush=True)
    p.wait()
    n_read = i
    gray.flush()
    g = np.asarray(gray[:n_read], dtype=np.int16)
    diff_prev = np.zeros(n_read, np.float32)
    for a in range(1, n_read, 2000):
        b = min(n_read, a + 2000)
        diff_prev[a:b] = np.abs(g[a:b] - g[a - 1:b - 1]).mean(axis=(1, 2))
    np.save(os.path.join(out_dir, "thumbs_rgb_small.npy"), tiny[:n_read])
    np.savez(os.path.join(out_dir, "frame_stats.npz"), mean_y=mean_y[:n_read], p_white=p_white[:n_read],
             p_black=p_black[:n_read], diff_prev=diff_prev, fps=fps, n=n_read)
    print(f"done: {n_read}/{n} frames in {time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()

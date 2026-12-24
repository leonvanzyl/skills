"""Brightness + flash report from frame_scan.py output.

Usage (pro-edit venv):
    python luma_report.py <scan_dir> <edit_plan.json> <program.json> <out.json> [--jump 60] [--white 200] [--white-s 0.5]

Finds (programme times, 50 fps):
  jumps   : |mean luma(t) - mean luma(t-1)| >= --jump (0-255): hard cuts dark<->bright.
  white   : runs where mean luma >= --white for >= --white-s seconds (sustained near-white screens).
  flashes : 1-2 frame anomalies: frame(s) that differ from both neighbours while the neighbours match each other
            (diff(t-1,t) and diff(t+k,t+k+1) >= 12, diff(t-1,t+k+1) <= 0.35 x that) - a wrong frame / pop.
Each event gets the overlapping edit_plan beats (id, kind) and whether the picture is screen or cam (program items).
"""
import json
import os
import sys

import numpy as np


def arg(name, default):
    return type(default)(sys.argv[sys.argv.index(name) + 1]) if name in sys.argv else default


def main():
    scan, plan_path, prog_path, out = sys.argv[1:5]
    jump = arg("--jump", 60.0)
    white = arg("--white", 200.0)
    white_s = arg("--white-s", 0.5)
    st = np.load(os.path.join(scan, "frame_stats.npz"))
    fps = float(st["fps"])
    y = st["mean_y"].astype(np.float32)
    g = np.load(os.path.join(scan, "thumbs_gray.npy"), mmap_mode="r")
    beats = json.load(open(plan_path, encoding="utf-8"))["beats"]
    items = json.load(open(prog_path, encoding="utf-8"))["items"]

    def beats_at(t0, t1=None):
        t1 = t0 if t1 is None else t1
        return [f"{b['id']}:{b['kind']}" for b in beats if b["t0"] - 0.05 <= t1 and b["t1"] + 0.05 >= t0
                and b["kind"] in ("gfx", "zoom", "cta", "words", "censor", "fix")]

    def src_at(t):
        for it in items:
            if it["t0"] <= t < it["t1"]:
                return "cam" if "WEBCAM" in it["name"] else "screen"
        return "?"

    ev = {"jumps": [], "white": [], "flashes": []}
    dy = np.diff(y)
    for k in np.where(np.abs(dy) >= jump)[0]:
        t = (k + 1) / fps
        ev["jumps"].append({"t": round(t, 2), "frame": int(k + 1), "from": round(float(y[k]), 1),
                            "to": round(float(y[k + 1]), 1), "beats": beats_at(t), "src": src_at(t)})
    hi = y >= white
    k = 0
    while k < len(y):
        if hi[k]:
            j = k
            while j < len(y) and hi[j]:
                j += 1
            if (j - k) / fps >= white_s:
                ev["white"].append({"t0": round(k / fps, 2), "t1": round(j / fps, 2), "s": round((j - k) / fps, 2),
                                    "mean": round(float(y[k:j].mean()), 1), "beats": beats_at(k / fps, j / fps),
                                    "src": src_at(k / fps)})
            k = j
        else:
            k += 1
    n = len(y)
    d1 = np.asarray(st["diff_prev"], np.float32)  # d1[t] = mean|g[t]-g[t-1]|
    for kk in (1, 2):
        for t in range(1, n - kk - 1):
            a = d1[t]
            b = d1[t + kk]
            if a < 12 or b < 12:
                continue
            ref = np.abs(g[t - 1].astype(np.int16) - g[t + kk].astype(np.int16)).mean()
            if ref <= 0.35 * min(a, b):
                ev["flashes"].append({"t": round(t / fps, 2), "frame": t, "frames": kk, "d_in": round(float(a), 1),
                                      "d_out": round(float(b), 1), "d_across": round(float(ref), 1),
                                      "beats": beats_at(t / fps), "src": src_at(t / fps)})
    # isolated single frames between two STILL shots: d(t) and d(t+1) both large, d(t-1) and d(t+2) ~0.
    # Catches a one-frame intermediate state at a cut (a zoom snapping to 1.0 for one frame, a graphic's last frame
    # out of place) that the flash test misses because the shots before and after differ.
    ev["singles"] = []
    for t in range(2, n - 2):
        if d1[t] >= 4 and d1[t + 1] >= 4 and d1[t - 1] < 1.5 and d1[t + 2] < 1.5:
            ev["singles"].append({"t": round(t / fps, 2), "frame": t, "d_in": round(float(d1[t]), 1),
                                  "d_out": round(float(d1[t + 1]), 1), "beats": beats_at(t / fps),
                                  "src": src_at(t / fps)})
    json.dump(ev, open(out, "w"), indent=1)
    for e in ev["singles"]:
        print(f"  SINGLE {e['t']:8.2f} f{e['frame']} in {e['d_in']} out {e['d_out']} {e['src']} {e['beats']}")
    print(f"jumps >= {jump}: {len(ev['jumps'])}; white runs: {len(ev['white'])}; flashes: {len(ev['flashes'])}")
    for e in ev["jumps"]:
        print(f"  JUMP  {e['t']:8.2f} {e['from']:6.1f} -> {e['to']:6.1f} {e['src']:6s} {e['beats']}")
    for e in ev["white"]:
        print(f"  WHITE {e['t0']:8.2f}-{e['t1']:8.2f} ({e['s']}s, mean {e['mean']}) {e['src']} {e['beats']}")
    for e in ev["flashes"]:
        print(f"  FLASH {e['t']:8.2f} x{e['frames']} in {e['d_in']} out {e['d_out']} across {e['d_across']} "
              f"{e['src']} {e['beats']}")


if __name__ == "__main__":
    main()

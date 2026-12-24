"""Scan a master for mouth clicks / pops / digital glitches, digital silence inside speech, and level jumps at cuts.

Usage (pro-edit venv):
    python click_scan.py <master.wav> <program.json> <out_dir> [--thr 30] [--floor -75]

Method
  clicks : 2 ms frames of energy above 3 kHz (4th-order Butterworth HP). excess = frame dB - running median
           over 0.3 s. A hit is a local peak with excess >= --thr and absolute HF level >= --floor dBFS.
           For each hit: burst width (2 ms frames within 10 dB of the peak; a click is <= ~6 ms, sibilance is
           tens of ms), the word it sits in / the gap it sits in (program.json words), and the nearest cut.
           class = 'gap'      (outside every word +-20 ms)            -> likely defect
                   'edge'     (within 60 ms of a word edge, narrow)  -> lip smack / click at a word onset: listen
                   'word-hf'  (inside a word with s/t/ch/sh/z/x/f/k/p/c, wide burst) -> normal speech
                   'word'     (inside a word, narrow burst)          -> suspicious
  silence: runs of 10 ms RMS < -90 dBFS of >= 20 ms inside speech (a word, or a gap < 0.25 s between words).
  cuts   : for every item start (programme cut), broadband RMS of 40 ms before vs after (excluding +-5 ms),
           and the max |sample step| at the cut vs the local median step -> 'jump' if a level step > 10 dB in
           non-speech, or a waveform step > 8x the local median.
Writes clicks.json, silence.json, cuts.json and a short text summary to stdout.
"""
import json
import os
import sys

import numpy as np
import soundfile as sf
from scipy.ndimage import median_filter, maximum_filter
from scipy.signal import butter, sosfiltfilt

HF_CHARS = set("stczxfkp")


def arg(name, default):
    return type(default)(sys.argv[sys.argv.index(name) + 1]) if name in sys.argv else default


def db(x):
    return 10 * np.log10(np.maximum(x, 1e-14))


def main():
    wav, prog_path, out_dir = sys.argv[1:4]
    thr = arg("--thr", 30.0)
    floor = arg("--floor", -75.0)
    os.makedirs(out_dir, exist_ok=True)
    x, sr = sf.read(wav, dtype="float32", always_2d=True)
    x = x.mean(axis=1)
    prog = json.load(open(prog_path, encoding="utf-8"))
    words = prog["words"]
    ws = np.array([w["s"] for w in words])
    we = np.array([w["e"] for w in words])
    cuts = sorted({round(it["t0"], 3) for it in prog["items"] if it["t0"] > 0})

    # ---- clicks
    sos = butter(4, 3000, "highpass", fs=sr, output="sos")
    hp = sosfiltfilt(sos, x).astype(np.float32)
    fl = int(sr * 0.002)
    nf = len(hp) // fl
    e = db((hp[:nf * fl].reshape(nf, fl) ** 2).mean(axis=1))
    med = median_filter(e, size=151, mode="nearest")
    exc = e - med
    peaks = np.where((exc >= thr) & (e >= floor) & (e == maximum_filter(e, size=11)))[0]
    hits = []
    for k in peaks:
        t = (k + 0.5) * fl / sr
        lo = k
        while lo > 0 and e[lo - 1] >= e[k] - 10:
            lo -= 1
        hi = k
        while hi < nf - 1 and e[hi + 1] >= e[k] - 10:
            hi += 1
        width_ms = (hi - lo + 1) * 2
        i_in = np.where((ws - 0.02 <= t) & (t <= we + 0.02))[0]
        prev_i = np.searchsorted(ws, t) - 1
        nxt_i = prev_i + 1
        ctx = " ".join(w["w"] for w in words[max(0, prev_i - 3):nxt_i + 3])
        d_edge = min([abs(t - ws[j]) for j in (prev_i, nxt_i) if 0 <= j < len(words)] +
                     [abs(t - we[j]) for j in (prev_i, nxt_i) if 0 <= j < len(words)])
        near_cut = min(cuts, key=lambda c: abs(c - t)) if cuts else None
        if len(i_in):
            wtxt = words[i_in[0]]["w"]
            if width_ms <= 6 and d_edge <= 0.06:
                cls = "edge"
            elif any(c in HF_CHARS for c in wtxt.lower()) or "ch" in wtxt.lower():
                cls = "word-hf" if width_ms > 6 else "word"
            else:
                cls = "word"
        else:
            wtxt = ""
            cls = "gap" if d_edge > 0.06 or width_ms <= 6 else "edge"
        i0 = max(0, int((t - 0.006) * sr))
        hp_peak = 20 * np.log10(max(float(np.abs(hp[i0:i0 + int(0.012 * sr)]).max()), 1e-7))
        hits.append({"t": round(t, 3), "excess_db": round(float(exc[k]), 1), "hf_dbfs": round(float(e[k]), 1),
                     "hp_peak_dbfs": round(hp_peak, 1),
                     "median_db": round(float(med[k]), 1), "width_ms": int(width_ms), "class": cls, "word": wtxt,
                     "d_word_edge": round(float(d_edge), 3), "context": ctx,
                     "near_cut": float(near_cut) if near_cut is not None else None,
                     "d_cut": round(abs(near_cut - t), 3) if near_cut is not None else None})
    json.dump(hits, open(os.path.join(out_dir, "clicks.json"), "w"), indent=1)

    # ---- cut edges that stop (or start) a sound at full amplitude: a "tk" at the edit.
    # Calibration (Ollama v2, 07:39, the click Leon heard): HP(3k) peak -12 dBFS, 2 ms HF energy -24 dBFS, +54 dB.
    # Word-final t/d releases chopped at a cut measure -30..-40 dBFS: audible on headphones, mild.
    edges = []
    m12 = int(0.012 * sr)
    for c in cuts:
        n = int(round(c * sr))
        pre_hp = hp[max(0, n - m12):n]
        post = x[n + int(0.002 * sr):n + m12]
        post_db = db(np.mean(post ** 2)) if len(post) else -140
        pre_peak = 20 * np.log10(max(float(np.abs(pre_hp).max()) if len(pre_hp) else 0, 1e-7))
        post_hp = hp[n:n + m12]
        prev_x = x[max(0, n - m12):n - int(0.002 * sr)]
        prev_db = db(np.mean(prev_x ** 2)) if len(prev_x) else -140
        post_peak = 20 * np.log10(max(float(np.abs(post_hp).max()) if len(post_hp) else 0, 1e-7))
        pi = np.searchsorted(ws, c) - 1
        word_end_gap = c - we[pi] if 0 <= pi < len(words) else 9
        kind = None
        if pre_peak > -42 and post_db < -75:
            kind = "out-chopped"     # outgoing piece stops at full HF amplitude, then gated silence
        elif post_peak > -42 and prev_db < -75 and not np.any((ws <= c + 0.03) & (ws >= c - 0.01)):
            kind = "in-chopped"      # incoming piece starts on an HF burst that is not a word onset
        if kind:
            edges.append({"t": float(c), "kind": kind, "hp_peak_pre": round(pre_peak, 1),
                          "hp_peak_post": round(post_peak, 1), "word_end_to_cut_s": round(float(word_end_gap), 3),
                          "context": " ".join(w["w"] for w in words[max(0, pi - 3):pi + 3])})
    json.dump(edges, open(os.path.join(out_dir, "cut_edges.json"), "w"), indent=1)

    # ---- digital silence inside speech
    f10 = int(sr * 0.01)
    n10 = len(x) // f10
    r10 = db((x[:n10 * f10].reshape(n10, f10) ** 2).mean(axis=1))
    quiet = r10 < -90
    runs, k = [], 0
    while k < n10:
        if quiet[k]:
            j = k
            while j < n10 and quiet[j]:
                j += 1
            if j - k >= 2:
                runs.append((k * 0.01, j * 0.01))
            k = j
        else:
            k += 1
    sil = []
    for a, b in runs:
        inside = np.any((ws < b) & (we > a))
        pi = np.searchsorted(we, a) - 1
        ni = np.searchsorted(ws, b)
        gap_ok = (0 <= pi < len(words) and ni < len(words) and ws[ni] - we[pi] < 0.25)
        if inside or gap_ok:
            ctx = " ".join(w["w"] for w in words[max(0, pi - 3):ni + 3])
            sil.append({"t0": round(a, 3), "t1": round(b, 3), "ms": round((b - a) * 1000), "in_word": bool(inside),
                        "context": ctx})
    json.dump({"n_runs_total": len(runs), "total_s": round(sum(b - a for a, b in runs), 2), "in_speech": sil},
              open(os.path.join(out_dir, "silence.json"), "w"), indent=1)

    # ---- level jumps / waveform steps at cuts
    out = []
    dx = np.abs(np.diff(x))
    for c in cuts:
        n = int(round(c * sr))
        a = x[max(0, n - int(0.045 * sr)):n - int(0.005 * sr)]
        b = x[n + int(0.005 * sr):n + int(0.045 * sr)]
        if len(a) == 0 or len(b) == 0:
            continue
        la, lb = db(np.mean(a ** 2)), db(np.mean(b ** 2))
        step = float(dx[max(0, n - 3):n + 3].max())
        loc = float(np.median(dx[max(0, n - 2400):n + 2400])) + 1e-9
        in_speech = bool(np.any((ws < c + 0.03) & (we > c - 0.03)))
        flag = (abs(la - lb) > 10 and not in_speech and max(la, lb) > -70) or (step / loc > 8 and step > 0.003)
        pi = np.searchsorted(ws, c) - 1
        ctx = " ".join(w["w"] for w in words[max(0, pi - 3):pi + 4])
        out.append({"t": float(c), "db_before": round(float(la), 1), "db_after": round(float(lb), 1),
                    "step": round(step, 4), "step_ratio": round(step / loc, 1), "in_speech": in_speech,
                    "flag": bool(flag), "context": ctx})
    json.dump(out, open(os.path.join(out_dir, "cuts.json"), "w"), indent=1)

    from collections import Counter
    print("clicks:", len(hits), Counter(h["class"] for h in hits))
    for h in sorted(hits, key=lambda h: -h["excess_db"])[:40]:
        print(f"  {h['t']:8.3f} +{h['excess_db']:4.1f}dB hf {h['hf_dbfs']:6.1f} w{h['width_ms']:3d}ms {h['class']:8s} "
              f"[{h['word']}] cut@{h['d_cut']}s | {h['context']}")
    print("cut edges chopped at full amplitude:", len(edges))
    for ed in sorted(edges, key=lambda d: -max(d["hp_peak_pre"], d["hp_peak_post"]))[:20]:
        print(f"  {ed['t']:8.2f} {ed['kind']:11s} pre {ed['hp_peak_pre']:6.1f} post {ed['hp_peak_post']:6.1f} | "
              f"{ed['context']}")
    print("digital-silence runs:", len(runs), "in speech:", len(sil))
    print("cuts:", len(out), "flagged:", sum(o["flag"] for o in out))


if __name__ == "__main__":
    main()

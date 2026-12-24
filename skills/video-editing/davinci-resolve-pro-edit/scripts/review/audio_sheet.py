"""Spectrogram + waveform panels around given programme times, so audio hits can be judged by eye.

Usage (pro-edit venv):
    python audio_sheet.py <master.wav> <program.json> <out_prefix> <times.json> [--win 0.35] [--per 12]

times.json: [{"t": 948.357, "label": "click +45dB"}, ...] (or a plain list of numbers).
Each panel: waveform (top, dBFS-scaled envelope + raw), spectrogram 0-16 kHz (bottom), programme words under it
(from program.json), cut lines (item t0) in red, the hit in yellow. Writes <out_prefix>_01.png, _02.png, ...
"""
import json
import sys

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import soundfile as sf
from scipy.signal import spectrogram


def arg(name, default):
    return type(default)(sys.argv[sys.argv.index(name) + 1]) if name in sys.argv else default


def main():
    wav, prog_path, prefix, times_path = sys.argv[1:5]
    win = arg("--win", 0.35)
    per = arg("--per", 12)
    prog = json.load(open(prog_path, encoding="utf-8"))
    words = prog["words"]
    cuts = sorted({it["t0"] for it in prog["items"]})
    items = json.load(open(times_path, encoding="utf-8"))
    items = [i if isinstance(i, dict) else {"t": i, "label": ""} for i in items]
    info = sf.info(wav)
    sr = info.samplerate
    cols = 3
    for page in range(0, len(items), per):
        chunk = items[page:page + per]
        rows = (len(chunk) + cols - 1) // cols
        fig, axes = plt.subplots(rows * 2, cols, figsize=(cols * 6.4, rows * 4.2),
                                 gridspec_kw={"height_ratios": [1, 2] * rows})
        axes = np.atleast_2d(axes)
        for k, it in enumerate(chunk):
            r, c = divmod(k, cols)
            a0 = max(0.0, it["t"] - win)
            a1 = it["t"] + win
            x, _ = sf.read(wav, start=int(a0 * sr), stop=int(a1 * sr), dtype="float32", always_2d=True)
            x = x.mean(axis=1)
            tt = a0 + np.arange(len(x)) / sr
            axw = axes[r * 2, c]
            axs = axes[r * 2 + 1, c]
            axw.plot(tt, x, lw=0.4, color="#333")
            pk = max(1e-4, float(np.abs(x).max()))
            axw.set_ylim(-pk * 1.05, pk * 1.05)
            axw.set_xlim(a0, a1)
            axw.set_xticks([])
            axw.set_yticks([])
            axw.set_title(f"{it['t']:.3f}s  {it.get('label', '')}  (peak {20 * np.log10(pk):.0f} dBFS)", fontsize=8)
            f, st, S = spectrogram(x, sr, nperseg=256, noverlap=192)
            S = 10 * np.log10(S + 1e-14)
            axs.pcolormesh(a0 + st, f / 1000, S, vmin=S.max() - 80, vmax=S.max(), shading="auto", cmap="magma")
            axs.set_ylim(0, 16)
            axs.set_xlim(a0, a1)
            axs.tick_params(labelsize=6)
            for cu in cuts:
                if a0 <= cu <= a1:
                    axw.axvline(cu, color="red", lw=1)
                    axs.axvline(cu, color="red", lw=1)
            axs.axvline(it["t"], color="yellow", lw=0.8, ls="--")
            for w in words:
                if w["e"] >= a0 and w["s"] <= a1:
                    axs.axvspan(max(a0, w["s"]), min(a1, w["e"]), ymin=0, ymax=0.06, color="cyan", alpha=0.5)
                    axs.text(max(a0, w["s"]), 14.5, w["w"], color="white", fontsize=7, clip_on=True)
        for k in range(len(chunk), rows * cols):
            r, c = divmod(k, cols)
            axes[r * 2, c].axis("off")
            axes[r * 2 + 1, c].axis("off")
        fig.tight_layout()
        out = f"{prefix}_{page // per + 1:02d}.png"
        fig.savefig(out, dpi=80)
        plt.close(fig)
        print(out)


if __name__ == "__main__":
    main()

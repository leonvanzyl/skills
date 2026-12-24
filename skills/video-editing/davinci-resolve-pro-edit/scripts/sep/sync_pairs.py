"""Sync each DESKTOP/WEBCAM pair by their audio (both files carry the same mic).
5 ms log-RMS envelope cross-correlation over +-3 s at 5 windows (one window on short files), the median lag, then a
sample-level refine on the raw waveform around it. Raw-waveform correlation alone fails (r 0.02); this gives r 0.99+.
  python scripts/sep/sync_pairs.py [sources_dir] [out.json]      (default: project.json sources_dir, sync.json)
-> sync.json {stamp: {webcam, desktop, offset_s (desktop_t = webcam_t + offset), offset_frames (at the timeline fps),
   r_env, r_wave, windows, dur_webcam, dur_desktop}}. Check every r_wave; a pair under ~0.9 needs a look.
WEBCAM files without a DESKTOP partner are listed and skipped (a camera-only take: cut it in as webcam on V1)."""
import sys, os
import numpy as np
from pathlib import Path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as K

SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else K.SRC
OUT = sys.argv[2] if len(sys.argv) > 2 else 'sync.json'


def env(x, hop=80):
    n = len(x) // hop
    return np.log(np.sqrt((x[:n * hop].reshape(n, hop) ** 2).mean(1) + 1e-10))


def xcorr_lag(a, b, maxlag):
    """lag L in [0, 2*maxlag] maximising corr(a[t], b[t+L])"""
    from numpy.fft import rfft, irfft
    a = (a - a.mean()) / (a.std() + 1e-9); b = (b - b.mean()) / (b.std() + 1e-9)
    N = 1 << int(np.ceil(np.log2(len(a) + len(b) + 1)))
    c = irfft(np.conj(rfft(a, N)) * rfft(b, N), N)
    vals = c[:2 * maxlag + 1] / len(a)
    k = int(np.argmax(vals))
    return k, float(vals[k])


res, alone = {}, []
for wc in sorted(f for f in SRC.glob(K.WEBCAM + '*') if f.suffix.lower() in K.VIDEO_EXT):
    dks = [f for f in SRC.glob(Path(K.desktop_of(wc.name)).stem + '.*') if f.suffix.lower() in K.VIDEO_EXT]
    if not dks: alone.append(wc.name); continue
    dk = dks[0]; st = K.stamp(wc.name)
    a, b = K.audio(wc), K.audio(dk)
    ea, eb = env(a), env(b)
    L = len(ea); HW = min(3000, int(L * 0.3))             # 30 s windows (shorter on short files)
    wins = []
    for c in (np.linspace(0.15, 0.85, 5) if L > 9000 else [0.5]):
        s = int(c * L) - HW; e = s + 2 * HW
        if s < 0 or e + 700 > len(eb):
            s = 700; e = min(L, len(eb)) - 700              # short file: one window over all of it
            if e - s < 1000: s, e = 300, min(L, len(eb)) - 300
        ML = min(600, s)
        lag, r = xcorr_lag(ea[s:e], eb[s - ML: e + ML], ML)
        wins.append((lag - ML, r))
    lag_env = int(np.median([w[0] for w in wins]))
    base = lag_env * 80; mid = len(a) // 2; hw = min(10 * K.SR, len(a) // 3)
    lag2, r2 = xcorr_lag(a[mid - hw: mid + hw], b[mid - hw + base - 400: mid + hw + base + 400], 800)
    off = (base + lag2 - 400) / K.SR
    res[st] = {'webcam': str(wc), 'desktop': str(dk), 'offset_s': off, 'offset_frames': off * K.FPS,
               'r_env': float(np.median([w[1] for w in wins])), 'r_wave': r2, 'windows': wins,
               'dur_webcam': len(a) / K.SR, 'dur_desktop': len(b) / K.SR}
    print(f'{st}: desktop = webcam {off:+.4f}s ({off * K.FPS:+.2f} frames)  env lags {[w[0] for w in wins]}  '
          f'r_env {res[st]["r_env"]:.3f} r_wave {r2:.3f}' + ('   <- CHECK' if r2 < 0.9 else ''))
K.jsave(res, OUT, indent=1)
if alone: print('WEBCAM without a DESKTOP partner (skipped):', alone)
print(len(res), 'pairs ->', OUT)

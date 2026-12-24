"""A demo recorded as an OBS composite MKV with desktop audio holds the ONLY copy of the other voice (an agent, a TTS, a
call: the webcam mic is gated while it speaks; separate-sources.md rule 6). Align each MKV to the WEBCAM file recorded at
the same time, and measure what its audio holds: the mic (gain, coherence) and the residual once the mic is removed (the
other voice) per 0.5 s, to find the turns and to set the clip volume (measure it AFTER the user's chain).
  python scripts/sep/mkv_align.py <mkv> <webcam> [<mkv> <webcam> ...]   -> mkv_sync.json
  {mkv name: {webcam, offset_s (mkv_t = webcam_t + offset), offset_frames, gain, r_env, r_wave, rows: [t, mic dB, mkv dB, residual dB]}}"""
import os, sys
import numpy as np
from pathlib import Path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as K

SR = K.SR


def env(x, hop=80):
    n = len(x) // hop
    return np.log(np.sqrt((x[:n * hop].reshape(n, hop) ** 2).mean(1)) + 1e-5)


def xc(a, b, maxlag):
    """lag L in [-maxlag, maxlag] maximising corr(a[t], b[t+L])"""
    a = (a - a.mean()) / (a.std() + 1e-9); b = (b - b.mean()) / (b.std() + 1e-9); best = (-9, 0)
    for L in range(-maxlag, maxlag + 1):
        aa, bb = (a, b[L:]) if L >= 0 else (a[-L:], b)
        n = min(len(aa), len(bb)); r = float(np.dot(aa[:n], bb[:n]) / n)
        if r > best[0]: best = (r, L)
    return best[1], best[0]


args = sys.argv[1:]
if not args or len(args) % 2: sys.exit(__doc__)
out = K.jload('mkv_sync.json', {})
for mkv, wc in zip(args[::2], args[1::2]):
    m, w = K.audio(mkv), K.audio(wc)
    L, r = xc(env(w), env(m), 1000); base = L * 80                    # 5 ms hops
    wa = w[SR * 2: SR * 17]; best = (-9, 0)
    for d in range(-200, 201):                                         # sample refine
        s = SR * 2 + base + d
        if s < 0: continue
        mb = m[s: s + len(wa)]
        if len(mb) < len(wa): continue
        rr = float(np.dot(wa, mb) / (np.linalg.norm(wa) * np.linalg.norm(mb) + 1e-9))
        if rr > best[0]: best = (rr, d)
    lag = base + best[1]; off = lag / SR
    s0 = max(0, -lag); n = min(len(w) - s0, len(m) - (s0 + lag))
    ww = w[s0: s0 + n]; mm = m[s0 + lag: s0 + lag + n]
    g = float(np.dot(ww, mm) / (np.dot(ww, ww) + 1e-9)); res = mm - g * ww
    db = lambda x: round(float(20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9)), 1)
    blk = SR // 2; rows = [[round((s0 + k * blk) / SR, 2), db(ww[k * blk:(k + 1) * blk]), db(mm[k * blk:(k + 1) * blk]), db(res[k * blk:(k + 1) * blk])]
                           for k in range(n // blk)]
    out[Path(mkv).name] = {'webcam': str(wc), 'offset_s': off, 'offset_frames': off * K.FPS, 'gain': g, 'r_env': r, 'r_wave': best[0], 'rows': rows}
    print(f'{Path(mkv).name}: mkv_t = webcam_t {off:+.4f}s ({off * K.FPS:+.2f} fr)  r_env {r:.3f}  r_wave {best[0]:.3f}  '
          f'mic gain in mkv {g:.3f} ({20 * np.log10(abs(g) + 1e-9):+.1f} dB) | residual > -45 dB in {sum(1 for x in rows if x[3] > -45)} of {len(rows)} half-seconds')
K.jsave(out, 'mkv_sync.json', indent=1)

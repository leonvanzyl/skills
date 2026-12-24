"""The finished voice, measured: quiet stretches (his kept pauses run to ~400 ms; more is a hole), peak and loudness.
What it SAYS is checked by CrisperWhisper: scripts/listen.py check <sk> (cut.sh runs both). usage: python scripts/verify_voice.py [s1 ...]"""
import json, sys, numpy as np, soundfile as sf, pyloudnorm as pyln
C = json.load(open('cut.json', encoding='utf-8'))
for sk in sys.argv[1:] or C:
    x, sr = sf.read(f'{sk}/voice.wav'); m = x.mean(1); h = sr // 100; n = len(m) // h; db = 20 * np.log10(np.sqrt((m[:n * h].reshape(n, h) ** 2).mean(1)) + 1e-9)
    q, r = [], None
    for j in range(n):
        if db[j] < -45: r = j if r is None else r
        else:
            if r is not None and r > 5 and j - r > 45: q.append((round(r / 100, 2), (j - r) * 10))
            r = None
    print(f'== {sk} {len(m) / sr:.2f} s, {pyln.Meter(sr).integrated_loudness(x):.1f} LUFS, peak {20 * np.log10(np.abs(x).max()):.1f} dBFS, quiet over 450 ms: {q or "none"}')

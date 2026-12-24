"""Sample-level repairs on the voice stem before master.py build: clicks and mouth ticks in pauses, and word-final t/d
releases chopped by a cut. They live in the MASTER (Resolve's API can't edit audio inside a clip), listed in
audio_repairs.json so every later build re-applies them; the report and the edit's notes say so.

  python scripts/stem_repairs.py <stem in> <stem out> [--repairs audio_repairs.json]
audio_repairs.json: [{"kind": "dip", "t0": 116.675, "t1": 116.725, "why": "..."},     programme seconds
                     {"kind": "fade_out", "t": 55.94, "ms": 8, "why": "..."},          the last ms before a cut
                     {"kind": "fade_in", "t": 504.62, "ms": 5, "why": "..."}]          the first ms after a cut
A dip lowers [t0, t1] by gain_db (default -20 dB: down to the room tone around it, not to digital silence) with 2 ms
ramps, only if the tick's HF peak is >= 12 dB above the HF 40 ms either side and the 40 ms before is a pause (< -45 dBFS): a tick inside
speech is reported and left alone. Every repair is measured before/after in ABSOLUTE terms: the peak 2 ms HF (>3 kHz) RMS in
the window (dips) or in the last 4 ms before the cut (fades). (A level relative to the local median is useless for checking
a repair: lowering the burst lowers the median too.)
Run the QC click scan on the voice STEM and the SFX layers separately: a typing SFX key in a pause looked like a mouth click on
the master (Ollama v3 review, 05:52)."""
import json, sys
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt

a = sys.argv; src, dst = a[1], a[2]
R = json.load(open(a[a.index('--repairs') + 1] if '--repairs' in a else 'audio_repairs.json', encoding='utf-8'))
x, sr = sf.read(src, dtype='float32', always_2d=True); y = x.copy()
lvl = lambda v: 20 * np.log10(np.sqrt(np.mean(v ** 2)) + 1e-12)
S = lambda t: int(round(t * sr))
sos = butter(4, 3000, 'hp', fs=sr, output='sos')


def hfpeak(sig, a, b):
    """peak 2 ms HF (>3 kHz) RMS in dBFS between seconds a and b"""
    s0 = S(a - 0.05); h = sosfilt(sos, sig[s0:S(b + 0.05), 0])[S(0.05):S(0.05) + S(b - a)]; w = int(0.002 * sr); n = max(1, len(h) // w)
    return float((20 * np.log10(np.sqrt((h[:n * w].reshape(n, w) ** 2).mean(1)) + 1e-12)).max())


done = []
for r in R:
    if r['kind'] == 'dip':
        s0, s1 = S(r['t0']), S(r['t1']); ctx = lvl(y[s0 - S(0.04):s0])                 # the pause before the tick (full band)
        before = hfpeak(y, r['t0'], r['t1'])                                              # the tick vs its surroundings in HF:
        hctx = max(hfpeak(y, r['t0'] - 0.04, r['t0'] - 0.004), hfpeak(y, r['t1'] + 0.004, r['t1'] + 0.04))   # a 2 ms click is
        if ctx > -45 or before - hctx < 12:                                               # diluted in a full-band RMS
            done.append(dict(r, status=f'SKIPPED: pause {ctx:.1f} dBFS, tick HF {before:.1f} vs around {hctx:.1f}')); continue
        ramp = int(0.002 * sr); g = np.full(s1 - s0, 10 ** (r.get('gain_db', -20) / 20), np.float32)
        g[:ramp] = np.linspace(1, g[ramp], ramp); g[-ramp:] = np.linspace(g[-ramp - 1], 1, ramp)
        y[s0:s1] *= g[:, None]
        done.append(dict(r, status='ok', hf_before=round(before, 1), hf_after=round(hfpeak(y, r['t0'], r['t1']), 1), context_dbfs=round(float(ctx), 1)))
    elif r['kind'] in ('fade_out', 'fade_in'):
        n = S(r.get('ms', 8) / 1000); c = S(r['t'])
        win = (r['t'] - 0.004, r['t']) if r['kind'] == 'fade_out' else (r['t'], r['t'] + 0.004)
        before = hfpeak(y, *win)
        if r['kind'] == 'fade_out': y[c - n:c] *= np.cos(np.linspace(0, np.pi / 2, n))[:, None]
        else: y[c:c + n] *= np.sin(np.linspace(0, np.pi / 2, n))[:, None]
        done.append(dict(r, status='ok', hf_before=round(before, 1), hf_after=round(hfpeak(y, *win), 1)))
sf.write(dst, y, sr, subtype='PCM_24')
for d in done:
    t = d.get('t', d.get('t0'))
    print(f"{int(t // 60)}:{t % 60:06.3f} {d['kind']:8s} {d['status']:6s} HF {d.get('hf_before', '')} -> {d.get('hf_after', '')} dBFS  {d.get('why', '')[:60]}")
json.dump(done, open(dst + '.repairs.json', 'w'), indent=1, default=float)
print(sum(d['status'] == 'ok' for d in done), 'of', len(done), 'repairs applied ->', dst)

"""Scene-based rebuild, the voice stem: splice ranged Resolve renders into the previous version's stem instead of
re-rendering all of it.

Why it is safe: Resolve's render of the user's voice chain is not deterministic (two renders of the same range differ by
~-78 dBFS on average, peaks ~-42 dBFS: an adaptive / AI effect in the chain), so a full re-render is not "more correct" than a
ranged one. What must not happen is an audible seam: seams go into a quiet gap (< -50 dBFS in both renders) near each range
edge, with a 20 ms equal-power crossfade, and every seam is checked (no step or click).

  1. in Resolve, per voice range [f0, f1) from changes_<tag>.json 'voice' (frames), render with rs_stem.py:
       NAME = f'stem_r{f0:06d}'; KEEP = 'base'; RANGE = (f0 - PRE*50, f1 + POST*50)      PRE = 4 s, POST = 3 s
  2. python scripts/stem_splice.py --base <prev stem_base.wav> --changes changes_<tag>.json --parts <_deliver dir> --out <stem_base.wav>
If the programme length changed (a ripple), splice only works up to the ripple; render the stem in full instead."""
import json, os, sys
import numpy as np, soundfile as sf
FPS, PRE, POST, XF = 50, 4.0, 3.0, 0.020

a = sys.argv; arg = lambda k: a[a.index(k) + 1]
base, sr = sf.read(arg('--base'), dtype='float32', always_2d=True)
ch = json.load(open(arg('--changes'))); parts = arg('--parts'); out = base.copy()
if ch['ripple_from'] is not None: sys.exit('the programme length changed: render the voice stem in full (rs_stem.py RANGE=None)')
win = int(0.01 * sr)
lvl = lambda x: 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-12)


def quiet_point(x, y, lo, hi, prefer_late):
    """the seam: a 30 ms window where BOTH renders are quiet. The latest (before a range) / earliest (after) window under
    -50 dBFS, else the quietest one under -40 dBFS (99% of 3 s stretches of a voice stem have a pause under -50)"""
    cands = []
    for i in range(lo, hi - 3 * win, win):
        cands.append((max(lvl(x[i:i + 3 * win]), lvl(y[i:i + 3 * win])), i + win))
    good = [c for c in cands if c[0] < -50]
    if good: return (max if prefer_late else min)(good, key=lambda c: c[1])[1]
    best = min(cands) if cands else None
    return best[1] if best and best[0] < -40 else None


report = []
for f0, f1 in ch['voice']:
    p = os.path.join(parts, f'stem_r{f0:06d}.wav')
    part, sr2 = sf.read(p, dtype='float32', always_2d=True); assert sr2 == sr
    s0 = int((f0 / FPS - PRE) * sr); s0 = max(0, s0)
    seg = np.zeros_like(base[s0:s0 + len(part)]); seg[:len(part)] = part[:len(seg)]
    old = base[s0:s0 + len(seg)]
    a_in = quiet_point(old, seg, int(0.5 * sr), int(PRE * sr), True)           # in the pre-roll, after 0.5 s of warm-up
    a_out = quiet_point(old, seg, len(seg) - int(POST * sr), len(seg), False)
    if a_in is None or a_out is None:
        sys.exit(f'range {f0}-{f1}: no quiet gap for a seam within the pre/post-roll - widen PRE/POST or render the stem in full')
    x = int(XF * sr); t = np.linspace(0, np.pi / 2, x)[:, None]
    mix = old.copy(); mix[a_in + x:a_out - x] = seg[a_in + x:a_out - x]
    mix[a_in:a_in + x] = old[a_in:a_in + x] * np.cos(t) + seg[a_in:a_in + x] * np.sin(t)
    mix[a_out - x:a_out] = seg[a_out - x:a_out] * np.cos(t) + old[a_out - x:a_out] * np.sin(t)
    out[s0:s0 + len(seg)] = mix
    seams = []
    for sp, ref in ((s0 + a_in, base), (s0 + a_out, base)):                       # seam check: level + the largest sample step,
        w = out[sp - x:sp + x]; r = ref[sp - x:sp + x]                            # against the old stem's own step there
        seams.append(dict(t=round(float(sp / sr), 3), level_dbfs=round(float(lvl(w)), 1),
                          step=round(float(np.abs(np.diff(w, axis=0)).max()), 5), step_before=round(float(np.abs(np.diff(r, axis=0)).max()), 5)))
    report.append(dict(range=[f0, f1], seams=seams))
    print(f'range {f0 / FPS:.2f}-{f1 / FPS:.2f} s: spliced {(a_out - a_in) / sr:.2f} s, seams',
          ', '.join(f"{s['t']:.2f} s ({s['level_dbfs']} dBFS, step {s['step']} vs {s['step_before']} before)" for s in seams))
sf.write(arg('--out'), out, sr, subtype='PCM_24')
json.dump(report, open(arg('--out') + '.splice.json', 'w'), indent=1)
ok = all(s['level_dbfs'] < -40 and s['step'] <= 1.5 * s['step_before'] + 1e-4 for r in report for s in r['seams'])
print('->', arg('--out'), '| seams clean (quiet, no step beyond the original):', ok)
if not ok: sys.exit('a seam is not clean - inspect it or render the stem in full')

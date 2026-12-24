"""Clipped word edges that sibilant_fix.py misses ("the 's' is cut off" in 'branch', "'change' ends too soon"): a word's
last sound can be an affricate or stop RELEASE 40-120 ms after a quiet closure ('change' -> the 'dge' burst), or a voiced
tail under -42 dBFS. For every piece edge of fc/tight.json:
  END: sound (broadband RMS or 4 kHz+ energy above the file's floor + ABOVE dB) starting within LEAD after the cut and
       ENDING inside TAIL_MAX (quiet gaps <= BRIDGE bridged) -> extend to its end + PAD, never past the next word's
       start - 30 ms (the clip's words), the next piece of the same clip, or +MAXE.
  START: the mirror image, capped at HEAD_MAX / MAXS and the previous word's end + 30 ms.
Writes fc/tight.json (the previous one kept as fc/tight_preguard.json); --dry prints only. Prints programme times.
  python scripts/sep/edge_guard.py [--dry]        (after sibilant_fix.py, before tight_patch.py)"""
import sys, os, shutil
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as K

FPS = K.FPS
LEAD, BRIDGE, QUIET_END, PAD, MAXE, MAXS = 0.07, 0.07, 0.08, 0.03, 0.30, 0.20
TAIL_MAX, HEAD_MAX, ABOVE = 0.18, 0.12, 16
tight, items, segs, _ = K.fc()
A = {}
def act_of(wc):
    if wc not in A:
        r, h = K.rms_db(wc), K.hf_db(wc)
        A[wc] = (r > max(np.percentile(r, 10) + ABOVE, -54)) | (h > max(np.percentile(h, 10) + ABOVE, -64))
    return A[wc]
WORDS = {}
for i, it in items.items():
    if i in segs: WORDS.setdefault(it['file'], []).extend((w['s'] + it['src_in'] / FPS, w['e'] + it['src_in'] / FPS) for w in segs[i]['words'])
for f in WORDS: WORDS[f].sort()


def run_end(act, j0, lim, cap):
    """from window j0 forward: the end of a sound that starts within LEAD (gaps <= BRIDGE bridged), or None"""
    first = next((j for j in range(j0, min(lim, j0 + int(LEAD * 100))) if act[j]), None)
    if first is None: return None
    j, last, gap, ended = first, first, 0, False
    while j < lim:
        if act[j]: last, gap = j, 0
        else:
            gap += 1
            if gap > int(BRIDGE * 100) and gap >= int(QUIET_END * 100): ended = True; break
        j += 1
    if not ended or (last + 1 - j0) > int(cap * 100): return None        # runs on: a breath or the next sound, not a tail
    return last + 1


starts = K.piece_starts(tight); out, log = [], []
for k, p in enumerate(tight):
    it = items[p['seg']]; wc = it['file']; act = act_of(wc); ws = WORDS.get(wc, [])
    nxt = tight[k + 1] if k + 1 < len(tight) and tight[k + 1]['seg'] == p['seg'] else None
    prv = tight[k - 1] if k > 0 and tight[k - 1]['seg'] == p['seg'] else None
    s, e = p['s'] / FPS, p['e'] / FPS
    nw = min([a for a, b in ws if a > e - 0.005] + [1e9])
    lim_t = min(e + MAXE, nw - 0.03, (nxt['s'] / FPS) if nxt else 1e9)
    if lim_t > e + 0.02:
        end = run_end(act, int(round(e * 100)), int(lim_t * 100) + int(QUIET_END * 100), TAIL_MAX)
        if end is not None and end / 100 > e + 0.02:
            ne = min(int(np.ceil((end / 100 + PAD) * FPS)), int(np.floor(lim_t * FPS)))
            if ne > p['e']: log.append((starts[k] + (p['e'] - p['s']) / FPS, p['seg'], 'END', (ne - p['e']) / FPS)); e = ne / FPS
    pw = max([b for a, b in ws if b < s + 0.005] + [-1e9])
    lim_b = max(s - MAXS, pw + 0.03, (prv['e'] / FPS) if prv else -1e9)
    if lim_b < s - 0.02:
        j0 = int(round(s * 100)) - 1; jl = int(np.ceil(lim_b * 100))
        rev = act[max(0, jl):j0 + 1][::-1]
        endr = run_end(rev, 0, len(rev), HEAD_MAX)
        if endr is not None and endr / 100 > 0.02:
            ns = max(int(np.floor((s - endr / 100 - PAD) * FPS)), int(np.ceil(lim_b * FPS)))
            if ns < p['s']: log.append((starts[k], p['seg'], 'START', (p['s'] - ns) / FPS)); s = ns / FPS
    out.append(dict(p, s=int(round(s * FPS)), e=int(round(e * FPS))))
for t, seg, side, d in log: print(f"{K.mmss(t)}  #{seg:<5d} {side:5s} +{d:.2f}s")
print(len(log), 'edges extended,', f"+{sum(d for *_, d in log):.2f} s")
if '--dry' not in sys.argv:
    shutil.copy('fc/tight.json', 'fc/tight_preguard.json'); K.jsave(out, 'fc/tight.json')

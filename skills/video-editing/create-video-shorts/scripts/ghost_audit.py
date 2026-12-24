"""ghost audit by measurement. A 'ghost' = an output frame that blends two different source states (a clip
frame, a counter value, a typed character) because the change fell inside the full render's 3-capture blend window
(render_full.sh: output frame n = the 240 fps captures at n/60 - 4.2 ms, n/60, n/60 + 4.2 ms; graphics.md "Timing on the
output grid"). Run it on gfx/out60/<id>.mp4 of every composition with counters, typing or footage before finish.sh.

Per pixel, over five consecutive output frames v[n-2..n+2] (gray, 540x960): a GHOST at frame n is a step change that is
split over two frames - flat before (|v[n-1]-v[n-2]| <= FLAT), flat after (|v[n+2]-v[n+1]| <= FLAT), and the jump from
v[n-1] to v[n+1] (>= JUMP) passes THROUGH v[n] with both partial steps >= PART and the same sign. A clean step puts the
whole jump between two frames (one partial step ~0); camera moves, fades and landings change over many frames and fail
the 'flat' tests. A frame is reported when >= MINPX pixels ghost; 'vis' = the largest min(|v[n]-v[n-1]|, |v[n]-v[n+1]|)
on its ghost pixels (how far the ghost frame sits from the nearest clean neighbour, 0-255), 'px' = ghost pixel count.
The tell of the 4x render's blend: on a ghost frame r = (v[n]-v[n-1])/(v[n+1]-v[n-1]) is ONE value, 1/3 or 2/3, on every
ghost pixel (all of them switched at the same sub-frame). Moving edges (legit motion blur) give a spread of r. A frame
counts as a switch ghost when >= CLUSTER of its candidate pixels sit within +-0.07 of the same third, and only ghost
pixels in a STILL neighbourhood count (in the 60x60 px around each 20x20 cell, ghost px >= STILL x the px that move
between n-2/n-1 or n+1/n+2): a card or camera in flight is motion blur, not a content switch. A clip that ghosts on EVERY
frame (a 60 fps <video> not on the 240 grid) alternates and fails the 'flat' tests: page() converts clips for you. Frames with vis < VIS
(a 1 px text snap while the camera drifts, ~7% contrast) are counted apart as 'snaps', not ghosts.
usage: python scripts/ghost_audit.py file1.mp4 [file2.mp4 ...]   (prints one line per file + ghost frames; then ghost_sheet.py)"""
import sys, subprocess, numpy as np

W_, H_ = 540, 960
FLAT, JUMP, PART, MINPX, CLUSTER, STILL, VIS = 4, 36, 12, 24, 0.8, float(__import__("os").environ.get("STILL", 1.0)), 40


def frames(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-vf', f'scale={W_}:{H_}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'],
                         capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, H_, W_).astype(np.int16)


def audit(path):
    f = frames(path)
    out, snaps = [], []
    for n in range(2, len(f) - 2):
        a2, a1, g, b1, b2 = f[n - 2], f[n - 1], f[n], f[n + 1], f[n + 2]
        d1, d2 = g - a1, b1 - g
        m = ((np.abs(a1 - a2) <= FLAT) & (np.abs(b2 - b1) <= FLAT) & (np.abs(b1 - a1) >= JUMP)
             & (np.abs(d1) >= PART) & (np.abs(d2) >= PART) & (np.sign(d1) == np.sign(d2)))
        k = int(m.sum())
        if k >= MINPX:
            r = (d1[m] / (b1 - a1)[m])
            c1, c2 = (np.abs(r - 1 / 3) <= 0.07), (np.abs(r - 2 / 3) <= 0.07)
            sel = c1 if c1.sum() >= c2.sum() else c2
            if sel.mean() < CLUSTER: continue
            mm = np.zeros_like(m); mm[m] = sel
            mov = ((np.abs(a1 - a2) > FLAT) | (np.abs(b2 - b1) > FLAT)) & ~mm
            G = mm.reshape(48, 20, 27, 20).sum((1, 3)).astype(float); Mv = mov.reshape(48, 20, 27, 20).sum((1, 3)).astype(float)
            pad = lambda X: np.pad(X, 1)
            nb = lambda X: sum(pad(X)[1 + dy:49 + dy, 1 + dx:28 + dx] for dy in (-1, 0, 1) for dx in (-1, 0, 1))
            ok = (G > 0) & (nb(G) >= STILL * nb(Mv))
            mm &= np.kron(ok, np.ones((20, 20), bool))
            if mm.sum() < MINPX: continue
            vis = int(np.minimum(np.abs(d1), np.abs(d2))[mm].max())
            ys, xs = np.nonzero(mm)
            if vis < VIS: snaps.append(n); continue
            out.append((n, int(mm.sum()), vis, '1/3' if sel is c1 else '2/3', (int(xs.min() * 2), int(ys.min() * 2), int(xs.max() * 2), int(ys.max() * 2))))
    return len(f), out, snaps


if __name__ == '__main__':
    for p in sys.argv[1:]:
        nf, g, sn = audit(p)
        name = p.replace('\\', '/').split('/')[-1]
        if not g:
            print(f'{name}: {nf} frames, CLEAN ({len(sn)} low-contrast snap frames)'); sys.stdout.flush(); continue
        print(f'{name}: {nf} frames, GHOSTED on {len(g)} frame(s) ({len(sn)} snaps): max vis {max(x[2] for x in g)}, max px {max(x[1] for x in g)}')
        for n, k, vis, th, bb in g[:60]:
            print(f'   frame {n} ({n / 60:.3f} s): {k} px at {th}, vis {vis}, bbox(1080 layout) {bb}')
        sys.stdout.flush()

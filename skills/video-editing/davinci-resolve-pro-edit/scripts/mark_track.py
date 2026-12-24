"""Check that every zoom mark sits on its target for its whole visible time, and make it follow the target if the target
moves (Claude streaming output, a page scroll, a jump cut that shifts the picture).

For every zoom beat and mark: the V1 source frames across the mark's visible span (t .. t_out + the fade) are decoded once
per beat (zoom.py's own frame-exact path) and the rect (+ a small pad) on the mark's first frame is located in every later
frame (grayscale normalised cross-correlation: a half-resolution search around the last position, +-SY px vertically and
+-SX px horizontally, refined at full resolution; a quarter-resolution search of the whole frame when the local one fails).
  STATIC     never beyond MOVE_PX from where it started
  MOVED      follows well (score >= GOOD the whole time) and moves beyond MOVE_PX -> a track
  LOST       the target is replaced or scrolls out (score < LOST_SCORE while the mark is up)
  MISPLACED  the rect is mostly flat background on the mark's first frame (no text/edges)
Fixes for MISPLACED / LOST marks are decided by hand and kept below in FIXES (rect / t_out overrides; a fixed rect is then
tracked like any other). Every fix and every track goes to mark_tracks.json, which zoom.py merges into the plan's marks
by index at load (edit_plan.json is never touched).

usage: python scripts/mark_track.py [zNN ...] [--jobs 8] [--no-sheet]
  -> chk/marks/report.txt          every mark: beat, index, type, programme times, class, max offset, min score
     chk/marks/raw/<id>.json       per-frame measurements
     chk/marks/sheet_first_*.jpg   every mark at its first fully swept-in frame, band drawn (zoom.py's Painter)
     chk/marks/sheet_track_*.jpg   non-static marks at start / around cuts and jumps / middle / end
     mark_tracks.json              {"zNN": {"<mark index>": {"track": [[t, dx, dy], ...] | "rect": [..] | "t_out": x, "of": {..}}}}
Only the beats named are re-measured (default: all); entries of other beats in mark_tracks.json are kept."""
import sys, os, json, math
import numpy as np, cv2
sys.path.insert(0, 'scripts'); import config as C, media as M

PAD = 6                 # template pad around the rect (source px)
SX, SY = 160, 400       # local search: +- px around the last position
MOVE_PX = 4             # STATIC up to this offset
GOOD = 0.80             # a frame where the target is followed
LOST_SCORE = 0.60       # below this while the mark is up: the target is gone
FADE = 0.25             # zoom.py fades a mark out over 0.25 s after t_out (drawn until t_out + 0.3)
SIMPLIFY = 1.5          # keyframe simplification tolerance (px); the brief allows 3
OUT = 'chk/marks'

# Hand-decided fixes (beat -> mark index -> override), applied before measuring; decided from the report + sheets.
# Rects measured on the source (text-line rows and word columns at the mark's last visible frame).
FIXES = {}      # per project, e.g. (Claude Code crash course, review 2 - a dictated prompt line forms ~19 px below
                # the rect drawn on its final frame): {'z58': {'0': {'rect': [879, 1309, 697, 42], 'was': 'MISPLACED (OFF +19)'}}}

# Flags looked at and found right (shown in the report's review column). Common false alarms: a mouse text selection
# (the line turns white), content changing in place (a game board, a chevron, a renamed title, text typed into an
# empty field), hover backgrounds, grids and the cursor.
REVIEWED = {}


def plan_zooms():
    return [b for b in M.plan()['beats'] if b['kind'] == 'zoom']


def content(Y, rect):
    """how much 'stuff' the rect holds: std, edge fraction, fraction of columns / rows with an edge"""
    x, y, w, h = [int(round(v)) for v in rect]
    H, W = Y.shape
    x0, y0, x1, y1 = max(0, x), max(0, y), min(W, x + w), min(H, y + h)
    g = Y[y0:y1, x0:x1]
    if g.size == 0: return dict(std=0, edge=0, cols=0, rows=0)
    e = cv2.Canny(g, 40, 120) > 0
    return dict(std=round(float(g.std()), 1), edge=round(float(e.mean()), 4),
                cols=round(float(e.any(0).mean()), 3), rows=round(float(e.any(1).mean()), 3))


def grad(g):
    """gradient magnitude: text edges match whatever the polarity (a mouse selection turns a dark line white)"""
    g = g.astype(np.float32)
    return cv2.magnitude(cv2.Sobel(g, cv2.CV_32F, 1, 0, ksize=3), cv2.Sobel(g, cv2.CV_32F, 0, 1, ksize=3))


def wstd(img, th, tw):
    """std of every th x tw window (top-left indexed, the shape matchTemplate returns)"""
    I, I2 = cv2.integral2(img, sdepth=cv2.CV_64F)
    n = th * tw
    S = I[th:, tw:] - I[:-th, tw:] - I[th:, :-tw] + I[:-th, :-tw]
    S2 = I2[th:, tw:] - I2[:-th, tw:] - I2[th:, :-tw] + I2[:-th, :-tw]
    return np.sqrt(np.maximum(S2 / n - (S / n) ** 2, 0))


def ncc(img, tpl):
    """TM_CCOEFF_NORMED with flat windows zeroed (OpenCV's near-0/0 windows can come out as 1.0)"""
    R = np.nan_to_num(cv2.matchTemplate(img, tpl, cv2.TM_CCOEFF_NORMED), nan=0.0)
    R[wstd(img, *tpl.shape) < max(1.0, 0.08 * float(tpl.std()))] = 0
    return R


def match(img, tpl, tplg):
    """NCC of the grey levels and of the gradient magnitudes; the better of the two at each position"""
    return np.maximum(ncc(img, tpl), ncc(grad(img), tplg))


def text_lines(Y, x, w, ya, yb):
    """text lines (row runs with ink) in columns x..x+w between rows ya..yb: [(top, bottom)] in frame rows.
    Ink = pixels far from their row's median (the background), so it works on dark UI and light pages alike;
    solid rules / box edges (ink across most of the row, or 1-3 px tall) are not text."""
    H, W = Y.shape
    xa, xb = max(0, int(x)), min(W, int(x + w)); ya, yb = max(0, int(ya)), min(H, int(yb))
    R = Y[ya:yb, xa:xb].astype(np.int16)
    if R.size == 0: return []
    ink = np.abs(R - np.median(R, axis=1, keepdims=True).astype(np.int16)) > 28
    cnt = ink.sum(1); wd = xb - xa
    txt = (cnt >= max(3, 0.004 * wd)) & (cnt < 0.9 * wd)
    runs, s = [], None
    for k, v in enumerate(list(txt) + [False]):
        if v and s is None: s = k
        if not v and s is not None:
            if runs and s - runs[-1][1] <= 2: runs[-1] = (runs[-1][0], k)
            else: runs.append((s, k))
            s = None
    return [(ya + a, ya + b) for a, b in runs if b - a >= 6]


def alignment(Y, rect, pad):
    """does the band sit on its line(s)? -> (flag, dy to the target line's centre, lines)
    single-line band (h < 70): the line it overlaps most must sit at the rect's centre (OFF) and be fully painted (CUT);
    multi-line band: no line may be painted only partly (50-85 %: the band edge runs through it). A neighbour line's
    edge under the band's pad (< 50 %) is the band's normal bleed on tight terminal text, not a miss."""
    x, y, w, h = rect
    L = text_lines(Y, x, w, y - 70, y + h + 70)
    if not L: return '', 0, L
    by0, by1 = y - pad, y + h + pad
    def ov(ab, a0, a1): return max(0, min(ab[1], a1) - max(ab[0], a0)) / (ab[1] - ab[0])
    if h < 70:
        best = max(L, key=lambda ab: ov(ab, y, y + h) * (ab[1] - ab[0]))
        if ov(best, y, y + h) <= 0: return 'NONE', 0, L
        dy = int(round((best[0] + best[1]) / 2 - (y + h / 2)))
        if abs(dy) > max(6, 0.18 * h): return 'OFF', dy, L
        if ov(best, by0, by1) < 0.85: return 'CUT', dy, L
        return '', dy, L
    block = [ab for ab in L if ov(ab, y, y + h) > 0.5]
    dy = int(round((min(a for a, b in block) + max(b for a, b in block)) / 2 - (y + h / 2))) if block else 0
    if any(0.5 < ov(ab, by0, by1) < 0.85 for ab in L): return 'CUT', dy, L
    return '', dy, L


class Tracker:
    def __init__(self, Y, Yh, Yq, rect):
        H, W = Y.shape
        x, y, w, h = [int(round(v)) for v in rect]
        self.x0, self.y0 = max(0, x - PAD), max(0, y - PAD)
        x1, y1 = min(W, x + w + PAD), min(H, y + h + PAD)
        self.tpl = Y[self.y0:y1, self.x0:x1].copy()
        self.th, self.tw = self.tpl.shape
        self.tph = cv2.resize(self.tpl, (max(1, self.tw // 2), max(1, self.th // 2)), interpolation=cv2.INTER_AREA)
        self.tpq = cv2.resize(self.tpl, (max(1, self.tw // 4), max(1, self.th // 4)), interpolation=cv2.INTER_AREA)
        self.tg, self.tgh, self.tgq = grad(self.tpl), grad(self.tph), grad(self.tpq)
        self.dx = self.dy = 0

    def refine(self, Y, X, Yy, r=4):
        H, W = Y.shape
        ax, ay = max(0, X - r), max(0, Yy - r)
        bx, by = min(W, X + self.tw + r), min(H, Yy + self.th + r)
        if bx - ax < self.tw or by - ay < self.th: return None
        R = match(Y[ay:by, ax:bx], self.tpl, self.tg)
        _, s, _, (rx, ry) = cv2.minMaxLoc(R)
        return float(s), ax + rx - self.x0, ay + ry - self.y0

    def local(self, Y, Yh):
        H, W = Y.shape
        cx, cy = self.x0 + self.dx, self.y0 + self.dy
        ax, ay = max(0, cx - SX) // 2, max(0, cy - SY) // 2
        bx, by = min(W, cx + self.tw + SX) // 2, min(H, cy + self.th + SY) // 2
        sub = Yh[ay:by, ax:bx]
        if sub.shape[0] < self.tph.shape[0] or sub.shape[1] < self.tph.shape[1]: return None
        R = match(sub, self.tph, self.tgh)
        best = float(R.max())
        px, py = int(round(cx / 2 - ax)), int(round(cy / 2 - ay))
        if 0 <= py < R.shape[0] and 0 <= px < R.shape[1] and R[max(0, py - 1):py + 2, max(0, px - 1):px + 2].max() >= best - 0.06:
            ry, rx = py, px                                     # where it was is (nearly) as good: it stays (a selection
        else:                                                   # or hover restyles a line, it does not move it)
            cand = np.argwhere(R >= best - 0.02)                # near-ties (repeated text): the one nearest the last position
            ry, rx = cand[np.argmin((cand[:, 1] - px) ** 2 + (cand[:, 0] - py) ** 2)]
        return self.refine(Y, int(2 * (ax + rx)), int(2 * (ay + ry)))

    def glob(self, Y, Yq):
        if self.tpq.shape[0] < 4 or self.tpq.shape[1] < 4: return None
        R = match(Yq, self.tpq, self.tgq)
        best = None
        for _ in range(3):                                      # the top three peaks, refined at full resolution
            _, s, _, (rx, ry) = cv2.minMaxLoc(R)
            r = self.refine(Y, 4 * rx, 4 * ry, r=6)
            if r and (best is None or r[0] > best[0]): best = r
            R[max(0, ry - 3):ry + 4, max(0, rx - 3):rx + 4] = -1
        return best

    def context_ok(self, Yp, Y, dx, dy, mx=60, my=110):
        """a proposed move is real only if the content around the mark moved with it: the previous frame's context
        (rect + margins at the current position) must match the new frame better at the new offset than in place"""
        H, W = Y.shape
        x0, y0 = self.x0 + self.dx - mx, self.y0 + self.dy - my
        x1, y1 = x0 + self.tw + 2 * mx, y0 + self.th + 2 * my
        cx0, cy0, cx1, cy1 = max(0, x0), max(0, y0), min(W, x1), min(H, y1)
        ctx = Yp[cy0:cy1, cx0:cx1]
        def at(ox, oy):
            a0, b0 = cx0 + ox, cy0 + oy
            if a0 < 0 or b0 < 0 or a0 + ctx.shape[1] > W or b0 + ctx.shape[0] > H: return -1.0
            return float(match(Y[b0:b0 + ctx.shape[0], a0:a0 + ctx.shape[1]], ctx, grad(ctx)).max())
        return at(dx - self.dx, dy - self.dy) > at(0, 0) + 0.02

    def step(self, Y, Yh, Yq, Yp=None):
        r = self.local(Y, Yh)
        if r is None or r[0] < 0.65:                            # far jump (a cut, a big scroll): the whole frame, strictly
            g = self.glob(Y, Yq)
            if g and g[0] >= 0.88 and (r is None or g[0] > r[0] + 0.1): r = g
        if r is None: return 0.0, self.dx, self.dy, self.dx, self.dy
        s, dx, dy = r
        if s >= 0.72 and max(abs(dx - self.dx), abs(dy - self.dy)) > 2 and Yp is not None and not self.context_ok(Yp, Y, dx, dy):
            s = min(s, 0.71)                                    # unsupported jump (a look-alike elsewhere): stay
        if s >= 0.72: self.dx, self.dy = dx, dy
        return s, dx, dy, self.dx, self.dy                     # score, best match, where the band goes (held when weak)


def simplify(pts, tol=SIMPLIFY):
    """Douglas-Peucker on (t, dx, dy): keep keyframes so linear interpolation stays within tol of every sample"""
    if len(pts) <= 2: return list(pts)
    keep = {0, len(pts) - 1}
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        if j - i < 2: continue
        t0, x0, y0 = pts[i]; t1, x1, y1 = pts[j]
        worst, wk = -1, None
        for k in range(i + 1, j):
            t, x, y = pts[k]; u = (t - t0) / (t1 - t0) if t1 > t0 else 0
            d = max(abs(x - (x0 + (x1 - x0) * u)), abs(y - (y0 + (y1 - y0) * u)))
            if d > worst: worst, wk = d, k
        if worst > tol: keep.add(wk); stack += [(i, wk), (wk, j)]
    out = [pts[k] for k in sorted(keep)]
    # drop keys that repeat their neighbours on both sides (flat runs)
    return [p for k, p in enumerate(out) if k in (0, len(out) - 1) or not (p[1:] == out[k - 1][1:] == out[k + 1][1:])]


def crop_cell(P, rect, src, cw=480, ch=200, label=''):
    """a crop around the rect (+ margin) from YUV planes, letterboxed into cw x ch, with the rect outline faint"""
    m_, r_ = M.color(src)
    H, W = P[0].shape
    x, y, w, h = rect
    mx, my = max(90, 0.25 * w), max(60, 1.2 * h)
    # keep the cell's aspect roughly
    cx, cy = x + w / 2, y + h / 2
    hw, hh = w / 2 + mx, h / 2 + my
    if hw / hh < cw / ch: hw = hh * cw / ch
    else: hh = hw * ch / cw
    X0, Y0 = int(max(0, cx - hw)) // 2 * 2, int(max(0, cy - hh)) // 2 * 2
    X1, Y1 = int(min(W, cx + hw)) // 2 * 2, int(min(H, cy + hh)) // 2 * 2
    rgb = M.yuv2rgb(P[0][Y0:Y1, X0:X1], P[1][Y0 // 2:Y1 // 2, X0 // 2:X1 // 2], P[2][Y0 // 2:Y1 // 2, X0 // 2:X1 // 2], m_, r_)
    img = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    s = min(cw / img.shape[1], (ch - 22) / img.shape[0])
    img = cv2.resize(img, (max(1, int(img.shape[1] * s)), max(1, int(img.shape[0] * s))), interpolation=cv2.INTER_AREA)
    cell = np.full((ch, cw, 3), 40, np.uint8)
    oy, ox = 22 + (ch - 22 - img.shape[0]) // 2, (cw - img.shape[1]) // 2
    cell[oy:oy + img.shape[0], ox:ox + img.shape[1]] = img
    rx0, ry0 = int(ox + (x - X0) * s), int(oy + (y - Y0) * s)
    cv2.rectangle(cell, (rx0 - 1, ry0 - 1), (int(rx0 + w * s) + 1, int(ry0 + h * s) + 1), (0, 200, 255), 1)
    cv2.putText(cell, label, (4, 16), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 1, cv2.LINE_AA)
    return cell


def measure(bid, sheet=True):
    import zoom as Z
    b0 = M.beat(bid)
    b = dict(b0)
    marks = [dict(m) for m in b.get('marks', [])]
    for k, fx in FIXES.get(bid, {}).items():
        for key in ('rect', 't_out'):
            if key in fx: marks[int(k)][key] = fx[key]
    f0, f1 = M.frames_of(b['t0'], b['t1']); N = f1 - f0
    seq = M.source_map(f0, f1)
    cuts = [n for n in range(1, N) if seq[n][0] != seq[n - 1][0] or seq[n][2] != seq[n - 1][2] + 1]
    src = seq[0][0]; p = M.probe(src); W, H = p['width'], p['height']
    kfit = min(C.TW / W, C.TH / H)
    spans = []
    for i, mk in enumerate(marks):
        a = max(0, int(math.ceil(mk['t'] * C.FPS - 1e-6)))
        e = min(N - 1, int(math.floor((mk.get('t_out', b['t1'] - b['t0']) + 0.3) * C.FPS + 1e-6)))
        up = min(N - 1, int(math.floor((mk.get('t_out', b['t1'] - b['t0']) + 0.10) * C.FPS + 1e-6)))   # substantially visible
        spans.append((a, e, up))
    if not marks: return bid, []
    na, nb = min(s[0] for s in spans), max(s[1] for s in spans)
    trk = [None] * len(marks); rows = [[] for _ in marks]; info = [None] * len(marks)
    keepf = {}                                                     # frames kept for the sheets
    want = {}
    for i, (a, e, up) in enumerate(spans):
        mid = (a + up) // 2
        want.setdefault(min(up, a + int(0.45 * C.FPS)), set()).add(i)
        want.setdefault(mid, set()).add(i); want.setdefault(up, set()).add(i)
        for c in cuts:
            if a < c <= up: want.setdefault(c - 1, set()).add(i); want.setdefault(c, set()).add(i)
    Y = None
    for k, planes in enumerate(M.decode(seq[na:nb + 1], W, H, yuv=True)):
        n = na + k
        if n in want: keepf[n] = [pl.copy() for pl in planes]
        Yprev = Y if k else None
        Y = planes[0]; Yh = Yq = None
        for i, (a, e, up) in enumerate(spans):
            if not a <= n <= e: continue
            if Yh is None:
                Yh = cv2.resize(Y, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
                Yq = cv2.resize(Y, (W // 4, H // 4), interpolation=cv2.INTER_AREA)
            if n == a:
                trk[i] = Tracker(Y, Yh, Yq, marks[i]['rect'])
                info[i] = content(Y, marks[i]['rect'])
                rows[i].append((n, 1.0, 0, 0, 0, 0)); continue
            s, rdx, rdy, dx, dy = trk[i].step(Y, Yh, Yq, Yprev)
            rows[i].append((n, round(s, 3), int(rdx), int(rdy), int(dx), int(dy)))
    res = []
    for i, mk in enumerate(marks):
        a, e, up = spans[i]
        R = rows[i]
        vis = [r for r in R if r[0] <= up]
        mins = min(r[1] for r in vis)
        # lost: a low score where the best match is somewhere else (scrolled out / replaced) or nothing resembles it;
        # a low score in the same place is a restyle (mouse selection, hover) - the band still covers it (reviewed on the sheets)
        lost_at = None
        for r in vis:
            if r[1] >= LOST_SCORE: continue
            if r[1] < 0.45 or max(abs(r[2] - r[4]), abs(r[3] - r[5])) > MOVE_PX: lost_at = r[0]; break
        maxoff = max(max(abs(r[4]), abs(r[5])) for r in vis if lost_at is None or r[0] < lost_at)
        ci = info[i]
        if ci['cols'] < 0.25 or ci['std'] < 3: cls = 'MISPLACED'
        elif lost_at is not None: cls = 'LOST'
        elif maxoff > MOVE_PX: cls = 'MOVED'
        else: cls = 'STATIC'
        weak = min((r[1] for r in vis if r[1] >= LOST_SCORE), default=1)
        al = []
        if mk.get('type', 'box') == 'band':
            pad = 8 * C.UNIT / kfit
            for n in sorted(k for k, v in want.items() if i in v):
                row = next((q for q in R if q[0] == n), None)
                if row is None or (lost_at is not None and n >= lost_at): continue
                x, y, w, h = mk['rect']
                f, d, L = alignment(keepf[n][0], [x + row[4], y + row[5], w, h], pad)
                al.append((round(n / C.FPS, 2), f, d))
        # the track: where the band goes on every frame (held through weak frames), up to the loss / the end of the fade
        pts = [(r[0] / C.FPS, r[4], r[5]) for r in R if lost_at is None or r[0] < lost_at]
        track = [[round(t, 3), x, y] for t, x, y in simplify(pts)] if pts else []
        if cls != 'MISPLACED' and al and sum(1 for q in al if q[1]) * 2 >= len(al): cls = 'MISPLACED'
        res.append(dict(i=i, type=mk.get('type', 'box'), t=mk['t'], t_out=mk.get('t_out'), rect=mk['rect'],
                        plan_rect=b['marks'][i]['rect'], plan_t_out=b['marks'][i].get('t_out'),
                        cls=cls, maxoff=maxoff, min_score=round(mins, 3), weak=round(weak, 3),
                        lost_at=None if lost_at is None else round(lost_at / C.FPS, 2), content=ci,
                        cuts=[round(c / C.FPS, 2) for c in cuts if a < c <= up], track=track,
                        rows=R, fixed=FIXES.get(bid, {}).get(str(i)), align=al, review=REVIEWED.get(bid, {}).get(str(i))))
    # sheet cells: the marks drawn by zoom.py's Painter with the measured track, at the kept frames
    if sheet:
        painter = Z.Painter(src, kfit)
        for r in res:
            mk = dict(marks[r['i']])
            if r['cls'] in ('MOVED', 'LOST') or (r['track'] and max(max(abs(q[1]), abs(q[2])) for q in r['track']) > MOVE_PX):
                mk['track'] = r['track']
            a, e, up = spans[r['i']]
            cells = []
            for n in sorted(k for k, v in want.items() if r['i'] in v):
                P = [pl.copy() for pl in keepf[n]]; t = n / C.FPS
                painter.draw(P, [mk], t, W, H)
                rr = Z.mark_rect(mk, t)
                sc = next((q[1] for q in r['rows'] if q[0] == n), 1.0)
                cells.append(crop_cell(P, rr, src, label=f'{bid}#{r["i"]} {r["cls"][:4]} t={t:.2f} s={sc:.2f}'))
            ok, buf = cv2.imencode('.png', np.concatenate(cells, 1) if len(cells) > 1 else cells[0])
            r['cells'] = buf.tobytes()
            r['n_cells'] = len(cells)
    return bid, res


def _work(args):
    bid, sheet = args
    try:
        return measure(bid, sheet)
    except SystemExit as ex:
        return bid, f'ERROR {ex}'


def main():
    argv = sys.argv[1:]; jobs = 8; sheet = '--no-sheet' not in argv
    if '--jobs' in argv: k = argv.index('--jobs'); jobs = int(argv[k + 1]); argv = argv[:k] + argv[k + 2:]
    ids = [a for a in argv if not a.startswith('--')] or [b['id'] for b in plan_zooms() if b.get('marks')]
    os.makedirs(OUT + '/raw', exist_ok=True)
    from concurrent.futures import ProcessPoolExecutor
    results = {}
    with ProcessPoolExecutor(min(jobs, len(ids))) as ex:
        for bid, res in ex.map(_work, [(i, sheet) for i in ids]):
            results[bid] = res
            if isinstance(res, str): print(bid, res); continue
            json.dump([{k: v for k, v in r.items() if k != 'cells'} for r in res], open(f'{OUT}/raw/{bid}.json', 'w'), indent=0)
            print(bid, ' '.join(f'#{r["i"]}:{r["cls"]}' for r in res), flush=True)
    # mark_tracks.json: keep other beats' entries, replace the measured beats'
    T = json.load(open('mark_tracks.json', encoding='utf-8')) if os.path.exists('mark_tracks.json') else {}
    for bid, res in results.items():
        if isinstance(res, str): continue
        T.pop(bid, None); b = M.beat(bid)
        for r in res:
            e = {}
            fx = FIXES.get(bid, {}).get(str(r['i']), {})
            for key in ('rect', 't_out'):
                if key in fx: e[key] = fx[key]
            moved = r['maxoff'] > MOVE_PX and r['track']
            if moved: e['track'] = r['track']
            if r['cls'] == 'LOST' and 't_out' not in fx:
                pass                                                   # a LOST mark needs a decision in FIXES
            if e:
                e['of'] = dict(t0=b['t0'], t=b['marks'][r['i']]['t'], rect=b['marks'][r['i']]['rect'])
                T.setdefault(bid, {})[str(r['i'])] = e
    T = {k: T[k] for k in sorted(T)}
    with open('mark_tracks.json', 'w', encoding='utf-8') as f:
        f.write('{\n' + ',\n'.join(f' "{bid}": ' + json.dumps(v, separators=(',', ':')) for bid, v in T.items()) + '\n}\n')
    # the report: every mark of every beat (re-measured beats from this run, the rest from their raw files)
    lines = ['beat  #  type       programme t .. t_out      class      maxoff  minscore  weak   lost_at  cuts  content(std/edge/cols)  align(t:flag:dy)  fix / review']
    counts = {}
    for b in plan_zooms():
        fn = f'{OUT}/raw/{b["id"]}.json'
        if not os.path.exists(fn): continue
        for r in json.load(open(fn)):
            counts[r['cls']] = counts.get(r['cls'], 0) + 1
            ta, tb = b['t0'] + r['t'], b['t0'] + (r['t_out'] if r['t_out'] is not None else b['t1'] - b['t0'])
            c = r['content']
            fx = r.get('fixed') or ''
            lines.append(f'{b["id"]:<5} {r["i"]:<2} {r["type"]:<6} {ta:9.2f} .. {tb:9.2f}   {r["cls"]:<10} {r["maxoff"]:>5}  {r["min_score"]:>7.3f}  '
                         f'{r["weak"]:5.3f}  {str(r["lost_at"] or "-"):>7}  {len(r["cuts"]):>4}  {c["std"]:5.1f}/{c["edge"]:.3f}/{c["cols"]:.2f}   '
                         f'{al_txt(r):<44} {("FIX " + json.dumps(fx)) if fx else ""}{("ok: " + r["review"]) if r.get("review") else ""}')
    lines.append('counts: ' + ', '.join(f'{k} {v}' for k, v in sorted(counts.items())) + '   (class as measured with the fixes applied)')
    lines.append('fixed (class on the plan rect): ' + '; '.join(f'{b}#{i} {fx.get("was", "")}' for b, d in FIXES.items() for i, fx in d.items()))
    open(f'{OUT}/report.txt', 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
    print(lines[-1])
    if sheet: sheets(results)


def al_txt(r):
    return ' '.join('%s:%s:%+d' % (q[0], q[1] or 'ok', q[2]) for q in r.get('align', []))


def sheets(results):
    """sheet_first_*: every mark's first fully swept-in frame (4 x 6 per page); sheet_track_*: non-static marks, a row
    each (start, cuts, middle, end)"""
    first, track = [], []
    for bid in sorted(results):
        res = results[bid]
        if isinstance(res, str): continue
        for r in res:
            if 'cells' not in r: continue
            row = cv2.imdecode(np.frombuffer(r['cells'], np.uint8), cv2.IMREAD_COLOR)
            first.append(row[:, :480])
            if r['cls'] != 'STATIC' or r.get('fixed') or r['weak'] < GOOD: track.append(row)
    for k in range(0, len(first), 24):
        cells = first[k:k + 24]
        cells += [np.zeros_like(cells[0])] * (-len(cells) % 4)
        grid = np.concatenate([np.concatenate(cells[j:j + 4], 1) for j in range(0, len(cells), 4)], 0)
        cv2.imwrite(f'{OUT}/sheet_first_{k // 24 + 1:02d}.jpg', grid, [cv2.IMWRITE_JPEG_QUALITY, 90])
    wmax = 4
    for k in range(0, len(track), 8):
        rows = []
        for row in track[k:k + 8]:
            cells = [row[:, j:j + 480] for j in range(0, row.shape[1], 480)]
            for j in range(0, len(cells), wmax):
                part = cells[j:j + wmax]; part += [np.zeros_like(part[0])] * (wmax - len(part))
                rows.append(np.concatenate(part, 1))
        cv2.imwrite(f'{OUT}/sheet_track_{k // 8 + 1:02d}.jpg', np.concatenate(rows, 0), [cv2.IMWRITE_JPEG_QUALITY, 90])


if __name__ == '__main__':
    main()

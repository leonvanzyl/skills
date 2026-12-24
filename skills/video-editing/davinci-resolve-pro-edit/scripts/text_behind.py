"""Text BEHIND the speaker: a big word rises behind the person in a full-frame camera shot (the room dims, the letters
rise one by one behind the head, the person stays in front on an RVM matte), optionally swapping for a second word on
cue ("PROBLEMS" -> "POSITIVE"). Approved by the user on skydive (2026-12-21: "Love the text effects").
USE IT SPARINGLY (editing-spec.md section 3): 1-2 per video, on a core moment of the hook / intro or a big turn, only on a
full-frame camera shot, and the word on screen is a word being said (the swap lands on the spoken word).

Plan beat (edit_plan.json; nothing for place.py - rs_layout.py places the clip):
  {"id": "tb1", "kind": "behind", "t0": 7.92, "t1": 13.60,          the full-frame camera span it lives in (FULL in dyncam_plan)
   "words": [{"text": "PROBLEMS", "t": 9.10}, {"text": "POSITIVE", "t": 12.22, "accent": true}],
                                     t = ~0.1 s before the spoken word; "accent": the azure word (the payoff)
   "out": 13.24,                     the last word leaves (0.3 s fade): before t1 and before the next camera move
   "box": [0.035, 0.07, 0.835, 0.47],  where the word sits (frame fractions): across the head's height, clear of anything
                                     in FRONT of the speaker (a mic arm is not matted - a word over it breaks the depth);
                                     the head should hide at most a letter or two (a short word: put it beside the head so
                                     only its last letter tucks behind - "SPEED" at [0.015, 0.10, 0.478, 0.45])
   "drift": 0.004, "skew": 0.0, "dim": 0.30}
                                     drift: slow push right while it holds (frame widths/s; 0 when the head would swallow
                                     the word); skew: italic lean (0.14 for a speed word); dim: the room under the word
A swap lifts the old word away 0.2 s before the new one rises. Every word lands with a soft swipe (events/<id>.json).

usage (cwd = W):
  python scripts/text_behind.py <id> [<id> ...] --events          only events/<id>.json (run it before audio.py: the layer
                                                                    the clip needs comes much later)
  python scripts/text_behind.py <id> [<id> ...] [--layer FILE] [--preview 9.4,12.4]
    -> $M/<id>.mp4: ONLY the active span (first letter in -> last letter out), the RVM matte cached in split/<id>_*,
       behind.json (the clips for rs_layout.py) and events/<id>.json (audio.py). --preview writes look/<id>_<t>.jpg only.
  --layer: the programme-time picture under the effect - the dynamic camera layer $M/layout_<tag>.mp4 for separate
  recordings (default: the newest layout_*.mp4 in $M). It must be the layer rs_layout.py places (same frames).
Placement: rs_layout.py puts behind.json's clips on "PE Text Behind", directly above "PE Layout" and below
"PE Overlays (top)" (lower thirds stay in front). Re-run it after a new render: the clips are swapped in place.
Colour: everything is composited on the layer's own YUV planes (no RGB round trip - media.py's RGB path reads ~0.9 Y
darker per generation, a visible step where a full-frame clip starts over the layer), so untouched pixels match the layer."""
import glob, json, os, subprocess, sys
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter
sys.path.insert(0, 'scripts'); import config as C, media as M

W, H, FPS = C.TW, C.TH, C.FPS
FONT = next((p for p in ('fonts/Figtree-VF.ttf', 'gfx/assets/Figtree-VF.ttf') if os.path.exists(p)), None)
WHITE, AZURE = (246, 247, 250), (47, 149, 255)
BOX = (0.035, 0.07, 0.835, 0.47)
SWAP_LEAD, SWAP_OUT, LAST_OUT = 0.20, 0.16, 0.30

ease_out = lambda u: 1 - (1 - min(max(u, 0.0), 1.0)) ** 3
ease_in = lambda u: min(max(u, 0.0), 1.0) ** 2


def font_for(word, bw, bh):
    size = 1500
    while size > 40:
        f = ImageFont.truetype(FONT, size)
        try: f.set_variation_by_axes([900])
        except Exception: pass
        l, t, r, b = f.getbbox(word)
        if (r - l) * 1.04 <= bw and (b - t) <= bh: return f
        size -= 20
    return f


def glyphs(word, colour, skew, box):
    """each letter as its own RGBA float tile (letter + soft glow) at its place; the word centred in the box"""
    bx0, by0, bx1, by1 = int(box[0] * W), int(box[1] * H), int(box[2] * W), int(box[3] * H)
    f = font_for(word, bx1 - bx0, by1 - by0); track = -0.01 * f.size
    xs, x = [], 0.0
    for ch in word: xs.append(x); x += f.getlength(ch) + track
    total = x - track; l, t, r, b = f.getbbox(word)
    x0 = bx0 + ((bx1 - bx0) - total) / 2; y0 = by0 + ((by1 - by0) - (b - t)) / 2 - t
    pad = int(f.size * 0.25); tiles = []
    for ch, xo in zip(word, xs):
        cw, chh = int(f.getlength(ch)) + 2 * pad, int(f.size * 1.3) + 2 * pad
        im = Image.new('RGBA', (cw, chh), (0, 0, 0, 0)); ImageDraw.Draw(im).text((pad, pad), ch, font=f, fill=colour + (255,))
        if skew: im = im.transform(im.size, Image.AFFINE, (1, skew, -skew * chh * 0.5, 0, 1, 0), resample=Image.BICUBIC)
        glow = np.array(im.filter(ImageFilter.GaussianBlur(f.size * 0.06)), np.float32); glow[..., 3] *= 0.55
        base = np.array(im, np.float32); a1, a2 = base[..., 3:] / 255, glow[..., 3:] / 255
        oa = a1 + a2 * (1 - a1); rgb = (base[..., :3] * a1 + glow[..., :3] * a2 * (1 - a1)) / np.maximum(oa, 1e-6)
        tiles.append((np.dstack([rgb, oa * 255]).astype(np.float32), int(x0 + xo - pad), int(y0 - pad)))
    return tiles


def words_of(b):
    return [(w['text'].upper(), float(w['t']), AZURE if w.get('accent') else WHITE) for w in b['words']]


def span(b):
    """the active span [first letter in, last letter out], frames from the timeline start"""
    ws = words_of(b)
    a = ws[0][1] - 0.04; e = min(b['t1'], b['out'] + LAST_OUT + 0.06)
    return int(round(a * FPS)), int(round(e * FPS))


def text_layer(b, t, tiles_by_word):
    """RGBA float canvas at programme time t, and the word's opacity (drives the room dim)"""
    canvas = np.zeros((H, W, 4), np.float32); vis = 0.0; ws = words_of(b); skew = b.get('skew', 0.0)
    for k, (word, tin, colour) in enumerate(ws):
        last = k + 1 == len(ws)
        tout = (ws[k + 1][1] - SWAP_LEAD) if not last else b['out']
        dur_out = SWAP_OUT if not last else LAST_OUT
        if t < tin - 0.01 or t > tout + dur_out + 0.15: continue
        for i, (tile, x, y) in enumerate(tiles_by_word[k]):
            a_in = ease_out((t - tin - i * 0.045) / 0.38)
            if a_in <= 0: continue
            v = (t - tout - (i * 0.012 if not last else 0)) / dur_out
            a = a_in * (1 - ease_in(v) if t > tout else 1.0)
            if a <= 0: continue
            dy = (1 - a_in) * 0.10 * H - (ease_in(v) * 0.08 * H if t > tout and not last else 0)
            drift = (t - tin) * b.get('drift', 0.004) * W
            sx = 1.0 + (1 - a_in) * 0.06; th, tw = tile.shape[:2]
            tt = cv2.resize(tile, (int(tw * sx), int(th * sx)), interpolation=cv2.INTER_LINEAR) if sx != 1.0 else tile
            px, py = int(x + drift - (tt.shape[1] - tw) / 2), int(y + dy - (tt.shape[0] - th) / 2)
            x0, y0, x1, y1 = max(px, 0), max(py, 0), min(px + tt.shape[1], W), min(py + tt.shape[0], H)
            if x1 <= x0 or y1 <= y0: continue
            src = tt[y0 - py:y1 - py, x0 - px:x1 - px]; sa = src[..., 3:] / 255 * a; da = canvas[y0:y1, x0:x1, 3:] / 255
            oa = sa + da * (1 - sa)
            canvas[y0:y1, x0:x1, :3] = (src[..., :3] * sa + canvas[y0:y1, x0:x1, :3] * da * (1 - sa)) / np.maximum(oa, 1e-6)
            canvas[y0:y1, x0:x1, 3:] = oa * 255
        vis = max(vis, ease_out((t - tin) / 0.38) * ((1 - ease_in((t - tout) / dur_out)) if (last and t > tout) else 1.0))
    return canvas, vis


def read_yuv(path, f0, n):
    """n frames of the layer from frame f0, its native yuv420p planes (no conversion); the layer is an ffmpeg file
    (accurate seek) - a Resolve render seeks one frame early: pass a layer dyncam.py wrote"""
    p = M.reader_proc(['ffmpeg', '-v', 'error', '-ss', f'{max(0.0, (f0 - 0.25) / FPS):.5f}', '-i', path, '-frames:v', str(n),
                       '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-'])
    q = W * H // 4
    for _ in range(n):
        a = np.frombuffer(M.read_exact(p.stdout, W * H * 3 // 2), np.uint8)
        yield a[:W * H].reshape(H, W), a[W * H:W * H + q].reshape(H // 2, W // 2), a[W * H + q:].reshape(H // 2, W // 2)


def matte(bid, layer, f0, n):
    """RVM matte of the active span at 1080p (cached: split/<id>_span.json records what it was made from)"""
    os.makedirs('split', exist_ok=True)
    key = dict(layer=os.path.abspath(layer), size=os.path.getsize(layer), f0=f0, n=n)
    sp = f'split/{bid}_span.json'
    if os.path.exists(sp) and json.load(open(sp)) == key and os.path.exists(f'split/{bid}_matte.mov'): return
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{max(0.0, (f0 - 0.25) / FPS):.5f}', '-i', layer, '-frames:v', str(n),
                    '-vf', 'scale=1920:1080:flags=lanczos', '-c:v', 'libx264', '-crf', '12', '-pix_fmt', 'yuv420p',
                    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', f'split/{bid}_cam.mp4'], check=True)
    import matte_rvm
    print(matte_rvm.matte(bid)); json.dump(key, open(sp, 'w'))


def read_alpha(bid, n):
    p = M.reader_proc(['ffmpeg', '-v', 'error', '-i', f'split/{bid}_matte.mov', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'])
    for _ in range(n): yield np.frombuffer(M.read_exact(p.stdout, 1920 * 1080 * 4), np.uint8).reshape(1080, 1920, 4)[..., 3]


def events(bid):
    b = M.beat(bid); os.makedirs('events', exist_ok=True)
    json.dump(dict(beat_t0=b['t0'], events=[dict(t=round(tin + 0.02, 3), type='swipe') for _, tin, _ in words_of(b)]),
              open(f'events/{bid}.json', 'w'), indent=1)


def render(bid, layer, preview=None):
    b = M.beat(bid); f0, f1 = span(b); n = f1 - f0
    matte(bid, layer, f0, n)
    box = b.get('box') or BOX; mtx, rng = M.color(layer)
    tiles = [glyphs(w, c, b.get('skew', 0.0), box) for w, _, c in words_of(b)]
    out = os.path.join(C.MEDIA, f'{bid}.mp4')
    enc = None if preview else M.yuv_encoder(out, W, H, layer)
    d = b.get('dim', 0.30)
    for k, ((Y, U, V), al) in enumerate(zip(read_yuv(layer, f0, n), read_alpha(bid, n))):
        t = (f0 + k) / FPS
        if preview and not any(abs(t - p) < 0.011 for p in preview): continue
        a = cv2.resize(al, (W, H), interpolation=cv2.INTER_LINEAR).astype(np.float32) / 255
        ac = cv2.resize(al, (W // 2, H // 2), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
        Yf, Uf, Vf = Y.astype(np.float32), U.astype(np.float32), V.astype(np.float32)
        canvas, vis = text_layer(b, t, tiles)
        lo = 16.0 if rng == 'tv' else 0.0
        Yb = lo + (Yf - lo) * (1 - d * vis); Ub = 128 + (Uf - 128) * (1 - d * vis); Vb = 128 + (Vf - 128) * (1 - d * vis)
        if canvas[..., 3].max() > 0:
            sh = cv2.GaussianBlur(np.roll(np.roll(a, int(0.012 * W), 1), int(0.014 * H), 0), (0, 0), 0.01 * W)   # the person's shadow on the word
            ta = canvas[..., 3] / 255
            tyuv = M.rgb2yuv(canvas[..., :3] * (1 - 0.45 * sh[..., None]), mtx, rng)
            tac = cv2.resize(ta, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
            tuv = cv2.resize(tyuv[..., 1:], (W // 2, H // 2), interpolation=cv2.INTER_AREA)
            Yb = tyuv[..., 0] * ta + Yb * (1 - ta)
            Ub = tuv[..., 0] * tac + Ub * (1 - tac); Vb = tuv[..., 1] * tac + Vb * (1 - tac)
        Yo = Yf * a + Yb * (1 - a); Uo = Uf * ac + Ub * (1 - ac); Vo = Vf * ac + Vb * (1 - ac)
        planes = [np.clip(np.rint(x), 0, 255).astype(np.uint8) for x in (Yo, Uo, Vo)]
        if preview:
            img = M.yuv2rgb(*planes, m=mtx, r=rng)
            os.makedirs('look', exist_ok=True)
            cv2.imwrite(f'look/{bid}_{t:.2f}.jpg', cv2.cvtColor(cv2.resize(img, (1600, 900), interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2BGR))
            continue
        enc.stdin.write(b''.join(p.tobytes() for p in planes))
    if preview: print('previews -> look/'); return
    enc.stdin.close(); enc.wait()
    got = int(subprocess.run(['ffprobe', '-v', 'error', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', out],
                             capture_output=True, text=True).stdout.strip() or -1)
    BJ = json.load(open('behind.json')) if os.path.exists('behind.json') else []
    BJ = [x for x in BJ if x['id'] != bid] + [dict(id=bid, file=os.path.abspath(out), record_frame=f0, frames=n)]
    json.dump(sorted(BJ, key=lambda x: x['record_frame']), open('behind.json', 'w'), indent=1)
    events(bid)
    print(f'{bid}: {got} frames ({n} planned) at record frame {f0} ({f0 / FPS:.2f}-{f1 / FPS:.2f}s) -> {out} | behind.json, events/{bid}.json')


if __name__ == '__main__':
    a = sys.argv
    ids = [x for x in a[1:] if not x.startswith('--') and not (a.index(x) > 0 and a[a.index(x) - 1] in ('--layer', '--preview'))]
    if '--events' in a:
        for bid in ids: events(bid); print('events/%s.json' % bid)
        sys.exit()
    layer = a[a.index('--layer') + 1] if '--layer' in a else max(glob.glob(os.path.join(C.MEDIA, 'layout_*.mp4')), key=os.path.getmtime)
    pv = [float(x) for x in a[a.index('--preview') + 1].split(',')] if '--preview' in a else None
    if not FONT: sys.exit('Figtree-VF.ttf not found (fonts/ or gfx/assets/)')
    print('layer', layer)
    for bid in ids: render(bid, layer, pv)

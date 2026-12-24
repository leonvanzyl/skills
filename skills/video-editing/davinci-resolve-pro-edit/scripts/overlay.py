"""Alpha overlays for the top video track (ProRes 4444 with alpha, timeline resolution), drawn in code:

  words  keyword pop / lower third, the "broadcast bar" (locked 2026-11-23): an accent bar grows, a graphite glass
         plate wipes open from it, Figtree 600 white words, an optional Geist Mono "label" under them.
         {"id": "w02", "kind": "words", "t0": 5.80, "t1": 7.35, "text": "half the cost", "accent": "azure"}
         {"id": "w00", "kind": "words", "t0": 0.30, "t1": 3.70, "text": "AgentMon Live", "label": "Sponsor · by Codenotary",
          "pulse_at": 2.28, "xy": [64, 932], "align": "left"}
         no xy: bottom-left (bar at x 64, centre y 932); xy alone: the unit's centre; "align": "left": xy = the bar's left
         edge. Start t0 ~0.3 s before the word: the words are readable ~0.4 s in. pulse_at: the bar glows on that word.
  cta    lower-third community card: avatar or logo, a label, the URL typed with a clay caret, then a button press.
         {"id": "c01", "kind": "cta", "t0": 118.2, "t1": 124.6, "url": "skool.com/leonvanzyl",
          "label": "Free AI builder community", "button": "Join", "type_at": 0.9, "logo": "gfx/assets/skool.png"}
         type_at = beat-relative second the typing starts (put it on the word that names the place).

Positions and sizes are layout px (1920x1080) and scale to the timeline. SFX for visible events (pop on landing,
key ticks while typing, click on the press) go to events/<id>.json for audio.py.
Every frame is a pure function of a small state (landing/fade progress, typed characters, caret, press): frames with
the same state reuse the same drawing, and only the drawing's own box is written into a persistent, otherwise
transparent frame, so a 4K overlay no longer allocates and converts a 130 MB canvas per frame. Pixel-identical.
usage: python scripts/overlay.py w02 c01 ... [--preview 0.5] [--tag v2] [--jobs N]   -> media/<id>[_v2].mov (or preview/<id>_<t>.png)
--tag v2 writes a new file for an edit (Resolve holds the old one open): then media_pool_item replace_clip.
--jobs N renders several beats at once, one process each (default 3)."""
import sys, os, json
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
sys.path.insert(0, 'scripts'); import config as C, media as M
TAG = ('_' + sys.argv[sys.argv.index('--tag') + 1]) if '--tag' in sys.argv else ''   # edits: a new file, then replace_clip

U = C.UNIT


def font(name, size):
    return ImageFont.truetype(C.FONTS + name, int(round(size * U)))


def shadow_layer(size, box, radius):
    """the spec's three-layer shadow under a rounded box, as an RGBA image"""
    acc = np.zeros(size[::-1], np.float32)
    for dy, blur, a in C.SHADOW:
        m = Image.new('L', size, 0)
        x0, y0, x1, y1 = box
        ImageDraw.Draw(m).rounded_rectangle((x0, y0 + dy * U, x1, y1 + dy * U), int(radius), fill=255)
        m = m.filter(ImageFilter.GaussianBlur(blur / 2 * U))
        acc = 1 - (1 - acc) * (1 - a * np.asarray(m, np.float32) / 255)
    sh = Image.new('RGBA', size, (24, 24, 32, 0)); sh.putalpha(Image.fromarray((acc * 255).astype(np.uint8)))
    return sh


def place(canvas, im, cx, cy, scale=1.0, alpha=1.0):
    if scale != 1.0:
        im = im.resize((max(1, int(im.size[0] * scale)), max(1, int(im.size[1] * scale))), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32)
    a[..., 3] *= alpha
    h, w = a.shape[:2]; x0, y0 = int(round(cx - w / 2)), int(round(cy - h / 2))
    ys0, ys1 = max(0, y0), min(C.TH, y0 + h); xs0, xs1 = max(0, x0), min(C.TW, x0 + w)
    if ys1 <= ys0 or xs1 <= xs0: return
    src = a[ys0 - y0:ys1 - y0, xs0 - x0:xs1 - x0]; dst = canvas[ys0:ys1, xs0:xs1]
    sa = src[..., 3:4] / 255; da = dst[..., 3:4] / 255
    oa = sa + da * (1 - sa)
    dst[..., :3] = np.where(oa > 0, (src[..., :3] * sa + dst[..., :3] * da * (1 - sa)) / np.maximum(oa, 1e-6), 0)
    dst[..., 3:4] = oa * 255


# ------------------------------------------------------------------ keyword pops / lower thirds
# LOCKED DESIGN (Leon chose "B. Broadcast bar" from 8 variants, 2026-11-23; editing-spec.md section 3): a glowing
# accent bar grows up from its foot, a graphite glass plate (square left edge, radius 20 on the right) wipes open out
# of it, the words in Figtree 600 white slide in, and an optional Geist Mono "label" sits UNDER them (muted, with any
# "·" in the accent). Optional "pulse_at" (beat-relative s): the bar's glow brightens on the word it names.
# On the way out the plate wipes back into the bar and the bar drops to its foot.
ACCENTS = {'azure': (47, 149, 255), 'ember': (255, 138, 91), 'iris': (156, 124, 255), 'mint': (79, 214, 160)}
LT_NAME, LT_TRACK, LT_LABEL, LT_LTRACK = 54, -0.025, 18, 0.14     # layout px, em
LT_BAR_W, LT_BAR_GAP, LT_PADL, LT_PADR, LT_R = 7, 9, 34, 48, 20
LT_H_LABEL, LT_H_ONE, LT_GAP = 124, 96, 26                      # plate height with / without a label; baseline -> label cap
LT_PAD = 48                                                    # room for the bar's glow
LT_LEFT, LT_CY = 64, 932                                       # default: the bottom-left lower third
GLASS_LT = (24, 25, 28, 230)                                   # stage-800 at 90%: an alpha overlay can't blur what's under it
MUTED = (126, 129, 138, 255)


def vfont(name, size, weight):
    f = ImageFont.truetype(C.FONTS + name, int(round(size * U)))
    try: f.set_variation_by_axes([weight])
    except Exception: pass
    return f


def tracked(draw, xy, text, f, fill, track_em, anchor='la', dot=None):
    """text with letter-spacing, keeping the font's kerning (advance = width of the prefix difference);
    dot: a colour for every '·' (the label's separator takes the accent)"""
    x, y = xy; extra = track_em * f.size; prev = 0.0
    for i, ch in enumerate(text):
        draw.text((x + prev + i * extra, y), ch, font=f, fill=dot if (dot and ch == '·') else fill, anchor=anchor)
        prev = f.getlength(text[:i + 1])
    return prev + extra * (len(text) - 1)


def words_parts(b):
    """the static layers, drawn once per beat: plate, name, label (each the unit's size), the geometry and the accent"""
    acc = ACCENTS.get(b.get('accent', 'azure'), ACCENTS['azure'])
    f = vfont('Figtree-VF.ttf', LT_NAME, 600); lf = vfont('GeistMono-VF.ttf', LT_LABEL, 500)
    text = b['text']; label = b['label'].upper() if b.get('label') else None
    tw = f.getlength(text) + LT_TRACK * f.size * (len(text) - 1)
    lw = (lf.getlength(label) + LT_LTRACK * lf.size * (len(label) - 1)) if label else 0
    pw = (LT_PADL + LT_PADR) * U + max(tw, lw); ph = (LT_H_LABEL if label else LT_H_ONE) * U
    pad, bw, bg = LT_PAD * U, LT_BAR_W * U, LT_BAR_GAP * U
    size = (int(pad + bw + bg + pw + pad + 1), int(ph + 2 * pad + 1))
    px0, py0 = pad + bw + bg, pad
    box = (px0, py0, px0 + pw, py0 + ph); r = int(LT_R * U); corners = (False, True, True, False)
    plate = Image.new('RGBA', size, (0, 0, 0, 0)); d = ImageDraw.Draw(plate)
    d.rounded_rectangle(box, r, fill=GLASS_LT, corners=corners)
    d.rounded_rectangle(box, r, outline=(255, 255, 255, 23), width=max(1, int(U)), corners=corners)     # hairline
    d.line((px0 + U, py0 + 1.5 * U, px0 + pw - r, py0 + 1.5 * U), fill=(255, 255, 255, 18), width=max(1, int(U)))   # top highlight
    cap_n = -f.getbbox('H', anchor='ls')[1]; cap_l = -lf.getbbox('H', anchor='ls')[1]
    tx = px0 + LT_PADL * U
    if label:
        top = py0 + (ph - (cap_n + LT_GAP * U + cap_l)) / 2; nb = top + cap_n; lb = nb + LT_GAP * U + cap_l
    else:
        nb = py0 + (ph + cap_n) / 2
    name = Image.new('RGBA', size, (0, 0, 0, 0))
    tracked(ImageDraw.Draw(name), (tx, nb), text, f, (255, 255, 255, 255), LT_TRACK, anchor='ls')
    lab = None
    if label:
        lab = Image.new('RGBA', size, (0, 0, 0, 0))
        tracked(ImageDraw.Draw(lab), (tx, lb), label, lf, MUTED, LT_LTRACK, anchor='ls', dot=acc + (255,))
    return dict(plate=plate, name=name, label=lab, size=size, px0=px0, pw=pw, ph=ph, pad=pad, bw=bw, acc=acc)


def _k(b):
    """timing scale: short hook pops (under 2.2 s) run every move faster, down to half speed"""
    return min(1.0, max(0.5, (b['t1'] - b['t0']) / 2.2))


def words_state(b, t):
    dur = b['t1'] - b['t0'] - 1 / C.FPS; k = _k(b); cl = lambda v: min(1.0, max(0.0, v))   # gone ON the last frame
    e3o, e3io, e3i, e1o = M.ease('power3.out'), M.ease('power3.inOut'), M.ease('power3.in'), M.ease('power1.out')
    bar = e3o(cl(t / (0.32 * k))) * (1 - e3i(cl((t - (dur - 0.22 * k)) / (0.22 * k))))
    vis = e3io(cl((t - 0.18 * k) / (0.5 * k))) * (1 - e3i(cl((t - (dur - 0.45 * k)) / (0.32 * k))))
    tx = [e3o(cl((t - (0.36 + 0.08 * i) * k) / (0.45 * k))) for i in (0, 1)]
    g = 0.0
    if b.get('pulse_at') is not None:
        u = (t - b['pulse_at']) / 0.25
        g = e1o(u) if 0 <= u <= 1 else e1o(2 - u) if 1 < u <= 2 else 0.0
    if bar <= 0 and vis <= 0: return None
    return tuple(round(float(v), 3) for v in (bar, vis, tx[0], tx[1], g))


def _alpha(im, a):
    if a >= 1: return im
    arr = np.asarray(im).copy(); arr[..., 3] = (arr[..., 3].astype(np.float32) * a).astype(np.uint8)
    return Image.fromarray(arr)


def words_draw(b, state, cache):
    if 'parts' not in cache: cache['parts'] = words_parts(b)
    P = cache['parts']; bar, vis, t0, t1, g = state
    im = Image.new('RGBA', P['size'], (0, 0, 0, 0))
    if vis > 0:                                            # the plate and its words, clipped from the right (the wipe)
        pl = P['plate'].copy()
        for lay, p in ((P['name'], t0), (P['label'], t1)):
            if lay is None or p <= 0: continue
            sh = Image.new('RGBA', P['size'], (0, 0, 0, 0)); sh.paste(lay, (int(round(-24 * U * (1 - p))), 0))
            pl = Image.alpha_composite(pl, _alpha(sh, p))
        xe = int(round(P['px0'] + P['pw'] * vis))
        clip = Image.new('L', P['size'], 0); ImageDraw.Draw(clip).rectangle((0, 0, xe, P['size'][1]), fill=255)
        pl.putalpha(Image.fromarray(np.minimum(np.asarray(pl.getchannel('A')), np.asarray(clip))))
        im = Image.alpha_composite(im, pl)
    if bar > 0:                                            # the bar grows from its foot, with its glow (brighter on the pulse)
        x0, yb = P['pad'], P['pad'] + P['ph']; y0 = yb - P['ph'] * bar
        m = Image.new('L', P['size'], 0); ImageDraw.Draw(m).rounded_rectangle((x0, y0, x0 + P['bw'], yb), int(4 * U), fill=255)
        glow = m.filter(ImageFilter.GaussianBlur((9 + 8 * g) * U))
        gl = Image.new('RGBA', P['size'], P['acc'] + (0,)); gl.putalpha(glow.point(lambda v: int(min(255, v * (0.8 + 0.2 * g) * 1.6))))
        im = Image.alpha_composite(im, gl)
        ImageDraw.Draw(im).rounded_rectangle((x0, y0, x0 + P['bw'], yb), int(4 * U), fill=P['acc'] + (255,))
    xy = b.get('xy'); W, H = P['size']
    if xy is None or b.get('align') == 'left':             # xy = the bar's left edge and the unit's centre line
        lx, cy = (xy or [LT_LEFT, LT_CY]); cx = lx * U - P['pad'] + W / 2
    else:                                                  # xy = the unit's centre (bar + plate)
        cx = xy[0] * U - (P['bw'] + LT_BAR_GAP * U + P['pw']) / 2 - P['pad'] + W / 2; cy = xy[1]
    canvas = np.zeros((C.TH, C.TW, 4), np.float32)
    place(canvas, im, cx, cy * U)
    return canvas


def words_events(b):
    """the bar landing (a soft pop) and the plate wiping open (a highlight swish); audio.py maps them to the library"""
    k = _k(b)
    return [dict(t=round(b['t0'] + 0.02, 3), type='pop'), dict(t=round(b['t0'] + 0.18 * k + 0.1, 3), type='highlight')]


# ------------------------------------------------------------------ community CTA card
CTA_BOX = (64, 836, 900, 176)
THUMB_W = 232          # x, y, w, h (layout px): bottom-left, clear of the webcam corner


def cta_static(b):
    """the card in the channel's design system: graphite glass (stage-800), white hairline + top highlight, the long
    panel shadow, a Geist Mono label, the URL in Figtree 600 white with an azure caret, an azure button"""
    x, y, w, h = b.get('box', CTA_BOX); r = 28          # per-card 'box' override (work-dir patch, as on CubeFarm/Context7)
    pad = 260                                                    # room for the whole shadow falloff (no clipped edge)
    size = (int((w + 2 * pad) * U), int((h + 2 * pad) * U))
    box = (pad * U, pad * U, (pad + w) * U, (pad + h) * U)
    m = Image.new('L', size, 0)
    ImageDraw.Draw(m).rounded_rectangle((box[0] + 40 * U, box[1] + 90 * U, box[2] - 40 * U, box[3] + 50 * U), int(r * U), fill=255)
    m = m.filter(ImageFilter.GaussianBlur(50 * U))
    im = Image.new('RGBA', size, (0, 0, 0, 0)); im.putalpha(m.point(lambda v: int(v * 0.8)))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle(box, int(r * U), fill=C.STAGE800 + (246,))
    d.rounded_rectangle(box, int(r * U), outline=(255, 255, 255, 34), width=max(1, int(1.5 * U)))
    d.line((box[0] + r * U, box[1] + 1.5 * U, box[2] - r * U, box[1] + 1.5 * U), fill=(255, 255, 255, 26), width=max(1, int(U)))
    ax, ay, ar = box[0] + 34 * U + 54 * U, box[1] + h * U / 2, 54 * U
    if b.get('logo') and os.path.exists(b['logo']):
        lg = Image.open(b['logo']).convert('RGBA').resize((int(2 * ar), int(2 * ar)), Image.LANCZOS)
        mk = Image.new('L', lg.size, 0); ImageDraw.Draw(mk).ellipse((0, 0, lg.size[0] - 1, lg.size[1] - 1), fill=255)
        im.paste(lg, (int(ax - ar), int(ay - ar)), mk)
        d.ellipse((ax - ar, ay - ar, ax + ar, ay + ar), outline=(255, 255, 255, 40), width=max(1, int(1.5 * U)))
    else:
        d.ellipse((ax - ar, ay - ar, ax + ar, ay + ar), fill=(44, 45, 49, 255))
    tx = ax + ar + 28 * U
    if b.get('label'):
        lf = vfont('GeistMono-VF.ttf', 18, 500)
        tracked(d, (tx, box[1] + 40 * U), b['label'].upper(), lf, C.TEXT_MUTED + (255,), 0.14)
    if b.get('thumb') and os.path.exists(b['thumb']):           # build-anything v2: a teaser card shows a picture, not a button
        th = Image.open(b['thumb']).convert('RGBA'); tw = THUMB_W; thh = int(tw * th.size[1] / th.size[0])
        th = th.resize((int(tw * U), int(thh * U)), Image.LANCZOS)
        mk = Image.new('L', th.size, 0); ImageDraw.Draw(mk).rounded_rectangle((0, 0, th.size[0] - 1, th.size[1] - 1), int(14 * U), fill=255)
        x0, y0 = int(box[2] - (28 + tw) * U), int(box[1] + (h - thh) * U / 2)
        im.paste(th, (x0, y0), mk)
        d.rounded_rectangle((x0, y0, x0 + th.size[0], y0 + th.size[1]), int(14 * U), outline=(255, 255, 255, 60), width=max(1, int(1.5 * U)))
    return im, box, tx


def cta_state(b, t):
    dur = b['t1'] - b['t0']
    land = min(1.0, max(0.0, t / 0.5)); out = min(1.0, max(0.0, (dur - t) / 0.35))
    if land <= 0 or out <= 0: return None
    url = b['url']; cps = b.get('cps', 12.0); t0 = b.get('type_at', 0.6)
    n = int(max(0, min(len(url), (t - t0) * cps + 1e-6))) if t >= t0 else 0
    press = t0 + len(url) / cps + 0.45; typed_end = t0 + len(url) / cps
    blink = True if t < typed_end else int((t - typed_end) * 2.2) % 2 == 0
    caret = t < press + 0.12 and blink
    pp = (t - press) / 0.24
    sc = float(1 - 0.08 * np.sin(np.pi * pp)) if 0 <= pp <= 1 else 1
    col = C.AZURE_INK if 0 <= pp <= 1 else C.AZURE
    return (land, out, n, caret, sc, col)


def cta_draw(b, state, cache):
    if 'st' not in cache: cache['st'] = cta_static(b)
    base, box, tx = cache['st']
    land, out, n, caret, sc, col = state
    e = M.ease('power3.out')(land)
    im = base.copy(); d = ImageDraw.Draw(im)
    url = b['url']
    if 'fb' not in cache:                   # the whole URL must fit left of the button: shrink long URLs (never under 30)
        avail = (box[2] - (28 + THUMB_W + 28) * U if b.get('thumb') else box[2] - (40 + 160 + 28) * U if b.get('button') else box[2] - 40 * U) - tx
        size = 44
        while size > 30 and vfont('Figtree-VF.ttf', size, 600).getlength(url) > avail: size -= 1
        cache['fb'] = vfont('Figtree-VF.ttf', size, 600)
    fb = cache['fb']
    ty = box[1] + (104 if b.get('label') else 88) * U
    d.text((tx, ty), url[:n], font=fb, fill=(255, 255, 255, 255), anchor='lm')
    if caret:
        cw = fb.getlength(url[:n])
        d.rounded_rectangle((tx + cw + 5 * U, ty - 26 * U, tx + cw + 9 * U, ty + 26 * U), int(2 * U), fill=C.AZURE + (255,))
    if b.get('button'):
        bxc, byc = box[2] - (40 + 80) * U, box[1] + b.get('box', CTA_BOX)[3] * U / 2
        hw, hh = 80 * U * sc, 38 * U * sc
        glow = Image.new('L', im.size, 0); ImageDraw.Draw(glow).rounded_rectangle((bxc - hw, byc - hh, bxc + hw, byc + hh), int(hh), fill=255)
        glow = glow.filter(ImageFilter.GaussianBlur(16 * U))
        gl = Image.new('RGBA', im.size, C.AZURE + (0,)); gl.putalpha(glow.point(lambda v: int(v * 0.55)))
        im = Image.alpha_composite(im, gl); d = ImageDraw.Draw(im)
        d.rounded_rectangle((bxc - hw, byc - hh, bxc + hw, byc + hh), int(hh), fill=col + (255,))
        d.text((bxc, byc), b['button'], font=vfont('Figtree-VF.ttf', 32 * sc, 600), fill=(255, 255, 255, 255), anchor='mm')
    canvas = np.zeros((C.TH, C.TW, 4), np.float32)
    x, y, w, h = b.get('box', CTA_BOX)
    cx, cy = (x + w / 2) * U, (y + h / 2 + 40 * (1 - e) + 24 * (1 - out)) * U
    place(canvas, im, cx, cy, 0.94 + 0.06 * e, min(1.0, land * 2.2) * out)
    return canvas


def cta_events(b):
    url = b['url']; cps = b.get('cps', 12.0); t0 = b.get('type_at', 0.6)
    ev = [dict(t=b['t0'] + 0.06, type='pop')]
    ev += [dict(t=b['t0'] + t0 + k / cps, type='key') for k in range(len(url))]
    if b.get('button'): ev.append(dict(t=b['t0'] + t0 + len(url) / cps + 0.45, type='click'))
    return ev


KINDS = {'words': (words_state, words_draw), 'cta': (cta_state, cta_draw)}


class Frames:
    """frames by state: the drawing (an RGBA float canvas) is made once per distinct state and kept as its uint8 box;
    each output frame is the persistent transparent frame with that box written in (what np.clip(canvas + 0.5) gave)"""

    def __init__(self, b):
        self.b = b; self.state_fn, self.draw_fn = KINDS[b['kind']]; self.cache = {}; self.boxes = {}
        self.frame = np.zeros((C.TH, C.TW, 4), np.uint8); self.last = None

    def box(self, state):
        if state not in self.boxes:
            canvas = self.draw_fn(self.b, state, self.cache)
            ys, xs = np.where(canvas[..., 3] > 0)
            if len(ys):
                y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
                self.boxes[state] = ((y0, y1, x0, x1), np.clip(canvas[y0:y1, x0:x1] + 0.5, 0, 255).astype(np.uint8))
            else:
                self.boxes[state] = None
        return self.boxes[state]

    def at(self, t):
        """the full RGBA uint8 frame for beat-relative time t (a view of the persistent buffer)"""
        state = self.state_fn(self.b, t)
        box = None if state is None else self.box(state)
        if self.last is not None:                                 # clear what the previous frame drew
            y0, y1, x0, x1 = self.last; self.frame[y0:y1, x0:x1] = 0
        if box is None: self.last = None; return self.frame
        (y0, y1, x0, x1), px = box
        self.frame[y0:y1, x0:x1] = px; self.last = (y0, y1, x0, x1)
        return self.frame


def render(bid, preview=None):
    b = M.beat(bid)
    f0, f1 = M.frames_of(b['t0'], b['t1'])
    os.makedirs(C.MEDIA, exist_ok=True); os.makedirs('preview', exist_ok=True); os.makedirs('events', exist_ok=True)
    ev = cta_events(b) if b['kind'] == 'cta' else words_events(b) if b['kind'] == 'words' else []
    # absolute times + the beat start they were written for: audio.py re-bases them when a recut moves the beat
    # (claude-code crash course review 2: twelve cards kept their pre-recut sounds, 26-31 s early, with nothing on screen)
    json.dump(dict(beat_t0=b['t0'], events=ev), open(f'events/{bid}.json', 'w'), indent=1)
    fr = Frames(b)
    if preview is not None:
        for t in preview:
            f = fr.at(t).astype(np.float32)
            # preview on a mid-grey checker so the alpha is visible
            bg = np.full((C.TH, C.TW, 3), 90, np.float32)
            a = f[..., 3:4] / 255
            Image.fromarray((bg * (1 - a) + f[..., :3] * a).astype(np.uint8)).save(f'preview/{bid}_{t:06.2f}.png')
        print(f'{bid}: previews in preview/{bid}_*.png'); return
    out = os.path.join(C.MEDIA, f'{bid}{TAG}.mov')
    enc = M.prores4444(out, C.TW, C.TH)
    for n in range(f1 - f0):
        enc.stdin.write(fr.at(n / C.FPS).tobytes())
    enc.stdin.close(); enc.wait()
    print(f'{bid}: {f1 - f0} frames ({len(fr.boxes)} distinct drawings) -> {out} | {len(ev)} sfx events', flush=True)


def run_parallel(ids, jobs):
    import subprocess, time
    keep = [a for a in sys.argv[1:] if a not in ids and a != '--jobs' and not a.isdigit()]
    procs, pending, failed = [], list(ids), []
    while pending or procs:
        while pending and len(procs) < jobs:
            bid = pending.pop(0); procs.append((bid, subprocess.Popen([sys.executable, __file__, bid] + keep)))
        time.sleep(0.5)
        for item in procs[:]:
            if item[1].poll() is not None:
                procs.remove(item)
                if item[1].returncode: failed.append(item[0]); print(f'FAILED {item[0]} (exit {item[1].returncode})')
    return failed


if __name__ == '__main__':
    argv = sys.argv[1:]
    prev = None; jobs = 3
    if '--tag' in argv: k = argv.index('--tag'); argv = argv[:k] + argv[k + 2:]
    if '--jobs' in argv: k = argv.index('--jobs'); jobs = int(argv[k + 1]); argv = argv[:k] + argv[k + 2:]
    if '--preview' in argv:
        k = argv.index('--preview'); prev = [float(x) for x in argv[k + 1].split(',')]; argv = argv[:k] + argv[k + 2:]
    ids = [a for a in argv if not a.startswith('--')]
    if len(ids) > 1 and jobs > 1 and prev is None:
        sys.exit(1 if run_parallel(ids, jobs) else 0)
    for bid in ids:
        render(bid, prev)

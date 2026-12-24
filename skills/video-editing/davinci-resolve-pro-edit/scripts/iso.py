"""Isometric 3D illustrations ("top-down 3D", 2:1 dimetric), drawn as one SVG: the house style for anything physical
in an explainer - a restaurant, an office, a shop, a warehouse, a server room, a desk setup, a city block.

Leon, 2026-11-28, after a flat floor plan of circles and rectangles had to be rebuilt as a 3D diorama: "keep these
illustrations interesting. Instead of creating a flat thing with circles and squares ... create a top-down 3D version
of it." The reference build is examples/iso_restaurant.py (the Oak and Barrel, Hermes Agent review 2).

World: x runs right-down, y left-down, z up, in units (~0.5 m). Iso(U, ox, oy) projects (x, y, z) to screen px:
    sx = ox + (x - y) * U        sy = oy + (x + y) * U / 2 - z * U * 1.18
The visible faces of a box are its top, its +y face (front-left, lit) and its +x face (front-right, in shade).

    sc = Scene(U=34, W=14, D=10, H=2.7)              # floor W x D units, H = the tallest thing (walls)
    sc.room(floor='oak', walls=True)                 # slab + floor texture + two cut-away back walls (optional)
    sc.add(table_rect(sc.I, 4, 3, 6, 4.5), chair(sc.I, 5, 2.55, '+y'), plant(sc.I, 1, 9))
    sc.decal(floor_ellipse(sc.I, 5, 3.75, 2, 1.5, 'url(#azGlow)'), gid='glow1')   # decals lie on the floor, under everything
    svg = sc.render()                                # one <svg>, painter-sorted; sc.w, sc.h = its size
    sc.at(5, 3.75, 0.78)                             # screen px of a world point (to pin labels and badges on)

Objects are Obj(footprint box, svg). order() is a topological painter's sort on the boxes: A is drawn before B when A
is behind B on a separating axis. Only pairs whose SCREEN boxes overlap get an edge - edges between every pair made
cycles and drew chairs over the table in front of them. Keep every object a box-like footprint (split an L-shape
into two objects); a thin thing on top of another (a monitor on a desk) is its own object, stacked by z.

Animate with ids: wrap a piece in a group (`gid=` on the props, or `g(id, svg)`) and drive its opacity from the
graphic's keyframes (a booked table lights up, a server's LEDs come on, a person appears). Opacity on groups is safe;
move whole layers (the SVG's wrapper div) rather than single groups, so the depth order never breaks.

Check a scene before it goes into a graphic:  python scripts/iso.py demo out.png   (or preview(svg, 'x.png'))
"""
import math, os, subprocess, sys, tempfile

ZK = 1.18                                   # z stretch: walls and furniture read a little taller than true dimetric

# palette: the channel's graphite stage with warm, real materials; azure = the "lit up / active / booked" state
AZ, AZ_L, AZ_R = '#2F95FF', '#2A7EDB', '#1E62B5'
MINT, EMBER = '#4FD6A0', '#FF8A5B'
OAK, OAK_LINE, SLAB_L, SLAB_R = '#7E5B3E', 'rgba(40,24,12,.22)', '#3E2B1C', '#2B1E14'
TILE, TILE_LINE, TILE_L, TILE_R = '#3A3D44', 'rgba(255,255,255,.06)', '#26282D', '#1B1D21'
WALL_Y, WALL_X, WALL_TOP = '#3A3733', '#2D2B28', '#5E5850'
CLOTH, CLOTH_L, CLOTH_R = '#F1ECE3', '#D8D0C2', '#BDB3A3'
CHAIR, CHAIR_TOP, LEG = '#2F2A26', '#4A413A', '#1F1B18'
WALNUT, STONE, POT = '#5B3D28', '#D9D2C6', '#B9744D'
LEAF1, LEAF2, LEAF3 = '#2F6B45', '#3F8A57', '#5AAE70'
METAL, METAL_DARK = '#3B3F47', '#202329'

GRADS = {
    'azTop': '<linearGradient id="azTop" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7CC0FF"/><stop offset="1" stop-color="#2F95FF"/></linearGradient>',
    'azSide': '<linearGradient id="azSide" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2A86E8"/><stop offset="1" stop-color="#1A5BAF"/></linearGradient>',
    'clothG': f'<linearGradient id="clothG" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{CLOTH_L}"/><stop offset="1" stop-color="{CLOTH_R}"/></linearGradient>',
    'potG': '<linearGradient id="potG" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#C98258"/><stop offset="1" stop-color="#8E5333"/></linearGradient>',
    'darkG': '<linearGradient id="darkG" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4A433D"/><stop offset="1" stop-color="#25211E"/></linearGradient>',
    'winG': '<linearGradient id="winG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE2B0"/><stop offset="1" stop-color="#F0A45E"/></linearGradient>',
    'screenG': '<linearGradient id="screenG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5DB0FF"/><stop offset=".55" stop-color="#2F95FF"/><stop offset="1" stop-color="#1B4F99"/></linearGradient>',
    'skinG': '<radialGradient id="skinG" cx=".38" cy=".35" r=".7"><stop offset="0" stop-color="#F3C9A6"/><stop offset="1" stop-color="#B9825F"/></radialGradient>',
    'azGlow': '<radialGradient id="azGlow"><stop offset="0" stop-color="#2F95FF" stop-opacity=".75"/><stop offset=".55" stop-color="#2F95FF" stop-opacity=".28"/><stop offset="1" stop-color="#2F95FF" stop-opacity="0"/></radialGradient>',
    'warm': '<radialGradient id="warm"><stop offset="0" stop-color="#FFC98A" stop-opacity=".30"/><stop offset="1" stop-color="#FFC98A" stop-opacity="0"/></radialGradient>',
    'shadowG': '<radialGradient id="shadowG"><stop offset="0" stop-color="#000" stop-opacity=".45"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>',
}


class Iso:
    def __init__(self, U, ox, oy, zk=ZK):
        self.U, self.ox, self.oy, self.ZS = U, ox, oy, U * zk

    def p(self, x, y, z=0.0):
        return (self.ox + (x - y) * self.U, self.oy + (x + y) * self.U / 2 - z * self.ZS)

    def pts(self, ps):
        return ' '.join(f'{a:.1f},{b:.1f}' for a, b in (self.p(*q) for q in ps))


def shade(hexc, k):
    """k < 1 darkens, k > 1 lightens towards white"""
    h = hexc.lstrip('#'); r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
    f = (lambda c: max(0, min(255, round(c * k)))) if k <= 1 else (lambda c: max(0, min(255, round(c + (255 - c) * (k - 1)))))
    return f'#{f(r):02X}{f(g):02X}{f(b):02X}'


def g(gid, svg, hidden=True):
    """an animatable group (opacity 0 until the graphic's keyframes fade it in)"""
    return f'<g id="{gid}"' + (' style="opacity:0"' if hidden else '') + f'>{svg}</g>'


class Obj:
    """something with a footprint box (x0..x1, y0..y1, z0..z1) and its svg"""
    def __init__(self, x0, y0, x1, y1, z0, z1, svg, tag=''):
        self.b = (x0, y0, x1, y1, z0, z1); self.svg = svg; self.tag = tag


def box_svg(I, x0, y0, z0, x1, y1, z1, col, top=None, left=None, right=None, extra='', stroke=None):
    """the three visible faces of a box: top, the +y face (front-left, lit), the +x face (front-right, shade)"""
    top = top or shade(col, 1.12); left = left or shade(col, 0.86); right = right or shade(col, 0.64)
    st = f' stroke="{stroke}" stroke-width="0.8" stroke-linejoin="round"' if stroke else ''
    return (f'<polygon points="{I.pts([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)])}" fill="{left}"{st}/>'
            f'<polygon points="{I.pts([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)])}" fill="{right}"{st}/>'
            f'<polygon points="{I.pts([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)])}" fill="{top}"{st}{extra}/>')


def cyl_svg(I, cx, cy, r, z0, z1, col, top=None, grad=None):
    """a vertical cylinder: side (a horizontal gradient reads as round) + top ellipse"""
    rx, ry = r * I.U * math.sqrt(2), r * I.U * math.sqrt(2) / 2
    (bx, by), (tx, ty) = I.p(cx, cy, z0), I.p(cx, cy, z1)
    side = f'url(#{grad})' if grad else shade(col, 0.75)
    return (f'<path d="M{tx - rx:.1f},{ty:.1f} L{bx - rx:.1f},{by:.1f} A{rx:.1f},{ry:.1f} 0 0 0 {bx + rx:.1f},{by:.1f} L{tx + rx:.1f},{ty:.1f} Z" fill="{side}"/>'
            f'<ellipse cx="{tx:.1f}" cy="{ty:.1f}" rx="{rx:.1f}" ry="{ry:.1f}" fill="{top or shade(col, 1.1)}"/>')


def face_y(I, x0, x1, y, z0, z1, fill, extra=''):
    """a rectangle on a +y-facing plane (front-left): screens, windows, doors, labels on a box's front"""
    return f'<polygon points="{I.pts([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)])}" fill="{fill}"{extra}/>'


def face_x(I, x, y0, y1, z0, z1, fill, extra=''):
    """a rectangle on a +x-facing plane (front-right)"""
    return f'<polygon points="{I.pts([(x, y0, z0), (x, y1, z0), (x, y1, z1), (x, y0, z1)])}" fill="{fill}"{extra}/>'


def floor_ellipse(I, cx, cy, rx_u, ry_u, fill, extra='', z=0.002):
    """an ellipse lying on the floor, axis-aligned in WORLD units (rx_u along x, ry_u along y)"""
    ps = [I.p(cx + rx_u * math.cos(a), cy + ry_u * math.sin(a), z) for a in (2 * math.pi * k / 40 for k in range(40))]
    return '<path d="M' + ' L'.join(f'{a:.1f},{b:.1f}' for a, b in ps) + f' Z" fill="{fill}"{extra}/>'


def floor_poly(I, ps, fill, extra='', z=0.002):
    """a polygon on the floor (rugs, paths, zones, parking bays): ps = [(x, y), ...] in world units"""
    return f'<polygon points="{I.pts([(x, y, z) for x, y in ps])}" fill="{fill}"{extra}/>'


def order(objs, I=None):
    """topological painter's order: A before B when A is behind B on a separating axis of their boxes (a ray towards the
    viewer only ever grows x, y and z, so the box on the smaller side of a separating plane can't cover the other). Only
    pairs whose screen boxes overlap get an edge - pairs that can't overlap would otherwise make cycles."""
    n = len(objs); after = [set() for _ in range(n)]; indeg = [0] * n

    def sbox(o):
        x0, y0, x1, y1, z0, z1 = o.b
        ps = [I.p(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
        return (min(a for a, _ in ps), min(b for _, b in ps), max(a for a, _ in ps), max(b for _, b in ps))
    SB = [sbox(o) for o in objs] if I else None

    def overlap(i, j):
        if SB is None: return True
        a, b = SB[i], SB[j]
        return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]

    def behind(a, b):
        ax0, ay0, ax1, ay1, az0, az1 = a.b; bx0, by0, bx1, by1, bz0, bz1 = b.b
        e = 1e-6
        if ax1 <= bx0 + e and not (bx1 <= ax0 + e): return True
        if bx1 <= ax0 + e: return False
        if ay1 <= by0 + e: return True
        if by1 <= ay0 + e: return False
        if az1 <= bz0 + e: return True           # stacked: the lower one first
        if bz1 <= az0 + e: return False
        return (ax0 + ax1 + ay0 + ay1) < (bx0 + bx1 + by0 + by1)
    for i in range(n):
        for j in range(i + 1, n):
            if not overlap(i, j): continue
            if behind(objs[i], objs[j]): after[i].add(j)
            else: after[j].add(i)
    for i in range(n):
        for j in after[i]: indeg[j] += 1
    depth = lambda i: sum(objs[i].b[:4])
    ready = sorted([i for i in range(n) if indeg[i] == 0], key=depth)
    out = []
    while ready:
        i = ready.pop(0); out.append(objs[i])
        for j in after[i]:
            indeg[j] -= 1
            if indeg[j] == 0: ready.append(j)
        ready.sort(key=depth)
    if len(out) < n:                              # a cycle: two footprints interpenetrate - split one of them
        print(f'iso: painter cycle, {n - len(out)} objects ({", ".join(sorted({o.tag for o in objs if o not in out}))})')
        seen = set(map(id, out)); out += sorted([o for o in objs if id(o) not in seen], key=lambda o: sum(o.b[:4]))
    return out


# ---------------------------------------------------------------- props (return Obj or a list of Obj)
def box(I, x0, y0, x1, y1, z0, z1, col, tag='box', **kw):
    return Obj(x0, y0, x1, y1, z0, z1, box_svg(I, x0, y0, z0, x1, y1, z1, col, **kw), tag)


def chair(I, x, y, face, col=CHAIR):
    """a dining chair (4 thin legs, a seat, a back) with its seat centre at (x, y), facing `face` (+x/-x/+y/-y, towards the table)"""
    s, lg, zs = 0.25, 0.055, 0.44; objs = []
    for dx in (-1, 1):
        for dy in (-1, 1):
            lx, ly = x + dx * (s - lg), y + dy * (s - lg)
            objs.append(box(I, lx - lg, ly - lg, lx + lg, ly + lg, 0, zs, LEG, 'leg'))
    objs.append(box(I, x - s, y - s, x + s, y + s, zs, zs + 0.08, col, 'seat', top=shade(col, 1.25)))
    t = 0.07
    bb = {'+x': (x - s, y - s, x - s + t, y + s), '-x': (x + s - t, y - s, x + s, y + s),
          '+y': (x - s, y - s, x + s, y - s + t)}.get(face, (x - s, y + s - t, x + s, y + s))
    objs.append(box(I, *bb, zs + 0.08, 1.1, col, 'chairback', top=shade(col, 1.25)))
    return objs


def table_rect(I, x0, y0, x1, y1, cloth=True, gid=None, col=WALNUT):
    """a table (clothed: the cloth hangs to z .45, top at .78). gid = an azure 'active' copy of the top, hidden, in the
    table's own depth slot (light it up with opacity)"""
    if cloth:
        svg = (box_svg(I, x0 + 0.12, y0 + 0.12, 0, x1 - 0.12, y1 - 0.12, 0.45, '#2A2420')
               + box_svg(I, x0, y0, 0.45, x1, y1, 0.78, CLOTH, top=CLOTH, left=CLOTH_L, right=CLOTH_R))
        za = 0.45
    else:
        svg = ''.join(box_svg(I, lx, ly, 0, lx + 0.1, ly + 0.1, 0.72, LEG) for lx in (x0 + 0.08, x1 - 0.18) for ly in (y0 + 0.08, y1 - 0.18))
        svg += box_svg(I, x0, y0, 0.72, x1, y1, 0.78, col)
        za = 0.72
    if gid: svg += g(gid, box_svg(I, x0, y0, za, x1, y1, 0.78, AZ, top='url(#azTop)', left=AZ_L, right=AZ_R))
    return Obj(x0, y0, x1, y1, 0, 0.78, svg, 'table')


def table_round(I, cx, cy, r, gid=None):
    svg = cyl_svg(I, cx, cy, 0.12, 0, 0.5, '#2A2420') + cyl_svg(I, cx, cy, r, 0.46, 0.78, CLOTH, top=CLOTH, grad='clothG')
    if gid: svg += g(gid, cyl_svg(I, cx, cy, r, 0.46, 0.78, AZ, top='url(#azTop)', grad='azSide'))
    return Obj(cx - r, cy - r, cx + r, cy + r, 0, 0.78, svg, 'table')


def seats_round(I, cx, cy, r):
    """chairs around a round table: 2 for a small one, 4 for a bigger one"""
    if r < 0.6: seats = [(cx - r - 0.42, cy, '+x'), (cx + r + 0.42, cy, '-x')]
    else: seats = [(cx - r - 0.4, cy, '+x'), (cx + r + 0.4, cy, '-x'), (cx, cy - r - 0.4, '+y'), (cx, cy + r + 0.4, '-y')]
    return [o for sx, sy, f in seats for o in chair(I, sx, sy, f)]


def seats_rect(I, x0, y0, x1, y1):
    """chairs along both long sides (one per ~1.1 units), plus the ends of a short table"""
    objs, nx = [], max(1, round((x1 - x0) / 1.08))
    for k in range(nx):
        xx = x0 + (x1 - x0) * (k + 0.5) / nx
        objs += chair(I, xx, y0 - 0.42, '+y') + chair(I, xx, y1 + 0.42, '-y')
    if (x1 - x0) < 2: objs += chair(I, x0 - 0.42, (y0 + y1) / 2, '+x') + chair(I, x1 + 0.42, (y0 + y1) / 2, '-x')
    return objs


def plant(I, cx, cy, s=1.0):
    """a potted plant (terracotta pot, layered leaves)"""
    pot = cyl_svg(I, cx, cy, 0.32 * s, 0, 0.55 * s, POT, top='#7A4A2E', grad='potG')
    tx, ty = I.p(cx, cy, 0.55 * s); U = I.U * s; leaves = ''
    for dx, dy, r, c in ((-0.35, -0.9, .42, LEAF1), (0.38, -0.95, .40, LEAF1), (0, -1.45, .46, LEAF2), (-0.42, -1.55, .34, LEAF2),
                         (0.45, -1.6, .34, LEAF2), (0.05, -2.0, .36, LEAF3), (-0.15, -0.55, .36, LEAF2), (0.25, -0.6, .32, LEAF3)):
        leaves += f'<circle cx="{tx + dx * U:.1f}" cy="{ty + dy * U:.1f}" r="{r * U:.1f}" fill="{c}"/>'
    return Obj(cx - 0.34 * s, cy - 0.34 * s, cx + 0.34 * s, cy + 0.34 * s, 0, 2.2 * s, pot + leaves, 'plant')


def stool(I, cx, cy):
    return Obj(cx - 0.26, cy - 0.26, cx + 0.26, cy + 0.26, 0, 0.85,
               cyl_svg(I, cx, cy, 0.07, 0, 0.78, '#1E1B19') + cyl_svg(I, cx, cy, 0.26, 0.74, 0.85, CHAIR, top=CHAIR_TOP, grad='darkG'), 'stool')


def desk(I, x0, y0, x1, y1, col=WALNUT, z=0.74):
    """a desk: four legs and a top; put a monitor / laptop / tower on it at z"""
    legs = [box(I, lx, ly, lx + 0.09, ly + 0.09, 0, z - 0.05, METAL_DARK, 'leg') for lx in (x0 + 0.06, x1 - 0.15) for ly in (y0 + 0.06, y1 - 0.15)]
    return legs + [box(I, x0, y0, x1, y1, z - 0.05, z, col, 'desktop')]


def monitor(I, x, y, w=1.1, z=0.74, gid=None, screen='url(#screenG)'):
    """a monitor facing +y (towards the viewer's left) standing at (x, y) on a surface at height z; the screen glows azure
    (gid = an extra hidden glow you can switch on)"""
    t, h0, h1 = 0.06, z + 0.22, z + 0.92
    svg = box_svg(I, x - 0.18, y - 0.14, z, x + 0.18, y + 0.14, z + 0.03, METAL_DARK)                   # foot
    svg += box_svg(I, x - 0.04, y - 0.04, z, x + 0.04, y + 0.04, h0 + 0.1, METAL)                        # neck
    svg += box_svg(I, x - w / 2, y + 0.06, h0, x + w / 2, y + 0.06 + t, h1, '#15171B')                    # panel
    svg += face_y(I, x - w / 2 + 0.05, x + w / 2 - 0.05, y + 0.06 + t + 0.001, h0 + 0.05, h1 - 0.05, screen)
    if gid: svg += g(gid, face_y(I, x - w / 2 + 0.05, x + w / 2 - 0.05, y + 0.06 + t + 0.002, h0 + 0.05, h1 - 0.05, '#BFE0FF', ' opacity=".55"'))
    return Obj(x - w / 2, y - 0.14, x + w / 2, y + 0.14 + t, z, h1, svg, 'monitor')


def laptop(I, x, y, z=0.74):
    """an open laptop facing +y at (x, y) on a surface at height z"""
    svg = box_svg(I, x - 0.45, y - 0.3, z, x + 0.45, y + 0.3, z + 0.04, '#9EA4AE', top='#C9CDD3')
    svg += box_svg(I, x - 0.45, y - 0.34, z + 0.04, x + 0.45, y - 0.3, z + 0.62, '#7D838D')
    svg += face_y(I, x - 0.4, x + 0.4, y - 0.299, z + 0.08, z + 0.58, 'url(#screenG)')
    return Obj(x - 0.45, y - 0.34, x + 0.45, y + 0.3, z, z + 0.62, svg, 'laptop')


def pc_tower(I, x0, y0, z=0.0, led=AZ):
    """a desktop PC tower (0.4 x 0.9 x 0.95) with a lit glass side and an LED strip on the front"""
    x1, y1, z1 = x0 + 0.4, y0 + 0.9, z + 0.95
    svg = box_svg(I, x0, y0, z, x1, y1, z1, '#1B1D22', top='#2A2D33')
    svg += face_y(I, x0 + 0.17, x0 + 0.23, y1 + 0.001, z + 0.12, z1 - 0.12, led)
    svg += face_x(I, x1 + 0.001, y0 + 0.08, y1 - 0.08, z + 0.1, z1 - 0.1, 'rgba(47,149,255,.22)')
    for k in range(3):
        cy_ = y0 + 0.2 + k * 0.25
        a = I.p(x1 + 0.002, cy_, z + 0.62); svg += f'<circle cx="{a[0]:.1f}" cy="{a[1]:.1f}" r="{0.09 * I.U:.1f}" fill="none" stroke="{led}" stroke-width="1.5" opacity=".8"/>'
    return Obj(x0, y0, x1, y1, z, z1, svg, 'tower')


def server_rack(I, x0, y0, w=0.9, d=1.0, h=2.2, units=8, gid=None, led=(MINT, AZ)):
    """a server rack whose front faces +y: blade units with vents and status LEDs (gid = a hidden extra row of lit LEDs)"""
    x1, y1 = x0 + w, y0 + d
    svg = box_svg(I, x0, y0, 0, x1, y1, h, '#22252B', top='#30343B', right='#17191D')
    lit = ''
    for k in range(units):
        za, zb = 0.15 + k * (h - 0.3) / units, 0.15 + (k + 1) * (h - 0.3) / units - 0.05
        svg += face_y(I, x0 + 0.06, x1 - 0.06, y1 + 0.001, za, zb, '#2E323A')
        svg += f'<polyline points="{I.pts([(x0 + 0.1, y1 + 0.002, (za + zb) / 2), (x1 - 0.32, y1 + 0.002, (za + zb) / 2)])}" stroke="#454A54" stroke-width="2" fill="none"/>'
        for j, c in enumerate(led):
            a = I.p(x1 - 0.22 + j * 0.1, y1 + 0.003, (za + zb) / 2)
            svg += f'<circle cx="{a[0]:.1f}" cy="{a[1]:.1f}" r="{0.035 * I.U + 0.8:.1f}" fill="{c if (k + j) % 3 else "#3A3F48"}"/>'
            lit += f'<circle cx="{a[0]:.1f}" cy="{a[1]:.1f}" r="{0.06 * I.U + 1:.1f}" fill="{c}" opacity=".9"/>'
    if gid: svg += g(gid, lit)
    return Obj(x0, y0, x1, y1, 0, h, svg, 'rack')


def person(I, cx, cy, col=AZ, s=1.0, gid=None):
    """a simple standing figure (the friendly 'pawn' of isometric illustrations): body in a colour, round head"""
    body = cyl_svg(I, cx, cy, 0.2 * s, 0, 1.25 * s, col, top=shade(col, 1.2), grad=None)
    hx, hy = I.p(cx, cy, 1.52 * s); r = 0.2 * s * I.U * 1.25
    svg = body + f'<circle cx="{hx:.1f}" cy="{hy:.1f}" r="{r:.1f}" fill="url(#skinG)"/>'
    if gid: svg = g(gid, svg)
    return Obj(cx - 0.22 * s, cy - 0.22 * s, cx + 0.22 * s, cy + 0.22 * s, 0, 1.75 * s, svg, 'person')


# ---------------------------------------------------------------- the scene
class Scene:
    """an isometric diorama: a W x D floor (units), H = the tallest thing above it, U = px per unit"""
    def __init__(self, U=32, W=14.0, D=10.0, H=2.7, slab=0.42, pad=(18, 18, 18, 22)):
        self.U, self.W, self.D, self.H, self.slab = U, W, D, H, slab
        ox = D * U + pad[0] + 0.3 * U
        top_y = pad[1] + H * U * ZK + 0.3 * U
        self.I = Iso(U, ox, top_y)
        self.w = round((W + D + 0.6) * U + pad[0] + pad[2])
        self.h = round(top_y + (W + D) * U / 2 + slab * self.I.ZS + pad[3])
        self.under, self.objs, self.extra_defs = [], [], []

    def at(self, x, y, z=0.0):
        """screen px (inside the svg) of a world point: pin badges, labels and pointers on it"""
        a, b = self.I.p(x, y, z); return round(a, 1), round(b, 1)

    def add(self, *items):
        for it in items:
            if isinstance(it, (list, tuple)): self.add(*it)
            else: self.objs.append(it)
        return self

    def decal(self, svg, gid=None, hidden=True):
        """something lying on the floor (shadow, glow, rug, path): drawn after the floor, before every object"""
        self.under.append(g(gid, svg, hidden) if gid else svg); return self

    def room(self, floor='oak', walls=True, wall_t=0.28, ground_shadow=True):
        """the slab (oak planks | tile grid | plain), optional cut-away back walls (left x=0, right y=0) as objects.
        Returns the two wall objects (or None) so you can add windows/shelves to their svg before render()."""
        I, W, D, S = self.I, self.W, self.D, self.slab
        if ground_shadow:
            cx, cy = I.p(W / 2, D / 2, -S)
            self.under.append(f'<ellipse cx="{cx:.1f}" cy="{cy + 26:.1f}" rx="{(W + D) * self.U * 0.52:.1f}" ry="{(W + D) * self.U * 0.17:.1f}" fill="url(#shadowG)"/>')
        col, line, sl, sr = (OAK, OAK_LINE, SLAB_L, SLAB_R) if floor == 'oak' else (TILE, TILE_LINE, TILE_L, TILE_R)
        self.under.append(box_svg(I, 0, 0, -S, W, D, 0, col, top=col, left=sl, right=sr))
        tex = ''
        if floor == 'oak':                         # long boards along x, 0.5 wide, staggered joints
            for k in range(1, int(D / 0.5)):
                y = k * 0.5
                tex += f'<polyline points="{I.pts([(0, y, 0), (W, y, 0)])}" fill="none" stroke="{line}" stroke-width="1"/>'
                x = (k * 1.37) % 2.6
                while x < W:
                    tex += f'<polyline points="{I.pts([(x, y - 0.5, 0), (x, y, 0)])}" fill="none" stroke="{line}" stroke-width="1"/>'
                    x += 2.6
        elif floor == 'tile':                      # a 1-unit grid (offices, data centres, shops)
            for k in range(1, int(D)): tex += f'<polyline points="{I.pts([(0, k, 0), (W, k, 0)])}" fill="none" stroke="{line}" stroke-width="1"/>'
            for k in range(1, int(W)): tex += f'<polyline points="{I.pts([(k, 0, 0), (k, D, 0)])}" fill="none" stroke="{line}" stroke-width="1"/>'
        self.extra_defs.append(f'<clipPath id="floorClip"><polygon points="{I.pts([(0, 0, 0), (W, 0, 0), (W, D, 0), (0, D, 0)])}"/></clipPath>')
        if tex: self.under.append(f'<g clip-path="url(#floorClip)">{tex}</g>')
        if not walls: return None
        t, H = wall_t, self.H
        wl = Obj(-t, 0, 0, D, 0, H, box_svg(I, -t, 0, 0, 0, D, H, WALL_X, top=WALL_TOP, left=shade(WALL_X, 0.8), right=WALL_X), 'wallL')
        wr = Obj(-t, -t, W, 0, 0, H, box_svg(I, -t, -t, 0, W, 0, H, WALL_Y, top=WALL_TOP, left=WALL_Y, right=shade(WALL_Y, 0.7)), 'wallR')
        self.objs += [wl, wr]
        return wl, wr

    def window_r(self, wall, xa, xb, z0=0.85, z1=2.3, frame='#6E675E'):
        """a warm-lit window with mullions on the right wall (the y=0 plane), plus its light pool on the floor"""
        I = self.I; xm = (xa + xb) / 2; zm = z0 + (z1 - z0) * 0.62
        s = f'<polygon points="{I.pts([(xa, 0, z0), (xb, 0, z0), (xb, 0, z1), (xa, 0, z1)])}" fill="url(#winG)" opacity=".92"/>'
        s += f'<polyline points="{I.pts([(xm, 0, z0), (xm, 0, z1)])}" stroke="#5E5850" stroke-width="3" fill="none"/>'
        s += f'<polyline points="{I.pts([(xa, 0, zm), (xb, 0, zm)])}" stroke="#5E5850" stroke-width="3" fill="none"/>'
        s += f'<polygon points="{I.pts([(xa, 0, z0), (xb, 0, z0), (xb, 0, z1), (xa, 0, z1)])}" fill="none" stroke="{frame}" stroke-width="3.5"/>'
        wall.svg += s
        a, b = I.p(xm, 1.6, 0)
        self.under.append(f'<g clip-path="url(#floorClip)"><ellipse cx="{a:.1f}" cy="{b:.1f}" rx="{2.3 * self.U:.1f}" ry="{1.0 * self.U:.1f}" fill="url(#warm)"/></g>')

    def contact_shadow(self, cx, cy, rx, ry):
        self.under.append(floor_ellipse(self.I, cx + 0.12, cy + 0.12, rx, ry, 'rgba(0,0,0,.28)'))

    def render(self):
        defs = '<defs>' + ''.join(GRADS.values()) + ''.join(self.extra_defs) + '</defs>'
        body = ''.join(self.under) + ''.join(o.svg for o in order(self.objs, self.I))
        return f'<svg width="{self.w}" height="{self.h}" viewBox="0 0 {self.w} {self.h}" style="display:block;overflow:visible">{defs}{body}</svg>'


def preview(svg, png, bg='#111214', reveal=True, extra_html=''):
    """render an svg (plus optional absolutely positioned html, e.g. pins) to a PNG with headless Chrome/Edge"""
    if reveal: svg = svg.replace('style="opacity:0"', '')
    html = (f'<html><body style="margin:0;background:{bg}"><div style="position:relative;display:inline-block;margin:40px">'
            f'{svg}{extra_html}</div></body></html>')
    import re
    m = re.search(r'width="(\d+)" height="(\d+)"', svg); w, h = (int(m.group(1)) + 80, int(m.group(2)) + 80) if m else (1600, 1000)
    tmp = os.path.join(tempfile.gettempdir(), 'iso_preview.html'); open(tmp, 'w', encoding='utf-8').write(html)
    for exe in (r'C:\Program Files\Google\Chrome\Application\chrome.exe', r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
                '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'google-chrome', 'chromium'):
        if os.path.isabs(exe) and not os.path.exists(exe): continue
        try:
            subprocess.run([exe, '--headless=new', '--disable-gpu', '--hide-scrollbars', f'--window-size={w},{h}',
                            f'--screenshot={os.path.abspath(png)}', 'file:///' + tmp.replace(os.sep, '/')],
                           check=True, capture_output=True, timeout=60)
            return png
        except (OSError, subprocess.SubprocessError):
            continue
    raise RuntimeError('no headless Chrome/Edge found: open ' + tmp + ' in a browser instead')


def demo():
    """a small office + server corner: shows every prop (python scripts/iso.py demo out.png)"""
    sc = Scene(U=40, W=11, D=8, H=2.6)
    wl, wr = sc.room(floor='tile')
    sc.window_r(wr, 5.6, 7.4); sc.window_r(wr, 8.2, 10.0)
    sc.add(server_rack(sc.I, 0.25, 0.6, gid='rackLit'), server_rack(sc.I, 0.25, 1.75), server_rack(sc.I, 0.25, 2.9))
    sc.contact_shadow(3.75, 4.3, 1.6, 0.9)
    sc.add(desk(sc.I, 2.4, 3.6, 5.1, 5.0), monitor(sc.I, 3.25, 3.85), monitor(sc.I, 4.35, 3.85, w=0.9),
           pc_tower(sc.I, 5.25, 3.9), chair(sc.I, 3.75, 5.6, '-y'), person(sc.I, 6.4, 5.9, col='#4FD6A0'))
    sc.contact_shadow(8.25, 3.1, 1.5, 0.9)
    sc.add(table_rect(sc.I, 7.0, 2.4, 9.5, 3.8, cloth=False, gid='tA'), laptop(sc.I, 7.8, 3.1), laptop(sc.I, 8.9, 3.1),
           seats_rect(sc.I, 7.0, 2.4, 9.5, 3.8), plant(sc.I, 10.4, 0.7), plant(sc.I, 0.7, 7.3, 0.9),
           person(sc.I, 8.6, 6.3, col=AZ), table_round(sc.I, 8.4, 5.4, 0.45))
    return sc.render()


if __name__ == '__main__':
    if len(sys.argv) >= 2 and sys.argv[1] == 'demo':
        out = sys.argv[2] if len(sys.argv) > 2 else 'iso_demo.png'
        print(preview(demo(), out))
    else:
        sys.exit(__doc__)

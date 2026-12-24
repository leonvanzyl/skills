"""The reference isometric illustration: the Oak and Barrel restaurant (Hermes Agent full guide, review 2, g14 at 2:21).

v2 showed the restaurant as a flat floor plan - circles and rectangles, one table overlapping another - and Leon called
it "really crappy ... needs to be replaced with something that looks way more professional, even if it's a little
top-down 3D version of a restaurant". v3 is this diorama, and his rule since (2026-11-28): illustrations stay interesting
- a top-down 3D version, never a flat thing with circles and squares. See `iso_restaurant.png` for the frame as delivered.

What makes it read as a real place: a thick oak slab with planks, two cut-away back walls (warm-lit windows on one, the
back bar with shelves and bottles on the other), a bar counter with stools, clothed tables with chairs that have legs and
backs, plants, contact shadows. The story is told on top of it: booked tables light up azure one by one on the word
"restaurant" (tb{i} = the table top, tg{i} = its floor glow), each with a guest-count pin (HTML, placed with sc.at()).

    import sys; sys.path.insert(0, 'scripts'); import iso
    svg, info = build(U=35)   # info: w, h, tables=[dict(i, cx, cy, booked, guests)] - pin badges at (cx, cy - 78)

How it was animated in the graphic (gfx_a.py g14, HyperFrames keyframes):
    fx.k('plan', (t0, dict(o=0, y=46, s=0.955)), (t0 + 0.12, dict(o=1)), (t0 + 0.8, dict(o=1, y=0, s=1), 'power3.out'))
    for k, i in enumerate(booked_ids):                   # 0.11 s apart, from 0.25 s before "restaurant"
        t_ = tr + 0.11 * k
        fx.k(f'tb{i}', (t_, dict(o=0)), (t_ + 0.22, dict(o=1), 'power2.out'))
        fx.k(f'tg{i}', (t_, dict(o=0)), (t_ + 0.4, dict(o=1), 'power2.out'))
        fx.k(f'tp{i}', (t_ + 0.08, dict(o=0, y=14, s=0.5)), (t_ + 0.2, dict(o=1)), (t_ + 0.46, dict(o=1, y=0, s=1), 'back.out(2)'))
Preview:  python examples/iso_restaurant.py out.png   (run from the skill folder or a work dir with scripts/iso.py)
"""
import os, sys
sys.path.insert(0, 'scripts'); sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'scripts'))
import iso
from iso import Obj, box_svg, cyl_svg, floor_ellipse, shade

W, D, H = 14.0, 10.0, 2.7
# (i, kind, geometry, booked, guests): round = (cx, cy, r), rect = (x0, y0, x1, y1)
TABLES = [
    (0, 'round', (4.95, 2.15, 0.55), True, 2),
    (1, 'round', (8.2, 2.15, 0.55), True, 2),
    (2, 'round', (11.45, 2.15, 0.55), False, 2),
    (3, 'rect', (5.25, 4.2, 6.7, 5.65), True, 4),
    (4, 'rect', (8.75, 4.2, 10.2, 5.65), False, 4),
    (5, 'round', (12.55, 5.45, 0.72), True, 6),
    (6, 'rect', (3.75, 7.95, 11.35, 8.95), True, 14),
]


def build(U=32):
    sc = iso.Scene(U=U, W=W, D=D, H=H)
    I = sc.I
    wl, wr = sc.room(floor='oak')
    for xa in (2.6, 6.1, 9.6): sc.window_r(wr, xa, xa + 1.9)
    # the back bar on the left wall: a dark mirror strip, two shelves of bottles
    bar = f'<polygon points="{I.pts([(0, 1.1, 1.3), (0, 6.9, 1.3), (0, 6.9, 2.35), (0, 1.1, 2.35)])}" fill="#24221F"/>'
    cols = ['#9FD0B0', '#E9C46A', '#B5543C', '#D9E4EC', '#6FA06B', '#E8A25C', '#C7D3DA', '#8E3B2E']
    for zs in (1.45, 1.95):
        bar += f'<polygon points="{I.pts([(0, 1.2, zs), (0.22, 1.2, zs), (0.22, 6.8, zs), (0, 6.8, zs)])}" fill="#8C6A48"/>'
        bar += f'<polygon points="{I.pts([(0.22, 1.2, zs - 0.05), (0.22, 6.8, zs - 0.05), (0.22, 6.8, zs), (0.22, 1.2, zs)])}" fill="#5E4530"/>'
        k, yb = 0, 1.4
        while yb < 6.7:
            hb = 0.32 + 0.08 * ((k * 7) % 3)
            a1, a2 = I.p(0.11, yb, zs), I.p(0.11, yb, zs + hb)
            bar += f'<rect x="{a1[0] - 3.2:.1f}" y="{a2[1]:.1f}" width="6.4" height="{a1[1] - a2[1]:.1f}" rx="2.4" fill="{cols[k % len(cols)]}" opacity=".92"/>'
            k += 1; yb += 0.36
    wl.svg += bar
    # booked tables: an azure floor glow (decal, hidden) under each
    for i, kind, gm, booked, guests in TABLES:
        if not booked: continue
        if kind == 'round': gx, gy, rx = gm[0], gm[1], gm[2] + 1.0; ry = rx
        else: gx, gy, rx, ry = (gm[0] + gm[2]) / 2, (gm[1] + gm[3]) / 2, (gm[2] - gm[0]) / 2 + 1.0, (gm[3] - gm[1]) / 2 + 1.0
        sc.decal(floor_ellipse(I, gx, gy, rx, ry, 'url(#azGlow)'), gid=f'tg{i}')
    for i, kind, gm, booked, guests in TABLES:           # contact shadows
        if kind == 'round': sc.contact_shadow(gm[0], gm[1], gm[2] + 0.25, gm[2] + 0.25)
        else: sc.contact_shadow((gm[0] + gm[2]) / 2, (gm[1] + gm[3]) / 2, (gm[2] - gm[0]) / 2 + 0.3, (gm[3] - gm[1]) / 2 + 0.3)
    # the bar counter (walnut body, stone top) and its stools
    sc.add(Obj(1.45, 1.0, 2.5, 7.0, 0, 1.22, box_svg(I, 1.55, 1.0, 0, 2.4, 7.0, 1.1, iso.WALNUT)
               + box_svg(I, 1.45, 0.95, 1.1, 2.55, 7.05, 1.22, iso.STONE, top=iso.STONE), 'bar'))
    for yb in (1.8, 3.15, 4.5, 5.85): sc.add(iso.stool(I, 3.0, yb))
    info = []
    for i, kind, gm, booked, guests in TABLES:
        gid = f'tb{i}' if booked else None
        if kind == 'round':
            cx, cy, r = gm
            sc.add(iso.table_round(I, cx, cy, r, gid=gid), iso.seats_round(I, cx, cy, r))
        else:
            x0, y0, x1, y1 = gm; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
            sc.add(iso.table_rect(I, x0, y0, x1, y1, gid=gid), iso.seats_rect(I, x0, y0, x1, y1))
        px, py = sc.at(cx, cy, 0.78)
        info.append(dict(i=i, cx=px, cy=py, booked=booked, guests=guests))
    sc.add(iso.plant(I, 13.35, 0.75, 1.05), iso.plant(I, 0.75, 9.25, 1.0), iso.plant(I, 13.4, 9.3, 0.8))
    return sc.render(), dict(w=sc.w, h=sc.h, tables=info, U=U)


if __name__ == '__main__':
    svg, info = build(35)
    pins = ''.join(f'<div style="position:absolute;left:{t["cx"] - 30}px;top:{t["cy"] - 78}px;height:34px;padding:0 12px;border-radius:17px;'
                   f'background:#2F95FF;color:#fff;font:700 18px/34px sans-serif">{t["guests"]}</div>' for t in info['tables'] if t['booked'])
    print(iso.preview(svg, sys.argv[1] if len(sys.argv) > 1 else 'iso_restaurant_preview.png', extra_html=pins), info['w'], info['h'])

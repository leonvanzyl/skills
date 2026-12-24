"""A rigged cartoon character in an iso.py diorama - the Oak and Barrel kitchen and its chef (Claude Code crash course,
g10, review 3, 2026-12-03). Copied from that project's scripts/gfx_a.py as a REFERENCE: it uses that file's helpers
(FX, mk, land, pop_in, glide, focus, r3, logo, GLASS_O, MONO, CARD_SH, words, W), which every gfx_<agent>.py has.

Leon on the first version (an iso.py `person` pawn: a cylinder with a ball head): "way too simple ... the chef should wave
at the screen ... subtle animations ... like breathing ... I would want the agent to actually move and do something, like
interact with the kitchen". What this does instead (graphics.md, "Characters"):
- The character is a front-on SPRITE (iso games draw people that way), parts in groups: legs at the hips, torso, head,
  two-segment arms (shoulder -> elbow -> hand), a front set (face, buttons) and a back set (hair, apron bow).
- CHEF_JS is the rig, run every frame on beat time: named poses (rest, wave, hold, shrug, walk, cook) blended
  RECURSIVELY (a step that starts mid-blend never jumps), breathing (torso scale about the hem, head and shoulders ride
  it), blinks, a walk along a path in world units (arc length, a trapezoid speed profile, legs and bob tied to distance,
  the back view while he walks away from us), IK onto a prop's handle, and the prop's own motion (the toss).
- Depth with a moving character: the scene is split into layers on ONE projection - kitchen, chef, the island he walks
  behind, the props in his hands - instead of one painter-sorted SVG.
"""
import json, math, sys

# ===============================================================================================================
# SHARED: the Oak and Barrel kitchen (g10). An iso.py diorama in layers on ONE projection, back to front:
#   k_kit   the kitchen: tile floor, the range with four pans under a hood, hanging pans, the fridge, shelves of jars, the
#           pass, the sign. Hidden groups kf0..kf3 (flames over the range's pans), kg0..kg2 (azure floor glows = the tools).
#   k_chef  the chef, a rigged cartoon character (chef_svg + CHEF_JS): he breathes and blinks the whole time, waves when he
#           is introduced, reads a recipe, shrugs, walks round the prep island and tosses a steak in a skillet.
#   k_isl   the prep island with its cooktop - its own layer IN FRONT of the chef, because he stands behind it to cook.
#   k_top   the skillet, the steak in it, the burner flames and the flare - over the island.
# Review 3 (Leon, 2026-12-03): the first chef (a cylinder with a ball head) was "way too simple"; "the chef should wave at the
# screen", "subtle animations ... like breathing"; the sign's text touched the sides of its box; "if we add the chef to a
# kitchen ... I would want the agent to actually move and do something, like interact with the kitchen".
def recipe_card(id, title='10 oz sirloin', steps=('Season well', 'Sear 3 min a side', 'Rest 5 min'), w=340, style=''):
    """a paper recipe card (Figtree, warm paper, a ruled header)"""
    rows = ''.join(f'<div class="fx nw" style="gap:12px;font:500 24px/1.5 Figtree;color:#3B342C"><span style="font:600 22px/1 {MONO};color:#B8461A">{i + 1}</span>{s}</div>'
                   for i, s in enumerate(steps))
    return (f'<div id="{id}" class="abs" style="width:{w}px;border-radius:14px;background:#FBF6EC;padding:20px 24px 18px;{CARD_SH}'
            f'box-shadow:0 30px 60px -20px rgba(0,0,0,.8),inset 0 0 0 1px rgba(120,90,50,.15);{style}">'
            f'<div class="nw" style="font:500 22px/1 {MONO};letter-spacing:.14em;color:#9A8B78;text-transform:uppercase">Recipe</div>'
            f'<div class="nw" style="font:600 34px/1.15 Figtree;letter-spacing:-.02em;color:#1E1A16;margin:8px 0 10px;padding-bottom:10px;border-bottom:2px solid #E6DCCB">{title}</div>'
            f'{rows}</div>')


# the island and the cooking spot (world units)
ISL = (4.0, 3.7, 8.1, 5.1, 0.92)                 # x0, y0, x1, y1, top z
PAN_C, PAN_R = (4.62, 4.3), 0.3                  # the skillet on the cooktop's front-left burner
PAN_Z = ISL[4] + 0.03
HANDLE_END = (4.62, 3.5, PAN_Z + 0.13)           # its handle reaches back over the island's edge, to the chef's hand
CHEF_START, CHEF_COOK = (3.2, 5.7), (5.05, 3.4)


def kitchen_scene(U=62):
    """-> kit svg, island svg, top svg (skillet, steak, flames), info (projection + screen points, all px inside the svgs)"""
    sys.path.insert(0, 'scripts')
    import iso
    from iso import Obj, box_svg, cyl_svg, floor_ellipse, face_y, face_x, shade
    W_, D_, H_ = 12.0, 9.0, 2.7
    STEEL, STEEL_T = '#8D949D', '#B9C0C8'
    sc = iso.Scene(U=U, W=W_, D=D_, H=H_)
    I = sc.I
    wl, wr = sc.room(floor='tile')
    # the right wall (y=0): white subway tiles behind the range, hanging pans on a rail, the sign
    tiles = f'<polygon points="{I.pts([(1.9, 0, 0.9), (7.2, 0, 0.9), (7.2, 0, 2.0), (1.9, 0, 2.0)])}" fill="#4A4743"/>'
    for zz in (1.15, 1.4, 1.65): tiles += f'<polyline points="{I.pts([(1.9, 0, zz), (7.2, 0, zz)])}" stroke="rgba(255,255,255,.07)" stroke-width="1.2" fill="none"/>'
    wr.svg += tiles
    rail = f'<polyline points="{I.pts([(0.4, 0, 2.05), (1.7, 0, 2.05)])}" stroke="#9AA1AA" stroke-width="4" fill="none" stroke-linecap="round"/>'
    for k, (xx, rr) in enumerate([(0.65, .2), (1.05, .25), (1.48, .18)]):
        a = I.p(xx, 0, 2.05); c = I.p(xx, 0, 1.75 - rr)
        rail += f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{c[0]:.1f}" y2="{c[1] - rr * U:.1f}" stroke="#5C6169" stroke-width="3"/>'
        rail += f'<ellipse cx="{c[0]:.1f}" cy="{c[1]:.1f}" rx="{rr * U * .8:.1f}" ry="{rr * U:.1f}" fill="#{["2B2E33", "6B4A33", "2B2E33"][k]}" stroke="#80868F" stroke-width="2"/>'
    wr.svg += rail
    # the sign: wider than the first one and the text sized to it (Figtree 600 'The Oak and Barrel' = 8.49 em: 24 px = 204 px
    # on a 257 px board, ~26 px clear each side; the first had 30 px type, 255 px on a 248 px board), with an inset line
    sx0, sx1, sz0, sz1 = 7.6, 11.75, 1.45, 2.2
    sign = (f'<polygon points="{I.pts([(sx0, 0, sz0), (sx1, 0, sz0), (sx1, 0, sz1), (sx0, 0, sz1)])}" fill="#1B1714" stroke="#8C6A48" stroke-width="3"/>'
            f'<polygon points="{I.pts([(sx0 + 0.1, 0, sz0 + 0.07), (sx1 - 0.1, 0, sz0 + 0.07), (sx1 - 0.1, 0, sz1 - 0.07), (sx0 + 0.1, 0, sz1 - 0.07)])}" '
            f'fill="none" stroke="rgba(244,227,200,.28)" stroke-width="1.4"/>')
    X0, Y0 = I.p(sx0, 0, sz1)
    sw_px, sh_px = (sx1 - sx0) * U, (sz1 - sz0) * I.ZS
    sign += (f'<g id="ksign" transform="matrix(1 .5 0 1 {X0:.1f} {Y0:.1f})"><text x="{sw_px / 2:.1f}" y="{(sh_px + 0.72 * 24) / 2:.1f}" text-anchor="middle" '
             f'font-family="Figtree" font-weight="600" font-size="24" fill="#F4E3C8" letter-spacing="0.2">The Oak and Barrel</text></g>')
    wr.svg += sign
    # the left wall (x=0): two shelves of jars
    jars = ''
    cols = ['#C9A36B', '#9FBF6E', '#D9653F', '#E9D8B0', '#6F8F5A', '#B5543C']
    for zs in (1.35, 1.9):
        jars += f'<polygon points="{I.pts([(0, 3.4, zs), (0.3, 3.4, zs), (0.3, 7.6, zs), (0, 7.6, zs)])}" fill="#8C6A48"/>'
        jars += f'<polygon points="{I.pts([(0.3, 3.4, zs - 0.06), (0.3, 7.6, zs - 0.06), (0.3, 7.6, zs), (0.3, 3.4, zs)])}" fill="#5E4530"/>'
        k, yb = 0, 3.7
        while yb < 7.4:
            hb = 0.3 + 0.06 * ((k * 5) % 3)
            a1, a2 = I.p(0.15, yb, zs), I.p(0.15, yb, zs + hb)
            jars += f'<rect x="{a1[0] - 7:.1f}" y="{a2[1]:.1f}" width="14" height="{a1[1] - a2[1]:.1f}" rx="4" fill="{cols[(k + int(zs * 10)) % len(cols)]}" opacity=".95"/>'
            k += 1; yb += 0.5
    wl.svg += jars
    # floor glows (hidden): under the range, the island, the fridge = the kitchen's tools lighting up
    sc.decal(floor_ellipse(I, 4.5, 1.6, 3.4, 1.4, 'url(#azGlow)'), gid='kg0')
    sc.decal(floor_ellipse(I, 6.0, 4.4, 3.0, 1.8, 'url(#azGlow)'), gid='kg1')
    sc.decal(floor_ellipse(I, 1.4, 1.8, 1.5, 1.6, 'url(#azGlow)'), gid='kg2')
    # the range: a steel block, four burners, four pans with hidden flames
    rx0, rx1, ry1, rz = 2.1, 7.0, 1.4, 0.92
    rng = box_svg(I, rx0, 0.05, 0, rx1, ry1, rz, STEEL, top='#2A2D32', left=shade(STEEL, .92), right=shade(STEEL, .66))
    rng += face_y(I, rx0 + 0.25, rx1 - 0.25, ry1, 0.15, 0.62, '#1E2024')                      # the oven doors
    for xx in (rx0 + 0.6, (rx0 + rx1) / 2, rx1 - 0.6):
        a = I.p(xx, ry1, 0.78); rng += f'<circle cx="{a[0]:.1f}" cy="{a[1]:.1f}" r="5" fill="#C9CFD6"/>'
    pans = []
    for i, xx in enumerate([2.9, 4.0, 5.1, 6.2]):
        yy = 0.72
        rng += floor_ellipse(I, xx, yy, 0.36, 0.36, '#121315', z=rz + 0.005)
        rng += cyl_svg(I, xx, yy, 0.32, rz, rz + 0.14, '#2B2E33', top='#1A1B1E')
        hx0, hy0 = I.p(xx + 0.3, yy + 0.3, rz + 0.12); hx1, hy1 = I.p(xx + 0.62, yy + 0.62, rz + 0.12)
        rng += f'<line x1="{hx0:.1f}" y1="{hy0:.1f}" x2="{hx1:.1f}" y2="{hy1:.1f}" stroke="#2B2E33" stroke-width="7" stroke-linecap="round"/>'
        fx_, fy_ = I.p(xx, yy, rz + 0.14)
        fl = (f'<path class="flame" d="M{fx_ - 20:.1f} {fy_:.1f} C {fx_ - 24:.1f} {fy_ - 34:.1f}, {fx_ - 4:.1f} {fy_ - 44:.1f}, {fx_:.1f} {fy_ - 78:.1f} '
              f'C {fx_ + 6:.1f} {fy_ - 46:.1f}, {fx_ + 26:.1f} {fy_ - 34:.1f}, {fx_ + 20:.1f} {fy_:.1f} Z" fill="url(#flameG)" '
              f'style="transform-box:fill-box;transform-origin:50% 100%;filter:drop-shadow(0 0 12px rgba(255,138,91,.9))"/>')
        rng += iso.g(f'kf{i}', fl)
        pans.append((round(fx_, 1), round(fy_, 1)))
    sc.extra_defs.append('<linearGradient id="flameG" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#FF6A2B"/><stop offset=".55" stop-color="#FFB04A"/>'
                         '<stop offset="1" stop-color="#FFE9A8" stop-opacity=".9"/></linearGradient>')
    sc.add(Obj(rx0, 0.05, rx1, ry1, 0, rz + 0.3, rng, 'range'))
    # the hood over the range (on the wall)
    sc.add(Obj(rx0 - 0.1, 0.0, rx1 + 0.1, 1.1, 2.0, 2.55, box_svg(I, rx0 - 0.1, 0.0, 2.0, rx1 + 0.1, 1.1, 2.5, STEEL, top=STEEL_T)
               + face_y(I, rx0 + 0.2, rx1 - 0.2, 1.1, 2.06, 2.12, '#FFE2B0', ' opacity=".8"'), 'hood'))
    # the fridge (two doors, handles)
    fr = box_svg(I, 0.05, 0.7, 0, 1.35, 2.9, 2.35, STEEL, top=STEEL_T)
    fr += f'<polyline points="{I.pts([(1.35, 1.8, 0.05), (1.35, 1.8, 2.3)])}" stroke="#5E646C" stroke-width="2" fill="none"/>'
    for yy in (1.65, 1.95):
        fr += f'<polyline points="{I.pts([(1.36, yy, 0.9), (1.36, yy, 1.6)])}" stroke="#E5E9EE" stroke-width="4" fill="none" stroke-linecap="round"/>'
    sc.add(Obj(0.05, 0.7, 1.35, 2.9, 0, 2.35, fr, 'fridge'))
    ix0, iy0, ix1, iy1, iz = ISL
    sc.contact_shadow((ix0 + ix1) / 2, (iy0 + iy1) / 2, 2.2, 0.9)
    # the pass (front right): a steel counter with a warm heat-lamp strip
    px0, py0, px1, py1, pz = 6.9, 7.3, 11.6, 8.3, 1.0
    ps = box_svg(I, px0 + 0.08, py0 + 0.08, 0, px1 - 0.08, py1 - 0.08, pz - 0.06, '#3A3D44') + box_svg(I, px0, py0, pz - 0.06, px1, py1, pz, STEEL, top=STEEL_T)
    ps += floor_ellipse(I, (px0 + px1) / 2, (py0 + py1) / 2, 2.0, 0.42, 'rgba(255,190,110,.35)', z=pz + 0.004)
    sc.contact_shadow((px0 + px1) / 2, (py0 + py1) / 2, 2.5, 0.6)
    sc.add(Obj(px0, py0, px1, py1, 0, pz, ps, 'pass'))
    kit = sc.render()
    # ---- the prep island on its own layer: walnut body, steel top, a black-glass cooktop (two burners) on the left, the board
    # with a raw steak and the greens on the right
    si = iso.Scene(U=U, W=W_, D=D_, H=H_)
    isl = box_svg(I, ix0 + 0.08, iy0 + 0.08, 0, ix1 - 0.08, iy1 - 0.08, iz - 0.06, iso.WALNUT) + box_svg(I, ix0, iy0, iz - 0.06, ix1, iy1, iz, STEEL, top=STEEL_T)
    isl += box_svg(I, 4.18, 3.86, iz, 5.68, 4.94, iz + 0.025, '#121315', top='#17181B')
    for (bx, by, br_) in [(PAN_C[0], PAN_C[1], 0.31), (5.28, 4.55, 0.22)]:
        isl += floor_ellipse(I, bx, by, br_, br_, 'none', f' stroke="#3B3E45" stroke-width="2.2"', z=iz + 0.027)
        isl += floor_ellipse(I, bx, by, br_ * 0.55, br_ * 0.55, 'none', f' stroke="#2C2E33" stroke-width="1.6"', z=iz + 0.027)
    a = I.p(4.3, 4.94, iz - 0.03); isl += f'<circle cx="{a[0]:.1f}" cy="{a[1]:.1f}" r="4" fill="#C9CFD6"/>'
    a = I.p(4.7, 4.94, iz - 0.03); isl += f'<circle cx="{a[0]:.1f}" cy="{a[1]:.1f}" r="4" fill="#C9CFD6"/>'
    isl += box_svg(I, 6.0, 3.95, iz, 7.3, 4.8, iz + 0.06, '#C69B6D', top='#D8B084')
    isl += cyl_svg(I, 6.55, 4.35, 0.21, iz + 0.06, iz + 0.11, '#A5463A', top='#B4533F')
    for (cx_, cy_, r_, col_) in [(7.55, 4.3, 0.14, '#5AAE70'), (7.8, 4.6, 0.12, '#E9C46A'), (7.62, 3.98, 0.12, '#D9653F')]:
        isl += cyl_svg(I, cx_, cy_, r_, iz, iz + 0.1, col_)
    si.add(Obj(ix0, iy0, ix1, iy1, 0, iz + 0.12, isl, 'island'))
    isl_svg = si.render()
    # ---- the top layer: the burner flames, the skillet (k_pan) with the steak in it (k_stk0), the flying steak (k_stk), the flare
    px_, py_ = PAN_C
    hb = ''
    for k in range(10):                                   # gas flames round the burner (the pan hides the back ones)
        an = k / 10 * 2 * math.pi
        q = I.p(px_ + 0.27 * math.cos(an), py_ + 0.27 * math.sin(an), PAN_Z)
        hb += (f'<path class="bflame" d="M{q[0] - 4.5:.1f} {q[1]:.1f} C {q[0] - 4.5:.1f} {q[1] - 7:.1f}, {q[0] - 1:.1f} {q[1] - 9:.1f}, {q[0]:.1f} {q[1] - 15:.1f} '
               f'C {q[0] + 1:.1f} {q[1] - 9:.1f}, {q[0] + 4.5:.1f} {q[1] - 7:.1f}, {q[0] + 4.5:.1f} {q[1]:.1f} Z" fill="url(#bflameG)" '
               f'style="transform-box:fill-box;transform-origin:50% 100%"/>')
    top = f'<g id="k_burn" style="opacity:0">{hb}</g>'
    pan = cyl_svg(I, px_, py_, PAN_R, PAN_Z, PAN_Z + 0.12, '#2B2E33', top='#151618')
    pan += floor_ellipse(I, px_, py_, PAN_R - 0.035, PAN_R - 0.035, 'none', ' stroke="#3E4249" stroke-width="2"', z=PAN_Z + 0.12)
    r0 = I.p(px_, py_ - PAN_R + 0.02, PAN_Z + 0.1); r1 = I.p(*HANDLE_END)
    pan += f'<line x1="{r0[0]:.1f}" y1="{r0[1]:.1f}" x2="{r1[0]:.1f}" y2="{r1[1]:.1f}" stroke="#1F2125" stroke-width="9" stroke-linecap="round"/>'
    pan += f'<line x1="{r0[0]:.1f}" y1="{r0[1] - 1.5:.1f}" x2="{r1[0]:.1f}" y2="{r1[1] - 1.5:.1f}" stroke="#4A4E56" stroke-width="2.4" stroke-linecap="round"/>'
    sc_ = I.p(px_, py_, PAN_Z + 0.1)

    def steak(id, x, y, style=''):
        return (f'<g id="{id}" transform="translate({x:.1f} {y:.1f})" style="{style}"><ellipse cx="0" cy="0" rx="15" ry="9.5" fill="#6E2F1E" stroke="#4A1E12" stroke-width="1.4"/>'
                f'<path d="M-8 -3 L4 3 M-3 -5.5 L9 0.5" stroke="#3A170D" stroke-width="2.4" stroke-linecap="round"/>'
                f'<ellipse cx="-4" cy="-3" rx="5" ry="2" fill="rgba(255,255,255,.12)"/></g>')
    pan += steak('k_stk0', sc_[0], sc_[1])
    top += f'<g id="k_pan">{pan}</g>'
    top += steak('k_stk', sc_[0], sc_[1], 'opacity:0')
    top += (f'<g id="k_flare" transform="translate({sc_[0]:.1f} {sc_[1]:.1f}) scale(0.001)" style="opacity:0">'
            f'<path d="M-30 0 C -36 -46, -8 -60, 0 -112 C 8 -64, 38 -46, 30 0 Z" fill="url(#flameG)" style="filter:drop-shadow(0 0 16px rgba(255,138,91,.95))"/>'
            f'<path d="M-14 0 C -16 -26, -4 -34, 0 -62 C 4 -36, 18 -26, 14 0 Z" fill="#FFF1C2" opacity=".85"/></g>')
    top_svg = (f'<svg width="{sc.w}" height="{sc.h}" viewBox="0 0 {sc.w} {sc.h}" style="display:block;overflow:visible"><defs>'
               '<linearGradient id="bflameG" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#2D6BFF"/><stop offset=".6" stop-color="#6FB6FF"/>'
               '<stop offset="1" stop-color="#FFB04A" stop-opacity=".85"/></linearGradient></defs>' + top + '</svg>')
    # ---- the walk: from where he stands to the cooktop, up the island's left side and along its back (screen px + arc length)
    pts, (ax, ay), (bx_, by_) = [], CHEF_START, CHEF_COOK
    c1, c2, c3 = (3.32, 4.0), (3.36, 3.42), (3.85, 3.4)
    for k in range(25): pts.append((ax + (c1[0] - ax) * k / 25, ay + (c1[1] - ay) * k / 25))
    for k in range(25):
        u = k / 25; pts.append(((1 - u) ** 2 * c1[0] + 2 * u * (1 - u) * c2[0] + u * u * c3[0], (1 - u) ** 2 * c1[1] + 2 * u * (1 - u) * c2[1] + u * u * c3[1]))
    for k in range(26): pts.append((c3[0] + (bx_ - c3[0]) * k / 25, c3[1] + (by_ - c3[1]) * k / 25))
    scr = [I.p(x, y, 0) for x, y in pts]
    cum, dsw = [0.0], None
    for k in range(1, len(scr)):
        cum.append(cum[-1] + math.hypot(scr[k][0] - scr[k - 1][0], scr[k][1] - scr[k - 1][1]))
        if dsw is None and (pts[k][0] - pts[k - 1][0]) + (pts[k][1] - pts[k - 1][1]) >= 0: dsw = cum[-2]   # screen dy turns down
    info = dict(w=sc.w, h=sc.h, I=I, ox=I.ox, oy=I.oy, U=U,
                path=[[round(x, 2), round(y, 2)] for x, y in scr], cum=[round(c, 2) for c in cum], dsw=round(dsw, 2),
                start=sc.at(*CHEF_START, 0), cook=sc.at(*CHEF_COOK, 0), handle=sc.at(*HANDLE_END), pan=[round(sc_[0], 1), round(sc_[1], 1)],
                pass0=sc.at(px0 + 0.6, (py0 + py1) / 2, pz), pass1=sc.at(px1 - 1.0, (py0 + py1) / 2, pz), sign=sc.at((sx0 + sx1) / 2, 0, (sz0 + sz1) / 2),
                pans=pans, range_c=sc.at((rx0 + rx1) / 2, 0.7, 1.2), island_c=sc.at((ix0 + ix1) / 2, (iy0 + iy1) / 2, iz))
    return kit, isl_svg, top_svg, info


# ---- the chef: a cartoon character drawn front-on (iso games draw people as sprites), feet at (0, 0), y up is negative,
# 216 px to the top of his toque at scale 1. Parts are groups the CHEF_JS rig moves: ch (where he stands), ch_body (bob, lean),
# ch_legL/R (hips), ch_torso (breathing), ch_head (tilt), ch_eyes (blinks), ch_armL/R (shoulders) -> ch_foreL/R (elbows).
# ch_fr / ch_face are his front, ch_bk / ch_hairb his back (shown while he walks away from us). L = screen left (his right).
SKIN_D, HAIR_C, JLINE = '#C98D66', '#6A5040', '#D2CDC4'
TROUS, SHOE, APRON = '#343740', '#1B1D22', '#2A2D34'


def chef_defs():
    return ('<radialGradient id="chSkin" cx=".42" cy=".36" r=".72"><stop offset="0" stop-color="#F7D5B2"/><stop offset="1" stop-color="#E0A67E"/></radialGradient>'
            '<linearGradient id="chJack" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".62" stop-color="#F4F2ED"/>'
            '<stop offset="1" stop-color="#D9D4CB"/></linearGradient>'
            '<linearGradient id="chToq" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#E6E2DB"/></linearGradient>'
            '<radialGradient id="chGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="rgba(47,149,255,.75)"/><stop offset=".55" stop-color="rgba(47,149,255,.28)"/>'
            '<stop offset="1" stop-color="rgba(47,149,255,0)"/></radialGradient>')


def chef_arm(side):
    sx = -29 if side == 'L' else 29
    paper = ''
    if side == 'R':
        paper = ('<g id="ch_paper" style="opacity:0"><g id="ch_paperT" transform="translate(0 27)">'
                 '<rect x="-3" y="-30" width="24" height="31" rx="2.5" fill="#FBF6EC" stroke="#CDBFA6" stroke-width="1.1"/>'
                 '<path d="M1.5 -23.5h15M1.5 -18h15M1.5 -12.5h11" stroke="#B9AA90" stroke-width="1.5" stroke-linecap="round"/>'
                 '<rect x="1.5" y="-28" width="9" height="2.4" rx="1" fill="#C4603E"/></g></g>')
    return (f'<g id="ch_arm{side}" transform="translate({sx} -124)">'
            f'<rect x="-8" y="-5" width="16" height="31" rx="8" fill="url(#chJack)" stroke="{JLINE}" stroke-width="1.2"/>'
            f'<g id="ch_fore{side}" transform="translate(0 22)">'
            f'<rect x="-7.5" y="-3" width="15" height="25" rx="7.5" fill="#F7F5F1" stroke="{JLINE}" stroke-width="1.2"/>'
            f'<rect x="-7.6" y="14.5" width="15.2" height="6" rx="3" fill="#E4E0D8"/>'
            f'<circle cx="0" cy="27" r="7.6" fill="url(#chSkin)" stroke="{SKIN_D}" stroke-width="1"/>{paper}</g></g>')


def chef_svg(x, y, s):
    leg = lambda side, lx: (f'<g id="ch_leg{side}" transform="translate({lx} -58)">'
                            f'<rect x="-8" y="-4" width="16" height="55" rx="6" fill="{TROUS}"/>'
                            f'<ellipse cx="{-2 if side == "L" else 2}" cy="53" rx="11" ry="5.6" fill="{SHOE}"/></g>')
    torso = ('<g id="ch_torso">'
             '<path d="M-22 -131 Q-33 -130 -33 -119 L-31 -66 Q-31 -57 -22 -57 L22 -57 Q31 -57 31 -66 L33 -119 Q33 -130 22 -131 Z" fill="url(#chJack)" stroke="#CFC9BF" stroke-width="1.3"/>'
             '<g id="ch_fr">'
             f'<path d="M-29 -84 L29 -84 L31 -33 Q0 -28 -31 -33 Z" fill="{APRON}"/><rect x="-30" y="-86" width="60" height="5" rx="2" fill="#3C4049"/>'
             '<path d="M6 -125 Q7 -100 6 -86" stroke="#D3CEC4" stroke-width="1.6" fill="none"/>'
             + ''.join(f'<circle cx="{bx}" cy="{by}" r="2.5" fill="#3A3D44"/>' for bx in (-8, 15) for by in (-116, -104, -92)) +
             '<path d="M-13 -131 L13 -131 L0 -115 Z" fill="#D97757"/><circle cx="0" cy="-129" r="4.2" fill="#C2603F"/>'
             '<path d="M-3 -126 L-7 -113 L-1 -116 Z M3 -126 L7 -113 L1 -116 Z" fill="#D97757"/></g>'
             '<g id="ch_bk" style="opacity:0">'
             '<path d="M0 -128 L0 -60" stroke="#D3CEC4" stroke-width="1.6"/>'
             f'<rect x="-31" y="-86" width="62" height="5" rx="2" fill="#3C4049"/>'
             f'<path d="M0 -83 C -9 -93 -17 -90 -14 -84 C -12 -79 -5 -81 0 -83 Z M0 -83 C 9 -93 17 -90 14 -84 C 12 -79 5 -81 0 -83 Z" fill="{APRON}"/>'
             f'<path d="M-2 -82 L-6 -66 M2 -82 L6 -67" stroke="{APRON}" stroke-width="3.5" stroke-linecap="round"/>'
             '<path d="M-13 -131 L13 -131 L11 -126 L-11 -126 Z" fill="#D97757"/></g>'
             '<rect x="-12" y="-136" width="24" height="8" rx="3" fill="#FBFAF7" stroke="#D3CEC4" stroke-width="1"/></g>')
    head = ('<g id="ch_head">'
            '<rect x="-6.5" y="-142" width="13" height="12" rx="4" fill="#E3AC86"/>'
            f'<ellipse cx="-22.5" cy="-156" rx="4.6" ry="6.4" fill="#E6AE88" stroke="{SKIN_D}" stroke-width="1"/>'
            f'<ellipse cx="22.5" cy="-156" rx="4.6" ry="6.4" fill="#E6AE88" stroke="{SKIN_D}" stroke-width="1"/>'
            f'<circle cx="0" cy="-158" r="23" fill="url(#chSkin)" stroke="{SKIN_D}" stroke-width="1.1"/>'
            f'<path d="M-22 -166 Q-24 -158 -20.5 -150 L-18 -151 Q-19.5 -158 -18 -166 Z M22 -166 Q24 -158 20.5 -150 L18 -151 Q19.5 -158 18 -166 Z" fill="{HAIR_C}"/>'
            '<g id="ch_face">'
            '<circle cx="-13.5" cy="-149" r="4.6" fill="rgba(236,118,96,.32)"/><circle cx="13.5" cy="-149" r="4.6" fill="rgba(236,118,96,.32)"/>'
            '<g id="ch_eyes"><ellipse cx="-8.2" cy="-160" rx="2.9" ry="3.9" fill="#1C1C1F"/><ellipse cx="8.2" cy="-160" rx="2.9" ry="3.9" fill="#1C1C1F"/>'
            '<circle cx="-7.2" cy="-161.6" r="1.05" fill="#fff"/><circle cx="9.2" cy="-161.6" r="1.05" fill="#fff"/></g>'
            f'<path d="M-12 -167.5 Q-8 -170.5 -4.5 -167.8 M4.5 -167.8 Q8 -170.5 12 -167.5" stroke="{HAIR_C}" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
            '<ellipse cx="0" cy="-153.5" rx="3.8" ry="3.2" fill="#E39C74"/>'
            '<path d="M-6 -140.6 Q0 -134.5 6 -140.6 Q0 -138.6 -6 -140.6 Z" fill="#8C3B2E"/>'
            f'<path d="M0 -149.5 C -5 -152.5 -13 -151.5 -16.5 -146 C -13.5 -147.6 -9.5 -146.6 -6.5 -145.4 C -3.5 -144.4 -1 -145.4 0 -146.6 '
            f'C 1 -145.4 3.5 -144.4 6.5 -145.4 C 9.5 -146.6 13.5 -147.6 16.5 -146 C 13 -151.5 5 -152.5 0 -149.5 Z" fill="#5C4334"/></g>'
            f'<g id="ch_hairb" style="opacity:0"><path d="M-23 -160 A23 23 0 0 1 23 -160 L22.5 -150 Q12 -139 0 -138 Q-12 -139 -22.5 -150 Z" fill="{HAIR_C}"/></g>'
            '<circle cx="-13" cy="-194" r="13.5" fill="url(#chToq)" stroke="#D8D3CA" stroke-width="1.4"/>'
            '<circle cx="13" cy="-194" r="13.5" fill="url(#chToq)" stroke="#D8D3CA" stroke-width="1.4"/>'
            '<circle cx="0" cy="-201" r="15.5" fill="url(#chToq)" stroke="#D8D3CA" stroke-width="1.4"/>'
            '<rect x="-20.5" y="-197" width="41" height="12" fill="#FDFCFA"/>'
            '<rect x="-21.5" y="-186" width="43" height="13" rx="3" fill="#FFFFFF" stroke="#D8D3CA" stroke-width="1.2"/>'
            '<path d="M-12 -184.5v10M-4 -184.5v10M4 -184.5v10M12 -184.5v10" stroke="#E6E2DA" stroke-width="1.3"/></g>')
    return (f'<g id="ch" transform="translate({x:.1f} {y:.1f}) scale({s})">'
            f'<ellipse id="cg" cx="0" cy="2" rx="78" ry="34" fill="url(#chGlow)" style="opacity:0"/>'
            f'<ellipse cx="3" cy="2" rx="30" ry="9" fill="rgba(0,0,0,.32)"/>'
            f'<g id="ch_body">{leg("L", -10)}{leg("R", 10)}{torso}{head}{chef_arm("L")}{chef_arm("R")}</g></g>')


# the rig, run every frame (beat time t): pose blending, breathing, blinks, the walk, the reach for the pan, the toss
CHEF_JS = r"""
(function(){
const C=__CFG__;
const D2R=Math.PI/180, cl=(v,a,b)=>Math.max(a,Math.min(b,v));
const sm=(a,b,t)=>{const p=cl((t-a)/Math.max(1e-6,b-a),0,1); return p*p*(3-2*p);};
const E={}; const $=(id)=>E[id]||(E[id]=document.getElementById(id));
function T(id,s){ const el=$(id); if(el&&el.__tf!==s){ el.setAttribute('transform',s); el.__tf=s; } }
function O(id,o){ const el=$(id); if(!el) return; const v=cl(o,0,1).toFixed(3); if(el.__op!==v){ el.style.opacity=v; el.__op=v; } }
const f=(v)=>v.toFixed(2);
function along(d){ const P=C.path,K=C.cum,n=K.length; if(d<=0) return P[0]; if(d>=K[n-1]) return P[n-1];
  let lo=0,hi=n-1; while(hi-lo>1){ const m=(lo+hi)>>1; if(K[m]<=d) lo=m; else hi=m; }
  const p=(d-K[lo])/Math.max(1e-6,K[hi]-K[lo]); return [P[lo][0]+(P[hi][0]-P[lo][0])*p, P[lo][1]+(P[hi][1]-P[lo][1])*p]; }
function trap(p){ const a=0.2, v=1/(1-a); if(p<a) return v*p*p/(2*a); if(p>1-a) return 1-v*(1-p)*(1-p)/(2*a); return v*(a/2+p-a); }
function ik(tx,ty,L1,L2,bend){ let d=Math.hypot(tx,ty); d=cl(d,Math.abs(L1-L2)+0.5,L1+L2-0.5);
  const base=Math.atan2(-tx,ty), a=Math.acos(cl((L1*L1+d*d-L2*L2)/(2*L1*d),-1,1)), b=Math.acos(cl((L1*L1+L2*L2-d*d)/(2*L1*L2),-1,1));
  return [(base+bend*a)/D2R, (-bend*(Math.PI-b))/D2R]; }
function toss(t){ const p=cl((t-C.toss0)/0.5,0,1); const k=Math.sin(Math.PI*p); return {lift:-15*k, rot:13*k}; }
function poseOf(n,t,ctx){
  if(n==='rest') return [9,-8,-9,8, 0,0,0];
  if(n==='wave'){ const w=Math.sin((t-C.wave0-0.3)*2*Math.PI*2.5)*sm(C.wave0+0.2,C.wave0+0.45,t); return [126,42+24*w,-12,10, -5,0,-1]; }
  if(n==='hold') return [9,-8,-30,-110, 7,1.5,0];
  if(n==='shrug') return [36,76,-36,-76, -2,3,-5];
  if(n==='walk'){ const s=Math.sin(ctx.ph)*ctx.amp; return [9+16*s,-14,-9+16*s,14, 0,0,0]; }
  if(n==='cook'){ const a=ctx.ikL; return [a[0],a[1],-42,104, -6,1,0]; }
  return [9,-8,-9,8, 0,0,0];
}
const prev=window.CUSTOM;
window.CUSTOM=function(t,cam,L){
  if(prev) prev(t,cam,L);
  // where he stands, which way he faces
  let pos=C.path[0], d=0;
  if(t>=C.w0){ d=C.L*trap(cl((t-C.w0)/(C.w1-C.w0),0,1)); pos=along(d); }
  const walking=t>C.w0&&t<C.w1, amp=sm(C.w0,C.w0+0.18,t)*(1-sm(C.w1-0.2,C.w1,t)), ph=Math.PI*d/C.stride;
  const back=walking&&d<C.dsw;
  O('ch_face',back?0:1); O('ch_fr',back?0:1); O('ch_bk',back?1:0); O('ch_hairb',back?1:0);
  // the reach for the skillet handle (it moves in the toss), in his own coordinates
  const ts=toss(t), hx=(C.handle[0]-pos[0])/C.S, hy=(C.handle[1]+ts.lift-pos[1])/C.S;
  const br=Math.sin(t*2*Math.PI/3.1);                                   // breathing
  const ctx={ph:ph, amp:amp, ikL:ik(hx-(-29), hy-(-124-1.2*br), 22, 27, -1)};
  // the pose: blend from the previous one over each step's duration
  const Q=C.seq; let i=0; while(i+1<Q.length&&t>=Q[i+1][0]) i++;
  let P=poseOf(Q[i][1],t,ctx);
  if(i>0){ const w=sm(Q[i][0],Q[i][0]+Q[i][2],t); if(w<1){ const A=poseOf(Q[i-1][1],t,ctx); P=P.map((v,k)=>A[k]+(v-A[k])*w); } }
  const bob=walking? -2.6*(1-Math.abs(Math.sin(ph)))*amp : 0, lean=3.5*amp, sway=0.5*Math.sin(t*2*Math.PI/4.3)*(1-amp);
  T('ch',`translate(${f(pos[0])} ${f(pos[1])}) scale(${C.S})`);
  T('ch_body',`translate(0 ${f(bob)}) rotate(${f(lean+sway)})`);
  const s=Math.sin(ph)*amp;
  T('ch_legL',`translate(-10 ${f(-58-4.5*Math.max(0,s))}) rotate(${f(11*s)})`);
  T('ch_legR',`translate(10 ${f(-58-4.5*Math.max(0,-s))}) rotate(${f(11*s)})`);
  T('ch_torso',`translate(0 -57) scale(${(1+0.008*br).toFixed(4)} ${(1+0.018*br).toFixed(4)}) translate(0 57)`);
  const hb=-1.2*br+P[5];
  T('ch_head',`translate(0 ${f(hb)}) rotate(${f(P[4])} 0 -136)`);
  let bl=1; for(const tb of C.blinks){ bl=Math.min(bl,1-0.9*cl(1-Math.abs(t-tb)/0.075,0,1)); }
  T('ch_eyes',`translate(0 -160) scale(1 ${bl.toFixed(3)}) translate(0 160)`);
  const ay=-124-1.2*br+P[6];
  T('ch_armL',`translate(-29 ${f(ay)}) rotate(${f(P[0])})`); T('ch_foreL',`translate(0 22) rotate(${f(P[1])})`);
  T('ch_armR',`translate(29 ${f(ay)}) rotate(${f(P[2])})`);  T('ch_foreR',`translate(0 22) rotate(${f(P[3])})`);
  T('ch_paperT',`translate(0 27) rotate(${f(-(P[2]+P[3])-8)})`);
  O('ch_paper', sm(C.rec0+0.12,C.rec0+0.3,t)*(1-sm(C.work0+0.05,C.work0+0.2,t)));
  // the skillet, the steak, the flare
  T('k_pan',`translate(0 ${f(ts.lift)}) rotate(${f(ts.rot)} ${C.handle[0]} ${C.handle[1]})`);
  const q=cl((t-C.toss0-0.08)/0.52,0,1), fly=q>0&&q<1;
  O('k_stk0',fly?0:1); O('k_stk',fly?1:0);
  if(fly) T('k_stk',`translate(${f(C.pan[0]-7*q)} ${f(C.pan[1]-100*4*q*(1-q)+ts.lift*0.5)}) rotate(${f(18*Math.sin(2*Math.PI*q))}) scale(1 ${Math.cos(2*Math.PI*q).toFixed(3)})`);
  const fq=(t-C.toss0-0.02)/0.6, fk=fq<=0||fq>=1?0:(fq<0.2? fq/0.2 : Math.pow(1-(fq-0.2)/0.8,1.6));
  O('k_flare',fk); T('k_flare',`translate(${C.pan[0]} ${C.pan[1]+ts.lift}) scale(${(0.001+(0.68+0.1*Math.sin(t*31))*fk).toFixed(3)} ${(0.001+(0.8+0.12*Math.sin(t*23))*fk).toFixed(3)})`);
  const bf=document.querySelectorAll('.bflame'); for(let k=0;k<bf.length;k++){ const kk=1+0.22*Math.sin(t*27+k*2.1)+0.1*Math.sin(t*41+k); bf[k].style.transform='scale(1,'+kk.toFixed(3)+')'; }
};
})();
"""


def plate_html(id, w=150):
    """a plated steak seen at the kitchen's iso angle (an ellipse plate, a seared steak, greens)"""
    h = w * .52
    return (f'<svg id="{id}" class="abs" width="{w}" height="{h + 24:.0f}" viewBox="0 0 {w} {h + 24:.0f}" style="overflow:visible">'
            f'<ellipse cx="{w / 2}" cy="{h / 2 + 10:.1f}" rx="{w / 2}" ry="{h / 2:.1f}" fill="rgba(0,0,0,.35)"/>'
            f'<ellipse cx="{w / 2}" cy="{h / 2:.1f}" rx="{w / 2 - 2}" ry="{h / 2 - 1:.1f}" fill="#F4F1EC" stroke="#CFC8BC" stroke-width="2"/>'
            f'<ellipse cx="{w / 2}" cy="{h / 2:.1f}" rx="{w / 2 - 22}" ry="{h / 2 - 12:.1f}" fill="none" stroke="#E2DBD0" stroke-width="2"/>'
            f'<path d="M{w * .3:.1f} {h * .38:.1f} C {w * .42:.1f} {h * .18:.1f}, {w * .7:.1f} {h * .22:.1f}, {w * .72:.1f} {h * .45:.1f} C {w * .74:.1f} {h * .7:.1f}, {w * .4:.1f} {h * .76:.1f}, {w * .3:.1f} {h * .38:.1f} Z" fill="#6E2F1E"/>'
            f'<path d="M{w * .4:.1f} {h * .36:.1f} L{w * .62:.1f} {h * .44:.1f} M{w * .38:.1f} {h * .5:.1f} L{w * .6:.1f} {h * .58:.1f}" stroke="#3A170D" stroke-width="4" stroke-linecap="round"/>'
            f'<circle cx="{w * .78:.1f}" cy="{h * .58:.1f}" r="{w * .055:.1f}" fill="#5AAE70"/><circle cx="{w * .72:.1f}" cy="{h * .7:.1f}" r="{w * .05:.1f}" fill="#3F8A57"/></svg>')


# ---------------------------------------------------------------------------------------------------------------
# g10 97.52-112.62  "So think of it like a restaurant. The model is the chef. And Claude Code is the kitchen. A great chef without
# kitchen can only read you the recipes and you have to do the work yourself. But if you put them in the kitchen, they can
# actually cook."  The Oak and Barrel kitchen (iso). Frame 0: the kitchen, dimmed, its sign lit, the chef breathing at the front
# left; "chef" -> the camera pushes in, he lights (azure glow, a spark 'Model' tag) and waves at us; "Claude Code is the
# kitchen" -> the camera pulls out, the kitchen lights (its tools glow), the Claude Code mark lands; "without kitchen" -> the
# kitchen dims away; "read you the recipes" -> he holds up a recipe and reads it (the card pops up beside him); "do the work
# yourself" -> the card comes to you and he shrugs; "put them in the kitchen" -> the kitchen returns and he walks round the
# prep island to its cooktop; "actually cook" -> the burners and the range light, he tosses the steak in the skillet (a flare
# of flame), and a plated steak slides along the pass.
def g10():
    b, ws = words('g10')
    fx = FX()
    t_chef, t_with = W(ws, 'chef'), W(ws, 'without')
    t_work, t_put, t_cook, t_act = W(ws, 'work'), W(ws, 'put'), W(ws, 'cook'), W(ws, 'actually')
    t_model, t_cc, t_read = W(ws, 'model'), W(ws, 'claude'), W(ws, 'read')
    kit, isl, top, info = kitchen_scene(62)
    KX, KY = 66, 96                       # the diorama's top-left on screen (whole thing inside x 64-1450)
    at = lambda p: (KX + p[0], KY + p[1])
    S_CH = 0.92
    sx_, sy_ = info['start']
    svgwh = f'width="{info["w"]}" height="{info["h"]}" viewBox="0 0 {info["w"]} {info["h"]}" style="display:block;overflow:visible"'
    h = (f'<div id="k_kit" class="abs" style="left:{KX}px;top:{KY}px">{kit}</div>'
         f'<div id="k_chef" class="abs" style="left:{KX}px;top:{KY}px"><svg {svgwh}><defs>{chef_defs()}</defs>{chef_svg(sx_, sy_, S_CH)}</svg></div>'
         f'<div id="k_isl" class="abs" style="left:{KX}px;top:{KY}px">{isl}</div>'
         f'<div id="k_top" class="abs" style="left:{KX}px;top:{KY}px">{top}</div>')
    # the model tag over his toque (spark + 'Model'), centred on him
    hx, hy = at((sx_, sy_ - 216 * S_CH))
    h += (f'<div class="abs fx" style="left:{hx - 200:.0f}px;width:400px;top:{hy - 76:.0f}px;height:60px;justify-content:center">'
          f'<div id="k_tag" class="fx nw" style="height:60px;padding:0 22px 0 16px;gap:12px;border-radius:30px;{GLASS_O}'
          f'border-color:rgba(47,149,255,.6);box-shadow:0 0 30px rgba(47,149,255,.45),0 20px 40px -12px rgba(0,0,0,.7);font:500 24px/1 {MONO};letter-spacing:.12em;color:#fff;'
          f'text-transform:uppercase;opacity:0">{logo("a_spark.svg", size=30)}Model</div></div>')
    # the Claude Code mark (the kitchen), top-left over the room
    h += (f'<div id="k_cc" class="abs fx" style="left:96px;top:70px;height:96px;padding:0 40px;border-radius:48px;{GLASS_O}opacity:0">{logo("a_cc_logo.svg", h=50)}</div>')
    # the recipe (readable) beside him, at the height of the hand that holds it up
    cxp, cyp = at(info['start'])
    h += f'<div id="k_recw" class="abs" style="left:{cxp + 76:.0f}px;top:{cyp - 322:.0f}px">{recipe_card("k_rec")}</div>'
    # the plate on the pass
    p0, p1 = at(info['pass0']), at(info['pass1'])
    PW_ = 150
    h += f'<div id="k_plate" class="abs" style="left:{p0[0] - PW_ / 2:.0f}px;top:{p0[1] - 52:.0f}px">{plate_html("k_pl", PW_)}</div>'
    pdx, pdy = p1[0] - p0[0], p1[1] - p0[1]
    # ---- timeline
    t_cf = t_model - 0.25
    dims = [(0, dict(br=0.55)), (t_cf, dict(br=0.55)), (t_cf + 0.5, dict(br=0.42)),
            (t_cc - 0.25, dict(br=0.42)), (t_cc + 0.5, dict(br=1.0), 'power2.out'),
            (t_with - 0.25, dict(br=1.0, o=1)), (t_with + 0.6, dict(br=0.35, o=0.16), 'power2.inOut'),
            (t_put - 0.1, dict(br=0.35, o=0.16)), (t_put + 0.6, dict(br=1.0, o=1), 'power2.out')]
    for el in ('k_kit', 'k_isl', 'k_top'): fx.k(el, *dims)
    fx.k('k_chef', (0, dict(br=0.55)), (t_cf, dict(br=0.55)), (t_cf + 0.45, dict(br=1.12), 'power2.out'))
    fx.k('cg', (t_cf, dict(o=0)), (t_cf + 0.5, dict(o=1)))
    pop_in(fx, 'k_tag', t_chef - 0.2, s0=0.6)
    fx.k('k_tag', (t_with - 0.2, dict(o=1)), (t_with + 0.2, dict(o=0.0)))
    for i in range(3):
        fx.k(f'kg{i}', (t_cc - 0.1 + i * 0.15, dict(o=0)), (t_cc + 0.35 + i * 0.15, dict(o=1)), (t_with - 0.2, dict(o=1)), (t_with + 0.3, dict(o=0)),
             (t_put + 0.1 + i * 0.12, dict(o=0)), (t_put + 0.5 + i * 0.12, dict(o=1)))
    land(fx, 'k_cc', t_cc - 0.2, dy=-30)
    fx.k('k_cc', (t_with - 0.2, dict(o=1)), (t_with + 0.3, dict(o=0.0)), (t_put, dict(o=0)), (t_put + 0.4, dict(o=1)))
    # the recipe card: up beside him on "read you the recipes", to you on "work"
    t_r = t_read - 0.2
    fx.k('k_recw', (t_r, dict(o=0, y=30, s=0.6, r=-6)), (t_r + 0.12, dict(o=1)), (t_r + 0.5, dict(o=1, y=0, s=1, r=-4), 'back.out(1.6)'),
         (t_work - 0.35, dict(x=0, y=0, s=1, r=-4)), (t_work + 0.35, dict(x=420, y=-60, s=1.32, r=2), 'power3.inOut'),
         (t_put - 0.1, dict(o=1, x=420, y=-60, s=1.32)), (t_put + 0.4, dict(o=0, x=380, y=40, s=1.2)))
    # cooking: the range and the burner light, he tosses the steak, the plate slides along the pass
    t_f = t_act - 0.2
    for i in range(4):
        fx.k(f'kf{i}', (t_f + i * 0.09, dict(o=0)), (t_f + 0.25 + i * 0.09, dict(o=1)))
    fx.k('k_burn', (t_f - 0.15, dict(o=0)), (t_f + 0.15, dict(o=1)))
    t_pl = t_cook + 0.02
    fx.k('k_plate', (t_pl, dict(o=0, x=-40, y=-20)), (t_pl + 0.15, dict(o=1)), (t_pl + 0.55, dict(o=1, x=pdx, y=pdy), 'power3.out'))
    # ---- the chef's rig
    wave0, rec0, work0 = r3(t_chef - 0.25), r3(t_r), r3(t_work - 0.35)
    w0 = r3(t_put - 0.2); w1 = r3(w0 + 1.5)          # he sets off on "But" (279 px of path: ~4.5 steps a second)
    toss0 = r3(t_act + 0.04)
    cfg = dict(S=S_CH, path=info['path'], cum=info['cum'], dsw=info['dsw'], L=info['cum'][-1], stride=40.0, w0=w0, w1=w1,
               toss0=toss0, handle=list(info['handle']), pan=info['pan'], wave0=wave0, rec0=rec0, work0=work0,
               blinks=[1.25, 5.3, 7.75, 9.95, 12.0, 14.75],
               seq=[[0, 'rest', 0.3], [wave0, 'wave', 0.35], [r3(wave0 + 1.65), 'rest', 0.45], [rec0, 'hold', 0.35], [r3(work0 + 0.05), 'shrug', 0.35],
                    [r3(w0 - 0.25), 'rest', 0.25], [w0, 'walk', 0.15], [r3(w1 - 0.05), 'rest', 0.2], [r3(w1 + 0.05), 'cook', 0.32]])
    custom = ("window.CUSTOM=function(t,cam,L){ const fl=document.querySelectorAll('.flame'); for(let i=0;i<fl.length;i++){"
              " const k=1+0.13*Math.sin(t*21+i*1.7)+0.07*Math.sin(t*37+i*2.9); const sx=1+0.06*Math.sin(t*29+i);"
              " fl[i].style.transform='scale('+sx.toFixed(3)+','+k.toFixed(3)+')'; } };\n"
              + CHEF_JS.replace('__CFG__', json.dumps(cfg)))
    # ---- camera: in on the chef for his wave, out for the kitchen, a slow push towards the cooktop at the end
    cx_, cy_ = cxp, cyp - 100
    IC = at(info['cook'])
    moves = [glide(0, 2.0, dict(x=962, y=548, s=1.012)),
             glide(2.0, 3.0, focus(cx_, cy_, 1.2, 620, 560)),        # glides, not push/pull: a camera move inside a graphic gets a
                                                                    # whoosh (audio.py), and here it would bump the chef's pop
             glide(3.0, 4.12, focus(cx_, cy_, 1.22, 620, 560)),
             glide(4.12, 5.07, dict(x=958, y=552, s=1.025)),
             glide(5.07, t_with - 0.3, dict(x=956, y=554, s=1.03)),
             glide(t_with - 0.3, t_put - 0.3, dict(x=950, y=560, s=1.035)),
             glide(t_put - 0.3, t_put + 1.1, dict(x=960, y=552, s=1.02)),
             glide(t_put + 1.1, b['dur'], focus(IC[0], IC[1] - 60, 1.08, 820, 560))]
    ev = [dict(t=r3(t_chef - 0.1), type='pop'), dict(t=r3(t_r + 0.15), type='pop'), dict(t=r3(toss0 + 0.06), type='whoosh_soft'),
          dict(t=r3(t_pl + 0.3), type='pop')]
    print(f'g10 chef {t_chef:.2f} cc {t_cc:.2f} with {t_with:.2f} rec {t_r:.2f} work {t_work:.2f} walk {w0}-{w1} toss {toss0} plate {t_pl:.2f}',
          info['w'], info['h'], 'path', round(info['cum'][-1]), 'px, turn at', info['dsw'])
    mk('g10', b, [plain('w', h)], fx, moves, cam0=dict(x=960, y=546, s=1.0), sfx=ev, custom=custom)



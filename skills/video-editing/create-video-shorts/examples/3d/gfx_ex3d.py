# Example 3D composition for a short, in the build_gfx.py convention (copy to W/scripts/gfx_ex3d.py, its scene to
# W/gfx/assets/ex3d_scene.js; README.md has the commands). One split run, 'x3d_r1':
#   frame 0 = a Clay typist at a walnut desk, the monitor streaming a chat, at rest in the split's content area (y 40-900);
#   "agent" -> the camera pushes in past the typist's right shoulder to the monitor (1.4 s, starting 0.25 s before the word);
#   "computer." -> a 2D glass pill pinned above the monitor pops.
# Build outside a real short: GFX_CUT=<SKILL>/examples/3d/demo_cut.json $PY scripts/build_gfx.py ex3d
import math
from build_gfx_common import *

SCENE = 'assets/ex3d_scene.js'


def r3(v): return round(v, 3)


def orbit(target, az, el, dist, fov=30):
    """a camera key {p, l, fov}: az = degrees round +Y from the front (+Z), el = degrees up, dist = metres from the target"""
    a, e = math.radians(az), math.radians(el)
    return dict(p=[r3(target[0] + dist * math.cos(e) * math.sin(a)), r3(target[1] + dist * math.sin(e)), r3(target[2] + dist * math.cos(e) * math.cos(a))],
                l=[r3(v) for v in target], fov=fov)


GLASS = ('background:rgba(24,25,28,.72);backdrop-filter:blur(24px) saturate(140%);border:1.5px solid rgba(47,149,255,.45);'
         'box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 0 110px -30px rgba(47,149,255,.8),0 50px 120px -40px rgba(0,0,0,.85);')


def ex3d():
    rid = 'x3d_r1'
    r, ws = words('x3d', 1); d = r['dur']
    tP = W(ws, 'agent') - 0.25                     # camera moves start 0.25 s before the word that names their target
    tL = tP + 1.4
    t_pin = W(ws, 'computer.') - 0.1                # W keeps a trailing full stop: match the word as cut.json has it
    desk = [-0.06, 0.88, 0.2]                        # the look-at point = the subject's centre; it lands on the anchor (540, 470)
    screen = [0.0, 1.21, -0.18]
    cam = [[0, orbit(desk, 30, 27, 6.7)],
           [tP, orbit(desk, 29, 27, 6.6), 'sine.inOut'],          # a slow glide while holding: something always moves
           [tL, orbit(screen, 24, 10, 2.4), 'k.inOut'],               # the push: past the typist's right shoulder, the screen large
           [d, orbit(screen, 23, 10, 2.35), 'sine.out']]
    pill = (f'<div id="exPin" style="position:absolute;left:0;top:0;width:380px;height:104px">'
            f'<div id="exPinIn" style="position:absolute;inset:0;border-radius:28px;{GLASS}display:flex;align-items:center;'
            f'justify-content:center;font:600 46px/1 Figtree;color:#fff;letter-spacing:-.02em;opacity:0">Runs locally</div></div>')
    k3d = dict(cam=cam, tPush=r3(tP), tLand=r3(tL), pins=[dict(id='exPin', w=380, h=104)])
    cfg = dict(id=rid, dur=d, mode='split', cards=[], moves=[],
               busy3d=[[r3(tP), r3(tL)]],           # the 3D camera move: build_gfx keeps the thumbnail windows off it
               reveals=[dict(el='exPinIn', t=r3(t_pin), type='pop', dur=0.45)],
               sfx=[dict(t=r3(t_pin), type='pop')],
               thumb=[[r3(t_pin + 0.5), d]])         # the monitor large with the pill landed
    page(rid, cfg, extra_html=ov(pill, 'split') + k3d_html(SCENE, k3d))
    print(rid, 'push', r3(tP), '->', r3(tL), 'pin', r3(t_pin), 'dur', d)


def build():
    ex3d()

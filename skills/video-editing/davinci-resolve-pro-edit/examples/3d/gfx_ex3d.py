# Example 3D beat module for the K3D kit, in the build_gfx.py convention (copy to W/scripts/gfx_ex3d.py; its scene to
# W/gfx/assets/ex3d_scene.js). One beat 'd3d01' (see README.md):
#   frame 0 = the 3D monitor's screen flat-on, playing frames (a real recording via EX3D_SRC, or a synthetic chat);
#   "computer" -> the camera pulls back to the desk setup (the glass gaming PC, RGB); "graphics" -> it pushes into the side
#   glass for the GPU hero shot, the GPU lights azure, and a 2D glass card is pinned to the card on "card".
# Build: GFX_PLAN=... GFX_PROGRAM=... $PY scripts/build_gfx.py ex3d      (the demo plan / words ship next to this file)
import os, json, subprocess
from build_gfx_common import *

SCENE = 'assets/ex3d_scene.js'
IMPORTMAP = {"imports": {"three": "./assets/k3d/vendor/three.module.js", "three/addons/": "./assets/k3d/vendor/addons/"}}


def r3(v): return round(v, 3)


def k3d_html(scene, cfg, fn='run'):
    """the 3D layer of a page: a buildReady hold registered SYNCHRONOUSLY in a classic script (HyperFrames waits for it),
    the 3D config, the import map, and the scene module. scene = a path under gfx/."""
    return ('<script>window.__hf=window.__hf||{};window.__hf.buildReady=window.__hf.buildReady||{};'
            'window.__hf.buildReady.k3d=new Promise(function(res,rej){window.__k3dResolve=res;window.__k3dReject=rej;});'
            f'window.K3D_CFG={json.dumps(cfg)};</script>\n'
            f'<script type="importmap">{json.dumps(IMPORTMAP)}</script>\n'
            f'<script type="module">import {{ {fn} }} from "./{scene}"; {fn}(window.K3D_CFG).catch(function(e){{console.error("k3d", e && e.stack || e); '
            'window.__k3dReject && window.__k3dReject(e);});</script>\n')


def ov(html):
    """a screen-space overlay above the 3D canvas for 2D cards (pinned by the scene, animated by the page)"""
    return f'<div id="kOv" style="position:absolute;left:0;top:0;width:1920px;height:1080px;z-index:5;pointer-events:none">{html}</div>'


def shadow_moves(*ms):
    """the 3D camera's real moves mirrored as NO-OP 2D world moves: audio.py adds its soft whoosh on push / pull / step"""
    return [dict(t=r3(t), dur=r3(dur), kind=kind, to=dict(x=960, y=540, s=1)) for t, dur, kind in ms]


def screen_frames(name, src, segs, crop, size=None, fps=25, q=2, force=False):
    """real footage for a 3D screen: an exact JPG sequence (frame i shown at beat time i / fps) cut from `src` (a recording
    file; never a webcam file, never a moment with private details on screen). segs = [(src_t0, src_t1, out_dur), ...]
    retimed pieces; crop = (x, y, w, h) source px (crop out sidebars / browser chrome). -> gfx/assets/scr/<name>/"""
    d = f'gfx/assets/scr/{name}'; meta = f'{d}/meta.json'
    key = dict(src=src, segs=segs, crop=crop, size=size, fps=fps, q=q)
    if not force and os.path.exists(meta) and json.load(open(meta)).get('key') == key:
        return json.load(open(meta))['cfg']
    os.makedirs(d, exist_ok=True)
    for f in os.listdir(d): os.remove(os.path.join(d, f))
    x, y, w, h = crop; sw, sh = size or (w, h)
    t0 = max(0, min(s[0] for s in segs) - 1)
    fc = ';'.join(f'[0:v]trim=start={a - t0:.4f}:end={b - t0:.4f},setpts=(PTS-STARTPTS)*{dur / (b - a):.6f},crop={w}:{h}:{x}:{y},'
                  f'scale={sw}:{sh}:flags=lanczos[s{i}]' for i, (a, b, dur) in enumerate(segs))
    fc += ';' + ''.join(f'[s{i}]' for i in range(len(segs))) + f'concat=n={len(segs)}:v=1:a=0,fps={fps}[o]'
    cnt = max(1, round(sum(s[2] for s in segs) * fps))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{t0:.3f}', '-i', src, '-filter_complex', fc, '-map', '[o]', '-frames:v', str(cnt),
                    '-q:v', str(q), '-start_number', '0', f'{d}/f_%05d.jpg'], check=True)
    files = sorted(f for f in os.listdir(d) if f.endswith('.jpg'))
    cfg = dict(base=f'assets/scr/{name}/', count=len(files), fps=fps, w=sw, h=sh)
    json.dump(dict(key=key, cfg=cfg), open(meta, 'w'))
    return cfg


def demo_frames(name, dur, fps=25, w=1240, h=698):
    """a synthetic dark chat app streaming an answer (generic, no brand) so the example runs without a recording"""
    from PIL import Image, ImageDraw, ImageFont
    d = f'gfx/assets/scr/{name}'; os.makedirs(d, exist_ok=True)
    n = round(dur * fps)
    if len([f for f in os.listdir(d) if f.endswith('.jpg')]) == n and not os.environ.get('EX3D_FORCE'):
        return dict(base=f'assets/scr/{name}/', count=n, fps=fps, w=w, h=h)
    font = 'gfx/assets/Figtree-VF.ttf'
    F = lambda s: ImageFont.truetype(font, s) if os.path.exists(font) else ImageFont.load_default()
    f_body, f_bold = F(25), F(27)
    prompt = ['Summarise this contract in three', 'bullet points, one line each.']
    answer = ['Three points, one line each:', '', '1. The term is two years and renews automatically.',
              '2. Either side can cancel with 60 days’ written notice.', '3. Fees rise by 5% at each renewal unless agreed otherwise.',
              '', 'Want me to draft a short reply to the supplier?']
    total = sum(len(s) for s in answer)
    for i in range(n):
        t = i / fps
        im = Image.new('RGB', (w, h), (23, 23, 23)); g = ImageDraw.Draw(im)
        g.rounded_rectangle([w - 520, 40, w - 60, 150], 28, fill=(60, 60, 62))
        for k, s in enumerate(prompt): g.text((w - 492, 58 + k * 38), s, font=f_body, fill=(236, 236, 236))
        g.ellipse([110, 200, 128, 218], outline=(140, 140, 140), width=2)
        g.text((142, 196), 'Thought for 1.6 seconds', font=f_body, fill=(140, 140, 140))
        left = int((t + 0.6) * 60)                                   # ~60 characters a second; frame 0 already shows the first line
        y = 262
        for s in answer:
            part = s[:max(0, min(len(s), left))]; left -= len(s)
            if part: g.text((110, y), part, font=f_bold if s[:2] in ('1.', '2.', '3.') else f_body, fill=(230, 230, 230))
            y += 44
            if left <= 0: break
        g.rounded_rectangle([110, h - 96, w - 110, h - 30], 26, fill=(36, 36, 38))
        g.text((140, h - 78), 'Send a message', font=f_body, fill=(120, 120, 120))
        im.save(f'{d}/f_{i:05d}.jpg', quality=92)
    return dict(base=f'assets/scr/{name}/', count=n, fps=fps, w=w, h=h)


GLASS = ('background:rgba(24,25,28,.72);backdrop-filter:blur(24px) saturate(140%);border:1.5px solid rgba(47,149,255,.42);'
         'box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 0 110px -30px rgba(47,149,255,.8),0 50px 120px -40px rgba(0,0,0,.85);')


def ex3d():
    bid = 'd3d01'
    b, ws = words(bid); d = b['dur']
    t_comp, t_gfx, t_card = W(ws, 'computer'), W(ws, 'graphics'), W(ws, 'card')
    src = os.environ.get('EX3D_SRC')                    # optional: a real recording + EX3D_CROP=x,y,w,h + EX3D_AT=seconds
    if src:
        crop = tuple(int(v) for v in os.environ.get('EX3D_CROP', '0,0,1920,1080').split(','))
        at = float(os.environ.get('EX3D_AT', '0'))
        scr = screen_frames(bid, src, [(at, at + d, d)], crop, fps=25)
    else:
        scr = demo_frames(bid, d)
    tP, tG = t_comp - 0.25, t_gfx - 0.25                  # camera moves start 0.25 s before the word that names the target
    cam = [[0, {'screen': dict(frac=0.715)}], [tP, {'screen': dict(frac=0.735)}, 'sine.inOut'], [tP + 1.4, 'desk', 'k.inOut'],
           [tG, {'pose': 'desk', 'dp': [-0.05, 0, -0.03]}, 'sine.inOut'], [tG + 1.4, 'gpu', 'k.inOut'],
           [d, {'pose': 'gpu', 'dp': [-0.03, 0.0, -0.02]}, 'sine.out']]
    card = (f'<div id="exPin" style="position:absolute;left:0;top:0;width:320px;height:96px">'
            f'<div id="exPinIn" style="position:absolute;inset:0;border-radius:24px;{GLASS}display:flex;align-items:center;'
            f'justify-content:center;font:600 40px/1 Figtree;color:#fff;letter-spacing:-.02em;opacity:0">24 GB VRAM</div></div>')
    k3d = dict(screen=scr, cam=cam, T=dict(gpu=r3(t_gfx - 0.1)),
               pins=[dict(id='exPin', at='gpu', w=320, h=96)])
    cfg = dict(id=bid, dur=d, mode='fv', cards=[], wave=dict(level='low', k=0.85, t0=b['t0']),
               moves=shadow_moves((tP, 1.4, 'pull'), (tG, 1.4, 'push')),
               reveals=[dict(el='exPinIn', t=r3(t_card - 0.1), type='pop', dur=0.45)],
               sfx=[dict(t=r3(t_card - 0.1), type='pop')])
    page(bid, cfg, extra_html=ov(card) + k3d_html(SCENE, k3d))
    print(bid, 'pull', r3(tP), 'push', r3(tG), 'card', t_card, 'screen', scr['count'], 'frames')


def build():
    ex3d()

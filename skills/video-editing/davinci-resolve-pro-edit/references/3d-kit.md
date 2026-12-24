# K3D: the Three.js 3D kit (read before building any 3D beat)

Every 3D object, room or place in a graphic is a real Three.js scene in its HyperFrames page, built from this kit so
the whole video has one look (Leon on the Ollama + Qwen 4 edit: the room, PC and GPU "look incredible ... phenomenal").
**Never Blender or any desktop 3D app.** Text and UI stay 2D (cards above the canvas); 3D carries objects, places, light.

Location: `SKILL/assets/gfx/k3d/` -> `W/gfx/assets/k3d/` (setup.sh). Worked example: `examples/3d/` (README = commands).
Tools: `scripts/still3d.cjs` (stills, transparent stills, `--timing`, `--eval`), `scripts/check3d.cjs` (the physical
checks at every output frame), `scripts/sheet3d.py` (contact sheets), `gfx/view3d.html` (dev viewer for any kit model).
Three.js r187 (MIT, `vendor/THREE_LICENSE.txt`), only the addons the kit imports (+ GLTFLoader for a CC0 glTF prop; add any
other addon from the same three release next to them).

## Page wiring (see examples/3d/gfx_ex3d.py)
- `k3d_html(scene, cfg)` appends: a classic script registering `window.__hf.buildReady.k3d` synchronously + `window.K3D_CFG`;
  the import map `{"three": "./assets/k3d/vendor/three.module.js", "three/addons/": "./assets/k3d/vendor/addons/"}`; the
  scene module `import { run } from "./<scene>.js"; run(K3D_CFG)`. Modules import `'three'` / `'three/addons/...'` bare.
- Scene `run(cfg)`: `S = createStage(o)` -> build models -> camera track (`S.onFrame`) -> beat state (`S.onFrame`) ->
  pins (`S.onFrame`, after the camera) -> `S.start()`. Everything is a pure function of beat time t (frames render out
  of order across workers): no `Date`, no `requestAnimationFrame`, seeded randomness only.
- `S.start()` wraps `window.CFG_RENDER` (the engine's GSAP timeline drives `S.render(t)`), adds an `hf-seek` listener that
  `waitUntil`s async screen frames, compiles shaders, renders t = 0 and resolves buildReady.
- 3D camera moves: mirror each in `CFG.moves` as a no-op 2D move (`shadow_moves()`), or audio.py adds no whoosh.
- One WebGL canvas per page. Standalone pages (no timeline: view3d.html, transparent stills) work too: hf-seek renders.

## stage.js
`createStage(o)` -> `S` = { THREE, renderer, scene, camera, composer, lights {key, rim, fill, keyTarget}, floor, gtao, halo,
bloom, grade, canvas, onFrame(fn), onLate(fn), onPrepare(fn), ready(promise), prepare(t), render(t), pose(t) (the state at t
without drawing - check3d), skip, project(v),
shadowFrame(center, half), start() }. `window.__K3D = S`.
- **Canvas:** transparent, inserted before `#vignette` (or `o.canvas` element/id at `o.w` x `o.h` layout px, `o.dpr`); the
  HTML graphite stage, beams and wave show around the 3D; the page's 2D layers sit above it.
- **Render order per t:** every `onFrame` fn (camera, beat state setters), then every `onLate` fn (model `update(t)` /
  `animateAll`), then the composer. A state set in onFrame is applied the same frame - a worker's first frame of its chunk
  otherwise shows the previous render's state (a one-frame flash: a PC lit before power-on, LEDs on after an unplug).
- **Light:** warm key `key` 2.4 (`keyColor` 0xffe3c8, `keyPos`, VSM shadow `shadowSize` 2048, `shadowRadius` 5,
  `blurSamples` 16, frustum `shadowBox` half-size around `target`; `S.shadowFrame()` refits), cool rim `rim` 1.6 (0xa9cfff),
  hemisphere `fill` 0.35. Environment: a studio PMREM (dark room + soft strips, `envIntensity` 0.55) that turns slowly
  (`sweep` 0.035 rad/s = the moving specular highlight on glossy parts; `envYaw` start).
- **Shadow catcher:** ShadowMaterial plane at `floorY` (default 0, `floorSize` 16 m, `floorShadow` 0.55): soft shadows on
  the 2D stage. Put it UNDER any floor slab (coplanar = z-fighting stripes). `floor: false` removes it.
- **GTAO:** `ao` {radius 0.22 m, thickness 1.2, samples 16} | false; alpha-aware blend (AO darkens like black OVER the pixel,
  so it shows on the transparent catcher). Transparent materials, `userData.noAO` and the catcher (unless `aoFloor: true`)
  stay out of the AO g-buffer - the big catcher at grazing angles made blotches.
- **Halo:** `obj.userData.halo = {color, a}` on any group -> a soft coloured silhouette glow (30 px aura + 9 px rim at
  1080p, only where the stage shows through): separates dark objects from the dark stage (azure idle, mint = passes).
  `halo: false` disables it (it always runs the firefly clamp).
- **Bloom:** emissives only: `bloom` {strength 0.55, radius 0.55, threshold 1.0} (rooms 1.4 so lit metal never blooms);
  LEDs and light bars at 2.2-3.2, a lamp bulb 6. Colour is clamped to [0, 12] with a NaN guard first (max/min - GLSL
  `isnan` is optimised away on D3D). Bloom adds colour only (the stock blend also added alpha: a dark semi-opaque disc
  over any 2D content behind the canvas).
- **Colour:** NOT ACES. The grade is identity below 0.62 linear with a soft shoulder above (`GLSL_CURVE`, `KNEE`), then sRGB,
  premultiplied-alpha correct: design-system colours (azure #2F95FF, ember, mint) and real footage render exactly.
  `exposure`, `saturation`. `skip(t)` -> nothing drawn (a beat whose 3D has faded out stops costing GPU).
- `S.project([x,y,z] | Vector3)` -> layout px [x, y, ndcZ] for HTML pins (exact once the camera ran this frame).

## materials.js
`M = makeMaterials()` (cached per page; procedural canvas textures, nothing downloaded): `oak`, `walnut`, `oakFloor`
(planks), `steel`, `alu`, `blackAlu`, `gunmetal`, `powder`, `chrome`, `copper`, `gold`, `glass` (transmission 1,
ior 1.52, clearcoat: sharp interior through a tinted pane), `windowGlass`, `rubber`, `soil`, `terracotta`, `screenOff`,
`mesh` (grille), `pcb`; factories `plastic(c, rough)`, `gloss(c)` (clearcoat 1/0.06), `fabric(c, sheenColor)`,
`leather(c)`, `ceramic(c)`, `leaf(c)`, `paint(c)` (plaster), `emissive(c, k)`, `ledInstanced(k)` (MeshBasic, HDR via
`InstancedMesh.setColorAt`); `printMaterial(draw, w, h)` (a printed canvas). No anisotropy anywhere: RoundedBox has no
tangents and anisotropic metal blew up into white blobs. Polished aluminium on round edges blows out: use roughness ~0.5.

## screen.js (real footage on 3D screens)
- `footageScreen(S, {base, count, fps, w, h, gain, cap})` -> {material, texture, gain, offset}: a JPG sequence
  `base + 'f_00000.jpg'...`, frame i shown at beat time i/fps; loads/decodes on demand (LRU 10) and registers its
  `prepare(t)` so hf-seek waits for the right frame. Frames are picked on the **output-frame clock** `util.qt(t)` (below):
  a footage change inside a blend window gave doubled, ghosted text. `canvasScreen(S, {w, h, draw(ctx,t,w,h), key, images})` for drawn screens (games,
  timelines, code). `screenMaterial(tex)` pre-applies the inverse tone curve so the grade returns the footage exactly;
  white is capped at 0.85 linear so screens never bloom. `glareMaterial()` = an additive glass sheet (env reflections).
- Extract frames with ffmpeg (`screen_frames()` in the example): exact segments `[(src_t0, src_t1, out_dur)]` retimed with
  setpts, crop out sidebars / chat lists / browser chrome / notifications, `-q:v 2` JPGs, 25 fps is plenty for UI (the grid
  rule keeps it crisp). Never webcam files, never moments with private details. 1240 px wide fills a 27" screen at frame
  0 with body text ~22 layout px; for a legible flat-on screen shot use `screenPose()` (below).

## props.js (metres, Y up, origin on the surface it stands on, front +Z; `userData.update(t)`, `userData.anchors`)
`desk(M,{w,d,h,top,frame})`, `monitor(M,{sw,sh,cy,tilt})` (+`userData.setScreen(mat)`, `.head`, `.screen`),
`keyboard(M,{cap,capMod,ledK,speed})` (instanced caps per width, RGB underglow wave), `mouse(M,{color,yaw})` (RGB base
strip), `deskMat`, `mug(M,{color,steam})` (lathe + handle + coffee + steam shader), `steam`, `chair(M,{color,accent,
fabric,recline,yaw})` (gaming chair: 5-star base, twin casters, gas lift, bolsters, winged back, harness slots, pillows,
armrests), `plant(M,{potR,potH,h,stems,leafLen,leafW,seed,potColor})` (instanced leaves, sway), `lamp(M,{a1,a2,a3,power,
shadow})` (+ its SpotLight), `router(M,{white})` (`setOnline(k)`, blinking LEDs, anchors.wan), `rj45`, `wallJack`,
`speaker(M,{wood})`, `rug(M,{w,d,base,line})`, `shelf(M,{w,books,extra})`, `poster(M,{w,h})`, `room(M,{w,d,h,wall,window,
sun,sunShadow,skyK})` (cut-away floor slab + two walls, window with sky and a sun spot through it). Helpers: `rbox(w,h,d,r)`
(cached RoundedBoxGeometry), `add(parent,geo,mat,x,y,z,rx,ry,rz)`, `cyl()`, `cable(points,r,mat)` (+`userData.setPoints`),
`animateAll(root,t)`.

## gamingpc.js, gpu.js, ram.js, chip.js, apple.js, hw.js
- `await makeGamingPC(M, {gpu, caseMat, glassMat, rgbSpeed})`: mid-tower, glass side (-X) + front (+Z), motherboard +
  heatsinks, 4 RGB RAM, AIO pump ring, front 360 radiator + 3 RGB fans (spinning milky blades, LED rings), top + rear fans,
  sleeved cables, PSU shroud, front I/O, feet; the GPU from gpu.js (placeholder if missing). `userData.update(t)`,
  `setRgb({mode:'cycle'|'solid'|'rainbow', color, k})` (cycle = util.palette: azure->iris->magenta->ember->cyan, no muddy
  greens), `setPower(k)`, `setGpuGlow(k)` (light bar + interior light azure), `anchors {gpu, top, front, side}`, `size`.
- `makeGPU({M, rps, lightIntensity})` (RTX 4090/5090 FE-inspired, unbranded; 0.304 x 0.137 x 0.058; +X bracket->end, +Y top
  edge, +Z fans): `update(t)`, `setVram(i,k,color)`, `lift(p,{fade})` (cooler off), `parts`, `slotPoint`, `lightbar`.
  `makeRam({M})` (`setRgb`, `setChips`, `bottom`), `makeChip({M, variant, badge, tint, mark, title, sub, foot, customSub,
  customFoot})` (`await ready`; `setTraces`, `setGlow`, `setVariant`; marks = official logo files only),
  `makeApple({M, logo})` (SoC + 4 LPDDR; `setCpu/setGpu/setPool`, anchors). hw.js = their shared geometry/texture helpers.

## contact.js
`landOn(obj, {t, t0, dur, from:{pos,rot}, to:{pos,rot}, supports, wobble, eps, ease})` -> lift; `restOn(obj, supports,
{eps, step})` -> lift; `penetration(obj, supports, {maxDepth, step})` -> {depth, at}; `watch(name, obj, supports | (t) =>
supports, {limit, static, step})`; `checks()` -> the registry; `worldVerts(obj, step)`. Depth is measured straight down
from the support's top; a vertex deeper than the support's thickness is UNDER it (not inside). Instanced meshes are
skipped (check their parent props by their own geometry or a proxy box).

### watchFrame: the set fills the frame
`watchFrame(S, name, { from, to | when(t), ignore: [CAM_WINDOW, ...], limit })` renders a 192 x 108 coverage mask with the
shot's camera (every visible mesh opaque, the shadow catcher off) and reports `set-edge` (`value_pct` of the frame where no
set is drawn, `at` = layout px) - a cut-away wall's end, the slab's edge, the stage beyond. QC v3: a push-in to the router
showed the left wall's cut end and the stage's dot grid for 1.3 s ("breaks the inside-a-room illusion"). Register it over
every stretch that must read as INSIDE the place (a diorama's wide shot may show its edges on purpose); fix with more set
(`buildRoom({ ext })`: the room runs further forward) or a nudged camera - not by hiding it in motion blur.

### framecheck.js: no bright slivers at the frame edge
`registerSliverCheck(S, name, { hold: 0.2, maxFrac: 0.02, minEm: 0.8, rect, active })` registers `edge:<name>`: every BRIGHT
mesh (emissive max channel x intensity >= 0.8, or an unlit light-coloured material; `userData.bright` opts in, `edgeOk` out)
whose on-screen box is cut by the frame edge (2-97 % visible) with a visible part under 2 % of the frame, for longer than
`hold` s -> `{ what: 'edge-sliver', value_ms, limit_ms, at, who, vis_px, frac }` (QC v3: a flat mint panel sliced by the
top-left corner of a close-up for 0.8 s). Crossing the edge during a move is fine; parking there is not. check3d runs frames
in time order (a jump back resets the runs).

## deskroom.js (the approved room world)
`await buildRoom(S, M, {screen | screenMat, wall, sun, halo, gpu, chair, mug, plant, sideboard, lamp, ext, tAmb})` -> handles {world,
mon, kb, ms, mug, lamp, pc, chair, plant, router, jack, plug, netCable, scr, anchors, topY}. Room frame: floor top y 0
(slab to -0.1: `createStage({floorY: -0.1})`), back wall z -1.5, left wall x -1.8, open to +x/+z; PC on the desk's right
end, glass to the viewer. `roomSupports(W)` -> {deskTop, mat, side}; `watchRoom(W)` (contact checks for the props).
`roomPoses(W)`: `room`, `roomBig`, `wide` (room left, x 1550-1770 free for 2D cards), `desk`,
`items`, `router`, `jack`, `deskTop`, `gpu` (`gpuPose()`: through the side glass), `screen` (`screenPose(W,{frac,cx,cy})`:
the monitor flat-on, x 64-1440 - the legible app shot, clear of the camera window). `resolveCam(keys, W, P)` turns
`[t, name | {pose, dp, dl} | {screen:{...}} | {p,l,fov}, ease]` into camTrack keys. `pinner(S, pins)`, `plugRig(W,
{unplug})` (the network plug pulls out and drops; router LEDs go amber/dark), `paperSheet(draw, {w,h,paper})` (printed A5).

## People and places (people2.js, nav.js, office.js, restaurant.js)
**House style: Clay** (Leon picked it from the character lab, Dec 2026). Every scene with people uses `people2.js`'s clay
figure: head ~1:5.5, rounded tapered limbs, mitten hands with a thumb, a sculpted hair cap, two soft dark oval eyes and a hint
of brows, no nose or mouth; matte clay with a soft sheen; clothes as colour blocks. **Never near-realistic faces** (no
photo-real heads, no skinned scans, no uncanny detail). `'mannequin'` / `'chibi'` exist on the same rig for a beat that asks.
- `P2.character(spec)` (Clay; `P2.character('chibi', spec)` for another style) -> `c`; `scene.add(c.root)`. Casts: `P2.CAST`
  (12 specs: `sex`, `skin` from `SKIN[0..5]`, `hair` / `hairStyle`, `top` / `bottom` from `CLOTH`, `skirt`, `sleeves`, `shoes`)
  + `seed`. Mix skin tones, genders and hair in every crowd. A rigid jointed hierarchy (no skinning: nothing tears).
- `c.pose(t, { mode, pos: [x, 0, z], rotY, seat, keys, look, dist, gait, carry, reach })` EVERY frame (from `S.onLate`), a
  pure function of t. Modes: `idle | stand | walk | sit | type | wave | talk`; `carry: 'mug' | 'tray' | 'plates' | 'laptop'` (props
  given with `c.attach(name, obj)`), `reach: [{ side, target, f, p }]` extra hand targets (a fork to `c.mouth()`), `look: V3`,
  `c.hold(side, obj, offset)`, `lookW`. Front is +Z; `c.local(x, y, z)` = a world point in its frame, `c.sideV()` (its left),
  `c.fwdV()`, `c.mouth()`, `c.radius` (the floor footprint, clay ~0.29 m). Keep each top in contrast with its skin.
- **IK rules:** every two-hand target is built in the CHARACTER's own frame (+X = its LEFT): a typist faces the desk, so the
  desk's +X is the typist's RIGHT (building it in the desk's frame crossed the forearms into an X). `keys` = the home-row
  centre; hands ~0.28 m apart, elbows out and down. `twoBoneIK` clamps every reach to **<= 0.9 of the chain** (upper + fore)
  and >= 0.42 (elbows always bent); relaxed and walking arms keep >= 40 deg of elbow bend.
- **Walkers follow nav.js routes** - never a hand-placed straight line: `nav = new Nav({ bounds: [x0, z0, x1, z1], radius })`;
  floor footprints `nav.box(cx, cz, w, d, rotY, tag)`, `nav.circle(cx, cz, r, tag)`, `nav.seg(ax, az, bx, bz, thick, tag)`;
  `nav.build()`; `R = nav.route([[x, z], ...])` (A* on the inflated grid, string-pulled, eased corners, checked clear every
  2 cm; throws when a waypoint is closer than the footprint radius to an obstacle); per frame `s = walkS(t, t0, speed,
  R.length, ease, pauses)`, `{x, z, rotY} = R.at(s)`, `c.pose(t, { mode: 'walk', pos: [x, 0, z], rotY, dist: s, gait:
  walkK(t, t0, speed, R.length) })` - the stride is tied to the distance walked (no foot sliding) and `gait` (0..1) blends
  into the standing pose at a stop (no pop). ~1.1 m/s. **A walk must cover the whole beat:** `shuttle(t, t0, speed, fwd,
  back, { hold, turn, ease })` walks a lane there and back for any duration (eased stops, a turn on the spot) -> `{x, z,
  rotY, dist, gait}`; loops (waiters) take `s = (t * v + phase) mod R.length` on a closed route. A one-way walk that ends
  mid-beat froze mid-stride with its mug inside a plant (only longer beats showed it). Lane ends need room: a carried item
  swings round with the turn (>= 0.45 m clear of tall footprints).
- **Checks:** `registerPeopleChecks(name, { nav, movers, arms, ignore })` adds `walk:<name>` (`walk-through`: a moving
  footprint inside an obstacle or another person; `item-through`: a held item inside a tall obstacle or ANY other person,
  `with: 'person:<name>'`) and `arms:<name>` (`arm-stretch`: reach > 0.95 of the chain; `elbow-bend`: outside 25-160 deg as
  `value_deg` / `limit_deg`; both with `at` = the wrist) to the same `window.__check3d` as the contact checks.
  **`movers()` lists EVERY person** `{ name, x, z, r, moving, items: [{ x, z, r, h }] }`: seated people `moving: false`,
  `r >= 0.35` (shoulders), standing static people `r >= 0.3`, item `r` = its real horizontal half-extent (a Box3 measured
  once). QC v3 found a waiter's tray passing through a seated guest: seated guests were not in movers at all. Seated people
  also go into the Nav as padded circles (0.35 + an item pad ~0.21, low `h`) so routes steer trays around them.
  `arms()` -> `c.armMetrics()` per person. `runCheck({ dur, update, nav, movers, arms })` = the same summary offline
  (+ `worstPerson`, `worstItemPerson`).
- **Seated at a desk:** the person ~0.48 m behind the keyboard centre facing it, the chair 0.04 m further back, `seat` = the
  cushion top (props.chair 0.48, bistro 0.46, bar stool 0.76; higher floats them), `keys` = keyboard top + 0.035 (+0.02 put
  the fingertips in the case). 0.36 m behind put the elbows 32 mm into the desk's front edge. Always
  `watch(name, c.root, [deskTop, mat, keyboard])` seated people (thighs under the slab are deeper than it is thick and do
  not count). Tested snippet: `examples/3d/README.md` "Add a person". Place groups stay at the origin, unrotated (people
  use world targets): move the camera, not the place.
- Places: `await buildOffice(S, M, { logos: { left, right }, tOn, style, deskH, lanes })` -> `{ group, update(t),
  anchors.console, check(dur) }` (logos = two loaded images for the rack console, the right one on a white tile; open-plan
  floor with typists, two walkers, a lounge, a glass server room with three racks; floor top y 0, left wall x -5.5, back wall
  z -3.6). `await buildRestaurant(S, M, { dock, style, foods })` -> `{ group, update(t), dockPoint, check(t0, dur) }`
  (bar, back bar, tables with food and candles, guests, waiters, a bartender; walls x -4.5, z -3.3). Both register their
  people checks. Cut-away dioramas on a plinth: shoot them from the open front-right, `createStage({ floorY: -0.35 })`.
- **Before any full render with people:** `check3d.cjs` prints 0 problems - penetration + walk-through + item-through +
  arm-stretch + elbow-bend (+ set-edge and edge-sliver where registered). A crowd costs: the office draws a 4K frame in ~45 ms, the restaurant ~20 ms.
- Dev view: `view3d.html?m=person&cast=3&mode=type` (any cast, style, mode).

## The output-frame clock (HARD: anything that steps)
The full render captures 4 sub-frames per 50 fps output frame and blends the ones at **0.02n - 0.005, 0.02n, 0.02n + 0.005**
into frame n (measured; the sub-frame at +0.010 is dropped). Continuous motion blends into motion blur (wanted); anything that
STEPS - a counter, typed text, a footage frame, a LED or state switch - must hold one value across that window, or the frame
is a double exposure (QC v3: counters read "78.0/78.1", "ttokens//s"). Read `qt(t)` = `floor((t + 0.010) * 50) / 50`
(util.js, `QO` = 0.010): it steps 10 ms past the grid. 2D counters in a page use the same formula in their update
(`const tq = Math.floor((t + 0.010) * 50 + 1e-6) / 50`); `<video>` clips need a 10 ms advance. Counters also use tabular
figures (`font-variant-numeric: tabular-nums`, right-aligned) and keep any unit at a fixed x (its own element), never
following the number's width. Check: evaluate the value at 0.02n - 0.005, 0.02n, 0.02n + 0.005 for every frame (one value
each), then look at the rendered frames.

## util.js (motion)
`ease(name)`: GSAP names + the house curves **`'k.out'` = cubic-bezier(0.16,1,0.3,1)** for landings / reveals and
**`'k.inOut'` = cubic-bezier(0.65,0,0.35,1)** for every camera move; `bezier()`, `spring(t, damping 14, stiffness 210)`
(pops; 20/140 to settle), `kf(keys)` keyframe tracks (numbers / arrays / objects; ease on a key shapes the segment ending
at it; returns copies - never mutate a result in place), `camTrack(keys)` ([t, {p, l, fov, roll}, ease]; position and
look-at interpolate separately = a dolly, not a swing; `apply(camera, t)` updates the matrices), `palette(phase)`,
`rgbAt`, `rng(seed)`, `hash(i, seed)`, `smooth(e0, e1, x)` (edges first), `noAO(obj)`, `shadows(obj)`, `mesh()`.
Cues: a camera move starts **0.25 s before the word** naming its target; a landing lands ON its word; frame 0 is the
landing state at rest; something always moves (fans, RGB, steam, screens, a slow glide); at most one whip, prefer none.

## Contact rule (HARD - Leon: sheets "clipping through the table ... avoid elements clipping through tables")
Nothing that lands or rests may go into the surface under it, on ANY frame - including the overshoot of a landing.
- **Land with `landOn`, rest with `restOn`** (contact.js). Position and tilt ease with `k.out` (no overshoot below the
  target), the tilt settles flat, a wobble may only go UP or SIDEWAYS (yaw); then `restOn` lifts the object so its lowest
  vertex over any support sits `eps` (0.6 mm) above it. Call it every frame after the pose for t is set. Stacked things
  list the ones below them as supports (sheet i rests on the desk, the mat and sheets 0..i-1). Never a spring on y or tilt.
  ```js
  import { landOn, watch } from './k3d/contact.js';
  S.onFrame((t) => sheets.forEach((o, i) => landOn(o.mesh, { t, t0: o.word - 0.32, dur: 0.5, wobble: 0.1,
    from: { pos: [x + 0.05, top + 0.42, z - 0.08], rot: [0.5, r + 0.6, -0.25] }, to: { pos: [x, top, z], rot: [0, r, 0] },
    supports: [deskTop, mat, ...sheets.slice(0, i).filter((p) => p.mesh.visible).map((p) => p.mesh)] })));
  sheets.forEach((o, i) => watch('sheet:' + i, o.mesh, () => [deskTop, mat, ...sheets.slice(0, i).map((p) => p.mesh)]));
  ```
- **Supports:** `{ box: mesh }` = its world AABB top is a flat surface (desk tops, mats, shelves, sideboards - fast, exact);
  a Mesh / Group = raycast onto its real surface (curled paper, stacked sheets, curved tops). `deskroom.roomSupports(W)`.
- **Check before every full render:** every resting / landing object is registered with `watch(name, obj, supports,
  {limit 1 mm, static, step})` (`watchRoom(W)` does the room's props), and `node scripts/check3d.cjs <page>` must print
  `0 problems`. It poses the scene at every output frame (`S.pose(t)`, no drawing; a 10 s beat checks in seconds) and
  prints one JSON line per violation `{check, t, what, value_mm, limit_mm, at}` + a summary; exit 1 on any.
  On the Ollama edit it found the landing wobble (4.3 mm into the desk) and a mug coaster set 5 mm into the desk top.
- **One registry for every physical check:** `window.__check3d = {list, add(name, fn), run(t)}` (`contact.checks()`);
  fn(t) returns violations only. Characters register theirs in the same registry and format (`nav.registerPeopleChecks`:
  'walk-through', 'item-through', 'arm-stretch', 'elbow-bend'; "People and places"), so one `check3d.cjs` run covers a beat.
- Flat paper: keep a sheet's curl small (<= 2 mm); a big curl lets a lower sheet's edge poke through the one above.

## Camera and composition rules (learned on renders, not on paper)
- The subject fills the frame (review of v2: "the wide room is ~40% desk/PC"): end pull-backs at a medium-wide.
- Keep the camera window (top-right 384 px square + 24 px) free of important content at every pose; check stills with
  `sheet3d.py` (red square). Content above y 470 stays left of x 1450. Pin cards must sit inside the frame at the shot
  they label (`still3d.cjs ... --eval "document.getElementById('pin').style.transform"`).
- **Continuing beats are seamless:** when beat B's frame 0 continues beat A's last frame (same world, same camera), B also
  continues A's clocks: `buildRoom({ tAmb: A.dur })` (fans, RGB cycle, steam, sway) and `createStage({ envYaw: A.dur *
  0.035 })` (the specular sweep), the same room options (`ext`), the footage from where A's stopped, state set the same
  frame (onLate). Measure it: A's still at its last frame vs B's at 0 - max channel difference > 20 on 0 px (g10 -> g11 went
  from 11,110 px, a specular jump on the PC glass, to 0). Keep 2D cards that span the cut in the same layer in both beats
  (a meter in a 2D world layer jumped 1.5 % when the next beat's world camera started at s 1.015).
- Foreground occluders wipe camera moves: a chair or plant between two poses filled the frame mid-move (g10, g21). Shoot
  a still at the MIDDLE of every move; move props off the path or route the camera via a pose.
- Slivers at the frame edge: a cut-away wall end or a cropped soft shadow reads as a glitch - frame past it; for a
  transparent still light it so the shadow falls inside the frame.
- Lights near surfaces burn hot spots (a point light 4 cm from a shroud, a lamp spot on an aluminium neck): put interior
  lights mid-air with short `distance` and `decay` 2.
- Text in 3D only as printed paper or real screen footage seen fairly square; headings >= ~40 layout px; paper albedo
  ~0.9 (pure white blows out under the sun / lamp).

## Performance
- GPU: ~8-21 ms per 4K frame for a full room (MSAA 4, GTAO, VSM 2048, halo, bloom). The cost is Chrome's 4K PNG capture.
- Full render: `bash scripts/render_gfx.sh full <id>`. A page that imports `assets/k3d/` or `three.module.js` takes every
  render slot (it renders alone) with `HF_WORKERS_3D` (8) browsers: ~0.16 s per capture = **0.6-0.67 s per 50 fps output
  frame** (944 captures 153 s, 2088 in 309 s). Two 3D renders at once: 1.2-2.4 s per frame (each Chrome
  holds ~1+ GB of 4K targets); 12 workers thrashed the GPU (219 s vs 61 s for 400 captures). One 3D render on the machine: the slot locks live in
  each work dir's `gfx/.render_slots`, so renders from two work dirs (an edit and a test dir) do not see each other - wait.
- Drafts (`render_gfx.sh draft`, 10 fps) for timing; `still3d.cjs` for looks (`--timing` prints ms per 3D frame).
- Workers load the page's files when the render starts: never edit kit / scene files while a render of that beat runs.
- Check: `check3d.cjs` = 0 problems (contact, people, set-edge), the seam stills of continuing beats, a draft sheet, the mid-move stills, one full-resolution frame of the finished render,
  the frame count.

## Gotchas fixed (keep them fixed)
Things clipping through desks (landing wobble, a buried coaster: the contact rule + check3d); bloom alpha darkening 2D
content; white blobs from anisotropy and polished alu; NaN/fireflies (clamp before bloom);
`kf` handing out stored keys (callers mutated them and tracks drifted); shadow catcher coplanar with a slab (stripes) and in
the AO g-buffer (blotches); ghosted screen text (output-grid quantisation); pins projected with last frame's camera
(register after the camera; camTrack updates matrices); state setters applied a frame late (`onLate`); the sky plane behind
a window poking out above the wall (size it to the opening); `PCFSoftShadowMap` is gone in r18x (VSM); the GPU light / RGB
spill must not sit near a surface; `smooth(p)` with one argument is NaN (it takes edges).

# K3D: Three.js 3D in a short (read before building any 3D composition)

A physical thing or place that explains the point (hardware, a desk setup, a room, an office, a shop, a device, a chip) is
a detailed, lit, animated Three.js scene from this kit, so every short and the long-form share one look (Leon on the
Ollama + Qwen 4 edit: "a sort of level up"). Abstract flows stay 2D glass diagrams. **Never Blender or any desktop 3D
app: Three.js only.** Text and UI stay 2D cards above the canvas; 3D carries objects, places and light. The kit is the
davinci-resolve-pro-edit kit adapted to 1080x1920 at 60 fps; extend it with new kit modules (procedural, bevelled, real
sub-parts) rather than one-offs. A CC0 glTF (Poly Haven, Quaternius, Kenney) only for a prop, never for people; log its
source and licence in the report.

Files: `SKILL/assets/gfx/k3d/` -> `W/gfx/assets/k3d/` (setup.sh), `view3d.html` (dev viewer of any kit model) -> `W/gfx/`.
Worked example: `examples/3d/` (README = the commands). Tools in `W/scripts/`: `still3d.cjs` (stills at any t, `--alpha`,
`--timing`, `--eval`), `check3d.cjs` (the physical checks at every output frame), `sheet3d.py` (sheets with the layout drawn).

## Page wiring (examples/3d/gfx_ex3d.py)
- `page(rid, cfg, extra_html=ov(pins_html, mode) + k3d_html('assets/<tag>_scene.js', k3d_cfg))` (build_gfx_common).
  `k3d_html` adds a buildReady hold HyperFrames waits for, `window.K3D_CFG`, the import map (`three`,
  `three/addons/`) and the scene module; `ov()` is a screen layer above the canvas (z 4, masked in a split) for pinned cards.
- The scene: `S = shortStage({...createStage options})` (k3d/portrait.js) -> build models -> camera (`S.onFrame`, FIRST)
  -> state setters (`S.onFrame`) -> model motion (`S.onLate`) -> pins (`deskroom.pinner`, after the camera) -> checks ->
  `await S.start()`. Everything is a pure function of run time t (frames render out of order across workers): no `Date`,
  no `requestAnimationFrame`, seeded randomness only. One scene module per agent (`gfx/assets/<tag>_scene.js`, `run(cfg)`
  switching on `cfg.kind` for several compositions).
- 3D camera moves are invisible to build_gfx: list each move and landing as `busy3d=[[t0, t1], ...]` on the CFG so the
  thumbnail windows stay off them (`thumb` still marks the landed state).
- One WebGL canvas per page. Frame 0 is the landing state at rest; a continuing composition passes its clocks on
  (`tAmb`, `createStage({envYaw: prevDur * sweep})`) so the cut is seamless.

## Portrait framing (where the subject goes)
- `shortStage` puts a full-frame transparent canvas under the vignette and the 2D world, fades it with the world in a
  split (y 900 -> 1060), and lands the camera's look-at point on the engine's anchor: split [540, 470], fv [540, 720].
  Aim at the subject's centre; distance and fov set its size.
- The subject's area (`portrait.SAFE`): split y 40-900 (its bottom edge at 880-900: the caption band 941-1114 and the camera
  card from 1200, with the head popping out above it, sit below); full visual y 120-1230 (captions 1290-1560). Frame 0 of
  run 0 is the cover: everything below y 620. `watchSafe(S, name, parts, {from, to, cover})` checks it every frame; pass
  the parts that must read (the desk top and monitor, not legs fading out of a split).
- A portrait frame is narrow: at fov 30 the horizontal fov is only 17 deg, so a 1.3 m desk seen 3/4 needs ~6.5 m. Prefer
  compositions that stack vertically: a higher camera (el 25-30 deg) over the shoulder puts the person at the bottom, the
  desk in the middle, the screen on top. Draw big: the subject fills the content width.
- A screen meant to be read: `deskroom.screenPose(W, {frac, fov})` (flat-on, centred on the anchor) or a 3/4 push; text on
  it >= 30 px at the frame it is read in. Pins (2D cards) sit inside the frame at the shot they label (`still3d.cjs --eval`).
- Foreground props wipe camera moves: shoot a still at the MIDDLE of every move. Lights near surfaces burn hot spots: put
  interior lights mid-air with a short `distance`, `decay` 2.

## stage.js and the models (in brief; each file's header has the API)
- `createStage(o)` -> `S` {THREE, renderer, scene, camera, composer, lights {key, rim, fill}, floor, gtao, halo, bloom, W, H,
  anchor, onFrame, onLate, onPrepare, ready, prepare, render(t), pose(t), project(v) -> layout px, shadowFrame(c, half),
  start()}. The look: a warm key with VSM soft shadows on a shadow-catcher floor (put it UNDER any slab: `floorY`), a cool
  rim, a turning studio environment (the moving specular sweep), GTAO contact shadows, a soft halo on `obj.userData.halo =
  {color, a}` (separates dark objects from the dark stage), bloom on emissives only, and a grade that keeps design-system
  colours and footage exact (not ACES). Shadows come from the light, never a drawn blob.
- `materials.js` (procedural oak, walnut, steel, alu, glass, fabric, leather, ceramic, leaf, PCB, LEDs; no anisotropy, polished
  alu at roughness ~0.5), `props.js` (desk, monitor, keyboard, mouse, mug with steam, chair, plant, lamp, router, rug, shelf,
  room...; metres, Y up, front +Z, `userData.update(t)`, `animateAll`), `deskroom.js` (the approved room world; its named
  poses are 16:9 framings: starting points only), `gamingpc.js`, `gpu.js`, `ram.js`, `chip.js`, `apple.js`,
  `office.js` / `restaurant.js` (places with people), `util.js` (`ease('k.out' | 'k.inOut')`, `spring`, `kf`, `camTrack`,
  `qt`), `screen.js` (`footageScreen` real recording frames from `screen_frames()`, `canvasScreen` drawn per t).
- **Text on a 3D surface: check it in the RENDER, not in a still.** A canvas texture painted before its font or logo had loaded kept a serif typeface
  in half of the render workers (Skydive short 4, 2026-12-24); stills never showed it. `canvasScreen` now redraws once everything passed to `S.ready()`
  has loaded: always hand it `document.fonts.load(...)` and the images. Then look at a strip of the finished MP4, 5 frames a second.
- **Ready-made sets and props for shorts** (built for the Skydive shorts, 2026-12-22; each file's header has the full API):
  - `studiodesk.js`: a creator's evening studio framed for 9:16 (desk, big monitor, RGB keyboard, lamp, speakers, slatted wall, two guitars).
    `S = shortStage({...STUDIO}); W = studioDesk(S, M, {screen: frames}); P = W.poses()` -> `wide desk screen overShoulder cover left right top`,
    `W.screenPose({rect})` to read a detail of the recording, `W.spots` (guest, camera, prints, hero, wall, `row(i, n)`), `W.mood(0..1)` ember <-> azure,
    `W.supports`. In this lit room set a glowing object's `userData.halo = null`.
  - `livingroom.js`: daylight living room with a sofa, rug, plant, table (`LIVING`, `livingRoom`, poses `wide sofa wall rug ball cover`, `R.sun(k)`).
  - `instantcam.js`: a retro instant camera (`ic.shoot(k)`: button, flash, print out) and `instantPrint` / `landPrints` (develop, land, STACK: use
    `landPrints` for piles, `restOn` loses deep ones). A physical way to tell "it takes a screenshot".
  - `pictureframe.js`: frame, `reveal(k)`, `clothCover(M, pf).pull(k, t)`, `wallHook`, a cord that swings.
  - **`fxprops.js`: ideas as things you can see**, each a pure function of t: `voiceBars` (talking), `ribbon` (a film strip of live frames), `glowCable` + `lightLoop`
    (steps chained together), `paperDart` + `trail` + `comet` + `ripple` (a message sent and received), `ironWeight` + `ironPlate` + `dust` (a hard task), `logoTile`
    (an app that squashes under load), `thinker` (the AI is thinking), `arrowCursor`. The header has every call.
  - See them all: `examples/3d/props_demo.jpg`; the code: `examples/3d/props_demo.js` + `gfx_props_demo.py`.
  - `guitar.js`, `ball.js` (felt tennis ball), `fitpose.js` (`fitPose(S, objects or points, {az, el, rect: RECT.split})`: frame ANY subject into a layout's area).
  - A project's own characters (a logo as a solid, the thing he built) live in the project, `gfx/assets/<project>3d/`: solid extruded logos with a
    `pose(t, {look, squash, strain, happy, speak})`, a creature rig with planted feet. Never add a face to a logo.
- Motion: landings `k.out`, camera moves `k.inOut`, a move starts 0.25 s before the word naming its target and lands
  decisively (an orbit of 10-20 deg in ~1 s), then holds with a glide. Something always moves (fans, RGB, steam, screens,
  people, the glide). Light the accents, never the content behind text.

## People: Clay, never realistic faces
Every person is `people2.js`'s Clay figure (Leon's pick, Dec 2026): head ~1:5.5, rounded matte limbs, mitten hands, a
sculpted hair cap, two soft oval eyes and a hint of brows, no nose or mouth, clothes as colour blocks in calm real colours
(azure stays for state), diverse skin tones and hair. Never near-realistic faces, skinned scans or downloaded humans.
- `c = P2.character({...P2.CAST[i], seed})`, then EVERY frame from `S.onLate`: `c.pose(t, {mode: 'idle'|'stand'|'walk'|'sit'|
  'type'|'wave'|'talk', pos, rotY, seat, keys, look, dist, gait, carry, reach})`. A person the speaker introduces acts on his
  words (waves, walks to the thing and uses it); a static pawn is "way too simple".
- Seated at a desk: ~0.48 m behind the keyboard centre facing it, the chair 0.04 m further back, `seat` = the cushion top
  (0.48 for `props.chair`), `keys` = the keyboard top + 0.035 (fingertips on the caps).
- Arms: two-hand targets are built in the character's OWN frame (+X = its left; the desk's frame crossed forearms into
  an X); reach clamps to 0.9 of the chain, elbows always bent.
- Walkers follow `nav.js` routes around every obstacle and person (`Nav`, `route`, `walkS`/`walkK` tie the stride to the
  distance, `shuttle` covers a whole run); never a hand-placed straight line, never a walk that ends mid-run frozen.

## Physical rules (HARD; Leon: "avoid elements clipping through tables", people "walking through some of the objects")
- Nothing that lands or rests goes into the surface under it on ANY frame: land with `contact.landOn` (no overshoot
  below the target, a wobble only up or sideways), rest with `restOn`; stacks list the sheets below them as supports;
  paper curl <= 2 mm, albedo ~0.9.
- Register every resting / landing object and every person: `watch(name, obj, supports, {static, step})` (supports:
  `{box: mesh}` = a flat top (fast; an AABB, so not for tilted parts), a Mesh = its real surface (a raycast per vertex: a
  seated typist against the desk, mat and `kb.getObjectByName('kbCase')` costs ~0.2 s a frame, ~1 min for a 5 s run;
  the whole keyboard with its keycaps 0.24 s)), `registerPeopleChecks(name,
  {movers, arms})` with EVERY person in `movers` (seated ones `moving: false`, r >= 0.35).
- No bright sliver parked at the frame edge (`edge:frame`, registered by `shortStage`); `watchFrame` where a shot must read
  as inside a place (no stage showing through).

## The output clock (anything that steps)
The full render blends the 240 fps captures at n/60 - 4.2 ms, n/60, n/60 + 4.2 ms into frame n (measured). A counter, typed
text, a screen frame or an LED switch reads `qt(t)` (util.js: switches 8.3 ms past each frame, where a capture is dropped),
or the frame shows both values. `footageScreen` and the engine's typing already do; a `canvasScreen` keys its redraw on it.

## Checks and commands (run from W)
```bash
node scripts/still3d.cjs s2_r0 0,1.4,3.2 --timing          # stills -> chk/3d/ (+ ms per 3D frame); look before any render
node scripts/still3d.cjs "view3d.html?m=person&cast=3&mode=type" 0 --size 1080x1080   # any kit model / person
$PY scripts/sheet3d.py chk/3d/s2_r0.png chk/3d/s2_r0_*.png  # stills with the layout drawn (safe area, captions, camera card)
node scripts/check3d.cjs s2_r0                             # every output frame: must print "0 problems"
bash scripts/render_draft.sh s2_r0                         # 10 fps draft + sheet + the check3d summary
bash scripts/render_full.sh s2_r0                          # refuses a page that fails check3d; a 3D page renders alone
```
`check3d` covers penetration, walk-through, item-through, arm-stretch, elbow-bend, edge-sliver, set-edge and off-safe, one
JSON line per violation. Then the draft sheet, a still at the middle of every move, and one full-resolution frame of the
finished render. Never edit kit or scene files while a render of that page runs (workers load them at the start).

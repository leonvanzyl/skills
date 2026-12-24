# Example: a 3D beat with the K3D kit (runs as-is)

One beat, `d3d01` (7 s): frame 0 = the 3D monitor's screen flat-on, playing frames; on "computer" the camera pulls back
to the desk setup (glass gaming PC, RGB keyboard, mug with steam, window light); on "graphics" it pushes through the
side glass for a GPU hero shot while the GPU lights azure; on "card" a 2D glass card pinned to the GPU pops.
Read `references/3d-kit.md` first; this folder is the smallest complete beat in the house conventions.

| file | what |
|---|---|
| `gfx_ex3d.py` | the beat module (build_gfx.py convention): timing from `words()`, camera keys, the 2D overlay, `k3d_html()` (buildReady + import map + scene module), `shadow_moves()`, `screen_frames()` (real recording frames) and `demo_frames()` (a synthetic chat so it runs without a recording) |
| `ex3d_scene.js` | the scene module: `createStage` -> `buildRoom` (k3d/deskroom.js) -> camera track -> beat state -> pins -> `S.start()` |
| `demo_plan.json`, `demo_program.json` | a one-beat plan and its word times (only for running the example outside a real edit) |

## Run it (W = a work dir made by setup.sh, which copies the kit to W/gfx/assets/k3d and the tools to W/scripts)
```bash
SK=~/.claude/skills/davinci-resolve-pro-edit; PY=~/.venvs/pro-edit/Scripts/python.exe
cp $SK/examples/3d/gfx_ex3d.py W/scripts/ && cp $SK/examples/3d/ex3d_scene.js W/gfx/assets/
cd W
GFX_PLAN=$SK/examples/3d/demo_plan.json GFX_PROGRAM=$SK/examples/3d/demo_program.json $PY scripts/build_gfx.py ex3d
node scripts/still3d.cjs d3d01 0,3,6 --timing              # quick stills -> chk/3d/ (+ GPU ms per 3D frame)
node scripts/still3d.cjs d3d01 6 --dpr 2                    # one full-resolution (4K) still
node scripts/check3d.cjs d3d01                              # contact + set-edge checks at every output frame: must print 0 problems
RENDER_SLOTS=1 bash scripts/render_gfx.sh draft d3d01      # 10 fps draft -> gfx/draft/d3d01.mp4
$PY scripts/sheet3d.py chk/3d/d3d01_draft.png --video gfx/draft/d3d01.mp4 --n 8
bash scripts/render_gfx.sh full d3d01                       # 4x + tmix -> gfx/out/d3d01.mp4 (3D: alone, 8 workers, ~0.65 s/frame)
```
With a real recording on the monitor: `EX3D_SRC="<DESKTOP file>" EX3D_CROP=800,36,1240,698 EX3D_AT=341.3` before the build
(crop out sidebars with other chat titles, browser chrome, notifications; never a webcam file). In a real edit drop the
`GFX_PLAN/GFX_PROGRAM` overrides: the module reads the beat from edit_plan.json and its cue words from program.json.

## Add a person (house style: Clay)
A typist at the room's desk, as a scene module would add it (tested: `check3d` 0 problems with the contact watch, the arm
checks and stills; `references/3d-kit.md` "People and places"). The example beat leaves people out on purpose: its camera
starts at the screen flat-on and pulls back through the spot where a typist's head would be. With a person in the room, plan
the camera keys around them (an over-the-shoulder opening, then the desk pose from the front-right) and move the chair with
those keys in mind.
```js
import * as THREE from 'three';
import { buildRoom, roomSupports } from './k3d/deskroom.js';
import { chair } from './k3d/props.js';
import { watch } from './k3d/contact.js';
import * as P2 from './k3d/people2.js';
import { registerPeopleChecks } from './k3d/nav.js';
const W = await buildRoom(S, M, { chair: false });                       // our own chair, square to the keyboard
const kb = W.kb.getWorldPosition(new THREE.Vector3());
const ch = chair(M, { color: 0x17181c, accent: 0x2f95ff }); ch.position.set(kb.x, 0.012, kb.z + 0.52); ch.rotation.y = Math.PI; W.world.add(ch);
const c = P2.character({ ...P2.CAST[1], seed: 3 }); W.world.add(c.root);  // house style clay
const keys = kb.clone().add(new THREE.Vector3(0, 0.035, 0));             // home row: fingertips on the caps, not in the case
S.onLate((t) => c.pose(t, { mode: 'type', pos: [kb.x, 0, kb.z + 0.48], rotY: Math.PI, seat: 0.48, keys, look: W.anchors.screen, lookW: 0.6 }));
registerPeopleChecks('typist', { movers: () => [{ name: 'typist', x: c.root.position.x, z: c.root.position.z, r: 0.35, moving: false }],   // every person
  arms: () => c.armMetrics().map((m) => ({ name: 'typist', ...m })) });
const sup = roomSupports(W); watch('typist:desk', c.root, [sup.deskTop, sup.mat, W.kb]);   // hands + forearms vs the desk
```
Sit the person ~0.48 m behind the keyboard centre (0.36 m put the elbows 32 mm into the desk's front edge), the chair 0.04 m
further back, `seat` = the chair's cushion top (0.48 for `props.chair`): thighs under the desk, elbows behind its edge.
Dev view of any cast / mode: `node scripts/still3d.cjs "view3d.html?m=person&cast=3&mode=walk&t=0.4" 0`.

## How a scene hooks into the page engine
- `page()` (build_gfx_common) writes the usual engine page; `k3d_html()` appends three things to it:
  1. a **classic** `<script>` that registers `window.__hf.buildReady.k3d` synchronously (HyperFrames' first readiness
     check must see it; a module script runs too late) and sets `window.K3D_CFG`;
  2. the **import map** (`three` -> `./assets/k3d/vendor/three.module.js`, `three/addons/` -> `./assets/k3d/vendor/addons/`);
  3. the **scene module** (`import { run } from "./assets/ex3d_scene.js"; run(K3D_CFG)`), rejecting buildReady on error.
- `createStage()` inserts a transparent WebGL canvas before `#vignette`: the page's graphite stage, beams and wave show
  through; the 2D world and the `ov()` overlay (z-index 5) sit above it.
- `S.start()` wraps `window.CFG_RENDER`, so the engine's GSAP timeline (beat time t) drives `S.render(t)` on every seek,
  and listens to `hf-seek` to `waitUntil` async screen frames; then it resolves buildReady.
- **Whooshes:** the 3D camera moves are invisible to `audio.py`, which reads `CFG.moves`. `shadow_moves()` mirrors each
  real 3D move (push / pull / step + its t and dur) as a no-op 2D world move, so the audio step adds its soft whoosh.
- **Cues:** a camera move starts 0.25 s before the word that names its target (`tP = W(ws, 'computer') - 0.25`); a
  landing lands ON its word; frame 0 is the landing state (at rest, sharp).
- **2D on 3D:** text and UI stay 2D (cards in `ov()`), pinned to 3D points by `pinner()` in the scene AFTER the camera;
  the page animates the pin's INNER element (`reveals` / FX keyframes), the pin owns the outer transform.

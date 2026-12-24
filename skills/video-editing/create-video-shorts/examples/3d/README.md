# Example: a 3D split composition with the K3D kit (runs as-is)

One split run, `x3d_r1` (4.8 s): frame 0 = a Clay typist at a walnut desk, the monitor streaming a chat, landed in the
split's content area; on "agent" the camera pushes past the typist's right shoulder to the monitor; on "computer." a 2D
glass pill pinned above the monitor pops. Read `references/3d-kit.md` first.

| file | what |
|---|---|
| `gfx_ex3d.py` | the composition module (build_gfx.py convention): cues from `words()`, camera keys (`orbit`), the pinned 2D pill via `ov()`, `k3d_html()`, `busy3d` |
| `ex3d_scene.js` | the scene: `shortStage` -> desk, monitor (a drawn chat on the output clock), keyboard, mug, chair, the Clay typist -> camera -> pins -> contact, people and safe-area checks -> `S.start()` |
| `demo_cut.json` | word times for one short `x3d` (only for running the example outside a real short) |

```bash
SK=~/.claude/skills/create-video-shorts; PY=../.venv/Scripts/python.exe     # in a work folder made by setup.sh
cp $SK/examples/3d/gfx_ex3d.py scripts/ && cp $SK/examples/3d/ex3d_scene.js gfx/assets/
GFX_CUT=$SK/examples/3d/demo_cut.json $PY scripts/build_gfx.py ex3d
node scripts/still3d.cjs x3d_r1 0,1.4,4.5 --timing && $PY scripts/sheet3d.py chk/3d/x3d.png chk/3d/x3d_r1_*.png
node scripts/check3d.cjs x3d_r1                 # must print 0 problems (~1 min: the seated typist's contact raycasts)
bash scripts/render_draft.sh x3d_r1             # 10 fps draft + chk/x3d_r1_sheet.png + the check3d summary
```
In a real short drop `GFX_CUT`; with a real recording on the monitor use `footageScreen` with `screen_frames()`
(build_gfx_common) instead of the drawn chat.

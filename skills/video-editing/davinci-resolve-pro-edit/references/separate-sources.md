# Separate webcam + desktop recordings

Use this when the recording is NOT one composited OBS file: a DESKTOP file and a WEBCAM file per take (OBS source
record), often with an empty template timeline (YTHD60) whose A1 carries the user's voice chain. First run:
abacus-test, 2026-11-01 (7 pairs: DESKTOP 2560x1440, WEBCAM 3840x2160, both 60 fps).

**The final picture is the dynamic camera** (`dynamic-camera.md`, `pipeline.md` section 11): the webcam morphs between
full frame, a side card, a corner window and hidden, on eased moves at cuts and sentence breaks, top-right by default.
The user approved it as the standard for separate recordings ("exactly the quality of editing that I expect going
forward"). The static tracks below are still built: they are the content layer's source and the fallback.

## The rules that bit
1. **Facecam renders: every image input is `-loop 1 -framerate <fps>`.** ffmpeg reads a looped PNG at 25 fps, and an
   overlay whose base is that PNG takes its clock: the bubble played ~2.4x fast ("my mouth is moving extremely
   fast") and showed frames from much later (an eye-wipe that was never there). Render bubbles ONLY with
   `scripts/facecam.py`: it has the fix and checks every clip against its source (frame count, speed 1x vs 2.5x,
   frame offset 0) before it says `ok`. Check any bubble made another way with `facecam.py check`.
2. **WAVs take the PROJECT frame rate on import** (24 in this template while the timeline was 60): convert every audio
   clip's frame range (`n * clip_fps / timeline_fps`) or each SFX lasts 2.5x and overlapping ones are silently dropped.
3. **HyperFrames `gfx/out/*.mp4` is NVENC lossless High 4:4:4**, which Resolve decodes as grey smears. This layout
   needs no compose.py (no PiP to paste), so transcode to High yuv420p (cq 15, bt709 tags) before importing.
4. **Small alpha clips 1:1:** `Scaling` = 1 (Crop), then Pan/Tilt in CLIP-relative units (`px * TW / clip_w`,
   `px * TH / clip_h`; facecam.py's docstring has the numbers).
5. **The bin may not hold the narration:** look in sibling folders for same-day OBS files before deciding a line was never
   recorded, import them from where they are, and say so. Silent pairs (-100 dB / -inf) are B-roll, not takes.
6. **A demo recorded with desktop audio (an OBS composite MKV) holds the ONLY copy of the other voice** (an agent or TTS; the
   webcam mic is gated while it speaks). Use that recording's audio on A1 for the demo pieces IN THE CLEAN CUT, through the
   user's chain. Split it at the silent turn gaps, and lift the desktop-audio turns with clip volume measured after the chain.
   A later PE track is wrong: he can't hear it while reviewing the cut ("use the audio track from that specific recording").

## The build (`scripts/sep/`, cwd = W; every tool has a usage header)
Set `sources_dir` in project.json (and `webcam_prefix` / `desktop_prefix` if the files aren't OBS's "WEBCAM " / "DESKTOP ").
Re-run from any step: each reads the files the step before wrote. Proven on Ollama + Qwen 4: the chain rebuilt the delivered
clean cut frame for frame.
1. **Sync:** `sync_pairs.py` -> `sync.json`. Both files carry the same mic: 5 ms log-RMS envelopes (+-3 s), then a sample
   refine: r 0.99+, whole-frame offsets (the desktop started 4-9 frames earlier). Raw-waveform correlation fails (r 0.02).
   Look at any pair under r 0.9. In Resolve, `rs_media_ids.py` -> `media_ids.json`.
2. **The script on the desktop: never show it** (the hook and theory are usually read off a doc). `deskclass.py sheet` ->
   find a frame with the script; `deskclass.py tpl <file> <t> x0 y0 x1 y1` cuts the doc's own header or title as the
   template; `deskclass.py run` -> `deskclass.json` (0.6-1.4x, 2 fps: brightness fails, demo apps are light pages too, and
   he zooms the app UI between takes). Look at one frame of every 0% file. Any piece with a script frame (+-0.5 s) gets
   the WEBCAM on V1 and V3; `fvc` graphics carry it (`fc/script_pieces.json`: give the graphics agents those ranges).
3. **Foundation cut:** `phrases.py` splits the webcam audio at pauses into `phrases_structure.json` for `vedit.py prepare
   --structure`, then transcribe as usual; read `listx.py`'s listing (SCR = the script on screen), write keep.json,
   verify, qa (foundation-cut.md steps 3-6).
4. **Tighten and repair the edges:** `tighten.py` (`fc/order.json` moves a later retake to where it belongs) ->
   `sibilant_fix.py` -> `edge_guard.py` -> `tight_patch.py` (hand fixes in `fc/tight_patch.json`; room tone before every
   chapter of `fc/chapter_segs.json`) -> `cut_check.py`: probe every LOST / CUTS / LOUD hit.
5. **Build:** `fc/camera_lines.json` (the lines said to the viewer), optional `fc/camera_v1.json` and `fc/inserts.json` ->
   `build_rows.py` -> duplicate the template as "<TL> - Clean Cut v1" -> `rs_build_cc.py` (TL = it) in Resolve.
6. **The map:** `vedit.py prepare --work .` on the built timeline -> `synth_segments.py` (no second transcription) ->
   `program.py` -> `scenes_sep.py`; `../early_text.py`. Punch-ins: `punches.py`. A composite MKV's other voice: `mkv_align.py`.
- **Clean cut = a duplicate of the template** (the voice chain comes with it; voice-chain check PROCESSED):
  - V1: desktop, with the same source range + the pair's offset
  - V2: empty, so zooms and screen-line graphics can sit under the live bubble
  - V3: full-frame webcam on camera lines
  - V4: facecam bubble on screen lines, top-right by default (the research: `dynamic-camera.md`, "Where to put it");
    another corner only where the screen's content sits under it
  - A1: webcam audio. The desktop audio is not used.
- **Layout per line** (the user's ask: modern best practice, not a fixed PiP): camera full-frame for talking lines;
  the screen + bubble for demos; short timelapses for agent waits; the hook opens on the finished result.
- **Programme map for the skill's renderers:** V1 items = desktop file + source frames, audio = the webcam file.
  `zoom.py` handles the 1440p source (kfit) with `"pip": "none"`. scenes.json needs a `files` key ({} is fine).
  `dyncam.py` finds the camera through the WEBCAM audio items: where A1 plays another file under a piece (an OBS MKV
  demo carrying the other voice), still map the webcam under it in program.json.
- **Pro edit tracks:**
  - V2: zooms and screen-line graphics (under V4)
  - V5 PE Graphics: graphics and B-roll over the camera
  - V6 PE Facecam: bubble pieces over `fvc` graphics, rendered per programme item so they follow the cut (only
    for the static version: the dynamic camera replaces V3/V4/V6 in the final picture)
  - V7 PE Overlays
  - A4+: PE audio
  - Punch-ins go on the V3 camera items.
- **Graphics and B-roll are briefed with the camera's corner** (`dynamic-camera.md`, "Brief the graphics"): `fvc`
  keeps a 384 px square clear 40 px from the top-right corner unless the beat's `"dyncam_corner"` says otherwise; `fv`
  hides the camera. On abacus the graphics were built around a bottom-right bubble, which held the hook bottom-right.

## The final picture
After the Pro Edit is assembled and mastered: `rs_content.py` (the Pro Edit without Camera, Facecam, PE Facecam and
PE Overlays) -> `dyncam.py cfg` -> `dyncam_plan.py busy / targets / draft` -> edit the plan -> `check` -> strips ->
`dyncam.py --jobs 8` -> `dyncam_qc.py flash` -> `rs_layout.py` ("<Pro Edit> - Dynamic Camera") -> `rs_picture.py` ->
`master.py deliver` -> `dyncam_qc.py flash` + `sync` on the final file. Exact calls: `pipeline.md` section 11.

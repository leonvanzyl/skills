# Pipeline: exact commands

Conventions:
- `SKILL`: this skill's folder.
- `P`: the user's video folder.
- `W`: `P/work-<video stem>`. Every script runs with `W` as the working directory.
- `PY`: `../.venv/Scripts/python.exe` (Windows), or `../.venv/bin/python` elsewhere.
- Shorts are named `s1`, `s2` and so on. Graphic runs are named `<short>_r<run index>`.
- Windows shells: write longer code with a file-writing tool (Git Bash turns `\n` inside a Python heredoc into a real newline); background with one subshell per job (`(cd W && a && b) & (cd W && c)`: `cd W && (a; b) & c` runs `c` in the old folder); a folder that is a shell's working directory can't be renamed.
- New code: read JSON as UTF-8, never pass `bufsize=` to a frame pipe (speed.md 9.5), and round any raw-frame reader's crop of the camera window to even sizes (ffmpeg's `crop` rounds odd sizes down on yuv420p and the reader silently reads garbage).

Contents: [0 Setup](#0-setup) · [1 Ingest](#1-ingest-and-analysis-all-in-parallel) · [2 Plan](#2-plan) · [3 Cut](#3-cut) · [4 Fan out](#4-fan-out) · [5 Composite](#5-audio-and-composite) · [6 Deliver](#6-verify-and-deliver) · [6b QC review](#6b-the-fresh-eyes-qc-review-before-every-delivery) · [7 Edits](#7-edits)

## 0. Setup
```bash
bash "$SKILL/scripts/setup.sh" "$P"
bash "$SKILL/scripts/setup.sh" "$P/<video>.mp4"     # ONE video in a folder that also holds others (e.g. a finished edit next to its raw recordings)
```
The single-file form works in `<its folder>/shorts/` with a hard link to that video only (a copy if the link fails), so the other videos aren't processed. `P` is then that `shorts/` folder.

Setup creates:
- `P/.venv`. It takes about 15 s if the uv cache is warm and a few minutes on a new machine.
- `P/edit/`.
- `W` for every video in the root of `P`, each with `scripts/`, `gfx/` (HyperFrames project and engine), `fonts/`, `face_landmarker.task` and `project.json`.

Check `project.json`:
- `clean_audio`: a separate clean recording, if one was found next to the video.
- `fps`, `source_size` and `duration`.

## 1. Ingest and analysis (all in parallel)
```bash
cd "$W"
bash scripts/analyze.sh              # ingest -> transcribe / detect_camera / gaze / zoomscan, each started the moment its input exists
```
One call, run it in the background while you brief the research subagent. It prints a summary (sync, camera window, pose clusters, framing events, transcript size) and keeps every log in `logs/`. A 15 min 4K master takes about 1.7 min on the reference machine (ingest 60 s, then camera detection, then gaze + zoom scans ~30 s). With several videos, start one `analyze.sh` per work folder at once.

What it runs (the same scripts, which you can still run by hand):
```bash
$PY scripts/ingest.py                 # the ONE decode of the master; writes ingest_audio.done, then ingest.done
$CW scripts/listen.py all --hotwords "A, B"   # CrisperWhisper, phrase by phrase (~1 s each, resumable with --resume) -> fc/listing.txt (READ ALL), transcript_full.json
$PY scripts/detect_camera.py          # as soon as ingest.done exists -> LOOK at detect_camera.png
$PY scripts/gaze.py &  $PY scripts/zoomscan.py &              # both read the proxy + camera window, 8 parallel slices each
```
`ingest.py` writes:
- `clean48.wav`, `clean16.wav` and `rms10ms.npy`, then the marker `ingest_audio.done`.
- `proxy1080_10.mp4` and `thumbs/`, then the marker `ingest.done`.

If a clean-audio file exists, ingest cross-correlates it against the camera track (16 kHz mono) and saves `sync` to `project.json`: the offset and the peak. It then writes the clean track already shifted onto video time. If not, it records that the embedded channels line up at zero lag.
- **`detect_camera.py`:**
  - Sets `camera.mode`: `full` means the frame is the camera; `pip` means a webcam window inside a screen recording.
  - Sets `camera.window` and `camera.safe`, which is the window inset past its border and rounded corners.
  - Always look at `detect_camera.png`. The red box is the window; the green box is the safe area. Fix `project.json` by hand if it's wrong.
- **`detect_camera.py` WARNING:** it lists sample times whose face sits elsewhere (the webcam moves for a stretch, or a full-frame shot). Keep camera runs out of those stretches.
- **`gaze.py`:**
  - Prints two head-pose clusters: on-lens vs reading. The on-lens one is NOT always the frontal one: with the webcam beside the screen, looking at the lens is the turned cluster. Nor is it always the turned one (Harness Engineering: the frontal cluster was the lens, the slides were to his left). Calibrate on frames of known moments (a to-camera sign-off, a line read off a slide) with `eyesheet.py --window`.
  - In `pip` mode, it also lists stretches where a finished edit cuts to a full-frame camera shot. Mark lines taken from those with `"cam": "fullframe"` (the sharpest camera footage there is: prefer it for full cam), after looking at their frames: the long-form's keyword pops can be burned in there (zoomscan sees framing, not text).
  - It runs `GAZE_WORKERS` (8) slices of the proxy in parallel, each with its own landmarker warmed up on the second before its slice. If `detect_camera.py` got the window wrong, fix `project.json` and re-run `gaze.py` (under a minute).
- **`zoomscan.py`:** lists punch-ins and framing jumps baked into the source. Keep every camera run clear of them. Also sliced (`ZOOM_WORKERS`, 8), with identical rows to a sequential pass. Its "tracking lost" lists transitions that warp the webcam (a "bounce" for ~0.7 s): a line that starts inside one opens as a short full-visual cutaway (1.35 s worked) and switches to the camera at a later word.

### 1b. Finished edit with sound under the voice (only if needed)
If the source is a finished edit whose audio has music, a riser or SFX under lines you may keep, rebuild the clean audio from a clean voice stem (e.g. the long-form edit's dialogue track; a davinci-resolve-pro-edit run keeps `voice48.wav`). Do this before `cut.sh`. The transcript doesn't need re-running.
```bash
# project.json -> "clean_stem": {"voice": "<stem.wav>"}
$PY scripts/clean_from_stem.py --scan        # piecewise sync map (trims found automatically) + stretches the stem lacks
$PY scripts/clean_from_stem.py --suspects    # where the export has extra low-band sound: risers, pops, whooshes, music bass
# project.json -> "clean_stem.patches": [[t0, t1, "why"], ...]   kept lines inside music/SFX spans; boundaries in quiet gaps
$PY scripts/clean_from_stem.py --build       # clean48/clean16/rms10ms rebuilt, export audio kept as export48.wav
```
- **What gets patched:** only the patch windows take the stem. It is EQ-, compression- and level-matched to the export, so patched and unpatched lines sound the same. Everything else stays the export's own (processed) voice. A long-form with SFX all through the talk gets one patch [0, END], with `fit_exclude` windows over any music for the EQ / compression fit.
- **Never patch** a stretch the stem lacks, e.g. a call's far-end voice. `--scan` lists it as weak correlation.
- **The hook:** treat it as suspect even when `--suspects` is quiet. A music bed far under the voice doesn't show in the low band.

### 1c. Finished long-form edit made with davinci-resolve-pro-edit (optional)
Reuse that run instead of redoing its work. `setup.sh` already ran `import_longform.py --auto` and printed a `long-form:` line: the run was imported, only its `pro-edit-media/` report and publishing copy were found (edited on another machine), or nothing was found and the shorts are made standalone (the default path: research subagent, graphics from the source video). By hand:
```bash
$PY scripts/import_longform.py                 # finds its work folder (%LOCALAPPDATA%/video-pro-edit/<project>__<timeline>) by the recordings it used; or pass the path
$PY scripts/import_longform.py --at 545.2      # final-video time -> raw recording + time, with an ffmpeg still command (for the graphics brief)
$PY scripts/import_longform.py --range 545 552 # the raw pieces under a final-video stretch
```
- **`longform_program.json`:** the final video's time mapped to the RAW recordings (file, source frames). Graphics grab clean, unzoomed screen footage from the raw files (never the finished render, which carries the long-form's zooms, pops and cards). The raw files still show the webcam PiP: crop it away.
- **`captures/`** (with `index.json` and the fact check `facts.json`) and **`longform_assets/`** (logos, avatars and thumbnails it cut out): reuse them. The research subagent only checks claims they don't cover.
- **`clean_stem.voice`** = its `voice48.wav` (and `clean_audio` back to null if setup paired a copy of the stem); then §1b. Its `report.md` (Audio section) gives the hook-music window for `clean_stem.fit_exclude`.
- **`project.json` `longform`:** the paths of its report and `PUBLISH.md`. The full video's title for the CTA lines is the one it went LIVE with (spec 8b).

**No work folder, but the raw recordings are next to the video** (the long-form was edited on another machine or cleaned up; `setup.sh`'s `long-form:` line names the other recordings it found). Rebuild what the work folder would have given, after `analyze.sh`:
```bash
$PY scripts/build_raw_map.py                 # the recordings next to the video; or name them: build_raw_map.py 1.mkv 2.mkv ...
$PY scripts/clean_from_stem.py --scan        # the stem is on the export's own timeline: offset ~0 wherever it matched
```
- **`build_raw_map.py`** matches every 0.5 s of the export's audio against all the raw tracks (GPU FFT cross-correlation; 25 s for a 25 min export against an hour of raw). It writes `longform_program.json` (so `import_longform.py --at`, `rawsheet.py` and the graphics brief work as after a real import), `raw/stem48.wav` (the raw mic at its final-video time) and `clean_stem.voice`.
- **Patch only the voiced stretches you keep.** A raw recording that caught game or demo audio through the speakers also matches the export's montage or playthrough, so `--scan` reports sync there too. Set `clean_stem.sync` and `clean_stem.patches` by hand to the talk (e.g. `[[0, 42.2, 0], [114.3, 928, 0]]`), with boundaries in quiet gaps. Set `fit_exclude` on any patch with music under the voice (an intro over gameplay). Stretches outside the patches keep the export's audio; a line of the game's own dialogue can come from there.
- `--build`, then check the EQ match it prints (Last Call: within 0.6 dB per band).

Meanwhile, spawn a research subagent (after §1c: only for claims `captures/facts.json` doesn't cover). It fact-checks every figure the speaker says against 2+ sources. It also captures source pages, logos and pricing tables as 2x PNGs into `W/captures/` using a local Playwright, and writes `captures/facts.json`. Use Playwright's new headless mode (`channel: 'chromium'`: OpenAI's pages refuse plain headless Chromium), and capture US prices (pricing pages localise by country; log it in the report).

### 1d. Raw WEBCAM + DESKTOP pairs (no finished edit)
Join the webcam files into one master (concat demuxer, stream copy, then rebuild the audio sample-exactly from each file as ALAC and
check frame md5s around every join); measure each desktop file's lag against its webcam (cross-correlation, 80-180 ms on OBS) and
keep `rawmap.json` (master time -> desktop file + time). Write it as `longform_program.json` too, so `rawsheet.py` and
`import_longform.py --at` work. The camera is `mode: full`; the desktop recordings are the B-roll source.
`$CW` = the CrisperWhisper env's Python (`~/.venvs/crisperwhisper` or `VEDIT_VENV`).

## 2. Plan
1. Read `transcript_full.json`, the gaze runs and the zoom events, then pick the lines for each short.
2. Look at eye crops before committing a line to a camera layout:
   ```bash
   $PY scripts/eyesheet.py --window 122.4,127.0 --step 0.2
   ```
   Use `--step 0.1` around a head turn. Its crops show the whole face small. Before you lock the layouts, look at full-resolution eye crops of every candidate camera line. This matters most when the webcam sits just above the screen, where reading shows only as a lowered gaze:
   ```bash
   $PY scripts/eyecrop.py e_L4 347.4:354.0:0.3   # -> chk/e_L4.png, tight crops round the eyes at ~0.75x
   ```
3. Write `shorts.json`, using `SKILL/examples/harness-engineering/shorts.json` as the model (`plan_example_shorts.json` is a smaller one). Per short:
   - `title` and `cover` (one or two lines). The outro card is "Watch the full video" by default (`cta_mode: 'full_video'`, optional `cta_text`); `cta_mode: 'comment'` + `cta_keyword` only on request
   - `highlights`: meaningful caption words or phrases, longest first
   - no `music` key: the shorts have no music (Leon, 2026-12-08). Only for a short he asks music for: `"music": {"on": true, "file": "<the track he supplies>"}` (optional `file_offset`; without a file, the synthesized bed)
   - `lines`
4. Give each line:
   - `id`
   - `a` and `b`: the source start times of its first and last word, from the transcript
   - `layout`: `split`, `fc` or `fv`
   - optional `cam: "fullframe"`
   - `text`, which is the exact words and is used for alignment
   - `switches`: `[{"t": <source s near a word>, "layout": ...}]`, to hide or show the camera at a word boundary. Take `t` from the ALIGNED word (`line_align.json`, span `fi..li`), never the full transcript: its word starts run 0.15-0.4 s early, and a switch snapped a word early ("6.7 | %")
   - optional `on`: the line's start in source seconds, overriding the RMS onset search (to start after a mouth click, or in a clean silence before a remnant of the previous word)
   - `cta: true` on the outro line (the last line; the card sits on its run)
   - optional `echo: true` on a line with a room echo (an AI voice on a call through speakers): align_lines collapses the phrases the ASR hears twice. Never on a stutter.

   Write `text` exactly as it should read on screen: captions take it word for word whenever its word count matches the aligned span (casing, numbers as said, misheard words fixed). A two-word term the ASR keeps apart ("consumer grade", "open weight") is written the same way in `text`. Names the recogniser mishears for this speaker ("Sonnet" as "Sonic", "Claude" as "cloud") go in `project.json` -> `asr_fixes` (values may be several words, aligned one by one).

Rules for choosing layouts are in `editing-spec.md` sections 3–4. The hook is a split, the outro is full cam, no run runs past about 8 s, and no two runs in a row share a layout.

## 3. Cut
```bash
bash scripts/cut.sh s1               # align_lines -> cut2 -> verify_voice + eyesheet (in parallel); prints the runs, the proof and the sheet name
```
What it runs:
```bash
$PY scripts/align_lines.py           # silence-bounded re-transcription (4 parallel CUDA workers) + wav2vec2 forced alignment on the GPU -> line_align.json
$PY scripts/cut2.py                  # whole words, his pauses, ~0.30 s after a sentence / 0.22 s after a clause -> <sk>/voice.wav, cut.json (runs + words)
$CW scripts/listen.py check s1 &     # CrisperWhisper on every line of voice.wav: each LOOK line is fixed or explained
$PY scripts/verify_voice.py s1 &     # loudness, peak, holes over 450 ms
$PY scripts/eyesheet.py s1 &         # 8 eye crops per line -> s1_eyes.png (LOOK at it); the stills are grabbed by 12 parallel ffmpeg seeks and cached in eyes/
```
- **Switch points:** a switch snaps to the nearest aligned word start. To place one precisely, check `cut.json` → `lines[].words` and the RMS dips.
- **Missing word:** if the recogniser drops a word, add it by hand at the end of `align_lines.py`. There's a commented example there.
- **A last word missing from the proof** ("Last Call" without "98", "realistic" without "look"): the line's window ends at the first 120 ms of silence after `b + 0.25`. The full transcript's word starts run up to 0.4 s early, so a word after a short pause falls outside the window. Set `b` about 0.4 s later and re-cut.
- **A previous word kept at the start** ("Now, Claude cannot..."): when the window's transcript lacks the short word before the line, the onset search has no previous word and keeps it. Hand-fix it in `align_lines.py`: insert that word (its RMS start and end) before `fi`, so the onset is cut in the dip between the two words, or set the line's `on`. The same fix works for a line whose window starts inside the previous line's last word (heard as a stray "Hey"); a line right after continuous speech can also get its first word aligned 0.9 s early (it repeated "66%"): find the real pause in `rms10ms.npy` and start the line there.
- **Re-running:** `cut2.py` takes seconds, so iterate freely.

## 4. Fan out
**Graphics (a few long-lived agents):** copy `SKILL/examples/GFX_BRIEF_template.md` to `GFX_BRIEF.md` and fill it in like `SKILL/examples/harness-engineering/GFX_BRIEF.md` (paths, where to grab footage, webcam window, regions never to show, baked zooms/titles/censor, the fact-check numbers). When the video builds something, point the brief at that project's own folder: its real pages, docs and debug sheets are the richest source. Paste `$PY scripts/brief_runs.py` (every split / fv run with its words at run-relative times) under its Compositions heading and add one idea per composition. Then start 2-4 long-lived agents, one per 1-2 shorts, grouped by kind (real sources and footage / concept diagrams / one continuous world), each with a tag (`a`, `b`, `c`…). Never one agent per few compositions (Leon); the reference run used 3 agents for 31 compositions, about an hour each in parallel. Each tag owns `scripts/prep_assets_<tag>.py`, `gfx/asset_dims_<tag>.json` (all `asset_dims*.json` are merged) and `scripts/gfx_<tag>.py`, built with `build_gfx.py <tag>` (no tag = every `gfx_*.py`). For one short done by one agent, the single-file form below still works:
1. Write `scripts/prep_assets.py`, modelled on `SKILL/examples/prep_assets.py`. It copies captures into `gfx/assets/`, cuts still crops and synced footage clips (`synced()` follows the edit map), and writes `gfx/asset_dims.json`.
2. Give one long-lived agent the whole short (never one per composition):
   - the run's brief, from `cut.json` runs plus the plan
   - `references/graphics.md`
   - `SKILL/examples/gfx_s1.py`
3. Each subagent writes its part of `scripts/gfx_<sk>.py`, with the `thumb` windows of each composition's eye-catching still moments (graphics.md), builds it, renders a 10 fps draft, checks a contact sheet, fixes, then renders at full quality:
   ```bash
   $PY scripts/build_gfx.py s1                 # -> gfx/<r>.html, gfx/sfx_events.json, gfx/thumbs.json (thumb windows clipped to where nothing moves)
   bash scripts/render_draft.sh s1_r0 s1_r3    # 10 fps draft + contact sheet in one call -> gfx/draft/<r>.mp4, chk/<r>_sheet.png (LOOK)
   bash scripts/render_full.sh s1_r0 s1_r3     # 240 fps + motion blur (lossless PNG frames) -> tmix -> gfx/out60/<r>.mp4
   ```
   `render_full.sh` takes any number of compositions and throttles itself machine-wide: at most `RENDER_SLOTS` (3) renders at once, `HF_WORKERS` (8) Chrome browsers each, so every subagent can call it freely. An 8 s composition (1,949 frames at 240 fps) takes about 45 s alone (it was 168 s). It prints `done <r> <duration> (<frames> frames ...)` per composition; a `FAILED` line names the log.
   The old form still works for one-offs: `(cd gfx && npx --yes hyperframes render -c s1_r0.html --fps 10 --quality draft --video-frame-format png --workers 4 --output draft/s1_r0.mp4)` then `$PY scripts/draftsheet.py s1_r0 8`.

**Music:** none (Leon, 2026-12-08). Only a short with `"music": {"on": true, ...}` (on request) gets music: the track he supplies, else the synthesized bed, mixed by `audio.py`. Never an AI music model: none is installed, and none may be downloaded.

**At the same time, in the main agent:**
```bash
bash scripts/prep.sh s1 s2                   # cam clips (all runs at once, NVDEC) -> mattes (one GPU call, all shorts) -> captions/CTA events -> split frame checks
```
What it runs:
```bash
$PY scripts/cam_prep.py s1 s2                # frame-exact camera clips per camera run, 4 runs at a time -> <sk>/cam/r<i>.mkv + plan.json
# matte, split runs only (same frames as the card => frame-locked), ALL shorts in one GPU call:
$PY scripts/matte_rvm.py s1:0,3,5 s2:0,3 --jobs 4   # Robust Video Matting (ResNet-50, ONNX CUDA, recurrent state warmed on 45 frames), FFV1 output + r<i>_matte.json
# without the RVM model or CUDA: matte_gpu.py (u2net_human_seg + speaker-only cleanup), which itself falls back to
# `hyperframes remove-background` on the CPU (~0.8 s/frame). compose.py erodes only a u2net matte (its dark rim).
$PY scripts/compose.py s1 --events-only      # captions.json + events_extra.json (CTA pop/keys/click), nothing else: audio.py can run now
$PY scripts/compose.py s1 --runs 0,6 --preview 4.0,40.4     # one full-resolution frame per split run (+ frame 0) -> s1/preview/, chk/s1_splits.png (LOOK)
```
The split check needs the split runs' graphics in `gfx/out60/`; `prep.sh` skips it and says so when they aren't rendered yet, so run `prep.sh` again (or the preview line above) once they are.

## 5. Audio and composite
```bash
bash scripts/finish.sh s1 [NN slug]          # audio.py + every segment in parallel (cached) -> concat + thumbnail candidates -> verify_final -> ../edit/short-NN_<slug>/
```
What it runs:
```bash
$PY scripts/audio.py s1                      # library SFX (graphics events, highlight reveals, CTA, the hit on the join), riser, mix (no music) -> s1/stems/, s1/mix.wav, sfx_log.json
$PY scripts/compose.py s1 --segments --no-concat   # one process per run, all at once; skips runs whose inputs are unchanged; checks every segment's frame count
$PY scripts/thumbnail.py s1 &                # in the background: the gfx/thumbs.json moments as clean frames (no captions, CTA or cover),
                                             # one compose.py --preview --clean seek each, all at once (~3 s) -> s1/thumb/, chk/s1_thumbs.png
$PY scripts/compose.py s1 --concat           # -> s1/final_video.mp4 (stream-copied segments + AAC 48 kHz)
```
Run it only after every `render_full.sh` for the short has printed `done`. The old per-run form still works: `$PY scripts/compose.py s1 --runs 3 --seg-out s1/seg/run03.mp4`. When editing compose.py's drawing: PIL's `ImageDraw` replaces pixels, it doesn't blend (a translucent fill punched a see-through hole in the CTA field), so mix translucent fills to opaque first or `alpha_composite` a layer.

**Split geometry** (`s1/cam/split_geom.json`) comes from measurements. Delete the file to re-measure.
- **Webcam window:** one scale for the whole short, so the whole face (hair to chin) fits in the visible card, with the hair about 95 px above the edge. Blurred side strips fill in where needed.
- **16:9 camera:** exactly the spec's geometry, 1890×1063 at x −405, y 1008.

## 6. Verify and deliver
`finish.sh` already ran this and copied the deliverables when given `NN slug`:
```bash
$PY scripts/verify_final.py s1/final_video.mp4 chk/s1_final.png   # streams, loudness, 2 s contact sheet (parallel grabs) -> LOOK
```
Otherwise copy `final_video.mp4` to `../edit/short-NN_<slug>/final.mp4`, and `s1/stems/` to `stems/`.

**Thumbnail** (`editing-spec.md` 8c): LOOK at `chk/s1_thumbs.png`. It shows each candidate at full and Shorts-feed size, with Instagram's 4:5 crop marked, plus its sharpness and whether the mouth is between words. Then:
```bash
$PY scripts/thumbnail.py s1 --pick 40.95 01 half-the-price   # -> s1/thumbnail.jpg (1080x1920, <2 MB) + thumbnail.json -> ../edit/short-01_<slug>/thumbnail.jpg
$PY scripts/thumbnail.py s1 12.4,33.1                        # only if no candidate is strong: these moments too (the marked ones are re-rendered with them)
```

Write `report.md` (`editing-spec.md` section 8) and update `../edit/PUBLISH.md` (section 8b: the thumbnail, then YouTube Shorts, TikTok and Instagram Reels copy). With several shorts, write them by script like `SKILL/examples/harness-engineering/make_reports.py` and `make_publish.py`: every number from the data, the judgement written per short after looking at every sheet. Then:
```bash
$PY scripts/check_publish.py      # ../edit/PUBLISH.md against spec 8b: must print "PUBLISH.md OK"
```
The CTA lines use the full video's LIVE title: `curl -s "https://www.youtube.com/oembed?url=<watch URL>&format=json"`.

`$PY scripts/report_data.py s1` prints the report's numbers in one go:
- lines with source ranges, runs and END;
- every SFX event with its absolute time and level, and the riser;
- the split geometry, the file facts, and the integrated loudness and true peak of `final_video.mp4`;
- the picked thumbnail and the candidates it beat.

## 6b. The fresh-eyes QC review (before every delivery)
Spawn a NEW general-purpose agent with no history of the edit: it gets the tools and the rules, not the editor's opinions. It reviews by MEASUREMENT (an agent can't watch video), runs the scans, looks only where they point, and never changes anything. Give it `W`, the shorts, `editing-spec.md`, SKILL.md's "Things that are easy to get wrong", Leon's notes from earlier rounds, and what is intentional (the J-cut caption lead, the white capture frames, a finished edit's blurs).
```bash
$PY scripts/review/qc.py s1 s2 s3 s4 [--out review]   # ~1 min for four shorts -> review/<sk>/qc.txt (read first), qc.json, edges_N.png, picture.png, audio_N.png, sfx.png
$PY scripts/review/cuts.py s1                                        # every cut and take join, 9 frames each -> chk/s1_cuts.png: look at all of it
$PY scripts/review/qc_look.py frames <sk>/final_video.mp4 out.png 3.217 --around 2 [--crop x,y,w,h]   # frames / full-res crops at short times
$PY scripts/review/qc_look.py audio <sk>/stems/voice.wav out.png 17.68 --words <sk>                  # waveform + spectrogram, words and joins
$PY scripts/review/qc_look.py recheck <sk>/stems/voice.wav 24.8:27.0                                 # CrisperWhisper on that window ALONE
```
`qc.py` reads `cut.json`; a final rendered from an earlier cut (its frame count differs from END) needs `--cut <that cut>`, or every time is off. Its checks and thresholds (tuned on the four Ollama + Qwen 4 shorts: 7 flags, 3 real defects, 3 minor or taste, 1 accent mis-hearing; 28 leads dismissed with their reason):
- **File:** 1080x1920 at 60 fps, frames = END, AAC 48 kHz stereo, -14 LUFS / true peak <= -1, final audio vs `mix.wav` lag 0, no music stem unless the plan turned music on.
- **Plan:** runs <= 8.2 s, layouts never repeat back to back, all three used, hook split, outro full cam.
- **Picture** (per-frame luma, NVDEC at 144x256): a hard cut INTO a bright frame (+60 to a mean >= 130: eye strain, graphics.md's brightness rule); white runs (>= 200 for 0.5 s); 1-2 frame flashes; a POP at a cut (the last frame before it or the first after it jumps 3x the motion around it: it found an Ollama short's hook ending on one camera frame from another moment); singles inside full visuals only (the camera's frame cadence made false ones); frame 1 must have lost the cover.
- **Voice:** clicks in `stems/voice.wav` ALONE, so an SFX key can't pass for a mouth click: >3 kHz 2 ms energy 30 dB over a 0.3 s median and <= 8 ms wide (wider is sibilance); a narrow burst at a plosive's edge under +40 dB is its release. Digital silence only where the cut made it (a gated voice chain's own pauses are by design), and under 40 ms in room tone below -60 dBFS it's masked by the next word.
- **Edges, against the SOURCE:** a word's hiss (>4 kHz, contiguous with the word) of which the tail fade keeps under half (it caught "itself" with its "f" cut 60 ms short into the next line, which the RMS tail rule passed); a line whose audio starts with sound as loud as the word just before it, or in connected speech before the dip ("Well,|Now"); a line ending mid-clause that the next line doesn't carry on.
- **Words:** a CrisperWhisper pass, line by line, diffed against the plan's words; double words and n-grams repeated across a join, unless the plan says them twice ("dash dash"); every lead re-transcribed ALONE, since whole-file passes invent doubles ("spot spot") and split numbers ("24GB"). Captions vs the plan, flashes under 0.1 s, frame 0 clean.
- **SFX:** every sound against the picture under it (fewer than 12 thumb pixels change: a sound over nothing; the faintest real landing, a thin outline drawing in, changed 22), samples per type, density, accent spacing.

Then it looks itself: every edge sheet (the cover, each run edge, the CTA and the last frame), a full-resolution crop of every capture and UI frame for privacy (spec section 5), every number about the short itself, and the second transcript read top to bottom as a stranger (the story test). It writes `review/findings.md`: must-fix / should-fix / taste, then the dismissed flags, each with a time, evidence (numbers and image paths) and a fix. Fix the must-fix and should-fix items (re-check each one first), `finish.sh`, then `qc.py` again on the new files and a frame-exact look at every fixed spot.

## 7. Edits
Change the smallest thing and re-run only what it touches. `finish.sh` re-renders only the segments whose inputs changed (it prints which), so after any of these the last step is always `bash scripts/finish.sh s1 NN slug`:
- **Captions, cover or CTA:** edit `shorts.json` (highlights, cover, `cta_text`), then `finish.sh`. Only the runs whose captions changed are re-rendered.
- **A caption word's text while graphics are rendering:** don't re-run `align_lines.py`, because re-transcription can move a word edge by a frame. Patch the `w` field in `cut.json` (and the line's `text` in `shorts.json`), then `compose.py <sk> --events-only` and `finish.sh`.
- **Camera framing (split):** delete `s1/cam/split_geom.json`, then `finish.sh` (the split segments re-render).
- **One graphic:** edit `gfx_<sk>.py`, rebuild, `render_full.sh` for that run, then `finish.sh` (that run's segment only).
- **Line timing or line choice:** edit `shorts.json`, then `cut.sh` (align_lines re-transcribes every line; it's fast), `prep.sh` (the camera clips and mattes of the runs that moved; mattes are cached per run file), re-render the graphics whose runs moved, then `finish.sh`.
- **SFX levels:** `finish.sh` (audio.py + concat, seconds; no segment is touched).
- **SFX levels and rules:** shorts.json `sfx_levels` (LU under the voice per type) and `sfx_rules` override `sfxlib.SHORTS_TARGET` / `SHORTS_RULES`; `audio.py` prints the short's sounds per minute and anything it did not play.
- **SFX:** the library lives in the skill (`assets/sfx`); `sfx_library.py --check` / `build` / `list`. Prefer other sounds per short with `"sfx_prefer": {"sting": ["hit_minimal"], "riser": ["cinematic_build"]}`; `"sting": false` drops the hit on the join; `"auto_sfx": false` drops the automatic highlight swishes and the hit.
- **Title, description or captions:** edit `PUBLISH.md` only.
- **Thumbnail:** `thumbnail.py s1 --pick <t> NN slug` with another candidate, or add moments first (`thumbnail.py s1 t1,t2`); nothing else re-renders. After a graphic changes, `finish.sh` re-renders the candidates by itself.
- **A revision (Leon's notes or the QC's):** re-check each must-fix before acting on it, then `qc.py` on every changed short and a frame-exact look at each fixed spot. Deliver with the list of visible changes per short with their times; when several shorts changed, also the reel: `$PY scripts/review/changes_reel.py ../edit/what-changed.mp4 --notes notes.json` (notes: `[{"file": "../edit/short-02_<slug>/final.mp4", "t0": 6.0, "t1": 7.2, "text": "short 02 0:06 - softer cut into the page"}]`).

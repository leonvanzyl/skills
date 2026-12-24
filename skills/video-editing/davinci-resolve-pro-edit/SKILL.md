---
name: davinci-resolve-pro-edit
description: Professionally edit a long-form YouTube recording (talking head, screencast, tutorial) in DaVinci Resolve end to end, with the create-video-shorts editing intelligence carried over to long form and assembled through the davinci-resolve MCP. Reuses or makes a clean foundation cut; gives the first 30-45 s a short-form hook (screen zooms with highlights, punch-ins, luxury-tech graphics with real source captures and motion blur, a split with a head pop-out, keyword pops, music that fades out after the hook, a riser); keeps the body moving with B-roll wherever the talk explains or cites something (zooms with highlights, real articles and pages with the cited line marked, explainer graphics, detailed lit and animated Three.js 3D scenes of hardware and places, logos, the speaker's own videos, community CTA cards, library SFX; no music); for separate webcam + desktop recordings, a moving, morphing webcam (full frame, side card, corner window, hidden) on eased transitions, placed by research-backed rules; builds a new Pro Edit timeline with every addition on its own track, plus chapters, an SRT and publishing copy, and delivers the finished upload-ready 4K file mastered for YouTube (-14 LUFS, true peak under -1 dBTP, mixed against the user's own voice chain and verified on the decoded file). Use it whenever the user wants a long-form video or Resolve timeline professionally edited, polished or finished, or given zooms, graphics, B-roll, highlights, sound design or a hook, even without naming a skill. Not for shorts or a clean cut alone.
---

# DaVinci Resolve Pro Edit

You are the editor of a long-form YouTube video. The recording already carries the video; your job is to make it
feel professionally edited: an irresistible hook, then a calm, clear body where the viewer always sees exactly what
is being talked about. Everything is decided from the transcript and the frames, rendered in code (ffmpeg, Python,
HyperFrames), and assembled in Resolve through the davinci-resolve MCP on a new timeline, one named track per kind
of addition, so the user can adjust or remove anything.

**The quality contract is `references/editing-spec.md`. Read all of it before planning.** It carries the shorts
spec over to long form: the same graphics style, camera language, fact checking and sound design, with the hook /
body split. The rules the user cares most about:
- **No music by default** (the user's house sound, editing-spec section 6): offer hook music, never assume it. When he asks,
  use a track he supplies or the synthesized bed (`music.py`), never an AI music model (none is installed; never download one).
  It plays under the hook only and fades out over 2-3 s right after it. Never under the body.
- **The body keeps showing**: a zoom with highlights, the real article or page, an explainer graphic, a logo or the speaker's own video about every 10-20 s (~80% of the runtime covered on theory), CTA cards and SFX on every visual event - energy from showing, not decoration (no music or keyword pops after the hook).
- **A section lower third at every new major talking point** (the user's rule, 2026-11-25): the broadcast bar with the
  section's short name only - never a "Chapter NN" label or subtitle - 0.2 s into each chapter after the intro, held
  3.2 s, derived from the plan's chapters. Sparingly: chapters at major-topic grain (~one a minute), never for
  sub-points (editing-spec.md section 3).
- **Nothing on the clean cut changes.** The pro edit is a duplicate of it with new tracks on top.
- **The deliverable is one file the user uploads as it is:** `$M/final/<YouTube title> v1.mp4` (named after the video's
  YouTube title - `scripts/final_name.py`; v2, v3... for later versions; the user's rule: "YouTube likes it when the file
  names match the title of the video"), the 4K
  picture with a master made outside Resolve's mixer from the user's own voice chain plus the pro edit's layers,
  measured on the decoded file (-14 LUFS, under -1 dBTP, in sync). Never leave loudness to "normalise in Deliver".
- **Every 4K export from Resolve uses its built-in "YouTube - 2160p" render preset** (the user's rule: 3840x2160 at
  the timeline frame rate, MP4, H.264 High, ~11 Mb/s at 4K60 - about 2 GB for 25 minutes). Load it by name
  (`project.LoadRenderPreset('YouTube - 2160p')`) and change only the range, folder and file name - never the codec
  or quality: a 97 Mb/s export (18 GB) took "an incredibly long time to upload".
- **The user's voice chain is part of their timeline.** Their EQ, voice isolation and dynamics live on the base
  timeline's tracks; a rebuilt timeline drops them, and the API can't see or copy them. Check it before any levelling.
- **Separate webcam + desktop recordings get the dynamic camera** (`references/dynamic-camera.md`): the webcam morphs
  between full frame, a side card, a corner window and hidden, on eased moves that start at cuts and sentence breaks,
  top-right by default, the corner following the content. The user approved it as the standard for separate
  recordings (abacus-test, 2026-11-01): "exactly the quality of editing that I expect going forward".
Where the user's request differs from the spec, the user wins.

First real project (Sonnet 5.5 vs Opus 5.5 vs Fable 5.1, 2026-09-30): an 11-minute clean cut, 4K60, OBS
recordings that switch between a full-frame camera and a screen with a webcam PiP. The test build in
`examples/` is what the scripts were proven on.

## Requirements

| What | Notes |
|---|---|
| DaVinci Resolve Studio + the `davinci-resolve` MCP server | Community server [samuelgursky/davinci-resolve-mcp](https://github.com/samuelgursky/davinci-resolve-mcp). Load its tools with ToolSearch query `davinci resolve` (it may still be connecting at session start). Studio is needed for external scripting; see `references/resolve-assembly.md`. |
| CrisperWhisper env (transcription) | The same env as davinci-resolve-video-edit: `~/.venvs/crisperwhisper` or `VEDIT_VENV`, model `nyralabs/CrisperWhisper2.0_large` in the Hugging Face cache. Never modified by this skill. |
| Render env | `~/.venvs/pro-edit` or `PRO_EDIT_VENV` (Python 3.11: numpy, scipy, soundfile, pyloudnorm, opencv, pillow, mediapipe, onnxruntime-gpu for the split matte). `setup.sh` creates it with uv and adds what an older env lacks. |
| ffmpeg, Node 22+, uv | ffmpeg with NVENC is used when present. HyperFrames runs through `npx --yes hyperframes`. |
| NVIDIA GPU | Recommended (transcription, NVENC, the split matte). Everything has a CPU fallback. |

Missing pieces: `references/setup-and-troubleshooting.md` (ask before the ~7 GB CrisperWhisper install).

## Conventions
Shell variables don't persist between Bash calls, so start each command with:
```bash
SKILL="<this skill's folder>"
VENV="${VEDIT_VENV:-$HOME/.venvs/crisperwhisper}"; CW="$VENV/Scripts/python.exe"; [ -e "$CW" ] || CW="$VENV/bin/python"
RV="${PRO_EDIT_VENV:-$HOME/.venvs/pro-edit}"; PY="$RV/Scripts/python.exe"; [ -e "$PY" ] || PY="$RV/bin/python"
W="${PRO_EDIT_WORK_ROOT:-${LOCALAPPDATA:-$HOME/.cache}/video-pro-edit}/<project>__<timeline>"   # short, no spaces
M="<folder of the source media>/pro-edit-media"     # renders Resolve links to: next to the sources, never under AppData
```
Every script runs with `W` as the working directory (`cd "$W"`). `W` holds caches and intermediates; `M` holds the
finished media, `captions.srt`, `PUBLISH.md`, `report.md`, `final/` (the file to upload) and `_deliver/` (what Resolve
renders for the master; deletable after delivery).

## Workflow
Commands for every step are in `references/pipeline.md`.

1. **Connect and choose the timeline** (read-only). `project_manager get_current`, `timeline get_current`,
   `timeline list`. Default target = the current timeline. If a "<name> - Clean Cut vN" exists for it, that is the
   base; if the current timeline is raw, make the foundation cut first (`references/foundation-cut.md`).
   If the media bin holds separate DESKTOP and WEBCAM files instead of one composited recording, read
   `references/separate-sources.md` and `references/dynamic-camera.md` first. If `resolve_control get_version` reports an MCP update, mention it once.
2. **Set up and map the programme** (~5-10 min, mostly background). `setup.sh "$W" "$M"`, then on the clean cut:
   `probe_timeline_structure` -> `vedit.py prepare` + `transcribe` (CrisperWhisper, hotwords as in the foundation
   cut) -> `program.py` (every V1 item and word on programme time, the voice as it plays) -> `scenes.py` (camera vs
   screen, the PiP window per file) -> `pip_items.py` (the PiP corner per V1 item: OBS scenes can move the webcam
   inside one file). LOOK at `scenes.png`. Read `transcript.txt` like a paper edit. `patch_flash.py scan` lists
   items that end or start on a flash of another window - cover each with a `fix` beat (`patch_flash.py <id> ...`).
3. **Research, in parallel** (one long-lived subagent): fact-check every figure against 2+ sources; capture the pages the speaker
   cites but the recording doesn't show, official logos, pricing and docs as 2x PNGs into `W/captures/`.
4. **Plan once** into `W/edit_plan.json` (`examples/edit_plan_example.json`): hook_end, music style and mood,
   the beats (zoom, punch, gfx, words, cta) with word-cued times, chapters, caption fixes, the publishing copy.
   Anything private on screen (a message with fees or contact details, an account number) gets a `censor` beat.
   Anything a sponsor rule forbids - OTHER vendors' competing products (their UI, logos, services), never the video's own
   subject or its built-in features - is scanned for across the WHOLE programme now, with the censor scan, and planned as
   cover or patch beats before anything renders. If a rule could be read as reaching the subject's own features ("no voice
   tools" vs Claude Code's built-in dictation in a Claude Code course), ask the user first.
   Use `look.py` to see the programme at any time with a source-pixel grid, and `--zoom k,fx,fy` to frame a zoom
   clear of the webcam. Check the plan against the spec's density rules before rendering anything.
5. **Render, fanning out:**
   - censor beats first: `censor.py track` (zooms inside the beat bake the blur in from it), `scan` the whole
     programme for the same words, check `preview` frames, then `render`;
   - zooms, keyword pops, CTA cards and the audio: preview a few zoom frames first (`zoom.py --preview`, seconds),
     then `bash scripts/render_beats.sh` in the background renders every zoom / words / cta beat of the plan in
     parallel (one process per beat) and runs `audio.py` after them - then listen to the hook in `mix_preview.wav`;
   - graphics: one or two LONG-LIVED subagents (the user's preference - many small agents burn tokens), each owning
     half of the gfx beats with a written brief (beats, cue words with times, assets, PiP rules), following
     `references/graphics.md`, `examples/gfx_example.py` and the reference edit in `examples/harness-engineering/`
     (its README indexes the explainers to copy: the software-factory swarm, concept diagrams built word by word,
     real sources with the cited line highlighted). 3D beats (hardware, a desk setup, a room, a place) are Three.js
     scenes on the kit in `assets/gfx/k3d/` (graphics.md "3D scenes", `references/3d-kit.md`, `examples/3d/`); with
     many of them, split the agents by subject (the kit and its world / the hardware / the characters and places);
     render_gfx.sh runs `check3d` first and gives a 3D page the whole machine (one 3D render at a time, automatically):
     assets -> `build_gfx.py` -> `render_gfx.sh draft` -> `draftsheet.py` (LOOK, fix) -> `render_gfx.sh full`
     (lossless PNG capture, one Chrome per worker, throttled machine-wide so any number of subagents can call it)
     -> `compose.py` (split beats: `--matte` first - Robust Video Matting on the GPU, u2net as the fallback; several
     beats with `--jobs`).
   Check every render: previews and sheets before full renders, one full-resolution frame of every split
   (`compose.py <id> --preview t` seeks straight to it).
6. **Assemble in Resolve** (`references/resolve-assembly.md`): duplicate the clean cut as
   "<base> - Pro Edit vN", count its tracks, `place.py plan`, add and name the PE tracks, import `M` into a bin,
   `place.py ids`, one `append_to_timeline`, punch-ins with `bulk_set_item_properties`, markers, save. Then
   `place.py verify` against a fresh structure probe, and check frames from a 1080p review render (pipeline.md
   section 7; `timeline_frame capture` once hung for 30 minutes). If the pro edit could NOT be a straight duplicate
   (a restructured cut rebuilt from source ranges), run the voice-chain check now (pipeline.md 9a): when the user's
   timeline is PROCESSED and the new one RAW, stop and ask them to copy their voice effects onto its A1 first.
7. **Master and deliver** (pipeline.md section 9, ~15-20 min, mostly Resolve rendering): the voice-chain check;
   in Resolve `rs_items.py`, `rs_stem.py` (the user's own tracks through their chain, then the mix as Resolve plays
   it) and `rs_picture.py` (the 4K picture); `master.py layers` (the PE tracks from their files), `fit` (what
   Resolve's mix really does - flags faders, automation and bus effects the master leaves out), `build` (premix at
   the designed balance -> true-peak limiter -> -14.0 LUFS; every SFX audited against its target) and `deliver`
   (sync check, mux with the picture copied, measure the decoded file, dip any AAC overshoot, re-measure). The
   result is `$M/final/<YouTube title> vN.mp4` (`final_name.py`: the plan's publish.title, Windows-safe, + the version) -
   the file the user uploads. Write the title into the plan before delivering; the captions and transcript in `final/`
   carry the same title ("<title> - captions.srt").
   **Separate recordings: the dynamic camera is the final picture** (pipeline.md section 11, ~40 min, mostly a
   background render): `rs_content.py` (the content layer + the track map) -> `dyncam.py cfg` -> `dyncam_plan.py busy`,
   `targets`, `draft` -> edit the plan with judgment (CARD moments, FULL reactions) -> `check` -> look at `--strip`s
   of the moves -> `dyncam.py --jobs 8` -> `dyncam_qc.py flash` -> `rs_layout.py` ("<Pro Edit> - Dynamic Camera") ->
   `rs_picture.py` -> `master.py deliver` -> `dyncam_qc.py flash` + `sync` on the final. Deliver that file.
   **Before the user sees ANY version: the fresh-eyes QC review** (`references/qc-review.md`). A NEW agent reviews the
   final file by measurement:
   - a second transcription on the GPU, a click scan of the voice stem and the SFX separately;
   - a per-frame luma scan for jumps, white runs and one-frame pops, and the ghost audit;
   - check3d, and contact sheets at every graphic edge and 3D shot.
   It takes ~30 min per 20 min of video. Fix its must-fix and should-fix items, re-check, then deliver. On the Ollama guide
   it found 6 must-fix defects both of us had missed.
8. **Publish and report:** research the tags with `keyword_research.py` and write the plan's `publish` block:
   `sponsor`, `description`, `links`, `chapters` (the main talking points only) and `tags`. Then run `publish.py`,
   which writes `captions.srt` and `PUBLISH.md` with the title, the description and the tags. The description runs
   sponsor CTA -> SEO description -> Agentic Labs -> free community -> the video's links -> chapters (editing-spec
   section 7). Then write `report.md` (spec section 9) with the final file's numbers. Tell the user: the final file's path and its
   measured loudness, true peak and resolution; the timeline name, what was added and where; anything `fit`
   flagged; the archived duplicates the MCP made and `$M/_deliver` (safe to delete - never delete them yourself).
9. **Edits are incremental:** change the plan, re-render only the touched beats, re-import those files and replace
   their clips (`references/pipeline.md` section 8); many swaps at once go through one `script_plugin run_inline`.
   With the separate camera layer, rebuild only the CHANGED SECTIONS (pipeline.md 8b):
   - `changed_ranges.py snapshot` before the edit, `diff` after;
   - content ranges, camera chunks with `--content-patches`, start the unaffected chunks while graphics still render;
   - reuse or splice the voice stem, then `stem_repairs.py`;
   - single-clip swaps (delete + append at the same frame).
   Every revision ships with the QC review and a "what changed" reel (`changes_reel.py`).
   A rebuilt audio layer goes on new tracks with `place_audio_swap.py`. After any change, run section 9 again so
   the final file matches the timeline.
   **What a video teaches goes straight into the rules, never into a log** (the user's rule, 2026-12-08: no "enormous and
   ever-growing" files). Once a round is approved, fold each lesson as a concise rule into the file where it belongs:
   - editing-spec.md / editorial-rules.md: what the edit and the cut should be;
   - graphics.md / 3d-kit.md: graphics craft;
   - pipeline.md / resolve-assembly.md / setup-and-troubleshooting.md: tools, Resolve and renders;
   - dynamic-camera.md / separate-sources.md: the webcam;
   - qc-review.md: a defect class the review must catch;
   - this file's "Things that are easy to get wrong": only the costliest.
   Extend an existing bullet rather than add one, give the reason in a clause, leave out the project story, and keep the files
   lean. Per-project detail stays in the project's work dir.
   The same goes for code: a work-dir tool you'd need again on the next project goes into `scripts/` (or `scripts/sep/`),
   generic, with the project's data in a json input and a usage header, proven by re-running it on the project that made
   it. Never copy tools between work dirs: agents re-made or hand-copied ~20 of them on every separate-recordings project.
10. **Clean up, only on the user's go-ahead** (pipeline.md section 10): a finished edit leaves tens of GB behind
   (last-call ~63 GB). After delivering, ask the user to tell you when the video is uploaded and it is safe to clean
   up - with the dry run's total (`cleanup.py "$M"`), and saying that the final file goes too and the Pro Edit
   timeline's added clips will show as offline. On their yes, `cleanup.py "$M" --delete` removes every work dir of
   the project and everything in `M` but `report.md`, `PUBLISH.md`, `captions.srt` and `retention_kit/` (for step 11).
   Never before they say so.
11. **After upload: the retention loop** (`references/retention-review.md`). About a week after the video is live, the user
   exports the Studio audience-retention zip. `yt-dlp -J --skip-download <url>` identifies the edit by its duration, and
   `retention.py <zip>` maps every 1 % of the curve onto the chapters, beats and transcript: the hook, the chapter table,
   spikes (chapter jumps), losses beyond the decay, the lead over similar videos, and edit coverage. Record the findings and
   candidate lessons in `references/retention-log.md`. Rules change only when a pattern repeats or the user adopts it.
   After cleanup, run it from `$M/retention_kit/<work dir>/` (cleanup.py keeps program / plan / camera plan / transcript).

## Things that are easy to get wrong
The biggest ones; the reference named in each holds the full rule:
- **Separate webcam + desktop files** (no composited OBS recording): follow `references/separate-sources.md`. Render
  every facecam bubble with `scripts/facecam.py` - a looped PNG layer without `-framerate` made the webcam play 2.4x
  fast and out of sync (abacus-test); the script checks speed and sync on every clip before it says ok.
- **The script on screen is never shown.** Find it by its window header or doc title (multi-scale template match;
  brightness fails). Separate recordings put the WEBCAM on V1 for every piece that touches it (separate-sources.md);
  composited ones cover it `fv`, without the webcam ("you should not show my webcam there at all").
- **Clipped word edges pass verify:** a word-final s / ce cut before its hiss (pause cuts too), a first word "verified" on
  a hallucinated start, a clause cut inside its falling intonation. Leon caught one in almost every review: measure
  every cut edge, then listen to the doubtful ones (the QC review checks them too).
- **Plan times come from the final map:** get the fact-check cuts in before handing out times, and re-read
  `transcript.txt` after every cut (a 3.2 s cut left every later time in the briefs and chapters late).
- **The dynamic camera's traps** (`references/dynamic-camera.md`, "Bugs"): a rounded mask that goes transparent below
  half a pixel of radius (the v2 "flicker"), crop and window interpolated apart (a squashed face), moves that straddle
  a webcam jump cut, blur samples reaching back before a key, key times written to 4 decimals (off the frame grid).
  All fixed in `dyncam.py`; `dyncam_qc.py` proves it on the layer and the final file. And when you check sync on a
  Resolve render, decode from frame 0: ffmpeg's input seek lands one frame early in Resolve's MP4s.
- **The webcam corner is a decision, not a habit:** top-right by default for screen demos (YouTube's controls,
  captions and watermark crowd the bottom; AI tools keep the prompt at the bottom), another corner only where the
  content needs it. Earlier edits defaulted to bottom-right without a reason, and the user asked why. The camera draft
  still hops corners on clutter (12-23 hops on busy demos): keep top-right unless a target is under the window.
- **Colour at the cut:** zoom renders work on the source's own YUV planes, so a frame at rest is bit-identical to
  V1. Never route footage through ffmpeg's default RGB conversion (bt601) - the cut into V2 would shift colour. Raw
  yuv piped INTO ffmpeg must carry the output's colour tags on the input (`media.yuv_encoder` does since skydive):
  untagged, it is read as bt601 and converted (Y -2.1). The RGB path (`media.encoder`) reads ~0.9 Y darker per
  generation: a hold or patch clip blinked darker on a still shot - measure a clip's first frame against what it covers.
- **Windows pipes:** raw 4K video through a Python-buffered pipe crawls; `media.py`'s unbuffered 64 MB pipes move
  it at GB/s. Never add `bufsize=` to a frame pipe (the shorts skill lost 48 ms a frame to a 100 MB buffer).
- **The user's timeline is not pristine:** duplicate it, never rebuild it; skip titles/transitions in the
  programme map; never plan a beat across a transition. A rebuild (only when a restructure forces it) drops their
  voice chain, track faders and clip volumes - say so up front and run the voice-chain check (pipeline.md 9a).
- **Resolve's mixer is not the master:** fader automation (green faders that snap back), a bus limiter that never
  reaches the render, the AI Audio Assistant and Deliver's loudness normalisation all broke the last-call mix. The
  master is built and measured outside it (section 9); `master.py fit` shows what Resolve's own mix does.
- **Frame the zoom around the webcam:** the PiP is held still; keep targets out of `look.py`'s red box. Check the
  PiP window itself on a full-res crop of a terminal or light frame: a consensus window 18-60 px too tall pasted a strip
  of screen under the webcam in every zoom. Match `pip_radius` (project.json) to its corners, and unify near-identical
  per-item windows when zoom.py warns that the window changes inside a beat.
- **Flat or low-detail 3D:** a place drawn as circles and rectangles looked "really crappy" (Hermes guide), and iso.py's
  flat dioramas were "way too trivial" with "terrible" shadows (Ollama guide). Every physical thing or place is a
  detailed, lit, animated Three.js scene on the kit (`assets/gfx/k3d/`, never Blender), with Clay people (the house
  style; never near-realistic faces) and `check3d` at 0 before any full render: nothing clips into a surface, nobody walks
  through furniture, arms never stretch or cross. Leon called it "a sort of level up". The user's rule: keep illustrations interesting. Also show a cited quote with its whole paragraph (never
  crop a line), put each logo on its own card, and audit every card for overflowing pills.
- **Doubled digits and ghosted clips in graphics:** the 4x render blends captures at 0.02n-0.005..+0.005, so an instant change
  must switch at 0.02n+0.010. Quantise counters/typing (`tq`); clips get a 10 ms ADVANCE, not a delay. The Ollama v3 review
  found 14 ghosted graphics; `ghost_audit.py` checks it (graphics.md "Timing on the output grid").
- **One-frame pops at zoom ends:** a zoom's t1 must be the cut frame, not the frame before (11 zooms on the Ollama guide).
- **A flash fix inside a censor span:** re-render the censor too. Its overlay bakes blurred original frames and painted the
  flash back over the fix.
- **Frame-by-frame patch renders** (hiding UI on the content layer): detect once in parallel and cache it, preview the hard
  frames (zoom moves, cuts, a graphic mid-span) first, render in parallel parts joined with `-c copy`, and QC every composited
  frame inside the render. Serial renders checked by spot checks cost the Claude Code crash course ~5 hours.
- **Private details on screen:** blur them with a censor beat on the topmost track, scan the whole programme for the
  same words, and keep the words themselves out of the report and the publishing copy.
- **Sound effects that wear thin:** level by loudness, not peak (at the same peak bells and scribbles sound 6-10 dB
  louder than a click). Fewer, lower, varied sounds: the house sound's plan keys (editing-spec section 6) override the
  engine baseline. SFX are levelled against the raw voice and `master.py build` sets the voice
  stem back to that reference, so the files' levels are what the viewer hears (`sfx_bus_lift` 0 by default now).
- **Resolve's API can't set clip volume or keyframes reliably:** levels are baked into the audio files, motion is
  rendered, punch-ins are static transforms.

## Files
- `scripts/`: the pipeline (copied into `W/scripts` by `setup.sh`; per-project values live in `W/project.json`).
  `vedit.py` (vendored from davinci-resolve-video-edit), `program.py`, `scenes.py`, `look.py`, `zoom.py`,
  `overlay.py`, `assets.py`, `build_gfx*.py`, `render_gfx.sh`, `draftsheet.py`, `compose.py`, `matte_rvm.py`
  (split mattes, RVM), `matte_gpu.py` (u2net fallback), `audio.py` + `sfxlib.py` (the royalty-free SFX library),
  `music.py` (synthesized beds, from create-video-shorts), `sfx_library.py`
  (builds the SFX library), `render_beats.sh`, `censor.py`, `pip_items.py`, `patch_flash.py`, `words.py` (word
  times in a window), `place.py`, `place_audio_swap.py` (a rebuilt audio layer onto new tracks), `publish.py` (captions
  + PUBLISH.md: title, description, tags), `keyword_research.py` (YouTube autocomplete keyword research for the tags
  and the SEO description), `still3d.cjs` (a 3D page at time t -> PNG, transparent on request: iteration stills and 3D stills for 2D beats),
  `changed_ranges.py` (section-based rebuilds: snapshot / diff -> changed ranges, chunks, voice ranges, ripple),
  `stem_splice.py` (ranged voice renders spliced at quiet seams), `stem_repairs.py` (clicks / chopped cut edges in the
  master), `changes_reel.py` (the "what changed" reel), `retention.py` (the post-upload retention review), `caption_post.py` (caption fixes across cue boundaries + lint),
  `fix_hold.py` (hold a good frame over a recording flash, censor baked), `text_behind.py` (a word behind the speaker on a
  full-frame camera shot: RVM matte, YUV composite, "PE Text Behind" via rs_layout.py; editing-spec section 3), `ghost_audit.py` / `ghost_sheet.py` (doubled
  digits and clip ghosts), `review/` (the QC review's scans: frame_scan, luma_report, click_scan, whisper_*, sheets,
  crop_frames, audio_sheet),
  `check3d.cjs` (every output frame of a 3D page: clipping, walking through, stretched arms; must print 0), `sheet3d.py`,
  `iso.py` (LEGACY isometric SVG dioramas; the look was rejected - use the Three.js kit),
  `final_name.py` (the final file named after the YouTube title + version),
  `master.py` (the YouTube master and the final file: chain / layers / fit / build / deliver), `rs_items.py`,
  `rs_stem.py`, `rs_picture.py` (run inside Resolve with `script_plugin run_inline`: the audio item list, stems
  rendered through the user's chain, the delivery picture with the user's "YouTube - 2160p" preset), `cleanup.py`
  (frees the project's disk space after the upload, on the user's go-ahead), `media.py`, `config.py`, `faces.py`,
  `facecam.py` (the rounded facecam bubble for separate webcam recordings, with a speed/sync check per clip),
  `dyncam.py` (the dynamic camera layer: cfg / preview / strip / render / patch), `dyncam_plan.py` (busy / targets /
  draft / tidy / check), `dyncam_qc.py` (flash frames; face speed and sync), `rs_content.py` and `rs_layout.py` (run inside
  Resolve: the content layer + track map; the dynamic timeline, a sponsor clip played from its own clip),
  `rs_import.py` / `rs_append.py` (inside Resolve: import a placement's files; one AppendToTimeline of rows, each checked),
  `early_text.py` (captions + transcript as soon as the cut exists), `fix_clip.py` (a fix clip from another moment of the
  take), `shift_src.py` (re-time the plan, notes and briefs after a recut through source frames).
- `scripts/sep/`: the separate-recordings clean cut and its rebuild (`references/separate-sources.md`, "The build"): sync,
  script detection, phrases, the listing, tighten and the edge repairs, the rows, the in-place build, the re-map.
- Shared, per machine (setup.sh): `~/.cache/pro-edit-models/rvm/` (matting).
- `assets/`: the 16:9 graphics engine + GSAP, Poppins, Instrument Serif, Figtree and Geist Mono, the face models, and
  `sfx/` - the royalty-free SFX library (54 sounds + `manifest.json` with sources and licences). Git holds the 27 CC0
  sounds; the 27 Mixkit ones may not be redistributed, so on a machine without them run
  `scripts/sfx_library.py build` (setup.sh does it; `references/setup-and-troubleshooting.md`, "Sound-effects library").
- `assets/gfx/k3d/`: the Three.js 3D kit (three r187, MIT; stage, materials, screens, props, a desk room, gaming PC, GPU,
  RAM, chips, Clay people (`people2.js`), the path planner (`nav.js`), contact helpers + checks (`contact.js`), office and
  restaurant places; API in `references/3d-kit.md`), and `assets/gfx/view3d.html` (dev viewer for any kit model or pose).
- `examples/`: `3d/` - a runnable 3D beat (module + scene + README), the real test plan, its graphics config and its report, `harness-engineering/` - the reference
  edit (plan, zoom specs, both graphics modules, the briefs) that set the quality bar - `dynamic-camera/`: the
  approved abacus v3 camera plan (every key with its reason) and its config - and `iso_restaurant.py` / `.png`: the
  legacy iso diorama (superseded by the Three.js kit; kept for its storytelling, not its look).
- `references/`: `editing-spec.md` (the contract), `pipeline.md` (commands), `resolve-assembly.md` (MCP calls and
  gotchas), `graphics.md` (engine API, 3D rules, shine and motion, output-grid timing, time-skips, brightness), `3d-kit.md`
  (the 3D kit's API), `qc-review.md` (the fresh-eyes review before every delivery: tools, thresholds, the reviewer's brief), `retention-review.md` + `retention-log.md` (the post-upload loop and
  what real audiences did), `foundation-cut.md` + `editorial-rules.md` (the clean cut),
  `separate-sources.md` (separate webcam + desktop recordings: sync, layout, facecam, the traps),
  `dynamic-camera.md` (the moving webcam for separate recordings: the rules, the pipeline, the plan, the bugs) and
  `pip-research.md` (the research behind it, with sources),
  `setup-and-troubleshooting.md`, and `design-system/` (the channel's "Leon YouTube" design system:
  readme, tokens, components, guidelines; bundled so the skill is self-contained, and implemented by the stage theme).

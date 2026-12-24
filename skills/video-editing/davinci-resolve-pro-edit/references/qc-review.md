# Fresh-eyes QC review (before every delivery to the user)

The user catches what a sampled contact sheet misses: a mouth click, a bad take, papers wobbling into a desk, people walking
through tables, a one-frame pop, a doubled digit. On the Ollama + Qwen 4 guide that cost three review rounds. Since v4 the edit
is reviewed by a NEW agent before the user sees it. The agent has no history with the edit; it gets the tools and the rules,
not the editor's opinions. It reviews by MEASUREMENT: an agent can't watch video, so scripts scan the whole file faster than
real time, and the reviewer only looks where they point. On v3 it found 6 must-fix items (one a false alarm) that both of us
had missed.

## Cost (measured: 20:53 of 4K50, RTX 5090)
| check | time |
|---|---|
| per-frame luma scan of all 62,650 frames (`review/frame_scan.py`, NVDEC to 160x90) | 81-131 s |
| second transcription of the whole master (faster-whisper large-v3 on the GPU) | ~2 min (95 s / 2 min of audio on the CPU) |
| click scan + transcript diff + clip re-checks | ~7 min |
| contact sheets at every beat edge + 3D shot, ~100-150 images, looked at | ~15-20 min |
| total | ~33 min (about 30 min per 20 min of video; most of it is the visual pass) |

GPU Whisper needs no install: the `~/.venvs/whisper` env ships nvidia-cublas/cudnn wheels, but ctranslate2 doesn't find them.
Before importing faster_whisper, add every `<venv>/Lib/site-packages/nvidia/*/bin` with `os.add_dll_directory(d)` and prepend it
to PATH (`review/whisper_words.py` does it).

## Tools (`scripts/review/`, copied to W/scripts/review by setup.sh; each has a usage header)
- `frame_scan.py <video> <out_dir>`: NVDEC decode to thumbnails + per-frame stats.
- `luma_report.py <scan_dir> edit_plan.json program.json <out.json>` reports:
  - JUMPS: frame-to-frame mean-luma steps of 60/255 or more, with the beats there;
  - WHITE runs: over 200/255 for more than 0.5 s;
  - isolated single-frame FLASHES / "singles": the test that found the zooms ending one frame before their cut.
- `click_scan.py`: HF (>3 kHz) 2 ms energy over a 0.3 s median, classed gap / word / word-hf. Also reports digital silence
  inside speech, level steps at cuts, and chopped cut edges (a word-final t/d release cut at full level).
- `audio_sheet.py`: spectrogram panels of the hits.
- `whisper_words.py` / `whisper_clips.py` / `whisper_diff.py`: a GPU large-v3 pass, plain + verbatim re-checks of short
  windows, and an aligned diff against program.json words (garbled takes, stutters, repeats across a cut, the SRT check).
- `sheets.py`: contact sheets at beat edges, of 3D beats, of zooms, and ad-hoc time sheets. `crop_frames.py`: full-res crops.
- `scripts/ghost_audit.py <files>`: doubled digits / clip ghosts from the 4x render's blend; a ghost frame sits exactly 1/3 or
  2/3 between its neighbours. `ghost_sheet.py` confirms the hits on crops.
- `scripts/check3d.cjs <id>`: 3D penetration / walk-through / arm / frame-edge / stage-coverage, run per 3D beat.

## Thresholds (tuned on the Ollama v3 review's dismissed flags)
- **Clicks:**
  - In a gap, flag width <= 6 ms, or an abrupt start with a broadband peak over -32 dBFS (the caught click was -11 dBFS).
  - 2-4 ms impulses inside voiced words are plosives, not clicks.
  - Breaths (50-100 ms broadband) are natural.
  - **Scan the voice STEM and the SFX layers separately:** a typing SFX key landing in a pause read as a mouth click on the
    master.
- **Digital silence in speech:** the user's chain gates every pause to -95..-115 dBFS, so silence between sentences is by
  design.
- **Level steps at cuts:** decays into the gate are fine. Flag only real waveform discontinuities.
- **Whisper "doubled words":** long-form artefacts. Re-transcribe the window alone before believing one.
- **Transcript diff:** most spans are normalisation or the caption_fixes' known mis-hearings. Flag what the captions don't
  already fix.
- **White pages:** paper cards are house style. Flag a large white surface for eye strain, and hard-cuts into white.

## The reviewer's brief (spawn a NEW general-purpose agent; adapt the paths)
Give it:
- the final file path, the master wav, and W with program.json / transcript.txt / edit_plan.json / dyncam_plan.json /
  captions.srt;
- the rules: editing-spec.md, graphics.md, and SKILL.md's "Things that are easy to get wrong";
- the user's own notes from the earlier rounds of this edit, as examples of the defect classes;
- the tools above, and the list of what is intentional (no music in the body, censor blurs, the webcam's planned corners,
  paper cards).

Have it run every check (the second half are the classes the user caught himself in earlier rounds):
- audio clicks;
- takes and words: the diff plus READING the transcript as an editor for unfinished, restarted or repeated sentences;
- brightness jumps and white runs;
- isolated single frames;
- contact sheets of every gfx/zoom/cta/words beat edge (0.3 s before, its first and last 0.5 s, 0.3 s after) and 6-8
  frames across every 3D beat;
- ghost audit on every graphic with counters/typing/clips;
- hidden time-jumps: cuts where the source jumps forward more than 20 s during a wait, as designed time-skip candidates;
- word edges at every cut, pause cuts too: a word-final s / ce whose hiss (> -60 dBFS above 4 kHz) runs into the cut, a
  first word clipped ("In this video" lost "In"), a clause cut in its falling intonation, a body chapter starting with no
  breath before it (under ~0.3 s: "the next chapter slammed in");
- graphics layout: `audit_gfx.cjs audit` over every gfx beat (text outside its card, text over text), a still of each hit;
- marks: each covers the whole thing named (every line, the whole button), stays on its text while it moves
  (`mark_track.py`), and is gone before the screen under it changes;
- sound: every SFX inside its beat with something landing on screen (`place.py plan` flags strays; after a recut, pops
  played over nothing);
- lower thirds: exactly one at every chapter start after the first;
- privacy: every frame of every censor span still blurred (a re-rendered zoom once baked no blur for 11 s), and the
  frames a removed graphic uncovered;
- zooms on app UI over 1.25x or with the navigation cropped ("too extreme ... hard to see where I am");
- timelapses and inserts: a 1 fps sheet of every source second (no other window, desktop or private chat);
- the camera (separate recordings): the head whole with room above it in every SMALL and CARD state, the window never
  over a mark, a CTA or a lower third;
- numbers about the edit itself ("this very video": runtime, clip counts) match the final.

It writes `W/review_<tag>/findings.md` + `.json` with the sections must-fix / should-fix / taste, then dismissed flags,
hidden time-jumps and timings. Every finding gets a programme time, evidence (numbers + image paths), the beat id and a
fix. It never changes anything.

## After the review
- Fix every must-fix and should-fix item before delivery. Taste items go to the user with the evidence. Re-check a
  "must-fix" before acting on it: the 05:52 "click" was our own typing SFX, synced to on-screen typing.
- Re-run the scans that found something on the new final file (`luma_report` singles, the click scan around each
  repair), plus a frame-exact look at every fixed spot and the mean luma of every fixed frame (a flash fix under a
  censor span still showed the flash: the censor overlay carried it).
- Deliver with the "what changed" reel (`scripts/changes_reel.py`) and say what was left for the user to decide.

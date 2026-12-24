# Setup and troubleshooting

## Environments
Two Python environments, on purpose: transcription needs CUDA PyTorch and the CrisperWhisper model, rendering needs
OpenCV and MediaPipe. Installing one into the other risks breaking both.

**CrisperWhisper (transcription)** - shared with davinci-resolve-video-edit. `~/.venvs/crisperwhisper` or
`VEDIT_VENV`; interpreter `Scripts/python.exe` (Windows) or `bin/python`. Check:
```bash
"$CW" -c "import torch, crisperwhisper; from huggingface_hub import try_to_load_from_cache as c; print('cuda:', torch.cuda.is_available(), '| model cached:', isinstance(c('nyralabs/CrisperWhisper2.0_large', 'config.json'), str))"
```
If it's missing, ask the user first (about 7 GB with CUDA PyTorch and the model), then:
```bash
VENV="${VEDIT_VENV:-$HOME/.venvs/crisperwhisper}"; mkdir -p "$(dirname "$VENV")"; uv venv "$VENV" --python 3.13
CW="$VENV/Scripts/python.exe"; [ -e "$CW" ] || CW="$VENV/bin/python"
uv pip install -p "$CW" torch torchaudio --index-url https://download.pytorch.org/whl/cu128   # no NVIDIA GPU: drop the index URL
uv pip install -p "$CW" "crisperwhisper[transformers]"
HF_HUB_OFFLINE=0 "$CW" -c "from huggingface_hub import snapshot_download; snapshot_download('nyralabs/CrisperWhisper2.0_large')"
```
The CrisperWhisper 2.0 weights are under the nyra health Non-Commercial Research License (the code is MIT). Tell the
user once before downloading; a monetised video may count as commercial use. If the model is already cached, that
decision was made - don't raise it again. `vedit.py` runs offline against the cache.

**Render env** - `~/.venvs/pro-edit` or `PRO_EDIT_VENV`, Python 3.11 (MediaPipe wheels), created by `setup.sh`
with uv: numpy, scipy, soundfile, pyloudnorm, opencv-python, pillow, mediapipe, plus onnxruntime-gpu with the CUDA
12 runtime wheels (nvidia-cublas-cu12, nvidia-cudnn-cu12) for the split matte on the GPU. An existing env gets
the extra packages the next time `setup.sh` runs. If `onnxruntime.get_available_providers()` lacks
`CUDAExecutionProvider`, a CPU-only `onnxruntime` wheel pulled in by another package is shadowing the GPU build;
`setup.sh` uninstalls it and reinstalls onnxruntime-gpu.

**Also needed:** ffmpeg on PATH (with `h264_nvenc` when there is an NVIDIA GPU - `media.has_nvenc()` tests it;
`PRO_EDIT_X264=1` forces software), Node 22+ for `npx --yes hyperframes` (the first run downloads the CLI; built
and tested with 0.8.96), uv.

## Work and media folders
- `W` (work dir) holds caches, intermediates, drafts and previews. Default under `%LOCALAPPDATA%\video-pro-edit`
  (Windows) or `~/.cache/video-pro-edit`; `PRO_EDIT_WORK_ROOT` moves it. Keep the path short (deep paths break uv).
- `M` (media dir) holds everything Resolve links to. Put it next to the recording's source files. Never under
  AppData: a packaged app (like the Claude desktop app) can virtualise writes there, so the files exist for the
  scripts but not for Resolve. The reverse holds too: the system Chrome (outside the app) can't write into the app's
  view of AppData, so a capture made with it goes to a temp folder next to the media, then gets copied into `captures/`.

## Sound-effects library (real SFX, in the skill)
Curated recordings and designed SFX, so the edit doesn't fall back on bland synthesized ones.
- **Where:** the skill's own `assets/sfx/<category>/<name>.wav` + `manifest.json` (`PRO_EDIT_SFX_DIR` moves it).
  `_originals/` keeps the untouched downloads, which are data only. About 32 MB. `sfxlib.root()` finds it from the
  skill, from a work dir (project.json `skill_dir`, written by setup.sh) or the usual install paths.
- **Git:** the 27 CC0 sounds (and their originals) are committed with the skill; `assets/sfx/.gitignore` keeps the 27
  Mixkit sounds out, because Mixkit's licence forbids redistributing the files themselves. A fresh clone therefore has
  27 of the 54 WAVs, and `--check` lists the rest as missing.
- **If sounds are missing on a machine** (a fresh clone, a new PC, a deleted file): from the skill folder, with the
  render env python,
  ```bash
  ~/.venvs/pro-edit/Scripts/python.exe scripts/sfx_library.py --check    # what is missing
  ~/.venvs/pro-edit/Scripts/python.exe scripts/sfx_library.py build      # download + process, about 1 minute
  ```
  `build` downloads each missing original from its source - Mixkit's CDN for the Mixkit sounds, Freesound for CC0 -
  into `assets/sfx/_originals/<source.original>` (the direct link is `source.download_url` in `manifest.json`), then
  processes it into `assets/sfx/<category>/<name>.wav`. Processing is deterministic: a rebuild from a fresh clone
  (tested 2026-10-14) reproduced all 54 files bit-identical. `setup.sh` runs this automatically when `--check` fails.
  If a download fails (a site moved a file): open the sound's `source.page_url`, download it by hand, save it as
  `assets/sfx/_originals/<source.original>` and run `build` again - it only downloads originals that aren't there.
  Without the library at all, `audio.py` falls back to synthesized sounds (it prints which library it loaded).
- **What:** 54 files: highlight 5 (marker strokes, paper swish, shimmer), ding 5, chime 4, pop 4, click 5, typing 6
  (3 single keys, 3 runs of 1.6-2 s), whoosh 6 (light to deep), swoosh_in 2, swoosh_out 2, sting 6 (4 hits, 2 reveal
  shimmers), riser 5, glitch 2, notification 2. All 48 kHz stereo 24-bit, trimmed so the onset sits at 5 ms, with
  5 ms / 20-50 ms fades and the peak at -1 dBFS (the pipeline sets the levels).
- **Manifest, per file:** `duration`, `peak_time` (centre of the loudest 10 ms), `lufs`, `align` (`onset`: sync t=0.005
  to the event; `peak`: put `peak_time` on the cut or join, which is the case for whooshes, swoosh-ins and risers),
  `pick` (the 1-2 recommended per category), `description`, `segment` (the cut taken from the original), and `source`
  (site, id, page URL, direct download URL, author, licence name and URL, sha256 of the original).
- **Rebuild / verify** (render env python): `scripts/sfx_library.py build` downloads anything missing and re-processes
  everything (about 1 min); `--check` exits 1 when the library is incomplete; `list [category]` shows it; `build --force`
  re-downloads; `build --from-manifest <json>` rebuilds from another manifest's URLs. In code:
  `import sfx_library as SFX; SFX.picks('whoosh')`, `SFX.path('ding', 'bell_attention')`.
- **Licences (monetised use is fine, no attribution needed):** 27 files are under the **Mixkit Sound Effects Free
  License** (https://mixkit.co/license/#sfxFree). It allows commercial use, YouTube included, without credit. You may
  not redistribute the files on their own, claim them as yours, or register them with Content ID or another
  rights-management service. 27 are Freesound sounds marked **CC0**
  (http://creativecommons.org/publicdomain/zero/1.0/), each licence checked on its page. These are the HQ previews
  (Ogg, about 192 kbps), because the originals need a login. Sounds with lossy (mp3) or derivative originals were left
  out. Pixabay blocks automated downloads (403) and the Sonniss GDC bundles are multi-GB archives, so neither is used.
  BBC Sound Effects are non-commercial, so they are excluded.
- **Adding a sound:** add a row to `SOURCES` in `sfx_library.py` (CC0 or Mixkit only, check the licence on its page),
  then run `build`.

## Troubleshooting
| Symptom | Fix |
|---|---|
| `vedit prepare`: TypeError on `source_start` | The timeline has titles/generators/transitions on V1: this skill's `vedit.py` skips them (the stock one crashes). Make sure the work dir has this skill's copy. |
| `prepare` warns "record length != source length" / "slipped audio" next to a clip | A transition the editor added: its handle is counted in the video source range. Expected; `program.py` maps it; keep beats off the transition. |
| `source_map` / "the beat overlaps V1 item ... title/generator/transition" | Move the beat's t0/t1 off the transition (look at `transcript.txt` around it). |
| `scenes.py`: a PiP window taller than the screen | The edge scan ran off; the consensus window from the other files is used when the face is inside it (printed). If every file fails, set `files.<path>.pip` in `scenes.json` by hand from a `look.py` frame. |
| Renders crawl at ~4 fps on Windows | Something bypassed `media.reader_proc/writer_proc` (64 MB pipes). Windows' default 4 KB pipe caps raw 4K video at ~60 MB/s. |
| A colour shift at the cut into a zoom or graphic | Footage went through ffmpeg's default RGB conversion (bt601). Zooms must use `decode(..., yuv=True)`; RGB paths must use `media.dec_vf()` / `enc_args()`. |
| `matte_gpu.py` says "CPU fallback" | onnxruntime-gpu is missing or shadowed (see Render env), or `~/.cache/hyperframes/background-removal/models/u2net_human_seg.onnx` isn't cached yet (one CLI run caches it). The fallback is the HyperFrames CLI on the CPU (~2-3 fps); the GPU path does a 300-frame beat in seconds. |
| A full render seems stuck at ~15 fps capture, or 100 Chromes appear | `render_gfx.sh` exports `PRODUCER_ENABLE_BROWSER_POOL=false` and throttles with `RENDER_SLOTS` x `HF_WORKERS`; a bare `npx hyperframes render` from a subagent does neither. Always go through the script. |
| The split's pop-out shows a bit of the background next to the hair | The salient-object matte grabbed an object touching the hair (a guitar headstock on the test). Pick another beat for the split, or shift the hair line (`HAIR_Y` in `compose.py`); a person-segmentation model would fix it but isn't bundled. |
| HyperFrames render fails | Read `gfx/out_hi/<id>.log` or `gfx/draft/<id>.log`; the hyperframes-cli skill covers `lint`, `validate` and `doctor`. |
| Resolve drops an appended clip | Two clips overlapped on one track (Resolve keeps the earlier). `place.py plan` lists overlaps as PROBLEMs - fix the plan. |
| A marker doesn't appear | Its frame already had a marker. Use `place.py ids --existing-markers`. |
| An edited render doesn't show in Resolve | Resolve holds the old file open; render with `--tag v2` and `media_pool_item replace_clip`. |
| `timeline_frame capture` changed the render target | Expected - it renders one frame through Deliver. Tell the user to re-check the Deliver page before their final render. |
| Python written through a Bash heredoc breaks (a string literal split, a regex gone wrong) | Git Bash turned `\n`, `\b` or `\r` into real characters. Write code with a file-writing tool or a script file, never inline in a heredoc. |
| Transcription ~3 s a clip instead of ~1.2, or on the CPU (~10x slower) | Another app holds GPU memory (Ollama's llama-server, LM Studio, ComfyUI; check `nvidia-smi`). Ask the user early to unload models; never touch processes you didn't start - the machine is shared. Once memory frees, stop and re-run `vedit.py transcribe` (resumable) to get back on the GPU. |
| `OSError [Errno 22]` on a frame pipe during parallel renders | Too many NVENC encoders at once (~8: graphics transcodes + zooms + `dyncam --jobs 8`). Every renderer is resumable: re-run the one that failed; use `dyncam.py --jobs 5` while other renders share the GPU. |
| Resolve plays a dropout or stutter the file doesn't have | Playback, not the edit: restart Resolve. |

## Music: no generator
This skill installs no AI music model and must never download or run one (Leon, 2026-12-24; the old local generator, about
37 GB, was removed). Hook music is off by default. When he asks for it, use a track he supplies (`music.file` in the plan) or
the synthesized bed (`music.py`, which needs no download).

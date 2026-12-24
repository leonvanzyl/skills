#!/bin/bash
# Render gfx beats with HyperFrames at the timeline's size and rate.
#   bash scripts/render_gfx.sh draft g01 g02     10 fps drafts -> gfx/draft/<id>.mp4 (check with draftsheet.py); all at once
#   bash scripts/render_gfx.sh full  g01 g02     4x fps with per-frame motion blur, 3 of every 4 captures blended down
#                                                 (tmix) -> gfx/out/<id>.mp4, then run compose.py
# The blend window, MEASURED (Ollama + Qwen 4 guide, g41 frame-exact against V1 + counters with known switch times; scripts/ghost_audit.py): output frame n
# is the mean of the captures at n/FPS - 1/(4 FPS), n/FPS and n/FPS + 1/(4 FPS) (at 50 fps: 0.02n-0.005, 0.02n, 0.02n+0.005;
# captures 4n-1..4n+1, NOT 4n-2..4n); the capture at 0.02n+0.010 is dropped. Anything that changes instantly (a clip frame,
# a counter digit, a typed character, a toggle, a cut) ghosts (a 1/3 + 2/3 double image) unless it switches in the gap,
# at 0.02n+0.010:
#   - a 50 fps clip: fps=200 then ADVANCE 10 ms (,fps=200,trim=start=0.010,setpts=PTS-STARTPTS) -> output frame n = source
#     frame n exactly (frame-exact with V1). A 10 ms delay (tpad=start_duration=0.01) is also ghost-free but 1 frame late;
#     a 15 ms advance ghosts. The clip must start at page time 0 (or a multiple of 0.02 s).
#   - counters / typing / toggles: quantise the time first, tq = floor((t - 0.010) / 0.02) * 0.02 + 0.010 (any q that is a
#     multiple of 0.02 with offset qo = 0.010); qo = 0.005 puts the switch exactly on a capture and ghosts. A hard cut or
#     switch keyed by hand goes at 0.02n + 0.010 (e.g. off at 0.149, on at 0.150 for a change shown from frame 8 = 0.16 s).
# UHD timelines render the 1920x1080 layout at device scale 2 (--resolution landscape-4k), so text stays crisp.
# Full renders capture lossless PNG frames (--format png-sequence: the MP4 path captures JPEG, measured 48.6 dB against
# the lossless frame) with ONE CHROME PER WORKER (PRODUCER_ENABLE_BROWSER_POOL=false; the default pool makes every
# worker a tab of one browser whose single GPU process encodes every screenshot). The tmix output is NVENC lossless
# when there is an NVIDIA encoder (no generation loss, GPU-fast), else x264 crf 10 as before.
# Throttle (several subagents call this at once): at most RENDER_SLOTS (2) full renders on the machine at a time,
# HF_WORKERS (12) browsers each - at 4K the PNG encode inside each Chrome is the cost: 8 browsers captured the
# cubefarm g03 beat (1,349 frames) in 70 s, 12 in 62 s, 16 in 80 s; lock directories in $PRO_EDIT_LOCKS (default %LOCALAPPDATA%/video-pro-edit/.render_slots), shared by every work dir. For the
# record: the old MP4 path took 88 s in total, and JPEG capture with 16 separate browsers 100 s, so the lossless path
# is also the fastest one.
# 3D pages (Three.js: the page imports assets/k3d/ or three.module.js) render ALONE on the machine: they take every slot,
# with HF_WORKERS_3D (8) browsers. Two WebGL renders at once took 1.2-2.6 s per output frame against 0.3-0.67 s alone, and
# 12 workers overloaded the GPU (Ollama + Qwen 4 guide); the GPU draws a 4K frame in ~15 ms, Chrome's PNG capture is the cost.
export PRODUCER_ENABLE_BROWSER_POOL=false
# a long beat with an embedded video (the crash course's g29: 32 s, 6,456 captures) ran the producer out of Node's default
# ~4 GB heap ("Ineffective mark-compacts near heap limit") - give it room unless the caller set NODE_OPTIONS
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=16384}"
cd "$(dirname "$0")/../gfx"
MODE="$1"; shift
read RES FPS < <(node -e "const p=require('../project.json');const s=p.timeline_size||[3840,2160];console.log((s[0]>=3840?'landscape-4k':'landscape')+' '+(p.fps||60))")
# the slots are MACHINE-wide (one lock dir for every work dir), so renders from different projects / test dirs see each other
SLOTS="${PRO_EDIT_LOCKS:-${LOCALAPPDATA:-$HOME/.cache}/video-pro-edit/.render_slots}"
mkdir -p draft out png_hi "$SLOTS"
RENDER_SLOTS=${RENDER_SLOTS:-2}; HF_WORKERS=${HF_WORKERS:-12}
NVENC=$(ffmpeg -v error -f lavfi -i color=black:s=256x256:d=0.1 -c:v h264_nvenc -f null - 2>/dev/null && [ -z "${PRO_EDIT_X264:-}" ] && echo 1 || echo 0)

take_slot() {   # blocks until a slot is free; echoes the slot path. A slot whose owner has died is reclaimed.
  while :; do
    for ((k = 0; k < RENDER_SLOTS; k++)); do
      s="$SLOTS/slot$k"
      if mkdir "$s" 2>/dev/null; then echo $$ > "$s/pid"; echo "$s"; return; fi
      p=$(cat "$s/pid" 2>/dev/null); if [ -n "$p" ] && ! kill -0 "$p" 2>/dev/null; then rm -rf "$s"; fi
    done
    sleep 2
  done
}

is3d() { grep -qE "assets/k3d/|three\.module\.js" "$1.html"; }

take_all() {    # every slot, in order (ordered acquisition: two 3D renders queue, never deadlock); echoes the slot paths
  held=""
  for ((k = 0; k < 8; k++)); do
    s="$SLOTS/slot$k"
    until mkdir "$s" 2>/dev/null; do
      p=$(cat "$s/pid" 2>/dev/null); if [ -n "$p" ] && ! kill -0 "$p" 2>/dev/null; then rm -rf "$s"; fi; sleep 2
    done
    echo $$ > "$s/pid"; held="$held $s"
  done
  echo $held
}

draft_one() {
  r=$1
  npx --yes hyperframes render -c $r.html --fps 10 --quality draft --video-frame-format png --workers ${HF_DRAFT_WORKERS:-4} --output draft/$r.mp4 --quiet > draft/$r.log 2>&1 \
    && echo "draft $r" || echo "FAILED draft $r (see gfx/draft/$r.log)"
}

full_one() {
  r=$1; HI=$((FPS * 4))
  if is3d $r; then
    # 3D pages must pass check3d (no penetration, no walk-through, no stretched arms) before they may render (Ollama v2 review)
    mkdir -p png_hi; if ! node ../scripts/check3d.cjs $r.html > png_hi/$r.check 2>&1; then echo "FAILED $r: check3d (see gfx/png_hi/$r.check)"; return 1; fi
    slot=$(take_all); WK=${HF_WORKERS_3D:-8}
  else slot=$(take_slot); WK=$HF_WORKERS; fi; t0=$(date +%s)
  if [ "$NVENC" = 1 ]; then ENC="-c:v h264_nvenc -preset p1 -tune lossless"; else ENC="-c:v libx264 -crf 10 -preset slow"; fi
  TAGS="-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv"
  rm -rf png_hi/$r
  if ! npx --yes hyperframes render -c $r.html --fps $HI --quality high --resolution $RES --format png-sequence --video-frame-format png \
       --workers $WK --output png_hi/$r --quiet > png_hi/$r.log 2>&1; then
    echo "FAILED $r: render (see gfx/png_hi/$r.log)"; rm -rf $slot; return 1
  fi
  n=$(ls png_hi/$r | grep -c png); t1=$(date +%s)
  if ! ffmpeg -v error -y -framerate $HI -i png_hi/$r/frame_%06d.png \
       -vf "format=gbrp,tmix=frames=3,fps=$FPS,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p" $ENC -pix_fmt yuv420p $TAGS out/$r.mp4; then
    echo "FAILED $r: tmix"; rm -rf $slot; return 1
  fi
  rm -rf png_hi/$r $slot
  echo "done $r $(ffprobe -v error -show_entries stream=width,height,nb_frames -of csv=p=0 out/$r.mp4) ($n frames at $HI fps: capture $((t1 - t0)) s, tmix $(( $(date +%s) - t1 )) s)"
}

for r in "$@"; do
  if [ "$MODE" = "draft" ]; then draft_one $r & else full_one $r & fi
done
wait

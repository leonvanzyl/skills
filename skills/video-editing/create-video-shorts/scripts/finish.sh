#!/bin/bash
# Final assembly of one short in one call: audio (SFX, riser, stems, mix; no music unless shorts.json "music": {"on": true}) and every compose segment in parallel,
# then the stream-copy concat, verify_final, and delivery into ../edit/short-NN_<slug>/. Alongside the concat it renders the
# thumbnail candidates the graphics marked (gfx/thumbs.json; clean frames, one seek each) -> chk/<sk>_thumbs.png.
#   bash scripts/finish.sh s1 [NN slug]        e.g. bash scripts/finish.sh s1 01 half-the-price-of-opus
# Segments are cached by their inputs: after an edit only the runs that changed are re-rendered (seconds to a minute).
# Run it only after every render_full.sh has printed "done" for this short's graphics (a segment composited while its
# graphic is still being written would be short; the frame-count check catches that and fails).
export PYTHONUTF8=1   # Python reads/writes UTF-8 on Windows too (cp1252 garbled non-ASCII names in captions)
set -u
cd "$(dirname "$0")/.."
PY=../.venv/Scripts/python.exe; [ -f "$PY" ] || PY=../.venv/bin/python
sk=$1; NN=${2:-}; SLUG=${3:-}
mkdir -p logs chk
t0=$(date +%s)
since() { echo "[$(( $(date +%s) - t0 ))s] $*"; }
# garbled on-screen text (mojibake) stops everything before a frame is rendered
"$PY" scripts/check_text.py $sk || { echo "fix the text above (check_text.py docstring), then re-run finish.sh"; exit 1; }
# no music in the shorts (Leon, 2026-12-08). Only a short with shorts.json "music": {"on": true} (on request) gets music:
# the track he supplied (music.file), else audio.py's synthesized bed. Never an AI music model (Leon, 2026-12-24)
MUSIC_ON=$("$PY" -c "import json; m=json.load(open('shorts.json', encoding='utf-8'))['$sk'].get('music') or {}; print(1 if isinstance(m, dict) and m.get('on') is True else 0)")
"$PY" scripts/audio.py $sk > logs/audio_$sk.log 2>&1 &
AU=$!
"$PY" scripts/compose.py $sk --segments --no-concat --jobs ${COMPOSE_JOBS:-6} 2>&1 | tee logs/segments_$sk.log | grep -E "segment|FAILED|MISMATCH|missing|geometry"
SEG=${PIPESTATUS[0]}
wait $AU || { echo "audio failed:"; tail -20 logs/audio_$sk.log; exit 1; }
grep -E "^music|mix_lufs" logs/audio_$sk.log
[ "$SEG" -eq 0 ] || { echo "segments failed (see logs/segments_$sk.log)"; exit 1; }
"$PY" scripts/thumbnail.py $sk > logs/thumbs_$sk.log 2>&1 &
TH=$!
"$PY" scripts/compose.py $sk --concat
"$PY" scripts/verify_final.py $sk/final_video.mp4 chk/${sk}_final.png 2>&1 | grep -vE "^\s*$" | tail -6
wait $TH && grep -E " s  run " logs/thumbs_$sk.log || { echo "thumbnail candidates: none rendered:"; tail -3 logs/thumbs_$sk.log; }
if [ -n "$NN" ] && [ -n "$SLUG" ]; then
  D=../edit/short-${NN}_${SLUG}; mkdir -p "$D/stems"
  rm -f "$D/stems/"*.wav; cp $sk/final_video.mp4 "$D/final.mp4"; cp $sk/stems/*.wav "$D/stems/"
  [ "$MUSIC_ON" = 1 ] || rm -rf "$D/music_takes"                      # no music: drop a takes folder an older version left
  since "delivered $D/final.mp4 + stems/ (pick the thumbnail: thumbnail.py $sk --pick <t> $NN $SLUG; write report.md there and the PUBLISH.md section)"
fi
since "$sk finished. LOOK at chk/${sk}_final.png and chk/${sk}_thumbs.png"

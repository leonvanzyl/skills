#!/bin/bash
# Stage 3 in one call: forced alignment -> the cut -> the proof (voice re-transcription + eye sheets), in parallel.
#   bash scripts/cut.sh s1 [s2 ...]        (shorts to verify; all in shorts.json if none given)
# Iterate freely: align_lines.py only re-transcribes, cut2.py takes seconds.
export PYTHONUTF8=1   # Python reads/writes UTF-8 on Windows too (cp1252 garbled non-ASCII names in captions)
set -u
cd "$(dirname "$0")/.."
PY=../.venv/Scripts/python.exe; [ -f "$PY" ] || PY=../.venv/bin/python
mkdir -p logs
SKS="$*"; [ -n "$SKS" ] || SKS=$("$PY" -c "import json; print(' '.join(json.load(open('shorts.json'))))")
t0=$(date +%s)
"$PY" scripts/align_lines.py > logs/align_lines.log 2>&1 || { echo "align_lines failed:"; tail -30 logs/align_lines.log; exit 1; }
grep -E "^ASR:|match=" logs/align_lines.log
"$PY" scripts/cut2.py > logs/cut2.log 2>&1 || { echo "cut2 failed:"; tail -20 logs/cut2.log; exit 1; }
grep -E "^==|RUN" logs/cut2.log
"$PY" scripts/verify_voice.py $SKS > logs/verify_voice.log 2>&1 &
VV=$!
# the verbatim ear (CrisperWhisper, ~/.venvs/crisperwhisper or VEDIT_VENV): fillers, cut-off words, words lost at a cut
VE="${VEDIT_VENV:-$HOME/.venvs/crisperwhisper}"; CW="$VE/Scripts/python.exe"; [ -f "$CW" ] || CW="$VE/bin/python"
if [ -f "$CW" ]; then "$CW" scripts/listen.py check $SKS > logs/listen_check.log 2>&1 & else echo "CrisperWhisper env missing: the cut is NOT verified (scripts/asr.py)" > logs/listen_check.log; fi
for sk in $SKS; do "$PY" scripts/eyesheet.py $sk > logs/eyesheet_$sk.log 2>&1 & done
wait
echo "== verbatim check (every LOOK line: fix it or say why it is fine)"; grep -vE "Warning|^$" logs/listen_check.log
echo "== voice proof (pauses up to ~400 ms are his)"; grep -vE "^\[|WARNING|INFO|^$" logs/verify_voice.log
for sk in $SKS; do echo "== eyes: $(tail -1 logs/eyesheet_$sk.log) (LOOK at it)"; done
echo "cut stage done in $(( $(date +%s) - t0 ))s"

#!/usr/bin/env bash
# Launch the desktop shell under a virtual display, click one control, read the card back out of the page.
# The shell is the same page the phone carries, so this is the wrapper half of the same question
# android-tap-card.sh asks on a device: does the in-page card appear when a person presses the control.
# usage: desk-tap-card.sh <app-dir> [port]
# Exit 0 the card appeared, 1 a measured failure, 3 insufficient evidence.
set -uo pipefail
APP=${1:?usage: desk-tap-card.sh <app-dir> [port]}
PORT=${2:-9222}
SHOT=${SHOT:-${RUNNER_TEMP:-/tmp}/desk-card.png}
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
command -v xvfb-run >/dev/null 2>&1 || { echo "CANNOT MEASURE: xvfb-run is not installed, so there is no display to open the shell on"; exit 3; }
command -v npx >/dev/null 2>&1 || { echo "CANNOT MEASURE: npx is not installed, so electron cannot be run"; exit 3; }
( cd "$APP" && xvfb-run -a npx --yes electron@33 . --remote-debugging-port="$PORT" --no-sandbox >/tmp/desk-tap.log 2>&1 ) &
LAUNCH=$!
trap 'kill $LAUNCH 2>/dev/null; wait $LAUNCH 2>/dev/null' EXIT
# HOW LONG THE PORT GETS, AND WHY IT IS NOT FORTY SECONDS. Measured 2026-12-29, run 52505800907: the launch runs
# through `npx --yes electron@33`, which fetches the Electron package on a cold runner before the app exists, and
# the app's "DevTools listening on ws://127.0.0.1:9222/..." arrived after this loop had given up. The gate then said
# "the shell's debugging port did not answer on 9222 (fetch failed)" about a port that came up seconds later. That
# is the instrument's patience being measured as the app's absence, the same shape as the ident 20-second wait.
# The window is longer, and the gate now says how long it waited and what the last attempt returned, so a reader
# can tell "never started" from "started after I stopped looking".
WAIT=${WAIT:-180}
START=$(date +%s)
LAST=""
ATTEMPTS=0
for _ in $(seq 1 "$WAIT"); do
  ATTEMPTS=$((ATTEMPTS + 1))
  if curl -sS -m 2 "http://127.0.0.1:$PORT/json/list" >/dev/null 2>/tmp/desk-port.err; then LAST=""; break; fi
  LAST=$(tr -d '\r' < /tmp/desk-port.err 2>/dev/null | tail -1)
  sleep 1
done
ELAPSED=$(( $(date +%s) - START ))
if [ -n "$LAST" ]; then
  echo "CANNOT MEASURE: the shell's debugging port did not answer on $PORT after ${ELAPSED}s and ${ATTEMPTS} attempt(s), one per second up to ${WAIT}s. Last attempt said: ${LAST}. The launch log is /tmp/desk-tap.log"
  tail -20 /tmp/desk-tap.log 2>/dev/null
  exit 3
fi
echo "the debugging port answered after ${ELAPSED}s and ${ATTEMPTS} attempt(s)"
node "$HERE/desk-tap-card.mjs" --port "$PORT" --shot "$SHOT"
rc=$?
[ "$rc" = 3 ] && tail -20 /tmp/desk-tap.log
exit $rc

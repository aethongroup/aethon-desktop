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
# NO FETCH INSIDE THE MEASURED STEP. `npx --yes electron@33` downloads the package on a cold runner before the app
# exists, and on run 52508984842 that download plus start took longer than the window: the log carries
# "DevTools listening on ws://127.0.0.1:9222/..." only AFTER this gate had given up. So the workflow installs
# Electron in an earlier step, and this uses that install through ELECTRON_BIN. If ELECTRON_BIN is unset it falls
# back to npx and SAYS SO, because a cache miss that silently degrades into a download is the same fault with a
# new name.
if [ -n "${ELECTRON_BIN:-}" ] && [ -x "${ELECTRON_BIN}" ]; then
  echo "launching with the pre-installed Electron at $ELECTRON_BIN (no fetch inside the measured step)"
  ( cd "$APP" && xvfb-run -a "$ELECTRON_BIN" . --remote-debugging-port="$PORT" --no-sandbox >/tmp/desk-tap.log 2>&1 ) &
else
  echo "WARNING: ELECTRON_BIN is not set, so this step is fetching Electron through npx inside the measured window - the launch is being measured, not only the app"
  ( cd "$APP" && xvfb-run -a npx --yes electron@33 . --remote-debugging-port="$PORT" --no-sandbox >/tmp/desk-tap.log 2>&1 ) &
fi
LAUNCH=$!
trap 'kill $LAUNCH 2>/dev/null; wait $LAUNCH 2>/dev/null' EXIT
# HOW LONG THE PORT GETS, AND WHY IT IS NOT FORTY SECONDS. Measured 2026-12-29, run 52505800907: the launch runs
# through `npx --yes electron@33`, which fetches the Electron package on a cold runner before the app exists, and
# the app's "DevTools listening on ws://127.0.0.1:9222/..." arrived after this loop had given up. The gate then said
# "the shell's debugging port did not answer on 9222 (fetch failed)" about a port that came up seconds later. That
# is the instrument's patience being measured as the app's absence, the same shape as the ident 20-second wait.
# The window is longer, and the gate now says how long it waited and what the last attempt returned, so a reader
# can tell "never started" from "started after I stopped looking".
# THE DEADLINE IS WALL CLOCK, AND IT WINS OVER THE ATTEMPT COUNT. The first version looped 180 times and called it
# "up to 180s", but every attempt is a curl with a 2s timeout plus overhead, so run 52508984842 printed
# "after 512s and 180 attempt(s), one per second up to 180s" - a line that measures one thing and says another.
# Now the deadline is checked between attempts and the attempt count is reported as an attempt count. The three
# failures are also named separately instead of folded into one sentence: nothing listening at all, something
# listening that never answers, and the deadline passing with the launch log's last line quoted. The first run's
# failure and the fourth run's failure were different faults behind the same sentence.
WAIT=${WAIT:-180}
START=$(date +%s)
LAST=""
ATTEMPTS=0
REFUSED=0
ANSWERED_NOTHING=0
while :; do
  NOW=$(date +%s); ELAPSED=$((NOW - START))
  [ "$ELAPSED" -lt "$WAIT" ] || break
  ATTEMPTS=$((ATTEMPTS + 1))
  if curl -sS -m 2 "http://127.0.0.1:$PORT/json/list" >/dev/null 2>/tmp/desk-port.err; then LAST=""; break; fi
  LAST=$(tr -d '\r' < /tmp/desk-port.err 2>/dev/null | tail -1)
  case "$LAST" in
    *"Connection refused"*) REFUSED=$((REFUSED + 1)) ;;
    *"timed out"*|*"Operation timed out"*) ANSWERED_NOTHING=$((ANSWERED_NOTHING + 1)) ;;
  esac
  sleep 1
done
ELAPSED=$(( $(date +%s) - START ))
if [ -n "$LAST" ]; then
  if [ "$ANSWERED_NOTHING" -gt 0 ] && [ "$REFUSED" -eq 0 ]; then
    KIND="SOMETHING IS LISTENING AND NEVER ANSWERS - every attempt timed out, so the port is held and nothing replies on it"
  elif [ "$REFUSED" -gt 0 ] && [ "$ANSWERED_NOTHING" -eq 0 ]; then
    KIND="NOTHING IS LISTENING - every attempt was refused, so the shell never opened a debugging port"
  else
    KIND="THE DEADLINE PASSED - the port's answer changed during the wait (${REFUSED} refused, ${ANSWERED_NOTHING} timed out), so the launch was still in progress when the window closed"
  fi
  echo "CANNOT MEASURE: $KIND. The deadline was ${WAIT}s of wall clock; it passed after ${ELAPSED}s and ${ATTEMPTS} attempt(s). Last attempt said: ${LAST}"
  echo "  the launch log's last line: $(tail -1 /tmp/desk-tap.log 2>/dev/null | cut -c1-300)"
  echo "  the whole log is /tmp/desk-tap.log"
  exit 3
fi
echo "the debugging port answered after ${ELAPSED}s of wall clock and ${ATTEMPTS} attempt(s)"
node "$HERE/desk-tap-card.mjs" --port "$PORT" --shot "$SHOT"
rc=$?
[ "$rc" = 3 ] && tail -20 /tmp/desk-tap.log
exit $rc

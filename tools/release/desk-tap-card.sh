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
for _ in $(seq 1 40); do
  if curl -sS -m 2 "http://127.0.0.1:$PORT/json/list" >/dev/null 2>&1; then break; fi
  sleep 1
done
node "$HERE/desk-tap-card.mjs" --port "$PORT" --shot "$SHOT"
rc=$?
[ "$rc" = 3 ] && tail -20 /tmp/desk-tap.log
exit $rc

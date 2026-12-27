#!/bin/bash
# browser-run.sh <command> [args...]
#
# Serves the room's app over http, starts one headless Chrome with a fresh profile on CDP_PORT, and runs <command> with the
# app's url in $BROWSER_URL. One launcher, because the second copy of a launcher is the second place a flag gets fixed.
#
#   tools/android/browser-run.sh bash -c 'node "$0" "$BROWSER_URL" 360 800 room' tools/android/boxes.mjs
#
# ALHAYAT_ROOT overrides the served directory (default alhayat-room/app, relative to the repo root).
set -u
[ "$#" -ge 1 ] || { echo "usage: browser-run.sh <command> [args...]" >&2; exit 2; }
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
ROOT="${ALHAYAT_ROOT:-$REPO/alhayat-room/app}"
PORT="${BOXES_PORT:-8811}"
CDP="${CDP_PORT:-9222}"
CHROME="${CHROME:-$(command -v google-chrome || command -v chromium || command -v chromium-browser || true)}"
[ -x "$CHROME" ] || { echo "no chrome: set CHROME=/path/to/chrome" >&2; exit 2; }
PROF="$(mktemp -d)"
LOG="$(mktemp)"
python3 -m http.server "$PORT" --directory "$ROOT" >"$LOG" 2>&1 &
SPID=$!
"$CHROME" --headless=new --remote-debugging-port="$CDP" --no-sandbox --disable-gpu --hide-scrollbars \
  --user-data-dir="$PROF" about:blank >"$LOG" 2>&1 &
CPID=$!
# The profile directory is still being written when the browser dies, so one rm can come back "Directory not empty" and
# print a scary line under a passing test. The second pass is the cleanup, not the test.
cleanup() { kill "$CPID" "$SPID" 2>/dev/null; wait "$CPID" "$SPID" 2>/dev/null; rm -rf "$PROF" "$LOG" 2>/dev/null || true; }
trap cleanup EXIT
for i in $(seq 1 60); do curl -s "localhost:$CDP/json/version" >/dev/null 2>&1 && break; sleep 0.25; done
BROWSER_URL="http://localhost:$PORT/index.html" CDP_PORT="$CDP" "$@"

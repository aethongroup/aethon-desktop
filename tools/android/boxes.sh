#!/bin/bash
# boxes.sh <route> <cssW> <cssH> [extra boxes.mjs flags]
#
# Serves the app, opens a headless browser with a fresh profile, and dumps the boxes of every visible control
# on <route> at the given CSS size. Writes the dump to stdout as JSON. Nothing is tapped and nothing is stored.
#
#   tools/android/boxes.sh code 360 800 --pre "document.getElementById('ws').classList.add('files-open')"
#   tools/android/boxes.sh room 360 800 --shot /tmp/room-360.png
#
# ALHAYAT_ROOT overrides the served directory (default alhayat-room/app, relative to the repo root).
set -u
ROUTE="${1:?route}"; W="${2:?width}"; H="${3:?height}"; shift 3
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
cleanup() { kill "$CPID" "$SPID" 2>/dev/null; wait "$CPID" "$SPID" 2>/dev/null; rm -rf "$PROF" "$LOG"; }
trap cleanup EXIT
for i in $(seq 1 60); do curl -s "localhost:$CDP/json/version" >/dev/null 2>&1 && break; sleep 0.25; done
CDP_PORT="$CDP" node "$HERE/boxes.mjs" "http://localhost:$PORT/index.html" "$W" "$H" "$ROUTE" "$@"

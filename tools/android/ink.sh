#!/bin/bash
# ink.sh <route> [extra ink.mjs flags]  - serve the app, capture every control's box, analyse it
set -u
ROUTE="${1:?route}"; shift
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
ROOT="${ALHAYAT_ROOT:-$REPO/alhayat-room/app}"
PORT="${BOXES_PORT:-8813}"; CDP="${CDP_PORT:-9223}"
CHROME="${CHROME:-$(command -v google-chrome || command -v chromium || command -v chromium-browser || true)}"
[ -x "$CHROME" ] || { echo "no chrome: set CHROME=/path/to/chrome" >&2; exit 2; }
OUT="${INK_OUT:-/tmp/ink}"
PROF="$(mktemp -d)"; LOG="$(mktemp)"
python3 -m http.server "$PORT" --directory "$ROOT" >"$LOG" 2>&1 & SPID=$!
"$CHROME" --headless=new --remote-debugging-port="$CDP" --no-sandbox --disable-gpu --hide-scrollbars \
  --user-data-dir="$PROF" about:blank >"$LOG" 2>&1 & CPID=$!
cleanup() { kill "$CPID" "$SPID" 2>/dev/null; wait "$CPID" "$SPID" 2>/dev/null; rm -rf "$PROF" "$LOG"; }
trap cleanup EXIT
for i in $(seq 1 60); do curl -s "localhost:$CDP/json/version" >/dev/null 2>&1 && break; sleep 0.25; done
CDP_PORT="$CDP" node "$HERE/ink.mjs" --url "http://localhost:$PORT/index.html" --routes "$ROUTE" --out "$OUT" "$@"
python3 "$HERE/ink.py" "$OUT/index.json"

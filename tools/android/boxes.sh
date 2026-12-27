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
# THE BROWSER AND THE SERVER COME FROM ONE PLACE. This file used to start both itself, and wsfix.sh needs the same pair -
# so the launcher moved to browser-run.sh and this is now the route, the size and the flags. Two copies of a launcher is
# the second place a flag gets fixed and the first place it gets forgotten.
exec "$HERE/browser-run.sh" bash -c 'node "$0" "$BROWSER_URL" "$@"' "$HERE/boxes.mjs" "$W" "$H" "$ROUTE" "$@"

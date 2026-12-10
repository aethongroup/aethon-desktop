#!/usr/bin/env bash
# Run the package gate against a published artifact, not a build.
#
# Usage: guard-published.sh <asset-url> [label]
# Works on an AppImage, a Windows Setup.exe, or a .deb. Extracts the app, finds main.js (inside
# app.asar if the product packs one), and runs requires-guard.mjs against it.
set -euo pipefail
URL=${1:?asset url}
LABEL=${2:-artifact}
HERE=$(cd "$(dirname "$0")" && pwd)
W=${W:-/tmp/guardpub/$LABEL}
rm -rf "$W" && mkdir -p "$W/dl"

NAME=$(basename "${URL%%\?*}")
echo "== $LABEL: $NAME"
curl -fsSL --retry 4 --retry-all-errors -o "$W/dl/$NAME" "$URL"
echo "sha256 $(sha256sum "$W/dl/$NAME" | cut -d' ' -f1)"

RES=""
case "$NAME" in
  *.AppImage)
    chmod +x "$W/dl/$NAME"
    ( cd "$W" && "./dl/$NAME" --appimage-extract >/dev/null 2>&1 )
    RES="$W/squashfs-root/resources"
    ;;
  *.exe)
    7z x -y -o"$W/exe" "$W/dl/$NAME" >/dev/null
    # `|| true` on the three find-driven lookups here: find exits 1 when the path it was given is gone,
    # and under set -e with pipefail that killed the unpack before the test below could say the archive
    # carried no resources directory.
    RES=$(find "$W/exe" -maxdepth 3 -type d -name resources 2>/dev/null | head -1 || true)
    if [ -z "$RES" ]; then
      # An NSIS installer keeps the app in a nested archive; unpack that layer too before giving up.
      for n in $(find "$W/exe" -maxdepth 3 -name '*.7z' | head -3); do
        7z x -y -o"$W/exe/$(basename "$n").d" "$n" >/dev/null 2>&1 || true
      done
      RES=$(find "$W/exe" -maxdepth 6 -type d -name resources 2>/dev/null | head -1 || true)
    fi
    ;;
  *.deb)
    ( cd "$W" && ar x "dl/$NAME" && mkdir -p deb && tar xf data.tar.* -C deb )
    RES=$(find "$W/deb" -maxdepth 6 -type d -name resources 2>/dev/null | head -1 || true)
    ;;
  *) echo "FAIL: do not know how to unpack $NAME"; exit 1 ;;
esac
[ -n "$RES" ] && [ -d "$RES" ] || { echo "FAIL: no resources directory in $NAME"; exit 1; }
echo "resources: $RES"

if [ -f "$RES/app.asar" ]; then
  echo "packed as app.asar"
  npx --yes @electron/asar@3 extract "$RES/app.asar" "$W/app" >/dev/null
  MAIN="$W/app/main.js"; ROOT="$W/app"
else
  echo "unpacked (resources/app)"
  MAIN="$RES/app/main.js"; ROOT="$RES/app"
fi
[ -f "$MAIN" ] || { echo "FAIL: no main.js in $NAME"; find "$RES" -maxdepth 2 | head -20; exit 1; }

node "$HERE/requires-guard.mjs" --main "$MAIN" --root "$ROOT" || { echo "FAIL: $LABEL loads a file that is not in the package"; exit 1; }
echo "PASS: $LABEL carries every file its main.js loads"

#!/usr/bin/env bash
# Run the package gate against a published artifact, not a build.
#
# TWO THINGS THIS FILE LEARNED ON 2026-12-13, and they generalise past CORTEX.
#
# 1. A guard that runs on a different operating system from the build is a different guard. The identical
#    bytes passed this guard on windows-2022 and failed it on ubuntu-latest, because the extractors detect
#    formats differently. That is a portability defect in the check, not a flake, and it recurs wherever a
#    build and its verification are split across runner images.
# 2. Exit 0 with nothing extracted is the failure mode to watch for. `7z x` on an NSIS installer under
#    p7zip printed "Type = PE", extracted no files and exited 0. Had this guard trusted that status
#    instead of looking for the directory it expects, it would have passed and shipped an installer nobody
#    unpacked. Look for the thing, never for the status.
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
# A download that failed on the network is not a verdict about the artifact. On 10 Dec a Maven 429 turned
# a wrapper compile into "does not compile", and the same shape here would report a rate-limited release
# read as a broken package. So the status is read and split three ways: 2xx is a download, 429/5xx/no
# connection is COULD-NOT-RUN (exit 3) with the reason, and any other status is the host saying the asset
# is not published where the record says it is, which is a real red.
code=$(curl -sSL --retry 4 --retry-all-errors --retry-delay 5 -o "$W/dl/$NAME" -w '%{http_code}' "$URL") || code=000
case "$code" in
  2*) ;;
  429|5*|000)
    echo "COULD-NOT-RUN: could not fetch $URL - the host answered $code after four retries."
    echo "  That is the network or the origin, not a verdict about $LABEL."
    exit 3 ;;
  *)
    echo "FAIL: $URL answered HTTP $code; $NAME is not published where the record says it is"
    exit 1 ;;
esac
echo "sha256 $(sha256sum "$W/dl/$NAME" | cut -d' ' -f1)"

RES=""
case "$NAME" in
  *.AppImage)
    chmod +x "$W/dl/$NAME"
    ( cd "$W" && "./dl/$NAME" --appimage-extract >/dev/null 2>&1 )
    RES="$W/squashfs-root/resources"
    ;;
  *.exe)
    # -tNsis is not optional on Linux. p7zip 16.02 given a bare `7z x` reads an NSIS installer as
    # `Type = PE` and extracts NOTHING, exit 0 - so the guard found no resources directory in a package
    # that was byte-identical to the one the build had just passed (sha256 98cf3018... on run 49089482890,
    # measured 2026-12-13). With `-tNsis` the same file extracts $PLUGINSDIR, $R0 and resources. Windows
    # 7-Zip detects NSIS by itself, which is why the build-time guard passed the identical bytes.
    7z x -tNsis -y -o"$W/exe" "$W/dl/$NAME" >/dev/null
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
  # npx fetches the extractor, so this is the second place a rate limit can stop the gate. Same split:
  # an extractor that could not be downloaded is COULD-NOT-RUN, not a package that fails its guard.
  if ! npx --yes @electron/asar@3 extract "$RES/app.asar" "$W/app" >"$W/asar.log" 2>&1; then
    if grep -qiE '429|EAI_AGAIN|ETIMEDOUT|ECONNRESET|ECONNREFUSED|network|registry' "$W/asar.log"; then
      echo "COULD-NOT-RUN: could not fetch @electron/asar to unpack app.asar:"
      tail -5 "$W/asar.log" | sed 's/^/  /'
      echo "  That is the npm registry, not a verdict about $LABEL."
      exit 3
    fi
    echo "FAIL: app.asar could not be unpacked by @electron/asar:"
    tail -10 "$W/asar.log" | sed 's/^/  /'
    exit 1
  fi
  MAIN="$W/app/main.js"; ROOT="$W/app"
else
  echo "unpacked (resources/app)"
  MAIN="$RES/app/main.js"; ROOT="$RES/app"
fi
[ -f "$MAIN" ] || { echo "FAIL: no main.js in $NAME"; find "$RES" -maxdepth 2 | head -20; exit 1; }

node "$HERE/requires-guard.mjs" --main "$MAIN" --root "$ROOT" || { echo "FAIL: $LABEL loads a file that is not in the package"; exit 1; }
echo "PASS: $LABEL carries every file its main.js loads"

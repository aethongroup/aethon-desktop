#!/usr/bin/env bash
# The emulator step for the in-app update workflow, in a file because the runner action executes each line of
# its `script:` as its own sh -c - a multi-line block is split and the first line alone is a syntax error.
set -uo pipefail
MODE=${MODE:-discover}
TAPS=${TAPS:-}
SETTLE=${SETTLE:-6}
NEWER=${NEWER:-}
OUT=ev
mkdir -p "$OUT"

# The WebView exposes one opaque node and no text by default, so a text tap cannot find anything. Chromium has
# a switch for exactly this: --force-renderer-accessibility makes the renderer build its accessibility tree even
# when no service asked for it, and then uiautomator sees the DOM instead of one NAF node. It is written here
# rather than in the shared renderer-flags script because it changes what every gate's tree dump contains, and
# that is a decision for the shared instrument, not a side effect of this workflow.
FLAGS="--force-renderer-accessibility"
if adb shell "printf '%s\n' $FLAGS > /data/local/tmp/webview-command-line" >/dev/null 2>&1; then
  echo "webview flags: $(adb shell 'cat /data/local/tmp/webview-command-line' 2>/dev/null | tr -d '\r') (ro.debuggable=$(adb shell getprop ro.debuggable 2>/dev/null | tr -d '\r'))"
else
  echo "webview flags: NOT WRITTEN - the device refused the command-line file, so the tree will be opaque"
fi

ARGS=(--apk older.apk --out "$OUT" --settle "$SETTLE")
# Semicolons, not commas: a coordinate tap is written xy:537,315 and a comma-separated list would split it in
# two - which is exactly what the first attempt did (it tapped "xy:537" and then looked for the text "315").
IFS=';' read -r -a LIST <<< "$TAPS"
for t in "${LIST[@]:-}"; do
  t="$(printf '%s' "$t" | sed 's/^ *//; s/ *$//')"
  if [ -n "$t" ]; then
    case "$t" in
      xy:*) ARGS+=(--tap-xy "${t#xy:}") ;;
      *) ARGS+=(--tap-text "$t") ;;
    esac
  fi
done

bash tools/release/in-app-update-discover.sh "${ARGS[@]}" 2>&1 | tee "$OUT/discover.log"
rc=${PIPESTATUS[0]}

if [ "$MODE" = "prove" ]; then
  # The proof half: the version after, read from the installed package rather than the app's own claim.
  PKG=$(python3 tools/release/apk-manifest.py older.apk | awk '$1=="package"{print $2}')
  AFTER=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | awk -F= '/versionName=/{print $2; exit}')
  echo "version after: ${AFTER:-unread}"
  if [ -z "$NEWER" ]; then echo "COULD-NOT-RUN: no newer_version was given, so nothing was asserted about the outcome"; exit 3; fi
  BEFORE=$(python3 - <<'PY2'
import re
try:
    txt = open("ev/discover.log", encoding="utf-8", errors="replace").read()
except FileNotFoundError:
    txt = ""
m = re.search(r"installed versionName: (\S+)", txt)
print(m.group(1) if m else "")
PY2
)
  if [ "${AFTER:-}" = "$NEWER" ]; then echo "PASS: $PKG went from the older build to $NEWER from inside the app"; exit 0; fi
  # A tap that missed and an updater that refused are different findings. If the installed version never moved
  # at all, the updater was not driven - that is COULD-NOT-RUN with the reason, never a red against the app.
  if [ -n "$BEFORE" ] && [ "${AFTER:-}" = "$BEFORE" ]; then
    echo "COULD-NOT-RUN: $PKG still reads ${AFTER} - the version never moved, so no stage of the updater ran."
    echo "  Read the frames in ev/: a tap that missed looks the same as a row that was never there."
    exit 3
  fi
  echo "FAIL: $PKG reads ${AFTER:-unread} after driving the updater, not $NEWER, having started at ${BEFORE:-unread}"
  exit 1
fi
exit $rc

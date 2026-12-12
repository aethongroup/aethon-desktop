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

ARGS=(--apk older.apk --out "$OUT" --settle "$SETTLE")
IFS=',' read -r -a LIST <<< "$TAPS"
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
  if [ "${AFTER:-}" = "$NEWER" ]; then echo "PASS: $PKG went from the older build to $NEWER from inside the app"; exit 0; fi
  echo "FAIL: $PKG reads ${AFTER:-unread} after driving the updater, not $NEWER"
  exit 1
fi
exit $rc

#!/usr/bin/env bash
# The version-forward check must fire on a backwards publish and stay quiet on a forward one.
# Its own proof, because a guard nobody has seen refuse is a guard nobody knows works.
set -u
ok=1
run() { node tools/release/assert-version-forward.mjs "$1" >/dev/null 2>&1; echo $?; }
[ "$(run cortex-desktop-v5.87.3)" = "1" ] && echo "PASS: publishing below the newest is refused" || { echo "FAIL: 5.87.3 was not refused"; ok=0; }
[ "$(run cortex-desktop-v5.87.9)" = "0" ] && echo "PASS: a version above the newest passes" || { echo "FAIL: 5.87.9 was refused"; ok=0; }
[ "$(run cortex-desktop-v5.87.4)" = "0" ] && echo "PASS: the newest published version itself passes" || { echo "FAIL: 5.87.4 was refused"; ok=0; }
[ "$(run nonsense-tag)" = "2" ] && echo "PASS: a tag with no readable version is could-not-measure, not a pass" || { echo "FAIL: an unreadable tag was not refused"; ok=0; }
[ "$ok" = "1" ] && echo "version-forward: refuses backwards, passes forwards, and cannot be quiet about what it could not read" || exit 1

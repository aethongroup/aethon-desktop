#!/usr/bin/env bash
# The cap is a valve, not a deadline: the cover lifts on the page's own word and on nothing else.
#
# Run 48486379076 showed the emulator's WebView does not start the page until about 4.3 s after app
# start, so a 2500 ms cap lifted the cover onto a blank window for nearly three seconds - on exactly
# the device that needed the cover most. The rule now is: the cover lifts on the page's first signal,
# and the cap only names a page that never spoke.
#
# Both directions are checked, because a rule that can only ever wait is the same fault as a check
# that can only ever pass:
#   1. capstate reads a valve-fired launch as CAP_NO_REVEAL (the cover stayed);
#   2. capstate reads a cover that lifted anyway as CAP_AND_REVEAL (a red);
#   3. capstate refuses to invent a reading when the build logged no cap line;
#   4. the wrapper's own source cannot lift the cover from the cap, and its keep-on-screen condition
#      has no time bound left in it.
set -uo pipefail
cd "$(dirname "$0")/../../.." || exit 2
G=almahdy-android-src/gate
J=almahdy-android-src/app/src/main/java/com/aethon/almahdy/MainActivity.java
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
fail=0

printf 'I ALMAHDY : cap fired ms=8000 due ms=8000 late ms=0 pageCommitted=true contentReady=false\nI ALMAHDY : the page never spoke: no signal from the page 8000 ms after start\n' > "$TMP/valve.txt"
got=$(bash "$G/capstate.sh" "$TMP/valve.txt")
[ "${got%% *}" = "CAP_NO_REVEAL" ] || { echo "FAIL: a valve-fired launch read as '$got', expected CAP_NO_REVEAL"; fail=1; }

printf 'I ALMAHDY : cap fired ms=8000 due ms=8000 late ms=0 pageCommitted=true contentReady=false\nI ALMAHDY : reveal: cover fade starts ms=8010\n' > "$TMP/lifted.txt"
got=$(bash "$G/capstate.sh" "$TMP/lifted.txt")
[ "${got%% *}" = "CAP_AND_REVEAL" ] || { echo "FAIL: a cover that lifted anyway read as '$got', expected CAP_AND_REVEAL"; fail=1; }

printf 'I ALMAHDY : nothing about a cap here\n' > "$TMP/none.txt"
got=$(bash "$G/capstate.sh" "$TMP/none.txt")
[ "${got%% *}" = "NO_CAP_LINE" ] || { echo "FAIL: a log with no cap line read as '$got', expected NO_CAP_LINE"; fail=1; }

# 4. the wrapper: the cap block must not call revealPage, and the hold must not be time-bounded
CAPBLOCK=$(awk '/cap fired ms=/{f=1} f{print} f&&/SPLASH_CAP_MS\);/{exit}' "$J")
[ -n "$CAPBLOCK" ] || { echo "FAIL: the cap block was not found in $J"; fail=1; }
echo "$CAPBLOCK" | grep -q 'revealPage()' && { echo "FAIL: the cap still lifts the cover itself"; fail=1; }
echo "$CAPBLOCK" | grep -q 'the page never spoke' || { echo "FAIL: the cap does not name the page that never spoke"; fail=1; }
grep -q 'SPLASH_CAP_MS = 8000' "$J" || { echo "FAIL: the valve is not set to 8000 ms"; fail=1; }
grep -q 'SystemClock.uptimeMillis() - createdMs < SPLASH_CAP_MS' "$J" \
  && { echo "FAIL: the hold is still time-bounded, so the splash can lift onto a blank window"; fail=1; }
grep -q 'return !contentReady;' "$J" || { echo "FAIL: the hold is not the page's own word alone"; fail=1; }

[ "$fail" = "0" ] && echo "PASS: the valve names a page that never spoke and never lifts the cover, and the hold has no deadline"
exit "$fail"

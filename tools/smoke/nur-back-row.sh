#!/bin/bash
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install python3 \
  || { echo "FAIL: this gate cannot measure anything without python3"; exit 3; }
# The back row, on whatever APK the smoke run installed: open a story, come back, twice.
#
# Why it is its own script: the gate's back row lives inside a build, and the thing that has to be
# proven before an APK goes to a person is the back behaviour of the bytes on the release. So the
# same drive runs here, on the published file, from the smoke workflow's `drive` input.
#
# The wait is for the thing being waited for, not for a clock. The first version slept ten seconds
# after the relaunch and then dumped, and on 10 Dec it found an empty page and reported NOT
# MEASURED - a wait that expires on a timer is the same fault as a probe with a fixed timeout.
# This polls the dump until the page has text in it, and says what it saw when it gives up.
#
# Verdicts: 0 pass, 1 a row failed, 3 nothing could be measured. A could-not-measure is not a pass.
set -uo pipefail
# defaulted-input-ok: this script exists for Nur and names its package; the value is printed on the
# first row so a caller who meant another package sees which one was measured.
PKG=${PKG:-com.aethon.nur}
ACT=$PKG/.MainActivity
HERE=$(cd "$(dirname "$0")" && pwd)
READER="$HERE/../../nur-android-src/gate/screen.py"
OUT=${OUT:-ev/back}
MAX_WAIT=${MAX_WAIT:-40}
mkdir -p "$(dirname "$OUT")"

dump_ui() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml "$1" >/dev/null 2>&1; }
sig() { python3 "$READER" --signature "$1" 2>/dev/null; }
# defaulted-input-ok: an unreadable dump gives 0 text nodes, which fails the "is the page there"
# comparison rather than passing it.
nodes() { sig "$1" | sed -n 's/^n=\([0-9]*\).*/\1/p'; }
in_front() { adb shell dumpsys window 2>/dev/null | grep -q "$PKG/$PKG.MainActivity"; }

# Wait for the page to have text in the tree, and say what happened either way.
wait_for_text() { # <dump> <label>
  local out=$1 label=$2 waited=0 n=0
  while [ "$waited" -lt "$MAX_WAIT" ]; do
    # The app must be in front as well as have text: the launcher's own home screen is full of text,
    # so a count alone would call a launcher a page.
    if in_front; then
      dump_ui "$out"
      # defaulted-input-ok: an unreadable dump gives 0 text nodes, which fails the "is the page there"
      # comparison below rather than passing it.
      n=$(nodes "$out"); n=${n:-0}
    fi
    if [ "$n" -ge 5 ] && in_front; then
      echo "    $label: the page drew - $n text node(s) after ${waited}s"
      return 0
    fi
    sleep 2; waited=$((waited+2))
  done
  echo "    $label: NO TEXT after ${MAX_WAIT}s (last dump had ${n} text node(s)) - waited for the page, not for a clock"
  return 1
}

echo "--- back from a story, twice (package $PKG)"
if ! in_front; then
  echo "    the app is not in front; starting it"
  adb shell am start -n "$ACT" >/dev/null 2>&1 || true
fi
if ! wait_for_text "$OUT-home.xml" "home"; then
  echo "NOT MEASURED: the home page never had text to tap"
  exit 3
fi
HOME_SIG=$(sig "$OUT-home.xml")
echo "    home page: $HOME_SIG"

RC=0
for round in 1 2; do
  CARD=$(python3 "$READER" --first-card "$OUT-home.xml" 2>/dev/null)
  if [ -z "$CARD" ]; then
    echo "  round $round: NOT MEASURED - no card in $OUT-home.xml"
    RC=3; break
  fi
  set -- $CARD; CX=$1; CY=$2; shift 2
  echo "  round $round: opening the card at $CX,$CY (\"$*\")"
  adb shell input tap "$CX" "$CY"
  if ! wait_for_text "$OUT-story-$round.xml" "story $round"; then
    echo "  round $round: NOT MEASURED - the story screen never drew, so back was never reached"
    RC=3; break
  fi
  if [ "$(sig "$OUT-story-$round.xml")" = "$HOME_SIG" ]; then
    echo "  round $round: FAIL - the tap opened nothing; the screen is still the home page"
    RC=1; break
  fi
  adb shell input keyevent KEYCODE_BACK; sleep 3
  if ! in_front; then
    echo "  round $round: FAIL - back from a story left the app"
    RC=1; break
  fi
  if ! wait_for_text "$OUT-back-$round.xml" "back $round"; then
    echo "  round $round: NOT MEASURED - after back the screen had no text, so it cannot be compared"
    RC=3; break
  fi
  if [ "$(sig "$OUT-back-$round.xml")" != "$HOME_SIG" ]; then
    echo "  round $round: FAIL - back from a story did not return to the home page"
    RC=1; break
  fi
  echo "  round $round: PASS - the card opened a story and back returned to the same home page"
done

case $RC in
  0) echo "PASS: two round trips into a story and back, with the app in front both times" ;;
  3) echo "NOT MEASURED: back from a story was not proven (see the line above)" ;;
  *) echo "FAIL: back from a story did not work" ;;
esac
exit $RC

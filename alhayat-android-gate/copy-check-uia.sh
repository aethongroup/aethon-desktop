#!/bin/sh
# Does the copy button put the lesson's bytes on the phone's clipboard? Measured without the WebView socket.
#
# The socket route failed twice (runs 51606892294 and 51608365175): the app opened, the process was alive,
# and no webview_devtools_remote socket ever appeared, so the page could never be driven and the clipboard
# was never written to. This takes the other road - the same road the rest of the gate already uses:
#   * find the Copy button by its own label in the accessibility tree (ui-node.py, the reader the entry
#     form uses), tap its centre;
#   * read the app's own line back out of logcat, which the shipped code prints itself:
#         copy-verify: wrote=<chars> read=<chars> same=true|false
# The app proving itself on the device it runs on is better evidence than a harness asserting on its behalf.
#
#   PKG=<package> sh alhayat-android-gate/copy-check-uia.sh
# Exit: 0 measured and equal, 1 measured and different, 3 could not measure.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
PKG="${PKG:-}"
[ -n "$PKG" ] || { echo "COULD-NOT-RUN: no package name was given"; exit 3; }
FAILS=0; UNMEASURED=0
note() { echo "  $*"; }
un() { echo "COULD-NOT-RUN: $1"; UNMEASURED=$((UNMEASURED+1)); }
bad() { echo "FAIL: $1"; FAILS=$((FAILS+1)); }
finish() {
  echo "=== copy check (uiautomator): $FAILS failing, $UNMEASURED could not run"
  [ "$FAILS" -eq 0 ] && [ "$UNMEASURED" -eq 0 ] && { echo "PASS: the phone's clipboard held the lesson's bytes, measured by the app itself"; exit 0; }
  [ "$UNMEASURED" -gt 0 ] && exit 3
  exit 1
}

COMP=$(adb shell cmd package resolve-activity --brief "$PKG" 2>/dev/null | tr -d '\r' | tail -1)
[ -n "$COMP" ] || { un "the device named no launchable activity for $PKG"; finish; }

note "opening $COMP and letting it settle"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 1
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -n "$COMP" >/dev/null 2>&1 || true
sleep "${SETTLE_SECONDS:-8}"

# The code screen is where the Copy button lives. If the app opens on the entry form, the button is not in
# the tree and this says so rather than tapping a fraction and calling it a measurement.
mkdir -p ev
FOUND=""
for attempt in 1 2 3; do
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
  adb pull /sdcard/ui.xml "ev/copy-$attempt.xml" >/dev/null 2>&1 || true
  if [ -s "ev/copy-$attempt.xml" ]; then
    # What screen is this? The entry form and the room are different screens, and a dump of the form can
    # never hold a Copy control. "No Copy control" about the form is true and useless; naming the screen is
    # what tells the next reader whether the app failed or the pass never got to the room at all.
    if grep -q 'What is your name?\|Enter the room\|PIN, 4 to 8 digits' "ev/copy-$attempt.xml" 2>/dev/null; then
      ENTRY="the entry form, which carries 'What is your name?', the PIN field and 'Enter the room'"
    fi
    XY=$(python3 "$HERE/ui-node.py" "ev/copy-$attempt.xml" --button 'نسخ|copy' 2>/dev/null) || XY=""
    if [ -n "$XY" ]; then
      note "the Copy button is on the screen and the dump labels it '$(printf '%s' "$XY" | cut -f2)'"
      FOUND="$XY"
      break
    fi
  fi
  note "no Copy control on the dump yet (attempt $attempt); waiting"
  sleep 4
done
[ -n "$FOUND" ] || {
  if [ -n "$ENTRY" ]; then
    un "the screen the app opened on is $ENTRY, not a room, so no room was reached, there is no lesson on screen, and the clipboard was never written to"
  else
    un "no control labelled Copy/نسخ was in the accessibility tree of a screen that is not the entry form, so nothing was tapped and the clipboard was never written to"
  fi
  finish
}

adb shell input tap "$(printf '%s' "$FOUND" | awk '{print $1}')" "$(printf '%s' "$FOUND" | awk '{print $2}')" >/dev/null 2>&1 || true
sleep 3

LINE=$(adb logcat -d 2>/dev/null | tr -d '\r' | grep -o 'copy-verify: wrote=[0-9]* read=[0-9]* same=[a-z]*' | tail -1)
[ -n "$LINE" ] || { un "the app printed no copy-verify line after the tap, so the clipboard was not read back"; finish; }
note "the app's own line: $LINE"
WROTE=$(printf '%s' "$LINE" | sed -n 's/.*wrote=\([0-9]*\).*/\1/p')
READ=$(printf '%s' "$LINE" | sed -n 's/.*read=\([0-9]*\).*/\1/p')
SAME=$(printf '%s' "$LINE" | sed -n 's/.*same=\([a-z]*\).*/\1/p')
if [ "${WROTE:-0}" -gt 0 ] && [ "${READ:-0}" -gt 0 ] && [ "$SAME" = "true" ]; then
  echo "PASS: the phone's clipboard held the lesson's bytes - wrote $WROTE, read $READ, same=true"
  exit 0
fi
bad "the app wrote $WROTE character(s), read $READ back, same=$SAME"
finish

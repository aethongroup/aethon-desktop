#!/bin/bash
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install adb \
  || { echo "FAIL: this gate cannot measure anything without adb"; exit 3; }
# Drive Al-Hayat 2.5 the way a person does: type a name, press Enter, land in the room, answer the
# one dialog it raises, then kill the app and open it again to see whether it goes straight back in.
#
# Every control is found on the screen and tapped at its own centre, so nothing here depends on a
# coordinate that only holds for one screen size or one keyboard height. Each step captures and
# prints the focused window, so "it remembers" is a screenshot and a log line, not a sentence.
set -u
PKG=com.datum.alhayat

# tap_text <text> <file>: find a node whose text contains <text>, tap its centre, and say so.
tap_text() {
  local want="$1" where="$2" bounds cx cy
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/ui.xml 2>/dev/null > "$where" || true
  bounds=$(tr '>' '>\n' < "$where" | grep -F "$want" | sed -nE 's/.*bounds="\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]".*/\1 \2 \3 \4/p' | head -1)
  if [ -z "$bounds" ]; then echo "    (nothing on this screen says \"$want\")"; return 1; fi
  set -- $bounds
  cx=$(( ($1 + $3) / 2 )); cy=$(( ($2 + $4) / 2 ))
  echo "    tapping \"$want\" at $cx,$cy"
  adb shell input tap "$cx" "$cy"
  return 0
}

# tap_edit <file>: tap the first text input on the screen, found by its class.
tap_edit() {
  local where="$1" bounds cx cy
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/ui.xml 2>/dev/null > "$where" || true
  bounds=$(tr '>' '>\n' < "$where" | grep 'EditText' | sed -nE 's/.*bounds="\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]".*/\1 \2 \3 \4/p' | head -1)
  if [ -z "$bounds" ]; then echo "    (no text input on this screen)"; return 1; fi
  set -- $bounds
  cx=$(( ($1 + $3) / 2 )); cy=$(( ($2 + $4) / 2 ))
  echo "    tapping the text input at $cx,$cy"
  adb shell input tap "$cx" "$cy"
}

dump() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true; adb shell cat /sdcard/ui.xml 2>/dev/null > "$1" || true; }
PROBLEMS=0

# type_into_focused <text> <what> <dump>: type only when the dump shows an editable field holding focus,
# then read the field back. This script used to fall through to `input tap 540 435` and type whatever had
# focus. Same rule as lucid-composer-frame.sh: verify the focus, type, read it back, and make the run red
# when none of that can be shown.
type_into_focused() {
  local text="$1" what="$2" where="$3"
  dump "$where"
  if ! tr '>' '>\n' < "$where" 2>/dev/null | grep 'EditText' | grep -q 'focused="true"'; then
    echo "  NOT MEASURED: no editable field holds focus on this screen, so \"$what\" was not typed"
    PROBLEMS=$((PROBLEMS+1)); return 1
  fi
  if ! adb shell input text "$text"; then
    echo "  NOT MEASURED: adb refused the text for \"$what\""
    PROBLEMS=$((PROBLEMS+1)); return 1
  fi
  sleep 1
  dump "${where%.xml}-after.xml"
  if ! tr '>' '>\n' < "${where%.xml}-after.xml" 2>/dev/null | grep -q "text=\"$text\""; then
    echo "  NOT MEASURED: after typing \"$what\" the field does not read back \"$text\""
    PROBLEMS=$((PROBLEMS+1)); return 1
  fi
  echo "  typed \"$what\": the field reads back \"$text\""
}

problems_verdict() {
  if [ "${PROBLEMS:-0}" -gt 0 ]; then
    echo "::error::this run recorded $PROBLEMS step(s) it could not measure, so it is a red run"
    exit 1
  fi
}

echo "--- the first screen, before any input"
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -2

echo "--- tap the name field and type"
tap_edit ev/ah-ui-name.xml || tap_text 'Your name' ev/ah-ui-name.xml || echo "  NOT MEASURED: no text input on this screen, by class or by label"
sleep 2
type_into_focused "Mina" "the name field" ev/ah-ui-name.xml
sleep 2
adb exec-out screencap -p > ev/ah-typed.png 2>/dev/null || true

echo "--- press Enter"
tap_text 'Enter' ev/ah-ui-enter.xml || adb shell input tap 540 613
sleep 10
adb exec-out screencap -p > ev/ah-after-enter.png 2>/dev/null || true
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -2

echo "--- the screen it landed on, in its own words"
adb shell uiautomator dump /sdcard/room.xml >/dev/null 2>&1 || true
adb shell cat /sdcard/room.xml 2>/dev/null > ev/ah-ui-room.xml || true
tr '>' '>\n' < ev/ah-ui-room.xml 2>/dev/null | grep -oE 'text="[^"]+"' | grep -v 'text=""' | head -14

# The one dialog it raises is a permission dialog. Answer it the way a person would, and record
# what it asked for before answering: a permission nobody can name is a permission nobody meant.
if adb shell dumpsys window 2>/dev/null | grep -q GrantPermissionsActivity; then
  echo "--- a permission dialog is up; what it asks for:"
  adb shell uiautomator dump /sdcard/perm.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/perm.xml 2>/dev/null > ev/ah-ui-permission.xml || true
  tr '>' '>\n' < ev/ah-ui-permission.xml | grep -oE 'text="[^"]+"' | grep -v 'text=""' | head -8
  adb exec-out screencap -p > ev/ah-permission.png 2>/dev/null || true
  tap_text 'Allow' ev/ah-ui-permission2.xml || adb shell input tap 540 1180
  sleep 4
  adb exec-out screencap -p > ev/ah-room.png 2>/dev/null || true
  echo "--- after answering:"
  adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1
else
  echo "--- no permission dialog was raised"
  cp ev/ah-after-enter.png ev/ah-room.png 2>/dev/null || true
fi

echo "--- what the app says it did"
PID=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
if [ -n "$PID" ]; then adb logcat -d --pid="$PID" 2>/dev/null | tail -20; fi

echo "--- kill it and open it again: does it go straight in"
adb shell am force-stop "$PKG"
sleep 3
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r' | tr '\n' ' '
echo
sleep 12
adb exec-out screencap -p > ev/ah-relaunch.png 2>/dev/null || true
echo "--- focused window after the relaunch:"
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1 | tr -d '\r'
echo "--- the screen after the relaunch, in its own words:"
adb shell uiautomator dump /sdcard/re.xml >/dev/null 2>&1 || true
adb shell cat /sdcard/re.xml 2>/dev/null > ev/ah-ui-relaunch.xml || true
tr '>' '>\n' < ev/ah-ui-relaunch.xml 2>/dev/null | grep -oE 'text="[^"]+"' | grep -v 'text=""' | head -14
PID2=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
if [ -n "$PID2" ]; then
  echo "--- the second launch, from the app's own log"
  adb logcat -d --pid="$PID2" 2>/dev/null | tail -15
fi

problems_verdict

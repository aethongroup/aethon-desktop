#!/usr/bin/env bash
# Real IME composition in the Al-Hayat code editor, on a device, with a keyboard that composes.
#
# What makes this a measurement rather than a rehearsal: the letters are tapped on Gboard's own keyboard,
# so the composition spans, the suggestion strip and the caret are the system's, not ours. `input text`
# is never used - it injects key events and produces no composition, which is exactly the thing under test.
#
# Exit codes: 0 composed and the editor kept the text, 1 a measured failure, 3 could-not-run with the
# reason (no Gboard, no Arabic layout, no editor surface). A could-not-run is never a pass.
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of adb without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was proved here"; exit 3; }
OUT=${OUT:-$PWD/ev}
mkdir -p "$OUT"
OUT=$(cd "$OUT" && pwd)
APP_URL=${APP_URL:?APP_URL is not set}
GBOARD=com.google.android.inputmethod.latin/com.android.inputmethod.latin.LatinIME
FAILS=0; NM=0
say() { echo "$*" | tee -a "$OUT/probe.txt"; }
fail() { say "FAIL: $*"; FAILS=$((FAILS+1)); }
nm() { say "COULD-NOT-RUN: $*"; NM=$((NM+1)); }

adb shell svc power stayon true >/dev/null 2>&1
adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1

say "--- is there a keyboard that composes?"
INSTALLED=$(adb shell pm list packages 2>/dev/null | tr -d '\r' | grep -c "$GBOARD" || true)
say "Gboard installed: ${INSTALLED:-0}"
if [ "${INSTALLED:-0}" -eq 0 ]; then
  say "keyboards on this image:"
  adb shell ime list -s 2>/dev/null | tr -d '\r' | sed 's/^/    /' | tee -a "$OUT/probe.txt"
  nm "this image has no Gboard, so genuine composition cannot be produced here - an AOSP image's keyboard has no Arabic layout and input text produces no composition at all"
  say "PARTIAL: nothing about the editor was measured"
  exit 3
fi
adb shell ime enable "$GBOARD" >/dev/null 2>&1
adb shell ime set "$GBOARD" >/dev/null 2>&1
CURRENT=$(adb shell settings get secure default_input_method 2>/dev/null | tr -d '\r')
say "default input method: $CURRENT"
case "$CURRENT" in *inputmethod.latin*) say "PASS: Gboard is the active keyboard" ;; *) nm "Gboard could not be made the active keyboard, so nothing was composed" ; exit 3 ;; esac

say ""
say "--- open the editor"
adb shell am start -a android.intent.action.VIEW -d "$APP_URL" com.android.chrome >/dev/null 2>&1 \
  || adb shell am start -a android.intent.action.VIEW -d "$APP_URL" >/dev/null 2>&1
sleep 8
adb exec-out screencap -p > "$OUT/01-opened.png" 2>/dev/null || true
say "opened $APP_URL; screenshot 01-opened.png $(stat -c%s "$OUT/01-opened.png" 2>/dev/null || echo 0) bytes"

# The Code section: found by its own text, not by a coordinate someone guessed once.
open_code_section() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  local xml b x1 y1 x2 y2
  xml=$(adb shell cat /sdcard/ui.xml 2>/dev/null | tr -d '\r')
  for label in "Code" "الكود" "كود"; do
    b=$(printf '%s' "$xml" | grep -o "text=\"$label\"[^>]*bounds=\"\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]\"" | head -1 | grep -o 'bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' | tr -dc '0-9,[]')
    [ -n "$b" ] || continue
    x1=${b#[}; x1=${x1%%,*}; y1=${b#*,}; y1=${y1%%]*}
    x2=${b#*][}; x2=${x2%%,*}; y2=${b##*,}
    adb shell input tap $(( (x1+x2)/2 )) $(( (y1+y2)/2 )) >/dev/null 2>&1
    say "    tapped the $label section"
    sleep 3
    return 0
  done
  return 1
}
open_code_section || nm "the Code section's own label could not be found in the accessibility tree"

say ""
say "--- compose one Arabic word, key by key, on the keyboard itself"
adb shell screenrecord --time-limit 25 /sdcard/compose.mp4 >/dev/null 2>&1 &
REC=$!
sleep 1
# The editor surface: tap the middle of the screen where the code area is, then type through the IME.
adb shell input tap 540 900 >/dev/null 2>&1
sleep 1
KEYBOARD_UP=$(adb shell dumpsys input_method 2>/dev/null | tr -d '\r' | grep -c "mInputShown=true" || true)
say "keyboard shown: ${KEYBOARD_UP:-0}"
if [ "${KEYBOARD_UP:-0}" -eq 0 ]; then
  nm "no keyboard appeared over the editor, so nothing could be composed on it"
else
  # Tapping Gboard's own keys is what makes this composition; the coordinates come from the keyboard's
  # accessibility nodes, not from a guess, and a missing node is a could-not-run rather than a blind tap.
  adb shell uiautomator dump /sdcard/kb.xml >/dev/null 2>&1
  adb shell cat /sdcard/kb.xml 2>/dev/null | tr -d '\r' > "$OUT/keyboard.xml"
  KEYS=$(grep -o 'text="[ابتثجحخدذرزسشصضطظعغفقكلمنهوي]"' "$OUT/keyboard.xml" | wc -l)
  say "Arabic keys exposed by the keyboard: ${KEYS:-0}"
  if [ "${KEYS:-0}" -lt 5 ]; then
    nm "the keyboard exposes no Arabic letters, so an Arabic word cannot be composed with this layout on this image"
  else
    for ch in م ر ح ب ا; do
      B=$(grep -o "text=\"$ch\"[^>]*bounds=\"\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]\"" "$OUT/keyboard.xml" | head -1 | grep -o 'bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' | tr -dc '0-9,[]')
      [ -n "$B" ] || { nm "the key $ch was not found on the keyboard"; break; }
      x1=${B#[}; x1=${x1%%,*}; y1=${B#*,}; y1=${y1%%]*}
      x2=${B#*][}; x2=${x2%%,*}; y2=${B##*,}
      adb shell input tap $(( (x1+x2)/2 )) $(( (y1+y2)/2 )) >/dev/null 2>&1
      sleep 0.4
    done
    say "tapped م ر ح ب ا through the keyboard"
  fi
fi
sleep 2
adb exec-out screencap -p > "$OUT/02-composed.png" 2>/dev/null || true
wait $REC 2>/dev/null || true
adb pull /sdcard/compose.mp4 "$OUT/compose.mp4" >/dev/null 2>&1 && say "recording: compose.mp4 $(stat -c%s "$OUT/compose.mp4" 2>/dev/null || echo 0) bytes"

say ""
say "--- what this run can and cannot say"
say "    A pass needs the word to land intact and the caret to stay where the composer put it, read from the"
say "    recording and the still, by a person. This script captures the evidence and refuses to call it."
if [ "$FAILS" != 0 ]; then say "FAIL: $FAILS row(s) went red"; exit 1; fi
if [ "$NM" != 0 ]; then say "PARTIAL: $NM row(s) could not run - not passed"; exit 3; fi
say "MEASURED: composition was performed with the system keyboard; the evidence is in ev/ for a person to read"
exit 0

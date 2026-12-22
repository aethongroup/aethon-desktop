#!/usr/bin/env bash
# Two frames of the composer, from the installed APK: empty, and with text typed.
#
#   tools/device/lucid-composer-frame.sh <apk> <out-dir>
#
# The question is placement, not behaviour: while the field is empty the call button must sit where
# the send button sits, and the send button must appear in that same spot once there is text. That
# was proved in headless Chrome at 390 and 1440; this takes the two frames from the shipped app on
# a phone-sized emulator, which is the part that was never done.
#
# It records; it does not judge. The frames are the evidence, and each one is accompanied by a
# window record and a page dump so "the composer is off screen" and "the frame was taken too early"
# are different rows rather than one guess.
set -u
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of adb without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was proved here"; exit 3; }

APK=${1:?usage: lucid-composer-frame.sh <apk> <out-dir>}
OUT=${2:?usage: lucid-composer-frame.sh <apk> <out-dir>}
PKG=com.aethon.lucid
mkdir -p "$OUT"

[ -f "$APK" ] || { echo "COULD-NOT-RUN: no APK at $APK, so nothing was photographed"; exit 3; }
adb get-state >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no device is attached"; exit 3; }

echo "== the installed app"
adb install -r "$APK" > "$OUT/install.txt" 2>&1 || { echo "FAIL: the APK would not install"; cat "$OUT/install.txt"; exit 1; }
adb shell pm list packages | grep -qx "package:$PKG" || { echo "FAIL: $PKG is not installed"; exit 1; }
adb shell am force-stop "$PKG" >/dev/null 2>&1
adb logcat -c
adb shell am start -n "$PKG/.MainActivity" > "$OUT/start.txt" 2>&1 || { echo "FAIL: the app would not start"; cat "$OUT/start.txt"; exit 1; }

# The opening screen is its own overlay: 1.15s to be gone by design, and the page still has to load.
# Read the size rather than assuming it, because the frame is only comparable at a known width.
for i in $(seq 1 30); do
  sleep 1
  W=$(adb shell wm size 2>/dev/null | sed -n 's/.*Physical size: \([0-9]*\)x\([0-9]*\).*/\1/p' | tr -d '\r')
  if adb logcat -d 2>/dev/null | grep -q "LUCID: built"; then break; fi
done
W=$(adb shell wm size 2>/dev/null | sed -n 's/.*Physical size: \([0-9]*\)x\([0-9]*\).*/\1/p' | tr -d '\r')
H=$(adb shell wm size 2>/dev/null | sed -n 's/.*Physical size: [0-9]*x\([0-9]*\).*/\1/p' | tr -d '\r')
echo "   screen ${W:-NOT READ}x${H:-NOT READ}"

shot() { # name
  adb exec-out screencap -p > "$OUT/$1.png" 2>/dev/null || true
  if [ -s "$OUT/$1.png" ]; then
    echo "   $1.png ($(stat -c%s "$OUT/$1.png") bytes)"
  else
    echo "   $1.png COULD NOT BE TAKEN"
  fi
  adb shell uiautomator dump /sdcard/ui-$1.xml >/dev/null 2>&1 || true
  adb pull /sdcard/ui-$1.xml "$OUT/ui-$1.xml" >/dev/null 2>&1 || true
  adb shell dumpsys window 2>/dev/null | grep -E 'mCurrentFocus|mFocusedApp' > "$OUT/window-$1.txt" 2>/dev/null || true
}

echo "== empty"
sleep 3
# A first launch puts Android's own notification prompt over the middle of the screen. It is not the
# composer and it eats the tap, so it is answered the way a person answers it before the frame.
if adb shell uiautomator dump /sdcard/ui-first.xml >/dev/null 2>&1 && adb pull /sdcard/ui-first.xml "$OUT/ui-first.xml" >/dev/null 2>&1; then
  if grep -q "DON.T ALLOW" "$OUT/ui-first.xml" 2>/dev/null; then
    XY=$(python3 - "$OUT/ui-first.xml" <<'PY'
import sys, xml.etree.ElementTree as ET
r = ET.parse(sys.argv[1]).getroot()
for n in r.iter('node'):
    t = (n.get('text') or '').replace('’', "'")
    if "DON'T ALLOW" in t:
        b = n.get('bounds')
        l, tp = b.split('][')[0].strip('[').split(',')
        rr, bo = b.split('][')[1].strip(']').split(',')
        print((int(l) + int(rr)) // 2, (int(tp) + int(bo)) // 2)
        break
PY
)
    if [ -n "${XY:-}" ]; then
      adb shell input tap $XY >/dev/null 2>&1
      echo "   answered the notification prompt at $XY"
      sleep 2
    fi
  fi
fi
shot composer-empty

echo "== typing into the composer"
# The composer is at the bottom of the page. Tap where it is, then type: no JS bridge is added to
# the release APK for this, so the input path is the same one a thumb uses.
if [ -n "${W:-}" ] && [ -n "${H:-}" ]; then
  # The composer is a capsule across the bottom of the page. Its centre, from the frame the empty
  # shot just took, is about 62% across and 78% down - a ratio rather than a pixel guess, because the
  # first attempt tapped 150px above the bottom edge, which on this image is the system's gesture
  # area, and the text never reached the field.
  adb shell input tap $((W * 62 / 100)) $((H * 78 / 100)) >/dev/null 2>&1
  sleep 2
  if adb shell uiautomator dump /sdcard/ui-focus.xml >/dev/null 2>&1 && adb pull /sdcard/ui-focus.xml "$OUT/ui-focus.xml" >/dev/null 2>&1; then
    if grep -q 'focused="true"' "$OUT/ui-focus.xml"; then
      echo "   the page has focus; typing"
      adb shell input text "hello" >/dev/null 2>&1
      sleep 2
      # The keyboard covers the composer in this build, so the "with text" frame has to be taken with
      # the keyboard away - otherwise the frame proves the keyboard, not the composer. ESC closes the
      # IME without touching the app; a back key is only sent if the IME is still up, because a back
      # with no keyboard open leaves the app entirely (run 49512454385 ended on the launcher).
      adb shell input keyevent 111 >/dev/null 2>&1
      sleep 1
      if adb shell dumpsys input_method 2>/dev/null | grep -q "mInputShown=true"; then
        echo "   the keyboard was still up after ESC; closing it with back while it is open"
        adb shell input keyevent 4 >/dev/null 2>&1
        sleep 1
      fi
      adb shell dumpsys input_method 2>/dev/null | grep -o "mInputShown=[a-z]*" | head -1
    else
      echo "   COULD NOT FOCUS: nothing in the page took focus after the tap, so no text was typed"
    fi
  fi
  shot composer-text
else
  echo "COULD-NOT-RUN: the screen size could not be read, so there was nowhere to tap"
fi

echo
echo "RECORDED, NOT JUDGED: two frames of the composer from the installed app. Whether the call"
echo "button and the send button share one spot is read from the frames, not from this script."

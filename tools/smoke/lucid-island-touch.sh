#!/bin/bash
# Answer the one question the code cannot: does a tap just outside the LUCID island reach the app
# underneath it, and does a tap inside the island stop there?
#
# The in-app screen draws a preview pill, so the overlay only exists once "START THE ISLAND" is
# tapped. Nothing before that point tests an overlay, which is why this script taps it first and
# then proves the window exists before it starts tapping around.
#
# The app underneath is the calculator, because a digit it accepts is on the screen as a number:
# "did the tap land" becomes something a screenshot can answer, not something a log has to be
# trusted for. Settings search is the fallback if this image has no calculator.
set -u
PKG=dev.lucid.island
ev() { mkdir -p ev; }

echo "--- screen $(adb shell wm size 2>/dev/null | tr -d '\r')"

echo "--- granting SYSTEM_ALERT_WINDOW through appops"
adb shell appops set "$PKG" SYSTEM_ALERT_WINDOW allow
adb shell appops get "$PKG" SYSTEM_ALERT_WINDOW | tr -d '\r' || true

echo "--- relaunching with the permission held"
adb shell am force-stop "$PKG"
sleep 2
adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r' | head -3
sleep 8
ev; adb exec-out screencap -p > ev/lucid-1-inapp.png 2>/dev/null || true

echo "--- finding the button on the screen the app draws"
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
adb shell cat /sdcard/ui.xml 2>/dev/null | tr '>' '>\n' | grep -iE 'START THE ISLAND|text="[^"]+"' | sed -E 's/.*text="([^"]*)".*bounds="([^"]*)".*/text=\1 bounds=\2/' | head -12
BTN=$(adb shell cat /sdcard/ui.xml 2>/dev/null | tr '>' '>\n' | grep -i 'START THE ISLAND' | sed -nE 's/.*bounds="\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]".*/\1 \2 \3 \4/p' | head -1)
if [ -z "$BTN" ]; then
  echo "FAIL: the screen the app draws offers no START THE ISLAND control, so there is no overlay to test"
  adb shell dumpsys activity activities 2>/dev/null | grep -E "mResumedActivity" | head -2
  exit 1
fi
set -- $BTN
X=$(( ($1 + $3) / 2 )); Y=$(( ($2 + $4) / 2 ))
echo "--- tapping START THE ISLAND at $X,$Y"
adb shell input tap "$X" "$Y"
sleep 6
ev; adb exec-out screencap -p > ev/lucid-2-started.png 2>/dev/null || true

echo "--- windows the app owns after starting"
adb shell dumpsys window windows 2>/dev/null | grep -E "Window\{.*$PKG" | head -8
echo "--- focused window:"
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus|mFocusedApp" | head -2 | tr -d '\r'
FRAME=$(adb shell dumpsys window windows 2>/dev/null | grep -A6 "Window\{.*$PKG" | grep -oE 'mFrame=\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | head -1)
echo "--- the island's own frame: ${FRAME:-none found}"

echo "--- the app underneath: a calculator, or Settings if this image has none"
CALC=""
for p in com.google.android.calculator com.android.calculator2; do
  R=$(adb shell cmd package resolve-activity --brief "$p" 2>/dev/null | tail -1 | tr -d '\r')
  case "$R" in */*) CALC="$R"; break;; esac
done
if [ -n "$CALC" ]; then
  echo "--- putting $CALC in front"
  adb shell am start -W -n "$CALC" 2>&1 | tr -d '\r' | head -2
  UNDER=calc
else
  echo "--- no calculator on this image; Settings search stands in"
  adb shell am start -W -n com.android.settings/.Settings 2>&1 | tr -d '\r' | head -2
  UNDER=settings
fi
sleep 5
ev; adb exec-out screencap -p > ev/lucid-3-underneath.png 2>/dev/null || true
echo "--- focused window with the other app in front:"
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1 | tr -d '\r'
echo "--- windows the app still owns while it is not focused:"
adb shell dumpsys window windows 2>/dev/null | grep -E "Window\{.*$PKG" | head -8

# The outside tap lands on a calculator digit: the digit shows on the display if the tap reached
# the app, and the key is far from a centred pill. The key's bounds come from the app itself, so
# the coordinate is the calculator's, not a guess at a screen size.
if [ "$UNDER" = calc ]; then
  adb shell uiautomator dump /sdcard/calc.xml >/dev/null 2>&1 || true
  KEY=$(adb shell cat /sdcard/calc.xml 2>/dev/null | tr '>' '>\n' | grep -E 'content-desc="7"|text="7"' | sed -nE 's/.*bounds="\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]".*/\1 \2 \3 \4/p' | head -1)
  if [ -n "$KEY" ]; then
    set -- $KEY
    OX=$(( ($1 + $3) / 2 )); OY=$(( ($2 + $4) / 2 ))
  else
    OX=$(( W / 6 )); OY=$(( H * 3 / 4 ))
  fi
else
  OX=$(( W / 2 )); OY=$(( H / 8 ))
fi
echo "--- TAP OUTSIDE the island: the digit 7 at $OX,$OY on a ${W}x${H} screen"
adb shell input tap "$OX" "$OY"
sleep 3
ev; adb exec-out screencap -p > ev/lucid-4-tap-outside.png 2>/dev/null || true
echo "--- what the app underneath shows after the outside tap:"
adb shell uiautomator dump /sdcard/ui2.xml >/dev/null 2>&1 || true
adb shell cat /sdcard/ui2.xml 2>/dev/null | tr '>' '>\n' | grep -oE 'text="[^"]+"' | grep -v 'text=""' | head -12
echo "--- keyboard after the outside tap:"
adb shell dumpsys input_method 2>/dev/null | grep -E "mInputShown" | head -1 | tr -d '\r'

# Now the island itself: its own frame if the window manager gave one, else mid-screen.
if [ -n "$FRAME" ]; then
  IX=$(printf '%s' "$FRAME" | sed -nE 's/mFrame=\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]/\1 \3/p' | awk '{print int(($1+$2)/2)}')
  IY=$(printf '%s' "$FRAME" | sed -nE 's/mFrame=\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]/\2 \4/p' | awk '{print int(($1+$2)/2)}')
else
  IX=$OX; IY=$(( H / 2 ))
fi
echo "--- TAP INSIDE the island at $IX,$IY"
adb shell input tap "$IX" "$IY"
sleep 3
ev; adb exec-out screencap -p > ev/lucid-5-tap-inside.png 2>/dev/null || true
echo "--- what the app underneath shows after the inside tap:"
adb shell uiautomator dump /sdcard/ui3.xml >/dev/null 2>&1 || true
adb shell cat /sdcard/ui3.xml 2>/dev/null | tr '>' '>\n' | grep -oE 'text="[^"]+"' | grep -v 'text=""' | head -12
echo "--- focused window after the inside tap:"
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1 | tr -d '\r'

echo "--- the app's own last log lines"
PID=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
if [ -n "$PID" ]; then adb logcat -d --pid="$PID" 2>/dev/null | grep -viE 'nativeloader|GraphicsEnvironment' | tail -30; else echo "(app is not running)"; fi

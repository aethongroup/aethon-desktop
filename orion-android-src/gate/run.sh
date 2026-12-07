#!/usr/bin/env bash
# Runs inside the emulator gate: install the built APK, open it, and prove it
# laid the shell out at the desktop width rather than the phone width.
set -euo pipefail
mkdir -p ev
# Before any emulator time: prove the version check fails when it should.
# ORION 0.4.9 published with a version line that said the update check failed
# and this gate passed it, so the check is tested with that exact line planted.
bash "$(dirname "$0")/version-check-test.sh"

APK=$(ls ORION-Android-*.apk | head -1)
echo "installing $APK"
adb install -r "$APK"

adb shell am start -W -n com.aethon.orion/.MainActivity | tail -5
sleep 25

adb shell wm size
adb shell wm density
adb shell dumpsys window | grep -iE "mCurrentFocus|mFocusedApp" | head -3 || true

adb shell screencap -p /sdcard/orion-1.png
adb pull /sdcard/orion-1.png ev/orion-1-launch.png

echo "--- app log"
adb logcat -d -s ORION:I | tail -40

# The probe is a JS round trip on a page that may still be loading, and on a cold emulator it has
# come back 0. Read it until it answers rather than failing on one slow sample.
W=""
for i in $(seq 1 15); do
  W=$(adb logcat -d -s ORION:I | grep -o 'viewport=[0-9]*' | tail -1 | cut -d= -f2)
  if [ -n "$W" ] && [ "$W" -ge 1 ] 2>/dev/null; then break; fi
  adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
  sleep 3
done
echo "web view innerWidth: $W"
# The shell switches to its phone layout at 640 CSS px and below. Anything
# above that is the real desktop shell: same launcher, same taskbar, same
# windows, at native resolution.
if [ -n "$W" ] && [ "$W" -ge 641 ]; then
  echo "PASS: the shell is in its desktop layout at $W CSS px wide, unscaled"
else
  echo "FAIL: the shell fell into its phone layout (innerWidth $W)"
  exit 1
fi

if adb shell dumpsys window | grep -q 'com.aethon.orion/com.aethon.orion.MainActivity'; then
  echo "PASS: the ORION activity is the one in front"
else
  echo "FAIL: the ORION activity is not in front"
  exit 1
fi

# The visible version line, and the check-for-update tap behind it.
echo "--- version line and manual update check"
# Android's own "Viewing full screen" notice can sit over the app; clear it with its own button.
for i in 1 2 3; do
  adb shell uiautomator dump /sdcard/v.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/v.xml > /tmp/v.xml 2>/dev/null || true
  if grep -q 'text="Got it"' /tmp/v.xml; then
    python3 - <<'PY'
import re
x = open('/tmp/v.xml', encoding='utf-8', errors='ignore').read()
for tag in re.findall(r'<node[^>]*>', x):
    if 'text="Got it"' in tag:
        m = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
        a = list(map(int, m.groups()))
        open('/tmp/gotit.txt', 'w').write('%d %d' % ((a[0]+a[2])//2, (a[1]+a[3])//2))
        break
PY
    adb shell input tap $(cat /tmp/gotit.txt) || true
    sleep 2
  else
    break
  fi
done
adb shell screencap -p /sdcard/orion-version.png || true
adb pull /sdcard/orion-version.png ev/orion-4-version-line.png || true
# The version line is drawn by the page after it has loaded and asked the
# release list, so it is not there the instant the app opens. One dump four
# seconds in read "not found" on a cold emulator (run 47807189204) and failed a
# build whose layout was already proven. Read it until it answers, the same way
# the viewport probe is read, and fail only if it never appears.
VL=""
for i in $(seq 1 15); do
  adb shell uiautomator dump /sdcard/v.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/v.xml > /tmp/v.xml 2>/dev/null || true
  VL=$(python3 - <<'PY'
import re
x = open('/tmp/v.xml', encoding='utf-8', errors='ignore').read()
for tag in re.findall(r'<node[^>]*>', x):
    if 'orion-version-line' in tag or re.search(r'text="[^"]*ORION [0-9]+\.[0-9]+', tag):
        m = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
        t = re.search(r'text="([^"]*)"', tag)
        a = list(map(int, m.groups()))
        print('%d %d|%s' % ((a[0]+a[2])//2, (a[1]+a[3])//2, t.group(1) if t else ''))
        break
PY
)
  [ -n "$VL" ] && break
  adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
  sleep 3
done
echo "version line node: ${VL:-not found}"
[ -n "$VL" ] || { echo "FAIL: the version line is not on screen"; exit 1; }
LINE="${VL#*|}"
echo "PASS: a version line is on screen: $LINE"
# A line that reports a failed update check is a failed gate, not a passed one:
# ORION 0.4.9 shipped with "ORION 0.4.9 · update check failed" and this gate called
# it green. Match the failure itself, not the presence of a line.
case "$LINE" in
  *"update check failed"*)
    echo "FAIL: the version line reports a failed update check: $LINE"
    exit 1
    ;;
esac
adb logcat -c >/dev/null 2>&1 || true
adb shell input tap ${VL%%|*}
sleep 3
adb shell screencap -p /sdcard/orion-check.png || true
adb pull /sdcard/orion-check.png ev/orion-5-update-check.png || true
sleep 6
adb logcat -d -s ORION:I > /tmp/orion-log.txt 2>/dev/null || true
tail -12 /tmp/orion-log.txt || true
# The check rewrites the line, and the rewritten line is what he sees on the
# phone, so read it again rather than judging the line from before the tap.
LINE2=""
for i in $(seq 1 8); do
  adb shell uiautomator dump /sdcard/v.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/v.xml > /tmp/v.xml 2>/dev/null || true
  LINE2=$(python3 "$(dirname "$0")/version-line.py" /tmp/v.xml)
  if [ -n "$LINE2" ]; then break; fi
  sleep 2
done
echo "version line after the check: ${LINE2:-not found}"
# One verdict from the line he sees and the log the app wrote: the failure
# string fails it, a missing read of the download host fails it, and a check
# that never completed fails it.
bash "$(dirname "$0")/version-check.sh" "${LINE2:-$LINE}" /tmp/orion-log.txt

# The launcher icon, as the phone draws it: the app's own info page shows the
# icon large on a dark plate, which is the clearest read of what shipped.
adb shell am start -a android.settings.APPLICATION_DETAILS_SETTINGS -d package:com.aethon.orion >/dev/null 2>&1 || true
sleep 14
adb shell screencap -p /sdcard/orion-icon.png || true
adb pull /sdcard/orion-icon.png ev/orion-2-launcher-icon.png || true
adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1 || true
sleep 5
adb shell input swipe 714 700 714 150 400 || true
sleep 5
adb shell screencap -p /sdcard/orion-home.png || true
adb pull /sdcard/orion-home.png ev/orion-3-home.png || true

# --- safe area ---------------------------------------------------------------------------------
# The user's rule, 2026-12-07 02:31: in every program nothing is drawn under the phone's status bar
# and nothing is clipped by the navigation or gesture bar. ORION hides both bars and swipes them back
# over the page, so the wrapper pads the root view by the insets the platform reports and logs the
# line this reads. The app's own line wins; otherwise the window frame decides. A window that is the
# whole display and an app that reports nothing is NOT MEASURED, never a pass.
adb shell dumpsys window windows > /tmp/orion-dumpsys-windows.txt 2>/dev/null || true
cp /tmp/orion-dumpsys-windows.txt ev/safe-dumpsys-windows.txt 2>/dev/null || true
adb shell wm size > /tmp/orion-wm-size.txt 2>/dev/null || true
# The insets line is logged when the window takes focus, and this script clears logcat earlier for
# the update-check step, so a line from the launch is already gone by the time the safe area is read.
# Take a fresh cold start here and read the line it logs, rather than depending on what survived.
adb shell am force-stop com.aethon.orion >/dev/null 2>&1 || true
adb shell am start -n com.aethon.orion/.MainActivity >/dev/null 2>&1 || true
sleep 8
adb logcat -d > /tmp/orion-insets-all.txt 2>/dev/null || true
grep -E "insets status=" /tmp/orion-insets-all.txt > /tmp/orion-insets.txt 2>/dev/null || true
cat /tmp/orion-insets.txt | tail -3
adb exec-out screencap -p > ev/safe-full.png 2>/dev/null || true
if [ -s ev/safe-full.png ]; then
  SW=$(magick identify -format '%w' ev/safe-full.png 2>/dev/null || echo 0)
  SH=$(magick identify -format '%h' ev/safe-full.png 2>/dev/null || echo 0)
  if [ "${SW:-0}" -gt 0 ] 2>/dev/null; then
    magick ev/safe-full.png -crop "${SW}x$((SH/6))+0+0" +repage ev/safe-top.png 2>/dev/null || true
    magick ev/safe-full.png -crop "${SW}x$((SH/6))+0+$((SH-SH/6))" +repage ev/safe-bottom.png 2>/dev/null || true
    echo "safe area evidence: ev/safe-top.png and ev/safe-bottom.png (top and bottom sixth of $SW x $SH)"
  fi
fi
SAFE_RC=0
python3 tools/release/safearea.py --dumpsys /tmp/orion-dumpsys-windows.txt \
  --size "$(tr -d '\r' < /tmp/orion-wm-size.txt 2>/dev/null)" --density "${D:-420}" --pkg com.aethon.orion \
  --insets /tmp/orion-insets.txt || SAFE_RC=$?
if [ "$SAFE_RC" = "1" ]; then
  echo "FAIL: the safe area is not respected - see the SAFE AREA lines above for the numbers"
  exit 1
fi
if [ "$SAFE_RC" = "3" ]; then
  echo "NOT MEASURED: the app reported nothing and the window frame could not be read; not a pass"
  exit 1
fi

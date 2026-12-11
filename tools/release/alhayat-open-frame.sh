#!/bin/bash
# Install the Al-Hayat APK, open it, and capture what is on the glass.
#
# A picture, not a verdict: see .github/workflows/alhayat-open-frame.yml for why the content
# assertions are not here yet. What is asserted is only what a picture can support.
set -uo pipefail
PKG=com.datum.alhayat
ACT="$PKG/.MainActivity"
mkdir -p ev
fail() { echo "FAIL: $*"; exit 1; }

APK="${APK:?APK is not set - the download step did not name one}"
test -f "$APK" || fail "no APK at $APK"
echo "installing $(basename "$APK") ($(stat -c%s "$APK") bytes)"
adb install -r "$APK" > ev/install.txt 2>&1 || { cat ev/install.txt; fail "the APK would not install"; }
grep -q "Success" ev/install.txt || { cat ev/install.txt; fail "adb install did not report Success"; }
echo "PASS: installed"

adb shell am force-stop "$PKG" >/dev/null 2>&1
adb logcat -c >/dev/null 2>&1
adb shell am start -n "$ACT" > ev/start.txt 2>&1 || { cat ev/start.txt; fail "the activity would not start"; }
echo "PASS: launched"

# The app's own report that its window is up: it logs its insets when the layout is applied. A fixed
# sleep would be a guess about how long a phone takes; this waits for the app to say it.
insets=0
for i in $(seq 1 30); do
  if adb logcat -d -s AlHayatInsets:I > ev/logcat.txt 2>/dev/null && grep -q "insets status=" ev/logcat.txt; then insets=1; break; fi
  sleep 2
done
[ "$insets" = 1 ] || { adb logcat -d > ev/logcat-full.txt 2>/dev/null; fail "the app never reported its insets, so its window never laid out"; }
echo "PASS: the app reported its own layout: $(grep -m1 'insets status=' ev/logcat.txt | cut -c1-140)"

# In front, by the window manager's own answer rather than by assumption.
infront=0
for i in $(seq 1 15); do
  if adb shell dumpsys window 2>/dev/null | grep -q "mCurrentFocus.*$PKG"; then infront=1; break; fi
  sleep 2
done
adb shell dumpsys window > ev/window.txt 2>/dev/null
[ "$infront" = 1 ] || fail "the app never became the focused window"
echo "PASS: the app is the focused window"

# The page has painted when the screen stops changing. Two identical consecutive frames is the only
# statement here about content, and it is a statement about pixels, not about what they say.
prev=""; settled=0
for i in $(seq 1 15); do
  adb exec-out screencap -p > "ev/frame-$i.png" 2>/dev/null
  sz=$(stat -c%s "ev/frame-$i.png" 2>/dev/null || echo 0)
  if [ "$sz" -lt 20000 ]; then echo "  frame $i: $sz bytes, too small to be a screen"; sleep 2; continue; fi
  h=$(sha256sum "ev/frame-$i.png" | cut -d' ' -f1)
  if [ -n "$prev" ] && [ "$h" = "$prev" ]; then settled=$i; break; fi
  prev=$h
  sleep 2
done
[ "$settled" != 0 ] || fail "the screen never settled: 15 captures and no two consecutive frames matched"
cp "ev/frame-$settled.png" ev/alhayat-open.png
echo "PASS: the screen settled on frame $settled, $(stat -c%s ev/alhayat-open.png) bytes, sha256 $(sha256sum ev/alhayat-open.png | cut -d' ' -f1)"
echo "PICTURE ONLY: this run proves the package installs, opens and draws. It does not assert what the page says."

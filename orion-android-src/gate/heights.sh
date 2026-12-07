#!/usr/bin/env bash
# The four numbers the shell agent cannot see from Chrome, read out of the app's own
# WebView: visualViewport height, device pixel ratio, #desktop clientHeight and the
# grid's height, at the three widths that matter. Chrome says 398 for the grid at the
# same viewport; the device said 420 and 452. Neither number can be tuned against
# until the device says which one it really is, and why.
set -u

APK="${1:-ORION.apk}"
mkdir -p ev

adb install -r "$APK" >/dev/null || { echo "FAIL: $APK did not install, so nothing was measured"; exit 1; }
adb shell appops set com.aethon.orion REQUEST_INSTALL_PACKAGES allow >/dev/null 2>&1 || true

for SIZE in 412x732 412x700 360x800; do
  PW=${SIZE%x*}
  PH=${SIZE#*x}
  adb shell wm size "$SIZE" >/dev/null 2>&1
  adb shell wm density 160 >/dev/null 2>&1
  adb shell am force-stop com.aethon.orion >/dev/null 2>&1 || true
  adb logcat -c >/dev/null 2>&1 || true
  adb shell am start -n com.aethon.orion/.MainActivity >/dev/null 2>&1 || true

  # The page prints one layout line per load; wait for it rather than sampling once.
  L=""
  for i in $(seq 1 30); do
    L=$(adb logcat -d 2>/dev/null | grep -o 'layout=[^)]*' | tail -1)
    [ -n "$L" ] && break
    sleep 2
  done
  echo "== $SIZE (asked for ${PW}x${PH} CSS px at density 160)"
  echo "   app layout line: ${L:-none}"
  H=$(python3 "$(dirname "$0")/bridges.py" heights 2>&1)
  echo "   heights: ${H:-the page did not answer}"
  adb shell screencap -p "/sdcard/h-$SIZE.png" >/dev/null 2>&1 || true
  adb pull "/sdcard/h-$SIZE.png" "ev/heights-$SIZE.png" >/dev/null 2>&1 || true
done

adb shell wm size reset >/dev/null 2>&1 || true
adb shell wm density reset >/dev/null 2>&1 || true
exit 0

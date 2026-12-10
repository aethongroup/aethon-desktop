#!/usr/bin/env bash
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install adb \
  || { echo "FAIL: this gate cannot measure anything without adb"; exit 3; }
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
  # The layout line can come from a configuration change before the desktop is drawn:
  # at 412x732 the first probe found no #homegrid at all, so the grid numbers were null.
  # Ask again until the grid is there, and say plainly if it never is.
  H=""
  for i in $(seq 1 15); do
    H=$(python3 "$(dirname "$0")/bridges.py" heights 2>&1)
    # null means the grid is not in the page yet; 0 means it is in the page and the
    # desktop has not been laid out (the boot screen). Both are "not yet", and at 412x732
    # a 0 was taken as an answer and reported as a page with no grid.
    case "$H" in
      *'"gridClientH":null'*|*'"gridClientH":0'*) sleep 2;;
      *) break;;
    esac
  done
  echo "   heights: ${H:-the page did not answer}"
  adb shell screencap -p "/sdcard/h-$SIZE.png" >/dev/null 2>&1 || true
  adb pull "/sdcard/h-$SIZE.png" "ev/heights-$SIZE.png" >/dev/null 2>&1 || true
done

adb shell wm size reset >/dev/null 2>&1 || true
adb shell wm density reset >/dev/null 2>&1 || true
exit 0

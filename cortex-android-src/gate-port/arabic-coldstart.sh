#!/usr/bin/env bash
# The first painted frame, in Arabic, inside the wrapper.
#
# The web proof (Chrome's own screencast) shows the page paints Arabic first. This asks the same question
# of the APK: install it, make Arabic the app's locale so the page's device-language path picks it, cold
# start, and keep the frames from before the launch to after the paint. The measure is the pixels - which
# side the first ink sits on - so a page that flashed English and then corrected itself would show the
# English frame in the strip and fail here.
#
# env: APK (required), PKG (required: the package the APK declares, e.g. from apk-package.py)
set -u
PKG=${PKG:?arabic-coldstart.sh needs PKG - the package the APK declares}
APK=${APK:?arabic-coldstart.sh needs APK}
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../../.." && pwd)
cd "$ROOT" || exit 1
mkdir -p ev/ar ev/en

set_locale() {
  if adb shell cmd locale set-app-locales "$PKG" --locales "$1" >/dev/null 2>&1; then return 0; fi
  adb root >/dev/null 2>&1
  adb shell setprop persist.sys.locale "$1" >/dev/null 2>&1
  return 0
}

echo "== install $(basename "$APK")"
adb install -r -g "$APK" 2>&1 | tail -1

run_one() {
  lang=$1; out=$2
  set_locale "$lang"
  echo "== $lang: app locale $(adb shell cmd locale get-app-locales "$PKG" 2>/dev/null | tr -d '\r' | tail -1)"
  adb shell am force-stop "$PKG" >/dev/null 2>&1
  sleep 1
  rm -rf /tmp/frames; mkdir -p /tmp/frames
  ACT="$PKG/.MainActivity" FRAMES=40 CAPTURE_SIZE=390x844 CAPTURE_DENSITY=240 \
    bash "$HERE/capture.sh" > "/tmp/capture-$lang.txt" 2>&1 || echo "capture exited $? (frames may still be there)"
  n=$(ls /tmp/frames/f*.png 2>/dev/null | wc -l)
  echo "== $lang: $n frame(s) in the strip"
  cp /tmp/frames/f*.png "$out"/ 2>/dev/null || true
}

run_one ar-EG ev/ar
run_one en-US ev/en

echo "== the first frame that carries ink"
rc=0
python3 "$HERE/dir-of-first-ink.py" ev/ar --expect rtl || rc=1
python3 "$HERE/dir-of-first-ink.py" ev/en --expect ltr || rc=1
exit $rc

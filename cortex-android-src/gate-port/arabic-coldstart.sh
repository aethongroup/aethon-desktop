#!/usr/bin/env bash
#
# THE TIMINGS FROM THIS PROBE ARE NOT PRODUCT MEASUREMENTS. Same APK, same emulator image, same probe,
# an hour apart: 3.3-5.0 s in one run and 13.47 s in the next, with the Arabic strip never reaching the
# header inside 8.46 s. The runner has no GPU, the emulator substitutes renderer modes without saying so
# ("Selected GPU option 'angle_indirect' is not valid, switching to 'auto' mode"), and screenrecord only
# writes a frame when the surface updates - so twelve static seconds is either the app not painting or
# the emulator not getting CPU, and the artifact cannot tell you which. Quote these numbers nowhere.
# The startup numbers that matter come from the app itself: About > Speed, recorded per cold start on
# the device in someone's hand (src/startup.js).
# The first painted frame, in Arabic, inside the wrapper.
#
# The web proof (Chrome's own screencast) shows the page paints Arabic first. This asks the same question
# of the APK: install it, make Arabic the app's locale so the page's device-language path picks it, cold
# start, and keep the frames from before the launch to after the paint. The measure is the pixels - which
# side the first ink sits on - so a page that flashed English and then corrected itself would show the
# English frame in the strip and fail here.
#
# Run 48252846814 was the first attempt and it measured the launcher twice: this file resolved the repo
# root one level too high, so adb could not find the APK, nothing was installed, the locale call named a
# package that was not there, and both strips were the same home screen - the Arabic one "passing". Every
# step below now refuses to continue when its input is missing, and the measure refuses a strip that is
# the same frame as the control's.
#
# env: APK (required), PKG (required: the package the APK declares, e.g. from apk-package.py)
set -u
PKG=${PKG:?arabic-coldstart.sh needs PKG - the package the APK declares}
APK=${APK:?arabic-coldstart.sh needs APK}
HERE=$(cd "$(dirname "$0")" && pwd)

# The repo root is the checkout, not "three levels up" from this file. Prefer the workspace GitHub
# hands the step; fall back to two levels up from cortex-android-src/gate-port.
if [ -n "${GITHUB_WORKSPACE:-}" ] && [ -d "$GITHUB_WORKSPACE/cortex-android-src/gate-port" ]; then
  ROOT=$GITHUB_WORKSPACE
else
  ROOT=$(cd "$HERE/../.." && pwd)
fi
[ -d "$ROOT/cortex-android-src/gate-port" ] || {
  echo "FAIL: $ROOT does not hold cortex-android-src/gate-port, so the repo root is not known"
  exit 1
}

# adb resolves a relative path against the adb server's working directory, not this shell's.
case "$APK" in /*) ;; *) APK="$PWD/$APK" ;; esac
cd "$ROOT" || exit 1
mkdir -p ev/ar ev/en
echo "== repo root $ROOT"
echo "== apk $APK"

fail() { echo "FAIL: $*"; exit 1; }

echo "== install $(basename "$APK")"
[ -f "$APK" ] || fail "no APK at $APK"
adb install -r -g "$APK" 2>&1 | tail -1
adb shell pm list packages 2>/dev/null | tr -d '\r' | grep -qx "package:$PKG" \
  || fail "the APK is not installed as $PKG, so nothing below would measure the app"

set_locale() {
  local want=$1 got
  adb shell cmd locale set-app-locales "$PKG" --locales "$want" >/dev/null 2>&1
  got=$(adb shell cmd locale get-app-locales "$PKG" 2>/dev/null | tr -d '\r' | tail -1)
  case "$got" in
    *"$want"*) echo "== $want: app locale $got"; return 0 ;;
  esac
  echo "== $want: the app locale did not take (cmd said: ${got:-nothing})"
  adb root >/dev/null 2>&1
  adb shell setprop persist.sys.locale "$want" >/dev/null 2>&1
  got=$(adb shell getprop persist.sys.locale 2>/dev/null | tr -d '\r')
  case "$got" in
    *"$want"*) echo "== $want: system locale $got"; return 0 ;;
  esac
  fail "could not make $want the language (system says: ${got:-nothing}); a strip taken now would not be a $want start"
}

run_one() {
  local lang=$1 out=$2 n k
  set_locale "$lang"
  adb shell am force-stop "$PKG" >/dev/null 2>&1
  sleep 1
  rm -rf /tmp/frames; mkdir -p /tmp/frames
  # 160 dpi so 390 px of screen is 390 CSS px: a real phone. At 240 dpi the same strip is a
  # 260 CSS px viewport, narrower than any phone sold, and the home screen squeezes its search
  # field to 52 px there (measured in Chrome: 52 px at 260 wide, 182 px at 390) so the placeholder
  # reads "S...". A gate should photograph a phone, not a width no phone has.
  # video: screenrecord decoded to frames, because the on-device loop cannot see a flash. At 160 dpi
  # the loop's own frames were 2-3 s apart on 5.16.18 (frame 1 took 2.07 s) and the Arabic strip
  # spanned 143 s for 40 frames, so a white window of a few hundred milliseconds falls between two of
  # them. The recording runs at about 4 fps, which is the resolution the answer needs. If it falls back
  # to the loop, the capture log says so and no duration is claimed from it.
  ACT="$PKG/.MainActivity" FRAMES=40 CAPTURE_SIZE=390x844 CAPTURE_DENSITY=160 CAPTURE_MODE=video \
    bash "$HERE/capture.sh" > "/tmp/capture-$lang.txt" 2>&1 || echo "capture exited $? (frames may still be there)"
  # The launch line in the capture log says whether anything was actually started.
  if grep -q 'does not exist' "/tmp/capture-$lang.txt"; then
    fail "$lang: the launch named an activity that does not exist, so the strip is not the app"
  fi
  # What is actually on screen at the end of the strip. The launcher looked like a measurement once
  # (run 48252846814); the pixels can not tell the app from a home screen, but this can.
  resumed=$(adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' \
    | grep -E 'mResumedActivity|topResumedActivity' | head -1)
  case "$resumed" in
    "") echo "== $lang: resumed activity unknown (dumpsys named none); the pixel guards still apply" ;;
    *"$PKG"*) echo "== $lang: on screen at the end of the strip: $resumed" ;;
    *) fail "$lang: $PKG is not the resumed activity after the strip, so the launch did not take or the app died during it: $resumed" ;;
  esac
  n=$(ls /tmp/frames/f*.png 2>/dev/null | wc -l)
  echo "== $lang: $n frame(s) in the strip"
  [ "$n" -gt 0 ] || fail "$lang: no frames were captured, so nothing was measured"
  cp /tmp/frames/f*.png "$out"/ 2>/dev/null || true
  # The video path decodes a recording into frames and keeps no times with them, so a strip could say
  # what a screen looked like and not how long it lasted. ffprobe reads the frame timestamps back out
  # of the recording the capture just made, in the same shape the loop's ts.txt has (frame, ms, ms),
  # so one reader works for both modes and a duration is only claimed when times exist.
  if [ ! -s /tmp/frames/ts.txt ] && [ -s /tmp/launch.mp4 ]; then
    if command -v ffprobe >/dev/null; then
      ffprobe -v error -select_streams v:0 -show_entries frame=pts_time -of csv=p=0 /tmp/launch.mp4 2>/dev/null \
        | tr -d '\r' | grep -E '^[0-9]+(\.[0-9]+)?$' \
        | awk '{printf "%d %d %d\n", NR, $1*1000, $1*1000}' > /tmp/frames/ts.txt 2>/dev/null || true
      echo "== $lang: $(wc -l < /tmp/frames/ts.txt 2>/dev/null || echo 0) frame time(s) read from the recording"
    else
      echo "== $lang: ffprobe is missing, so this strip has no frame times and no duration will be claimed from it"
    fi
  fi
  # The frame times, so the artifact can say how long a screen lasted and not only what it looked like.
  [ -f /tmp/frames/ts.txt ] && cp /tmp/frames/ts.txt "$out"/ts.txt
  k=$(ls "$out"/f*.png 2>/dev/null | wc -l)
  [ "$k" -gt 0 ] || fail "$lang: the frames did not reach $out, so the evidence would not survive the run"
  echo "== $lang: $k frame(s) in $out"
}

run_one ar-EG ev/ar
run_one en-US ev/en

echo "== the first frame that carries the header row"
rc=0
# The band is the sign-in pill row of the home screen at the capture size; see the script's header.
python3 "$HERE/dir-of-first-ink.py" ev/ar --expect rtl --other ev/en --band 95:145 || rc=1
python3 "$HERE/dir-of-first-ink.py" ev/en --expect ltr --other ev/ar --band 95:145 || rc=1
exit $rc

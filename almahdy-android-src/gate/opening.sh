#!/usr/bin/env bash
# The opening screen of any wrapper, on a phone with no system splash (Android 11)
# or with one (Android 12+): install a built APK, record the cold start frame by
# frame on the device, and check what the first screen actually is.
#
# On Android 12 and later the platform draws its own splash from
# values-v31, so the pre-12 path - the theme's windowBackground, inflated by
# the system before onCreate - is never exercised there. This gate runs on
# API 30 and photographs the cold start, so "the starting window is the
# drawable" is a picture rather than a claim.
set -u
ROOT=$(git rev-parse --show-toplevel)
cd "$ROOT"
PKG=${PKG:-com.aethon.almahdy}
ACT=${ACT:-$PKG/.MainActivity}
FRACTION=${FRACTION:-0.296}
APK=${APK:-$(ls "$ROOT"/Almahdy-Android-*.apk "$ROOT"/*.apk 2>/dev/null | head -1)}
EV=ev
mkdir -p "$EV"
echo "--- opening gate, pre-12: $APK"
[ -n "$APK" ] || { echo "FAIL: no APK to install"; exit 1; }
echo "android: $(adb shell getprop ro.build.version.release | tr -d '\r') (api $(adb shell getprop ro.build.version.sdk | tr -d '\r'))"
echo "screen: $(adb shell wm size | tr -d '\r' | tr '\n' ' ') at $(adb shell wm density | tr -d '\r' | tr '\n' ' ')"

# The system's "Viewing full screen" bubble and the app's first-launch
# permission dialog both sit over the app: confirm immersive mode once and
# grant what the app would ask for, so the frame is the app.
adb shell settings put secure immersive_mode_confirmations confirmed >/dev/null 2>&1 || true
adb shell svc power stayon true >/dev/null 2>&1 || true
adb uninstall "$PKG" >/dev/null 2>&1 || true
adb install "$APK" || { echo "FAIL: the APK did not install"; exit 1; }
for p in android.permission.CAMERA android.permission.RECORD_AUDIO; do
  adb shell pm grant "$PKG" "$p" >/dev/null 2>&1 || echo "NOTE: could not pre-grant $p"
done

# Whatever the verdict, the frames go into the artifact: a gate that fails
# with no evidence cannot be told from a gate that never ran (LUCID on API 30,
# runs 47734675717 and 47734692490, uploaded nothing at all).
save_strip() {
  local rc=$?
  mkdir -p "$EV"
  if ls /tmp/frames/*.png >/dev/null 2>&1; then
    mkdir -p "$EV/frames"
    cp /tmp/frames/*.png "$EV/frames/" 2>/dev/null || true
    echo "evidence: $(ls "$EV/frames"/*.png | wc -l) frames saved to $EV/frames" | tee -a "$EV/verdict.txt"
  else
    echo "evidence: no frames were produced; there is no strip to keep" | tee -a "$EV/verdict.txt"
  fi
  {
    echo "What these frames prove: that the launch surface appears at all, that it is"
    echo "one screen, that the window before it is not a distinct colour, and the order"
    echo "of launch surface and page."
    echo "What they do NOT prove: the mark's size. At a reduced capture size the mark"
    echo "measures smaller in pixels by construction. The 83 dp comes from the drawable"
    echo "resources and the resources.arsc check, which is a separate PASS; these frames"
    echo "neither confirm nor contradict it, and must not be measured for it."
    echo "Timing: the frames prove the order. The logcat firstframe and pagepaint markers"
    echo "prove the timing."
  } >> "$EV/verdict.txt"
  echo "exit: $rc" >> "$EV/verdict.txt"
  exit $rc
}
trap save_strip EXIT

# One capture, shared with every other gate.
ACT="$ACT" bash "$(dirname "$0")/capture.sh" || exit $?
adb logcat -d > /tmp/opening-log.txt 2>/dev/null || true
grep -E "firstframe|pagepaint|launch surface|lifecycle|webviewfirstframe|oncreate start" /tmp/opening-log.txt | tail -12 || true

# Two numbers behind one cold start: the WebView's first drawn frame, and the
# page's own first paint read out of the page. "The app is slow" and "the app is
# fine but the phone took four seconds to start a WebView" are the same number
# without them, and they need different fixes. An app that does not report both
# halves is NOT MEASURED here - never a pass - and PAINT_REQUIRED=1 makes that
# fail the gate.
PAINT_RC=0
python3 almahdy-android-src/gate/paint-probe.py /tmp/opening-log.txt 2>&1 | tee -a "$EV/verdict.txt" || PAINT_RC=${PIPESTATUS[0]}
if [ "$PAINT_RC" = 3 ] && [ "${PAINT_REQUIRED:-0}" = "1" ]; then
  echo "NOT MEASURED: this gate requires both halves of the cold start and the app did not report them" | tee -a "$EV/verdict.txt"
  exit 3
fi

D=$(adb shell wm density | tr -d '\r' | sed -n 's/.*: \([0-9]*\).*/\1/p' | tail -1)
DENSITY=$(awk -v d="${D:-420}" 'BEGIN{printf "%.4f", d/160}')
echo "density: ${D:-420} dpi = $DENSITY px per dp"
FRAME_DENSITY=$DENSITY FRAME_FRACTION=$FRACTION FRAME_FILL=${FRAME_FILL:-#f4efe8,#12161b} python3 almahdy-android-src/gate/frames.py /tmp/frames "$EV/opening-first-launch.png" || exit $?
ls -l "$EV"/*.png | head

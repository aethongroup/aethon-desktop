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

# Record video from before the launch and cut every frame out of it. A
# screencap loop started next to `am start` missed the launch entirely (the
# first captured frame was 12.6 s after the app's first frame, run
# 47732938448), and a capture slower than the thing captured can never show it.
adb logcat -c >/dev/null 2>&1 || true
rm -rf /tmp/frames /tmp/launch.mp4
adb shell rm -f /sdcard/launch.mp4 >/dev/null 2>&1 || true
adb shell screenrecord --size 540x960 --bit-rate 4000000 --time-limit 14 /sdcard/launch.mp4 >/dev/null 2>&1 &
REC=$!
sleep 2
adb shell am start -n "$ACT" >/dev/null 2>&1 || true
wait $REC 2>/dev/null || true
adb pull /sdcard/launch.mp4 /tmp/launch.mp4 >/dev/null 2>&1 || true
mkdir -p /tmp/frames
if [ -s /tmp/launch.mp4 ] && command -v ffmpeg >/dev/null; then
  FPS=$(ffprobe -v error -select_streams v:0 -show_entries stream=r_frame_rate -of csv=p=0 /tmp/launch.mp4 2>/dev/null | head -1)
  echo "recording: $(ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 /tmp/launch.mp4 2>/dev/null) at ${FPS:-?} fps"
  ffmpeg -loglevel error -y -i /tmp/launch.mp4 -vsync 0 /tmp/frames/f%04d.png 2>/dev/null || true
else
  echo "NOTE: no recording; falling back to the on-device screencap loop"
  adb push almahdy-android-src/gate/coldframes.sh /sdcard/coldframes.sh >/dev/null 2>&1 || true
  adb shell "am start -n $ACT >/dev/null 2>&1; sh /sdcard/coldframes.sh 28" >/tmp/pre12-frames.txt 2>&1 || true
  adb pull /sdcard/frames /tmp/frames-pull >/dev/null 2>&1 || true
  if [ -d /tmp/frames-pull/frames ]; then mv /tmp/frames-pull/frames/* /tmp/frames/ 2>/dev/null || true; fi
fi
N=$(ls /tmp/frames 2>/dev/null | wc -l)
echo "frames: $N"
# The emulator's screenrecord drops frames under load: a 14 s recording that
# kept 24 frames samples at 1.7 fps and a one-second launch can fall between
# two of them (LUCID, run 47733525177). Say so loudly rather than failing the
# app for a thin capture.
if [ "$N" -lt 60 ]; then
  echo "NOTE: the recording kept only $N frames for 14 s - the launch can fall between frames"
fi 
adb logcat -d > /tmp/opening-log.txt 2>/dev/null || true
grep -E "firstframe|pagepaint|launch surface|lifecycle" /tmp/opening-log.txt | tail -12 || true

D=$(adb shell wm density | tr -d '\r' | sed -n 's/.*: \([0-9]*\).*/\1/p' | tail -1)
DENSITY=$(awk -v d="${D:-420}" 'BEGIN{printf "%.4f", d/160}')
echo "density: ${D:-420} dpi = $DENSITY px per dp"
FRAME_DENSITY=$DENSITY FRAME_FRACTION=$FRACTION FRAME_FILL=${FRAME_FILL:-#f4efe8,#12161b} python3 almahdy-android-src/gate/frames.py /tmp/frames "$EV/opening-first-launch.png" || exit 1
ls -l "$EV"/*.png | head

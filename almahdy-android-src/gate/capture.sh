#!/usr/bin/env bash
# One capture for every app's cold start. Sourced by the gates, not called twice.
#
# The ordering is the whole point: the on-device screencap loop is already
# running before `am start`, because a loop started next to it lands after the
# launch window (its first frame was 12.6 s after the app's first frame, run
# 47732938448) and a screen recording on this emulator keeps only about 1.6 fps
# whatever size it is asked for (22 frames for 14 s, run 47734153985). Writing
# each frame on /sdcard and pulling afterwards keeps the whole start in the
# strip; piping PNG through adb costs about 2.7 s a frame.
#
# env: ACT (required), AM_EXTRA (optional extra `am start` arguments), FRAMES (default 40)
set -u
: "${ACT:?capture.sh needs ACT}"
FRAMES=${FRAMES:-40}
AM_EXTRA=${AM_EXTRA:-}
rm -rf /tmp/frames /tmp/frames-pull /tmp/launch.mp4
mkdir -p /tmp/frames
adb push "$(dirname "$0")/coldframes.sh" /sdcard/coldframes.sh >/dev/null 2>&1 || true
adb shell rm -rf /sdcard/frames >/dev/null 2>&1 || true
adb shell "sh /sdcard/coldframes.sh $FRAMES" >/tmp/coldframes.txt 2>&1 &
CF=$!
sleep 1
adb shell am start -n "$ACT" $AM_EXTRA >/dev/null 2>&1 || true
wait $CF 2>/dev/null || true
adb pull /sdcard/frames /tmp/frames-pull >/dev/null 2>&1 || true
if [ -d /tmp/frames-pull ]; then mv /tmp/frames-pull/* /tmp/frames/ 2>/dev/null || true; fi
N=$(ls /tmp/frames/f*.png 2>/dev/null | wc -l)
echo "capture: $N frames from the on-device loop"
if [ "$N" -lt 6 ]; then
  echo "NOTE: the loop produced $N frames; recording video as a fallback"
  adb shell rm -f /sdcard/launch.mp4 >/dev/null 2>&1 || true
  adb shell screenrecord --size 360x640 --bit-rate 2000000 --time-limit 14 /sdcard/launch.mp4 >/dev/null 2>&1 &
  REC=$!
  sleep 2
  adb shell am start -n "$ACT" $AM_EXTRA >/dev/null 2>&1 || true
  wait $REC 2>/dev/null || true
  adb pull /sdcard/launch.mp4 /tmp/launch.mp4 >/dev/null 2>&1 || true
  if [ -s /tmp/launch.mp4 ] && command -v ffmpeg >/dev/null; then
    ffmpeg -loglevel error -y -i /tmp/launch.mp4 -vsync 0 /tmp/frames/v%04d.png 2>/dev/null || true
    echo "capture: $(ls /tmp/frames/v*.png 2>/dev/null | wc -l) frames from the recording"
  fi
fi
N=$(ls /tmp/frames/f*.png /tmp/frames/v*.png 2>/dev/null | wc -l)
if [ "$N" -lt 6 ]; then
  echo "NOT MEASURED: the capture produced $N frames, too thin to be a cold-start strip; nothing about the launch was seen"
  exit 3
fi

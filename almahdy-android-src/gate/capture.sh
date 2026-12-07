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
# A smaller screen makes the on-device screencap faster, which is the only
# lever left on the cadence: this emulator writes about one frame a second at
# 1080x2220 and the launch surface is up for a few hundred ms, so a full-size
# strip starts at the page (LUCID API 30, runs 47735330477 and 47735333223).
# CAPTURE_SIZE sets the phone's own screen size for the capture and restores it
# after. The app is the shipping app either way - nothing about it changes.
ORIG_SIZE=$(adb shell wm size | tr -d '\r' | sed -n 's/Physical size: //p' | tail -1)
ORIG_DENS=$(adb shell wm density | tr -d '\r' | sed -n 's/Physical density: //p' | tail -1)
if [ -n "${CAPTURE_SIZE:-}" ]; then
  adb shell wm size "$CAPTURE_SIZE" >/dev/null 2>&1 || true
  adb shell wm density "${CAPTURE_DENSITY:-240}" >/dev/null 2>&1 || true
  echo "capture: screen set to $CAPTURE_SIZE at ${CAPTURE_DENSITY:-240} dpi for the strip"
  # The gate measures dp against the density the frames were taken at, and this script restores
  # the phone's own on the way out. Recorded here so the measurement does not read the restored one.
  echo "${CAPTURE_DENSITY:-240}" > ev/capture-density.txt
fi
restore_size() {
  [ -n "${CAPTURE_SIZE:-}" ] || return 0
  [ -n "$ORIG_SIZE" ] && adb shell wm size "$ORIG_SIZE" >/dev/null 2>&1 || true
  [ -n "$ORIG_DENS" ] && adb shell wm density "$ORIG_DENS" >/dev/null 2>&1 || true
}
trap restore_size EXIT

# The phone must be awake and past its keyguard before the launch, or the
# strip is the lock screen and the app never starts: CORTEX on both API levels
# photographed a "Swipe up to unlock" screen with the app behind it (runs
# 47735615937 and 47735618080).
adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
adb shell input keyevent 82 >/dev/null 2>&1 || true
sleep 1
adb shell svc power stayon true >/dev/null 2>&1 || true

rm -rf /tmp/frames /tmp/frames-pull /tmp/launch.mp4
mkdir -p /tmp/frames
adb push "$(dirname "$0")/coldframes.sh" /sdcard/coldframes.sh >/dev/null 2>&1 || true
adb shell rm -rf /sdcard/frames >/dev/null 2>&1 || true
adb shell "sh /sdcard/coldframes.sh $FRAMES" >/tmp/coldframes.txt 2>&1 &
CF=$!
# Wait for the loop to actually write a frame before starting the app, instead of sleeping a
# fixed second and hoping. On LUCID 1.9.31 (run 47750212702) the launch went out on a `sleep 1`
# and the strip's first frame landed 5.4 s later: the app was already up, so the launch surface
# was never photographed and the blank-window comparison could only be NOT MEASURED. A frame on
# disk is the only evidence that the loop is running.
i=0
while [ "$i" -lt 80 ]; do
  if adb shell "[ -s /sdcard/frames/f01.png ]" >/dev/null 2>&1; then break; fi
  i=$((i + 1))
  sleep 0.25
done
echo "capture: loop writing after ${i} waits of 250 ms; launching now"
adb shell am start -n "$ACT" $AM_EXTRA >/dev/null 2>&1 || true
wait $CF 2>/dev/null || true
adb pull /sdcard/frames /tmp/frames-pull >/dev/null 2>&1 || true
if [ -d /tmp/frames-pull ]; then mv /tmp/frames-pull/* /tmp/frames/ 2>/dev/null || true; fi
N=$(ls /tmp/frames/f*.png 2>/dev/null | wc -l)
echo "capture: $N frames from the on-device loop"
# When the first frame lands after the launch surface is gone, the strip does not contain the
# start, and a check that needs the start must say NOT MEASURED rather than compare whatever it
# happened to catch. Named here, in the log the artifact keeps, so the reason travels with it.
FIRST_MS=$(awk 'NR==1{print $2}' /tmp/frames/ts.txt 2>/dev/null)
if [ -n "${FIRST_MS:-}" ] && [ "$FIRST_MS" -gt 2500 ] 2>/dev/null; then
  echo "STRIP LATE: the first frame is at +${FIRST_MS} ms, after the launch window; anything measured from these frames is NOT MEASURED"
  mkdir -p ev 2>/dev/null || true
  echo "first frame at +${FIRST_MS} ms" > ev/strip-late.txt 2>/dev/null || true
fi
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

#!/usr/bin/env bash
# What is on screen 0, 120 and 300 ms after the launch surface appears, cut from the recording itself.
#
# opening.sh photographs the opening as fast as screencap allows and answers "is it one screen". It cannot
# say when a frame was taken, so a frame can be called "120 ms" when it is 400. This records the launch with
# screenrecord, finds the first frame that is not the home screen (that is the launch surface appearing,
# t=0) and cuts the frames at 0, 120 and 300 ms from it. Every cut frame is labelled with its real offset
# from the recording's own frame rate, so a frame that lands at 133 ms is reported as 133 ms.
#
# env: PKG, ACT (required), APK (default: the only *.apk here), OUT (default ev),
#      CAPTURE_SIZE (default 540x960), CAPTURE_DENSITY (default 240), RECORD_S (default 9)
set -uo pipefail
: "${PKG:?opening-ms.sh needs PKG}"
: "${ACT:?opening-ms.sh needs ACT}"
  # defaulted-input-ok: the glob is a convenience; the ls on the next line refuses an empty result before anything is installed
APK=${APK:-$(ls ./*.apk 2>/dev/null | head -1)}
OUT=${OUT:-ev}
CAPTURE_SIZE=${CAPTURE_SIZE:-540x960}
CAPTURE_DENSITY=${CAPTURE_DENSITY:-240}
RECORD_S=${RECORD_S:-9}
FILL=${FILL:-}
FAILS=0
fail() { echo "FAIL: $1"; FAILS=$((FAILS+1)); }
mkdir -p "$OUT"
rm -rf "$OUT/all" "$OUT/strip"
mkdir -p "$OUT/all" "$OUT/strip"

echo "=== the file"
ls -l "$APK" || { echo "FAIL: no APK in the workspace"; exit 1; }
sha256sum "$APK"

# The phone has to be a phone: awake, unlocked, and out of Android's own overlays before anything is shot.
# keyguard-ready.sh does the unlocking and writes down what it saw; see the comment there for why the gesture
# is derived from `wm size` and not a literal, and why a re-lock is reported differently from a failed swipe.
# A LOCKED PHONE STOPS THE RUN, IT DOES NOT BECOME ONE FINDING AMONG MANY. fail() counts and carries on, and
# everything below installs, launches and reads the app - on a locked device each of those measures the lock
# screen, and an app that never reaches the foreground is ANR'd by the system and then reported as a second,
# independent failure. Measured 2026-12-25 on the CORTEX device gate (run 51805287594): both sentences in one
# log, one cause, no way to tell them apart afterwards.
KG_RC=0
bash "$(cd "$(dirname "$0")" && pwd)/keyguard-ready.sh" "$OUT" || KG_RC=$?
if [ "$KG_RC" -eq 3 ]; then
  echo "NOT MEASURED: the device could not be asked to leave its lock screen, so the app's opening was not measured and nothing below this line ran"
  exit 3
fi
if [ "$KG_RC" -ne 0 ]; then
  echo "FAIL: the lock screen was still up after five unlocks, so this run measures a locked phone - the app was never launched and nothing below this line ran"
  exit 1
fi

echo "=== a fresh install, so the launch below is a cold start"
adb uninstall "$PKG" >/dev/null 2>&1 || true
# The install's own words, and its verdict. Piping it to tail printed "Failure [...]" and carried on:
# the pipeline's status is tail's, so a build that never installed still reached the frames below and the
# row's first sentence, "a fresh install", was never true.
INST=$(adb install -r "$APK" 2>&1 | tail -1)
echo "  $INST"
case "$INST" in
  *Success*) : ;;
  *) echo "FAIL: the APK did not install, so there is no fresh launch to record: $INST"; exit 1 ;;
esac
adb shell dumpsys package "$PKG" | tr -d '\r' | grep -E "versionCode|versionName" | head -2 | sed 's/^/  /'
# A build that never reaches a frame must not reach a release, and no opening strip can be judged on an app
# that crashed before it drew. This runs the same assertion every wrapper uses, then the recording starts from
# a stopped process as before.
FF=0; bash "$(dirname "$0")/first-frame.sh" "$APK" "$PKG" "$ACT" 60 || FF=$?
if [ "$FF" = 3 ]; then echo "COULD-NOT-RUN: the opening time was not measured (first-frame.sh says why above)"; exit 3; fi
[ "$FF" = 0 ] || { echo "FAIL: the app did not reach a drawn frame"; exit 1; }
adb shell wm size "$CAPTURE_SIZE" >/dev/null 2>&1 || true
adb shell wm density "$CAPTURE_DENSITY" >/dev/null 2>&1 || true
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
# The screen before the launch has to be the launcher, or the first change in the recording is not a launch.
adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1 || true
sleep 3
# The screen before the recording has to be the launcher, and it is kept as evidence: if this picture is
# the app, the launch below is not a cold start and the frames are not the opening.
adb exec-out screencap -p > "$OUT/home.png" 2>/dev/null || true
# Kept as evidence, and it has to be a picture: an empty file is not a record of what was on the screen.
# Whether that screen was the launcher or the app is not judged here, and this line does not claim it.
if [ -s "$OUT/home.png" ] && "$(command -v file || echo true)" "$OUT/home.png" >/dev/null 2>&1; then
  echo "  the screen before the launch is at $OUT/home.png ($(stat -c%s "$OUT/home.png") bytes)"
else
  fail "the screen before the launch was not captured, so the cold start cannot be shown"
fi

echo "=== recording the launch"
adb shell rm -f /sdcard/open.mp4 >/dev/null 2>&1 || true
adb shell "screenrecord --time-limit $RECORD_S --bit-rate 12000000 --size $CAPTURE_SIZE /sdcard/open.mp4" >/dev/null 2>&1 &
REC=$!
sleep 1.5
adb shell am start -W -n "$ACT" --ez aethon_console_probe true 2>&1 | grep -E "Status|TotalTime|WaitTime" | tr '\n' ' ' | sed 's/^/  am start: /'
echo
wait $REC 2>/dev/null || true
adb pull /sdcard/open.mp4 /tmp/open.mp4 >/dev/null 2>&1 || true
cp /tmp/open.mp4 "$OUT/open.mp4" 2>/dev/null || true
command -v ffmpeg >/dev/null || { echo "FAIL: ffmpeg is not on this machine, so the recording cannot be cut"; exit 3; }
ls -l /tmp/open.mp4 || { echo "FAIL: no recording came back, so the opening was not photographed"; exit 1; }
ffprobe -v error -select_streams v:0 -show_entries stream=width,height,avg_frame_rate,nb_frames,duration \
  -of default=nw=1 /tmp/open.mp4 | sed 's/^/  /'

echo "=== what the app itself reported"
adb logcat -d > "$OUT/logcat.txt" 2>/dev/null || true
grep -E "firstframe|pagepaint|splash held|page shown" "$OUT/logcat.txt" | head -12 | sed 's/^/  /' || true

echo "=== every frame in the recording"
ffmpeg -v error -i /tmp/open.mp4 -fps_mode passthrough "$OUT/all/f%05d.png" \
  || { echo "FAIL: the recording could not be cut into frames"; exit 1; }
GOT=$(ls "$OUT"/all/f*.png 2>/dev/null | wc -l | tr -d ' ')
echo "  frames: $GOT"
FPS=$(ffprobe -v error -select_streams v:0 -show_entries stream=avg_frame_rate -of default=nw=1:nk=1 /tmp/open.mp4 \
  | awk -F/ '{ if ($2) printf "%.4f", $1/$2; else print $1 }')
echo "  frame rate: $FPS fps"

echo "=== the launch surface and the three frames"
python3 "$(dirname "$0")/opening-ms-cut.py" "$OUT" "$FPS" "$FILL" | tee "$OUT/triple.txt" || FAILS=$((FAILS+1))

if [ "$FAILS" -gt 0 ]; then
  echo "NOT MEASURED: $FAILS step(s) could not produce the frames, so nothing is claimed about the opening"
  exit 3
fi
echo "PASS: three frames cut at their real offsets from the launch surface"

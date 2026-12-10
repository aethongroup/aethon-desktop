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
# A record from a previous capture describes that capture. Removed before anything is measured, so a
# missing record below means "this capture recorded nothing" rather than "an older capture's number".
rm -f ev/capture-density.txt
if [ -n "${CAPTURE_SIZE:-}" ]; then
  # No default. A default is a second definition of a number the caller already owns, and the caller here
  # is the gate that set the screen - so a caller that forgets is an error, not a silent 240.
  [ -n "${CAPTURE_DENSITY:-}" ] || {
    echo "FAIL: CAPTURE_SIZE was set without CAPTURE_DENSITY, and this script has no default for it"
    exit 1; }
  adb shell wm size "$CAPTURE_SIZE" >/dev/null 2>&1 || true
  adb shell wm density "$CAPTURE_DENSITY" >/dev/null 2>&1 || true
  # Read back what the device says, not what was asked for: a write can be refused, and a record of the
  # request the device did not honour is a wrong number carrying a file's confidence.
  ACTUAL_DENS=$(adb shell wm density | tr -d '\r' | sed -n 's/.*: \([0-9]*\).*/\1/p' | tail -1)
  echo "capture: screen set to $CAPTURE_SIZE at ${ACTUAL_DENS:-unknown} dpi for the strip"
  # The gate measures dp against the density the frames were taken at, and this script restores the
  # phone's own on the way out. Recorded here so the measurement does not read the restored one.
  printf '%s\n' "${ACTUAL_DENS:-}" > ev/capture-density.txt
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
# The keyguard came BACK mid-strip on run #12: the app drew its fill on f02-f16 and the lock screen took the
# rest of the frames, so the launch phase failed a payload that had launched. Stay-on alone does not stop it
# on this image. Disable the lock screen outright for the length of the run and watch the keyguard while the
# strip runs, so a lock screen in the frames can be named as one instead of read as an undrawn window.
# The keyguard comes back after boot on an AVD unless it is disabled once boot has completed, so the
# writes are made here and every value is read back rather than assumed.
for i in $(seq 1 30); do
  [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break
  sleep 2
done
adb shell locksettings set-disabled true >/dev/null 2>&1 || true
adb shell settings put secure lockscreen.disabled 1 >/dev/null 2>&1 || true
adb shell settings put secure lock_screen_lock_after_timeout 0 >/dev/null 2>&1 || true
# A screen saver is not the keyguard and looks the same in a screenshot: a clock on a dark screen.
adb shell settings put secure screensaver_enabled 0 >/dev/null 2>&1 || true
adb shell settings put secure screensaver_activate_on_sleep 0 >/dev/null 2>&1 || true
adb shell settings put system screen_off_timeout 2147483647 >/dev/null 2>&1 || true
adb shell svc power stayon true >/dev/null 2>&1 || true
adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
echo "capture: readback lockscreen.disabled=$(adb shell settings get secure lockscreen.disabled 2>/dev/null | tr -d '\r') screensaver=$(adb shell settings get secure screensaver_enabled 2>/dev/null | tr -d '\r') timeout=$(adb shell settings get system screen_off_timeout 2>/dev/null | tr -d '\r') stayon=$(adb shell settings get global stay_on_while_plugged_in 2>/dev/null | tr -d '\r')"
: > /tmp/keyguard.txt
: > /tmp/keyguard-policy.txt

(
  while :; do
    # Wakefulness is recorded with the keyguard because the keyguard alone lies: while the screen is off
    # isKeyguardShowing reads false, and the lock is only visible once it wakes (run #15: 86 samples, all
    # false, and a lock screen in the frames). A sample where the screen is not awake counts as a lock risk.
    k=$(adb shell dumpsys window 2>/dev/null | grep -m1 -o 'isKeyguardShowing=[a-z]*' | cut -d= -f2)
    w=$(adb shell dumpsys power 2>/dev/null | grep -m1 -o 'mWakefulness=[A-Za-z]*' | cut -d= -f2)
    printf '%s %s %s\n' "$(date +%s)" "${k:-unknown}" "${w:-unknown}" >> /tmp/keyguard.txt
    sleep 0.5
  done
) &
KG=$!

rm -rf /tmp/frames /tmp/frames-pull /tmp/launch.mp4
mkdir -p /tmp/frames
# Two capture modes, one order. The launch must be recorded BEFORE `am start`
# in both, because a capture started next to it lands after the launch window.
#
# video (default): screenrecord at the capture size, decoded to frames after the
#   fact. The on-device screencap loop below blocks for seconds while the app is
#   launching - on ALMAHDY 1.0.10 (run 47736128989) its frames were 3.5 s apart
#   and the whole 3.2 s cream window fell between f01 and f02 - while screenrecord
#   on the same emulator keeps about 4 fps through the launch (splash runs
#   47826327126). Frame ORDER is all this gate needs from the strip; the timing
#   comes from the app's own logcat markers, not from the frames.
# loop (CAPTURE_MODE=loop): the on-device screencap loop, for a device where
#   recording is unavailable.
MODE=${CAPTURE_MODE:-loop}
N=0
if [ "$MODE" = "video" ]; then
  VSIZE=${CAPTURE_SIZE:-540x960}
  adb shell rm -f /sdcard/launch.mp4 >/dev/null 2>&1 || true
  adb shell "screenrecord --size $VSIZE --bit-rate 8000000 --time-limit ${CAPTURE_SECONDS:-16} /sdcard/launch.mp4" >/tmp/record.txt 2>&1 &
  REC=$!
  i=0
  while [ "$i" -lt 40 ]; do
    if adb shell "[ -s /sdcard/launch.mp4 ]" >/dev/null 2>&1; then break; fi
    i=$((i + 1))
    sleep 0.25
  done
  echo "capture: recording at $VSIZE after ${i} waits of 250 ms; launching now"
  adb shell am start -n "$ACT" $AM_EXTRA >/dev/null 2>&1 || true
  wait $REC 2>/dev/null || true
  adb pull /sdcard/launch.mp4 /tmp/launch.mp4 >/dev/null 2>&1 || true
  # Say what the recording and the decoder actually did. Run 47836509772 fell
  # through to the screencap loop with no line explaining why, and the loop's
  # launch was a warm start (the app was already up), so the strip was 40 frames
  # of the page and the launch surface was never photographed.
  echo "capture: recording $(stat -c%s /tmp/launch.mp4 2>/dev/null || echo 0) bytes"
  if [ -s /tmp/record.txt ]; then echo "capture: recorder said: $(tail -2 /tmp/record.txt | tr '\n' ' ')"; fi
  if ! command -v ffmpeg >/dev/null; then
    echo "capture: ffmpeg is missing, so the recording cannot be decoded into frames"
  elif [ -s /tmp/launch.mp4 ]; then
    ffmpeg -loglevel error -y -i /tmp/launch.mp4 -vsync 0 /tmp/frames/f%04d.png >/tmp/ffmpeg.txt 2>&1 || true
    [ -s /tmp/ffmpeg.txt ] && echo "capture: ffmpeg said: $(tail -2 /tmp/ffmpeg.txt | tr '\n' ' ')"
    echo "capture: $(ls /tmp/frames/f*.png 2>/dev/null | wc -l) frames from the recording"
  fi
fi
if [ "$MODE" = "marks" ]; then
  # One frame at each event the app itself reports, instead of a loop that costs
  # more than the launch it watches: ALMAHDY 1.0.13 (run 47874395569) took 40
  # frames over 35 s, and the page's own paint - 2214 ms by the app's log - was
  # 17 s away from the frame that carried it, so the budget was read off the
  # instrument. Here the strip is: one frame as the app starts (the launch
  # surface), one at the instant logcat reports the page's paint, and two more at
  # fixed offsets after it. Every frame is written on the device - piping PNG
  # through adb costs about 2.7 s a frame - and stamped from /proc/uptime before
  # the screencap starts.
  adb shell rm -rf /sdcard/frames >/dev/null 2>&1 || true
  adb shell mkdir -p /sdcard/frames >/dev/null 2>&1 || true
  adb logcat -c >/dev/null 2>&1 || true
  U0=$(adb shell cut -d' ' -f1 /proc/uptime | tr -d '\r')
  : > /tmp/frames/ts.raw
  snap() {  # snap <n>
    adb shell "UB=\$(cut -d' ' -f1 /proc/uptime); screencap -p /sdcard/frames/f$1.png; UA=\$(cut -d' ' -f1 /proc/uptime); echo $1 \$UB \$UA" 2>/dev/null | tr -d '\r' >> /tmp/frames/ts.raw
  }
  # The launch surface goes up about 260 ms after the start, so this frame is
  # fired before the app is: waiting for `am start -W` to return lands after it.
  ( snap 01 ) &
  SNAP=$!
  sleep 0.05
  adb shell am start -W -n "$ACT" $AM_EXTRA >/tmp/amstart.txt 2>&1 || true
  grep -E "Status|Activity|TotalTime|WaitTime" /tmp/amstart.txt | tr '\n' ' ' | sed 's/^/capture: am start said: /'
  echo
  wait $SNAP 2>/dev/null || true
  i=0
  while [ "$i" -lt 100 ]; do
    if adb logcat -d 2>/dev/null | grep -q 'pagepaint ms='; then break; fi
    i=$((i + 1))
    sleep 0.2
  done
  echo "capture: pagepaint seen after ${i} waits of 200 ms"
  snap 02
  sleep 0.3; snap 03
  sleep 0.6; snap 04
  adb pull /sdcard/frames /tmp/frames-pull >/dev/null 2>&1 || true
  if [ -d /tmp/frames-pull ]; then mv /tmp/frames-pull/f*.png /tmp/frames/ 2>/dev/null || true; fi
  awk -v u0="$U0" '{printf "%d %d %d\n", $1, ($2-u0)*1000, ($3-u0)*1000}' /tmp/frames/ts.raw > /tmp/frames/ts.txt 2>/dev/null || true
  echo "capture: $(ls /tmp/frames/f*.png 2>/dev/null | wc -l) frames at the app's own marks"
fi
# The loop is the fallback for a video capture that came back too thin. It used to run for every
# mode but video, so a marks strip was taken and then overwritten by a second launch's loop: ALMAHDY
# 1.0.13 (run 47884298793) captured its 4 marks frames, relaunched, and the pre12 job judged a
# 4-frame loop strip whose first frame was at +52420 ms. A marks strip keeps its own frames.
# The loop is also the DEFAULT mode, and until now this branch only ran for a video capture that came
# back thin: with MODE=loop (the default) nothing captured at all and the gate reported "0 frames, too
# thin to be a cold-start strip" - the Al-Mahdi build, run 48003816148, died 4 s into the capture with
# the app never started. The default mode has to be a mode that captures.
if [ "$MODE" = "loop" ] || { [ "$MODE" = "video" ] && [ "$(ls /tmp/frames/f*.png 2>/dev/null | wc -l)" -lt 6 ]; }; then
  # The app was started once already, in the video attempt. A loop launched
  # against a running app photographs a resume, not a cold start, so the package
  # is stopped first: the strip below must be the same launch the video wanted.
  STOP_PKG=${PKG:-${ACT%%/*}}
  adb shell am force-stop "$STOP_PKG" >/dev/null 2>&1 || true
  sleep 2
  adb push "$(dirname "$0")/coldframes.sh" /sdcard/coldframes.sh >/dev/null 2>&1 || true
  adb shell rm -rf /sdcard/frames >/dev/null 2>&1 || true
  adb shell "sh /sdcard/coldframes.sh $FRAMES" >/tmp/coldframes.txt 2>&1 &
  CF=$!
  i=0
  while [ "$i" -lt 80 ]; do
    if adb shell "[ -s /sdcard/frames/f01.png ]" >/dev/null 2>&1; then break; fi
    i=$((i + 1))
    sleep 0.25
  done
  echo "capture: loop writing after ${i} waits of 250 ms; launching now"
  # -W waits for the activity to be drawn before this returns. The loop runs on
  # the device, so waiting here costs the strip nothing, and it means the launch
  # is reported as started rather than fired into the dark.
  adb shell am start -W -n "$ACT" $AM_EXTRA >/tmp/amstart.txt 2>&1 || true
  grep -E "Status|Activity|TotalTime|WaitTime" /tmp/amstart.txt | tr '\n' ' ' | sed 's/^/capture: am start said: /'
  echo
  wait $CF 2>/dev/null || true
  adb pull /sdcard/frames /tmp/frames-pull >/dev/null 2>&1 || true
  if [ -d /tmp/frames-pull ]; then mv /tmp/frames-pull/* /tmp/frames/ 2>/dev/null || true; fi
  echo "capture: $(ls /tmp/frames/f*.png 2>/dev/null | wc -l) frames from the on-device loop"
fi
kill $KG 2>/dev/null || true
mkdir -p ev 2>/dev/null || true
cp /tmp/keyguard.txt ev/keyguard.txt 2>/dev/null || true
LOCKED=$(awk '$2=="true" || ($3!="Awake" && $3!="unknown")' /tmp/keyguard.txt 2>/dev/null | wc -l)
if [ "${LOCKED:-0}" -gt 0 ]; then
  echo "capture: the device was locked or asleep in $LOCKED sample(s) during the strip - the device locked itself, and any frame from that stretch is a lock screen, not the app"
fi
N=$(ls /tmp/frames/f*.png 2>/dev/null | wc -l)
if [ "$N" -eq 0 ]; then
  echo "capture: MODE=$MODE produced no frame at all; the recorder said: $(tail -2 /tmp/record.txt 2>/dev/null | tr '\n' ' ')"
fi
FIRST_MS=$(awk 'NR==1{print $2}' /tmp/frames/ts.txt 2>/dev/null)
if [ -n "${FIRST_MS:-}" ] && [ "$FIRST_MS" -gt 2500 ] 2>/dev/null; then
  echo "STRIP LATE: the first frame is at +${FIRST_MS} ms, after the launch window; anything measured from these frames is NOT MEASURED"
  mkdir -p ev 2>/dev/null || true
  echo "first frame at +${FIRST_MS} ms" > ev/strip-late.txt 2>/dev/null || true
fi
MIN_FRAMES=6
[ "$MODE" = "marks" ] && MIN_FRAMES=4
if [ "$N" -lt "$MIN_FRAMES" ]; then
  echo "NOTE: the capture produced $N frames; recording video as a fallback"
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
if [ "$N" -lt "$MIN_FRAMES" ]; then
  echo "NOT MEASURED: the capture produced $N frames, too thin to be a cold-start strip; nothing about the launch was seen"
  exit 3
fi

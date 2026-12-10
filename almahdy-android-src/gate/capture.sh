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

# A strip is about the app only if the app can own the screen when the strip starts. A permission
# controller's window stayed focused after its activity was dismissed and held all 40 frames of run
# 48325767078's second strip, while the app drew behind it. The wait is bounded, prints what it saw
# either way, and dismisses nothing: a dialog that is genuinely up is the app's to answer, not the
# gate's to tap away.
focus_line() { timeout 20 adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 'mCurrentFocus' | sed 's/^ *//'; }
blocking_window() {
  case "$1" in
    *GrantPermissionsActivity*|*PermissionController*|*Not\ Responding*|*Application\ Error*) return 0 ;;
  esac
  return 1
}
FOCUS_NOW=$(focus_line)
FOCUS_WAITS=0
while blocking_window "$FOCUS_NOW" && [ "$FOCUS_WAITS" -lt 10 ]; do
  FOCUS_WAITS=$((FOCUS_WAITS + 1))
  sleep 0.5
  FOCUS_NOW=$(focus_line)
done
echo "capture: focus before the strip, after $FOCUS_WAITS wait(s) of 500 ms: ${FOCUS_NOW:-UNREADABLE}"
# A permission dialog left over from an earlier launch is stale by the time a strip starts: the
# grants are already held, so answering it here changes nothing the app needs. It is dismissed in the
# setup, in bounded rounds, and what was found and what was done is printed either way. Run
# 48536201387 spent both strips photographing a GrantPermissionsActivity that never cleared and
# measured nothing at all - honest, and useless. A dialog the app itself raises during this launch is
# still the app's to answer; this only touches what is already on screen before the first frame.
if blocking_window "$FOCUS_NOW"; then
  ROUND=0
  while blocking_window "$FOCUS_NOW" && [ "$ROUND" -lt 3 ]; do
    ROUND=$((ROUND + 1))
    if [ -n "${PKG:-}" ]; then
      adb shell "pm grant $PKG android.permission.CAMERA" >/dev/null 2>&1 || true
      adb shell "pm grant $PKG android.permission.RECORD_AUDIO" >/dev/null 2>&1 || true
    fi
    adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
    sleep 1
    FOCUS_NOW=$(focus_line)
    if blocking_window "$FOCUS_NOW"; then
      adb shell am force-stop com.google.android.permissioncontroller >/dev/null 2>&1 || true
      sleep 1
      FOCUS_NOW=$(focus_line)
    fi
    echo "capture: clear round $ROUND of 3: focus now ${FOCUS_NOW:-UNREADABLE}"
  done
fi
echo "capture: focus before the first frame: ${FOCUS_NOW:-UNREADABLE}"
if blocking_window "$FOCUS_NOW"; then
  mkdir -p ev 2>/dev/null || true
  echo "${FOCUS_NOW:-UNREADABLE}" > ev/focus-blocked.txt 2>/dev/null || true
  echo "capture: NOT STARTED - a system window owns the screen (${FOCUS_NOW:-UNREADABLE}) after the setup tried to dismiss it, so every frame would be the dialog; no frames were taken and this strip says nothing about the app"
  exit 3
fi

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
    echo "capture: the recording's frames carry no focus stamp, so the judge cannot tell whose window each one is"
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
  # The baseline every frame offset is measured from, in one place and refused when it cannot be
  # read: a quoting fault here made an empty U0 a zero and turned 14 good launches into "late" strips.
  U0=$(bash "$(dirname "$0")/uptime-base.sh") || exit $?
  : > /tmp/frames/ts.raw
  # Every mark carries the window that held focus when its pixels were read, the same field the
  # loop strip writes, so a mark of somebody else's window is refused by the judge instead of being
  # graded as the app's own screen.
  snap() {  # snap <n>
    adb shell "UB=\$(cut -d' ' -f1 /proc/uptime); FW=\$(dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | sed 's/^[[:space:]]*//'); screencap -p /sdcard/frames/f$1.png; UA=\$(cut -d' ' -f1 /proc/uptime); echo $1 \$UB \$UA \$FW" 2>/dev/null | tr -d '\r' >> /tmp/frames/ts.raw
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

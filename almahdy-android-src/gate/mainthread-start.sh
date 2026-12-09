#!/usr/bin/env bash
# One cold launch, measured on the app's own main thread.
#
# The app has a back probe of its own: launched with --ez almahdy_back_probe true it logs
# backprobe=start, posts a 1000 ms task to the main thread and logs backprobe=pushed when the task
# runs. The gap between those two stamps is how long the main thread was blocked, and it does not
# depend on how fast this device can screencap. That is the number the cold-start verdict uses.
#
# It clears the app's data first, so the launch measured is a cold start and not a warm resume, and
# it leaves the app installed and running for the steps that follow.
set -u
PKG=com.aethon.almahdy
ACT=$PKG/.MainActivity
WINDOW_MS=${WINDOW_MS:-20000}
LOG=/tmp/mainthread-start.log
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb shell pm clear "$PKG" >/dev/null 2>&1 || true
# pm clear drops the runtime grants with the app's data, so a trial launched straight after it is the
# one launch that raises the permission dialogs - and a dialog is a system window over the app, not
# part of its cold start. Run 48330830393 measured 4499 ms against a 3122 ms baseline on that launch.
# GRANTED=1 puts the two grants back before the launch, which keeps the start cold (no data, no
# process) and takes the dialog out of it. The dialogs themselves are proven by their own step.
# defaulted-input-ok: 0 is the trial condition this measurement is for - a launch with no runtime grants,
# which is the one launch that raises the permission dialogs. Setting 1 is the deliberate variant the
# comment above describes, so the fallback cannot quietly turn a measurement into the other one.
GRANTED=${GRANTED:-0}
if [ "$GRANTED" = "1" ]; then
  for P in android.permission.CAMERA android.permission.RECORD_AUDIO; do
    if adb shell pm grant "$PKG" "$P" >/dev/null 2>&1; then
      echo "trial: granted $P before the launch, so no permission dialog is part of this trial"
    else
      echo "trial: DISTURBED - pm grant $P failed, so this launch raises the permission dialog"
      echo "TRIAL_DISTURBED=pm grant $P failed before the launch"
    fi
  done
fi
# The machine the number was taken on, recorded with it. Memory and load are here because a starved
# emulator produced a product verdict once (run 48330830393: 4499 ms, MemFree 137 MB of 3 GB, the
# strip sampling at 2113 ms per frame); these lines are what a threshold would have to be set from.
# No quotes inside the adb argument. The escaped form was handed to the device's own shell as
# grep -E \"MemFree|MemAvailable\" ..., which the device parses as a PIPE with an unterminated quote:
# the first half then reads adb's stdin, which never closes, and the whole trial hangs. Run 48332971855
# sat here for 26 minutes until the emulator action timed out. One word per call, nothing to parse.
echo "machine: $(adb shell grep MemFree /proc/meminfo 2>/dev/null | tr -d '\r' | tr '\n' ' ')$(adb shell grep MemAvailable /proc/meminfo 2>/dev/null | tr -d '\r' | tr '\n' ' ')"
echo "machine: loadavg $(adb shell cat /proc/loadavg 2>/dev/null | tr -d '\r')"
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -n "$ACT" --ez almahdy_back_probe true >/dev/null 2>&1 || true
i=0
while [ "$i" -lt $(( WINDOW_MS / 500 )) ]; do
  adb logcat -d -s ALMAHDY:I 2>/dev/null | tr -d '\r' > "$LOG" || true
  grep -q 'backprobe=pushed' "$LOG" && break
  i=$((i + 1))
  sleep 0.5
done
T0=$(grep -m1 'backprobe=start' "$LOG" 2>/dev/null | awk '{print $2}')
T1=$(grep -m1 'backprobe=pushed' "$LOG" 2>/dev/null | awk '{print $2}')
MS=""
if [ -n "${T0:-}" ] && [ -n "${T1:-}" ]; then
  MS=$(python3 - "$T0" "$T1" <<'PY'
import sys
def secs(t):
    h, m, x = t.split(':')
    return int(h) * 3600 + int(m) * 60 + float(x)
try:
    print(round((secs(sys.argv[2]) - secs(sys.argv[1])) * 1000))
except Exception:
    print('')
PY
)
fi
# A trial the app did not own from end to end is not a number about the app. The app logs the moment
# it asks for permissions; if that line is in this trial's own log, a system dialog took the screen
# during the measurement and whatever the thread waited is partly the machine's, not the app's.
if grep -q "permissions=asking on first launch" "$LOG" 2>/dev/null; then
  echo "TRIAL_DISTURBED=a permission dialog was raised during this trial"
fi
if [ -n "$MS" ]; then
  echo "MAINTHREAD_MS=$MS"
else
  echo "MAINTHREAD_MS="
  echo "the app logged no backprobe=start/backprobe=pushed pair within ${WINDOW_MS} ms, so the main-thread wait was not read"
fi
exit 0

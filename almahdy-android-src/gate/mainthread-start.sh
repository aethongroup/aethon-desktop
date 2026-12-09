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
if [ -n "$MS" ]; then
  echo "MAINTHREAD_MS=$MS"
else
  echo "MAINTHREAD_MS="
  echo "the app logged no backprobe=start/backprobe=pushed pair within ${WINDOW_MS} ms, so the main-thread wait was not read"
fi
exit 0

#!/usr/bin/env bash
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install adb \
  || { echo "FAIL: this gate cannot measure anything without adb"; exit 3; }
# Not a gate. It measures and prints; it passes and fails nothing about the app. It runs in its own
# workflow, on a published APK, because a probe inside the gate (adb root, pm clear, kill -3 in the gate
# path) changed the gate's verdicts. The question it answers: when the first-launch permission dialog
# pauses the app, how long does the main thread wait, and what is it waiting for?
#
# Two kinds of launch, kept apart because a thread dump (kill -3) suspends the thread it dumps:
#   timing launches (RUNS of them): nothing touches the process; the wait and the am_anr count are read.
#   dump launches (DUMPS of them): one kill -3 mid-stall; the stack is read, and no ANR count is printed,
#   because the dump itself can raise one.
# No pipe in this script ends in head: a head that closes early gives the writer SIGPIPE (exit 141),
# which once marked this step failed for the probe's own plumbing and not for anything about the app.
set -u
APK=${APK:?this probe needs APK - the file to install}
RUNS=${RUNS:?this probe needs RUNS - how many timing launches to measure}
DUMPS=${DUMPS:?this probe needs DUMPS - how many launches get a thread dump}
PKG=com.aethon.almahdy
ACT=$PKG/.MainActivity
adb install -r "$APK" >/dev/null 2>&1 || { echo "stall probe: the APK would not install"; exit 1; }
adb shell svc power stayon true >/dev/null 2>&1 || true
adb root >/dev/null 2>&1 || true
adb wait-for-device >/dev/null 2>&1 || true
echo "stall probe: $(adb shell getprop ro.product.cpu.abi | tr -d '\r') api $(adb shell getprop ro.build.version.sdk | tr -d '\r'), uid $(adb shell id -u | tr -d '\r') (0 means adb root took), $(adb shell cat /proc/meminfo | sed -n 1p | tr -d '\r')"
sec() { python3 - "$1" "$2" <<'PY'
import sys
def s(t):
    h,m,x=t.split(':');return int(h)*3600+int(m)*60+float(x)
try: print(round((s(sys.argv[2])-s(sys.argv[1]))*1000))
except Exception: print("not read")
PY
}
fresh_launch() {
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  adb shell pm clear "$PKG" >/dev/null 2>&1 || true
  adb logcat -c >/dev/null 2>&1 || true
  adb shell ls /data/anr 2>/dev/null | tr -d '\r' | sort > /tmp/anr-before.txt || true
  adb shell am start -n "$ACT" --ez almahdy_back_probe true >/dev/null 2>&1 || true
  sleep 2
  PID=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r' | awk '{print $1}')
}
read_wait() {
  adb logcat -d -s ALMAHDY:I 2>/dev/null | tr -d '\r' > /tmp/stall-$1.txt || true
  T0=$(grep -m1 'backprobe=start' /tmp/stall-$1.txt | awk '{print $2}')
  T1=$(grep -m1 'backprobe=pushed' /tmp/stall-$1.txt | awk '{print $2}')
  if [ -n "$T0" ] && [ -n "$T1" ]; then WAITED="$(sec "$T0" "$T1") ms"; else WAITED="not read: no backprobe=pushed line within the window, so more than the window"; fi
}
for k in $(seq 1 "$RUNS"); do
  fresh_launch
  sleep 10
  read_wait "t$k"
  ANR=$(adb logcat -d -b events 2>/dev/null | tr -d '\r' | grep am_anr | grep -c "$PKG")
  echo "timing launch $k (pid ${PID:-none}), nothing touching the process: a 1000 ms task waited $WAITED; am_anr lines for the app: $ANR"
done
for k in $(seq 1 "$DUMPS"); do
  fresh_launch
  sleep 3
  adb shell "top -H -b -n 1 -p $PID" 2>/dev/null | tr -d '\r' | sed -n '4,4p;6,12p' | sed 's/^/    top: /'
  echo "  main thread state/utime/stime: $(adb shell "cut -d' ' -f3,14,15 /proc/$PID/task/$PID/stat" 2>/dev/null | tr -d '\r'), wchan $(adb shell "cat /proc/$PID/task/$PID/wchan" 2>/dev/null | tr -d '\r')"
  adb shell kill -3 "$PID" >/dev/null 2>&1 || true
  sleep 8
  read_wait "d$k"
  adb shell ls /data/anr 2>/dev/null | tr -d '\r' | sort > /tmp/anr-after.txt || true
  NEW=$(comm -13 /tmp/anr-before.txt /tmp/anr-after.txt | sed -n '1p')
  echo "dump launch $k (pid ${PID:-none}), one kill -3 at about +3 s, so no ANR count is printed for it: the 1000 ms task waited $WAITED"
  if [ -n "$NEW" ]; then
    echo "  new file in /data/anr for this launch: $NEW; main thread:"
    adb shell "cat /data/anr/$NEW" 2>/dev/null | tr -d '\r' | awk '/^"main" /{p=1} p{print} /^$/{if(p)exit}' | grep -E '^"main"|^ +at |native: #0[0-6]' | sed -n '1,22p' | sed 's/^/    /'
  else
    echo "  no new file appeared in /data/anr for this launch, so there is no stack to read for it"
  fi
done
exit 0

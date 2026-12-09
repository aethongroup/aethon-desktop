#!/usr/bin/env bash
# Not a gate. It measures and prints; it passes and fails nothing about the app. It runs in its own
# workflow, on a published APK, because a probe inside the gate (adb root, pm clear, kill -3 in the gate
# path) changed the gate's verdicts. The question it answers: when the first-launch permission dialog
# pauses the app, how long does the main thread wait, and what is it waiting for?
set -uo pipefail
APK=${APK:?this probe needs APK - the file to install}
RUNS=${RUNS:?this probe needs RUNS - how many first launches to measure}
PKG=com.aethon.almahdy
ACT=$PKG/.MainActivity
adb install -r "$APK" >/dev/null 2>&1 || { echo "stall probe: the APK would not install"; exit 1; }
adb shell svc power stayon true >/dev/null 2>&1 || true
adb root >/dev/null 2>&1 || true
adb wait-for-device >/dev/null 2>&1 || true
echo "stall probe: $(adb shell getprop ro.product.cpu.abi | tr -d '\r') api $(adb shell getprop ro.build.version.sdk | tr -d '\r'), gpu $(adb shell getprop ro.hardware.egl | tr -d '\r'), $(adb shell cat /proc/meminfo | head -1 | tr -d '\r')"
sec() { python3 - "$1" "$2" <<'PY'
import sys
def s(t):
    h,m,x=t.split(':');return int(h)*3600+int(m)*60+float(x)
try: print(round((s(sys.argv[2])-s(sys.argv[1]))*1000))
except Exception: print("not read")
PY
}
for k in $(seq 1 "$RUNS"); do
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  adb shell pm clear "$PKG" >/dev/null 2>&1 || true
  adb logcat -c >/dev/null 2>&1 || true
  adb shell 'rm -f /data/anr/*' >/dev/null 2>&1 || true
  adb shell am start -n "$ACT" --ez almahdy_back_probe true >/dev/null 2>&1 || true
  sleep 2
  PID=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r' | awk '{print $1}')
  echo "launch $k pid=${PID:-none}"
  for sample in 1 2 3; do
    echo "  sample $sample: main thread $(adb shell "cut -d' ' -f3,14,15 /proc/$PID/task/$PID/stat" 2>/dev/null | tr -d '\r') (state utime stime), wchan $(adb shell "cat /proc/$PID/task/$PID/wchan" 2>/dev/null | tr -d '\r')"
    if [ "$sample" = 2 ]; then
      adb shell "top -H -b -n 1 -p $PID" 2>/dev/null | tr -d '\r' | sed -n '2,12p' | sed 's/^/    top: /'
      adb shell kill -3 "$PID" >/dev/null 2>&1 || true
    fi
    sleep 1.5
  done
  sleep 6
  adb logcat -d -s ALMAHDY:I 2>/dev/null | tr -d '\r' > /tmp/stall-$k.txt || true
  T0=$(grep -m1 'backprobe=start' /tmp/stall-$k.txt | awk '{print $2}')
  T1=$(grep -m1 'backprobe=pushed' /tmp/stall-$k.txt | awk '{print $2}')
  ANR=$(adb logcat -d -b events 2>/dev/null | tr -d '\r' | grep am_anr | grep -c "$PKG")
  if [ -n "$T0" ] && [ -n "$T1" ]; then WAITED="$(sec "$T0" "$T1") ms"; else WAITED="not read (the app's log has no backprobe=start or backprobe=pushed line)"; fi
  echo "launch $k: a 1000 ms task on the main thread waited $WAITED (start ${T0:-none}, pushed ${T1:-none}); am_anr lines for the app: $ANR"
  FILES=$(adb shell 'ls -t /data/anr 2>/dev/null' | tr -d '\r' | head -1)
  if [ -n "$FILES" ]; then
    echo "  thread dump for launch $k is /data/anr/$FILES (this launch only; /data/anr was emptied before it), main thread:"
    adb shell "cat /data/anr/$FILES" 2>/dev/null | tr -d '\r' | awk '/^"main" /{p=1} p{print} /^$/{if(p)exit}' | grep -E '^"main"|at |native: #0[0-6]' | head -24 | sed 's/^/    /'
  else
    echo "  no thread dump was written for launch $k, so there is no stack to read for it"
  fi
done

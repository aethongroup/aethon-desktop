#!/system/bin/sh
# Photograph the app's own opening surface where it can only be seen: during the fade.
#
# The platform splash is released on the same instant the app's cover starts to fade, and the fade is
# 180 ms. A loop on a fixed cadence lands inside it by luck; this waits for the app's own line and
# takes its frames from that instant, so the burst is not a sample of the launch, it is a photograph
# of the fade.
#
# The wait is bounded and the log is a file, both for the same reason: run 48302628976 hung here for
# twenty-two minutes. logcat piped into a shell loop buffers its output when stdout is a pipe, so the
# line was written and never read, the loop blocked on a read that would never return, and the gate
# waited on it until it was cancelled. logcat -f writes through its own file writer, which flushes,
# and the poll gives up after 8 s and says so instead of blocking.
#
# Screencap still costs what it costs on this device, so the first frame of the burst is the only one
# that can fall inside a fade shorter than that cost. Every frame is stamped with the device's own
# /proc/uptime in milliseconds, taken immediately before and after the capture, so the reader can
# compare the burst against the app's elapsedRealtime stamps and see which frame could have caught
# the fade. Both clocks count from boot and both include suspend; the app names its clock in its own
# line and this script names /proc/uptime in its output.
#
# /sdcard/frames-fade/ready appears once the log stream is attached, which is when the launch may be
# issued: a burst that starts after the fade line has nothing to photograph.
#
# usage: sh /sdcard/fadeburst.sh [frames]
N=${1:-4}
D=/sdcard/frames-fade
rm -rf $D
mkdir -p $D
: > $D/ts.txt
: > $D/log.txt
nowms() { awk '{printf "%d", $1 * 1000}' /proc/uptime; }
logcat -b main -s ALMAHDY:I -v brief -f $D/log.txt &
LP=$!
sleep 0.6
touch $D/ready
echo "fadeburst: attached at $(nowms) ms of /proc/uptime, $N frame(s) wanted"
i=0
while [ "$i" -lt 400 ]; do
  if grep -q "cover fade starts" $D/log.txt 2>/dev/null; then break; fi
  i=$((i + 1))
  sleep 0.02
done
if ! grep -q "cover fade starts" $D/log.txt 2>/dev/null; then
  echo "fadeburst: the app logged no fade start within $((i * 20)) ms; nothing was photographed"
  kill $LP 2>/dev/null
  exit 0
fi
grep "cover fade starts" $D/log.txt | tail -1
n=0
while [ "$n" -lt "$N" ]; do
  n=$((n + 1))
  f=$(printf '%02d' "$n")
  UB=$(nowms)
  screencap -p $D/f$f.png
  UA=$(nowms)
  echo "$n $UB $UA" >> $D/ts.txt
done
kill $LP 2>/dev/null
echo "fadeburst: $n frame(s), $(tr '\n' ';' < $D/ts.txt)"

#!/system/bin/sh
# Photograph the app's own opening surface where it can only be seen: during the fade.
#
# The platform splash is released on the same instant the app's cover starts to fade, and the fade is
# 180 ms. A loop on a fixed cadence lands inside it by luck; this watches the app's own line and takes
# its frames from that instant, so the burst is not a sample of the launch, it is a photograph of the
# fade.
#
# The watch reads the log BUFFER, not a file being written by logcat -f. Run 48314334372 is why: the
# watcher attached at 230370 ms of /proc/uptime, the app logged "cover fade starts" at 232943, the
# watcher looked for eight seconds and saw nothing, and the same line was in the file once the stream
# was killed. A -f writer is not evidence that a line can be read while it is being written, and this
# instrument's whole job is to see one line within a tenth of a second of it being written. logcat -d
# reads the buffer the app writes into, so there is nothing between the write and the read.
#
# The watch is bounded by the device's own clock, not by an iteration count, and it reports how long it
# actually watched and how many times it looked. A loop spinning on an unsupported fractional sleep
# would otherwise say "8000 ms" having waited forty, which is a lie of the same kind as a pass.
#
# Screencap still costs what it costs on this device, so the first frame of the burst is the only one
# that can fall inside a fade shorter than that cost. Every frame is stamped with the device's own
# /proc/uptime in milliseconds, taken immediately before and after the capture, so the reader can
# compare the burst against the app's elapsedRealtime stamps and see which frame could have caught
# the fade. Both clocks count from boot and both include suspend; the app names its clock in its own
# line and this script names /proc/uptime in its output.
#
# /sdcard/frames-fade/ready appears once the watch has started, which is when the launch may be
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
touch $D/ready
T0=$(nowms)
echo "fadeburst: watching the log buffer from $(nowms) ms of /proc/uptime, $N frame(s) wanted"
i=0
SEEN=""
while :; do
  # A short window: the look has to cost less than the fade it is looking for. Run 48321967672's
  # first frame began 167 ms after the fade line, which is late enough that a 180 ms fade is already
  # at 7 percent - the frame shows the page. Every millisecond here is a millisecond of the fade the
  # photograph misses.
  SEEN=$(logcat -d -s ALMAHDY:I -t 40 2>/dev/null)
  case "$SEEN" in *"cover fade starts"*) break ;; esac
  i=$((i + 1))
  NOW=$(nowms)
  [ $((NOW - T0)) -lt 8000 ] || break
  sleep 0.01
done
NOW=$(nowms)
printf '%s\n' "$SEEN" > $D/log.txt
if ! printf '%s\n' "$SEEN" | grep -q "cover fade starts"; then
  echo "fadeburst: no fade start in the buffer after $((NOW - T0)) ms of watching and $i look(s); nothing was photographed"
  echo "fadeburst: the last ALMAHDY lines it saw were:"
  printf '%s\n' "$SEEN" | tail -5
  exit 0
fi
echo "fadeburst: fade start seen after $((NOW - T0)) ms of watching, $i look(s) in"
printf '%s\n' "$SEEN" | grep "cover fade starts" | tail -1
n=0
while [ "$n" -lt "$N" ]; do
  n=$((n + 1))
  f=$(printf '%02d' "$n")
  UB=$(nowms)
  screencap -p $D/f$f.png
  UA=$(nowms)
  echo "$n $UB $UA" >> $D/ts.txt
done
echo "fadeburst: $n frame(s), $(tr '\n' ' ' < $D/ts.txt)"

#!/system/bin/sh
# Photograph the app's own opening surface where it can only be seen: during the fade.
#
# The platform splash is released on the same instant the app's cover starts to fade, and the fade is
# 180 ms. A loop on a fixed cadence lands inside it by luck; this waits on the app's own log stream
# and takes its frames the moment "cover fade starts" is written, so the burst is not a sample of the
# launch, it is a photograph of the fade. The read blocks on the pipe rather than polling a file, so
# the burst starts on the line itself instead of up to a poll interval after it.
#
# Screencap still costs what it costs on this device, so the first frame of the burst is the only one
# that can fall inside a fade shorter than that cost. Every frame is stamped with the device's own
# /proc/uptime in milliseconds, taken immediately before and after the capture, so the reader can
# compare the burst against the app's elapsedRealtime stamps and see which frame could have caught
# the fade. Both clocks count from boot and both include suspend; the app names its clock in its own
# line and this script names /proc/uptime in its output, because two clocks that look alike and are
# not is how an arithmetic check goes wrong silently.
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
nowms() { awk '{printf "%d", $1 * 1000}' /proc/uptime; }
logcat -b main -s ALMAHDY:I -v brief 2>/dev/null | {
  echo "fadeburst: attached to the app's log at $(nowms) ms of /proc/uptime, $N frame(s) wanted"
  touch $D/ready
  while read -r line; do
    case "$line" in
      *"cover fade starts"*)
        echo "$line"
        n=0
        while [ "$n" -lt "$N" ]; do
          n=$((n + 1))
          f=$(printf '%02d' "$n")
          UB=$(nowms)
          screencap -p $D/f$f.png
          UA=$(nowms)
          echo "$n $UB $UA" >> $D/ts.txt
        done
        echo "fadeburst: $n frame(s), $(tr '\n' ';' < $D/ts.txt)"
        break
        ;;
    esac
  done
}

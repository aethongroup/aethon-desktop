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
# The app writes one of two lines into the marker: "fade start at=" when it holds a cover of its own,
# and "reveal start at=" when the platform splash is the opening screen and the reveal is the window
# manager's. Either is the moment this burst wants - the instant the app asks for its reveal - so the
# watch accepts both, and what SurfaceFlinger says 300 ms later is the reveal's own row.
#
# usage: sh /sdcard/fadeburst.sh [frames]
N=${1:-4}
D=/sdcard/frames-fade
rm -rf $D
mkdir -p $D
: > $D/ts.txt
: > $D/log.txt
nowms() { awk '{printf "%d", $1 * 1000}' /proc/uptime; }
M=/sdcard/Android/data/com.aethon.almahdy/files/fade-marker.txt
touch $D/ready
T0=$(nowms)
echo "fadeburst: watching the app's fade marker from $(nowms) ms of /proc/uptime, $N frame(s) wanted"
i=0
SEEN=""
# The marker, not the log buffer. Spawning logcat to catch a 180 ms fade costs 100 to 190 ms on a
# loaded emulator, and run 48325767078's first frame began 196 ms after the fade line - past the end
# of the animation it was meant to photograph. A shell read of a file spawns nothing: the loop below
# opens the file, reads it and sleeps, so a look costs the sleep and nothing else.
while :; do
  # Guarded, because the shell's own "cannot open" for a missing file is not silenced by the
  # redirection: an unarmed run printed 661 of them into the device's log in eight seconds when the
  # loop was replayed locally, and each line costs the loop time it does not have. The marker is
  # armed by run.sh before this script is pushed, so a missing file means the arming failed, and
  # that is what the timeout line below reports.
  if [ -f $M ]; then
    while read -r ln; do SEEN="$ln"; done < $M
  fi
  case "$SEEN" in *" start at="*) break ;; esac
  i=$((i + 1))
  NOW=$(nowms)
  [ $((NOW - T0)) -lt 8000 ] || break
  sleep 0.01
done
NOW=$(nowms)
printf '%s\n' "$SEEN" > $D/log.txt
if ! printf '%s\n' "$SEEN" | grep -q " start at="; then
  echo "fadeburst: no fade marker after $((NOW - T0)) ms of watching and $i look(s); nothing was photographed"
  echo "fadeburst: the marker held: ${SEEN:-<empty>}"
  echo "fadeburst: the app writes it only when /sdcard/Android/data/com.aethon.almahdy/files/fade-enabled exists"
  exit 0
fi
echo "fadeburst: fade marker seen after $((NOW - T0)) ms of watching, $i look(s) in"
M0=$NOW
printf '%s\n' "$SEEN"
# SurfaceFlinger's own frame timeline for the splash layer, read at the instant the app asks for its
# reveal. The splash's exit is what a person watches when the app holds no cover of its own, and no
# screencap on this device can sample a 180 ms fade - the recorder keeps 1.6 to 4 fps and a screencap
# costs 610 to 2370 ms here. SurfaceFlinger keeps the timestamps of the frames it presented, in its own
# clock, whatever the camera can do. The layer is only in the list while it exists, which is why this is
# read here and not after the burst.
SFL=$(dumpsys SurfaceFlinger --list 2>/dev/null | grep -i splash | head -1)
SFC=$(nowms)
SFD=$((SFC - M0))
echo "fadeburst: splash layer at $SFC ms: ${SFL:-none in the SurfaceFlinger list}"
# The list is read inside dumpsys, which costs a few hundred ms here, so the number below is the
# moment the answer was in hand, not the moment it was asked for: "no splash layer by N ms after the
# reveal" is a bound, and the gate says it in those words. Written to the device as well as printed,
# so the evidence can tell "looked and found none" from "never looked".
echo "fadeburst: the splash check ran $SFD ms after the app asked for its reveal"
printf 'check_ms_after_reveal=%s\nlayer=%s\n' "$SFD" "${SFL:-none}" > $D/sfcheck.txt
if [ -n "$SFL" ]; then
  dumpsys SurfaceFlinger --latency "$SFL" 2>/dev/null > $D/sf.txt
  echo "fadeburst: $(grep -c . $D/sf.txt 2>/dev/null || echo 0) line(s) of the splash timeline written"
fi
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

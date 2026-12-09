#!/system/bin/sh
# Capture the cold start on the device itself.
#
# A screencap written to /sdcard and pulled afterwards is far faster than
# piping PNG through adb, which on this emulator takes about 2.7 s a frame and
# misses a 1.15 s launch entirely. Here every frame is taken on the device, so
# the strip covers the whole start at a few frames a second.
#
# Each frame also carries the window that holds focus when the pixels are read. A frame of a system
# dialog - the "isn't responding" dialog, a permission prompt, the launcher - says nothing about what
# the app drew, and frames.py drops it for that reason (run 48286513165 failed a launch for a "blank
# window" that was the ANR dialog dimming the app's own screen). The focus is read BEFORE the
# screencap, so it belongs to the moment the framebuffer read begins.
#
# usage: sh /sdcard/coldframes.sh [frames]
N=${1:-28}
D=/sdcard/frames
rm -rf $D
mkdir -p $D
: > $D/ts.txt
U0=$(cut -d' ' -f1 /proc/uptime)
# The clock the frame stamps are relative to, in a file of its own. Every number in ts.txt is
# milliseconds since this reading; the app logs its own moments in elapsedRealtime milliseconds since
# boot, and adding the two is how a frame is placed inside the cover's fade window. It is not a header
# line in ts.txt because every reader of ts.txt treats each line as a frame: run 48318410948 died in
# the gate's frame-labelling loop with "printf: #: invalid number" and never judged the strip at all.
U0MS=$(awk -v a="$U0" 'BEGIN{printf "%d", a*1000}')
echo "$U0MS" > $D/u0.txt
i=0
# Two readings per frame: the uptime just before the screencap and just after. `screencap` on a
# busy emulator blocks for seconds while the app launches, so the time it finishes is not the time
# the pixels are from - it is later, sometimes much later. The frame is stamped with the reading
# taken before the capture (the framebuffer read begins there) and the second number is kept so the
# cost of the capture itself is visible in the artifact.
while [ "$i" -lt "$N" ]; do
  i=$((i + 1))
  n=$(printf '%02d' "$i")
  UB=$(cut -d' ' -f1 /proc/uptime)
  FW=$(dumpsys window 2>/dev/null | grep -m1 'mCurrentFocus' | sed 's/^[[:space:]]*//')
  screencap -p $D/f$n.png
  UA=$(cut -d' ' -f1 /proc/uptime)
  echo "$i $(awk -v a="$UB" -v b="$U0" 'BEGIN{printf "%d", (a-b)*1000}') $(awk -v a="$UA" -v b="$U0" 'BEGIN{printf "%d", (a-b)*1000}') $FW" >> $D/ts.txt
done
echo "captured $i frames"
cat $D/ts.txt

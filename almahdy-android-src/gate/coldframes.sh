#!/system/bin/sh
# Capture the cold start on the device itself.
#
# A screencap written to /sdcard and pulled afterwards is far faster than
# piping PNG through adb, which on this emulator takes about 2.7 s a frame and
# misses a 1.15 s launch entirely. Here every frame is taken on the device, so
# the strip covers the whole start at a few frames a second.
#
# usage: sh /sdcard/coldframes.sh [frames]
N=${1:-28}
D=/sdcard/frames
rm -rf $D
mkdir -p $D
: > $D/ts.txt
U0=$(cut -d' ' -f1 /proc/uptime)
i=0
while [ "$i" -lt "$N" ]; do
  i=$((i + 1))
  n=$(printf '%02d' "$i")
  screencap -p $D/f$n.png
  U=$(cut -d' ' -f1 /proc/uptime)
  echo "$i $(awk -v a="$U" -v b="$U0" 'BEGIN{printf "%d", (a-b)*1000}')" >> $D/ts.txt
done
echo "captured $i frames"
cat $D/ts.txt

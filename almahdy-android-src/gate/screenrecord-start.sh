#!/system/bin/sh
# Record the launch with the device's own recorder.
#
# The strip's screencap loop costs 300 to 1200 ms a frame on this emulator, and a launch is shorter
# than that, so the strip can only ever say "UNMEASURED" about a launch: run 48436861578 sampled at
# 1187 ms/frame and could not resolve one at all. screenrecord encodes on the device's own display
# path, so it costs the launch nothing like that and it stamps every frame with its own time. The
# frames come out on the host, where there is no reason to be cheap about reading them.
#
# usage: sh /sdcard/screenrecord-start.sh [seconds] [size]
#   seconds  how long to record, default 25
#   size     an explicit --size, default the device's own (screenrecord caps it itself)
#
# It runs until the recording is finished or until it is interrupted. The launch is issued while it
# is running, by whoever called it: this script only records.
DUR=${1:-25}
SIZE=${2:-}
OUT=/sdcard/start.mp4
LOG=/sdcard/sr.txt
rm -f "$OUT"
: > "$LOG"
echo "screenrecord-start: $(cut -d' ' -f1 /proc/uptime) uptime ms before the recorder starts" >> "$LOG"
if [ -n "$SIZE" ]; then
  screenrecord --time-limit "$DUR" --bit-rate 8000000 --size "$SIZE" "$OUT" >> "$LOG" 2>&1
else
  screenrecord --time-limit "$DUR" --bit-rate 8000000 "$OUT" >> "$LOG" 2>&1
fi
BYTES=$(ls -l "$OUT" 2>/dev/null | awk '{print $5}')
echo "screenrecord-start: $(cut -d' ' -f1 /proc/uptime) uptime ms after the recorder stopped, ${BYTES:-0} bytes" >> "$LOG"

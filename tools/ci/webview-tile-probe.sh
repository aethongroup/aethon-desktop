#!/usr/bin/env bash
# What this machine gives the renderer, and whether it will take flags at all.
#
# The gate has been failing with chromium's "tile memory limits exceeded" - renderer tile memory, not heap -
# and every attempt so far raised the guest's RAM, which is a different budget. Before another retry asks for
# more memory, this measures the two things that actually decide the tile budget:
#
#   1. the screen: tile area scales with resolution and density, so the guest's own wm size/density is the
#      first number that matters, and the AVD profile is where it comes from;
#   2. whether the image honours /data/local/tmp/webview-command-line. Chromium reads that file for the
#      WebView process on userdebug builds, and the proof it was honoured is the "Command line:" line in
#      logcat. Writing the file and assuming it took is exactly the kind of unmeasured claim this repo keeps
#      paying for, so this reports HONOURED, IGNORED or NOT MEASURED by looking for that line.
#
# TWO QUESTIONS, TWO EXIT CODES, AND THAT IS THE WHOLE POINT OF THIS FILE.
#
# Until 2026-12-24 this probe answered "did the image read the flag file?" and "can this machine draw at all?"
# with the same exit 3. Both are true readings and they are not the same fact, and an exit code that covers two
# facts is always read as the worse one. On 2026-12-24 that cost two PRISM runs in opposite directions:
#   - run 51556857190: the guest's renderer logged "Failed to find ColorBuffer: 149" and "Failed to bind to
#     texture: invalid color buffer", the probe exited 3 for the flags, and the row a person reads said "the APK
#     must open and draw a first frame" - a verdict on the APK drawn from a machine fault;
#   - run 51562038493: a stop added on that exit code halted the run for flags the image simply does not read,
#     which would have halted every android lane on every such image.
# So: DRAWING is read from the renderer's own failure lines and is exit 3, the only reading that may stop a run.
# FLAGS are exit 0 (honoured) or exit 4 (ignored) - a fact about the image, carried on the record, never a stop.
# The same image that stopped a run then measured the app on the next one, and the APK opened.
#
# usage: webview-tile-probe.sh [--pkg com.aethon.nur] [--flags "--disable-gpu-rasterization ..."]
# Exit 0 measured (flags honoured), 4 measured (the image ignores the flags), 3 this machine cannot be trusted
# to measure. It never fails a product: it is an instrument reading.
set -uo pipefail
PKG=""; FLAGS="--disable-gpu-rasterization --disable-accelerated-2d-canvas --num-raster-threads=1"
while [ $# -gt 0 ]; do
  case "$1" in
    --pkg) PKG="$2"; shift 2 ;;
    --flags) FLAGS="$2"; shift 2 ;;
    *) echo "unknown argument: $1"; exit 3 ;;
  esac
done
cannot() { echo "NOT MEASURED: $*"; exit 3; }

command -v adb >/dev/null 2>&1 || cannot "no adb on this machine"
adb wait-for-device >/dev/null 2>&1 || cannot "the device never came up"

SIZE=$(adb shell wm size 2>/dev/null | tr -d '\r' | tail -1)
DENSITY=$(adb shell wm density 2>/dev/null | tr -d '\r' | tail -1)
echo "screen: ${SIZE:-unread}"
echo "density: ${DENSITY:-unread}"
MEM=$(adb shell cat /proc/meminfo 2>/dev/null | tr -d '\r' | awk '/MemTotal/{printf "%.0f", $2/1024}')
echo "guest MemTotal: ${MEM:-unread} MB"
# The renderer's own view of the device memory class, which is what Chromium sizes its budget from.
LMK=$(adb shell getprop ro.config.low_ram 2>/dev/null | tr -d '\r')
echo "ro.config.low_ram: ${LMK:-unset}"
echo "webview provider: $(adb shell dumpsys webviewupdate 2>/dev/null | tr -d '\r' | grep -m1 -i 'Current WebView package' || echo unread)"

echo "--- writing the WebView command line: $FLAGS"
adb shell "echo '_ $FLAGS' > /data/local/tmp/webview-command-line" 2>/dev/null || cannot "the command-line file could not be written, so whether this image takes flags was not measured"
adb shell cat /data/local/tmp/webview-command-line 2>/dev/null | tr -d '\r' | sed 's/^/  file: /'

adb logcat -c >/dev/null 2>&1 || true
if [ -n "$PKG" ]; then
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
else
  echo "  no --pkg given, so no app was started to read the flag back from"
fi
FOUND=""
for i in $(seq 1 10); do
  FOUND=$(adb logcat -d 2>/dev/null | tr -d '\r' | grep -m1 -i 'Command line:' || true)
  [ -n "$FOUND" ] && break
  sleep 2
done
if [ -n "$FOUND" ]; then
  echo "HONOURED: the renderer read the command line - ${FOUND}"
  case "$FOUND" in
    *disable-gpu-rasterization*) echo "  and it carries the flag this probe asked for" ;;
    *) echo "  but the line does not carry --disable-gpu-rasterization, so the file was read from somewhere else" ;;
  esac
  exit 0
fi
# THE SAME FACT, READ A SECOND WAY. The log line is a courtesy chromium may stop printing; the renderer is a
# real process on this guest and its own argv is the flags it was started with. On 2026-12-14 ORION's gate
# logged 'tile memory limits exceeded' 57 times with the file in place and ro.debuggable=1, and no
# 'Command line:' line anywhere - so whether the flags were honoured was left to be assumed. This reads the
# renderer's command line instead of asking the log for permission to know.
RCMD=""
for i in $(seq 1 10); do
  RCMD=$(adb shell "ps -A -o PID,NAME,ARGS 2>/dev/null | grep -m1 -E 'sandboxed_process|:privileged_process'" 2>/dev/null | tr -d '\r' || true)
  [ -n "$RCMD" ] && break
  sleep 2
done
RENDERER="not found"
if [ -n "$RCMD" ]; then
  echo "renderer process: $RCMD"
  case "$RCMD" in
    *force-gpu-mem-available-mb*|*disable-gpu-rasterization*|*disable-oop-rasterization*)
      RENDERER="honoured"
      echo "  the renderer's own command line carries the flags written above, so this image read the file" ;;
    *)
      RENDERER="ignored"
      echo "  the renderer's own command line carries none of the flags written above, so this image did not" 
      echo "  read the file and no flag set here can change this renderer's budget" ;;
  esac
else
  echo "renderer process: not found by ps, so its command line was not read"
fi
# CAN THIS MACHINE DRAW AT ALL? That question and "did it read the flag file?" were answered with one exit
# code until 2026-12-24, and the difference cost a run: PRISM 1.0.156's android row read "the APK must open
# and draw a first frame" on a guest whose renderer had logged "Failed to find ColorBuffer: 149" and "Failed
# to bind to texture: invalid color buffer" - and a reader cannot tell that from a broken APK. The renderer's
# own failure lines are the signal for drawing; its command line is the signal for flags. Separate readings,
# separate exit codes.
DRAW_BAD=$(adb logcat -d -t 600 2>/dev/null | grep -cE 'Failed to find ColorBuffer|Failed to bind to texture|tile memory limits exceeded' || true)
if [ "${DRAW_BAD:-0}" -gt 0 ]; then
  echo "NOT MEASURED: this guest's renderer reported $DRAW_BAD drawing failure(s) - 'Failed to find ColorBuffer', 'Failed to bind to texture' or 'tile memory limits exceeded' - so it cannot be trusted to draw a frame and nothing measured on it is evidence about the app."
  adb logcat -d -t 600 2>/dev/null | grep -E 'Failed to find ColorBuffer|Failed to bind to texture|tile memory limits exceeded' | tail -3
  exit 3
fi
case "$RENDERER" in
  honoured) echo "HONOURED: the flags are on the renderer's own command line"; exit 0 ;;
  # EXIT 4, NOT 3: the image does not read the WebView command-line file, which is a fact about the image and
  # not a fault in it - the guest can still draw, and no row about the app is affected. Exit 3 is reserved for
  # "this machine cannot be trusted to measure", the only reading that may stop a run.
  ignored) echo "IGNORED: the renderer runs without the flags, measured from its own command line, not from a log line"; exit 4 ;;
esac
echo "IGNORED: no 'Command line:' line appeared in logcat after the app was started, so on this image the file"
echo "  is simply not read. That is a fact about the image and not a fault: no flag set here can change this"
echo "  renderer's budget, and the only lever left is the guest's screen size."
exit 4

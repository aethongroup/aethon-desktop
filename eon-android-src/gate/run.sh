#!/usr/bin/env bash
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install adb \
  || { echo "FAIL: this gate cannot measure anything without adb"; exit 3; }
# EON Android gate: what the start looks like, and what the edges look like.
#
# Two rules, both proven from the running app rather than from the build log:
#   1. One screen before the app. The launch theme draws the mark once and the
#      system splash draws no icon of its own, so the sequence from the launcher
#      is: dark window, the mark, the web opening screen. A second splash
#      stacked on the first would show two marks, or a mark on top of a mark.
#   2. Nothing drawn under the status bar, the notch or the gesture bar.
#
# The start is recorded, not sampled: screenrecord runs from before the launch,
# and the frames come out of that video, so "the very first frame", "about one
# second in" and "eleven seconds in" are exact offsets from the app's own first
# frame. Portrait and landscape are recorded separately.
set -u
ROOT=$(git rev-parse --show-toplevel)
cd "$ROOT"
PKG=com.aethon.eon
ACT="$PKG/.MainActivity"
  # defaulted-input-ok: the glob is a convenience for a local run; the guard below refuses an empty result before anything is installed
APK=${APK:-$(ls "$ROOT"/EON-Android-*.apk 2>/dev/null | head -1)}
# No APK is its own failure. Without this the run reaches "adb install" and reports that the APK did
# not install, which reads as a broken build when in fact nothing was given to it.
if [ -z "$APK" ] || [ ! -f "$APK" ]; then
  echo "FAIL: no APK to gate (got '${APK:-}') - pass APK=/path/to/EON-Android-*.apk or leave one in the repo root"
  exit 2
fi
EV=ev
mkdir -p "$EV"
echo "--- gate: $APK"

fail() { echo "FAIL: $1"; adb logcat -d -s EON:I ActivityManager:E > /tmp/gate-log.txt 2>/dev/null || true; tail -40 /tmp/gate-log.txt 2>/dev/null || true; exit 1; }

# The screen the proof is made on: 1080x2220 at density 480 is 360x740 dp.
adb shell wm size 1080x2220 >/dev/null 2>&1 || true
adb shell wm density 480 >/dev/null 2>&1 || true
adb shell svc power stayon true >/dev/null 2>&1 || true
adb shell settings put system screen_off_timeout 1800000 >/dev/null 2>&1 || true
echo "screen: $(adb shell wm size | tr -d '\r' | tr '\n' ' ') at $(adb shell wm density | tr -d '\r' | tr '\n' ' ')"

# A phone with a notch. The emulator has none of its own, so it is asked for
# the tallest one it can show; the same overlay is what the header has to clear.
SIZE=$(adb shell wm size 2>/dev/null | tr -d '\r' | grep -oE '[0-9]+x[0-9]+' | tail -1)
W=${SIZE%x*}; H=${SIZE#*x}
CUT=$(adb shell cmd overlay list 2>/dev/null | tr -d '\r' \
  | sed -n 's/^\[[ x]\][[:space:]]*\(.*cutout\.emulation\.[a-z]*\)$/\1/p' | grep -i tall | head -1)
[ -n "$CUT" ] || CUT=$(adb shell cmd overlay list 2>/dev/null | tr -d '\r' \
  | sed -n 's/^\[[ x]\][[:space:]]*\(.*cutout\.emulation\.[a-z]*\)$/\1/p' | head -1)
if [ -n "$CUT" ]; then
  echo "cutout emulation overlay: $CUT"
  adb shell cmd overlay enable-exclusive --category com.android.internal.display.cutout.emulation "$CUT" >/dev/null 2>&1 \
    || adb shell cmd overlay enable "$CUT" >/dev/null 2>&1 || true
  sleep 3
  echo "cutout overlay now: $(adb shell cmd overlay list 2>/dev/null | tr -d '\r' | grep -i cutout | head -4 | tr '\n' ' ')"
else
  echo "NOTE: no cutout overlay on this image; the start proof still holds, the notch proof does not"
fi

echo "--- fresh install"
adb uninstall "$PKG" >/dev/null 2>&1 || true
adb install "$APK" || fail "the APK did not install"
adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1 || true

# The permissions, as a person meets them, before anything is recorded. This has to come first: the
# app asks for notifications about a second after it opens, and a system dialog over the opening mark
# would make every frame below a photograph of a dialog instead of the app. perms.sh clears the app,
# proves the one dialog it should get and that no camera, microphone or location dialog appears,
# answers it, and proves it does not come back. 1.12.8 shipped asking for all six and no check
# noticed, because every check read the build log rather than the screen.
if ! PKG="$PKG" ACT="$ACT" EV="$EV" bash eon-android-src/gate/perms.sh; then
  fail "the permission check did not pass - the line above names the dialog that appeared"
fi
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 1

record_start() {  # $1 = rotation, $2 = frame dir, $3 = tag
  local rot=$1 dir=$2 tag=$3
  adb shell settings put system user_rotation "$rot" >/dev/null 2>&1 || true
  sleep 2
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  sleep 2
  adb logcat -c >/dev/null 2>&1 || true
  rm -rf "$dir" && mkdir -p "$dir"
  adb shell rm -f /sdcard/eon-start.mp4 >/dev/null 2>&1 || true
  # The recording size has to follow the leg, or a landscape capture is a portrait recording of a
  # rotated screen. Run 47849814642's "landscape" frame was 1080x2220 with the portrait layout: the
  # rotation never took and nothing noticed.
  local vsize
  if [ "$tag" = land ]; then vsize=960x540; else vsize=540x960; fi
  adb shell screenrecord --size "$vsize" --bit-rate 4000000 --time-limit 16 /sdcard/eon-start.mp4 >/dev/null 2>&1 &
  local rec=$!
  sleep 2
  # The start's own answer, kept. Run 47846060794 recorded sixteen seconds of the launcher and
  # reported "the app is first painted at frame 1": the start had been thrown away with >/dev/null,
  # so a launch that never happened and a launch that was covered looked the same. `am start -W`
  # prints Status:, and the process check below says whether the app is running at all.
  local start_out
  start_out=$(adb shell am start -W -n "$ACT" 2>&1 | tr -d '\r' | tr '\n' ' ')
  echo "$tag: am start said: $start_out"
  wait $rec 2>/dev/null || true
  local pid
  pid=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
  if [ -z "$pid" ]; then
    echo "FAIL: $PKG is not running after the launch, so the recording is not the app"
    adb logcat -d 2>/dev/null | grep -E "aethon.eon|AndroidRuntime|ActivityManager: |FATAL" | tail -30 || true
    exit 1
  fi
  echo "$tag: $PKG is running, pid $pid"
  adb pull /sdcard/eon-start.mp4 "$EV/eon-start-$tag.mp4" >/dev/null 2>&1 || true
  ffmpeg -loglevel error -y -i "$EV/eon-start-$tag.mp4" -vsync 0 "$dir/p%04d.png" 2>/dev/null || true
  # Timestamps, frame by frame, from the recording's own presentation times. Without
  # them the strip can prove the order of what happened but not the duration: "the
  # mark is gone within 2.5 s" was NOT MEASURED from EON's artifact for exactly this
  # reason (run 47737590886).
  ffmpeg -loglevel info -i "$EV/eon-start-$tag.mp4" -vf showinfo -f null - 2>&1 \
    | grep -o 'pts_time:[0-9.]*' | cut -d: -f2 \
    | awk '{printf "%d %d\n", NR, $1 * 1000}' > "$dir/ts.txt.raw" || true
  # A recording whose frames all carry the same presentation time has no timeline. This
  # container reported 90000/1 fps and 51 frames all at +0.00s (run 47740664088), and a
  # zero column is worse than no column: it looks like evidence and every ceiling check
  # reads zero. Detect it, keep the strip for what it can prove (order), and say so.
  local span
  span=$(awk 'NR==1{min=$2;max=$2} {if($2<min)min=$2; if($2>max)max=$2} END{if(NR<2)print 0; else print max-min}' "$dir/ts.txt.raw" 2>/dev/null || echo 0)
  if [ "${span:-0}" -lt 1 ]; then
    rm -f "$dir/ts.txt" "$dir/ts.txt.raw"
    echo "$tag: NOT MEASURED: the recording carries no usable presentation times (all frames at the same pts, span ${span:-0} ms) - the strip proves the order of what happened, not how long anything took"
  else
    mv "$dir/ts.txt.raw" "$dir/ts.txt"
    echo "$tag: $(wc -l < "$dir/ts.txt") frame timestamps written, spanning ${span} ms"
  fi
  local n fps
  n=$(ls "$dir"/p*.png 2>/dev/null | wc -l)
  # A missing ffprobe used to be reported as "the container carries no frame rate" - a sentence about
  # the recording when the truth was about the runner. Absent tool, or nothing printed, is COULD-NOT-RUN.
  command -v ffprobe >/dev/null 2>&1 \
    || { echo "COULD NOT RUN: ffprobe is not installed, so the frame rate of $EV/eon-start-$tag.mp4 was not measured"; exit 3; }
  fps=$(ffprobe -v error -select_streams v:0 -show_entries stream=r_frame_rate -of csv=p=0 "$EV/eon-start-$tag.mp4" 2>/dev/null || true)
  case "$fps" in
    90000/1|0/0) fps='none - the container carries no frame rate' ;;
    '') echo "COULD NOT RUN: ffprobe is present and printed nothing for $EV/eon-start-$tag.mp4, so its frame rate was not measured"; exit 3 ;;
  esac
  echo "$tag: recorded $n frames at $fps"
  python3 eon-android-src/gate/start.py "$dir" "$tag" "$EV" || fail "the start sequence could not be read"
}

echo "--- portrait start"
record_start 0 "$EV/frames-port" port
echo "--- landscape start"
# A landscape leg that never leaves portrait measured nothing. The rotation is forced with
# accelerometer rotation off, and the captured frame is then checked: wider than tall, or this leg
# fails instead of reporting a portrait picture as landscape.
adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1 || true
adb shell settings put system user_rotation 1 >/dev/null 2>&1 || true
sleep 3
echo "rotation: $(adb shell settings get system user_rotation 2>/dev/null | tr -d '\r')"
record_start 1 "$EV/frames-land" land
LANDW=$(python3 - "$EV/eon-1-first-land.png" <<'PYEOF'
import struct,sys
d=open(sys.argv[1],'rb').read(33)
w,h=struct.unpack('>II', d[16:24])
print(w,h)
PYEOF
)
set -- $LANDW
if [ "${1:-0}" -gt "${2:-0}" ]; then
  echo "PASS: the landscape capture is landscape (${1}x${2})"
else
  echo "FAIL: the landscape capture is ${1:-?}x${2:-?}, not wider than tall - the device never rotated, so this leg measured nothing"
  exit 1
fi
adb shell settings put system user_rotation 0 >/dev/null 2>&1 || true

echo "--- the app's own edges, portrait and landscape"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb shell am start -W -n "$ACT" >/dev/null 2>&1 || true
sleep 12
# What is actually in front, and is the screen awake, at the moment of the capture. The last run
# measured a screenshot of the launcher and called the wallpaper's edge the app's edge; a capture
# is only evidence if the app is the thing in it.
{
  echo "--- at the portrait capture"
  adb shell dumpsys window | grep -E "mCurrentFocus|mFocusedApp" | head -2
  adb shell dumpsys power | grep -E "mWakefulness=" | head -1
  adb shell dumpsys activity activities | grep -E "topResumedActivity" | head -2
} | tee -a "$EV/eon-focus.txt"
adb exec-out screencap -p > "$EV/eon-4-portrait-full.png" 2>/dev/null || true
if adb shell dumpsys window | grep -E "mCurrentFocus" | grep -q "$PKG"; then
  echo "PASS: the app is the focused window at the capture"
else
  echo "FAIL: the app is not the focused window at the capture - this screenshot is not evidence"
  adb shell dumpsys window | grep -E "mCurrentFocus|mFocusedApp" | head -2
  exit 1
fi
# The file is a fresh frame, not last run's picture under this run's name. Two captures a second
# apart are NOT the test: a still screen - which a cover with a mark is - legitimately produces
# identical bytes, so that check would fail the app for being static. What can be proven: the file
# was written moments ago, it is a valid PNG, and its dimensions are this device's display.
NOW=$(date +%s)
MTIME=$(stat -c %Y "$EV/eon-4-portrait-full.png" 2>/dev/null || echo 0)
AGE=$(( NOW - MTIME ))
test "$AGE" -le 30 || { echo "FAIL: the capture is ${AGE}s old - not a frame from this run"; exit 1; }
python3 - "$EV/eon-4-portrait-full.png" "$W" "$H" <<'PYEOF'
import struct, sys
p, w, h = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
b = open(p, 'rb').read(33)
if not b.startswith(b'\x89PNG'):
    raise SystemExit('FAIL: the capture is not a PNG')
gw, gh = struct.unpack('>II', b[16:24])
if (gw, gh) != (w, h):
    raise SystemExit('FAIL: the capture is %dx%d but the device is %dx%d' % (gw, gh, w, h))
print('PASS: fresh capture %dx%d, written %ss ago' % (gw, gh, 0))
PYEOF
convert "$EV/eon-4-portrait-full.png" -crop "${W}x$((H/4))+0+0" +repage "$EV/eon-5-portrait-top.png" || true
convert "$EV/eon-4-portrait-full.png" -crop "${W}x$((H/4))+0+$((H-H/4))" +repage "$EV/eon-6-portrait-bottom.png" || true
adb shell settings put system user_rotation 1 >/dev/null 2>&1 || true
sleep 4
adb exec-out screencap -p > "$EV/eon-7-landscape-full.png" 2>/dev/null || true
adb shell settings put system user_rotation 0 >/dev/null 2>&1 || true
python3 eon-android-src/gate/edges.py "$EV" || fail "the edges could not be read"
adb logcat -d > "$EV/eon-logcat.txt" 2>/dev/null || true
grep -E 'FATAL EXCEPTION|ANR in com.aethon.eon' "$EV/eon-logcat.txt" && fail "the app crashed or stopped responding" || true
# The page's own answer, not the wrapper's assumption: after the activity resumes, the page must
# report itself visible, in its own words. The check lives in gate/resume-check.sh because it has to
# tell three things apart that this block could not: a real resume, a cold start (the emulator killed
# the app during HOME, so no visibilitychange can fire), and a live page that never answers. Run
# 48201285507 reported the third when the second had happened.
if ! PKG="$PKG" ACT="$ACT" EV="$EV" bash eon-android-src/gate/resume-check.sh; then
  fail "the resume check did not pass - the line above says whether the page or the emulator was at fault"
fi
echo "PASS: the app started, ran for the whole session and did not crash"
ls -l "$EV"/*.png | head -20

#!/usr/bin/env bash
set -uo pipefail
cd "${GITHUB_WORKSPACE:?}"
root=$PWD
t=$(mktemp -d)
trap 'rm -rf "$t" /tmp/frames /tmp/frames-pull /tmp/launch.mp4' EXIT
mkdir -p "$t/ev"
cd "$t" || exit 3
export PKG=com.aethon.refgate ACT=com.aethon.refgate/.MainActivity
export APP_ACTIVITY="$PKG/" FRAME_FILL='#12161b' FRAME_FRACTION=0.296 FRAME_DENSITY=1.5
export CAPTURE_SIZE=540x960 CAPTURE_DENSITY=240 FRAMES=12 PAINT_REQUIRED=0
export FRAME_INSET_TOP=0 FRAME_INSET_BOTTOM=0
if ! adb install -r "$root/tools/release/gate/refapp/app/build/outputs/apk/debug/app-debug.apk" >install.log 2>&1; then
  echo 'COULD-NOT-RUN: test APK installation did not succeed'
  exit 3
fi
f="$root/tests/frame-strip-parity"
p="$root/almahdy-android-src/gate"
python3 "$f/fixture-capture.py" "$p" "$f" "$t/capture" || exit 3
cap=0
CAPTURE_MODE=marks bash "$t/capture/capture.sh" >capture.log 2>&1 || cap=$?
if [ "$cap" != 0 ] || [ ! -s /tmp/frames/ts.raw ] || [ ! -s /tmp/frames/ts.txt ] || [ ! -s /tmp/frames/u0.raw ] || [ ! -s /tmp/frames/u0.txt ] || [ ! -s ev/capture-density.txt ]; then
  echo "marks: COULD-NOT-RUN capture status=$cap or required metadata absent"
  exit 3
fi
# Inspect the actual frame set before invoking either verdict reader.
set -- /tmp/frames/f*.png
focus=$(awk 'NF>3{n++} END{print n+0}' /tmp/frames/ts.txt)
owned=$(awk -v p="$APP_ACTIVITY" 'index($0,p){n++} END{print n+0}' /tmp/frames/ts.txt)
u0=$(cat /tmp/frames/u0.raw)
raw_match=0
awk -v u0="$u0" '{printf "%d %d %d\n",$1,($2-u0)*1000,($3-u0)*1000}' /tmp/frames/ts.raw > timing-old.txt
cut -d ' ' -f 1-3 /tmp/frames/ts.txt > timing-new.txt
awk '{sub(/^[[:space:]]*[^[:space:]]+[[:space:]]+[^[:space:]]+[[:space:]]+[^[:space:]]+[[:space:]]*/, ""); print}' /tmp/frames/ts.raw > focus-old.txt
cut -d ' ' -f 4- /tmp/frames/ts.txt | sed '/^[0-9]/s/.*//' > focus-new.txt
cmp -s timing-old.txt timing-new.txt && cmp -s focus-old.txt focus-new.txt && raw_match=1
preflight=0
python3 "$root/tools/release/gate/opening-frames.py" "$FRAME_FILL" "$@" >preflight.txt 2>&1 || preflight=$?
mark=$(grep -c 'ink=.*  mark ' preflight.txt || true)
read_clock() { adb logcat -d -s refgate:I 2>/dev/null | sed -n "s/.*$1 ms=\\([0-9][0-9]*\\).*/\\1/p" | tail -1; }
export FIRSTFRAME_MS="$(read_clock firstframe)" PAGE_PAINT_MS="$(read_clock pagepaint)"
# Pair PNG filenames with frame numbers, and ask whether a classified mark belongs to a stamped app window.
owned_marks=0
for frame in "$@"; do
  name=$(basename "$frame" .png)
  if [ -s "$frame" ] && grep -Eq "^$name +ink=.*  mark " preflight.txt && awk -v n="${name#f}" -v p="$APP_ACTIVITY" '$1==n && index($0,p){ok=1} END{exit !ok}' /tmp/frames/ts.txt; then
    owned_marks=$((owned_marks+1))
  fi
done
if [ "$raw_match" != 1 ] || [ "$preflight" != 0 ] || [ "$#" != 4 ] || [ "$focus" != 4 ] || [ "$owned_marks" -eq 0 ] || [ -z "$FIRSTFRAME_MS" ] || [ -z "$PAGE_PAINT_MS" ]; then
  echo "marks: COULD-NOT-RUN preflight frames=$# focus=$focus app_focus=$owned marks=$mark app_owned_marks=$owned_marks raw_timing_and_focus_match=$raw_match"
  exit 3
fi
echo "marks focus proof: frames=$# focus=$focus app_focus=$owned app_owned_marks=$owned_marks raw_timing_and_focus_match=$raw_match"
old=0; new=0
python3 "$p/frames.py" /tmp/frames "$t/first.png" >old.txt 2>&1 || old=$?
old_sha=$(sha256sum first.png 2>/dev/null | cut -d ' ' -f1)
rm -f "$t/first.png"
python3 "$f/frames.py" /tmp/frames "$t/first.png" >new.txt 2>&1 || new=$?
new_sha=$(sha256sum first.png 2>/dev/null | cut -d ' ' -f1)
reader_marks=$(grep -c '^f[0-9].* mark .*colours=' old.txt || true)
if grep -q '^Traceback ' old.txt new.txt; then
  echo "marks: COULD-NOT-RUN reader crashed (old=$old new=$new)"; exit 3
elif [ "$old" != "$new" ] || [ "$old_sha" != "$new_sha" ] || ! cmp -s old.txt new.txt; then
  echo "marks: FAIL old status=$old new status=$new, reader behavior differs"; exit 1
elif { [ "$old" != 0 ] && [ "$old" != 1 ]; } || [ "$reader_marks" -eq 0 ] || [ -z "$old_sha" ]; then
  echo "marks: COULD-NOT-RUN old=$old new=$new verdict_reader_marks=$reader_marks copied_image=$([ -n "$old_sha" ] && echo yes || echo no)"; exit 3
fi
echo "marks: MATCH status=$old verdict_reader_marks=$reader_marks, exact output and copied-image hash"

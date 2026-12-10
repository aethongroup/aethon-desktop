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
fails=0
unmeasured=0
for mode in marks loop-first loop-second; do
  case "$mode" in marks) capture=marks ;; *) capture=loop ;; esac
  adb logcat -c >clear.log 2>&1 || :
  cap=0
  CAPTURE_MODE="$capture" bash "$root/almahdy-android-src/gate/capture.sh" >capture.log 2>&1 || cap=$?
  if [ "$cap" -ne 0 ] || [ ! -s /tmp/frames/ts.txt ] || [ ! -s ev/capture-density.txt ]; then
    echo "$mode: COULD-NOT-RUN capture status=$cap or required metadata absent"
    unmeasured=$((unmeasured+1)); continue
  fi
  # The legacy reader counts metadata relative to these PNGs. Both interpreters get the same
  # inputs and destination path so a difference in messages is not caused by replay setup.
  read_clock() { adb logcat -d -s refgate:I 2>/dev/null | sed -n "s/.*$1 ms=\([0-9][0-9]*\).*/\1/p" | tail -1; }
  export FIRSTFRAME_MS="$(read_clock firstframe)" PAGE_PAINT_MS="$(read_clock pagepaint)"
  rm -f "$t/first.png"
  old=0; new=0
  python3 "$root/almahdy-android-src/gate/frames.py" /tmp/frames "$t/first.png" >old.txt 2>&1 || old=$?
  old_sha=$(sha256sum first.png 2>/dev/null | cut -d ' ' -f1)
  rm -f "$t/first.png"
  python3 "$root/tests/frame-strip-parity/frames.py" /tmp/frames "$t/first.png" >new.txt 2>&1 || new=$?
  new_sha=$(sha256sum first.png 2>/dev/null | cut -d ' ' -f1)
  set -- /tmp/frames/f*.png
  rows=$(grep -c '^f[0-9].*colours=' old.txt || true)
  mark=$(grep -c '^f[0-9].* mark .*colours=' old.txt || true)
  focus=$(awk 'NF>3{n++} END{print n+0}' /tmp/frames/ts.txt)
  if grep -q '^Traceback ' old.txt new.txt; then
    echo "$mode: COULD-NOT-RUN reader crashed (old=$old new=$new)"
    unmeasured=$((unmeasured+1)); continue
  elif [ "$old" != "$new" ] || [ "$old_sha" != "$new_sha" ] || ! cmp -s old.txt new.txt; then
    echo "$mode: FAIL old status=$old new status=$new, reader behavior differs"
    fails=$((fails+1))
  elif [ -z "$FIRSTFRAME_MS" ] || [ -z "$PAGE_PAINT_MS" ] || { [ "$old" != 0 ] && [ "$old" != 1 ]; } || [ "$rows" -lt 4 ] || [ "$mark" -eq 0 ]; then
    echo "$mode: COULD-NOT-RUN old=$old new=$new frames=$# read=$rows marks=$mark focus=$focus"
    unmeasured=$((unmeasured+1))
  else
    echo "$mode: MATCH status=$old frames=$# read=$rows marks=$mark focus=$focus"
  fi
  if [ "$mode" = loop-first ]; then
    report_old=0; report_new=0
    python3 "$root/tools/release/gate/opening-frames.py" "$FRAME_FILL" "$@" >report-old.txt 2>&1 || report_old=$?
    python3 "$root/tests/frame-strip-parity/frames.py" --report "$FRAME_FILL" "$@" >report-new.txt 2>&1 || report_new=$?
    if [ "$report_old" != "$report_new" ] || ! cmp -s report-old.txt report-new.txt; then
      echo "shared report: FAIL old=$report_old new=$report_new, report differs"; fails=$((fails+1))
    elif [ "$report_old" != 0 ] || ! grep -q 'ink=.*  mark ' report-old.txt; then
      echo 'shared report: COULD-NOT-RUN, no mark measured'; unmeasured=$((unmeasured+1))
    else
      echo 'shared report: MATCH exact per-frame output'
    fi
  fi
done
printf 'Summary: %d mismatch(es), %d unmeasured comparison(s). Test data only.\n' "$fails" "$unmeasured"
if [ "$fails" -ne 0 ]; then exit 1; fi
if [ "$unmeasured" -ne 0 ]; then exit 3; fi

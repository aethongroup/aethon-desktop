#!/usr/bin/env bash
#
# CORTEX at 360 dp: is it answering, and if it is not, where was the main thread?
#
# The device gate stops at 360 wide because the app is not answering there. A gate row can say
# "not responding" and nothing more: the ANR dialog is a fact about the app, not a measurement of
# where it blocked. This probe takes the same APK, puts it at 360 dp two ways, and keeps the
# evidence that names the blocking frame:
#
#   case A  the app is up at 1080x1920/420dpi and the display is resized under it, which is what
#           "the window was resized to 360 dp" means for an app that is already running
#   case B  the app is force-stopped and started again with the display already at 360x800/160dpi,
#           which is what the device gate's 360 row actually does
#
# Per case: a logcat window that starts at a marker written just before the change and ends after
# the dialog appears, the accessibility tree, the frame, the process's own CPU, the activity
# manager's ANR record, and the /data/anr trace when the guest hands it over.
#
# A verdict here is about the app, never about the instrument: when adb cannot read something this
# says so and exits 3, because "no trace" is not "no hang".
#
# env: APK (required), PKG (required), CASES (default AB), POLLS (default 20, two seconds each)
set -u
PKG=${PKG:?at360.sh needs PKG - the package the APK declares}
APK=${APK:?at360.sh needs APK}
CASES=${CASES:-AB}
POLLS=${POLLS:-20}
HERE=$(cd "$(dirname "$0")" && pwd)
if [ -n "${GITHUB_WORKSPACE:-}" ] && [ -d "$GITHUB_WORKSPACE/cortex-android-src/gate-port" ]; then
  ROOT=$GITHUB_WORKSPACE
else
  ROOT=$(cd "$HERE/../.." && pwd)
fi
[ -d "$ROOT/cortex-android-src/gate-port" ] || { echo "FAIL: $ROOT does not hold cortex-android-src/gate-port"; exit 1; }
case "$APK" in /*) ;; *) APK="$PWD/$APK" ;; esac
cd "$ROOT" || exit 1
OUT=ev/at360
rm -rf "$OUT"; mkdir -p "$OUT"
UNMEASURED=0
fail() { echo "FAIL: $1"; }
unmeasured() { echo "NOT MEASURED: $1"; UNMEASURED=$((UNMEASURED+1)); }
note() { echo "  $*"; }

command -v adb >/dev/null 2>&1 || { echo "NOT MEASURED: adb is not on PATH, so nothing at 360 was read"; exit 3; }

echo "== apk $APK"
echo "== pkg $PKG"
adb install -r -g "$APK" 2>&1 | tail -1
adb shell pm list packages 2>/dev/null | tr -d '\r' | grep -qx "package:$PKG" \
  || { echo "FAIL: the APK is not installed as $PKG, so nothing below measures the app"; exit 1; }

ui_dump() { # $1 = name; prints the byte size of the tree
  adb shell uiautomator dump /sdcard/at360.xml >/dev/null 2>&1
  adb shell cat /sdcard/at360.xml 2>/dev/null | tr -d '\r' > "$OUT/ui-$1.xml"
  wc -c < "$OUT/ui-$1.xml" 2>/dev/null | tr -d ' '
}
dialog_text() { # $1 = dump name: the words on the glass, so a dialog is quoted in its own terms
  grep -o 'text="[^"]*"' "$OUT/ui-$1.xml" 2>/dev/null | sed 's/text="//;s/"$//' | grep -v '^$' | head -4 | tr '\n' '|'
}
is_anr() { grep -q "isn't responding\|is not responding\|keeps stopping\|has stopped" "$OUT/ui-$1.xml" 2>/dev/null; }
app_pid() { adb shell pidof "$PKG" 2>/dev/null | tr -d '\r' | awk '{print $1}'; }
mark() { adb shell log -t AT360 "$1" >/dev/null 2>&1; }
display() { echo "$(adb shell wm size 2>/dev/null | tr -d '\r' | tail -1) / $(adb shell wm density 2>/dev/null | tr -d '\r' | tail -1)"; }

# The ANR record and the trace. API 30+ keeps the trace in /data/anr, readable only as root; these
# emulator images are userdebug, so `adb root` is the way in. When it is refused, the activity
# manager's own record still names the reason and the app, and that is reported as what it is.
grab_trace() { # $1 = case name
  adb shell dumpsys activity lastanr 2>/dev/null | tr -d '\r' > "$OUT/lastanr-$1.txt"
  adb root >/dev/null 2>&1
  sleep 3
  adb wait-for-device 2>/dev/null
  local files got=no i=0 f
  files=$(adb shell ls -t /data/anr/ 2>/dev/null | tr -d '\r' | grep -E '^anr_' | head -3)
  if [ -z "$files" ]; then
    note "no /data/anr file was readable even as root, so the thread dump is not in this artifact"
  else
    for f in $files; do
      i=$((i+1))
      adb pull "/data/anr/$f" "$OUT/anr-$1-$i.txt" >/dev/null 2>&1 && got=yes
    done
    note "pulled $i trace file(s) from /data/anr: $(printf '%s' "$files" | tr '\n' ' ')"
  fi
  if grep -q "ANR in $PKG\|Subject:" "$OUT/lastanr-$1.txt" 2>/dev/null; then
    note "lastanr: $(grep -m2 'Subject:\|Reason:' "$OUT/lastanr-$1.txt" | tr '\n' ' ')"
  fi
  [ "$got" = yes ]
}

cpu_of() { # $1 = pid
  [ -n "${1:-}" ] || return 0
  adb shell top -b -n 1 -p "$1" 2>/dev/null | tr -d '\r' | tail -n +4 | awk 'NF>=9 {print $9"% " $12}' | head -3
}

# watch <label> <polls> : poll for a system dialog, keeping trees and frames
watch() {
  local label=$1 polls=$2 i=1
  while [ "$i" -le "$polls" ]; do
    sleep 2
    ui_dump "$label-$i" >/dev/null
    if is_anr "$label-$i"; then
      note "the system dialog is up after $((i*2)) s: $(dialog_text "$label-$i")"
      adb exec-out screencap -p > "$OUT/$label-anr.png" 2>/dev/null
      note "  shot $OUT/$label-anr.png"
      return 1
    fi
    if [ "$i" = 2 ] || [ "$i" = 5 ] || [ "$i" = 10 ]; then
      adb exec-out screencap -p > "$OUT/$label-$((i*2))s.png" 2>/dev/null
    fi
    i=$((i+1))
  done
  note "no system dialog across $((polls*2)) s; last tree said: $(dialog_text "$label-$((i-1))" | cut -c1-160)"
  adb exec-out screencap -p > "$OUT/$label-no-dialog.png" 2>/dev/null
  return 0
}

finish_case() { # $1 = label
  adb logcat -d -v threadtime > "$OUT/logcat-$1.txt" 2>/dev/null
  note "logcat window: $(wc -l < "$OUT/logcat-$1.txt" 2>/dev/null | tr -d ' ') lines, from the marker to now"
  adb shell dumpsys window windows 2>/dev/null | tr -d '\r' > "$OUT/windows-$1.txt"
  adb shell dumpsys activity processes 2>/dev/null | tr -d '\r' | grep -A3 "$PKG" | head -20 > "$OUT/process-$1.txt"
  local pid; pid=$(app_pid)
  note "pid ${pid:-none}; $(cpu_of "$pid" | tr '\n' ' ')"
}

case_resize() {
  echo "== case A: the app is up, then the display is resized to 360 dp under it"
  adb shell am force-stop "$PKG" >/dev/null 2>&1
  sleep 2
  adb shell wm size 1080x1920 >/dev/null 2>&1; adb shell wm density 420 >/dev/null 2>&1; sleep 3
  note "display before the launch: $(display)"
  adb logcat -c >/dev/null 2>&1 || true
  mark "case A: launch at 1080x1920/420dpi"
  local started total
  started=$(adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r')
  total=$(printf '%s\n' "$started" | sed -n 's/^TotalTime: //p' | head -1)
  note "am start TotalTime=${total:-not reported} ms"
  sleep 12
  ui_dump A-settled >/dev/null
  note "the tree before the resize is $(wc -c < "$OUT/ui-A-settled.xml" | tr -d ' ') bytes: $(dialog_text A-settled | cut -c1-160)"
  adb exec-out screencap -p > "$OUT/A-before-resize.png" 2>/dev/null
  mark "case A: resize begins, 1080x1920/420dpi to 360x800/160dpi"
  adb shell wm size 360x800 >/dev/null 2>&1
  adb shell wm density 160 >/dev/null 2>&1
  note "display after the resize: $(display)"
  watch A "$POLLS"; local rc=$?
  finish_case A
  [ "$rc" = 1 ] && { grab_trace A || unmeasured "the ANR trace for case A could not be read, so the blocking frame is not named here"; return 1; }
  return 0
}

case_coldstart() {
  echo "== case B: the display is already at 360 dp and the app is started"
  adb shell am force-stop "$PKG" >/dev/null 2>&1
  sleep 2
  adb shell wm size 360x800 >/dev/null 2>&1; adb shell wm density 160 >/dev/null 2>&1; sleep 3
  note "display before the launch: $(display)"
  adb logcat -c >/dev/null 2>&1 || true
  mark "case B: cold start at 360x800/160dpi"
  local started total
  started=$(adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r')
  total=$(printf '%s\n' "$started" | sed -n 's/^TotalTime: //p' | head -1)
  note "am start TotalTime=${total:-not reported} ms"
  watch B "$POLLS"; local rc=$?
  finish_case B
  [ "$rc" = 1 ] && { grab_trace B || unmeasured "the ANR trace for case B could not be read, so the blocking frame is not named here"; return 1; }
  return 0
}

RC=0
case "$CASES" in
  *A*) case_resize || RC=1 ;;
esac
case "$CASES" in
  *B*) case_coldstart || RC=1 ;;
esac
adb shell wm size reset >/dev/null 2>&1; adb shell wm density reset >/dev/null 2>&1

echo "== summary"
echo "  not measured: $UNMEASURED"
if [ "$RC" = 1 ]; then echo "RESULT: a system dialog appeared, which is a finding about the app at this size"; fi
if [ "$UNMEASURED" -gt 0 ]; then echo "RESULT: NOT MEASURED - $UNMEASURED check(s) could not get their evidence"; exit 3; fi
if [ "$RC" = 1 ]; then exit 1; fi
echo "RESULT: no dialog in either case"

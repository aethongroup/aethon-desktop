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
# A probe that reads a launcher screen and reports "no dialog" is worse than no probe, and the first
# version of this one did exactly that: it started the app fifteen seconds after boot, during the
# Play-services storm, the process never came up, and the 11863-byte trees it polled were the
# launcher's home screen. So every case now waits for the guest to settle, waits for THIS app's window
# to be the focused one, and refuses to measure when it never is - exit 3, "nothing measured", never a
# quiet pass.
#
# env: APK (required), PKG (required), CASES (default AB), SETTLE (default 60), FRONT_POLLS (default 30),
#      POLLS (default 20, two seconds each)
set -u
PKG=${PKG:?at360.sh needs PKG - the package the APK declares}
APK=${APK:?at360.sh needs APK}
CASES=${CASES:-AB}
SETTLE=${SETTLE:-60}
FRONT_POLLS=${FRONT_POLLS:-30}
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
unmeasured() { echo "NOT MEASURED: $1"; UNMEASURED=$((UNMEASURED+1)); }
note() { echo "  $*"; }

command -v adb >/dev/null 2>&1 || { echo "NOT MEASURED: adb is not on PATH, so nothing at 360 was read"; exit 3; }

echo "== apk $APK"
echo "== pkg $PKG"
adb install -r -g "$APK" 2>&1 | tail -1
adb shell pm list packages 2>/dev/null | tr -d '\r' | grep -qx "package:$PKG" \
  || { echo "FAIL: the APK is not installed as $PKG, so nothing below measures the app"; exit 1; }

# THE LAUNCHER COMPONENT, AS THE PACKAGE DECLARES IT. `.MainActivity` is relative to the class's own
# package, and this product's applicationId (com.aethon.omniverse.full) is not it: the activity is
# com.aethon.omniverse.MainActivity. Two probe runs launched `com.aethon.omniverse.full/.MainActivity`
# and the guest answered "Activity class ... does not exist" - the app never started, every tree was
# the launcher, and the probe's own row said the app never came to the front. Resolved on the device,
# from the installed package, so no second copy of the component name can drift.
ACT=$(adb shell cmd package resolve-activity --brief -c android.intent.category.LAUNCHER "$PKG" 2>/dev/null | tr -d '\r' | tail -1)
case "$ACT" in
  "$PKG"/*) echo "== launcher $ACT" ;;
  *) echo "FAIL: the installed package does not resolve a launcher activity (got '$ACT'), so nothing below measures the app"; exit 1 ;;
esac

ui_dump() { # $1 = name; prints the byte size of the tree
  adb shell uiautomator dump /sdcard/at360.xml >/dev/null 2>&1
  adb shell cat /sdcard/at360.xml 2>/dev/null | tr -d '\r' > "$OUT/ui-$1.xml"
  wc -c < "$OUT/ui-$1.xml" 2>/dev/null | tr -d ' '
}
dialog_text() { grep -o 'text="[^"]*"' "$OUT/ui-$1.xml" 2>/dev/null | sed 's/text="//;s/"$//' | grep -v '^$' | head -4 | tr '\n' '|'; }
is_anr() { grep -q "isn't responding\|is not responding\|keeps stopping\|has stopped" "$OUT/ui-$1.xml" 2>/dev/null; }
tree_is_app() { grep -q "package=\"$PKG\"" "$OUT/ui-$1.xml" 2>/dev/null; }
app_pid() { adb shell pidof "$PKG" 2>/dev/null | tr -d '\r' | awk '{print $1}'; }
mark() { adb shell log -t AT360 "$1" >/dev/null 2>&1; }
display() { echo "$(adb shell wm size 2>/dev/null | tr -d '\r' | tail -1) / $(adb shell wm density 2>/dev/null | tr -d '\r' | tail -1)"; }
focus() { adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 'mCurrentFocus' ; }

# The guest is booted, and the storm that follows a boot - Play services starting, the launcher
# building its icon cache, the system killing and restarting processes - is over. Measured on the
# first probe run: the app's process never started inside the storm, and the launcher was still the
# screen 90 s later, which reads as "no dialog" if nothing checks who is in front.
settle() {
  local i=0
  while [ "$i" -lt 90 ]; do
    [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break
    sleep 2; i=$((i+1))
  done
  adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1
  adb shell wm dismiss-keyguard >/dev/null 2>&1
  echo "  boot_completed=$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r'); settling ${SETTLE}s so the post-boot storm is not measured as the app"
  sleep "$SETTLE"
}

# wait_front <label>: the app's own window has to be the focused one before anything is measured.
wait_front() {
  local label=$1 i=0 t0
  t0=$(date +%s)
  while [ "$i" -lt "$FRONT_POLLS" ]; do
    ui_dump "$label-front-$i" >/dev/null
    if tree_is_app "$label-front-$i"; then
      note "the app is on the glass after $(( $(date +%s) - t0 )) s ($(focus))"
      return 0
    fi
    if is_anr "$label-front-$i"; then
      note "a system dialog is up after $(( $(date +%s) - t0 )) s: $(dialog_text "$label-front-$i")"
      return 2
    fi
    sleep 3; i=$((i+1))
  done
  note "the app never came to the front in $((FRONT_POLLS*3)) s; the screen is: $(dialog_text "$label-front-$((i-1))" | cut -c1-200); focus: $(focus)"
  return 1
}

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

cpu_of() { [ -n "${1:-}" ] || return 0; adb shell top -b -n 1 -p "$1" 2>/dev/null | tr -d '\r' | tail -n +4 | awk 'NF>=9 {print $9"% " $12}' | head -3; }

watch() { # $1 = label, $2 = polls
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
    if [ "$i" = 2 ] || [ "$i" = 5 ] || [ "$i" = 10 ]; then adb exec-out screencap -p > "$OUT/$label-$((i*2))s.png" 2>/dev/null; fi
    i=$((i+1))
  done
  note "no system dialog across $((polls*2)) s; the tree still says: $(dialog_text "$label-$((i-1))" | cut -c1-200)"
  adb exec-out screencap -p > "$OUT/$label-no-dialog.png" 2>/dev/null
  return 0
}

finish_case() {
  adb logcat -d -v threadtime > "$OUT/logcat-$1.txt" 2>/dev/null
  note "logcat window: $(wc -l < "$OUT/logcat-$1.txt" 2>/dev/null | tr -d ' ') lines, from the marker to now"
  adb shell dumpsys window windows 2>/dev/null | tr -d '\r' > "$OUT/windows-$1.txt"
  adb shell dumpsys activity processes 2>/dev/null | tr -d '\r' | grep -A3 "$PKG" | head -20 > "$OUT/process-$1.txt"
  local pid; pid=$(app_pid)
  note "pid ${pid:-none}; $(cpu_of "$pid" | tr '\n' ' ')"
}

launch() { # $1 = label
  local started total
  started=$(adb shell am start -W -n "$ACT" 2>&1 | tr -d '\r')
  printf '%s\n' "$started" > "$OUT/am-start-$1.txt"
  total=$(printf '%s\n' "$started" | sed -n 's/^TotalTime: //p' | head -1)
  note "am start TotalTime=${total:-not reported} ms"
}

case_resize() {
  echo "== case A: the app is up at 1080x1920/420dpi, then the display is resized to 360 dp under it"
  adb shell am force-stop "$PKG" >/dev/null 2>&1
  adb shell wm size 1080x1920 >/dev/null 2>&1; adb shell wm density 420 >/dev/null 2>&1; sleep 3
  note "display before the launch: $(display)"
  adb logcat -c >/dev/null 2>&1 || true
  mark "case A: launch at 1080x1920/420dpi"
  launch A
  wait_front A; local fr=$?
  [ "$fr" = 1 ] && { finish_case A; unmeasured "case A: the app never came to the front at 1080, so the resize was never applied to a running CORTEX"; return 3; }
  adb exec-out screencap -p > "$OUT/A-before-resize.png" 2>/dev/null
  mark "case A: resize begins, 1080x1920/420dpi to 360x800/160dpi"
  adb shell wm size 360x800 >/dev/null 2>&1
  adb shell wm density 160 >/dev/null 2>&1
  note "display after the resize: $(display)"
  watch A "$POLLS"; local rc=$?
  finish_case A
  if [ "$rc" = 1 ]; then grab_trace A || unmeasured "case A: the ANR trace could not be read, so the blocking frame is not named here"; return 1; fi
  if ! tree_is_app A-$POLLS; then unmeasured "case A: after the resize the app was no longer the screen ($(dialog_text A-$POLLS | cut -c1-160)), so 'answering at 360' was not measured"; return 3; fi
  return 0
}

case_coldstart() {
  echo "== case B: the display is already at 360 dp and the app is started"
  adb shell am force-stop "$PKG" >/dev/null 2>&1
  adb shell wm size 360x800 >/dev/null 2>&1; adb shell wm density 160 >/dev/null 2>&1; sleep 3
  note "display before the launch: $(display)"
  adb logcat -c >/dev/null 2>&1 || true
  mark "case B: cold start at 360x800/160dpi"
  launch B
  wait_front B; local fr=$?
  [ "$fr" = 1 ] && { finish_case B; unmeasured "case B: the app never came to the front at 360 in $((FRONT_POLLS*3)) s, so whether it answers there was not measured"; return 3; }
  if [ "$fr" = 2 ]; then
    finish_case B; adb exec-out screencap -p > "$OUT/B-anr.png" 2>/dev/null
    grab_trace B || unmeasured "case B: the ANR trace could not be read, so the blocking frame is not named here"
    return 1
  fi
  watch B "$POLLS"; local rc=$?
  finish_case B
  if [ "$rc" = 1 ]; then grab_trace B || unmeasured "case B: the ANR trace could not be read, so the blocking frame is not named here"; return 1; fi
  return 0
}

settle
RC=0
case "$CASES" in
  *A*) case_resize; r=$?; [ "$r" = 1 ] && RC=1 ;;
esac
case "$CASES" in
  *B*) case_coldstart; r=$?; [ "$r" = 1 ] && RC=1 ;;
esac
adb shell wm size reset >/dev/null 2>&1; adb shell wm density reset >/dev/null 2>&1

echo "== summary"
echo "  not measured: $UNMEASURED"
if [ "$RC" = 1 ]; then echo "RESULT: a system dialog appeared, which is a finding about the app at this size"; fi
if [ "$UNMEASURED" -gt 0 ]; then echo "RESULT: NOT MEASURED - $UNMEASURED check(s) could not get their evidence"; exit 3; fi
if [ "$RC" = 1 ]; then exit 1; fi
echo "RESULT: the app was in front in every case and no dialog appeared"

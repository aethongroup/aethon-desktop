#!/usr/bin/env bash
# The published PRISM APK, opened on an emulator: launch, open a project, and the same app at 360px.
#
# PRISM's own shell exposes the WebView DevTools socket (its published APK has done so since 1.0.60 and
# its gate relies on it), so this reads the page as well as photographing it: the shell's controls are
# checked by id, and the project screen is opened by clicking the app's own buttons rather than by
# guessing coordinates.
set -uo pipefail
PKG=dev.aethongroup.prism
APK="${APK:?set APK to the published apk path}"
OUT="${OUT:-/tmp/prism-device}"
ADB="${ADB:-adb}"
EXPECT_VERSION="${EXPECT_VERSION:?set EXPECT_VERSION}"
T0=$(date +%s)
elapsed() { echo "+$(( $(date +%s) - T0 ))s"; }
# Every adb call is capped: a hung screencap or install must fail in a minute, not hold the gate open
# for fifteen, which is how a gate stops being run.
adb_t() { timeout "${ADB_TIMEOUT:-90}" "$ADB" "$@"; }
FAILS=0
UNMEAS=0
mkdir -p "$OUT"
fail() { echo "FAIL: $*"; FAILS=$((FAILS+1)); }
unmeasured() { echo "NOT MEASURED: $*"; UNMEAS=$((UNMEAS+1)); }
note() { echo "  $*"; }
# A frame that came back empty is not a photograph of the app: absence of the gate's own input is a FAIL.
shot() {
  local sz
  adb_t exec-out screencap -p > "$OUT/$1.png" 2>/dev/null
  sz=$(stat -c%s "$OUT/$1.png" 2>/dev/null || echo 0)
  echo "  $(elapsed) shot $1.png ($sz bytes)"
  if [ "$sz" -lt 1000 ]; then fail "the screencap for $1 came back empty ($sz bytes), so there is no photograph of the app at that step"; fi
}
alive() { adb_t shell pidof "$PKG" 2>/dev/null | tr -d '\r'; }

echo "=== 1. the file being installed"; elapsed
ls -l "$APK"; sha256sum "$APK"

echo "=== 2. install"; elapsed
adb_t install -r "$APK" > "$OUT/install.txt" 2>&1
grep -q Success "$OUT/install.txt" || { cat "$OUT/install.txt" | sed 's/^/  /'; fail "adb install did not report Success"; }
V=$(adb_t shell dumpsys package "$PKG" 2>/dev/null | grep -m1 -o 'versionName=[^ ]*' | cut -d= -f2 | tr -d '\r')
note "installed versionName: $V"
[ "$V" = "$EXPECT_VERSION" ] || fail "the installed app is $V, not $EXPECT_VERSION"

echo "=== 3. launch"; elapsed
adb_t logcat -c 2>/dev/null
adb_t shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1
sleep 2;  shot 01-launch-2s
sleep 6;  shot 02-launch-8s
sleep 12; shot 03-launch-20s
PID=$(alive)
[ -n "$PID" ] && note "process alive at 20s (pid $PID)" || fail "no process 20s after launch"
adb_t shell dumpsys activity activities 2>/dev/null | grep -m1 mResumedActivity | tr -d '\r' | sed 's/^/  /'

echo "=== 4. the page, and a project opened through its own buttons"; elapsed
python3 "$(dirname "$0")/prism-probe.py" | tee "$OUT/probe.jsonl"
grep -q '"ok": false' "$OUT/probe.jsonl" && fail "a probe reported ok:false"
shot 04-projects-panel
sleep 1; shot 05-new-project
sleep 2; shot 06-project-open

echo "=== 5. the same app at 360px"; elapsed
adb_t shell wm size 360x800; adb_t shell wm density 160; sleep 2
adb_t shell am force-stop "$PKG"
adb_t shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1
sleep 15; shot 07-360-launch
MODE=width python3 "$(dirname "$0")/prism-probe.py" | tee "$OUT/probe-360.jsonl"
grep -q '"ok": false' "$OUT/probe-360.jsonl" && fail "a probe in the 360 pass reported ok:false"
shot 08-360-page
adb_t shell wm size reset; adb_t shell wm density reset

echo "=== 6. crashes"; elapsed
adb_t logcat -d > "$OUT/logcat.txt" 2>/dev/null
# Only the app's own lines can be a crash. "ANR in $PKG" already names the package; "FATAL EXCEPTION" does
# not, and on 2026-12-10 the PRISM gate printed a Google Play Services process's exception and its ENOENT
# as the app's own root cause for an app whose process had never existed.
. "$(dirname "$0")/logcat-attribution.sh"
app_lines "$OUT/logcat.txt" "$OUT/app-lines.txt" "$PKG" "$ADB"
if grep -qE "FATAL EXCEPTION|ANR in $PKG" "$OUT/app-lines.txt"; then
  grep -nE "FATAL EXCEPTION|ANR in $PKG" "$OUT/app-lines.txt" | head -5 | sed 's/^/  /'
  fail "the log carries a crash or ANR from $PKG"
elif [ ! -s "$OUT/app-lines.txt" ]; then
  SURF=$(surface_errors "$OUT/logcat.txt")
  if [ "${SURF:-0}" -gt 0 ]; then
    unmeasured "$PKG wrote no line at all in this window and the guest logged $SURF colour-buffer/surface error(s), so the emulator could not draw and no crash was measured"
  else
    unmeasured "$PKG wrote no line at all in this window, so whether it crashed was not measured"
  fi
else
  note "no FATAL EXCEPTION, no ANR in the app's own $(wc -l < "$OUT/app-lines.txt" | tr -d ' ') line(s)"
fi

echo "=== summary"; elapsed
if [ "$FAILS" -gt 0 ]; then echo "RESULT: $FAILS check(s) failed"; exit 1; fi
if [ "$UNMEAS" -gt 0 ]; then echo "RESULT: COULD-NOT-RUN - $UNMEAS check(s) could not be measured, so nothing is claimed about this build"; exit 3; fi
echo "RESULT: no check failed. The screenshots are the evidence."

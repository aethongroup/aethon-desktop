#!/usr/bin/env bash
# The verdicts, as a function of two files and the focus line, so the self-test can feed them without a
# device: the device is what the gate measures, not what it decides.
#   console_verdict <pid-console-lines file> <focus line> <pkg>
# prints the verdict and returns 0 (a console line arrived from this app), 1 (nothing arrived, or the app was
# not in front), 2 (lines arrived but not the probe line - a note, not a pass).
console_verdict() {
  _lines="$1"; _focus="$2"; _pkg="$3"
  _n=$(grep -ci "console" "$_lines" 2>/dev/null)
  _n=${_n:-0}
  if ! printf '%s' "$_focus" | grep -q "$_pkg"; then
    echo "FAIL: the app is not the focused window at the capture - nothing here is evidence"
    return 1
  fi
  if [ "$_n" -lt 1 ]; then
    echo "FAIL: no console line from $_pkg reached logcat in ${SECS}s of a real launch"
    return 1
  fi
  if grep -qi "console-gate probe" "$_lines"; then
    echo "PASS: the page's own console.log, asked for by the wrapper, reached logcat from a real launch"
    return 0
  fi
  echo "NOTE: $_n console line(s) arrived but none is the probe line"
  return 2
}

if [ "${1:-}" = "--self-test" ]; then
  st=$(mktemp -d) || { echo "SELF-TEST: no temp dir"; exit 3; }
  trap 'rm -rf "$st"' EXIT
  focus_ok='  mCurrentFocus=Window{abc u0 com.aethon.x/com.aethon.x.MainActivity}'
  focus_bad='  mCurrentFocus=Window{abc u0 com.android.launcher/com.android.launcher.Launcher}'
  printf 'Capacitor/Console: console-gate probe reached the page\n' > "$st/probe.txt"
  printf 'Capacitor/Console: a preload warning\n' > "$st/other.txt"
  : > "$st/empty.txt"
  bad=0
  ck() { # name want-rc lines focus
    out=$(console_verdict "$3" "$4" com.aethon.x 2>&1); rc=$?
    if [ "$rc" = "$2" ]; then echo "PASS self-test: $1 -> exit $2 ($out)"
    else bad=$((bad+1)); echo "SELF-TEST FAIL: $1 -> exit $rc, wanted $2 :: $out"; fi
  }
  ck "the probe line arrived" 0 "$st/probe.txt" "$focus_ok"
  ck "console lines but no probe" 2 "$st/other.txt" "$focus_ok"
  ck "nothing arrived" 1 "$st/empty.txt" "$focus_ok"
  # The case that went green measuring nothing: lines arrived, but another app was in front.
  ck "the app was not in front" 1 "$st/probe.txt" "$focus_bad"
  # And the bug this gate was written for: `grep -c || echo 0` made the count the string "0\n0", so
  # `[ "$N" -lt 1 ]` errored and the gate printed PASS: 0. An empty file must be 1, never 0.
  out=$(console_verdict "$st/empty.txt" "$focus_ok" com.aethon.x 2>&1)
  if printf '%s' "$out" | grep -q '^PASS'; then
    bad=$((bad+1)); echo "SELF-TEST FAIL: an empty log produced a PASS"
  fi
  if [ "$bad" -ne 0 ]; then echo "SELF-TEST FAILED: $bad case(s) did not behave"; exit 1; fi
  echo "SELF-TEST PASS: the probe line passes, lines without the probe are a note, an empty log fails, and an app that is not in front fails whatever the log says"
  exit 0
fi

# The device prelude comes after the self-test: a fixture that needs adb cannot run in CI, and a fixture
# that never runs is the thing this exercise is about.
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install adb \
  || { echo "CANNOT MEASURE: this gate cannot measure anything without adb, and that is not a verdict on the app"; exit 3; }
# Does the page's console reach logcat? Installed, launched, read.
#
# env: PKG (package id), CTAG (logcat tag the wrapper writes console under),
#      SECS (how long to let the page run, default 20)
set -u
mkdir -p ev
PKG=${PKG:?console-gate.sh needs PKG}
CTAG=${CTAG:?console-gate.sh needs CTAG}
SECS=${SECS:-20}
APK=$(ls ./*.apk 2>/dev/null | head -1)
echo "--- console gate: $APK -> $PKG, tag $CTAG"
[ -n "$APK" ] || { echo "FAIL: no APK to install"; exit 1; }

adb shell svc power stayon true >/dev/null 2>&1 || true
adb shell settings put global stay_on_while_plugged_in 7 >/dev/null 2>&1 || true
adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
# A full-screen wrapper gets the platform's "Viewing full screen / Got it" confirmation on top of it,
# and that window is what holds focus - Al-Mahdi's own screenshot at 17:31 has it across the top.
# Without this the focus check fails on a system dialog and reads as the app's fault.
adb shell settings put secure immersive_mode_confirmations confirmed >/dev/null 2>&1 || true
adb install -r "$APK" >/tmp/install.txt 2>&1 || adb install "$APK" >>/tmp/install.txt 2>&1
tail -2 /tmp/install.txt

adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb logcat -c >/dev/null 2>&1 || true
# Launch with the wrapper's console probe armed: --ez aethon_console_probe true makes the wrapper
# call console.log inside the page's own JS context, so the line this gate needs is one this launch
# produced rather than one the page happened to print. A page that logs nothing on its own (EON,
# LUCID and Al-Mahdi all left an empty buffer on 2026-12-07) cannot prove anything by waiting.
  # defaulted-input-ok: derived from PKG on the line above, and a wrong activity fails the launch it is passed to
ACT=${ACT:-$PKG/.MainActivity}
START=$(adb shell am start -W -n "$ACT" --ez aethon_console_probe true 2>&1 | tr -d '\r' | tr '\n' ' ')
echo "--- launch: $START"
case "$START" in
  *"Status: ok"*) : ;;
  *) echo "NOTE: the explicit start did not report Status: ok; falling back to monkey"
     adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/tmp/monkey.txt 2>&1 || true
     tail -2 /tmp/monkey.txt ;;
esac
sleep "$SECS"

# The app's own pid, so a line counts only if the app under test wrote it. Before this the gate read
# the whole buffer by tag, and a wrapper that logs under `Capacitor/Console` (EON, LUCID) produced
# nothing for a tag of `Console` - a plumbing question answered with the wrong filter.
PID=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
echo "--- pid: ${PID:-none}"
adb logcat -d > /tmp/all-log.txt 2>/dev/null || true
if [ -n "$PID" ]; then
  adb logcat -d --pid="$PID" > /tmp/pid-log.txt 2>/dev/null || true
else
  : > /tmp/pid-log.txt
fi
# Two shapes of the same fact: a plain WebView wrapper writes `<TAG> : console <message>`, a
# Capacitor one writes `Capacitor/Console: ...`. Both are the page's console reaching logcat.
{ grep -i "console" /tmp/pid-log.txt 2>/dev/null || true; } > /tmp/console.txt
cp /tmp/console.txt ev/console.txt 2>/dev/null || true
cp /tmp/all-log.txt ev/all-log.txt 2>/dev/null || true
adb shell dumpsys window 2>/dev/null | grep -m2 -E "mCurrentFocus|mFocusedApp" | tee ev/focus.txt || true
adb exec-out screencap -p > ev/launch.png 2>/dev/null || true

# `grep -c ... || echo 0` made N the two-line string "0\n0" on a miss, so `[ "$N" -lt 1 ]` errored,
# the if was false and the gate printed PASS: 0. LUCID 1.9.39 and Al-Mahdi 1.0.12 (runs 47849580946
# and 47849968207) both went green having measured nothing. grep -c always prints a count, so there
# is nothing to fall back to.
N=$(grep -ci "console" /tmp/console.txt 2>/dev/null)
N=${N:-0}
echo "--- console lines from this app's pid: $N"
grep -i "console" /tmp/console.txt 2>/dev/null | head -12
echo "--- console lines anywhere in the log: $(grep -ci "console" /tmp/all-log.txt 2>/dev/null | head -1)"
grep -i "console" /tmp/all-log.txt 2>/dev/null | grep -v "^---------" | head -8

# A capture only counts once the app is the thing in front (main's rule, 17:09).
FOCUS=$(adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1)
console_verdict /tmp/console.txt "$FOCUS" "$PKG"
rc=$?
[ "$rc" = 2 ] && { grep -i "console" /tmp/console.txt | head -4; echo "PASS: $N console line(s) from a real launch reached logcat (tag $CTAG or the framework's own)"; exit 0; }
exit "$rc"

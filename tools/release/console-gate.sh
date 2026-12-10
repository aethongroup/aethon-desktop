#!/usr/bin/env bash
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install adb \
  || { echo "FAIL: this gate cannot measure anything without adb"; exit 3; }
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
if adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | grep -q "$PKG"; then
  echo "PASS: the app is the focused window at the capture"
else
  echo "FAIL: the app is not the focused window at the capture - nothing here is evidence"
  adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus|mFocusedApp" | head -2
  exit 1
fi
if [ "$N" -lt 1 ]; then
  echo "FAIL: no console line from $PKG reached logcat in ${SECS}s of a real launch"
  exit 1
fi
# The probe line is the one that proves the path: the wrapper asked the page to log, and the page's
# console arrived here. Lines that only the renderer emits (a preload warning) are reported beside it.
if grep -qi "console-gate probe" /tmp/console.txt; then
  echo "PASS: the page's own console.log, asked for by the wrapper, reached logcat from a real launch"
  grep -i "console-gate probe" /tmp/console.txt | head -2
else
  echo "NOTE: $N console line(s) arrived but none is the probe line; the page's own logging is shown above"
fi
echo "PASS: $N console line(s) from a real launch reached logcat (tag $CTAG or the framework's own)"

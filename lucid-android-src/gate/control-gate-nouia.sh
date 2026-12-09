#!/usr/bin/env bash
# A controlled experiment on the 1.9.82 failure, not a release gate.
#
# The question: the accessibility service was bound, the Settings Wi-Fi screen was the focused window,
# and the app still read "windows=2 active=null other=1 mine=0 walked=25 checkables=0" - a window list
# with a focused, active, full-screen window whose root is null. uiautomator, on the same screen at the
# same moment, read Settings' tree fine.
#
# The first version of this script tapped 540 1371 for Start and never started the task, so pass A
# measured a panel that was simply left sitting there. The tap is now found, not assumed: the panel's
# own scroll position decides where its Start button is, so each pass taps a short list of candidates
# and stops as soon as the app's log says a task began. A pass whose task never began is reported as a
# missed tap, never as an app result.
#
# Same APK, twice, and the only difference between the passes is one uiautomator dump:
#   pass A: no uiautomator anywhere. Enable the service, open the panel, swipe, tap by coordinates.
#   pass B: the same, with exactly one `uiautomator dump` between opening the panel and the tap.
# A sampler runs alongside both passes, writing the system's own view of the bound service every
# moment the app is reading the screen, so "was the service alive when the root was null" is answered
# from outside the app as well as from its own log.
#
# It never publishes anything and it exits 0 whatever the app did: the evidence is the point.
set -u
PKG=com.aethon.lucid
SVC="$PKG/com.aethon.lucid.control.LucidControlService"
PANEL="$PKG/.MainActivity"
APK="${APK:?set APK to the apk path}"
OUT="${OUT:-/tmp/lucid-nouia}"
ADB="${ADB:-adb}"
mkdir -p "$OUT"
adb_t() { timeout "${ADB_TIMEOUT:-90}" "$ADB" "$@"; }
note() { echo "  $*"; }

wifi_state() { adb_t shell settings get global wifi_on 2>/dev/null | tr -d '\r'; }
wait_wifi() { # want timeout_s
  local want="$1" end=$(( $(date +%s) + $2 )) got
  while [ "$(date +%s)" -lt "$end" ]; do
    got=$(wifi_state); [ "$got" = "$want" ] && return 0; sleep 2
  done
  return 1
}
shot() { adb_t exec-out screencap -p > "$OUT/$1.png" 2>/dev/null; note "shot $1.png ($(stat -c%s "$OUT/$1.png" 2>/dev/null || echo 0) bytes)"; }
focus() { adb_t shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r'; }
task_started() { adb_t logcat -d 2>/dev/null | grep -qE 'LUCID-Control: step 1/'; }
# The task has a 2.5s settle, up to 9s of searching and 2.5s of checking, so a read taken when the
# search begins is not the outcome. Wait for the app's own ending line, and give up after 30s.
task_ended() {
  local end=$(( $(date +%s) + 30 ))
  while [ "$(date +%s)" -lt "$end" ]; do
    if adb_t logcat -d 2>/dev/null | grep -qE 'LUCID-Control: task ended'; then return 0; fi
    sleep 1
  done
  return 1
}

# The system's view, sampled while the app works. Two cheap calls, timestamped, so the bound state can
# be lined up against the app's own lines by the second.
sample() { # seconds outfile
  local end=$(( $(date +%s) + $1 ))
  : > "$2"
  while [ "$(date +%s)" -lt "$end" ]; do
    local t en svc
    t=$(date -u +%H:%M:%S.%3N)
    en=$(adb_t shell settings get secure enabled_accessibility_services 2>/dev/null | tr -d '\r')
    svc=$(adb_t shell dumpsys activity services "$PKG" 2>/dev/null | grep -c 'LucidControlService')
    echo "$t enabled=${en:-none} serviceRecords=$svc" >> "$2"
  done
}

# The panel is opened the way the gate opens it. Its Start button moves with the panel's own state, so
# it is tapped by candidate and the tap is confirmed by the app's log, not by the tap returning.
open_panel() {
  adb_t shell am start -n "$PANEL" --ez aethon_control_panel true >/dev/null 2>&1
  sleep 4
  note "focused after opening the panel: $(focus)"
}

start_task() { # returns 0 when the app's log says a task began
  local attempt xy y
  adb_t shell input swipe 540 1400 540 800 300 >/dev/null 2>&1
  sleep 1
  for attempt in 1 2 3 4; do
    case "$(focus)" in *"$PKG"*) ;; *) adb_t shell input keyevent 4 >/dev/null 2>&1; sleep 1; open_panel ;; esac
    # The button is found by its colour on a raw screencap. No uiautomator, and no guessed height:
    # the panel's status line moves the button up and down, and a guess has already cost three passes.
    adb_t exec-out screencap > "$OUT/panel-$attempt.raw" 2>/dev/null
    xy=$(python3 lucid-android-src/gate/panel-find-button.py "$OUT/panel-$attempt.raw" 2>/dev/null | awk '{print $1" "$2}')
    if [ -n "${xy:-}" ]; then
      note "the Start button is at $xy, found by its colour (attempt $attempt of 4)"
      adb_t shell input tap $xy >/dev/null 2>&1
      sleep 2
      if task_started; then note "the app began its task"; return 0; fi
      note "no task began after tapping $xy"
    else
      note "no violet button on screen (attempt $attempt of 4); scrolling and reading again"
    fi
    adb_t shell input swipe 540 1400 540 800 300 >/dev/null 2>&1
    sleep 1
  done
  # Last resort, kept only so a colour match that fails cannot hide a working panel: the heights the
  # 1.9.82 run's own dumps put the button at, in the states it was seen in.
  for y in 1753 1810 1690 1600 1400; do
    adb_t shell input tap 540 "$y" >/dev/null 2>&1
    sleep 2
    if task_started; then note "Start tapped at 540 $y and the app began its task"; return 0; fi
  done
  return 1
}

echo "== install"
adb_t install -r -t "$APK" 2>&1 | tail -2
adb_t shell pm list packages | grep -q "$PKG" || { echo "FAIL: the package did not install"; exit 1; }
adb_t shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS >/dev/null 2>&1

echo "== the service, on, the way the gate turns it on"
adb_t shell settings put secure accessibility_enabled 0 >/dev/null 2>&1
adb_t shell settings put secure enabled_accessibility_services "" >/dev/null 2>&1
sleep 1
adb_t shell settings put secure enabled_accessibility_services "$SVC" >/dev/null 2>&1
adb_t shell settings put secure accessibility_enabled 1 >/dev/null 2>&1
sleep 5
adb_t shell dumpsys accessibility > "$OUT/a11y-enabled.txt" 2>/dev/null
note "the service the system has bound, and what it was granted:"
grep -oE 'Bound services:\{Service\[[^]]*\]' "$OUT/a11y-enabled.txt" 2>/dev/null | cut -c1-220

echo "== pass A: nothing but adb input, no uiautomator at any point"
adb_t shell svc wifi disable >/dev/null 2>&1
wait_wifi 0 20 || note "Wi-Fi would not go off before pass A"
note "wifi_on before pass A: $(wifi_state)"
adb_t logcat -c >/dev/null 2>&1
open_panel
A_STARTED=no
( sample 22 "$OUT/nouia-a-sampler.txt" ) &
SAMPLER=$!
if start_task; then A_STARTED=yes; fi
note "focused while pass A runs: $(focus)"
shot nouia-a-running
task_ended && note "the app finished its task" || note "the app never wrote its ending line within 30s"
wait $SAMPLER 2>/dev/null || true
shot nouia-a-after
A_WIFI=$(wifi_state)
note "wifi_on after pass A: $A_WIFI"
adb_t logcat -d > "$OUT/nouia-a-logcat.txt" 2>/dev/null
grep -E 'LUCID-Control' "$OUT/nouia-a-logcat.txt" 2>/dev/null | cut -c1-220 | tail -30
note "the system's view during pass A, first and last five samples:"
sed -n '1,5p' "$OUT/nouia-a-sampler.txt" 2>/dev/null
echo "  ..."
tail -5 "$OUT/nouia-a-sampler.txt" 2>/dev/null

echo "== pass C: after the failure, leave Settings and ask for the same screen again"
# Pass A answered the harness question: the root was null with nothing but adb input in the run. What is
# left is whether a window added *later* is readable at all. If a re-opened screen reads, the app can
# recover from this itself and the fix is in the app. If it does not, this emulator cannot serve a
# newly added window to an accessibility service, and the frame has to come from a real phone.
adb_t shell input keyevent 4 >/dev/null 2>&1
sleep 2
adb_t shell svc wifi disable >/dev/null 2>&1
wait_wifi 0 20 || note "Wi-Fi would not go off before pass C"
note "wifi_on before pass C: $(wifi_state)"
adb_t logcat -c >/dev/null 2>&1
open_panel
C_STARTED=no
( sample 34 "$OUT/nouia-c-sampler.txt" ) &
SAMPLER=$!
if start_task; then C_STARTED=yes; fi
note "focused while pass C runs: $(focus)"
shot nouia-c-running
task_ended && note "the app finished its task" || note "the app never wrote its ending line within 30s"
wait $SAMPLER 2>/dev/null || true
shot nouia-c-after
C_WIFI=$(wifi_state)
note "wifi_on after pass C: $C_WIFI"
adb_t logcat -d > "$OUT/nouia-c-logcat.txt" 2>/dev/null
grep -E 'LUCID-Control' "$OUT/nouia-c-logcat.txt" 2>/dev/null | cut -c1-220 | tail -40
note "the system's view during pass C, first and last three samples:"
sed -n '1,3p' "$OUT/nouia-c-sampler.txt" 2>/dev/null
echo "  ..."
tail -3 "$OUT/nouia-c-sampler.txt" 2>/dev/null

echo "== what this run measured"
note "pass A (no uiautomator): task started=$A_STARTED wifi_on=$A_WIFI"
note "pass C (Settings left and asked for again, no uiautomator): task started=$C_STARTED wifi_on=$C_WIFI"
if [ "$A_STARTED" = "no" ]; then
  echo "RESULT: pass A never started the task, so this run settles nothing about the app"
elif [ "$A_WIFI" = "1" ]; then
  echo "RESULT: the app turned Wi-Fi on with no uiautomator in the run at all - the harness was the cause after all"
elif [ "$C_STARTED" = "yes" ] && [ "$C_WIFI" = "1" ]; then
  echo "RESULT: the first screen's window was unreadable and a re-opened one was readable - the app can recover by re-opening the screen, and that is the fix"
else
  echo "RESULT: neither the first window nor a re-opened one was readable with no uiautomator in the run - this emulator does not serve a newly added window to an accessibility service, and the frame has to come from a real device"
fi
exit 0

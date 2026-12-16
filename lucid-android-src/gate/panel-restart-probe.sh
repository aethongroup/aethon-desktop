#!/usr/bin/env bash
# Does the panel come back on its own when the app's process is killed while a task runs?
#
# Why this exists. In run 48488366780 the control build (1.9.97) ran the Wi-Fi task correctly - the
# switch was pressed and the Wi-Fi came on - and then the panel did not come back: six reads over six
# seconds saw com.android.settings in front, and every row after the task failed on it. The app's own
# log showed the process being replaced twice under that task (pids 4158 -> 7140 -> 7302). That is what
# a phone does under memory pressure, and nobody had measured whether LUCID's panel survives it.
#
# This is a probe, not a gate. It publishes nothing, passes nothing and fails nothing: the answer to the
# question is data, whatever it turns out to be. It exits 0 when it measured and 3 when it could not,
# because "I could not look" is not one of the answers.
#
# What it measures, with times from one clock:
#   leg A  the task is started, the app's process is killed with SIGKILL while the task is in flight,
#          and the phone is then watched for 60 s with no input at all: does the process come back, and
#          does the panel come to the front by itself?
#   leg B  if nothing came back, the panel is opened the way a person would (am start on the launcher
#          entry) and the probe reads how long that took and what the panel says once it is up.
#
# Env: APK (required), OUT (default /tmp/lucid-panel-restart), ADB (default adb).
set -u
PKG=com.aethon.lucid
SVC="$PKG/com.aethon.lucid.control.LucidControlService"
PANEL="$PKG/.MainActivity"
ADB=${ADB:-adb}
OUT=${OUT:-/tmp/lucid-panel-restart}
ADB_TIMEOUT=${ADB_TIMEOUT:-90}
# APK is required (the header says so). It used to default to "$GITHUB_WORKSPACE/release.apk", which with
# neither set is /release.apk: a path that does not exist reads as a target, and the probe then fails on
# the install instead of saying the target was never named.
if [ -z "${APK:-}" ]; then
  if [ -n "${GITHUB_WORKSPACE:-}" ]; then
    APK="$GITHUB_WORKSPACE/release.apk"
  else
    echo "COULD-NOT-RUN: no APK was named and GITHUB_WORKSPACE is not set, so there is no artifact to install"
    exit 3
  fi
fi
mkdir -p "$OUT"
T0=$(date +%s)
# The offset this prints is the only timeline the log has, so it comes from a clock that cannot step.
elapsed() { echo "+$(awk -v a="${T0:-0}" -v b="$(cut -d' ' -f1 /proc/uptime 2>/dev/null || echo 0)" 'BEGIN{printf "%d", b-a}')s"; }
adb_t() { timeout "$ADB_TIMEOUT" "$ADB" "$@"; }
note() { echo "  $*"; }
now() { date +%H:%M:%S; }

pid_now() { adb_t shell pidof "$PKG" 2>/dev/null | tr -d '\r'; }
focus() { adb_t shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r'; }
dump_ui() { # outfile
  adb_t shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb_t shell cat /sdcard/ui.xml > "$1" 2>/dev/null
  [ -s "$1" ]
}
panel_text() { # dump file
  python3 - "$1" <<'PY'
import sys, xml.etree.ElementTree as ET
try:
    t = ET.parse(sys.argv[1]).getroot()
except Exception:
    # Not an empty panel: an unreadable dump. Saying nothing here made a broken read look like a panel
    # with no text on it, which is the same defect as the tap above, one line further down.
    print("<the dump could not be parsed, so this is not what the panel says>"); raise SystemExit(0)
print(" | ".join((n.get("text") or "") for n in t.iter("node") if (n.get("text") or "").strip()))
PY
}
# A tap is a reading, and a reading has to be able to say it could not be taken. panel-tap.py's exit
# status is the difference between "searched and it is not there" (4) and "could not read the dump" (2
# for a usage error, 3 for a dump it could not parse, anything else for a crash). Before this the probe
# threw that status away with 2>/dev/null and treated both as "not on screen", so a python failure looked
# exactly like a panel with no such control and the row blamed the app for the instrument's blindness.
# 0 found (the point is on stdout), 4 searched and not on screen, 3 could not measure.
tap_point() { # dumpfile label errfile
  local xy rc
  xy=$(python3 lucid-android-src/gate/panel-tap.py "$1" "$2" 2>"$3")
  rc=$?
  case "$rc" in
    0) if [ -n "${xy:-}" ]; then printf '%s' "$xy"; return 0; fi
       echo "panel-tap.py exited 0 and printed no point, so the tap it found has no coordinates" >> "$3"
       return 3 ;;
    4) return 4 ;;
    *) return 3 ;;
  esac
}

tap_label() { # label
  local label="$1" i xy rc
  for i in 1 2 3 4; do
    if dump_ui "$OUT/ui-$i.xml"; then
      xy=$(tap_point "$OUT/ui-$i.xml" "$label" "$OUT/tap-$i.txt"); rc=$?
      if [ "$rc" -eq 0 ]; then
        note "$(elapsed) tapping '$label' at $xy ($(tr -d '\n' < "$OUT/tap-$i.txt"))"
        adb_t shell input tap $xy
        return 0
      fi
      if [ "$rc" -ne 4 ]; then
        note "$(elapsed) COULD NOT MEASURE whether '$label' is on the panel: panel-tap.py could not read the dump (exit $rc): $(tr -d '\n' < "$OUT/tap-$i.txt" | cut -c1-200)"
        return 3
      fi
    fi
    adb_t shell input swipe 540 1500 540 600 250 >/dev/null 2>&1
    sleep 1
  done
  return 1
}
shot() { adb_t exec-out screencap -p > "$OUT/$1.png" 2>/dev/null; note "$(elapsed) shot $1.png ($(stat -c%s "$OUT/$1.png" 2>/dev/null || echo 0) bytes)"; }
service_bound() { adb_t shell dumpsys accessibility 2>/dev/null | grep -qi "LucidControlService"; }
panel_in_front() { case "$(focus)" in *"$PKG"*) return 0 ;; esac; return 1; }

if [ "${1:-}" = "--selftest" ]; then
  # The three answers have to be three answers: found, searched-and-not-there, could-not-look. A guard
  # that cannot be shown to refuse is not a guard, so each case is planted here.
  rc=0; T=$(mktemp -d)
  printf '%s' '<?xml version="1.0" encoding="UTF-8"?><hierarchy><node text="Allow" clickable="true" bounds="[10,10][110,110]"/></hierarchy>' > "$T/allow.xml"
  printf '%s' '<?xml version="1.0" encoding="UTF-8"?><hierarchy><node text="Deny" clickable="true" bounds="[10,10][110,110]"/></hierarchy>' > "$T/deny.xml"
  got=$(tap_point "$T/allow.xml" "Allow" "$T/e1")
  { [ $? -eq 0 ] && [ -n "$got" ]; } || { echo "SELFTEST FAIL: a dump with Allow on it was not read as found"; rc=1; }
  tap_point "$T/deny.xml" "Allow" "$T/e2" >/dev/null
  [ $? -eq 4 ] || { echo "SELFTEST FAIL: a dump without Allow was not read as searched-and-not-there (exit 4)"; rc=1; }
  tap_point "$T/missing.xml" "Allow" "$T/e3" >/dev/null
  [ $? -eq 3 ] || { echo "SELFTEST FAIL: a dump that could not be read was not reported as could-not-measure (exit 3)"; rc=1; }
  [ -s "$T/e3" ] || { echo "SELFTEST FAIL: the failure's own stderr was discarded instead of kept"; rc=1; }
  rm -rf "$T"
  [ "$rc" -eq 0 ] && echo "SELFTEST PASS: found, searched-and-not-there and could-not-measure are three different answers, and a failure keeps its stderr"
  exit "$rc"
fi

[ -f "$APK" ] || { echo "COULD-NOT-RUN: no APK at $APK, so there is nothing to install and nothing was measured."; exit 3; }
echo "== install"
note "apk: $APK ($(stat -c%s "$APK" 2>/dev/null || echo 0) bytes, sha256 $(sha256sum "$APK" | cut -d' ' -f1))"
adb_t install -r -t "$APK" 2>&1 | tail -2
adb_t shell pm list packages | grep -q "$PKG" || { echo "COULD-NOT-RUN: the package did not install, so nothing below would run."; exit 3; }

echo "== the service and the panel, set up the way the control gate does it"
adb_t shell appops set "$PKG" ACCESS_RESTRICTED_SETTINGS allow >/dev/null 2>&1
note "restricted settings: $(adb_t shell appops get "$PKG" ACCESS_RESTRICTED_SETTINGS 2>/dev/null | tr -d '\r')"
adb_t shell settings put secure enabled_accessibility_services "$SVC" >/dev/null 2>&1
adb_t shell settings put secure accessibility_enabled 1 >/dev/null 2>&1
sleep 3
service_bound && note "the system has the accessibility service bound" \
  || note "the service is not bound yet; the task may still start, and every row below says which it was"
adb_t shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS >/dev/null 2>&1
note "notifications: $(adb_t shell dumpsys package "$PKG" 2>/dev/null | grep -m1 POST_NOTIFICATIONS | tr -d '\r')"
adb_t shell am start -n "$PANEL" --ez aethon_control_panel true >/dev/null 2>&1
sleep 3
PID_BEFORE=$(pid_now)
note "$(elapsed) the panel is open on pid ${PID_BEFORE:-none}; focus: $(focus)"
panel_in_front || note "the panel is not the focused window before the task starts (focus: $(focus))"

echo "== leg A: start the task, kill the process while it runs, then watch with no input"
adb_t shell svc wifi disable >/dev/null 2>&1
sleep 2
adb_t logcat -c >/dev/null 2>&1
tap_label "Start the task" || { echo "COULD-NOT-RUN: 'Start the task' is not on the panel, so no task could be started and nothing was measured."; exit 3; }
IN_FLIGHT=no
TAP_UNMEASURED=no
for i in $(seq 1 20); do
  sleep 1
  # A runtime permission dialog is not a task. Run 48492984989 tapped Start and landed on
  # GrantPermissionsActivity, so the task never reached step 2/4 and the probe had nothing to kill. The
  # gate grants POST_NOTIFICATIONS before it starts; this probe does the same and answers the dialog too,
  # in case the app asks for anything else the first time it runs a task.
  if dump_ui "$OUT/ui-inflight-$i.xml"; then
    if adb_t shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | grep -q permissioncontroller; then
      xy=$(tap_point "$OUT/ui-inflight-$i.xml" "Allow" "$OUT/tap-allow-$i.txt"); rc=$?
      case "$rc" in
        0) note "$(elapsed) a permission dialog was in front; tapped Allow at $xy"; adb_t shell input tap $xy; sleep 1 ;;
        4) note "$(elapsed) a permission dialog was in front and 'Allow' was not on it: panel-tap.py searched the dump and did not find it" ;;
        *) note "$(elapsed) COULD NOT MEASURE the permission dialog: panel-tap.py could not read $OUT/ui-inflight-$i.xml (exit $rc), so whether Allow was on screen is not known: $(tr -d '\n' < "$OUT/tap-allow-$i.txt" | cut -c1-200)"
           TAP_UNMEASURED=yes ;;
      esac
    fi
  fi
  if adb_t logcat -d 2>/dev/null | grep -q "step 2/4"; then IN_FLIGHT=yes; break; fi
done
TASK_PID=$(pid_now)
note "$(elapsed) task in flight: ${IN_FLIGHT} (pid ${TASK_PID:-none}, focus: $(focus))"
[ "$IN_FLIGHT" = yes ] || { echo "COULD-NOT-RUN: the task never reached step 2/4, so there was no running task to kill and nothing was measured.$([ "$TAP_UNMEASURED" = yes ] && echo ' A permission dialog was in front at least once and whether Allow was on it could not be measured, so the reason this task did not start is not known.')"; exit 3; }
shot probe-task-running

adb_t root >/dev/null 2>&1
sleep 2
KILL_AT=$(date +%s)
adb_t shell kill -9 "$TASK_PID" >/dev/null 2>&1
note "$(elapsed) SIGKILL sent to pid $TASK_PID at $(now)"
shot probe-just-killed

BACK_AT=""; PANEL_BACK_AT=""
for i in $(seq 1 60); do
  sleep 1
  p=$(pid_now); f=$(focus)
  if [ -z "$BACK_AT" ] && [ -n "$p" ]; then
    BACK_AT=$(( $(date +%s) - KILL_AT ))
    note "$(elapsed) the process is back: pid ${p:-none} (+${BACK_AT}s after the kill)"
  fi
  if [ -z "$PANEL_BACK_AT" ] && case "$f" in *"$PKG"*) true ;; *) false ;; esac; then
    PANEL_BACK_AT=$(( $(date +%s) - KILL_AT ))
    note "$(elapsed) the panel is in front by itself (+${PANEL_BACK_AT}s after the kill): $f"
    break
  fi
  [ $((i % 10)) -eq 0 ] && note "$(elapsed) +${i}s: pid ${p:-none}, focus: ${f:-none}"
done
shot probe-after-60s
echo "  the app's own log since the task started:"
adb_t logcat -d 2>/dev/null | grep -E "LUCID-Control" | tail -20 | cut -c1-180 | sed 's/^/    /'

echo "== leg B: what a person's own tap gets, when nothing came back by itself"
TAP_AT=""; TAP_PANEL_AT=""
if [ -z "$PANEL_BACK_AT" ]; then
  TAP_AT=$(date +%s)
  adb_t shell am start -n "$PANEL" --ez aethon_control_panel true >/dev/null 2>&1
  note "$(elapsed) opened the panel the way a person would"
  for i in $(seq 1 30); do
    sleep 1
    if panel_in_front; then TAP_PANEL_AT=$(( $(date +%s) - TAP_AT )); break; fi
  done
  if [ -n "$TAP_PANEL_AT" ]; then
    note "$(elapsed) the panel came up +${TAP_PANEL_AT}s after the tap"
  else
    note "$(elapsed) the panel did not come up within 30 s of the tap (focus: $(focus))"
  fi
  dump_ui "$OUT/ui-after-tap.xml" && { note "the panel says:"; panel_text "$OUT/ui-after-tap.xml" | tr '|' '\n' | sed -n '1,25p' | cut -c1-140; }
  shot probe-after-tap
else
  note "not needed: the panel came back on its own"
fi

PID_AFTER=$(pid_now)
echo
echo "RESULT: pid_before=${PID_BEFORE:-none} pid_killed=${TASK_PID:-none} process_back=$([ -n "$BACK_AT" ] && echo "${BACK_AT}s" || echo no) panel_back_by_itself=$([ -n "$PANEL_BACK_AT" ] && echo "${PANEL_BACK_AT}s" || echo no) panel_after_a_tap=$([ -n "$TAP_PANEL_AT" ] && echo "${TAP_PANEL_AT}s" || echo "$([ -n "$PANEL_BACK_AT" ] && echo not-needed || echo no)") pid_after=${PID_AFTER:-none} apk_sha256=$(sha256sum "$APK" | cut -d' ' -f1)"
echo "PROBE: measured. This is data about what the phone did, not a verdict on the build: it publishes nothing and passes nothing."
exit 0

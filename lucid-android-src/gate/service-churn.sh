#!/usr/bin/env bash
# Not a gate. Two numbers and the system's own account of the accessibility service's churn.
#
# The question: on API 33 the service binds and unbinds every three to five seconds with nothing
# asking it to (eight cycles in thirty seconds in run 48212922763), and a task only survives when it
# lands inside a long bind window. The Wi-Fi task is the shortest thing LUCID does, so anything longer
# is cut mid-flight and the person is told "the phone's accessibility service was unbound by the
# system" while they were doing nothing.
#
# What this prints, because these are the two numbers the work is judged by:
#   1. cycles in a sixty-second idle window, with the service on and no task running;
#   2. five tasks in a row, each one's outcome and the Wi-Fi state it left behind.
#
# And it keeps the system's side of it: AccessibilityManagerService's own lines for the whole run,
# dumped at the END. The gate's snapshot is taken after the first task and never sees the churn that
# starts later, which is why reading that file harder answered nothing.
set -u
PKG=com.aethon.lucid
SVC="$PKG/com.aethon.lucid.control.LucidControlService"
PANEL="$PKG/.MainActivity"
APK="${APK:?set APK to the apk path}"
OUT="${OUT:-/tmp/lucid-churn}"
ADB="${ADB:-adb}"
IDLE="${IDLE:-60}"
TASKS="${TASKS:-5}"
mkdir -p "$OUT"
a() { timeout "${ADB_TIMEOUT:-120}" "$ADB" "$@"; }
note() { echo "  $*"; }
dump() { a shell uiautomator dump /sdcard/d.xml >/dev/null 2>&1; a shell cat /sdcard/d.xml > "$OUT/$1.xml" 2>/dev/null; }
open_panel() { a shell am start -n "$PANEL" --ez aethon_control_panel true >/dev/null 2>&1; sleep 2; }
wifi_state() { a shell settings get global wifi_on 2>/dev/null | tr -d '\r'; }
connects() { a logcat -d 2>/dev/null | grep -c 'LUCID-Control: service connected' || true; }
unbinds() { a logcat -d 2>/dev/null | grep -c 'LUCID-Control: service unbound' || true; }
endeds() { a logcat -d 2>/dev/null | grep -c 'LUCID-Control: task ended' || true; }
last_end() { a logcat -d 2>/dev/null | grep 'LUCID-Control: task ended' | tail -1 | sed 's/.*LUCID-Control: //' | cut -c1-140; }

note "installing $(basename "$APK")"
a install -r -g "$APK" >/dev/null 2>&1 || { echo "FAIL: the APK did not install"; exit 1; }
a shell settings put secure enabled_accessibility_services "$SVC" >/dev/null 2>&1
a shell settings put secure accessibility_enabled 1 >/dev/null 2>&1
a shell appops set "$PKG" android:access_restricted_settings allow >/dev/null 2>&1
a shell svc wifi disable >/dev/null 2>&1
sleep 5

# ---------------------------------------------------------------- 1. idle churn
note "idle window: ${IDLE}s, service on, no task started"
a logcat -c >/dev/null 2>&1
sleep "$IDLE"
C=$(connects); U=$(unbinds)
note "idle window result: $C connect(s), $U unbind(s) in ${IDLE}s with no task running"
a logcat -d 2>/dev/null | grep -E 'LUCID-Control: service (connected|unbound)' | cut -c1-160 > "$OUT/idle-service.log"
cut -c1-160 "$OUT/idle-service.log" | sed -n '1,20p'
# The system's own account of the same window.
a logcat -d 2>/dev/null | grep -E 'AccessibilityManagerService|AccessibilityServiceConnection|ActivityManager.*com\.aethon\.lucid' | cut -c1-200 > "$OUT/idle-a11y.log"
note "the system's own lines in that window: $(wc -l < "$OUT/idle-a11y.log") line(s)"
cut -c1-200 "$OUT/idle-a11y.log" | sed -n '1,15p'

# ---------------------------------------------------------------- 2. five tasks
tap_label() { # dumpname label
  local name="$1" label="$2" xy i
  for i in 0 1 2 3 4; do
    dump "$name"
    xy=$(python3 lucid-android-src/gate/panel-tap.py "$OUT/$name.xml" "$label" 2>/dev/null)
    if [ -n "${xy:-}" ]; then a shell input tap $xy; return 0; fi
    a shell input swipe 540 1500 540 700 250 >/dev/null 2>&1
    sleep 1
  done
  return 1
}

# Two blocks, three tasks each, and the only difference between them is one line: whether the panel
# is brought forward while the task is running. That is what a person does when they open the app to
# see how the task is going, and it is the one thing every run that showed unbinds did and this one
# did not.
DONE=0; STOPPED=0; FAILED=0; UNREADABLE=0; INTERRUPTED=0; NOTASK=0
: > "$OUT/tasks.log"
for mode in quiet forward; do
  for n in 1 2 3 4 5; do
    a shell svc wifi disable >/dev/null 2>&1
    sleep 2
    open_panel
    E_BEFORE=$(endeds); U_BEFORE=$(unbinds)
    if ! tap_label "task-$mode-$n" "Start the task"; then
      note "task $mode $n: no Start button on the panel"; NOTASK=$((NOTASK+1)); echo "task $mode $n: no start button" >> "$OUT/tasks.log"; continue
    fi
    if [ "$mode" = forward ]; then
      # What the gate and both photograph runs do, and what a person does when they open the app.
      sleep 1
      a shell am start -n "$PANEL" --ez aethon_control_panel true >/dev/null 2>&1
      sleep 1
      dump "forward-$n"
    fi
    WAITED=0
    while [ "$WAITED" -lt 60 ]; do
      [ "$(endeds)" -gt "$E_BEFORE" ] && break
      sleep 1; WAITED=$((WAITED+1))
    done
    LINE=$(last_end)
    W=$(wifi_state)
    U_DURING=$(( $(unbinds) - U_BEFORE ))
    case "$LINE" in
      "task ended done"*) DONE=$((DONE+1)); VERDICT=done ;;
      "task ended stopped"*) STOPPED=$((STOPPED+1)); VERDICT=stopped ;;
      "task ended failed"*) FAILED=$((FAILED+1)); VERDICT=failed ;;
      "task ended unreadable"*) UNREADABLE=$((UNREADABLE+1)); VERDICT=unreadable ;;
      "task ended interrupted"*) INTERRUPTED=$((INTERRUPTED+1)); VERDICT=interrupted ;;
      *) VERDICT=none; NOTASK=$((NOTASK+1)) ;;
    esac
    note "task $mode $n: $VERDICT after ${WAITED}s, wifi_on=$W, unbinds during=$U_DURING | $LINE"
    echo "task $mode $n: $VERDICT waited=${WAITED}s wifi_on=$W unbinds=$U_DURING | $LINE" >> "$OUT/tasks.log"
  done
done

# ---------------------------------------------------------------- 3. the whole run, from the system
a logcat -d 2>/dev/null | grep -E 'LUCID-Control' > "$OUT/full-control.log"
a logcat -d 2>/dev/null | grep -E 'AccessibilityManagerService|AccessibilityServiceConnection' > "$OUT/full-a11y.log"
a shell dumpsys accessibility > "$OUT/dumpsys-accessibility.txt" 2>/dev/null
note "whole run: $(wc -l < "$OUT/full-control.log") control line(s), $(wc -l < "$OUT/full-a11y.log") system accessibility line(s)"

{
  echo "CHURN: connects in ${IDLE}s idle: $C"
  echo "CHURN: unbinds in ${IDLE}s idle: $U"
  echo "CHURN: quiet tasks done: $(grep -c '^task quiet .*: done' "$OUT/tasks.log" || true) of $(grep -c '^task quiet' "$OUT/tasks.log" || true)"
  echo "CHURN: forward tasks done: $(grep -c '^task forward .*: done' "$OUT/tasks.log" || true) of $(grep -c '^task forward' "$OUT/tasks.log" || true)"
  echo "CHURN: quiet tasks with an unbind during: $(grep '^task quiet' "$OUT/tasks.log" | grep -c 'unbinds=[1-9]' || true)"
  echo "CHURN: forward tasks with an unbind during: $(grep '^task forward' "$OUT/tasks.log" | grep -c 'unbinds=[1-9]' || true)"
  echo "CHURN: quiet tasks unreadable: $(grep -c '^task quiet .*: unreadable' "$OUT/tasks.log" || true) of $(grep -c '^task quiet' "$OUT/tasks.log" || true)"
  echo "CHURN: forward tasks unreadable: $(grep -c '^task forward .*: unreadable' "$OUT/tasks.log" || true) of $(grep -c '^task forward' "$OUT/tasks.log" || true)"
  echo "CHURN: tasks interrupted by the system: $INTERRUPTED"
  echo "CHURN: tasks done in total: $DONE / stopped: $STOPPED / failed: $FAILED / unreadable: $UNREADABLE / interrupted: $INTERRUPTED / never started: $NOTASK"
  echo "CHURN: image $(a shell getprop ro.build.version.sdk 2>/dev/null | tr -d '\r') / $(a shell getprop ro.build.fingerprint 2>/dev/null | tr -d '\r' | cut -c1-90)"
  echo "CHURN: apk sha256 ${APK_SHA256:-not given}"
} | tee "$OUT/churn-verdict.txt"
exit 0

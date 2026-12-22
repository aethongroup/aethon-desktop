#!/usr/bin/env bash
# RECEIVER-ONLY probe: what Android logs when an installed app's package is replaced by `adb install -r`.
#
# This is NOT the in-app update. It does not press the app's Update button, it does not use the app's
# Updater or PackageInstaller session, and so it does not reproduce the installer's STATUS_SUCCESS callback
# (the second hook RelaunchReceiver listens to). It reproduces the one thing a package replacement always
# does: the system sends ACTION_MY_PACKAGE_REPLACED to the new build. That is the receiver's first hook, and
# the question this answers is whether the system delivered it and what became of the launch the receiver
# asked for. The in-app path stays proved by apk-in-app-update.yml (version 2.7.5 -> 2.7.6).
#
# Since 2026-12-15 it also answers the question the fix turned on: after the replacement, does anything
# appear in the shade, and does the app open when the person taps its own icon, saying which version it
# updated to? The notification permission is GRANTED before that read, on purpose: with it refused, "no
# notification" would be true for the wrong reason and would prove nothing about the app's code.
#
# Exit codes are the gate contract: 0 measured and the supported path works with nothing in the shade,
# 1 measured and one of those is false, 3 could not measure (and says which instrument failed).
#
# Runs inside the emulator action. Both packages are the published, release-signed builds: no signing is
# touched, nothing is built, nothing is published. The one setting it changes is the notification grant,
# on the emulator only, because that is what makes the absence of a notification a measurement.
#
#   OLDER_APK, NEWER_APK   local files, already held to their sha256 by the workflow
#   PKG                    the application id
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of adb without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was proved here"; exit 3; }
OUT=ev; mkdir -p "$OUT"
say() { printf '%s\n' "$*" | tee -a "$OUT/probe.txt"; }

adb wait-for-device
for i in $(seq 1 60); do [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break; sleep 2; done
say "RECEIVER-ONLY PROBE: normal package replacement with adb install -r. It does not reproduce the in-app installer's success callback."

adb install -r "$OLDER_APK" > "$OUT/install-older.txt" 2>&1 || { say "COULD-NOT-RUN: the older build did not install: $(tr '\n' ' ' < "$OUT/install-older.txt" | cut -c1-160)"; exit 3; }
BEFORE=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | awk -F= '/versionName=/{print $2; exit}')
say "installed versionName before: ${BEFORE:-unread}"

# The app is open when a person taps Update, so open it, and let it settle. The harness starts it with
# `am start` (uid 2000, the shell), which is how the log tells this launch apart from one the app asks for.
adb shell am start -n "$PKG/.MainActivity" > "$OUT/start-older.txt" 2>&1
sleep 20
TOP_BEFORE=$(adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -m1 "topResumedActivity" | sed 's/^ *//')
say "before the replacement: $TOP_BEFORE"
APPUID=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | awk -F= '/userId=/{print $2; exit}' | awk '{print $1}')
say "the app's uid: ${APPUID:-unread}"

# Clear the log here, so every line read below happened during or after the replacement.
adb logcat -c 2>/dev/null || true
T0=$(date +%s)
adb install -r "$NEWER_APK" > "$OUT/install-newer.txt" 2>&1
IRC=$?
say "adb install -r newer: exit $IRC: $(tr '\n' ' ' < "$OUT/install-newer.txt" | cut -c1-120)"
AFTER=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | awk -F= '/versionName=/{print $2; exit}')
say "installed versionName after: ${AFTER:-unread}"

# Poll the resumed activity for 60 seconds, so "it came back" and "it never came back" are both read.
SEEN=no
for i in $(seq 1 30); do
  T=$(adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -m1 "topResumedActivity" | sed 's/^ *//')
  case "$T" in *"$PKG"*) SEEN="yes, ${i}x2s after the install returned"; break ;; esac
  sleep 2
done
say "the app was the top resumed activity within 60 s of the replacement: $SEEN"
say "top resumed activity at the end: $(adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -m1 'topResumedActivity' | sed 's/^ *//')"

adb logcat -d -b all -v threadtime > "$OUT/logcat-all.txt" 2>/dev/null || echo "logcat could not be read" > "$OUT/logcat-all.txt"
say "system log read: $(wc -l < "$OUT/logcat-all.txt" | tr -d ' ') lines, from the moment before the replacement"

# Lines, grouped by what each kind of line would prove. A group with no lines is itself a statement: the
# system did not log that. The unfiltered log is in ev/logcat-all.txt.
G() { # <title> <regex>
  echo; echo "## $1"
  grep -aE "$2" "$OUT/logcat-all.txt" | cut -c1-230 | head -25
  echo "(lines matching: $(grep -acE "$2" "$OUT/logcat-all.txt"))"
}
{
  echo "package-replacement evidence for $PKG (receiver-only; app uid ${APPUID:-unread})"
  G "the replacement itself (system broadcasts about the package)" "PACKAGE_REPLACED|PACKAGE_ADDED|PACKAGE_REMOVED|PACKAGE_CHANGED"
  G "a process started for a broadcast to this app (receiver delivery)" "(am_proc_start|Start proc).*$PKG.*broadcast|for broadcast .*$PKG"
  G "the receiver by name" "RelaunchReceiver"
  G "activity starts for this package (who asked: uid)" "ActivityTaskManager: START u0.*$PKG"
  G "a background launch refused by the system" "Abort background|background activity|BAL_BLOCK|Background activity launch blocked|ActivityStarter.*abort"
  G "the app process and its top-resumed state" "am_proc_start.*$PKG|wm_set_resumed_activity.*$PKG|wm_on_top_resumed_gained.*$PKG|am_proc_died.*$PKG|am_kill.*$PKG"
} | tee "$OUT/probe-evidence.txt"

# ---------------------------------------------------------------------------------------------------
# What he sees. The update cannot reopen the app (measured above, and it is the system's rule, not a bug
# to fix), so the route is his own tap on the icon and the app's own word for what happened. This is the
# half of the row that says the supported path works, and that nothing was left in the shade.
FAILS=0; NM=0
fail() { say "FAIL: $*"; FAILS=$((FAILS+1)); }
nm()   { say "NOT MEASURED: $*"; NM=1; }

say ""
say "--- the notification permission is granted first, so a notification would appear if anything posted one"
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS > "$OUT/grant.txt" 2>&1 \
  || say "grant: $(tr '\n' ' ' < "$OUT/grant.txt" | cut -c1-160)"
# Two readers, because the first version of this grepped the package dump for the permission's NAME and matched
# the "requested permissions" list - a line that says nothing about whether it was granted. That read reported a
# granted permission as unreadable on 2026-12-15 (run 49515559425, where pm grant had in fact succeeded).
GRANT=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -oE 'POST_NOTIFICATIONS: granted=(true|false)' | head -1)
OPS=$(adb shell appops get "$PKG" POST_NOTIFICATION 2>/dev/null | tr -d '\r' | head -1 | sed 's/^ *//')
say "POST_NOTIFICATIONS: ${GRANT:-not printed by the package dump}; appops: ${OPS:-unread}"
case "${GRANT:-}" in
  *granted=true*) : ;;
  *) case "${OPS:-}" in
       *allow*) say "POST_NOTIFICATIONS: the package dump did not print the grant, and appops says $(printf '%s' "$OPS" | cut -c1-60)" ;;
       *) nm "the notification permission is not granted on this guest (dump: ${GRANT:-nothing}, appops: ${OPS:-unread}), so 'nothing in the shade' would be true for the wrong reason" ;;
     esac ;;
esac

say ""
say "--- what the app put in the shade after the replacement"
adb shell dumpsys notification --noredact > "$OUT/notifications.txt" 2>&1 || true
if [ -s "$OUT/notifications.txt" ]; then
  NOTIF=$(grep -ac "pkg=$PKG" "$OUT/notifications.txt" 2>/dev/null || true)
  case "${NOTIF:-}" in
    ''|*[!0-9]*) nm "the notification list could not be read, so whether anything is in the shade is unknown" ;;
    0) say "notifications posted by $PKG: none - nothing of ours is in the shade, which is his rule and this app's design" ;;
    *) say "notifications posted by $PKG: $NOTIF"; grep -a "pkg=$PKG" "$OUT/notifications.txt" | cut -c1-200 | head -5
       fail "the app put $NOTIF notification(s) in the shade after the update; his rule is that nothing of ours appears there" ;;
  esac
else
  nm "dumpsys notification wrote nothing, so the shade was not read"
fi

say ""
say "--- the supported reopen: HOME, then a tap on the app's own icon"
adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1; sleep 3
LABEL="الحياة"
TAP=""
for attempt in home drawer; do
  if [ "$attempt" = drawer ]; then
    adb shell input swipe 540 1400 540 500 300 >/dev/null 2>&1; sleep 3
  fi
  adb shell uiautomator dump /sdcard/launcher.xml >/dev/null 2>&1
  adb pull /sdcard/launcher.xml "$OUT/launcher-$attempt.xml" >/dev/null 2>&1
  TAP=$(python3 - "$OUT/launcher-$attempt.xml" "$LABEL" <<'PY'
import re, sys
try:
    xml = open(sys.argv[1], encoding='utf-8', errors='replace').read()
except OSError:
    raise SystemExit
label = sys.argv[2]
hit = None
for m in re.finditer(r'<node[^>]*>', xml):
    t = m.group(0)
    if label not in t:
        continue
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', t)
    if not b:
        continue
    x1, y1, x2, y2 = map(int, b.groups())
    if x2 - x1 < 40 or y2 - y1 < 40:
        continue
    hit = ((x1 + x2) // 2, (y1 + y2) // 2)
    if 'content-desc="%s"' % label in t:
        break
print("%d %d" % hit if hit else "")
PY
)
  [ -n "$TAP" ] && { say "the app's icon is on the $attempt screen at $TAP (\"$LABEL\")"; break; }
  say "no node labelled \"$LABEL\" on the $attempt screen ($(grep -ac 'node' "$OUT/launcher-$attempt.xml" 2>/dev/null || echo 0) nodes read)"
done

if [ -z "$TAP" ]; then
  nm "the app's own icon was not found on the home screen or in the drawer, so the supported reopen was never tried"
else
  adb logcat -c 2>/dev/null || true
  # shellcheck disable=SC2086
  adb shell input tap $TAP >/dev/null 2>&1
  OPENED=no
  for i in $(seq 1 15); do
    T=$(adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -m1 "topResumedActivity" | sed 's/^ *//')
    case "$T" in *"$PKG"*) OPENED="yes, ${i}x2s after the tap"; break ;; esac
    sleep 2
  done
  say "the app was the top resumed activity after the icon tap: $OPENED"
  # The second reader, so "the app opened" is not one grep's word against the app's own silence. On
  # 2026-12-15 (run 49521359569) the top-resumed read said yes and the app logged no onCreate line at all,
  # and the row printed a NOT MEASURED that read like a gap in our notice code. The app's onCreate logs
  # unconditionally (first-run, update-seen or package-times), so a RESUMED activity with no line is a
  # contradiction between two instruments and gets said as one.
  ACT=$(adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | awk -v p="$PKG" 'index($0,p"/.MainActivity"){f=1} f&&/state=/{print; exit}' | grep -oE 'state=[A-Z]+' | head -1 || true)
  say "the system says the app's activity is: ${ACT:-not found in dumpsys}"
  [ "$OPENED" = no ] && fail "tapping the app's own icon did not open the app, so the only supported way back after an update does not work"
  # The whole buffer, not one tag: the filtered read on 2026-12-15 (run 49518678358) carried only the
  # receiver's line, and the only full dump in the evidence was taken BEFORE the tap - so "the app logged no
  # update-seen line" could not be told apart from "the app was resumed rather than started, so onCreate never
  # ran". Two tags say which: AlHayatUpdate is the notice, AlHayatFileCheck is logged on every onCreate.
  adb logcat -d > "$OUT/logcat-after-tap.txt" 2>/dev/null || true
  grep -a "AlHayatUpdate\|AlHayatFileCheck" "$OUT/logcat-after-tap.txt" > "$OUT/update-notice.txt" 2>/dev/null || true
  grep -a "am_proc_start.*$PKG\|Start proc.*$PKG" "$OUT/logcat-after-tap.txt" >> "$OUT/update-notice.txt" 2>/dev/null || true
  if [ -s "$OUT/update-notice.txt" ]; then
    sed 's/^/    /' "$OUT/update-notice.txt" | cut -c1-200 | head -10 | tee -a "$OUT/probe.txt"
  fi
  SEEN=$(grep -a -m1 'update-seen' "$OUT/update-notice.txt" 2>/dev/null || true)
  if [ -z "$SEEN" ]; then
    case "${ACT:-}" in
      state=RESUMED)
        fail "the system shows the app's activity RESUMED after the icon tap and the app logged no onCreate line in the same window: those two cannot both be true, because this app's onCreate logs on every path. The instrument is contradicted by the app, so nothing here is a verdict on the notice"
        ;;
      state=*)
        fail "the app's activity is ${ACT} after the icon tap and the app logged no onCreate line, so the app never came back to the screen and the notice never had a chance to run"
        ;;
      *)
        nm "the app's activity could not be read from dumpsys (${ACT:-empty}) and the app logged no onCreate line, so whether it came back was not measured"
        ;;
    esac
  else
    case "$SEEN" in
      *"to=$AFTER"*) say "the app's own account of the update: $(printf '%s' "$SEEN" | sed 's/^.*update-seen/update-seen/')" ;;
      *) fail "the app reported an update to a version that is not the installed one ($AFTER): $SEEN" ;;
    esac
  fi
fi

say ""
if [ "$FAILS" != 0 ]; then say "FAIL: $FAILS of the rows above went red on this run"; exit 1; fi
if [ "$NM" = 1 ]; then say "COULD-NOT-RUN: a row above had nothing to measure (see every NOT MEASURED line); this run is not a verdict"; exit 3; fi
say "PASS: the update landed, nothing of ours is in the shade, and the app opened from its own icon saying which version it is"
exit 0

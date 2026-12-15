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
# Runs inside the emulator action. Both packages are the published, release-signed builds: no signing is
# touched, nothing is built, nothing is published, no setting on the device is changed.
#
#   OLDER_APK, NEWER_APK   local files, already held to their sha256 by the workflow
#   PKG                    the application id
set -uo pipefail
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
exit 0

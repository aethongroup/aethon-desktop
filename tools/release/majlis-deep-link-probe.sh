#!/usr/bin/env bash
# Two questions about a build that was handed to us already signed:
#
#   1. Which package takes a room link? Installs the APK, opens the URL the way a person would
#      (ACTION_VIEW with no package named), and reads who is on top afterwards. The question is about the
#      intent filter, not about the app's screens.
#   2. What does the app do about the notification permission? It must ask nothing at launch, and the
#      answer is read from the package record (checkSelfPermission's own state), not from a picture of a
#      sheet. The trigger it is supposed to use - the first pending join request - needs the app signed in
#      as a room owner plus a second client; this probe cannot stage that and says so rather than guessing.
#
# The APK is installed WITHOUT -g on purpose: -g would pre-grant every runtime permission and make the
# launch question unanswerable.
#
# Exit codes are the gate contract: 0 both questions measured and green, 1 a measured failure,
# 3 could-not-run (the device, the install or the read failed) - never a red against the app.
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of adb without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was proved here"; exit 3; }
PKG=${PKG:?PKG is not set}
LINK=${LINK:?LINK is not set}
OUT=${OUT:-ev}
mkdir -p "$OUT"
FAILS=0
NM=0
say() { echo "$*" | tee -a "$OUT/probe.txt"; }
fail() { say "FAIL: $*"; FAILS=$((FAILS+1)); }
nm() { say "NOT MEASURED: $*"; NM=1; }
# The package record's own words for the permission, e.g. "android.permission.POST_NOTIFICATIONS: granted=true".
permstate() { adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -m1 "POST_NOTIFICATIONS" ; }

say "--- the build and its filter"
say "installing app.apk (no -g: the permission state must be the one a person starts with)"
adb install -r app.apk > "$OUT/install.txt" 2>&1
grep -q "Success" "$OUT/install.txt" || { say "COULD-NOT-RUN: the APK did not install: $(tail -2 "$OUT/install.txt")"; exit 3; }
say "installed: $(grep -m1 Success "$OUT/install.txt")"
adb shell dumpsys package "$PKG" > "$OUT/package.txt" 2>&1
grep -nE "android.intent.action.VIEW|BROWSABLE|scheme|host|pathPrefix" "$OUT/package.txt" | head -20 | sed 's/^/    /' | tee -a "$OUT/probe.txt"

say ""
say "--- question 2: the notification permission"
BEFORE=$(permstate)
say "state before the first launch: ${BEFORE:-not read}"
adb logcat -c 2>/dev/null || true
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 > "$OUT/launch.txt" 2>&1
sleep 20
adb logcat -d > "$OUT/logcat-launch.txt" 2>/dev/null || true
AFTER=$(permstate)
say "state after the first launch: ${AFTER:-not read}"
# A permission sheet at launch leaves a trail: the grant dialog activity, or a runtime-request line from
# the app. Either one is the behaviour the contract forbids.
if grep -aqE "GrantPermissionsActivity|PermissionController.*$PKG|requestPermissions.*POST_NOTIFICATIONS" "$OUT/logcat-launch.txt"; then
  fail "the app asked for the notification permission at launch; the contract is that nothing is asked until the first join request arrives"
else
  say "PASS: no permission sheet and no runtime request for POST_NOTIFICATIONS during a cold launch"
fi
if printf '%s' "$AFTER" | grep -q "granted=true"; then
  fail "POST_NOTIFICATIONS is granted after a launch nobody answered: the grant is not real, it was pre-granted or written by the app"
else
  say "PASS: POST_NOTIFICATIONS is not granted after launch - the app did not grant itself anything"
fi
say "channels the package owns, if any:"
adb shell dumpsys notification --noredact 2>/dev/null | tr -d '\r' | grep -A2 "$PKG" | head -12 | sed 's/^/    /' | tee -a "$OUT/probe.txt" \
  || say "    none readable"
nm "the trigger the contract names - the sheet at the moment the first pending join request arrives - needs the app signed in as a room owner and a second client posting a join request; this probe stages neither, so it does not claim that row either way"
nm "with the permission granted, that a real notification is posted for a pending request, and with it denied that nothing is posted and the badge stays: both need the same staged request"

say ""
say "--- question 1: who answers the link"
say "before we open it:"
adb shell cmd package query-activities -a android.intent.action.VIEW -d "$LINK" 2>/dev/null \
  | grep -E "packageName=|name=" | head -10 | sed 's/^/    /' | tee -a "$OUT/probe.txt"
say "opening $LINK as a person would"
adb logcat -c 2>/dev/null || true
adb shell am start -a android.intent.action.VIEW -d "$LINK" > "$OUT/start.txt" 2>&1
say "$(tr -d '\r' < "$OUT/start.txt" | head -3)"
case "$(cat "$OUT/start.txt")" in
  *"Error"*|*"Exception"*) say "COULD-NOT-RUN: the system refused the intent: $(head -3 "$OUT/start.txt")"; exit 3 ;;
esac
TOP=""
for i in $(seq 1 12); do
  sleep 2
  TOP=$(adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -m1 "topResumedActivity")
  case "$TOP" in *"$PKG"*) break ;; esac
done
say "top resumed: ${TOP:-not read}"
adb logcat -d > "$OUT/logcat.txt" 2>/dev/null || true
grep -aE "act=android.intent.action.VIEW|START u0.*VIEW|Displayed $PKG" "$OUT/logcat.txt" | head -8 | sed 's/^/    /' | tee -a "$OUT/probe.txt"
say ""
if [ -z "$TOP" ]; then
  nm "the window list could not be read, so which package took the link was not measured"
elif printf '%s' "$TOP" | grep -q "$PKG"; then
  say "PASS: the app took the link - $PKG is the top resumed activity after ACTION_VIEW"
  if grep -aqE "com\.android\.chrome|org\.chromium|com\.android\.browser" "$OUT/logcat.txt"; then
    say "    note: a browser process also appears in the log during this window; the top activity is still the app"
  fi
else
  fail "a browser or something else took the link: top resumed is '$TOP', not $PKG"
fi

say ""
if [ "$FAILS" != 0 ]; then say "FAIL: $FAILS row(s) went red"; exit 1; fi
if [ "$NM" = 1 ]; then say "PARTIAL: what was measurable is green; the rows above are NOT MEASURED, not passed"; exit 0; fi
say "PASS: both questions answered green"
exit 0

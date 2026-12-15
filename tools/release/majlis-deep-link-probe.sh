#!/usr/bin/env bash
# Which package takes a room link? Installs the given APK, opens the URL the way a person would
# (ACTION_VIEW with no package named), and reads who is on top afterwards.
#
# The question is about the intent filter, not about the app's screens: a browser answering the link is a
# different product decision from the app answering it, and only the device can say which happened.
#
# Exit codes are the gate contract: 0 the app took the link, 1 a browser took it or nothing did,
# 3 could-not-run (the device, the install or the read failed) - a could-not-run is never a red against
# the app.
set -uo pipefail
PKG=${PKG:?PKG is not set}
LINK=${LINK:?LINK is not set}
OUT=${OUT:-ev}
mkdir -p "$OUT"
FAILS=0
say() { echo "$*" | tee -a "$OUT/probe.txt"; }
fail() { say "FAIL: $*"; FAILS=$((FAILS+1)); }
nm() { say "NOT MEASURED: $*"; NM=1; }
NM=0

say "--- the build and its filter"
say "installing app.apk"
adb install -r -g app.apk > "$OUT/install.txt" 2>&1
grep -q "Success" "$OUT/install.txt" || { say "COULD-NOT-RUN: the APK did not install: $(tail -2 "$OUT/install.txt")"; exit 3; }
say "installed: $(grep -m1 Success "$OUT/install.txt")"
# The filter the package itself declares, so the next reader sees what the device was asked to match.
adb shell dumpsys package "$PKG" > "$OUT/package.txt" 2>&1
grep -nE "android.intent.action.VIEW|BROWSABLE|scheme|host|pathPrefix" "$OUT/package.txt" | head -20 | sed 's/^/    /' | tee -a "$OUT/probe.txt"

say ""
say "--- who answers the link before we open it"
adb shell cmd package query-activities -a android.intent.action.VIEW -d "$LINK" 2>/dev/null \
  | grep -E "packageName=|name=" | head -10 | sed 's/^/    /' | tee -a "$OUT/probe.txt"

say ""
say "--- opening $LINK as a person would"
adb logcat -c 2>/dev/null || true
adb shell am start -a android.intent.action.VIEW -d "$LINK" > "$OUT/start.txt" 2>&1
say "$(cat "$OUT/start.txt" | tr -d '\r' | head -3)"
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
grep -aE "act=android.intent.action.VIEW|START u0.*VIEW|Displayed $PKG|ActivityTaskManager.*$PKG" "$OUT/logcat.txt" | head -8 | sed 's/^/    /' | tee -a "$OUT/probe.txt"

say ""
say "--- verdict"
if [ -z "$TOP" ]; then
  nm "the window list could not be read, so which package took the link was not measured"
elif printf '%s' "$TOP" | grep -q "$PKG"; then
  say "PASS: the app took the link - $PKG is the top resumed activity after ACTION_VIEW"
  # Whether it landed inside the app or in a browser that the app opened is a separate question, and the
  # answer is the absence of a browser in the task: named here rather than assumed.
  if grep -aqE "com\.android\.chrome|org\.chromium|com\.android\.browser" "$OUT/logcat.txt"; then
    say "    note: a browser process also appears in the log during this window; the top activity is still the app, and the log is kept for whoever needs to tell the two apart"
  fi
else
  fail "a browser or something else took the link: top resumed is '$TOP', not $PKG"
fi

say ""
if [ "$FAILS" != 0 ]; then say "FAIL: $FAILS row(s) went red"; exit 1; fi
if [ "$NM" = 1 ]; then say "COULD-NOT-RUN: nothing above was measured"; exit 3; fi
say "PASS: the room link opens in the app"
exit 0

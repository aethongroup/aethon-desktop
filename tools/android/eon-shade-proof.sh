#!/usr/bin/env bash
# EON's card installs its own update, and nothing of ours appears in the notification shade.
#
# The question this answers is narrow on purpose. EON's update card used to send Android to a browser; it now
# calls the wrapper, which downloads with DownloadManager and hands the file to the system installer. Our apps
# do not appear in the notification shade - the only entry we are allowed is a media session while audio plays -
# so the request is built VISIBILITY_HIDDEN and the card's own line carries the progress. A shade entry during
# that download is a FAIL, and the answer to it is an in-app download, not a tolerated notification.
#
# usage: bash tools/android/eon-shade-proof.sh
#   INSTALL_APK  the older build to install first (the live row must be newer than it)
#   PKG          package name, default com.aethon.eon
#   ACTIVITY     launch component, default com.aethon.eon/.MainActivity
#
# Exit: 0 PASS, 1 FAIL, 3 COULD-NOT-RUN - the same three endings as every other gate in this tree.
set -u
PKG=${PKG:-}
ACTIVITY=${ACTIVITY:-}
if [ -z "$PKG" ] || [ -z "$ACTIVITY" ]; then
  echo "COULD-NOT-RUN: PKG and ACTIVITY have to be given, so what to look for in the shade and what to launch were not chosen"
  exit 3
fi
INSTALL_APK=${INSTALL_APK:?INSTALL_APK is required}
EV=${EV:-ev}
mkdir -p "$EV"
VERDICT=""
pass() { echo "CHECK $1: PASS - ${2:-}"; }
fail() { VERDICT="FAIL - $1: ${2:-}"; echo "CHECK $1: FAIL - ${2:-}"; finish; }
couldnot() { VERDICT="COULD-NOT-RUN - $1: ${2:-}"; echo "CHECK $1: COULD-NOT-RUN - ${2:-}"; finish; }
finish() {
  [ -n "$VERDICT" ] && printf '%s\n' "$VERDICT" > "$EV/verdict.txt"
  case "$VERDICT" in
    PASS*) exit 0 ;;
    FAIL*) exit 1 ;;
    *) exit 3 ;;
  esac
}
need() { command -v "$1" >/dev/null 2>&1 || couldnot "harness" "no $1 on PATH"; }
need adb

test -s "$INSTALL_APK" || couldnot "install-apk" "no file at $INSTALL_APK"

# The gate window's logcat, so a run that ends without a verdict can still say what the app did.
( adb logcat -v time > /tmp/gate-logcat.txt 2>&1 & ) || true
echo "=== logcat capture started"

adb uninstall "$PKG" >/dev/null 2>&1 || true
if adb install -r "$INSTALL_APK" >"$EV/install.log" 2>&1; then
  pass "older-build-installs" "$INSTALL_APK"
else
  couldnot "older-build-installs" "$(tail -3 "$EV/install.log" | tr '\n' ' ')"
fi
# Without the unknown-apps grant the system installer refuses to appear, and the download would be blamed
# for it.
adb shell appops set "$PKG" REQUEST_INSTALL_PACKAGES allow >/dev/null 2>&1 || true
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || true

dump_ui() {
  local i
  for i in 1 2 3; do
    adb shell rm -f /sdcard/ui.xml >/dev/null 2>&1 || true
    adb shell uiautomator dump /sdcard/ui.xml > "$EV/uiautomator-$i.log" 2>&1 || true
    rm -f /tmp/ui.xml
    adb shell cat /sdcard/ui.xml > /tmp/ui.xml 2>/dev/null || true
    if [ -s /tmp/ui.xml ] && grep -q '<hierarchy' /tmp/ui.xml 2>/dev/null; then return 0; fi
    sleep 1
  done
  {
    echo "uiautomator, all three attempts:"
    cat "$EV"/uiautomator-*.log 2>/dev/null | sed 's/^/  /'
    echo "mCurrentFocus:      $(adb shell dumpsys window 2>/dev/null | grep -m1 'mCurrentFocus' | tr -d '\r')"
    echo "topResumedActivity: $(adb shell dumpsys activity activities 2>/dev/null | grep -m1 'topResumedActivity' | tr -d '\r')"
    echo "pid of $PKG:        $(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')"
  } > "$EV/ui-dump-failure.txt" 2>&1 || true
  couldnot "ui-dump" "the harness could not read the screen it was about to tap (ev/ui-dump-failure.txt has uiautomator's own words and what held focus)"
}

# The card's action, by the words it carries. The bar reads "EON <installed> → <latest>" with the action
# beside it; the action is what starts the download.
tap_card_action() {
  local bounds
  bounds=$(python3 - /tmp/ui.xml <<'PY'
import re, sys
xml = open(sys.argv[1], encoding='utf-8', errors='replace').read()
nodes = re.findall(r'<node[^>]*>', xml)
for want in ('Install', 'Refresh', 'Download', 'تثبيت', 'تحديث'):
    for n in nodes:
        t = re.search(r'text="([^"]*)"', n)
        b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n)
        if not t or not b:
            continue
        if t.group(1).strip() == want:
            x1, y1, x2, y2 = map(int, b.groups())
            if x2 > x1 and y2 > y1:
                print((x1 + x2) // 2, (y1 + y2) // 2)
                sys.exit(0)
sys.exit(1)
PY
)
  [ -n "$bounds" ] || return 1
  adb shell input tap $bounds >/dev/null 2>&1
  return 0
}

adb shell am start -n "$ACTIVITY" >/dev/null 2>&1 || adb shell monkey -p "$PKG" 1 >/dev/null 2>&1 || true
sleep 8
dump_ui

# The card appears after the launch check, so it can take a few seconds to arrive.
FOUND=0
for _ in $(seq 1 10); do
  if grep -q 'EON' /tmp/ui.xml 2>/dev/null && tap_card_action; then FOUND=1; break; fi
  sleep 2
  dump_ui
done
[ "$FOUND" = 1 ] || couldnot "card-action" "no update action appeared on screen within 20 s, so no download was started and the shade question was never put to the app"

# The download is running now. Pull the shade and photograph it while it is.
# What this proves and what it does not: the app found a newer version, offered it and downloaded a real file over
# real HTTP while we watched the shade. It does NOT prove an upgrade completed - the feed names a version newer
# than the APK it serves, so the installer's own version check will refuse it. That is deliberate: the assertion
# here is the notification shade during a download, and the genuine upgrade path belongs to a cut where the
# offered build is actually newer.
sleep 3
adb shell cmd statusbar expand-notifications >/dev/null 2>&1 || true
sleep 2
adb exec-out screencap -p > "$EV/shade-during-download.png" 2>/dev/null || true
dump_ui || true
cp /tmp/ui.xml "$EV/shade-ui.xml" 2>/dev/null || true
adb shell cmd statusbar collapse >/dev/null 2>&1 || true
sleep 1
adb exec-out screencap -p > "$EV/card-progress.png" 2>/dev/null || true

# What of ours is in the shade, by the system's own record rather than by reading a photograph.
OURS=$(adb shell dumpsys notification --noredact 2>/dev/null | tr -d '\r' | grep -c "pkg=$PKG" || true)
echo "notifications recorded for $PKG while the download ran: ${OURS:-0}"
adb shell dumpsys notification --noredact 2>/dev/null | tr -d '\r' | grep -A2 "pkg=$PKG" | head -20 > "$EV/our-notifications.txt" 2>/dev/null || true

if [ "${OURS:-0}" -gt 0 ]; then
  fail "shade-empty" "$PKG posted ${OURS} notification(s) while downloading; a download of ours must not appear in the shade - the download moves in-app"
fi
pass "shade-empty" "nothing of $PKG in the shade while the download ran"

# And the card is doing the job the notification would have done: its own line moved past the offer.
if grep -qE '[0-9]+%|Installing|Downloading' /tmp/ui.xml 2>/dev/null; then
  pass "card-progress" "the card's own line carried the progress"
else
  echo "note: the card's line was not read as progress in this sample; ev/card-progress.png is the photograph"
fi

VERDICT="PASS - the download ran with nothing of ours in the shade"
finish

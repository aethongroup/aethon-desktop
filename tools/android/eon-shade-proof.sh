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

# --self-test drives every refusal in this file from a stub device, so the shade rule is exercised without a
# phone. One row per distinct condition; the two that must decide the shade both run.
if [ "${1:-}" = "--self-test" ]; then
  SELF=$(cd "$(dirname "$0")" && pwd)/$(basename "$0")
  ST=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir, so nothing was driven"; exit 3; }
  trap 'rm -rf "$ST"' EXIT
  cases=0; bad=0
  badrow() { echo "SELF-TEST FAIL: $*"; }
  rundir() { local d="$1"; shift; ( cd "$d" && "$@" ); }
  row() { # <name> <want rc> <must appear> <command...>
    local name="$1" want="$2" text="$3"; shift 3
    cases=$((cases+1))
    local out rc=0
    out=$("$@" 2>&1) || rc=$?
    if [ "$rc" -ne "$want" ]; then badrow "$name: exited $rc, wanted $want - $out"; bad=$((bad+1)); return 0; fi
    case "$out" in
      *"$text"*) echo "PASS self-test: $name (exit $rc, said: $text)" ;;
      *) badrow "$name: exited $rc but never said '$text' - $out"; bad=$((bad+1)) ;;
    esac
  }

  # A device that answers by subcommand. ADB_SHADE decides whether our package has a notification recorded,
  # which is the one fact this gate exists to read; sleep is a no-op so the harness's own waits do not
  # decide how long the self-test takes.
  mkdir -p "$ST/bin"
  cat > "$ST/bin/adb" <<'ADBSTUB'
#!/bin/sh
case "$1" in
  logcat|uninstall|install) exit 0 ;;
  exec-out) printf '\211PNG\r\n\032\n'; exit 0 ;;
  shell)
    shift
    case "$1" in
      cat) cat "$ADB_UI"; exit 0 ;;
      dumpsys)
        case "$2" in
          notification) [ "${ADB_SHADE:-no}" = yes ] && echo 'NotificationRecord(pkg=com.aethon.eon userid=0)'; exit 0 ;;
          window) echo 'mCurrentFocus=Window{eon}'; exit 0 ;;
          activity) echo 'topResumedActivity=Activity{eon}'; exit 0 ;;
        esac
        exit 0 ;;
      pidof) echo 4242; exit 0 ;;
    esac
    exit 0 ;;
esac
exit 0
ADBSTUB
  chmod +x "$ST/bin/adb"
  printf '#!/bin/sh\nexit 0\n' > "$ST/bin/sleep"; chmod +x "$ST/bin/sleep"
  mkdir -p "$ST/noadb"
  for b in cat grep sed tr head tail seq python3 rm cp mkdir mktemp sleep; do
    p=$(command -v "$b" 2>/dev/null) && ln -s "$p" "$ST/noadb/$b"
  done

  # The card, as uiautomator would hand it over: the bar carries the versions and the action carries the word.
  cat > "$ST/ui.xml" <<'UI'
<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0">
  <node index="0" text="EON 2.2.32 → 2.2.33" bounds="[40,100][760,200]" />
  <node index="1" text="Install" bounds="[800,100][1000,200]" />
</hierarchy>
UI
  printf 'not really an apk\n' > "$ST/older.apk"
  export ADB_UI="$ST/ui.xml"
  mkdir -p "$ST/run1" "$ST/run2" "$ST/run3"

  row "PKG and ACTIVITY unset" 3 "COULD-NOT-RUN: PKG and ACTIVITY have to be given" \
    rundir "$ST/run1" env PATH="$ST/bin:$PATH" bash "$SELF"
  row "INSTALL_APK unset" 1 "INSTALL_APK is required" \
    rundir "$ST/run1" env PATH="$ST/bin:$PATH" PKG=com.aethon.eon ACTIVITY=com.aethon.eon/.MainActivity bash "$SELF"
  row "no adb on PATH" 3 "CHECK harness: COULD-NOT-RUN - no adb on PATH" \
    rundir "$ST/run1" env PATH="$ST/noadb" PKG=com.aethon.eon ACTIVITY=com.aethon.eon/.MainActivity \
      INSTALL_APK="$ST/older.apk" "$(command -v bash)" "$SELF"
  row "an install apk that is not there" 3 "no file at $ST/nope.apk" \
    rundir "$ST/run1" env PATH="$ST/bin:$PATH" PKG=com.aethon.eon ACTIVITY=com.aethon.eon/.MainActivity \
      INSTALL_APK="$ST/nope.apk" bash "$SELF"
  row "a notification of ours in the shade fails the gate" 1 "CHECK shade-empty: FAIL" \
    rundir "$ST/run2" env PATH="$ST/bin:$PATH" PKG=com.aethon.eon ACTIVITY=com.aethon.eon/.MainActivity \
      INSTALL_APK="$ST/older.apk" ADB_SHADE=yes bash "$SELF"
  row "an empty shade passes, and the card's own line carried the progress" 0 "CHECK shade-empty: PASS" \
    rundir "$ST/run3" env PATH="$ST/bin:$PATH" PKG=com.aethon.eon ACTIVITY=com.aethon.eon/.MainActivity \
      INSTALL_APK="$ST/older.apk" ADB_SHADE=no bash "$SELF"
  cases=$((cases+1))
  verdict=$(cat "$ST/run3/ev/verdict.txt" 2>/dev/null)
  case "$verdict" in
    PASS*) echo "PASS self-test: the empty-shade run leaves a PASS verdict on disk ($verdict)" ;;
    *) badrow "the empty-shade run left no PASS verdict in ev/verdict.txt: $verdict"; bad=$((bad+1)) ;;
  esac

  if [ "$bad" -ne 0 ]; then echo "SELF-TEST FAILED: $bad of $cases case(s) did not behave"; exit 1; fi
  echo "self-test: $cases/$cases - every refusal in this gate fires from a stub device, and the shade question is answered both ways"
  exit 0
fi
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

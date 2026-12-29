#!/usr/bin/env bash
# ask_card_gate.sh - press the control that used to open a native dialog, and prove the card a person sees.
#
# WHY. prompt() returns null in the Android shell, so every button wired to it did nothing on the platform he
# installs. The code half is closed - the shipped page calls no dialog - but that is a claim about code, not
# about a surface. This presses the real control on a device and asserts the in-page card's own text.
#
# WHAT IT REFUSES TO ACCEPT:
#   - a dump that is not the app's own screen (a launcher or a System UI dialog is not the app), COULD-NOT-RUN
#     naming the package it got instead;
#   - a tap whose control cannot be found: it fails loudly rather than tapping nothing and calling it a pass;
#   - a pass that cannot name the string it looked for: the assertion prints the text it required.
#
# The default strings are the shipped page's own, read from android/sentrix/assets/app.js on 2026-12-29:
#   the control  "Clear the log"
#   the card     "Delete the local log? This cannot be undone."
# Both can be overridden, but a caller that overrides them is naming what it expects to see, which is the point.
#
# USAGE  APK=/path/app.apk bash tools/device/ask_card_gate.sh
#        PKG=... ACT=... CONTROL='Clear the log' CARD='Delete the local log? This cannot be undone.' ...
# EXIT   0 the card appeared with its own text; 1 the card did not appear or the control was absent; 3 nothing
#        could be measured (no adb, no apk, no dump, a dump of another package).
set -uo pipefail

PKG="${PKG:-com.datum.ident}"
ACT="${ACT:-}"
APK="${APK:-}"
EV="${EV:-ev}"
CONTROL="${CONTROL:-Clear the log}"
CARD="${CARD:-Delete the local log? This cannot be undone.}"
SELFTEST=0
[ "${1:-}" = "--self-test" ] && SELFTEST=1

dump_pkg() {
  python3 - "$1" <<'PYDP'
import collections, re, sys
try:
    xml = open(sys.argv[1], encoding="utf-8", errors="replace").read()
except Exception:
    print("")
    raise SystemExit(0)
c = collections.Counter(re.findall(r'package="([^"]+)"', xml))
print(c.most_common(1)[0][0] if c else "")
PYDP
}

# $1 = dump xml, $2 = the text to find. Prints the centre of the first node whose text or description contains it,
# or nothing. Prints nothing rather than guessing, and the caller treats nothing as a loud failure.
find_control() {
  python3 - "$1" "$2" <<'PYFC'
import re, sys
xml = open(sys.argv[1], encoding="utf-8", errors="replace").read()
want = sys.argv[2].lower()
for n in re.findall(r'<node[^>]*>', xml):
    t = (re.search(r'text="([^"]*)"', n) or [None, ""])[1]
    d = (re.search(r'content-desc="([^"]*)"', n) or [None, ""])[1]
    if want and want in (t + " " + d).lower():
        b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n)
        if not b:
            continue
        x1, y1, x2, y2 = map(int, b.groups())
        print("%d %d %s" % ((x1 + x2) // 2, (y1 + y2) // 2, t or d))
        raise SystemExit(0)
print("")
PYFC
}

has_text() {  # $1 = dump xml, $2 = the text required
  python3 - "$1" "$2" <<'PYHT'
import re, sys
xml = open(sys.argv[1], encoding="utf-8", errors="replace").read()
want = sys.argv[2].lower()
texts = [t.lower() for t in re.findall(r'text="([^"]*)"', xml) + re.findall(r'content-desc="([^"]*)"', xml)]
print("yes" if any(want in t for t in texts) else "no")
PYHT
}

dump() {
  adb shell uiautomator dump /sdcard/_ask.xml >/dev/null 2>&1 \
    || { echo "COULD-NOT-RUN: the uiautomator dump did not complete, so the screen was not read"; return 3; }
  adb pull /sdcard/_ask.xml "$1" >/dev/null 2>&1 \
    || { echo "COULD-NOT-RUN: the dump could not be pulled off the device, so the screen was not read"; return 3; }
}

if [ "$SELFTEST" = 1 ]; then
  ST=0; d=$(mktemp -d)
  ok() { if [ "$1" = "$2" ]; then echo "PASS self-test: $3"; else echo "SELF-TEST FAIL: $3 (got '$1', wanted '$2')"; ST=1; fi; }
  cat > "$d/screen.xml" <<'X'
<?xml version='1.0' encoding='UTF-8'?><hierarchy><node package="com.datum.ident" text="Audit log" bounds="[0,0][1080,200]" /><node package="com.datum.ident" text="Clear the log" bounds="[40,300][300,360]" /></hierarchy>
X
  cat > "$d/card.xml" <<'X'
<?xml version='1.0' encoding='UTF-8'?><hierarchy><node package="com.datum.ident" text="Delete the local log? This cannot be undone." bounds="[60,900][1020,1000]" /><node package="com.datum.ident" text="Cancel" bounds="[60,1010][500,1080]" /></hierarchy>
X
  cat > "$d/launcher.xml" <<'X'
<?xml version='1.0' encoding='UTF-8'?><hierarchy><node package="com.google.android.apps.nexuslauncher" text="Search" bounds="[0,0][1080,200]" /></hierarchy>
X
  ok "$(find_control "$d/screen.xml" "Clear the log")" "170 330 Clear the log" 'the control is found by its own text and its centre computed'
  ok "$(find_control "$d/screen.xml" "Clear the logs")" "" 'a control that is not on the screen is not found rather than approximated'
  ok "$(has_text "$d/card.xml" "Delete the local log? This cannot be undone.")" "yes" 'the card is asserted by its own text'
  ok "$(has_text "$d/screen.xml" "Delete the local log? This cannot be undone.")" "no" 'the screen without the card does not pass the card assertion'
  ok "$(dump_pkg "$d/screen.xml")" "com.datum.ident" 'the dump names the app it is of'
  ok "$(dump_pkg "$d/launcher.xml")" "com.google.android.apps.nexuslauncher" 'a launcher dump names itself, so the caller can refuse it'
  rm -rf "$d"
  [ "$ST" = 0 ] && echo "self-test: six cases - the control found by text with its centre computed, an absent control not found, the card asserted by text, a screen without the card refused, the dump naming the app, and a launcher dump naming itself"
  exit "$ST"
fi

command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was measured"; exit 3; }
[ -n "$APK" ] || { echo "FAIL: APK is not set - name the file this run installs"; exit 3; }
test -f "$APK" || { echo "FAIL: no APK at $APK"; exit 3; }
mkdir -p "$EV"

adb install -r "$APK" > "$EV/ask-install.txt" 2>&1 || { cat "$EV/ask-install.txt"; echo "FAIL: the APK would not install"; exit 1; }
grep -q "Success" "$EV/ask-install.txt" || { cat "$EV/ask-install.txt"; echo "FAIL: adb install did not report Success"; exit 1; }
[ -n "$ACT" ] || ACT=$(adb shell cmd package resolve-activity --brief "$PKG" 2>/dev/null | tail -1 | tr -d '\r')
[ -n "$ACT" ] || { echo "COULD-NOT-RUN: no launchable activity resolved for $PKG"; exit 3; }
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb shell am start -W -n "$ACT" >/dev/null 2>&1 || { echo "FAIL: the app would not start"; exit 1; }
sleep 8
adb exec-out screencap -p > "$EV/ask-1-screen.png"
dump "$EV/ask-1-screen-ui.xml" || exit 3
P1=$(dump_pkg "$EV/ask-1-screen-ui.xml")
[ "$P1" = "$PKG" ] || { echo "COULD-NOT-RUN: the screen dump is of '${P1:-no package named}', not $PKG, so the control was not looked for on the app"; exit 3; }

TAP=$(find_control "$EV/ask-1-screen-ui.xml" "$CONTROL")
if [ -z "$TAP" ]; then
  echo "FAIL: no control on the app's screen contains '$CONTROL', so the press that used to open a dialog was not made. A gate that passes because the control was never found is worse than no gate."
  echo "      frame: $EV/ask-1-screen.png  ui: $EV/ask-1-screen-ui.xml"
  exit 1
fi
set -- $TAP
X=$1; Y=$2; shift 2
echo "pressing '$CONTROL' at $X,$Y"
adb shell input tap "$X" "$Y" >/dev/null 2>&1
sleep 3
adb exec-out screencap -p > "$EV/ask-2-card.png"
dump "$EV/ask-2-card-ui.xml" || exit 3
P2=$(dump_pkg "$EV/ask-2-card-ui.xml")
GOT=$(has_text "$EV/ask-2-card-ui.xml" "$CARD")
if [ "$GOT" = "yes" ]; then
  echo "PASS: pressing '$CONTROL' put the in-page card on screen, and its own text is present: \"$CARD\""
  echo "      frames: $EV/ask-1-screen.png $EV/ask-2-card.png"
  exit 0
fi
echo "FAIL: pressing '$CONTROL' did not put the card \"$CARD\" on screen; the dump is of '${P2:-no package named}'"
echo "      frame: $EV/ask-2-card.png  ui: $EV/ask-2-card-ui.xml"
exit 1

#!/usr/bin/env bash
# alhayat_mic_gate.sh - when does Al-Hayat ask for the microphone?
#
# THE CLAIM UNDER TEST. Al-Hayat asks for RECORD_AUDIO on first launch, before there is anything to press, so a
# new person meets a system dialog in front of an app they have not seen. Evidence: frame run 52008532412, where
# that dialog stood over the whole app for seven minutes with every tap landing on nothing. Those frames are
# from 1.5.263; this is the same question asked of a current build.
#
# WHAT THIS MEASURES, in the order a person meets it:
#   1. Install, clear, launch. First launch must reach the app with NO permission dialog.
#   2. The first press on the record control must raise the microphone prompt.
# It reads the dialog by its OWN window and its own title - the confusion that made this take three attempts was
# a System UI dialog being read as the permission prompt. A permission dialog is a window owned by
# com.android.permissioncontroller (or com.google.android.permissioncontroller) whose activity is
# GrantPermissionsActivity; the title is the dump's own text, printed as it is.
#
# hide_error_dialogs: this script neither sets nor reads it. The caller must run it OFF: a runner that suppresses
# dialogs would hide the very thing being measured, and a clean run with the suppressor on proves nothing.
#
# USAGE  APK=/path/app.apk bash tools/device/alhayat_mic_gate.sh
# EXIT   0 the app asked on the first record press and not at launch; 1 it asked at launch (the bug), or the
#        record press raised nothing; 3 nothing could be measured (no adb, no apk, no dump).
set -uo pipefail

# The package is a parameter, not a constant: the dialog that started this question was met in the ROOM app
# (com.alhayat.room, settled from run 52008532412's own log on 2026-12-29), while the classroom app is
# com.datum.alhayat. A gate hard-wired to one of them measures the wrong app on the day it matters.
PKG="${PKG:-com.datum.alhayat}"
# The activity is resolved from the package at run time, the way the room's own drive does it, rather than
# assumed: com.alhayat.room's launcher is not .MainActivity, and a gate that starts the wrong component
# measures nothing while looking like it measured the app. ACT can still be forced by the caller.
ACT="${ACT:-}"
APK="${APK:-}"
EV="${EV:-ev}"
SELFTEST=0
[ "${1:-}" = "--self-test" ] && SELFTEST=1

# The reader, kept as one function so the self-test exercises the same code the run does.
# $1 = a uiautomator dump XML file. Prints the permission dialog's own title, or nothing.
dialog_title() {
  python3 - "$1" <<'PY'
import re, sys
try:
    xml = open(sys.argv[1], encoding="utf-8", errors="replace").read()
except Exception:
    print("")
    raise SystemExit(0)
texts = re.findall(r'text="([^"]*)"', xml) + re.findall(r'content-desc="([^"]*)"', xml)
# The permission dialog's title names the permission. Both locales the app ships, because a runner whose
# locale is Arabic would otherwise read "no dialog" off an English-only match.
needles = ("record audio", "تسجيل الصوت", "record sound", "السماح")
for t in texts:
    low = t.lower()
    if any(n.lower() in low for n in needles):
        print(t.strip())
        break
else:
    print("")
PY
}

# $1 = a uiautomator dump XML file. Exit 0 when the permission dialog is on screen.
has_permission_dialog() {
  local title; title=$(dialog_title "$1")
  [ -n "$title" ] && return 0
  # The window is the second reader: a dump can be taken mid-animation, and the window that holds focus is
  # what a person's taps are actually landing on.
  adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -qiE 'mCurrentFocus.*permissioncontroller' && return 0
  return 1
}

# WHOSE SCREEN WAS READ. A dump of the launcher is not a reading of the app, and "no permission dialog" off an
# unidentified screen is exactly the plausible-and-wrong answer this gate exists to avoid. Run 52499079965
# printed "the dump is of " with the package missing, which is why this exists.
dump_pkg() {  # $1 = dump xml; prints the package most of its nodes belong to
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

dump() {  # $1 = destination xml
  adb shell uiautomator dump /sdcard/_mic.xml >/dev/null 2>&1 \
    || { echo "COULD-NOT-RUN: the uiautomator dump did not complete, so the screen was not read"; return 3; }
  adb pull /sdcard/_mic.xml "$1" >/dev/null 2>&1 \
    || { echo "COULD-NOT-RUN: the dump could not be pulled off the device, so the screen was not read"; return 3; }
}

tap_record() {  # taps the first node whose text or description names recording; prints the bounds it tapped
  python3 - "$1" <<'PY'
import re, sys
xml = open(sys.argv[1], encoding="utf-8", errors="replace").read()
nodes = re.findall(r'<node[^>]*>', xml)
for n in nodes:
    t = (re.search(r'text="([^"]*)"', n) or [None, ""])[1]
    d = (re.search(r'content-desc="([^"]*)"', n) or [None, ""])[1]
    hay = (t + " " + d).lower()
    if any(k in hay for k in ("record", "تسجيل", "mic", "ميكروفون", "سجّل", "سجل")):
        b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n)
        if not b:
            continue
        x1, y1, x2, y2 = map(int, b.groups())
        print("%d %d %s" % ((x1 + x2) // 2, (y1 + y2) // 2, t or d))
        raise SystemExit(0)
print("")
PY
}

if [ "$SELFTEST" = 1 ]; then
  ST=0; d=$(mktemp -d)
  ok() { if [ "$1" = "$2" ]; then echo "PASS self-test: $3"; else echo "SELF-TEST FAIL: $3 (got '$1', wanted '$2')"; ST=1; fi; }
  # a permission dialog in English, a System UI dialog, and a plain app screen
  cat > "$d/perm.xml" <<'X'
<?xml version='1.0' encoding='UTF-8'?><hierarchy><node text="Allow Al-Hayat to record audio?" bounds="[0,900][1080,1000]" /><node text="While using the app" bounds="[0,1010][1080,1100]" /></hierarchy>
X
  cat > "$d/sysui.xml" <<'X'
<?xml version='1.0' encoding='UTF-8'?><hierarchy><node text="System UI isn't responding" bounds="[0,900][1080,1000]" /><node text="Close app" bounds="[0,1010][1080,1100]" /></hierarchy>
X
  cat > "$d/app.xml" <<'X'
<?xml version='1.0' encoding='UTF-8'?><hierarchy><node package="com.datum.alhayat" text="الجلسة" bounds="[0,0][1080,200]" /><node package="com.datum.alhayat" content-desc="سجّل" bounds="[440,1900][640,2100]" /></hierarchy>
X
  ok "$(dialog_title "$d/perm.xml")" "Allow Al-Hayat to record audio?" 'the permission dialog is read by its own title'
  ok "$(dialog_title "$d/sysui.xml")" "" 'a System UI dialog is NOT read as the permission prompt'
  ok "$(dialog_title "$d/app.xml")" "" 'an app screen with a record control is not read as a dialog'
  ok "$(dump_pkg "$d/app.xml")" "com.datum.alhayat" 'the dump names the package it is of'
  ok "$(dump_pkg "$d/sysui.xml")" "" 'a dump with no package attribute names no package rather than guessing'
  ok "$(tap_record "$d/app.xml")" "540 2000 سجّل" 'the record control is found by its own description and its bounds tapped at their centre'
  ok "$(tap_record "$d/sysui.xml")" "" 'a screen with no record control taps nothing rather than guessing'
  rm -rf "$d"
  [ "$ST" = 0 ] && echo "self-test: seven cases - the dialog read by title, a System UI dialog refused, an app screen refused, the dump naming the package it is of, a dump naming no package refused, the record control found by description, and nothing tapped when it is absent"
  exit "$ST"
fi

command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was measured"; exit 3; }
[ -n "$APK" ] || { echo "FAIL: APK is not set - name the file this run installs"; exit 3; }
test -f "$APK" || { echo "FAIL: no APK at $APK"; exit 3; }
mkdir -p "$EV"

adb install -r "$APK" > "$EV/mic-install.txt" 2>&1 || { cat "$EV/mic-install.txt"; echo "FAIL: the APK would not install"; exit 1; }
grep -q "Success" "$EV/mic-install.txt" || { cat "$EV/mic-install.txt"; echo "FAIL: adb install did not report Success"; exit 1; }
V=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -m1 -o 'versionName=[^ ]*' | cut -d= -f2)
echo "installed $PKG version ${V:-unread} from $(basename "$APK")"

# A fresh install with no grants: pm clear resets runtime permissions, which is what "a new person" means here.
adb shell pm clear "$PKG" >/dev/null 2>&1 || true
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true

[ -n "$ACT" ] || ACT=$(adb shell cmd package resolve-activity --brief "$PKG" 2>/dev/null | tail -1 | tr -d '\r')
[ -n "$ACT" ] || { echo "COULD-NOT-RUN: no launchable activity resolved for $PKG, so first launch was not seen"; exit 3; }
adb shell am start -W -n "$ACT" >/dev/null 2>&1 || { echo "FAIL: the app would not start, so first launch was not seen"; exit 1; }
sleep 6
adb exec-out screencap -p > "$EV/mic-1-first-launch.png"
dump "$EV/mic-1-first-launch-ui.xml" || exit 3
PKG1=$(dump_pkg "$EV/mic-1-first-launch-ui.xml")
[ "$PKG1" = "$PKG" ] || { echo "COULD-NOT-RUN: the first-launch dump is of '${PKG1:-no package named}', not $PKG, so whether the app asks for the microphone at launch was not measured"; exit 3; }
TITLE1=$(dialog_title "$EV/mic-1-first-launch-ui.xml")
if has_permission_dialog "$EV/mic-1-first-launch-ui.xml"; then
  echo "FAIL: the microphone prompt is up ON FIRST LAUNCH, before anything was pressed."
  echo "      dialog title: ${TITLE1:-<the window is the permission controller, the dump carried no title text>}"
  echo "      frame: $EV/mic-1-first-launch.png  ui: $EV/mic-1-first-launch-ui.xml"
  exit 1
fi
echo "PASS: first launch reached the app with no permission dialog (version ${V:-unread})"

TAP=$(tap_record "$EV/mic-1-first-launch-ui.xml")
if [ -z "$TAP" ]; then
  echo "COULD-NOT-RUN: no control on the first screen names recording, so the first record press was not made"
  echo "      frame: $EV/mic-1-first-launch.png  ui: $EV/mic-1-first-launch-ui.xml"
  exit 3
fi
set -- $TAP
X=$1; Y=$2; shift 2
echo "pressing the record control at $X,$Y ($*)"
adb shell input tap "$X" "$Y" >/dev/null 2>&1
sleep 4
adb exec-out screencap -p > "$EV/mic-2-after-record-press.png"
dump "$EV/mic-2-after-record-press-ui.xml" || exit 3
PKG2=$(dump_pkg "$EV/mic-2-after-record-press-ui.xml")
if [ "$PKG2" != "$PKG" ] && ! has_permission_dialog "$EV/mic-2-after-record-press-ui.xml"; then
  echo "COULD-NOT-RUN: the after-press dump is of '${PKG2:-no package named}', not $PKG, and no permission dialog is up, so the press was not measured"; exit 3
fi
TITLE2=$(dialog_title "$EV/mic-2-after-record-press-ui.xml")
if has_permission_dialog "$EV/mic-2-after-record-press-ui.xml"; then
  echo "PASS: the first record press raised the microphone prompt. dialog title: ${TITLE2:-<permission controller window, no title text in the dump>}"
  echo "      frames: $EV/mic-1-first-launch.png $EV/mic-2-after-record-press.png"
  exit 0
fi
echo "FAIL: the first record press did not raise the microphone prompt, so nothing asks for the microphone when it is needed."
echo "      frame: $EV/mic-2-after-record-press.png  ui: $EV/mic-2-after-record-press-ui.xml"
exit 1

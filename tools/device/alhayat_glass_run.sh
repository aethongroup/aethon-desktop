#!/usr/bin/env bash
# The Al-Hayat glass proof: install the published package, open it, and check that a person is in the
# shared document without a credential - then that it does not sit in the background, does not appear
# in the notifications, and is honest about whether an update exists.
#
# It runs on an emulator as happily as on a phone, and it says which: a stock image is a phone-shaped
# device with a normal Settings and no OEM skin, so a pass here is EMULATOR-PROVEN and never "proven on
# a device". The devtools socket is reached through `adb forward`, not by assuming the runner shares
# the device's localhost.
#
#   bash tools/device/alhayat_glass_run.sh [path/to/AlHayat.apk]
#
# Every assertion is named, and a run that cannot make one says NOT MEASURED rather than passing.
# The page is reached through the WebView's devtools socket, which the app opens only when launched
# with `--ez webdebug true` - a launch from the icon never carries the extra, so the release build
# behaves for a person exactly as it did before this harness existed.
set -uo pipefail
# tools/ci/lint-tool-absence.py: these are read without an assertion, so assert them here.
command -v curl >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no curl on this machine, so nothing was proved here"; exit 3; }
PKG=com.datum.alhayat
ACT=$PKG/.MainActivity
APK="${1:-AlHayat-2.7.4.apk}"
# the pointer the app itself reads, so the panel assertion compares the same two numbers the app does
POINTER_URL="${POINTER_URL:-}"
if [ -z "$POINTER_URL" ]; then
  # No default: the pointer is the address the app itself reads, and a default here would compare the
  # panel against a host this run chose rather than the one the app was built to ask.
  echo "COULD-NOT-RUN: POINTER_URL is not set, so which pointer to compare the panel against was not chosen"
  exit 3
fi
EV="${EV:-ev}"
mkdir -p "$EV"
fails=0; notmeasured=0
pass() { echo "PASS  $1  $2"; }
fail() { echo "FAIL  $1  $2"; fails=$((fails+1)); }
nm()   { echo "NOT MEASURED  $1  $2"; notmeasured=$((notmeasured+1)); }

command -v adb >/dev/null 2>&1 || { nm setup "adb is not on this machine, so nothing on the device was read"; echo "GLASS NOT MEASURED"; exit 3; }
[ -f "$APK" ] || { nm setup "no package at $APK"; echo "GLASS NOT MEASURED"; exit 3; }
adb get-state >/dev/null 2>&1 || { nm setup "no device is attached"; echo "GLASS NOT MEASURED"; exit 3; }

echo "--- install"
adb uninstall $PKG >/dev/null 2>&1 || true
if adb install -r "$APK" > "$EV"/install.txt 2>&1; then pass install "installed $(basename "$APK")"; else fail install "$(tail -2 "$EV"/install.txt | tr '\n' ' ')"; fi

echo "--- open it the way a person does"
adb shell am force-stop $PKG >/dev/null 2>&1
adb shell am start -n $ACT >/dev/null 2>&1
sleep 25
adb exec-out screencap -p > "$EV"/open-from-icon.png
# The icon launch carries no extra, so there is no socket to attach to; that is the point. What can
# be checked here without one is that the app is up and the shade is empty.
if adb shell dumpsys activity activities 2>/dev/null | grep -q "$PKG"; then pass launch "the app is running after an icon launch"; else fail launch "the app is not running"; fi
notes=$(adb shell dumpsys notification --noredact 2>/dev/null | grep -c "$PKG" || true)
case "$notes" in
  ''|*[!0-9]*) echo "COULD-NOT-RUN: the notification dump could not be read, so whether the shade is empty was not measured"; exit 3 ;;
esac
if [ "$notes" -eq 0 ]; then pass shade "nothing from $PKG in the notification shade"; else fail shade "$notes notification record(s) from $PKG"; fi

echo "--- now the page itself, through the gated devtools socket"
adb shell am force-stop $PKG >/dev/null 2>&1
adb shell am start -n $ACT --ez webdebug true >/dev/null 2>&1
sleep 20
js() { python3 tools/device/alhayat_cdp.py "$@" 2>&1; }
sock=$(js 'document.title')
case "$sock" in
  JS*) pass socket "devtools socket reachable with --ez webdebug true (title: ${sock#JS })" ;;
  *) fail socket "no devtools socket: $(echo "$sock" | tail -1)" ;;
esac

inroom=$(js '!document.getElementById("screen-room").classList.contains("hidden")')
[ "$inroom" = "JS true" ] && pass inroom "the app opened into the shared document, not a landing screen" || fail inroom "the room screen is not up ($inroom)"

nocred=$(js '(function(){return !document.getElementById("in-code") && !document.getElementById("btn-enter");})()')
[ "$nocred" = "JS true" ] && pass noprompt "no code field and no Enter button on the way in" || fail noprompt "something asks for a credential ($nocred)"

conn=""
for _ in 1 2 3 4 5 6; do
  conn=$(js '(document.getElementById("conn-label")||{}).textContent||""')
  case "$conn" in *Connected*) break ;; esac
  sleep 5
done
case "$conn" in *Connected*) pass connected "the pill says Connected" ;; *) fail connected "the pill says $conn" ;; esac

doc=$(js '((document.querySelector(".cm-content")||{}).innerText||"").split("\n")[0]')
case "$doc" in
  *"درس اليوم"*) pass document "the document opens on the class starter: ${doc#JS }" ;;
  JS\ *) fail document "the first line is not the starter: ${doc#JS }" ;;
  *) fail document "the editor could not be read: $doc" ;;
esac
adb exec-out screencap -p > "$EV"/in-document.png

echo "--- the panel: what the app says it found"
# The document proves the app works. The panel proves the app is honest about what it did, which is a
# different claim and the one a person checks when they wonder whether they are up to date.
#
# The expectation is derived, never typed: the installed versionCode comes off the device and the
# pointer's comes from the same pointer the app reads, and an offer is required exactly when the
# installed build is older. One run proves both directions, and there is no line for anyone to flip
# by hand - a hand-flipped expectation is a test that agrees with whatever shipped.
installed=$(adb shell dumpsys package $PKG 2>/dev/null | sed -n 's/.*versionCode=\([0-9][0-9]*\).*/\1/p' | head -1)
pointer=$(curl -sS --max-time 20 "$POINTER_URL" 2>/dev/null | python3 -c 'import json,sys;print(json.load(sys.stdin).get("versionCode",""))' 2>/dev/null || true)
if [ -z "$installed" ] || [ -z "$pointer" ]; then
  nm panel "could not read the installed versionCode ($installed) or the pointer's ($pointer), so the offer was not judged"
else
  if [ "$installed" -lt "$pointer" ]; then expect_offer=yes; else expect_offer=no; fi
  js 'document.getElementById("btn-menu").click()'
  sleep 1
  adb exec-out screencap -p > "$EV"/menu.png
  hasrow=$(js '(function(){return !!document.getElementById("m-update");})()')
  case "$hasrow:$expect_offer" in
    "JS true:yes")  pass panel "installed $installed < pointer $pointer and the menu offers the update" ;;
    "JS false:no")  pass panel "installed $installed >= pointer $pointer and the menu offers nothing" ;;
    "JS true:no")   fail panel "installed $installed >= pointer $pointer and the menu still offers an update" ;;
    "JS false:yes") fail panel "installed $installed < pointer $pointer and the menu offers no update - the app would never update" ;;
    *) fail panel "the menu could not be read ($hasrow); expected offer=$expect_offer for $installed against $pointer" ;;
  esac
  js 'document.getElementById("sheet").classList.add("hidden")'
fi

echo "--- background and back"
adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1
sleep 8
notes=$(adb shell dumpsys notification --noredact 2>/dev/null | grep -c "$PKG" || true)
case "$notes" in
  ''|*[!0-9]*) echo "COULD-NOT-RUN: the notification dump could not be read, so whether anything appeared in the shade while backgrounded was not measured"; exit 3 ;;
esac
if [ "$notes" -eq 0 ]; then pass background "nothing appeared in the shade while it was in the background"; else fail background "$notes notification record(s) while backgrounded"; fi
adb shell am start -n $ACT --ez webdebug true >/dev/null 2>&1
sleep 18
back=$(js '!document.getElementById("screen-room").classList.contains("hidden")')
[ "$back" = "JS true" ] && pass return "it came back into the same document" || fail return "it did not come back to the room ($back)"
reconn=""
for _ in 1 2 3 4 5 6; do
  reconn=$(js '(document.getElementById("conn-label")||{}).textContent||""')
  case "$reconn" in *Connected*) break ;; esac
  sleep 5
done
case "$reconn" in *Connected*) pass reconnect "it reconnected by itself after being backgrounded" ;; *) fail reconnect "after returning the pill says $reconn" ;; esac
adb exec-out screencap -p > "$EV"/after-return.png

echo "--- what this run did not prove"
echo "      a second device in the same document (needs two devices; the page-level proof for that is"
echo "      the two-client contract, tools/server-contracts.mjs)"
echo "      the update offer and install on a device (the pointer is checked by tools/write-version-json.mjs)"

if [ "$fails" -ne 0 ]; then echo "GLASS FAILED ($fails assertion(s))"; exit 1; fi
if [ "$notmeasured" -ne 0 ]; then echo "GLASS PARTIAL ($notmeasured not measured)"; exit 3; fi
echo "GLASS OK - EMULATOR-PROVEN unless the caller says it was a phone; this script cannot tell which"
echo "image it was given, so the run that used it says which one"

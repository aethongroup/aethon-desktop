#!/usr/bin/env bash
# The Al-Hayat device proof: install the published package, open it, and check that a person is in
# the shared document without a credential - then that it does not sit in the background and does
# not appear in the notifications.
#
#   bash tools/device/alhayat_glass_run.sh [path/to/AlHayat.apk]
#
# Every assertion is named, and a run that cannot make one says NOT MEASURED rather than passing.
# The page is reached through the WebView's devtools socket, which the app opens only when launched
# with `--ez webdebug true` - a launch from the icon never carries the extra, so the release build
# behaves for a person exactly as it did before this harness existed.
set -uo pipefail
PKG=com.datum.alhayat
ACT=$PKG/.MainActivity
APK="${1:-AlHayat-2.7.4.apk}"
mkdir -p ev
fails=0; notmeasured=0
pass() { echo "PASS  $1  $2"; }
fail() { echo "FAIL  $1  $2"; fails=$((fails+1)); }
nm()   { echo "NOT MEASURED  $1  $2"; notmeasured=$((notmeasured+1)); }

command -v adb >/dev/null 2>&1 || { nm setup "adb is not on this machine, so nothing on the device was read"; echo "GLASS NOT MEASURED"; exit 3; }
[ -f "$APK" ] || { nm setup "no package at $APK"; echo "GLASS NOT MEASURED"; exit 3; }
adb get-state >/dev/null 2>&1 || { nm setup "no device is attached"; echo "GLASS NOT MEASURED"; exit 3; }

echo "--- install"
adb uninstall $PKG >/dev/null 2>&1 || true
if adb install -r "$APK" > ev/install.txt 2>&1; then pass install "installed $(basename "$APK")"; else fail install "$(tail -2 ev/install.txt | tr '\n' ' ')"; fi

echo "--- open it the way a person does"
adb shell am force-stop $PKG >/dev/null 2>&1
adb shell am start -n $ACT >/dev/null 2>&1
sleep 25
adb exec-out screencap -p > ev/open-from-icon.png
# The icon launch carries no extra, so there is no socket to attach to; that is the point. What can
# be checked here without one is that the app is up and the shade is empty.
if adb shell dumpsys activity activities 2>/dev/null | grep -q "$PKG"; then pass launch "the app is running after an icon launch"; else fail launch "the app is not running"; fi
notes=$(adb shell dumpsys notification --noredact 2>/dev/null | grep -c "$PKG" || true)
if [ "${notes:-0}" -eq 0 ]; then pass shade "nothing from $PKG in the notification shade"; else fail shade "$notes notification record(s) from $PKG"; fi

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
adb exec-out screencap -p > ev/in-document.png

echo "--- the panel: what the app says it found"
# The document proves the app works. The panel proves the app is honest about what it did, which is a
# different claim and the one a person checks when they wonder whether they are up to date.
js 'document.getElementById("btn-menu").click()'
sleep 1
adb exec-out screencap -p > ev/menu.png
hasrow=$(js '(function(){return !!document.getElementById("m-update");})()')
case "$hasrow" in
  "JS false") pass panel "the menu offers no update on a build that is current (2.7.4 against a pointer naming 2.7.4)" ;;
  "JS true")  fail panel "the menu offers an update on a build that is already current" ;;
  *) fail panel "the menu could not be read ($hasrow)" ;;
esac
js 'document.getElementById("sheet").classList.add("hidden")'

echo "--- background and back"
adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1
sleep 8
notes=$(adb shell dumpsys notification --noredact 2>/dev/null | grep -c "$PKG" || true)
if [ "${notes:-0}" -eq 0 ]; then pass background "nothing appeared in the shade while it was in the background"; else fail background "$notes notification record(s) while backgrounded"; fi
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
adb exec-out screencap -p > ev/after-return.png

echo "--- what this run did not prove"
echo "      a second device in the same document (needs two devices; the page-level proof for that is"
echo "      the two-client contract, tools/server-contracts.mjs)"
echo "      the update offer and install on a device (the pointer is checked by tools/write-version-json.mjs)"

if [ "$fails" -ne 0 ]; then echo "GLASS FAILED ($fails assertion(s))"; exit 1; fi
if [ "$notmeasured" -ne 0 ]; then echo "GLASS PARTIAL ($notmeasured not measured)"; exit 3; fi
echo "GLASS OK"

#!/usr/bin/env bash
# Open the app, open its menu, and read the update check's answer off the screen.
#
# The 2.7.7 package answered nothing: pressing the check on a current build drew no line at all, and a
# check that could not reach the feed drew nothing either. A release build closes the WebView's devtools
# socket on purpose, so the answer is read the way a person reads it - the menu is tapped, the screen is
# photographed, and the words are read with tesseract in both languages.
#
# Verdicts are PASS, FAIL and NOT MEASURED, and NOT MEASURED fails the run: a menu this script could not
# open, or a screen it could not read, is not a phone that stayed silent.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
. "$HERE/update-answer.sh"   # the reader's verdicts, self-tested on planted screens
# THE FLEET'S ONE WAY TO WAIT FOR BOOT AND START AN APP. This gate used to start the app with its own
# `adb shell am start -W ... >/dev/null 2>&1` and no boot wait, so a SYSTEM refusal - Android's
# "java.lang.IllegalStateException: Too early to start activity", which is what it answers when the guest has
# not finished booting - was discarded and the gate then reported whatever was on the screen as a fact about
# the build. Measured on LUCID's gate 2026-12-23: two NOT RUNs that were the gate talking, not the product.
LAUNCHER="$HERE/../gate-common/launch-app.sh"
[ -f "$LAUNCHER" ] || { echo "NOT MEASURED: gate-common/launch-app.sh is not beside this gate, so the app cannot be started the one way the fleet starts it"; exit 3; }
. "$LAUNCHER"

APK=${APK:?the caller must name the APK this run installs}
SETTLE=${SETTLE_SECONDS:-12}
# WHICH SENTENCE THIS BUILD IS MEANT TO SAY. The shipped build says "you are on the newest version" because
# the feed names it; a candidate whose feed points at a dead host says "could not check", and that sentence
# is proven on a screen rather than inferred. One reader, told which answer to expect.
EXPECT=${EXPECT_LINE:-uptodate}
case "$EXPECT" in
  uptodate|failed) ;;
  *) echo "NOT MEASURED: EXPECT_LINE is '$EXPECT', which is neither uptodate nor failed, so there is no sentence to hold the screen to"; exit 3 ;;
esac
verdict_expected() { # <ocr text>
  case "$EXPECT" in
    uptodate) verdict_uptodate "${1-}" "${VNAME:-}" ;;
    failed)   verdict_failed "${1-}" ;;
  esac
}
mkdir -p ev
FAILS=0; UNMEASURED=0
fail() { echo "FAIL: $1"; FAILS=$((FAILS+1)); }
unmeasured() { echo "NOT MEASURED: $1"; UNMEASURED=$((UNMEASURED+1)); }
note() { echo "  $*"; }

command -v adb >/dev/null 2>&1 || { echo "NOT MEASURED: adb is not on PATH, so nothing on the phone was read"; exit 3; }
command -v tesseract >/dev/null 2>&1 || { echo "NOT MEASURED: tesseract is not on PATH, so no screen could be read"; exit 3; }

shot() { # <name>
  adb exec-out screencap -p > "ev/$1.png" 2>/dev/null
  local sz; sz=$(stat -c%s "ev/$1.png" 2>/dev/null || echo 0)
  echo "  shot ev/$1.png ($sz bytes)"
  [ "$sz" -ge 1000 ] || fail "the screenshot $1 came back empty ($sz bytes)"
}
ocr_text() { # <name> -> prints what the screen says
  tesseract "ev/$1.png" "ev/$1" -l ara+eng >/dev/null 2>&1 || true
  cat "ev/$1.txt" 2>/dev/null
}
screen_size() { adb shell wm size 2>/dev/null | tr -d '\r' | grep -oE '[0-9]+x[0-9]+' | tail -1; }

PKG=$(adb shell dumpsys package com.datum.alhayat >/dev/null 2>&1 && echo com.datum.alhayat)
echo "=== the file"; ls -l "$APK" || { echo "FAIL: no APK at $APK"; exit 1; }; sha256sum "$APK"
adb install -r "$APK" | tail -2 || { echo "NOT MEASURED: the APK did not install, so nothing below was measured"; exit 3; }
VNAME=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | sed -n 's/^ *versionName=//p' | head -1)
VCODE=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | sed -n 's/^ *versionCode=//p' | head -1)
note "installed $PKG versionName ${VNAME:-unread} versionCode ${VCODE:-unread}"
[ -n "${VNAME:-}" ] || unmeasured "the installed versionName could not be read, so an answer cannot be held to it"

adb shell svc power stayon true >/dev/null 2>&1 || true
adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
adb shell wm dismiss-keyguard >/dev/null 2>&1 || true

# THE LAUNCH IS RESOLVED FROM THE DEVICE AND ASSERTED. `monkey -c LAUNCHER` exits 0 having started
# nothing on this package (measured 2026-12-18: the frames showed the launcher, and the menu tap then
# opened a launcher surface whose OCR read "6 © © © ©"), so the component is asked for and the app has
# to be the window in front before anything is read from the screen.
COMP=$(adb shell cmd package resolve-activity --brief "$PKG" 2>/dev/null | tr -d '\r' | tail -1)
case "$COMP" in
  */*) note "the app's launcher component is $COMP" ;;
  *) echo "NOT MEASURED: the device resolved no launcher component for $PKG (got '${COMP:-nothing}'), so the app cannot be opened"; exit 3 ;;
esac
# THE GUEST HAS TO BE READY TO START AN ACTIVITY AT ALL, and HOME being up is not that. 180s, then the run
# says it could not look rather than measuring a screen nothing was ever put on.
aethon_wait_for_boot 180 || { echo "COULD-NOT-RUN: the guest never finished booting (sys.boot_completed was not 1 after 180s), so no app could be started and nothing on the screen is a fact about the build"; exit 3; }

# 0 the app is in front, 1 it was started and never came to the front, 3 the SYSTEM refused every start.
# A refusal is the system talking, not the product: it is printed with the launch's own words and the run
# stops as COULD-NOT-RUN (exit 3) instead of becoming a sentence about the app.
launch() {
  local out="ev/launch-$(date +%s)-$$.txt"
  mkdir -p ev
  aethon_launch "$PKG" "$COMP" "$out"; local rc=$?
  case "$rc" in
    0) return 0 ;;
    2) echo "COULD-NOT-RUN: the SYSTEM refused every start of $PKG with \"Too early to start activity\" - that is Android answering a guest that has not finished booting, not a failure of this build. The launch said:"
       sed -n '1,6p' "$out" 2>/dev/null | sed 's/^/    /'
       return 3 ;;
    *) echo "  the app was started and never came to the front; the launch said:"
       sed -n '1,4p' "$out" 2>/dev/null | sed 's/^/    /'
       return 1 ;;
  esac
}
# IS THE APP THE THING ON THE SCREEN, RIGHT NOW. Measured on run 50380132490: the app was in front when
# it was launched, and fourteen seconds later the frames were the launcher - so a tap at the top-right
# corner opened a launcher surface, OCR read it as "6 © © © ©", and the gate called the app silent. A
# screen that is not the app is an instrument that measured nothing, not an app that said nothing.
in_front() {
  case "$(adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 mCurrentFocus)" in
    *"$PKG"*) return 0 ;;
  esac
  return 1
}
ensure_front() { # 0 in front, 1 it could not be brought back, 3 the SYSTEM refused the start
  in_front && return 0
  note "the app is not in front: bringing it back through the fleet launcher"
  local out="ev/launch-front-$(date +%s)-$$.txt"
  mkdir -p ev
  aethon_launch "$PKG" "$COMP" "$out"; local rc=$?
  case "$rc" in
    0) in_front && return 0; return 1 ;;
    2) echo "COULD-NOT-RUN: the SYSTEM refused every start of $PKG with \"Too early to start activity\" while the app was to be brought back - that is the system talking, not the build. The launch said:"
       sed -n '1,6p' "$out" 2>/dev/null | sed 's/^/    /'
       return 3 ;;
    *) in_front ;;
  esac
}

# The menu's callers want 2 for "the app was not on screen" and 3 for a refusal, so they can stop as
# COULD-NOT-RUN instead of counting a system answer against the product.
ensure_front_or() {
  ensure_front; local rc=$?
  [ "$rc" -eq 3 ] && return 3
  [ "$rc" -eq 0 ] && return 0
  return 2
}

# A MENU THAT IS ASSUMED OPEN IS A MENU THAT MAY NOT BE. On run 50389497512 the early-menu case read the
# app's own content because the sheet had not come up yet, and the airplane case read the app's connection
# sheet. The marker is a word only the menu carries, so "the menu is up" is read from the screen.
menu_marker() { # <ocr text> -> 0 when the words on screen are the menu's
  # NOT "Courses": the app's own "server cannot be reached" sheet carries a Courses button, and on run
  # 50393001663 that word made the gate call the connection sheet a menu. Only the menu has these.
  case "${1-}" in
    *Settings*|*الإعدادات*|*Mentor*|*المرشد*|*"My name"*|*"اسمي"*) return 0 ;;
  esac
  return 1
}

# The app's connection sheet, which covers the screen when the network is off.
connection_sheet() {
  case "${1-}" in
    *"cannot be reached"*|*"لا يمكن الوصول"*|*"تعذر الاتصال"*|*"تعذّر الاتصال"*) return 0 ;;
  esac
  return 1
}

open_menu() { # <label> -> 0 the menu came up, 1 nothing moved, 2 the app was not on screen
  local label=$1 before after x y
  ensure_front_or || return $?
  shot "$label-before"
  before=$(sha256sum "ev/$label-before.png" | cut -d' ' -f1)
  # the menu control is the last button in the app's top bar: the top-right corner. A tap that changes
  # nothing is tried again at the next place, and a menu that never appears is reported, not assumed.
  for cand in "0.94 0.045" "0.92 0.055" "0.96 0.04" "0.88 0.05" "0.94 0.08"; do
    ensure_front_or || return $?
    set -- $cand; x=$(awk -v f="$1" -v w="${W:-1080}" 'BEGIN{printf "%d", f*w}')
    y=$(awk -v f="$2" -v h="${H:-1920}" 'BEGIN{printf "%d", f*h}')
    adb shell input tap "$x" "$y" >/dev/null 2>&1 || true
    sleep 2
    ensure_front_or || return $?
    shot "$label-after"
    after=$(sha256sum "ev/$label-after.png" | cut -d' ' -f1)
    if [ "$after" != "$before" ]; then
      shot "$label-claim"
      if menu_marker "$(ocr_text "$label-claim")"; then
        note "the menu is on screen after a tap at $x,$y"
        return 0
      fi
      note "the screen changed at $x,$y but the menu's own words are not on it yet: trying the next place"
    fi
  done
  return 1
}

SIZE=$(screen_size); W=${SIZE%x*}; H=${SIZE#*x}
note "screen ${W}x${H}"

# WHAT THE SHELL SAID, KEPT. The page's silence has two possible owners - the page or the bridge - and
# the shell's own log names which one. It is dumped before anything is read from the screen, so a run
# that finds no line still says whether the check ran at all.
dump_shell_log() {
  adb logcat -d -s AlHayatUpd > "ev/shell-$1.txt" 2>/dev/null || true
  # AND THE PAGE'S OWN SIDE. Chromium prints the page's console to logcat, so the two halves of the
  # handshake land in the same evidence bundle and the one that is wrong can be named.
  adb logcat -d 2>/dev/null | grep -i 'chromium.*UPD ' > "ev/page-$1.txt" || true
  echo "  shell log ($1): $(wc -l < "ev/shell-$1.txt" 2>/dev/null || echo 0) line(s)"
  echo "  page log ($1): $(wc -l < "ev/page-$1.txt" 2>/dev/null || echo 0) line(s)"
  sed -n '1,6p' "ev/shell-$1.txt" 2>/dev/null | sed 's/^/    /'
  sed -n '1,6p' "ev/page-$1.txt" 2>/dev/null | sed 's/^/    /'
}

echo "=== the answer on a reachable feed"
launch; LRC=$?
[ "$LRC" -eq 3 ] && exit 3
if [ "$LRC" -ne 0 ]; then unmeasured "the app was not the window in front after the fleet launcher's attempts, so nothing on its screen was read"
else
sleep "$SETTLE"
open_menu 01-menu; RC=$?
[ "$RC" = 3 ] && exit 3
if [ "$RC" = 2 ]; then unmeasured "the app was not the screen when the menu was to be opened, so nothing on its screen was read"
elif [ "$RC" = 0 ]; then
  T=$(ocr_text 01-menu-after)
  echo "  the screen says: $(printf '%s' "$T" | tr '\n' ' ' | cut -c1-200)"
  V=$(verdict_expected "$T")
  case "$V" in PASS:*) echo "  $V" ;; *) fail "$V" ;; esac
  dump_shell_log reachable
else
  unmeasured "the app's menu never came up, so the answer the check gave is not established"
  dump_shell_log reachable
fi
fi

echo "=== the answer when the menu is opened before the answer lands"
# THE PHONE'S OWN ORDER. The check starts at boot, so a person who opens the menu straight away is
# looking at it when the answer arrives - and on 2.7.8 that answer was never written into the open
# menu (the frames of run 50377408737 show the menu with no line about the check). The menu is opened
# as soon as the app is in front, the answer is given time to land, and the same screen is read again.
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
launch; LRC=$?
[ "$LRC" -eq 3 ] && exit 3
if [ "$LRC" -ne 0 ]; then unmeasured "the app did not come back in front for the early-menu case, so nothing on its screen was read"
else
open_menu 03-early; RC=$?
[ "$RC" = 3 ] && exit 3
if [ "$RC" = 2 ]; then unmeasured "the app was not the screen for the early-menu case, so nothing on its screen was read"
elif [ "$RC" = 0 ]; then
  sleep "$SETTLE"
  shot 03-early-settled
  T=$(ocr_text 03-early-settled)
  echo "  the screen says, with the menu opened before the answer: $(printf '%s' "$T" | tr '\n' ' ' | cut -c1-200)"
  V=$(verdict_expected "$T")
  case "$V" in PASS:*) echo "  $V" ;; *) fail "$V" ;; esac
else
  unmeasured "the menu could not be opened early, so whether an answer lands in an open menu is not established"
fi
fi

[ "$EXPECT" = "failed" ] && { echo "=== the failure sentence is the answer this build is meant to give: the offline case below is the same sentence under a dead network, so it is not required again"; }
echo "=== the answer with the feed unreachable"
adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 1 >/dev/null 2>&1 || true
sleep 3
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
launch; LRC=$?
[ "$LRC" -eq 3 ] && exit 3
if [ "$LRC" -ne 0 ]; then unmeasured "the app did not come back in front with the feed unreachable, so nothing on its screen was read"
else
sleep "$SETTLE"
# THE CONNECTION SHEET IS NOT THE APP'S ANSWER, AND IT IS NOT THE MENU EITHER. With the network off the
# app puts up "The server cannot be reached ... Retry" over everything. Retry is tapped once, the sheet is
# given a moment, and the menu is looked for behind it; a sheet that stays is reported by name.
for i in 1 2 3; do
  shot "02-offline-try$i"
  T0=$(ocr_text "02-offline-try$i")
  connection_sheet "$T0" || break
  note "the app's connection sheet is up (attempt $i): tapping Retry to clear it"
  adb shell input tap $((W/2)) $((H*58/100)) >/dev/null 2>&1 || true
  sleep 4
done
open_menu 02-offline; RC=$?
if [ "$RC" = 2 ]; then unmeasured "the app was not the screen with the feed unreachable, so nothing on its screen was read"
elif [ "$RC" = 0 ]; then
  T=$(ocr_text 02-offline-after)
  echo "  the screen says: $(printf '%s' "$T" | tr '\n' ' ' | cut -c1-200)"
  V=$(verdict_failed "$T")
  case "$V" in PASS:*) echo "  $V" ;; *) fail "$V" ;; esac
  dump_shell_log offline
else
  unmeasured "the app's menu never came up with the feed unreachable, so whether it said anything is not established"
fi
fi
adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 0 >/dev/null 2>&1 || true

echo "  failures: $FAILS, not measured: $UNMEASURED"
[ "$FAILS" -gt 0 ] && exit 1
[ "$UNMEASURED" -gt 0 ] && exit 3
echo "PASS: the update check answers on screen, with the feed reachable and with it unreachable"
exit 0

#!/usr/bin/env bash
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install python3 \
  || { echo "FAIL: this gate cannot measure anything without python3"; exit 3; }
# The permissions as a person meets them: one dialog, for notifications, and nothing else.
#

# The gate exit codes come from one file, so this gate cannot invent its own number: 1 is a measured
# failure, 3 is could-not-run. 2 is the argument-error convention and stays for a bad input.
. "$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")/../../tools/gate" 2>/dev/null && pwd)/verdict.sh" \
  || { echo "FAIL: the gate exit-code convention (tools/gate/codes.json) could not be read, so this gate does not know what to exit with"; exit 1; }
# The manifest says what the app may ask for; this says what it DOES ask for, on a fresh install, on
# the image the gate runs. 1.12.8 asked for camera, microphone and location on first open and shipped
# that way, and no check noticed because every check read the build log instead of the screen.
#
# Three things are proven, in order, and the first one changed on 2026-12-14:
#   1. On a cleared install NOTHING is asked. The app used to open with the notification dialog over the
#      middle of the first screen; that is now a failure of this gate, because a first run asks for
#      nothing. The ask is proven where it belongs, in step 2.
#   2. Walking to the About screen and tapping its notification row brings the dialog up, in the
#      permission controller's own words - the moment of use, measured on the device. No camera,
#      microphone, location, photos, contacts or files dialog may appear at any point.
#   3. After it is answered, it does not come back: the app asks once, not on every open.
#
# Exit: 0 the three hold, 1 one of them does not, 2 the screen could not be read (nothing compared).
set -u
  # defaulted-input-ok: the package name is fixed for this app; a wrong one finds no process and the gate fails at the first dumpsys
PKG=${PKG:-com.aethon.eon}
  # defaulted-input-ok: derived from PKG on the line above, and names the activity inside that same package
ACT=${ACT:-$PKG/.MainActivity}
EV=${EV:-ev}
ADB=${ADB:-adb}
DIALOG_WAIT=${DIALOG_WAIT:-25}
BACK_WAIT=${BACK_WAIT:-8}
HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$EV"

focus() { $ADB shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 -E "mCurrentFocus|mFocusedApp" || true; }
dialog_up() { focus | grep -qiE "permissioncontroller|grantpermission|permission.*dialog"; }

# The screen as text, read from the device, not from the window title.
dump() { # $1 = local file
  $ADB shell uiautomator dump /sdcard/eon-perms.xml >/dev/null 2>&1 || true
  $ADB pull /sdcard/eon-perms.xml "$1" >/dev/null 2>&1 || true
  [ -s "$1" ]
}

echo "--- permissions: a cleared install asks for nothing, and the ask arrives when something needs it"
$ADB shell pm clear "$PKG" >/dev/null 2>&1 || true
$ADB shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 1
$ADB shell am start -W -n "$ACT" >/dev/null 2>&1 || true

# 1. NOTHING AT LAUNCH. Measured 2026-12-14 on a fresh install of 1.12.24: the notification dialog landed
# over the middle of the first screen 900 ms after load, before anything on that screen needed it. The
# wrapper asked on first open; it now asks only where a notification is about to be dropped. A dialog here
# is the old behaviour coming back, and it is a failure of this gate rather than a detail.
launch=""
i=0
while [ "$i" -lt "$DIALOG_WAIT" ]; do
  i=$((i + 1))
  sleep 1
  if dialog_up; then
    if dump "$EV/eon-perms-launch.xml"; then
      launch=$(python3 "$HERE/perms-classify.py" "$EV/eon-perms-launch.xml" 2>/dev/null || echo "unreadable:classify")
    else
      launch="unreadable:no dump"
    fi
    break
  fi
done
case "$launch" in
  "") echo "nothing asked at launch: no dialog in ${DIALOG_WAIT}s on a cleared install" ;;
  unreadable:*)
    gate_could_not_run "a permission dialog was on screen ${i}s after a cleared install and its words could not be read (${launch#unreadable:}), so nothing was compared - that is not a pass" ;;
  *)
    echo "FAIL: the app asked for ${launch} ${i}s after a cleared install, before anything on the first"
    echo "      screen needed it. A first run asks for nothing; the dialog belongs at the moment of use."
    exit 1 ;;
esac
if ! dump "$EV/eon-first-screen.xml"; then
  gate_could_not_run "the first screen could not be read from the device, so whether it is unobstructed was not measured"
fi

# 2. THE ASK, AT THE MOMENT OF USE. The About screen carries a notification row whose whole job is to ask;
# walking to it and tapping it is what makes this a measurement of the app rather than of its source.
nav_xy=$(python3 "$HERE/perms-find.py" "$EV/eon-first-screen.xml" 'about' 2>/dev/null || true)
if [ -z "$nav_xy" ]; then
  # A WebView does not always expose its DOM to uiautomator: the label can be plainly on screen and
  # absent from the dump. Measured 2026-12-14 on run 49382365559 - the launch half passed and this walk
  # stopped here with "no About tab could be found". So the position is computed from the device's own
  # reported size, and the About screen still has to prove itself below by carrying the notification
  # row: a coordinate that exists is not a screen that arrived.
  nav_xy=$(python3 "$HERE/perms-tab.py" "$EV/eon-first-screen.xml" 5 5 2>/dev/null || true)
  if [ -n "$nav_xy" ]; then echo "no About label in the dump; tapping the last of five tabs at $nav_xy and requiring the About screen to answer for itself"; fi
fi
if [ -z "$nav_xy" ]; then
  gate_could_not_run "no About tab could be found on the first screen and the screen's own size could not be read, so the moment-of-use ask could not be walked to and nothing was compared"
fi
# shellcheck disable=SC2086
$ADB shell input tap $nav_xy >/dev/null 2>&1 || true
sleep 3
if ! dump "$EV/eon-about.xml"; then
  gate_could_not_run "the About screen could not be read from the device, so the notification row was not found"
fi
row_xy=$(python3 "$HERE/perms-find.py" "$EV/eon-about.xml" 'notification' 2>/dev/null || true)
if [ -z "$row_xy" ]; then
  gate_could_not_run "the About screen was opened but carries no notification row in its dump, so the moment-of-use ask was not exercised and nothing was compared"
fi
# shellcheck disable=SC2086
$ADB shell input tap $row_xy >/dev/null 2>&1 || true

seen=""
i=0
while [ "$i" -lt "$DIALOG_WAIT" ]; do
  i=$((i + 1))
  sleep 1
  if dialog_up; then
    if dump "$EV/eon-perms-dialog.xml"; then
      seen=$(python3 "$HERE/perms-classify.py" "$EV/eon-perms-dialog.xml")
    else
      seen="unreadable:no dump"
    fi
    echo "dialog after ${i}s at the moment of use: $seen"
    break
  fi
done

case "$seen" in
  notif) ;;
  "")
    echo "FAIL: nothing was asked when the notification row was tapped within ${DIALOG_WAIT}s, so the app"
    echo "      has no moment-of-use ask either - the permission is requested nowhere a person can reach"
    exit 1 ;;
  forbidden:*)
    echo "FAIL: the app asked for ${seen#forbidden:} from the About screen. EON has no feature behind it, and"
    echo "      a dialog the person cannot act on is the thing this check exists to stop."
    exit 1 ;;
  unreadable:*)
    gate_could_not_run "a permission dialog was on screen but its words could not be read (${seen#unreadable:}), so nothing was compared - that is not a pass" ;;
  *)
    echo "FAIL: the dialog at the moment of use is not the notification one: $seen"
    exit 1 ;;
esac

# Answer it, so the next launch is a fair test of "asked once" and the screen is clear for the gate.
xy=$(python3 "$HERE/perms-allow.py" "$EV/eon-perms-dialog.xml" 2>/dev/null || true)
if [ -n "$xy" ]; then
  # shellcheck disable=SC2086
  $ADB shell input tap $xy >/dev/null 2>&1 || true
  echo "answered: tapped Allow at $xy"
  sleep 2
else
  echo "FAIL: the notification dialog was on screen but no Allow button could be found in it, so it"
  echo "      could not be answered and the next launch would measure a dialog, not the app"
  exit 1
fi
grant=$($ADB shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -m1 "POST_NOTIFICATIONS: granted" || true)
case "$grant" in
  *granted=true*) echo "granted: $grant" ;;
  *) echo "FAIL: the dialog was answered but POST_NOTIFICATIONS is not granted ($grant) - the answer did"
     echo "      not take, so this says nothing about whether the app asks correctly"
     exit 1 ;;
esac

# Asked once: the same app, opened again, must not ask again.
$ADB shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 1
$ADB shell am start -W -n "$ACT" >/dev/null 2>&1 || true
j=0
while [ "$j" -lt "$BACK_WAIT" ]; do
  j=$((j + 1))
  sleep 1
  if dialog_up; then
    dump "$EV/eon-perms-second.xml" || true
    again=$(python3 "$HERE/perms-classify.py" "$EV/eon-perms-second.xml" 2>/dev/null || echo "unreadable")
    echo "FAIL: a permission dialog came up again ${j}s after the app was reopened ($again) - the app asks"
    echo "      every time instead of once"
    exit 1
  fi
done
echo "asked once: no dialog on the next open"


# And the manifest the app installed with, in its own words.
req=$($ADB shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | sed -n '/requested permissions:/,/install permissions:/p' | grep -o "android\.permission\.[A-Z_]*" | sort -u)
if [ -z "$req" ]; then
  gate_could_not_run "the installed app's requested permissions could not be read, so nothing was compared"
fi
echo "--- requested by the installed app:"
printf '%s\n' "$req" | sed 's/^/    /'
extra=$(printf '%s\n' "$req" | grep -vE "^android\.permission\.(INTERNET|POST_NOTIFICATIONS|DUMP|RECEIVE_BOOT_COMPLETED|WAKE_LOCK)$" || true)
if [ -n "$extra" ]; then
  echo "FAIL: the installed app requests permissions EON does not use: $(printf '%s' "$extra" | tr '\n' ' ')"
  exit 1
fi
echo "PASS: nothing asked on a cleared install, the notification dialog arrived when the About row asked for it, it was asked once, and no camera, microphone or location dialog appeared at all"
exit 0

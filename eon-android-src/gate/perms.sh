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
# Three things are proven, in order:
#   1. On a cleared install the notification dialog comes up, in the permission controller's own words.
#   2. No camera, microphone, location, photos, contacts or files dialog appears at any point.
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

echo "--- permissions: a cleared install, then what the person is asked"
$ADB shell pm clear "$PKG" >/dev/null 2>&1 || true
$ADB shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 1
$ADB shell am start -W -n "$ACT" >/dev/null 2>&1 || true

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
    echo "dialog after ${i}s: $seen"
    break
  fi
done

case "$seen" in
  notif) ;;
  "")
    echo "FAIL: no permission dialog came up within ${DIALOG_WAIT}s of a cleared install, so the app"
    echo "      never asked for notifications - nothing here says it asks at the wrong time either"
    exit 1 ;;
  forbidden:*)
    echo "FAIL: the app asked for ${seen#forbidden:} on first open. EON has no feature behind it, and a"
    echo "      dialog the person cannot act on is the thing this check exists to stop."
    exit 1 ;;
  unreadable:*)
    gate_could_not_run "a permission dialog was on screen but its words could not be read (${seen#unreadable:}), so nothing was compared - that is not a pass" ;;
  *)
    echo "FAIL: the first dialog is not the notification one: $seen"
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
echo "PASS: one dialog, for notifications, asked once, and no camera, microphone or location dialog at all"
exit 0

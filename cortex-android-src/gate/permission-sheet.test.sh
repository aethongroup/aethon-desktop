#!/usr/bin/env bash
# The screen check has to recognise the app whatever its applicationId is.
#
# On 2026-12-19 the check compared every node's package against the literal "com.aethon.omniverse" while CORTEX's
# Full edition installs as "com.aethon.omniverse.full". The dump carried its own Permissions heading at
# [42,456][1015,522] and the check answered "not visible", so the gate reported CAMERA and ACCESS_FINE_LOCATION
# as unmeasured for a screen it was looking straight at. This plants that shape and a home screen, and refuses
# if either answer is wrong.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
bad=0

plant() { # file package extra-node
  cat > "$1" <<XML
<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0"><node index="0" text="" resource-id="" class="android.widget.FrameLayout" package="$2" bounds="[0,0][1080,1920]">$3</node></hierarchy>
XML
}

plant "$T/perms.xml" "com.aethon.omniverse.full" \
  '<node index="0" text="Permissions" class="android.widget.TextView" package="com.aethon.omniverse.full" bounds="[42,456][1015,522]" />'
plant "$T/home.xml" "com.aethon.omniverse.full" \
  '<node index="0" text="Browser" class="android.widget.TextView" package="com.aethon.omniverse.full" bounds="[42,456][1015,522]" />'

python3 "$HERE/permission-sheet.py" screen "$T/perms.xml" com.aethon.omniverse.full; rc=$?
[ "$rc" = 0 ] && echo "PASS: a Permissions screen in the Full edition's package is recognised" \
  || { echo "FAIL: the Full edition's own Permissions screen was not recognised (exit $rc) - this is the 2026-12-19 defect"; bad=$((bad+1)); }

python3 "$HERE/permission-sheet.py" screen "$T/home.xml" com.aethon.omniverse.full; rc=$?
[ "$rc" = 1 ] && echo "PASS: a screen without a Permissions heading is still refused" \
  || { echo "FAIL: a screen with no Permissions heading answered $rc, wanted 1"; bad=$((bad+1)); }

# THE HEADING HAS TO BE THE APP'S. The clause n.get('package') == app had no case: removing it left this
# fixture green, because the dump above has no Permissions text at all, so the package test never mattered.
# The shape it protects against is real - Android's own Settings app draws a "Permissions" heading for CORTEX,
# and that screen is not the app's permission list. Planted here so the clause refuses when it is removed.
plant "$T/settings.xml" "com.android.settings" \
  '<node index="0" text="Permissions" class="android.widget.TextView" package="com.android.settings" bounds="[42,456][1015,522]" />'
python3 "$HERE/permission-sheet.py" screen "$T/settings.xml" com.aethon.omniverse.full; rc=$?
[ "$rc" = 1 ] && echo "PASS: a Permissions heading drawn by another package is not the app's screen" \
  || { echo "FAIL: another package's Permissions heading answered $rc, wanted 1"; bad=$((bad+1)); }


# CONTRACT 11: THE VERDICT IS ANDROID'S OWN SHEET. After the tap, the action the gate presses has to be the
# permission controller's own Allow, not a button the app drew that happens to say Allow - the app's screen
# already carries one, and pressing it would "grant" nothing while the gate reported a pass.
plant "$T/controller.xml" "com.google.android.permissioncontroller" \
  '<node index="0" text="Allow" resource-id="com.google.android.permissioncontroller:id/permission_allow_foreground_only_button" class="android.widget.Button" clickable="true" enabled="true" package="com.google.android.permissioncontroller" bounds="[40,800][300,880]" />'
python3 "$HERE/permission-sheet.py" grant "$T/controller.xml"; rc=$?
[ "$rc" = 0 ] && echo "PASS: the controller's own Allow button is the action the gate presses" \
  || { echo "FAIL: the controller's own Allow button was not found (exit $rc)"; bad=$((bad+1)); }

plant "$T/appallow.xml" "com.aethon.omniverse.full" \
  '<node index="0" text="Allow" class="android.widget.Button" clickable="true" enabled="true" package="com.aethon.omniverse.full" bounds="[40,800][300,880]" />'
python3 "$HERE/permission-sheet.py" grant "$T/appallow.xml"; rc=$?
[ "$rc" = 1 ] && echo "PASS: an Allow button the app drew itself is NOT the verdict" \
  || { echo "FAIL: the app's own Allow button was taken for the sheet's (exit $rc, wanted 1)"; bad=$((bad+1)); }

if [ "$bad" -gt 0 ]; then echo "SELF-TEST FAILED: $bad case(s)"; exit 1; fi
echo "self-test: the app's package is read from the dump, so the check names the app that is on the device"

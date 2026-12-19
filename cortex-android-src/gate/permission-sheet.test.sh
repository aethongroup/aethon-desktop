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

python3 "$HERE/permission-sheet.py" screen "$T/perms.xml"; rc=$?
[ "$rc" = 0 ] && echo "PASS: a Permissions screen in the Full edition's package is recognised" \
  || { echo "FAIL: the Full edition's own Permissions screen was not recognised (exit $rc) - this is the 2026-12-19 defect"; bad=$((bad+1)); }

python3 "$HERE/permission-sheet.py" screen "$T/home.xml"; rc=$?
[ "$rc" = 1 ] && echo "PASS: a screen without a Permissions heading is still refused" \
  || { echo "FAIL: a screen with no Permissions heading answered $rc, wanted 1"; bad=$((bad+1)); }

if [ "$bad" -gt 0 ]; then echo "SELF-TEST FAILED: $bad case(s)"; exit 1; fi
echo "self-test: the app's package is read from the dump, so the check names the app that is on the device"

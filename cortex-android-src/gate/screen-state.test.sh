#!/usr/bin/env bash
# The dialog has to be recognised, and the app's own tree must not be mistaken for one.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
bad=0
cat > "$T/anr.xml" <<XML
<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0"><node index="0" text="" package="android" bounds="[0,0][360,800]"><node index="0" text="CORTEX Full isn't responding" package="android" bounds="[10,10][300,60]" /><node index="1" text="Wait" package="android" bounds="[130,70][240,110]" /></node></hierarchy>
XML
cat > "$T/app.xml" <<XML
<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0"><node index="0" text="" package="com.aethon.omniverse.full" bounds="[0,0][360,800]"><node index="0" text="Browser" package="com.aethon.omniverse.full" bounds="[10,10][300,60]" /></node></hierarchy>
XML
python3 "$HERE/screen-state.py" anr "$T/anr.xml"; rc=$?
[ "$rc" = 0 ] && echo "PASS: the system's not-responding dialog is recognised" || { echo "FAIL: the dialog answered $rc, wanted 0"; bad=$((bad+1)); }
python3 "$HERE/screen-state.py" anr "$T/app.xml"; rc=$?
[ "$rc" = 1 ] && echo "PASS: the app's own screen is not read as a dialog" || { echo "FAIL: the app's own screen answered $rc, wanted 1"; bad=$((bad+1)); }
python3 "$HERE/screen-state.py" anr "$T/absent.xml"; rc=$?
[ "$rc" = 3 ] && echo "PASS: a dump that is not there is could-not-read, not 'no dialog'" || { echo "FAIL: a missing dump answered $rc, wanted 3"; bad=$((bad+1)); }
if [ "$bad" -gt 0 ]; then echo "SELF-TEST FAILED: $bad case(s)"; exit 1; fi
echo "self-test: the dialog, the app, and a dump that is not there all answer for themselves"

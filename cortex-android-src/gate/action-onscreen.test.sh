#!/usr/bin/env bash
# The flake this exists to stop: run 50461341561 tapped a 15-pixel sliver flush with the bottom edge of the
# display, nothing opened, and the row that followed reported a missing system sheet. Both dumps below are the
# bounds from real runs on the same APK, five minutes apart.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
bad=0
plant() { # file action-bounds
  cat > "$1" <<XML
<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0"><node index="0" text="" class="android.widget.FrameLayout" package="com.aethon.omniverse.full" bounds="[0,0][1080,1920]"><node index="0" text="Retry" class="android.widget.Button" package="com.aethon.omniverse.full" clickable="true" bounds="$2" /></node></hierarchy>
XML
}
plant "$T/clipped.xml" "[78,1905][241,1920]"
plant "$T/whole.xml" "[78,1638][380,1735]"
python3 "$HERE/action-onscreen.py" "$T/clipped.xml" 159 1912; rc=$?
[ "$rc" = 1 ] && echo "PASS: the fifteen-pixel sliver at the edge is refused" || { echo "FAIL: the clipped control answered $rc, wanted 1"; bad=$((bad+1)); }
python3 "$HERE/action-onscreen.py" "$T/whole.xml" 159 1656; rc=$?
[ "$rc" = 0 ] && echo "PASS: a control fully on the glass is pressed" || { echo "FAIL: a whole control answered $rc, wanted 0"; bad=$((bad+1)); }
python3 "$HERE/action-onscreen.py" "$T/absent.xml" 159 1656; rc=$?
[ "$rc" = 3 ] && echo "PASS: a dump that is not there is could-not-read" || { echo "FAIL: a missing dump answered $rc, wanted 3"; bad=$((bad+1)); }
if [ "$bad" -gt 0 ]; then echo "SELF-TEST FAILED: $bad case(s)"; exit 1; fi
echo "self-test: the clipped control, the whole one, and a dump that is not there all answer for themselves"

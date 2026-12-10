#!/usr/bin/env bash
# The first-second click gate's device run, as a script rather than as a reactivecircus script: block.
#
# A script: block runs one sh -c per line, so the `set -e` it carried was inert: an adb line could fail
# on line three, the last line could pass, and the step went green having installed nothing. Here
# errexit is real, and the same code can be run by hand against an attached device:
#
#   bash tools/device/prism_click_check_run.sh
#
# Needs: adb, apk/*.apk in the tree, websocket-client (installed below).
set -euo pipefail

python3 -m pip install --quiet websocket-client
adb install -r apk/*.apk
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0

# The verdict row decides this gate, not this script's exit status: click_check.py prints the row that
# names what it measured, and a red or NOT MEASURED row is caught by the grep below rather than being
# turned into a bare exit code with the reason lost a line above it.
python3 tools/device/click_check.py | tee click.txt || true
grep -q 'VERDICT PASS \[click\]' click.txt

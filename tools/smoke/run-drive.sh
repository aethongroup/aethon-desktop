#!/bin/bash
# Run the caller's drive steps inside the emulator, and capture what they reached.
#
# Why this is a script and not an if-block in the workflow: the emulator runner gives every LINE of
# its script to its own /usr/bin/sh -c, so a multi-line if/then/fi there is a syntax error in the
# last line, not a block. Run 48426633220 died exactly that way, after the app had installed, cold
# started and been captured - the evidence was there and the step still went red. Everything with a
# shape lives in a file now, and the workflow calls it with one line.
set -u

if [ -z "${DRIVE:-}" ]; then
  echo "no drive given, so nothing was driven"
  exit 0
fi

echo "--- driving the app"
printf '%s\n' "$DRIVE" > /tmp/drive.sh
RC=0
bash /tmp/drive.sh || RC=$?
# The capture below still happens, and then the step fails on the drive's own exit code: a run
# dispatched to answer a question about the app cannot be green when the script that asks it died
# half way. Run 48427808771 was green with only three of its five captures taken.
echo "--- drive exit code: $RC"

sleep 3
adb exec-out screencap -p > ev/screen2.png 2>/dev/null || true
echo "--- second capture: ev/screen2.png"
adb shell wm size | tr -d '\r' | sed 's/^/--- screen after drive: /'
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -2 || true
exit $RC

#!/usr/bin/env bash
# The PRISM update gate's device run, as a script rather than as a reactivecircus script: block.
#
# A script: block runs one sh -c per line, so the `set -e` it carried was inert: a failed install could
# be followed by a verify and a green step. Here errexit is real, and the same code can be run by hand
# against an attached device:
#
#   bash tools/device/prism_update_check_run.sh
#
# Needs: adb, old/*.apk (the build already on the phone) and new/*.apk (the build under test),
# websocket-client (installed below).
set -euo pipefail

# The code that judges, recorded in the log: a payload can be pinned and the gate still be wrong.
git rev-parse HEAD 2>/dev/null | sed 's/^/code: /' || echo 'code: (not a git tree, nothing recorded)'

python3 -m pip install --quiet websocket-client
adb install -r old/*.apk || { echo "FAIL: the build that is supposed to be on the phone would not install"; exit 1; }
python3 tools/device/update_check.py plant | tee update.txt || { echo "FAIL: update_check.py plant could not plant the old build, so nothing below is an update"; exit 1; }

# The new build's own install line, kept in its own file. `grep '^Success' update.txt` read a file that
# already carried the OLD build's Success line, so a failed update could match it and the gate could go
# green on an install that never happened. The row is read where it was written.
adb install -r new/*.apk 2>&1 | tee -a update.txt > new-install.txt || { echo "FAIL: the new build would not install over the old one"; cat new-install.txt; exit 1; }
grep -q '^Success' new-install.txt || { echo "FAIL: the install of the new build did not report Success"; cat new-install.txt; exit 1; }

# The verdict row is the thing being judged, so its own exit status is not the verdict: the grep below
# reads it, and a row that is missing or red is named there rather than becoming a bare exit above.
python3 tools/device/update_check.py verify | tee -a update.txt || true
grep -qF "VERDICT PASS update" update.txt || { echo "FAIL: update_check.py verify printed no PASS row"; exit 1; }

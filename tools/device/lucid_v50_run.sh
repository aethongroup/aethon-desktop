#!/usr/bin/env bash
# The lucid-v50-runtime device run, as a script rather than as a reactivecircus script: block.
#
# A script: block runs one sh -c per line, so the `set -e` at its top set errexit in a process that exited
# immediately: an install that failed was followed by a logcat clear and a monkey launch, and the step
# still reported "no fatal exception" about an app it had never installed. Here errexit and nounset are
# real, and the same code can be run by hand against an attached device:
#
#   bash tools/device/lucid_v50_run.sh
#
# The APK is LUCID.apk in the workspace root; the helpers it calls are in lv50/.
set -euo pipefail

# The code that judges, recorded in the log: a payload can be pinned and the gate still be wrong.
git rev-parse HEAD 2>/dev/null | sed 's/^/code: /' || echo 'code: (not a git tree, nothing recorded)'

command -v adb >/dev/null 2>&1 || { echo "NOT MEASURED: adb is not on this runner, so nothing on the device was read"; exit 3; }
[ -f LUCID.apk ] || { echo "NOT MEASURED: LUCID.apk is not in the workspace, so there was nothing to install"; exit 3; }

mkdir -p ev
adb install -r LUCID.apk
adb logcat -c
adb shell monkey -p com.aethon.lucid -c android.intent.category.LAUNCHER 1
sleep 22
python3 lv50/ui.py tap 'Got it' || true
sleep 2
adb exec-out screencap -p > ev/1-dark.png
adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1 || true
adb pull /sdcard/u.xml ev/ui-dark.xml >/dev/null 2>&1 || true
echo "--- visible text nodes (dark) ---"
python3 lv50/dump.py || true
for L in Theme Settings Light; do if python3 lv50/ui.py tap "$L" >/dev/null 2>&1; then echo "tapped $L"; sleep 2; break; fi; done
adb exec-out screencap -p > ev/2-light.png
adb shell uiautomator dump /sdcard/u2.xml >/dev/null 2>&1 || true
adb pull /sdcard/u2.xml ev/ui-light.xml >/dev/null 2>&1 || true
adb shell pidof com.aethon.lucid
adb logcat -d > ev/logcat.txt || true
# crash-verdict: the marker does not name the process, so the tool reads each block's Process: line.
bash "$(cd "$(dirname "$0")" && pwd)/crash-verdict.sh" ev/logcat.txt com.aethon.lucid --gate || exit 1
echo "no fatal exception"

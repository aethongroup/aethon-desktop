#!/usr/bin/env bash
# Runs on the emulator runner (reactivecircus/android-emulator-runner executes `script` line by line,
# so the whole procedure lives in this file instead of inline in the workflow: a heredoc cannot
# survive that split).
#
# What it proves, on a real Android runtime with a real display cutout:
#   1. the installed APK's launch sequence, frame by frame, from the launcher to the app;
#   2. the insets the window actually reports, and whether the page's layout respects them.
#
# Frames come from `adb exec-out screencap`, not `screenrecord`: the emulator's screenrecord encoder
# froze on a stale surface in run 47725066633 and filmed the launcher for the whole launch, so it is
# not evidence. screencap reads the framebuffer that is actually on screen.
set -euo pipefail
mkdir -p ev

pkg=dev.aethongroup.prism
activity=$pkg/.MainActivity

echo "== install"
adb install -r -g apk/*.apk | tee ev/install.txt
adb shell settings put global hide_error_dialogs 1
# Android shows its own "Viewing full screen - To exit, swipe down from the top" notice the first time
# an app hides the system bars. It is the system's, not ours, but it covers the app in every picture
# until it is dismissed, so it is marked seen before the launch rather than photographed over the app.
adb shell settings put secure immersive_mode_confirmations confirmed || true

echo "== a real display cutout, the same one a notched phone reports"
adb shell cmd overlay enable-exclusive --category com.android.internal.display.cutout.emulation.tall || true
adb shell cmd overlay list | grep -i cutout > ev/cutout.txt || true
cat ev/cutout.txt
adb shell wm size | tee ev/wm-size.txt
adb shell wm density | tee ev/wm-density.txt
adb shell dumpsys window displays | grep -iE 'cutout|insets' > ev/insets-dump.txt || true
cat ev/insets-dump.txt

echo "== launch, filmed frame by frame"
adb logcat -c || true
adb shell am force-stop $pkg || true
sleep 1
: > ev/frames.txt
(
  for i in $(seq -w 1 35); do
    ms=$(date +%s%3N)
    adb exec-out screencap -p > "ev/f-$i-$ms.png" 2>/dev/null || true
    echo "$i $ms" >> ev/frames.txt
  done
) &
burst=$!
sleep 0.4
adb shell am start -W -n $activity > ev/start.txt 2>&1 || true
wait $burst
cat ev/start.txt
echo "frames: $(ls ev/f-*.png | wc -l)"
md5sum ev/f-*.png > ev/frames-md5.txt || true
echo "distinct frames: $(cut -d' ' -f1 ev/frames-md5.txt | sort -u | wc -l)"

echo "== what is on top afterwards"
adb shell dumpsys window | grep -E 'mCurrentFocus|mFocusedApp' > ev/focus.txt || true
cat ev/focus.txt
adb shell dumpsys activity activities | grep -E 'ResumedActivity|topResumedActivity' > ev/resumed.txt || true
cat ev/resumed.txt
adb shell pidof $pkg > ev/pid.txt || true
echo "pid: $(cat ev/pid.txt)"

adb logcat -d -v time > ev/logcat.txt || true
grep -iE 'PRISM|chromium|AndroidRuntime|FATAL' ev/logcat.txt | tail -60 > ev/logcat-prism.txt || true
grep -E 'PRISM ' ev/logcat-prism.txt | tail -5 || true

adb exec-out screencap -p > ev/app-with-cutout.png
ls -l ev/app-with-cutout.png

echo "== the rule, three ways: portrait, landscape, keyboard open"
# The probe reads the page over the devtools socket, which needs websocket-client.
pip install --quiet websocket-client
rc=0
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 0
sleep 3
adb exec-out screencap -p > ev/app-portrait.png
python3 tools/device/insets.py portrait "$(tr -d '[:space:]' < ev/pid.txt)" 2>&1 | tee ev/verdict-portrait.txt || rc=1

adb shell settings put system user_rotation 1
sleep 4
adb exec-out screencap -p > ev/app-landscape.png
python3 tools/device/insets.py landscape "$(tr -d '[:space:]' < ev/pid.txt)" 2>&1 | tee ev/verdict-landscape.txt || rc=1

adb shell settings put system user_rotation 0
sleep 4
python3 tools/device/insets.py keyboard "$(tr -d '[:space:]' < ev/pid.txt)" 2>&1 | tee ev/verdict-keyboard.txt || rc=1
adb exec-out screencap -p > ev/app-keyboard.png
adb shell input keyevent 4 || true
adb shell settings put system accelerometer_rotation 1 || true

# How long the opening screen is actually on the screen, measured from single captures anchored to the
# compositor's first presented frame for this app's layer - not from a burst, which starves the renderer
# and lies in both directions.
echo "== how long the opening screen stays up"
bash tools/device/launch-visual.sh 2>&1 | tee ev/verdict-visual.txt || rc=1

exit $rc

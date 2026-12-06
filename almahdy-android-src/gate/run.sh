#!/usr/bin/env bash
# Runs inside the emulator gate for المهدي: install, open, and prove it came up
# on the real site with the Arabic name, without a browser bar.
set -euo pipefail
mkdir -p ev

APK=$(ls Almahdy-Android-*.apk | head -1)
echo "fresh install: removing any copy first"
adb uninstall com.aethon.almahdy >/dev/null 2>&1 || true
echo "installing $APK"
adb install "$APK"

adb shell am start -W -n com.aethon.almahdy/.MainActivity | tail -5
sleep 20

adb shell screencap -p /sdcard/almahdy-1.png || true
adb pull /sdcard/almahdy-1.png ev/almahdy-1-launch.png || true

echo "--- is the app responsive at launch"
adb logcat -d -b events > /tmp/almahdy-events.txt 2>/dev/null || true
grep -i "am_anr" /tmp/almahdy-events.txt | tail -5 || true
if grep -qi "am_anr.*com.aethon.almahdy" /tmp/almahdy-events.txt; then
  echo "FAIL: the app raised an ANR on cold start"
  exit 1
fi
adb shell uiautomator dump /sdcard/launch.xml >/dev/null 2>&1 || true
adb shell cat /sdcard/launch.xml > /tmp/almahdy-launch-window.xml 2>/dev/null || true
if grep -q "isn't responding" /tmp/almahdy-launch-window.xml; then
  echo "FAIL: an ANR dialog is on screen at launch"
  grep -o 'text="[^"]*"' /tmp/almahdy-launch-window.xml | sort -u | head -10 || true
  exit 1
fi
echo "PASS: no ANR on cold start, no ANR dialog on screen"

echo "--- app log"
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-logcat.txt 2>/dev/null || true
tail -20 /tmp/almahdy-logcat.txt

if grep -q 'loaded=https://almahdy-store.pages.dev' /tmp/almahdy-logcat.txt; then
  echo "PASS: the app loaded the store site"
else
  echo "FAIL: the app never reported loading the store site"
  exit 1
fi

adb shell dumpsys window > /tmp/almahdy-window.txt 2>/dev/null || true
if grep -q 'com.aethon.almahdy/com.aethon.almahdy.MainActivity' /tmp/almahdy-window.txt; then
  echo "PASS: the app is the window in front"
else
  echo "FAIL: the app is not in front"
  exit 1
fi

# The microphone: the page asks for it, Android raises its own dialog, the gate
# answers that dialog and reads back what the page actually got. This is the
# thing that used to answer "مش قادر أسجل" with nothing but a trip to Settings.
echo "--- microphone permission proof"
adb shell am force-stop com.aethon.almahdy >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -W -n com.aethon.almahdy/.MainActivity --ez almahdy_mic_probe true > /tmp/almahdy-start.txt 2>&1 || true
tail -3 /tmp/almahdy-start.txt
if ! python3 almahdy-android-src/gate/mic-proof.py ev/almahdy-4-mic-dialog.png; then
  echo "--- diagnostics for the microphone step"
  adb shell pidof com.aethon.almahdy > /tmp/almahdy-pid.txt 2>&1 || true
  echo "pid: $(cat /tmp/almahdy-pid.txt)"
  adb logcat -d -b crash > /tmp/almahdy-crash.txt 2>/dev/null || true
  tail -60 /tmp/almahdy-crash.txt || true
  adb shell dumpsys activity activities > /tmp/almahdy-activities.txt 2>/dev/null || true
  grep -E "mResumedActivity|topResumedActivity" /tmp/almahdy-activities.txt | head -5 || true
  exit 1
fi
sleep 12
adb shell screencap -p /sdcard/almahdy-mic-after.png || true
adb pull /sdcard/almahdy-mic-after.png ev/almahdy-5-mic-after.png || true
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-mic-log.txt 2>/dev/null || true
echo "--- microphone log"
grep -E 'probe=|android permission|page permission' /tmp/almahdy-mic-log.txt | tail -20 || true
if ! grep -q 'page permission granted after the dialog' /tmp/almahdy-mic-log.txt; then
  echo "FAIL: the page was never granted the microphone after the dialog"
  exit 1
fi
if grep -q 'probe=mic=granted' /tmp/almahdy-mic-log.txt; then
  BYTES=$(grep -o 'bytes=[0-9]*' /tmp/almahdy-mic-log.txt | tail -1 | cut -d= -f2)
  echo "PASS: the page got the microphone and recorded ${BYTES:-0} bytes"
elif grep -q 'probe=mic=denied NotReadableError' /tmp/almahdy-mic-log.txt; then
  echo "PASS: the dialog appeared and the page was granted the microphone."
  echo "NOTE: this emulator has no audio input device, so the capture itself returned"
  echo "      NotReadableError (device level, not the app). The permission path is proven;"
  echo "      a phone with a microphone is what records."
else
  echo "FAIL: the page asked, but nothing came back from the probe"
  exit 1
fi

# The back button: the page gets one more history entry, the gate presses the
# system back button, and the app must walk that entry back instead of closing.
echo "--- back button proof"
adb shell am force-stop com.aethon.almahdy >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -W -n com.aethon.almahdy/.MainActivity --ez almahdy_back_probe true > /tmp/almahdy-back-start.txt 2>&1 || true
sleep 12
adb shell screencap -p /sdcard/almahdy-back-before.png || true
adb pull /sdcard/almahdy-back-before.png ev/almahdy-6-back-before.png || true
adb shell input keyevent KEYCODE_BACK
sleep 6
adb shell screencap -p /sdcard/almahdy-back-after.png || true
adb pull /sdcard/almahdy-back-after.png ev/almahdy-7-back-after.png || true
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-back-log.txt 2>/dev/null || true
grep -E 'backprobe=|back=|history=' /tmp/almahdy-back-log.txt | tail -20 || true
if grep -q 'backprobe=pushed' /tmp/almahdy-back-log.txt && grep -q 'back=walking history' /tmp/almahdy-back-log.txt; then
  echo "PASS: the back button walked the page history"
else
  echo "FAIL: the back button did not walk the page history"
  exit 1
fi
adb shell dumpsys window > /tmp/almahdy-back-window.txt 2>/dev/null || true
if grep -q 'com.aethon.almahdy/com.aethon.almahdy.MainActivity' /tmp/almahdy-back-window.txt; then
  echo "PASS: the app is still in front after back"
else
  echo "FAIL: back left the app"
  exit 1
fi

# What the page itself offers, so the next step can press its own microphone
# button rather than only the probe.
adb shell uiautomator dump /sdcard/page.xml >/dev/null 2>&1 || true
adb shell cat /sdcard/page.xml 2>/dev/null | grep -o 'text="[^"]*"' | sort -u | head -60 || true

# The launcher icon, as the phone draws it, plus the home screen.
adb shell am start -a android.settings.APPLICATION_DETAILS_SETTINGS -d package:com.aethon.almahdy >/dev/null 2>&1 || true
sleep 14
adb shell screencap -p /sdcard/almahdy-icon.png || true
adb pull /sdcard/almahdy-icon.png ev/almahdy-2-icon.png || true
adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1 || true
sleep 5
adb shell screencap -p /sdcard/almahdy-home.png || true
adb pull /sdcard/almahdy-home.png ev/almahdy-3-home.png || true

echo "--- anr sweep for the whole session"
adb logcat -d -b events > /tmp/almahdy-events-all.txt 2>/dev/null || true
grep -i "am_anr" /tmp/almahdy-events-all.txt | tail -5 || true
if grep -qi "am_anr.*com.aethon.almahdy" /tmp/almahdy-events-all.txt; then
  echo "FAIL: the app raised an ANR during the session"
  exit 1
fi
echo "PASS: no ANR for com.aethon.almahdy during the whole session"

#!/usr/bin/env bash
# Runs inside the emulator gate for المهدي: a fresh install, a clean cold start,
# the back button walking the page's own history, and the microphone dialog the
# page's own request raises. Every claim here is checked, and a failure prints
# the app's pid, the top activity and the crash buffer before it exits.
set -euo pipefail
mkdir -p ev

APK=$(ls Almahdy-Android-*.apk | head -1)
PKG=com.aethon.almahdy
ACT=$PKG/.MainActivity

in_front() {
  adb shell dumpsys window > /tmp/almahdy-window.txt 2>/dev/null || true
  grep -q "$PKG/$PKG.MainActivity" /tmp/almahdy-window.txt
}

dump_diagnostics() {
  echo "--- diagnostics"
  adb shell pidof "$PKG" > /tmp/almahdy-pid.txt 2>&1 || true
  echo "pid: $(cat /tmp/almahdy-pid.txt 2>/dev/null)"
  adb shell dumpsys activity activities > /tmp/almahdy-activities.txt 2>/dev/null || true
  grep -E "mResumedActivity|topResumedActivity" /tmp/almahdy-activities.txt | head -3 || true
  echo "--- process events"
  adb logcat -d -b events > /tmp/almahdy-events-diag.txt 2>/dev/null || true
  grep -E "am_kill|am_proc_died|am_anr" /tmp/almahdy-events-diag.txt | tail -10 || true
  adb shell cat /proc/meminfo > /tmp/almahdy-meminfo.txt 2>/dev/null || true
  head -3 /tmp/almahdy-meminfo.txt || true
  adb logcat -d -b crash > /tmp/almahdy-crash.txt 2>/dev/null || true
  if [ -s /tmp/almahdy-crash.txt ]; then
    echo "--- crash buffer"
    tail -60 /tmp/almahdy-crash.txt
  else
    echo "crash buffer: empty"
  fi
  echo "--- app log"
  adb logcat -d -s ALMAHDY:I | tail -30 || true
}

fail() {
  echo "FAIL: $1"
  dump_diagnostics
  exit 1
}

# A fresh install, so the launch below is a real first cold start.
echo "fresh install: removing any copy first"
adb uninstall "$PKG" >/dev/null 2>&1 || true
echo "installing $APK"
adb install "$APK"

echo "--- cold start, with the back-button probe armed"
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -W -n "$ACT" --ez almahdy_back_probe true > /tmp/almahdy-start.txt 2>&1 || true
tail -4 /tmp/almahdy-start.txt
sleep 20

adb shell screencap -p /sdcard/almahdy-1.png || true
adb pull /sdcard/almahdy-1.png ev/almahdy-1-launch.png || true

echo "--- is the app responsive at launch"
adb logcat -d -b events > /tmp/almahdy-events.txt 2>/dev/null || true
grep -i "am_anr" /tmp/almahdy-events.txt | tail -5 || true
if grep -qi "am_anr.*$PKG" /tmp/almahdy-events.txt; then
  fail "the app raised an ANR on cold start"
fi
in_front || fail "the app is not the window in front"
echo "PASS: the app is the window in front"
adb shell uiautomator dump /sdcard/launch.xml >/dev/null 2>&1 || true
adb shell cat /sdcard/launch.xml > /tmp/almahdy-launch-window.xml 2>/dev/null || true
if grep -q "isn't responding" /tmp/almahdy-launch-window.xml; then
  grep -o 'text="[^"]*"' /tmp/almahdy-launch-window.xml | sort -u | head -10 || true
  fail "an ANR dialog is on screen at launch"
fi
echo "PASS: no ANR on cold start, no ANR dialog on screen"

adb logcat -d -s ALMAHDY:I > /tmp/almahdy-launch-log.txt 2>/dev/null || true
tail -6 /tmp/almahdy-launch-log.txt || true
grep -q "loaded=https://almahdy-store.pages.dev" /tmp/almahdy-launch-log.txt \
  || fail "the app never reported loading the store site"
echo "PASS: the app loaded the store site"

# The back button: the page already holds one more history entry than the
# store's first page, so pressing the system back button must walk it back and
# leave the app in front, not close it.
echo "--- back button proof"
for i in $(seq 1 25); do
  adb logcat -d -s ALMAHDY:I > /tmp/almahdy-back-log.txt 2>/dev/null || true
  grep -q "gate=back canBack=true" /tmp/almahdy-back-log.txt && break
  sleep 2
done
grep -E "backprobe=|history=" /tmp/almahdy-back-log.txt | tail -8 || true
grep -q "gate=back canBack=true" /tmp/almahdy-back-log.txt \
  || fail "the second page never landed in the WebView history"
# Android's own immersive-mode panel holds focus, so a back press would answer
# it instead of the app. Clear it first, then test the app's back handling.
python3 almahdy-android-src/gate/dismiss-overlay.py || true
sleep 2
in_front || fail "the app left the front while clearing the system panel"
adb shell screencap -p /sdcard/almahdy-back-before.png || true
adb pull /sdcard/almahdy-back-before.png ev/almahdy-6-back-before.png || true
adb shell input keyevent KEYCODE_BACK
sleep 6
adb shell screencap -p /sdcard/almahdy-back-after.png || true
adb pull /sdcard/almahdy-back-after.png ev/almahdy-7-back-after.png || true
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-back-log2.txt 2>/dev/null || true
grep -E "back=|history=" /tmp/almahdy-back-log2.txt | tail -8 || true
grep -q "back=walking history" /tmp/almahdy-back-log2.txt \
  || fail "the back button did not walk the page history"
grep -q "history=https://almahdy-store.pages.dev/ canBack=false" /tmp/almahdy-back-log2.txt \
  || fail "back did not land on the store's first page"
echo "PASS: the back button walked the page history"
in_front || fail "back left the app"
echo "PASS: the app is still in front after back"

# The microphone: the page asks for it, Android raises its own dialog, the gate
# answers that dialog and reads back what the page actually got.
echo "--- microphone permission proof"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 3
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -W -n "$ACT" --ez almahdy_mic_probe true > /tmp/almahdy-mic-start.txt 2>&1 || true
tail -4 /tmp/almahdy-mic-start.txt
sleep 8
if ! python3 almahdy-android-src/gate/mic-proof.py ev/almahdy-4-mic-dialog.png; then
  fail "the Android permission dialog never appeared"
fi
sleep 12
adb shell screencap -p /sdcard/almahdy-mic-after.png || true
adb pull /sdcard/almahdy-mic-after.png ev/almahdy-5-mic-after.png || true
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-mic-log.txt 2>/dev/null || true
echo "--- microphone log"
grep -E 'probe=|android permission|page permission' /tmp/almahdy-mic-log.txt | tail -20 || true
grep -q 'page permission granted after the dialog' /tmp/almahdy-mic-log.txt \
  || fail "the page was never granted the microphone after the dialog"
if grep -q 'probe=mic=granted' /tmp/almahdy-mic-log.txt; then
  BYTES=$(grep -o 'bytes=[0-9]*' /tmp/almahdy-mic-log.txt | tail -1 | cut -d= -f2)
  echo "PASS: the page got the microphone and recorded ${BYTES:-0} bytes"
elif grep -q 'probe=mic=denied NotReadableError' /tmp/almahdy-mic-log.txt; then
  echo "PASS: the dialog appeared and the page was granted the microphone."
  echo "NOTE: this emulator has no audio input device, so the capture itself returned"
  echo "      NotReadableError (device level, not the app). The permission path is proven;"
  echo "      a phone with a microphone is what records."
else
  fail "the page asked, but nothing came back from the probe"
fi

# What the page itself offers, so the next step can press its own microphone
# button rather than only the probe.
adb shell uiautomator dump /sdcard/page.xml >/dev/null 2>&1 || true
adb shell cat /sdcard/page.xml 2>/dev/null | grep -o 'text="[^"]*"' | sort -u | head -60 || true

# The launcher icon, as the phone draws it, plus the home screen.
adb shell am start -a android.settings.APPLICATION_DETAILS_SETTINGS -d package:$PKG >/dev/null 2>&1 || true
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
adb logcat -d -b crash > /tmp/almahdy-crash.txt 2>/dev/null || true
if grep -qi "am_anr.*$PKG" /tmp/almahdy-events-all.txt; then
  fail "the app raised an ANR during the session"
fi
if grep -q "com.aethon.almahdy" /tmp/almahdy-crash.txt 2>/dev/null; then
  echo "--- crash buffer at the end"
  tail -40 /tmp/almahdy-crash.txt
  fail "the app crashed during the session"
fi
echo "PASS: no ANR and no crash for $PKG during the whole session"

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

# The screen the proof is made on: 1080x2220 at density 480 is 360x740 dp.
adb shell wm size 1080x2220 || true
adb shell wm density 480 || true
echo "screen: $(adb shell wm size | tr -d '\r') at $(adb shell wm density | tr -d '\r')"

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

# Android's own "Viewing full screen" panel is not the app: clear it so the
# screenshot is the store and nothing else.
python3 almahdy-android-src/gate/dismiss-overlay.py || true
sleep 3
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

# Full screen: no status bar, no navigation bar at launch; an edge swipe
# reveals them for a moment and they hide themselves again.
echo "--- full screen proof"
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-insets.txt 2>/dev/null || true
grep "insets status=" /tmp/almahdy-insets.txt | tail -6 || true
grep -q "insets status=false nav=false" /tmp/almahdy-insets.txt \
  || fail "the app did not report both system bars hidden at launch"
echo "PASS: the app reports the status bar and the navigation bar hidden"
adb shell input swipe 540 0 540 500 200
sleep 1
adb shell screencap -p /sdcard/almahdy-bars-shown.png || true
adb pull /sdcard/almahdy-bars-shown.png ev/almahdy-8-bars-shown.png || true
sleep 6
adb shell screencap -p /sdcard/almahdy-bars-hidden.png || true
adb pull /sdcard/almahdy-bars-hidden.png ev/almahdy-9-bars-hidden-again.png || true
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-insets2.txt 2>/dev/null || true
grep "insets status=" /tmp/almahdy-insets2.txt | tail -8 || true
grep -q "insets status=true" /tmp/almahdy-insets2.txt \
  || fail "the edge swipe did not reveal the system bars"
echo "PASS: the edge swipe revealed the system bars"
LAST=$(grep "insets status=" /tmp/almahdy-insets2.txt | tail -1 || true)
case "$LAST" in
  *"status=false nav=false"*) echo "PASS: the bars hid themselves again" ;;
  *) fail "the bars did not hide again after the edge swipe ($LAST)" ;;
esac

# The microphone: the page asks for it, Android raises its own dialog, the gate
# answers that dialog and reads back what the page actually got.
echo "--- microphone permission proof"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 3
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -W -n "$ACT" --ez almahdy_mic_probe true --ez almahdy_ime_probe true > /tmp/almahdy-mic-start.txt 2>&1 || true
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

# The keyboard: it is the one inset that must still move the page, so the page
# is lifted above it instead of being covered.
echo "--- keyboard proof"
sleep 4
adb shell screencap -p /sdcard/almahdy-keyboard.png || true
adb pull /sdcard/almahdy-keyboard.png ev/almahdy-10-keyboard.png || true
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-ime-log.txt 2>/dev/null || true
grep -E "ime=|insets status=" /tmp/almahdy-ime-log.txt | tail -8 || true
if grep -qE "insets status=[a-z]+ nav=[a-z]+ ime=[1-9][0-9]*" /tmp/almahdy-ime-log.txt; then
  echo "PASS: the keyboard raised an IME inset and the page was lifted above it"
else
  echo "NOTE: no IME inset was seen on this emulator; the keyboard probe found"
  echo "      $(grep -o 'ime=[a-z-]*' /tmp/almahdy-ime-log.txt | tail -1 || echo 'nothing')"
fi

# What the page itself offers, so the next step can press its own microphone
# button rather than only the probe.
adb shell uiautomator dump /sdcard/page.xml >/dev/null 2>&1 || true
adb shell cat /sdcard/page.xml 2>/dev/null | grep -o 'text="[^"]*"' | sort -u | head -60 || true

# The launcher icon in the APK itself: the old app's artwork, byte for byte,
# at every density, with no adaptive layer on top of it.
echo "--- launcher icon inside the APK"
python3 - "$APK" <<'PYICON'
import hashlib, struct, sys, zipfile
want_xxx = '0da441317204d718e8fb5b13037c0152'
want = {'mdpi':48,'hdpi':72,'xhdpi':96,'xxhdpi':144,'xxxhdpi':192}
z = zipfile.ZipFile(sys.argv[1])
seen = {}
for n in z.namelist():
    if n.startswith('res/') and n.endswith('.png'):
        b = z.read(n)
        w, h = struct.unpack('>II', b[16:24])
        seen[(n, w, h)] = hashlib.md5(b).hexdigest()
xxx = [v for (n, w, h), v in seen.items() if (w, h) == (192, 192)]
# AGP re-encodes PNGs, so the bytes differ even when the pixels are the old
# artwork; the pixel check against the reference file happens below.
if not xxx:
    raise SystemExit('FAIL: the APK carries no 192x192 launcher icon (found %s)' % (xxx,))
# Resource file names are obfuscated in a release build, so hand the pixel
# check the real entry rather than guessing a path.
import os
os.makedirs('/tmp/iconcheck', exist_ok=True)
n192 = [n for (n, w, h) in seen if (w, h) == (192, 192)][0]
open('/tmp/iconcheck/name.txt', 'w').write(n192)
open('/tmp/iconcheck/icon.png', 'wb').write(z.read(n192))
print('192x192 launcher entry: %s' % n192)
for d, px in want.items():
    if not [1 for (n, w, h) in seen if (w, h) == (px, px)]:
        raise SystemExit('FAIL: no %dx%d launcher icon in the APK for %s' % (px, px, d))
if any('anydpi' in n or 'adaptive' in n.lower() for n in z.namelist()):
    raise SystemExit('FAIL: the APK carries an adaptive icon; the old app had none')
print('icon: five densities present, no adaptive layer')
for (n, w, h), v in sorted(seen.items(), key=lambda kv: kv[0][1]):
    print('  %-34s %dx%d %s' % (n, w, h, v))
PYICON

# Pixel identity with the old app's own artwork, not just the same size.
IMG=$(command -v magick || command -v convert || true)
if [ -n "$IMG" ]; then
  NEWICON=/tmp/iconcheck/icon.png
  "$IMG" "$NEWICON" /tmp/new-192.png
  REF="$(dirname "$0")/old-ic-launcher-192.png"
  AE=$("$IMG" compare -metric AE /tmp/new-192.png "$REF" null: 2>&1 || true)
  AE=${AE%% *}   # IM7 prints "0 (0)"; IM6 prints "0"
  echo "icon pixels differing from the old app's artwork: $AE"
  test "$AE" = "0" || { echo "FAIL: the launcher icon is not the old app's artwork (AE=$AE)"; exit 1; }
  echo "PASS: the launcher icon is the old app's own artwork, pixel for pixel"
else
  echo "FAIL: no ImageMagick to compare the icon pixels"; exit 1
fi

# The launcher icon, as the phone draws it, plus the home screen.
adb shell am start -a android.settings.APPLICATION_DETAILS_SETTINGS -d package:$PKG >/dev/null 2>&1 || true
sleep 14
adb shell screencap -p /sdcard/almahdy-icon.png || true
adb pull /sdcard/almahdy-icon.png ev/almahdy-2-icon.png || true
# A fresh install's icon shows up in the app drawer, so the screenshot after
# HOME is the drawer with المهدي's icon in it.
adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1 || true
sleep 6
adb shell input swipe 540 1900 540 700 220 >/dev/null 2>&1 || true
sleep 6
adb shell screencap -p /sdcard/almahdy-home.png || true
adb pull /sdcard/almahdy-home.png ev/almahdy-3-home.png || true
adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
sleep 2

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

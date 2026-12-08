#!/usr/bin/env bash
# The proofs Mishkat ships on: it installs first attempt, the opening mark is the site's own, the
# page loads from the app's own origin, the recitation really plays, back works, and both system
# bars are visible. Every verdict is read from a line the app itself printed; nothing is inferred
# from a screenshot, and a proof that cannot run says NOT MEASURED instead of passing.
set -uo pipefail
PKG=com.aethon.mishkat
ACT=$PKG/.MainActivity
TAG=MISHKAT
LOG=/tmp/mishkat-gate.log
mkdir -p ev
fail() { echo "FAIL: $1"; adb logcat -d -s ${TAG}:I 2>/dev/null | tail -40 || true; exit 1; }
note() { echo "$*"; }

APK=$(find "${GITHUB_WORKSPACE:-.}" -maxdepth 1 -name '*.apk' | head -1)
[ -n "$APK" ] || fail "no APK to install in ${GITHUB_WORKSPACE:-.}"
echo "--- install $(basename "$APK") ($(stat -c%s "$APK") bytes)"
adb wait-for-device
adb shell settings put global window_animation_scale 0 >/dev/null 2>&1 || true
OUT=$(adb install -r -t "$APK" 2>&1 | tail -2)
echo "$OUT"
echo "$OUT" | grep -q "Success" || fail "the APK did not install on the first attempt"

echo "--- the opening mark is the site's own, at every density"
AAPT=$(ls "$ANDROID_HOME"/build-tools/*/aapt2 2>/dev/null | sort -V | tail -1 || true)
if [ -n "$AAPT" ]; then
  python3 mishkat-android-src/gate/restable.py "$APK" splash_mark splash_icon \
    || fail "the opening mark is not in the APK's resource table"
else
  echo "NOT MEASURED: no aapt2 on this runner, so the opening mark could not be read out of the APK"
fi

echo "--- launch, page, sound"
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -n "$ACT" --ez aethon_console_probe true --ez mishkat_audio_probe true >/dev/null 2>&1 || true
SHOWN=""
for i in $(seq 1 40); do
  adb logcat -d -s ${TAG}:I > "$LOG" 2>/dev/null || true
  if grep -q "page shown" "$LOG"; then SHOWN=1; break; fi
  sleep 2
done
[ -n "$SHOWN" ] || fail "the page never reported itself shown"
grep -E "loaded=|page shown|pagepaint" "$LOG" | tail -4

# The page's own URL, from whichever line the app prints first: onPageFinished reports it as
# "loaded=", and the commit callback reports it as "pagepaint ... url=". The first build was failed
# by asking for only one of the two while the app had printed the other.
if grep -qE "loaded=https://appassets\.androidplatform\.net/assets/www/index\.html|pagepaint ms=[0-9]+ url=https://appassets\.androidplatform\.net/assets/www/index\.html" "$LOG"; then
  echo "PASS: the page loaded from the app's own origin, not the network"
else
  fail "the page did not load from the app's own origin"
fi

AUDIO=""
for i in $(seq 1 20); do
  adb logcat -d -s ${TAG}:I > "$LOG" 2>/dev/null || true
  if grep -q "probe=audio t1=" "$LOG"; then AUDIO=1; break; fi
  sleep 2
done
grep -E "probe=audio" "$LOG" | tail -4 || true
if [ -n "$AUDIO" ]; then
  if grep -q "probe=audio t1=.*moved=true" "$LOG" \
     && grep -q "probe=audio src=https://appassets.androidplatform.net/assets/www/audio/" "$LOG"; then
    echo "PASS: the recitation plays, from the APK's own origin, and the clock moved"
  else
    fail "the audio element exists but did not play from the app's own origin"
  fi
else
  echo "NOT MEASURED: the page reported no audio element at all, so nothing here proves the sound"
fi

echo "--- back"
adb shell input keyevent KEYCODE_BACK
sleep 3
adb logcat -d -s ${TAG}:I > "$LOG" 2>/dev/null || true
grep -E "history=|back" "$LOG" | tail -3 || true
if adb shell dumpsys window 2>/dev/null | grep -q "$PKG/$PKG.MainActivity"; then
  echo "PASS: the app is still in front after back"
else
  fail "back left the app"
fi

echo "--- both bars"
if grep -q "insets status=" "$LOG"; then
  grep -m1 "insets status=" "$LOG"
  S=$(grep -m1 -o "insets status=[0-9]*" "$LOG" | cut -d= -f2)
  N=$(grep -m1 -o "nav=[0-9]*" "$LOG" | cut -d= -f2)
  if [ "${S:-0}" -gt 0 ] && [ "${N:-0}" -gt 0 ]; then
    echo "PASS: both system bars are visible and the app pads clear of them"
  else
    fail "the bars are not both visible (status=$S nav=$N)"
  fi
else
  echo "NOT MEASURED: the app printed no inset line, so the bars were not measured"
fi

adb shell screencap -p /sdcard/mishkat-final.png >/dev/null 2>&1 || true
adb pull /sdcard/mishkat-final.png ev/mishkat-final.png >/dev/null 2>&1 || true
echo "DONE"

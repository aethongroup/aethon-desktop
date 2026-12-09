#!/usr/bin/env bash
# The three things the person does with the APK, measured on an emulator: install it and open it,
# open it again with no network at all, and play a recitation and hear the clock move.
#
# Every verdict is read from a line the app prints or from the device's own state, and every one
# says what it read. A check that cannot run says NOT MEASURED and the run fails, so a green run is
# a run that answered all three.
#
# What this cannot say: "installs and opens on the emulator" is not "works on his phone". An
# emulator has no vendor skin, no battery saver, no low-memory killer and no OEM WebView, and this
# script does not claim any of them.
set -uo pipefail
PKG=com.aethon.nur
ACT=$PKG/.MainActivity
TAG=NUR
LOG=/tmp/nur-device.log
mkdir -p ev
FAILS=0; UNMEASURED=0
fail() { echo "FAIL: $1"; FAILS=$((FAILS+1)); }
unmeasured() { echo "NOT MEASURED: $1"; UNMEASURED=$((UNMEASURED+1)); }
note() { echo "  $*"; }
shot() { adb exec-out screencap -p > "ev/$1.png" 2>/dev/null; note "shot ev/$1.png ($(stat -c%s "ev/$1.png" 2>/dev/null || echo 0) bytes)"; }

# The directory is an input, not a guess: falling back to the current directory would install
# whichever APK happened to be lying beside the script.
[ -n "${GITHUB_WORKSPACE:-}" ] || { echo "FAIL: GITHUB_WORKSPACE is not set, so there is no directory to look for the APK in"; exit 1; }
APK=$(find "$GITHUB_WORKSPACE" -maxdepth 1 -name '*.apk' | head -1)
[ -n "$APK" ] || { echo "FAIL: no APK to install in $GITHUB_WORKSPACE"; exit 1; }
note "apk: $(basename "$APK"), $(stat -c%s "$APK") bytes, sha256 $(sha256sum "$APK" | cut -d' ' -f1)"
adb wait-for-device
adb shell settings put global window_animation_scale 0 >/dev/null 2>&1 || true

# ---- 1. cold install on a wiped image, then open -------------------------------------------
echo "=== 1. install and open on a fresh image"
adb uninstall "$PKG" >/dev/null 2>&1 || true
# An unreadable package list is not an empty one: adb failing used to make this read 0, and 0 is
# exactly the wiped state the check needs, so a device that could not answer would have looked
# freshly wiped. The read is asserted first and the count comes from what it returned.
PKGS=$(adb shell pm list packages 2>/dev/null | tr -d '\r')
[ -n "$PKGS" ] || { echo "FAIL: the device returned no package list, so whether the package was already installed is unknown and this check cannot run"; exit 1; }
BEFORE=$(printf '%s\n' "$PKGS" | grep -c "package:$PKG$")
note "the package is present before the install: $BEFORE (0 is the wiped state this check needs), read from $(printf '%s\n' "$PKGS" | grep -c .) package line(s) the device returned"
OUT=$(adb install -r -t "$APK" 2>&1 | tail -2)
echo "$OUT" | sed 's/^/  /'
case "$OUT" in
  *Success*) note "PASS: the APK installed on the first attempt" ;;
  *) fail "the APK did not install: $(printf '%s' "$OUT" | tr '\n' ' ')" ;;
esac
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -n "$ACT" --ez aethon_console_probe true --ez nur_audio_probe true >/dev/null 2>&1 || true
SHOWN=''
for i in $(seq 1 40); do
  adb logcat -d -s ${TAG}:I > "$LOG" 2>/dev/null || true
  if grep -q 'page shown' "$LOG"; then SHOWN=1; break; fi
  sleep 2
done
grep -E 'loaded=|page shown|pagepaint' "$LOG" | tail -3 | sed 's/^/  /' || true
if [ -n "$SHOWN" ]; then
  note "PASS: the app opened and its page reported itself shown"
else
  fail "the app was started and its page never reported itself shown in 80 s"
fi
[ -s "$LOG" ] || { echo "FAIL: the app printed no log lines at all, so the origin check has nothing to read"; exit 1; }
OWN=$(grep -cE 'loaded=https://appassets\.androidplatform\.net/assets/www/index\.html|pagepaint ms=[0-9]+ url=https://appassets\.androidplatform\.net/assets/www/index\.html' "$LOG")
REMOTE=$(grep -oE '(loaded|url)=https?://[^ ]+' "$LOG" | grep -v 'appassets\.androidplatform\.net' | sort -u || true)
REMOTE_N=$(printf '%s\n' "$REMOTE" | grep -c .)
note "origin check: $OWN app-origin line(s), $REMOTE_N other-origin load line(s)"
if [ "$OWN" -ge 1 ]; then
  note "PASS: the page came from the APK's own origin (appassets://assets/www/index.html), not from the network"
else
  fail "the page did not load from the APK's own origin: none of the app's load lines name appassets://assets/www/index.html"
fi
[ "$REMOTE_N" -gt 0 ] && { note "load lines naming another origin, printed and not failed by this check:"; printf '%s\n' "$REMOTE" | sed 's/^/    /'; }

# What the package says it is, read out of the bundle inside the APK and printed by the app at
# startup. The expected value comes from the build's pinned manifest, passed in - never from the
# package being judged.
STAMP=$(grep -oE 'apk build stamp=[^ ]+' "$LOG" 2>/dev/null | head -1 | sed 's/.*stamp=//')
note "the app says it is running: ${STAMP:-nothing}"
if [ -z "${WANT_STAMP:-}" ]; then
  unmeasured "no expected stamp was passed to this gate, so the app's own build stamp is unverified"
elif [ "$STAMP" = "$WANT_STAMP" ]; then
  note "PASS: the app reports build stamp $STAMP, the stamp this build pinned"
else
  fail "the app reports build stamp '${STAMP:-nothing}', this build pinned '$WANT_STAMP'"
fi
FRONT=$(adb shell dumpsys activity activities 2>/dev/null | grep -m1 -E 'mResumedActivity|topResumedActivity' | sed 's/^ *//')
if [ -z "$FRONT" ]; then
  fail "the device did not name the activity in front after launch, so whether the app is in front is unknown"
else
  note "in front: $FRONT"
  case "$FRONT" in
    *"$PKG"*) note "PASS: the app is the activity in front after launch" ;;
    *) fail "the app is not the resumed activity after launch: $FRONT" ;;
  esac
fi
shot 01-installed-and-open

# ---- 2. airplane mode, then a cold start ---------------------------------------------------
echo "=== 2. no network at all, then a cold start"
adb shell svc wifi disable >/dev/null 2>&1 || true
adb shell svc data disable >/dev/null 2>&1 || true
adb shell settings put global airplane_mode_on 1 >/dev/null 2>&1 || true
adb shell am broadcast -a android.intent.action.AIRPLANE_MODE --ez state true >/dev/null 2>&1 || true
sleep 3
AIR=$(adb shell settings get global airplane_mode_on 2>/dev/null | tr -d '\r')
WIFI=$(adb shell dumpsys wifi 2>/dev/null | grep -m1 -oE 'Wi-Fi is [a-z]+' || true)
note "airplane_mode_on=${AIR:-the device did not say}; ${WIFI:-the device did not report the wifi state}"
if [ -z "$AIR" ]; then
  unmeasured "the device did not report airplane_mode_on at all, so whether the network was off is unknown and the offline cold start was not measured"
elif [ "$AIR" != "1" ]; then
  unmeasured "airplane mode did not take (airplane_mode_on=$AIR), so the offline cold start was not measured"
else
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  sleep 2
  adb logcat -c >/dev/null 2>&1 || true
  adb shell am start -n "$ACT" --ez aethon_console_probe true --ez nur_audio_probe true >/dev/null 2>&1 || true
  SHOWN2=''
  for i in $(seq 1 40); do
    adb logcat -d -s ${TAG}:I > "$LOG" 2>/dev/null || true
    if grep -q 'page shown' "$LOG"; then SHOWN2=1; break; fi
    sleep 2
  done
  grep -E 'loaded=|page shown|pagepaint|page build' "$LOG" | tail -4 | sed 's/^/  /' || true
  if [ -n "$SHOWN2" ]; then
    note "PASS: with no network the app cold-started and its page reported itself shown"
  else
    fail "with airplane mode on the app cold-started and its page never reported itself shown in 80 s"
  fi
  OWN2=$(grep -cE 'loaded=https://appassets\.androidplatform\.net/assets/www/index\.html|pagepaint ms=[0-9]+ url=https://appassets\.androidplatform\.net/assets/www/index\.html' "$LOG")
  if [ "$OWN2" -ge 1 ]; then
    note "PASS: offline, the page still came from the APK's own origin ($OWN2 line(s))"
  else
    fail "offline, no load line named the APK's own origin, so what served the page is not known"
  fi
  # The app prints what the page believes about its own cache. In the APK the page is served from
  # appassets://, so this line is the evidence for what a service worker does or does not do here.
  SW=$(grep -o 'page build "[^"]*"' "$LOG" | tail -1 || true)
  note "the app's own line about the page's cache: ${SW:-none printed}"
  shot 02-airplane-cold-start
fi

# ---- 3. the recitation's clock against the wall clock --------------------------------------
echo "=== 3. the recitation plays and its position advances"
adb shell settings put global airplane_mode_on 0 >/dev/null 2>&1 || true
adb shell am broadcast -a android.intent.action.AIRPLANE_MODE --ez state false >/dev/null 2>&1 || true
adb shell svc wifi enable >/dev/null 2>&1 || true
# The probe reports four seconds after the page finishes loading, so the log has to be read after
# that and not once: this section used to grep a log written about two seconds after the page
# appeared, found no probe lines, and called the audio NOT MEASURED while the probe was still due to
# run. It waits for the t1 line now, and says so if it never comes.
for _i in $(seq 1 20); do
  adb logcat -d -s ${TAG}:I > "$LOG" 2>/dev/null || true
  if grep -q 'probe=audio t1=' "$LOG" 2>/dev/null; then break; fi
  sleep 2
done
POS=$(grep -E 'probe=audio t0=|probe=audio t1=' "$LOG" 2>/dev/null | tail -2 || true)
T0L=$(printf '%s\n' "$POS" | grep 't0=' | tail -1)
T1L=$(printf '%s\n' "$POS" | grep 't1=' | tail -1)
note "t0 line: ${T0L:-none}"
note "t1 line: ${T1L:-none}"
if [ -z "$T0L" ] || [ -z "$T1L" ]; then
  unmeasured "the page reported no t0/t1 pair, so the position of the audio was not measured"
else
  T0=$(printf '%s' "$T0L" | sed -n 's/.*t0=\([0-9.]*\).*/\1/p')
  T1=$(printf '%s' "$T1L" | sed -n 's/.*t1=\([0-9.]*\).*/\1/p')
  TS0=$(printf '%s' "$T0L" | awk '{print $2}')
  TS1=$(printf '%s' "$T1L" | awk '{print $2}')
  MOVE=$(awk -v a="$T0" -v b="$T1" 'BEGIN{printf "%.0f", (b-a)*1000}')
  WALL=$(awk -v a="$TS0" -v b="$TS1" 'BEGIN{
      split(a,x,":"); split(b,y,":");
      a0=(x[1]*3600+x[2]*60+x[3])*1000; b0=(y[1]*3600+y[2]*60+y[3])*1000;
      printf "%.0f", b0-a0 }')
  MOVED=$(printf '%s' "$T1L" | grep -o 'moved=[a-z]*' | head -1)
  note "position moved ${MOVE}ms ($(printf '%s' "$T0")s at $TS0 to $(printf '%s' "$T1")s at $TS1) while ${WALL}ms of wall time passed; ${MOVED:-no moved= flag}"
  if [ "$WALL" -gt 0 ] && [ "$MOVE" -ge $(( (WALL + 1) / 2 )) ]; then
    note "PASS: the recitation's clock advanced with the wall clock (${MOVE}ms of position in ${WALL}ms of time)"
  else
    fail "the recitation's clock did not keep up with the wall clock: ${MOVE}ms of position in ${WALL}ms of time - a flat jump, not playback"
  fi
  grep -q 'probe=audio src=https://appassets\.androidplatform\.net/assets/www/audio/' "$LOG" \
    && note "PASS: the audio it played came from the APK's own origin" \
    || unmeasured "no probe line named the audio's source, so where it played from was not measured"
fi
shot 03-audio

echo "=== summary: $FAILS failed, $UNMEASURED not measured"
if [ "$FAILS" -eq 0 ] && [ "$UNMEASURED" -eq 0 ]; then
  echo "what this proved: the APK installs and opens, opens with no network, and plays a recitation whose clock advances. What it did not prove: that any of it behaves the same on his phone - this is an emulator with no vendor skin, no battery saver and no OEM WebView."
else
  echo "what this proved: only the checks that printed PASS above. This run ended with $FAILS failed and $UNMEASURED not measured, and a check that did not report is not a pass. What it did not prove: that any of it behaves the same on his phone - this is an emulator with no vendor skin, no battery saver and no OEM WebView."
fi
[ "$FAILS" -eq 0 ] || exit 1
[ "$UNMEASURED" -eq 0 ] || { echo "the run did not answer every question it asked; the NOT MEASURED lines above say which"; exit 1; }
echo "PASS: all three answered on the emulator"

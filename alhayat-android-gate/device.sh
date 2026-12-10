#!/usr/bin/env bash
# The six things a person does with the Al-Hayat 2.5 APK, measured on an emulator: install it over
# the build that is on the phone already, open it cold, land in a room with no invite or key to
# type, see the whole screen with nothing under the bars, come back into the same room, and read
# the credit line with DATUM's name nowhere.
#
# Every verdict is PASS, FAIL or COULD-NOT-RUN, and it says what it read. COULD-NOT-RUN fails the
# run: a check that never ran is not a check that held.
#
# What this cannot say: an emulator has no vendor skin, no OEM WebView and no second real device.
# Check 5 is measured here as a reload on one device; a genuine second device is not something this
# script can produce, and it says so rather than implying it.
set -uo pipefail
PKG=${PKG:-com.datum.alhayat}
LOG=/tmp/alhayat-device.log
mkdir -p ev
FAILS=0; UNMEASURED=0
fail() { echo "FAIL: $1"; FAILS=$((FAILS+1)); }
unmeasured() { echo "COULD-NOT-RUN: $1"; UNMEASURED=$((UNMEASURED+1)); }
note() { echo "  $*"; }
shot() { adb exec-out screencap -p > "ev/$1.png" 2>/dev/null; note "shot ev/$1.png ($(stat -c%s "ev/$1.png" 2>/dev/null || echo 0) bytes)"; }
# The visible text, read from the accessibility tree. A dump that comes back empty is not a screen
# with no text: the caller has to be able to tell those apart, so this returns nothing and says so.
screen_text() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
  adb pull /sdcard/ui.xml "/tmp/$1.xml" >/dev/null 2>&1 || true
  [ -s "/tmp/$1.xml" ] || { echo ""; return; }
  grep -oE 'text="[^"]*"' "/tmp/$1.xml" | sed 's/^text="//; s/"$//' | grep -v '^$' || true
}
# A room's identity is the one thing two screenshots can be compared on. Text that is merely equal
# is not an identity: two screens that both fail to show a room name prove nothing about whether
# the room persisted, so the identity is looked for by shape and its absence is COULD-NOT-RUN.
room_identity() {
  printf '%s\n' "$1" | grep -inE '(غرفة|قاعة|room|class)[[:space:]]*[:#-]?[[:space:]]*[A-Za-z0-9\u0600-\u06FF_-]{2,}' || true
}

[ -n "${GITHUB_WORKSPACE:-}" ] || { echo "FAIL: GITHUB_WORKSPACE is not set, so there is no directory to look for the APKs in"; exit 1; }
APK=$(find "$GITHUB_WORKSPACE" -maxdepth 1 -name '*.apk' ! -name 'AlHayat-baseline.apk' | head -1)
BASE="$GITHUB_WORKSPACE/AlHayat-baseline.apk"
[ -n "$APK" ] || { echo "FAIL: no candidate APK to install in $GITHUB_WORKSPACE"; exit 1; }
note "candidate: $(basename "$APK"), $(stat -c%s "$APK") bytes, sha256 $(sha256sum "$APK" | cut -d' ' -f1)"
[ -s "$BASE" ] || { echo "FAIL: no baseline APK in $GITHUB_WORKSPACE, so 'install over the existing build' has no existing build to install over"; exit 1; }
note "baseline: $(stat -c%s "$BASE") bytes, sha256 $(sha256sum "$BASE" | cut -d' ' -f1)"
adb wait-for-device
adb shell settings put global window_animation_scale 0 >/dev/null 2>&1 || true
DISP=$(adb shell wm size 2>/dev/null | tr -d '\r' | head -1)
note "display: ${DISP:-the device did not report a size}"

# ---- 1. the existing build is on the phone, 2.5 goes over it, and the phone says what it is ----
echo "=== 1. install over the existing build, and read versionCode/versionName"
adb uninstall "$PKG" >/dev/null 2>&1 || true
OUT=$(adb install -r -t "$BASE" 2>&1 | tail -1); echo "  baseline install: $OUT"
case "$OUT" in *Success*) note "PASS: the baseline build installed" ;;
  *) fail "the baseline build did not install, so there is nothing for 2.5 to go over: $OUT" ;; esac
BV=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -m1 -oE 'versionCode=[0-9]+' | cut -d= -f2)
BN=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -m1 -oE 'versionName=[^ ]+' | cut -d= -f2)
note "before: versionCode=${BV:-none} versionName=${BN:-none}"
OUT=$(adb install -r -t "$APK" 2>&1 | tail -1); echo "  2.5 install: $OUT"
case "$OUT" in *Success*) note "PASS: 2.5 installed over the existing build without an uninstall" ;;
  *) fail "2.5 did not install over the existing build: $OUT" ;; esac
INSTALLED_SHA=$(sha256sum "$APK" | cut -d' ' -f1)
note "the bytes this run installed: $(stat -c%s "$APK") bytes sha256 $INSTALLED_SHA"
PKGD=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r')
VCODE=$(printf '%s\n' "$PKGD" | grep -m1 -oE 'versionCode=[0-9]+' | cut -d= -f2)
VNAME=$(printf '%s\n' "$PKGD" | grep -m1 -oE 'versionName=[^ ]+' | cut -d= -f2)
note "after: versionCode=${VCODE:-none} versionName=${VNAME:-none}"
if [ -z "$VCODE" ]; then
  fail "the device named no versionCode for $PKG, so what is installed is unknown"
elif [ -n "${EXPECT_VCODE:-}" ] && [ "$VCODE" != "$EXPECT_VCODE" ]; then
  fail "the installed build is versionCode $VCODE, not the $EXPECT_VCODE this pass was asked for"
elif [ -n "$BV" ] && [ "$VCODE" -le "$BV" ]; then
  fail "the installed build is versionCode $VCODE and the one it went over was $BV, so this was not an upgrade"
else
  note "PASS: the phone reports versionCode $VCODE versionName ${VNAME:-none}, installed over versionCode ${BV:-unknown} without an uninstall"
fi

# ---- 2. cold open, settle, screenshot the first screen -------------------------------------
echo "=== 2. cold open, settle, screenshot"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
FRONT=''
for i in $(seq 1 20); do
  FRONT=$(adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -m1 -E 'mResumedActivity|topResumedActivity')
  case "$FRONT" in *"$PKG"*) break ;; esac
  sleep 2
done
case "$FRONT" in
  *"$PKG"*) note "PASS: $PKG is the activity in front after a cold open" ;;
  *) fail "after a cold open the activity in front is not $PKG: ${FRONT:-the device named none}" ;;
esac
sleep "${SETTLE_SECONDS:-12}"
shot 01-first-screen
FIRST=$(screen_text first)
if [ -z "$FIRST" ]; then
  unmeasured "the first screen returned no readable text from the accessibility tree, so what it shows is not established by this dump (the screenshot is the evidence)"
else
  note "first screen text ($(printf '%s\n' "$FIRST" | grep -c .) line(s)):"
  printf '%s\n' "$FIRST" | head -20 | sed 's/^/    /'
fi

# ---- 3. straight into one room, with nothing to type ---------------------------------------
echo "=== 3. one room, no invite, key or signup"
PROMPTS='invite|invitation|room key|enter key|sign ?up|sign ?in|register|create account|دعوة|رمز الغرفة|أدخل الرمز|تسجيل جديد|إنشاء حساب'
if [ -z "$FIRST" ]; then
  unmeasured "no readable screen text, so whether the app asks for an invite, a key or a signup is not established"
else
  HITS=$(printf '%s\n' "$FIRST" | grep -inE "$PROMPTS" || true)
  if [ -n "$HITS" ]; then
    fail "the first screen asks for something before the room: $(printf '%s' "$HITS" | tr '\n' ' ')"
  else
    note "PASS: the first screen carries no invite, key, signup or sign-in prompt (searched $(printf '%s\n' "$FIRST" | grep -c .) line(s) for: $PROMPTS)"
  fi
  FIELDS=$(grep -c 'class="android.widget.EditText"' /tmp/first.xml 2>/dev/null || true)
  note "editable fields on the first screen: ${FIELDS:-0}"
  [ "${FIELDS:-0}" -gt 0 ] && fail "the first screen carries ${FIELDS} editable field(s), so the app is asking for input before the room"
fi

# ---- 4. the whole screen, nothing under the bars, no permission dialog ----------------------
echo "=== 4. full screen: nothing under the status or nav bar, no permission dialog"
WIN=$(adb shell dumpsys window windows 2>/dev/null | tr -d '\r')
PERM=$(printf '%s\n' "$WIN" | grep -iE 'permissioncontroller|grantpermissions|permission dialog' | head -3 || true)
if [ -n "$PERM" ]; then
  fail "a permission dialog is on screen: $(printf '%s' "$PERM" | tr '\n' ' ')"
else
  note "PASS: no permission dialog window is present"
fi
BOUNDS=$(printf '%s\n' "$WIN" | grep -A40 "$PKG" | grep -m1 -oE 'Frames: containing=[^ ]+' | sed 's/.*containing=//')
note "app window: ${BOUNDS:-the device named no frame for $PKG}"
if [ -n "$BOUNDS" ] && [ -n "$DISP" ]; then
  W=$(printf '%s' "$DISP" | sed -n 's/.* \([0-9]\+\)x\([0-9]\+\)$/\1/p'); H=$(printf '%s' "$DISP" | sed -n 's/.* \([0-9]\+\)x\([0-9]\+\)$/\2/p')
  note "display ${W}x${H}"
  case "$BOUNDS" in
    *"0,0][$W,$H"*) note "PASS: the app's frame is the whole display ($BOUNDS), so nothing is laid out under a reserved bar" ;;
    *) unmeasured "the app's frame is $BOUNDS on a ${W}x${H} display; whether the content sits under a painted bar is read from the screenshot, not from geometry" ;;
  esac
else
  unmeasured "the device named no frame for $PKG, so the app's extent is not established from geometry"
fi
shot 02-full-screen

# ---- 5. the room loads, and coming back lands in the same room -----------------------------
echo "=== 5. the room loads, and a reload lands in the same room"
ROOM1=$(screen_text room1)
ID1=$(room_identity "$ROOM1")
if [ -z "$ROOM1" ]; then
  unmeasured "no readable text after the room loaded, so the room's identity cannot be compared (screenshot attached)"
else
  note "room screen text ($(printf '%s\n' "$ROOM1" | grep -c .) line(s)):"
  printf '%s\n' "$ROOM1" | head -20 | sed 's/^/    /'
  shot 03-room
  if [ -z "$ID1" ]; then
    unmeasured "the room screen carries no readable room identity, so 'the same room' is not established by it - two screens that both fail to show a name are not the same room (screenshots 03 and 04 attached)"
  fi
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
  sleep "${SETTLE_SECONDS:-12}"
  shot 04-reopened
  ROOM2=$(screen_text room2)
  ID2=$(room_identity "$ROOM2")
  if [ -z "$ROOM2" ]; then
    unmeasured "the reopened app returned no readable text, so whether it came back to the same room is not established (screenshot 04 attached)"
  elif [ -z "$ID2" ]; then
    unmeasured "the reopened screen carries no readable room identity, so 'the same room' is not established by it (screenshot 04 attached)"
  elif [ "$ID1" = "$ID2" ]; then
    note "PASS: the reopened app names the same room: $(printf '%s' "$ID1" | tr '\n' ' ')"
  else
    fail "the reopened app names a different room: was $(printf '%s' "$ID1" | tr '\n' ' '), now $(printf '%s' "$ID2" | tr '\n' ' ')"
  fi
fi
unmeasured "a second physical device was not part of this run; the reload above is the only re-entry measured"

# ---- 6. the credit line on the screen, from two independent sources, and DATUM nowhere ------
echo "=== 6. credit line visible, DATUM's name absent - two sources, reported separately"
CREDIT='مرخص من وزارة العمل'
# Source A: the bytes the app ships. This says the string is in the app, not that a person sees it.
STRINGS_HIT=0; STRINGS_DATUM=0
if unzip -p "$APK" assets/app.html > /tmp/shipped.html 2>/dev/null && [ -s /tmp/shipped.html ]; then
  STRINGS_HIT=$(grep -cF "$CREDIT" /tmp/shipped.html || true)
  STRINGS_DATUM=$(grep -ciE 'datum|داتوم' /tmp/shipped.html || true)
  note "source A, the page inside the APK ($(stat -c%s /tmp/shipped.html) bytes): credit line $STRINGS_HIT occurrence(s), DATUM/داتوم $STRINGS_DATUM occurrence(s)"
else
  unmeasured "the APK's own assets/app.html could not be read, so the shipped strings are not established"
fi
# Source B: what is on the glass. OCR reads the screenshots, so a string that ships but never
# paints is caught here and does not borrow credit from source A.
OCR_CREDIT=0; OCR_DATUM=0; OCR_READ=0
if command -v tesseract >/dev/null 2>&1; then
  for f in ev/01-first-screen.png ev/03-room.png ev/04-reopened.png; do
    [ -s "$f" ] || continue
    if tesseract "$f" "/tmp/$(basename "$f" .png)" -l ara+eng >/dev/null 2>&1; then
      OCR_READ=$((OCR_READ+1))
      C=$(grep -cF "$CREDIT" "/tmp/$(basename "$f" .png).txt" || true)
      D=$(grep -ciE 'datum|داتوم' "/tmp/$(basename "$f" .png).txt" || true)
      note "source B, OCR of $f: credit line $C occurrence(s), DATUM/داتوم $D occurrence(s)"
      OCR_CREDIT=$((OCR_CREDIT+C)); OCR_DATUM=$((OCR_DATUM+D))
    fi
  done
  note "OCR read $OCR_READ screenshot(s)"
else
  unmeasured "tesseract is not on this runner, so what is painted on the screen was not read by a machine"
fi
if [ "$STRINGS_HIT" -gt 0 ] && [ "$OCR_CREDIT" -gt 0 ]; then
  note "PASS: the credit line '$CREDIT' is in the shipped page and was read off the screen"
elif [ "$OCR_CREDIT" -gt 0 ]; then
  fail "the credit line was read off the screen but is not in the shipped page, which is a contradiction worth looking at"
elif [ "$OCR_READ" -gt 0 ]; then
  fail "the credit line ships in the page ($STRINGS_HIT occurrence(s)) but OCR did not read it on any of the $OCR_READ screenshot(s): it is in the bytes and not on the screen"
fi
if [ "$STRINGS_DATUM" -gt 0 ] || [ "$OCR_DATUM" -gt 0 ]; then
  fail "DATUM's name appears: $STRINGS_DATUM occurrence(s) in the shipped page, $OCR_DATUM on the screens"
elif [ "$OCR_READ" -gt 0 ]; then
  note "PASS: neither DATUM nor داتوم appears in the shipped page or in the OCR of $OCR_READ screenshot(s)"
fi

echo "=== summary: $FAILS failing check(s), $UNMEASURED check(s) that could not run"
[ "$UNMEASURED" -gt 0 ] && echo "This run is NOT a pass: $UNMEASURED check(s) never measured."
[ "$FAILS" -gt 0 ] && echo "This run is NOT a pass: $FAILS check(s) failed."
[ "$FAILS" -eq 0 ] && [ "$UNMEASURED" -eq 0 ] && echo "PASS: all six checks ran and held."
[ "$FAILS" -eq 0 ] && [ "$UNMEASURED" -eq 0 ] || exit 3

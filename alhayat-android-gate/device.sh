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
# with no text: the caller has to be able to tell those apart, so this returns the dump's own size.
screen_text() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
  adb pull /sdcard/ui.xml "/tmp/$1.xml" >/dev/null 2>&1 || true
  [ -s "/tmp/$1.xml" ] || { echo ""; return; }
  grep -oE 'text="[^"]*"' "/tmp/$1.xml" | sed 's/^text="//; s/"$//' | grep -v '^$' | paste -sd'\n' -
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
BEFORE=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -m1 versionCode | sed 's/^ *//')
note "before: ${BEFORE:-the device named no versionCode}"
OUT=$(adb install -r -t "$APK" 2>&1 | tail -1); echo "  2.5 install: $OUT"
case "$OUT" in *Success*) note "PASS: 2.5 installed over the existing build without an uninstall" ;;
  *) fail "2.5 did not install over the existing build: $OUT" ;; esac
PKGD=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r')
VCODE=$(printf '%s\n' "$PKGD" | grep -m1 -oE 'versionCode=[0-9]+' | cut -d= -f2)
VNAME=$(printf '%s\n' "$PKGD" | grep -m1 -oE 'versionName=[^ ]+' | cut -d= -f2)
note "after: versionCode=${VCODE:-none} versionName=${VNAME:-none}"
if [ -z "$VCODE" ]; then
  fail "the device named no versionCode for $PKG, so what is installed is unknown"
elif [ -n "${EXPECT_VCODE:-}" ] && [ "$VCODE" = "$EXPECT_VCODE" ]; then
  note "PASS: the installed build is versionCode $VCODE, the one this pass was asked for"
elif [ -n "${EXPECT_VCODE:-}" ]; then
  fail "the installed build is versionCode $VCODE, not $EXPECT_VCODE"
else
  unmeasured "no expected versionCode was passed, so the installed build is reported and not judged"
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
  # An input field is the machine-readable form of the same question.
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
  adb pull /sdcard/ui.xml /tmp/ui3.xml >/dev/null 2>&1 || true
  FIELDS=$(grep -c 'class="android.widget.EditText"' /tmp/ui3.xml 2>/dev/null || echo 0)
  note "editable fields on the first screen: $FIELDS"
  [ "$FIELDS" -gt 0 ] && fail "the first screen carries $FIELDS editable field(s), so the app is asking for input before the room"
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
FULL=$(printf '%s\n' "$WIN" | grep -m1 -oE 'mCurrentFocus=[^ ]+')
note "focus: ${FULL:-none}"
# The bars are drawn by the system; if the app's frame covers the full display the content is not
# laid out under a bar that is still being reserved, and the screenshot shows whether a bar is
# painted over it. Both are reported; the geometry decides.
if [ -n "$BOUNDS" ] && [ -n "$DISP" ]; then
  W=$(printf '%s' "$DISP" | sed -n 's/.* \([0-9]\+\)x\([0-9]\+\)$/\1/p'); H=$(printf '%s' "$DISP" | sed -n 's/.* \([0-9]\+\)x\([0-9]\+\)$/\2/p')
  note "display ${W}x${H}"
  case "$BOUNDS" in
    *"0,0][$W,$H"*) note "PASS: the app's frame is the whole display ($BOUNDS), so nothing is laid out under a reserved bar" ;;
    *) note "the app's frame is $BOUNDS on a ${W}x${H} display; the screenshot decides whether a bar is painted over the content" ;;
  esac
fi
shot 02-full-screen

# ---- 5. the room loads, and coming back lands in the same room -----------------------------
echo "=== 5. the room loads, and a reload lands in the same room"
ROOM1=$(screen_text room1)
if [ -z "$ROOM1" ]; then
  unmeasured "no readable text after the room loaded, so the room's identity cannot be compared"
else
  note "room screen text ($(printf '%s\n' "$ROOM1" | grep -c .) line(s)):"
  printf '%s\n' "$ROOM1" | head -20 | sed 's/^/    /'
  shot 03-room
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
  sleep "${SETTLE_SECONDS:-12}"
  shot 04-reopened
  ROOM2=$(screen_text room2)
  if [ -z "$ROOM2" ]; then
    unmeasured "the reopened app returned no readable text, so whether it came back to the same room is not established"
  elif [ "$ROOM1" = "$ROOM2" ]; then
    note "PASS: the reopened app shows the same screen text as the room it was in ($(printf '%s\n' "$ROOM1" | grep -c .) identical line(s))"
  else
    note "the reopened screen differs from the room screen; both are printed and attached, and this check does not call the difference a failure on its own:"
    diff <(printf '%s\n' "$ROOM1") <(printf '%s\n' "$ROOM2") | head -20 | sed 's/^/    /'
    unmeasured "the room's identity is not readable from the screen in a form this gate can compare, so 'same room' is not established by it"
  fi
fi
unmeasured "a second physical device was not part of this run; the reload above is the only re-entry measured"

# ---- 6. the credit line is on the screen, and DATUM's name is nowhere ----------------------
echo "=== 6. credit line visible, DATUM's name absent"
ALL=$(printf '%s\n%s\n%s\n' "$FIRST" "$ROOM1" "${ROOM2:-}")
if printf '%s' "$ALL" | grep -qF 'مرخص من وزارة العمل'; then
  note "PASS: the credit line 'مرخص من وزارة العمل' is in the screen text"
elif [ -z "$ALL" ]; then
  unmeasured "no readable screen text, so the credit line's visibility is not established"
else
  fail "the credit line 'مرخص من وزارة العمل' is not in the screen text of the first screen or the room"
fi
if printf '%s' "$ALL" | grep -qiE 'datum|داتوم'; then
  fail "DATUM's name appears on the screen: $(printf '%s' "$ALL" | grep -inE 'datum|داتوم' | head -3 | tr '\n' ' ')"
elif [ -z "$ALL" ]; then
  unmeasured "no readable screen text, so the absence of DATUM's name is not established"
else
  note "PASS: neither DATUM nor داتوم appears in the screen text"
fi

echo "=== summary: $FAILS failing check(s), $UNMEASURED check(s) that could not run"
[ "$UNMEASURED" -gt 0 ] && echo "This run is NOT a pass: $UNMEASURED check(s) never measured."
[ "$FAILS" -gt 0 ] && echo "This run is NOT a pass: $FAILS check(s) failed."
[ "$FAILS" -eq 0 ] && [ "$UNMEASURED" -eq 0 ] && echo "PASS: all six checks ran and held."
[ "$FAILS" -eq 0 ] && [ "$UNMEASURED" -eq 0 ] || exit 3

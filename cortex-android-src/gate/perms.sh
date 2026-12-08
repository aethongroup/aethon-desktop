#!/usr/bin/env bash
# CORTEX permission gate: does Android's own sheet appear, and does the grant stick?
#
# The complaint this answers: opening the app showed the app's own message about permissions instead of
# Android's dialog. Two things can produce that - the page asks and the shell answers itself, or the page
# asks and the permission is not declared so the system refuses instantly with no dialog. This gate proves
# the outcome the user cares about: a tap on a permission row raises the system's permission controller,
# the grant is real, and nothing of the app's own is standing in for it.
#
# Every verdict is PASS, FAIL or NOT MEASURED, and NOT MEASURED fails the ship the same way FAIL does: a
# gate that could not get its evidence has not answered the question.
set -uo pipefail
mkdir -p ev
APK=$(ls CORTEX-*Android-*.apk 2>/dev/null | head -1)
PKG=com.aethon.omniverse
ACT=$PKG/.MainActivity
FAILS=0
UNMEASURED=0
fail() { echo "FAIL: $1"; FAILS=$((FAILS+1)); }
unmeasured() { echo "NOT MEASURED: $1"; UNMEASURED=$((UNMEASURED+1)); }
note() { echo "  $*"; }
shot() {
  local sz
  adb exec-out screencap -p > "ev/$1.png" 2>/dev/null
  sz=$(stat -c%s "ev/$1.png" 2>/dev/null || echo 0)
  echo "  shot ev/$1.png ($sz bytes)"
  if [ "$sz" -lt 1000 ]; then fail "the screencap for $1 came back empty ($sz bytes), so there is no photograph of that step"; fi
}
ui_dump() { # $1 = label; writes ev/ui-$1.xml, prints nothing
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml "ev/ui-$1.xml" >/dev/null 2>&1 || true
  echo "  ui dump: $(stat -c%s "ev/ui-$1.xml" 2>/dev/null || echo 0) bytes, $(grep -o 'text="' "ev/ui-$1.xml" 2>/dev/null | wc -l) text nodes"
}
# Tap the centre of the first node whose text or content-desc contains one of the given strings.
tap_by_text() { # $1 = dump file, rest = strings
  local f="$1"; shift
  python3 - "$f" "$@" <<'PY'
import re, sys
path, needles = sys.argv[1], [s.lower() for s in sys.argv[2:]]
try:
    xml = open(path, encoding='utf-8', errors='replace').read()
except OSError:
    sys.exit(2)
for node in re.findall(r'<node[^>]*>', xml):
    text = (re.search(r'text="([^"]*)"', node) or [None, ''])[1] or ''
    desc = (re.search(r'content-desc="([^"]*)"', node) or [None, ''])[1] or ''
    hay = (text + ' ' + desc).lower()
    if any(n in hay for n in needles):
        b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
        if not b:
            continue
        x1, y1, x2, y2 = map(int, b.groups())
        if x2 - x1 < 2 or y2 - y1 < 2:
            continue
        print((x1 + x2) // 2, (y1 + y2) // 2, text or desc)
        sys.exit(0)
sys.exit(1)
PY
}
# The device itself has to be awake and out of the way before anything is measured. Run 48012173656
# photographed the lock screen for both frames: the app was launched behind a keyguard that came back, and
# Android's "Viewing full screen" bubble was tapped at rather than prevented. This is the same recipe the
# Al-Mahdi gate has used on every run that worked, including the setting that stops the bubble appearing at
# all, plus an assertion that the keyguard is actually down.
device_ready() {
  adb shell svc power stayon true >/dev/null 2>&1 || true
  adb shell settings put system screen_off_timeout 1800000 >/dev/null 2>&1 || true
  adb shell settings put global stay_on_while_plugged_in 7 >/dev/null 2>&1 || true
  adb shell settings put secure immersive_mode_confirmations confirmed >/dev/null 2>&1 || true
  local i kg
  for i in 1 2 3 4 5; do
    adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
    adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
    adb shell input keyevent 82 >/dev/null 2>&1 || true
    sleep 2
    kg=$(adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -E 'mDreamingLockscreen|mShowingLockscreen|KeyguardShowing' | head -2 | tr '\n' ' ' || true)
    case "$kg" in
      *true*) sleep 2 ;;
      *) note "device awake, keyguard: ${kg:-not reported}"; return 0 ;;
    esac
  done
  fail "the keyguard is still up after five attempts ($kg), so nothing measured after this is the app"
}
clear_system_hint() {
  local i out
  for i in 1 2 3; do
    ui_dump hint
    if ! out=$(tap_by_text ev/ui-hint.xml "got it" "فهمت"); then return 0; fi
    set -- $out
    adb shell input tap "$1" "$2" >/dev/null 2>&1 || true
    note "cleared Android's own overlay ('$3')"
    sleep 1
  done
}
perm_granted() { # $1 = permission
  adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -A3 "android.permission.$1" | grep -q "granted=true"
}
system_sheet_up() {
  adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -qiE "GrantPermissionsActivity|com.google.android.permissioncontroller|com.android.permissioncontroller"
}
wait_page() { # the page's own JS proves the shell got to the web layer
  local i
  for i in $(seq 1 30); do
    if adb logcat -d 2>/dev/null | grep -q "console-gate probe"; then
      note "the page ran its own JS ($(( i * 2 ))s after launch)"
      return 0
    fi
    sleep 2
  done
  return 1
}

echo "=== the file"; ls -l "$APK" || { echo "FAIL: no CORTEX APK in the workspace"; exit 1; }
sha256sum "$APK"

echo "=== a fresh install, so no grant can be inherited"
adb uninstall "$PKG" >/dev/null 2>&1 || true
adb install -r "$APK" | tail -2
adb shell dumpsys package "$PKG" | tr -d '\r' | grep -E "versionCode|versionName" | head -2 | sed 's/^/  /'
device_ready
# Declared is a fact about the APK's manifest, so it is read from the APK, not from a dumpsys grep that
# said CAMERA was missing on an APK whose manifest carries it. The device's own view is printed beside it
# for the record.
echo "=== declared in the manifest"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
AAPT=$(ls "$SDK"/build-tools/*/aapt2 2>/dev/null | sort -V | tail -1)
DECLARED=""
if [ -n "${AAPT:-}" ]; then
  "$AAPT" dump permissions "$APK" 2>/dev/null | grep -o "android\.permission\.[A-Z_]*" | sort -u > ev/declared.txt || true
  DECLARED=$(tr '\n' ' ' < ev/declared.txt)
  echo "  the APK's manifest declares: $DECLARED"
else
  unmeasured "aapt2 was not on this runner, so the APK's own manifest was not read"
fi
adb shell dumpsys package "$PKG" > ev/dumpsys-package.txt 2>&1 || true
echo "  the device reports for this package:"
sed -n '/requested permissions/,/^$/p' ev/dumpsys-package.txt | head -20 | sed 's/^/    /'
for p in CAMERA ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION RECORD_AUDIO; do
  if grep -qx "android.permission.$p" ev/declared.txt 2>/dev/null; then
    note "$p is declared in the APK's manifest"
  elif [ -n "$DECLARED" ]; then
    fail "$p is not declared in the APK's manifest, so a request for it is refused with no dialog at all"
  fi
done

echo "=== cold start"; adb logcat -c
adb shell am start -W -n "$ACT" --ez aethon_console_probe true >/dev/null 2>&1
sleep 3; shot 01-open
if wait_page; then :; else fail "the page never ran its own JS within a minute, so nothing about permissions was tested"; fi
clear_system_hint
sleep 1; shot 02-page
FOCUS=$(adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 "mCurrentFocus" || true)
case "$FOCUS" in
  *"$PKG"*) note "the app is the focused window: $FOCUS" ;;
  *) fail "the app is not the focused window after the start, so what follows is not the app: $FOCUS" ;;
esac
if system_sheet_up; then
  fail "a system permission dialog was up before anything was tapped: the app is asking for permissions at open instead of when a feature needs them"
else
  note "no system permission dialog at open, as intended"
fi

echo "=== the app's own permission UI"
ui_dump open
ROWS=$(grep -o 'text="[^"]*"' ev/ui-open.xml 2>/dev/null | sed 's/text="//;s/"$//' | grep -iE "camera|microphone|location|الكاميرا|الميكروفون|الموقع" | head -6)
if [ -z "$ROWS" ]; then
  unmeasured "the accessibility tree exposed no permission row (camera, microphone, location in either language), so the sheet could not be raised by name. The dump is ev/ui-open.xml; the frames are ev/01-open.png and ev/02-page.png"
else
  echo "  rows on screen:"; printf '    %s\n' $ROWS
fi

for want in "CAMERA:camera الكاميرا" "ACCESS_FINE_LOCATION:location الموقع"; do
  perm="${want%%:*}"; words="${want#*:}"
  echo "=== $perm"
  if [ -z "$ROWS" ]; then
    unmeasured "$perm was not driven: no row was found to tap"
    continue
  fi
  ui_dump "before-$perm"
  # shellcheck disable=SC2086
  if ! out=$(tap_by_text "ev/ui-before-$perm.xml" $words); then
    unmeasured "$perm was not driven: no node matching '$words' in ev/ui-before-$perm.xml"
    continue
  fi
  note "tapping '$out'"
  set -- $out; adb shell input tap "$1" "$2"
  sleep 3; shot "03-$perm-after-tap"
  if system_sheet_up; then
    note "the system permission controller is up, so this is Android's own sheet"
  else
    fail "tapping the $perm row raised no system permission sheet: the app is still answering the request itself"
    continue
  fi
  ui_dump "sheet-$perm"
  # shellcheck disable=SC2086
  if allow=$(tap_by_text "ev/ui-sheet-$perm.xml" "allow" "while using" "only this time" "السماح" "أثناء"); then
    set -- $allow; adb shell input tap "$1" "$2"
    sleep 3; shot "04-$perm-after-allow"
  else
    fail "the system sheet for $perm had no Allow button in its tree (ev/ui-sheet-$perm.xml)"
    continue
  fi
  if perm_granted "$perm"; then
    note "$perm is granted in the installed package"
  else
    fail "$perm is still not granted after Allow, so the dialog and the state disagree"
  fi
  if system_sheet_up; then fail "a permission dialog is still up after Allow"; fi
done

echo "=== what the app logged"
adb logcat -d > ev/logcat.txt 2>/dev/null
if grep -qE "FATAL EXCEPTION|ANR in $PKG" ev/logcat.txt; then
  grep -nE "FATAL EXCEPTION|ANR in $PKG" ev/logcat.txt | head -5 | sed 's/^/  /'
  fail "the log carries a crash or an ANR"
else
  note "no crash and no ANR in $(wc -l < ev/logcat.txt) lines"
fi

echo "=== summary"
echo "  failures: $FAILS, not measured: $UNMEASURED, frames: $(ls ev/*.png 2>/dev/null | wc -l)"
if [ "$FAILS" -gt 0 ]; then echo "RESULT: $FAILS check(s) failed"; exit 1; fi
if [ "$UNMEASURED" -gt 0 ]; then echo "RESULT: NOT MEASURED - $UNMEASURED check(s) could not get their evidence"; exit 1; fi
echo "RESULT: all checks passed"

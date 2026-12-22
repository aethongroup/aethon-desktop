#!/usr/bin/env bash
# What a person sees after a scroll, as pictures rather than as a count.
#
# Run 48775637939's story loop looked ten times and reported "no story card on the glass", going from 125
# text nodes on the first look to 1 on every look after it. A text-node count cannot say whether the screen
# went blank, scrolled into a sparse area, or is drawing something the counter cannot see. This takes the
# picture instead, and records what the window manager said was focused at each of those three moments so
# "the app never came to the front" is a named state with evidence rather than a verdict.
#
# It judges nothing: it takes pictures and writes them out, and a person reads them.
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of adb without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was proved here"; exit 3; }
mkdir -p ev

NOTOURS=0
shot() {
  adb exec-out screencap -p > "ev/$1.png" || echo "NOTE: the screenshot $1 failed"
  # Every frame is checked against the window manager at the moment it is taken. A frame whose focus
  # line is not this package is kept and named as not Nur's, and the run fails: the pictures are still
  # useful evidence about what happened, but none of them is evidence about the app.
  local fg
  fg=$(adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r')
  case "$fg" in
    *"com.aethon.nur/"*) ;;
    *) NOTOURS=$((NOTOURS+1)); echo "NOT NUR'S: $1 was taken with '${fg:-unread}' in front" ;;
  esac
  {
    echo "=== $1"
    adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus|mFocusedApp" | head -2 \
      || echo "NOTE: the window manager would not say what was focused"
    echo -n "text nodes on the screen: "
    adb shell uiautomator dump /sdcard/w.xml >/dev/null 2>&1 \
      && adb shell cat /sdcard/w.xml 2>/dev/null | grep -o 'text="[^"]*"' | grep -vc 'text=""' \
      || echo "(the dump could not be read)"
  } >> ev/focus.txt
}

# Run 48786113667 reported success and photographed the launcher three times: this workflow downloaded
# the APK and then screenshotted whatever was on the glass, so the frames it kept were of the home screen
# and its focus record said so at every moment. A green that photographs the launcher and calls it Nur is
# worse than no workflow, because it will be believed. So: install it, open it, and refuse to call a frame
# Nur's when the window manager says it is not.
PKG=com.aethon.nur
APK=$(find "${GITHUB_WORKSPACE:-.}" -maxdepth 1 -name '*.apk' | head -1)
[ -n "$APK" ] || { echo "FAIL: no APK in the workspace, so nothing was opened and no frame here is Nur's"; exit 1; }
echo "--- installing $(basename "$APK") ($(stat -c%s "$APK") bytes)"
adb install -r -t "$APK" 2>&1 | tail -2
adb shell am start -n "$PKG/.MainActivity" --ez webdebug true >/dev/null 2>&1 || true
waited=0
while [ "$waited" -lt 40 ]; do
  if adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | grep -qF "$PKG/"; then break; fi
  sleep 2; waited=$((waited+2))
done
FRONT=$(adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r')
case "$FRONT" in
  *"$PKG/"*) echo "--- in front after ${waited}s: $FRONT" ;;
  *) echo "FAIL: the app is not in front after ${waited}s - the focused window is '${FRONT:-unread}'. No frame taken from here is a frame of Nur, so this run takes none."; exit 1 ;;
esac
sleep 3

shot 00-home
# One swipe up the screen, the way a person scrolls: from two thirds down to one third.
adb shell input swipe 540 1500 540 700 250 || echo "NOTE: the first swipe did not register"
sleep 3
shot 01-after-one-scroll
adb shell input swipe 540 1500 540 700 250 || echo "NOTE: the second swipe did not register"
sleep 3
shot 02-after-two-scrolls
ls -l ev
if [ "$NOTOURS" -gt 0 ]; then
  echo "FAIL: $NOTOURS of the frames above were taken with another window in front, so they are not frames of Nur."
  exit 1
fi
echo "PASS: every frame above was taken with $PKG in front"

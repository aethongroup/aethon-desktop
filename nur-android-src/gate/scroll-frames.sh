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
mkdir -p ev

shot() {
  adb exec-out screencap -p > "ev/$1.png" || echo "NOTE: the screenshot $1 failed"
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

shot 00-home
# One swipe up the screen, the way a person scrolls: from two thirds down to one third.
adb shell input swipe 540 1500 540 700 250 || echo "NOTE: the first swipe did not register"
sleep 3
shot 01-after-one-scroll
adb shell input swipe 540 1500 540 700 250 || echo "NOTE: the second swipe did not register"
sleep 3
shot 02-after-two-scrolls
ls -l ev

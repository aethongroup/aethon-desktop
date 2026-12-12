#!/usr/bin/env bash
# Twenty candidate looks, photographed from one build.
#
# The app is a WebView over its own page, and every look is a numbered palette in themes.css over the
# same variables - so a look is chosen with ?style=NN on the page's address rather than by building
# twenty APKs. The activity carries that address from an intent extra (see MainActivity.intentStyle),
# which is inert when the extra is absent: this changes nothing about the app's own look.
#
# usage: EV=/abs/path bash ferry/tools/release/style-shots.sh
set -u
EV=${EV:-$PWD/ev}
PKG=app.ferry
STYLES="01 02 03 04 05 06 07 08 09 10 11 12 13 14 15 16 17 18 19 20"
mkdir -p "$EV"

say() { echo "$*"; }
shot() { adb shell screencap -p /sdcard/_shot.png >/dev/null 2>&1; adb pull /sdcard/_shot.png "$EV/$1.png" >/dev/null 2>&1; }

for n in $STYLES; do
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  sleep 1
  adb logcat -c >/dev/null 2>&1 || true
  adb shell am start -W -n "$PKG/.MainActivity" -e style "$n" > "$EV/start-$n.txt" 2>&1 || true
  ok=0
  for i in $(seq 1 40); do
    if adb logcat -d 2>/dev/null | grep -q "page finished"; then ok=1; break; fi
    sleep 1
  done
  # the page has to be the one with this style on it: the address it loaded says so
  url=$(adb logcat -d 2>/dev/null | sed -n 's/.*loading \(http[^ ]*\).*/\1/p' | tail -1)
  case "$url" in *"?style=$n") ;; *) say "STYLE $n: the app loaded '$url', which does not carry style=$n";; esac
  sleep 3
  shot "style-$n"
  say "style $n: page_finished=$ok url=$url"
done
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
ls -la "$EV" | tail -5

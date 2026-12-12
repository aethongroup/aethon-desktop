#!/usr/bin/env bash
# Three candidate HOME screens, each at 390 and 1440 wide, light and dark, English and Arabic.
#
# The page is the product, so a home is judged on the real app: one build, the activity started with a
# query string that asks for that home, that mode, that language, and a demo minute of content because
# the engine keeps no history and no device list yet.
#
# Widths are real CSS pixels: 390 at density 420 (a phone), 1440 at density 160 (a desktop window).
set -u
EV=${EV:-$PWD/ev}
PKG=app.ferry
mkdir -p "$EV"

set_size() { # <css-width> <css-height> <density>
  adb shell wm size "${1}x${2}" >/dev/null 2>&1
  adb shell wm density "$3" >/dev/null 2>&1
  sleep 2
}

shoot() { # <file> <params>
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  sleep 1
  adb logcat -c >/dev/null 2>&1 || true
  adb shell am start -W -n "$PKG/.MainActivity" -e params "$2" > "$EV/start-$1.txt" 2>&1 || true
  for i in $(seq 1 40); do adb logcat -d 2>/dev/null | grep -q "page finished" && break; sleep 1; done
  sleep 9
  adb shell screencap -p /sdcard/_h.png >/dev/null 2>&1
  adb pull /sdcard/_h.png "$EV/$1.png" >/dev/null 2>&1
  url=$(adb logcat -d 2>/dev/null | sed -n 's/.*loading \(http[^ ]*\).*/\1/p' | tail -1)
  marked=$(adb logcat -d 2>/dev/null | grep -o 'MARK {.*}' | tail -1 | sed 's/^MARK //' | jq -r 'if .home then "home=\(.home) demo=\(.demo)" else "" end' 2>/dev/null)
  echo "$1: url=$url page=$marked"
  case "$url" in *"home=${1:5:1}"*) ;; *) echo "FAIL: $1 loaded '$url'";; esac
}

# phone: 390 CSS px wide
set_size 1024 1780 420
for h in A B C; do
  for m in light dark; do
    for l in en ar; do
      shoot "home-$h-390-$m-$l" "home=$h&mode=$m&lang=$l&demo=1"
    done
  done
done

# desktop window: 1440 CSS px wide
set_size 1440 900 160
for h in A B C; do
  for m in light dark; do
    for l in en ar; do
      shoot "home-$h-1440-$m-$l" "home=$h&mode=$m&lang=$l&demo=1"
    done
  done
done
adb shell wm size reset >/dev/null 2>&1 || true
adb shell wm density reset >/dev/null 2>&1 || true
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
ls "$EV"/*.png | wc -l

#!/usr/bin/env bash
# Contract 13's own fixture: the app owns the display and neither bar is visible.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
bad=0; cases=0
st_case() { # <want> <description> <frame> <display> <status> <nav>
  local want=$1 desc=$2 frame=$3 disp=$4 st=$5 nav=$6 got out
  cases=$((cases + 1))
  out=$(python3 "$HERE/fullscreen-verdict.py" "$frame" "$disp" "$st" "$nav" 2>&1); got=$?
  if [ "$got" = "$want" ]; then echo "PASS: $desc ($out)"
  else echo "FAIL: $desc answered $got, wanted $want - $out"; bad=$((bad + 1)); fi
}

st_case 0 "the app's window is the whole display and neither bar is visible" \
  '[0,0][1080,1920]' '1080x1920' false false
# the strip: a window shorter than the display
st_case 1 "a window shorter than the display names the strip that is taking the space" \
  '[0,0][1080,1854]' '1080x1920' false false
st_case 1 "a status bar visible while the app is in front is not fullscreen" \
  '[0,0][1080,1920]' '1080x1920' true false
st_case 1 "a navigation bar visible while the app is in front is not fullscreen" \
  '[0,0][1080,1920]' '1080x1920' false true
st_case 3 "a device that reports a bar as unread is not measured, not passed" \
  '[0,0][1080,1920]' '1080x1920' unread false
st_case 3 "no frame from the window manager is not measured, not passed" \
  '' '1080x1920' false false
st_case 3 "a frame that is not a rectangle is not measured" \
  'Window{abc}' '1080x1920' false false

if [ "$bad" -ne 0 ]; then echo "FAIL: $bad of $cases case(s)"; exit 1; fi
echo "self-test: $cases cases, each one refusing the shape it was bought with"

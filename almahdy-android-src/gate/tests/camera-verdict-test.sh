#!/bin/sh
# The camera row's verdict, planted both ways.
#
#   arrived      the callback came back                       -> pass
#   not-pressed  no tap reaches this WebView                  -> could-not-measure, never a red
#   absent       taps work, no callback inside the window     -> red
# Run 50821084375 marked this row FAIL while its own control row said no tap reached the WebView, and run
# 50815266704 declared the callback absent 22 s before it arrived (172 s against a 150 s window).
set -u
G=${1:-almahdy-android-src/gate/camera-verdict.py}
T=$(mktemp -d); FAIL=0
printf '%s\n' '12-21 14:01:12.682 I ALMAHDY : camera=launch authority=x uri=y' > "$T/launch.txt"
printf '%s\n' '12-21 14:01:12.682 I ALMAHDY : camera=launch authority=x uri=y
12-21 14:04:04.462 I ALMAHDY : camera=result ok uri=content://x/fileprovider/cache/camera/photo-1.jpg' > "$T/result.txt"
check(){ name=$1; want=$2; file=$3; tap=$4; say=$5
  out=$(python3 "$G" --log "$T/$file" --window 150 --waited 150 --tap "$tap" 2>&1); code=$?
  if [ "$code" = "$want" ] && printf '%s' "$out" | grep -q "$say"; then echo "ok   $name"
  else echo "FAIL $name (exit $code, wanted $want)"; printf '%s\n' "$out" | sed 's/^/       /'; FAIL=1; fi; }
check "a callback in the log is a pass"                  0 result.txt ok  "^arrived"
check "no taps means nothing is judged"                  3 launch.txt no  "not-pressed"
check "taps working and nothing back is a red"           1 launch.txt ok  "^absent"
check "an unmeasured tap is not a red either"            3 launch.txt unknown "not-pressed"
[ "$FAIL" = 0 ] && echo "CAMERA VERDICT OK: all 4 cases passed" || { echo "CAMERA VERDICT FAILED"; exit 1; }

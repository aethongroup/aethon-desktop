#!/bin/sh
# The opening row's refused branch, planted both ways.
#
#   dropped  the page dropped its own mark and said why (run 50838216243: at=1131 reason=wrapper-visual-state)
#   absent   no mark line and no drop line
# Both are could-not-measure, and the row must name which one it met rather than saying "a build without the marker
# cannot answer this row" - the marker is in the build.
set -u
G=${1:-almahdy-android-src/gate/opening-refused.py}
T=$(mktemp -d); FAIL=0
printf '%s\n' '12-21 15:56:29.528 13031 13126 I ALMAHDY : probe=openmark dropped at=1131 reason=wrapper-visual-state since_write=351 since_paint=344 delay=0' > "$T/dropped.txt"
printf '%s\n' '12-21 15:52:05.764 6730 6730 I ALMAHDY : firstframe ms=105 bg=#12161b' > "$T/absent.txt"
check(){ name=$1; file=$2; say=$3
  out=$(python3 "$G" "$T/$file" 2>&1); code=$?
  if [ "$code" = "3" ] && printf '%s' "$out" | grep -q "$say"; then echo "ok   $name"
  else echo "FAIL $name (exit $code)"; printf '%s\n' "$out" | sed 's/^/       /'; FAIL=1; fi; }
check "a dropped mark names when and why" dropped.txt "^dropped 1131 wrapper-visual-state"
check "a launch with no marker reads absent" absent.txt "^absent"
[ "$FAIL" = 0 ] && echo "OPENING REFUSED OK: all 2 cases passed" || { echo "OPENING REFUSED FAILED"; exit 1; }

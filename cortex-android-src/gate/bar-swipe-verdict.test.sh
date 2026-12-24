#!/usr/bin/env bash
# Contract 14's own fixture: the bar comes back on a swipe, or the gesture was not measured.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
bad=0; cases=0
st_case() { # <want> <description> <bar> <samples...>
  local want=$1 desc=$2 bar=$3; shift 3
  local got out; cases=$((cases + 1))
  out=$(python3 "$HERE/bar-swipe-verdict.py" "$bar" "$@" 2>&1); got=$?
  if [ "$got" = "$want" ]; then echo "PASS: $desc ($out)"
  else echo "FAIL: $desc answered $got, wanted $want - $out"; bad=$((bad + 1)); fi
}
st_case 0 "a bar that appears at any sample came back"        NavigationBar false false true false
st_case 1 "a bar that never appears is the defect"            NavigationBar false false false false
st_case 3 "no bar window at all is not measured, not passed"  NavigationBar absent absent
st_case 3 "an unreadable bar is not measured"                 NavigationBar unread unread
st_case 3 "a value the gate cannot read is not measured"      NavigationBar weird
if [ "$bad" -ne 0 ]; then echo "FAIL: $bad of $cases case(s)"; exit 1; fi
echo "self-test: $cases cases, each one refusing the shape it was bought with"

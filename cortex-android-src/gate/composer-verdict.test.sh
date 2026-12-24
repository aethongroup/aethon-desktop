#!/usr/bin/env bash
# Contract 15's own fixture: the composer is above the keyboard at 360, or the case is not measured.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
bad=0; cases=0
st_case() { # <want> <description> <top> <bottom> <keyboard-top>
  local want=$1 desc=$2 t=$3 b=$4 k=$5 got out
  cases=$((cases + 1))
  out=$(python3 "$HERE/composer-verdict.py" "$t" "$b" "$k" 2>&1); got=$?
  if [ "$got" = "$want" ]; then echo "PASS: $desc ($out)"
  else echo "FAIL: $desc answered $got, wanted $want - $out"; bad=$((bad + 1)); fi
}
st_case 0 "a field entirely above the keyboard passes"                    1200 1380 1420
st_case 1 "a field running under the keyboard is the defect"              1200 1460 1420
st_case 3 "no keyboard top reported is not measured, not passed"          1200 1380 ''
st_case 3 "no focused field in the dump is not measured, not passed"      ''   ''   1420
if [ "$bad" -ne 0 ]; then echo "FAIL: $bad of $cases case(s)"; exit 1; fi
echo "self-test: $cases cases, each one refusing the shape it was bought with"

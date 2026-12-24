#!/usr/bin/env bash
# Contract 8's own fixture: declared, undeclared, and a list that was never read.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
bad=0; cases=0
st_case() { # <want> <description> <file> <perms...>
  local want=$1 desc=$2 f=$3; shift 3
  local got out; cases=$((cases + 1))
  out=$(python3 "$HERE/declared-verdict.py" "$f" "$@" 2>&1); got=$?
  if [ "$got" = "$want" ]; then echo "PASS: $desc ($(printf '%s' "$out" | head -1))"
  else echo "FAIL: $desc answered $got, wanted $want - $(printf '%s' "$out" | head -1)"; bad=$((bad + 1)); fi
}
printf 'android.permission.CAMERA\nandroid.permission.ACCESS_FINE_LOCATION\n' > "$T/both.txt"
printf 'android.permission.CAMERA\n' > "$T/camera-only.txt"
: > "$T/empty.txt"

st_case 0 "every permission the gate asks about is in the manifest" "$T/both.txt" CAMERA ACCESS_FINE_LOCATION
st_case 1 "a permission the manifest does not carry is refused, by name" "$T/camera-only.txt" CAMERA ACCESS_FINE_LOCATION
st_case 3 "an empty list is unmeasured, not 'undeclared'" "$T/empty.txt" CAMERA
st_case 3 "a list that was never written is unmeasured" "$T/missing.txt" CAMERA
if [ "$bad" -ne 0 ]; then echo "FAIL: $bad of $cases case(s)"; exit 1; fi
echo "self-test: $cases cases, each one refusing the shape it was bought with"

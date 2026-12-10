#!/usr/bin/env bash
# The convention has to be one source of bytes, and that has to be proved rather than asserted.
#
# Three checks:
#   1. shell and python read the same three numbers from codes.json;
#   2. a planted wrong number moves BOTH readers - the proof that neither has its own copy;
#   3. codes.json absent makes both readers stop non-zero naming it, instead of defaulting to a code.
#
# usage: bash tools/gate/verdict-test.sh
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
rc=0

shell_codes() {  # <dir holding codes.json> -> "pass fail could_not_run"
  ( . "$1/verdict.sh" >/dev/null 2>&1 || exit 1; printf '%s %s %s' "$GATE_PASS" "$GATE_FAIL" "$GATE_COULD_NOT_RUN" )
}
py_codes() {  # <dir holding codes.json> -> "pass fail could_not_run"
  ( cd "$1" && python3 -c 'import verdict; print(verdict.PASS, verdict.FAIL, verdict.COULD_NOT_RUN)' 2>/dev/null )
}

echo "--- 1. both readers agree with the file"
want=$(python3 -c 'import json;d=json.load(open("'"$HERE"'/codes.json"));print(d["pass"],d["fail"],d["could_not_run"])')
got_sh=$(shell_codes "$HERE")
got_py=$(py_codes "$HERE")
echo "    codes.json says: $want"
echo "    shell reads:     ${got_sh:-<nothing>}"
echo "    python reads:    ${got_py:-<nothing>}"
if [ "$got_sh" = "$want" ] && [ "$got_py" = "$want" ]; then
  echo "PASS: both readers take their numbers from the file"
else
  echo "FAIL: a reader disagrees with codes.json"
  rc=1
fi

echo "--- 2. a planted wrong number moves both readers"
cp "$HERE/verdict.sh" "$HERE/verdict.py" "$TMP/"
sed 's/"could_not_run": 3/"could_not_run": 7/' "$HERE/codes.json" > "$TMP/codes.json"
planted_sh=$(shell_codes "$TMP")
planted_py=$(py_codes "$TMP")
echo "    planted codes.json says: $(python3 -c 'import json;d=json.load(open("'"$TMP"'/codes.json"));print(d["pass"],d["fail"],d["could_not_run"])')"
echo "    shell reads:             ${planted_sh:-<nothing>}"
echo "    python reads:            ${planted_py:-<nothing>}"
if [ "${planted_sh##* }" = 7 ] && [ "${planted_py##* }" = 7 ]; then
  echo "PASS: both readers followed the file to the planted number, so neither has its own copy"
else
  echo "FAIL: a reader did not follow the planted number - one of them is deriving the codes itself"
  rc=1
fi

echo "--- 3. codes.json absent stops both readers, naming the file"
cp "$HERE/verdict.sh" "$HERE/verdict.py" "$TMP/"
rm -f "$TMP/codes.json"
out_sh=$( ( . "$TMP/verdict.sh" ) 2>&1 ); code_sh=$?
out_py=$( ( cd "$TMP" && python3 -c 'import verdict' ) 2>&1 ); code_py=$?
echo "    shell exit $code_sh: $(printf '%s' "$out_sh" | head -1)"
echo "    python exit $code_py: $(printf '%s' "$out_py" | tail -1)"
if [ "$code_sh" != 0 ] && [ "$code_py" != 0 ] \
   && printf '%s' "$out_sh" | grep -q 'codes.json' && printf '%s' "$out_py" | grep -q 'codes.json'; then
  echo "PASS: with no codes.json both readers stop non-zero and name the file, instead of defaulting"
else
  echo "FAIL: a reader ran without the convention - absence has to fail loudly"
  rc=1
fi

[ "$rc" = 0 ] && echo "DONE: the convention is one source of bytes, and absence fails loudly" || echo "FAILED"
exit "$rc"

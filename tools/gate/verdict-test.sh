#!/usr/bin/env bash
# The convention has to be one source of bytes, and that has to be proved rather than asserted.
#
# Six checks:
#   1. shell and python read the same three numbers from codes.json;
#   2. a planted wrong number moves BOTH readers - the proof that neither has its own copy;
#   3. codes.json absent makes both readers stop non-zero naming it, instead of defaulting to a code;
#   4. both readers take the four ROW STATES from the same file;
#   5. a planted wrong row state stops both readers rather than leaving a gate to invent one;
#   6. the rule that keeps not-applicable honest, run rather than asserted: every row N/A exits
#      could-not-run (3), a mix exits 0 only when at least one row measured and passed, and a failed
#      row is a 1 whatever else the run has.
#
# usage: bash tools/gate/verdict-test.sh
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
rc=0
# Every PASS below is a case that ran. The counter is incremented where the case executes, and the total is
# printed and compared with the declaration, so the number is checked by the run rather than believed.
# The helper is named st_case, which is the spelling the fixture-coverage lint reads as a case site - it
# counted this file as 16 refusals with 0 cases when the helper was called pass, so the cases existed and
# were invisible, which is the same blindness-as-absence this file was written to remove one layer up.
CASES_DECLARED=10
cases=0
st_case() { cases=$((cases + 1)); echo "PASS: $*"; }

shell_codes() {  # <dir holding codes.json> -> "pass fail could_not_run not_applicable"
  ( . "$1/verdict.sh" >/dev/null 2>&1 || exit 1; printf '%s %s %s %s' "$GATE_PASS" "$GATE_FAIL" "$GATE_COULD_NOT_RUN" "$GATE_NOT_APPLICABLE" )
}
py_codes() {  # <dir holding codes.json> -> "pass fail could_not_run not_applicable"
  ( cd "$1" && python3 -c 'import verdict; print(verdict.PASS, verdict.FAIL, verdict.COULD_NOT_RUN, verdict.GATE_NOT_APPLICABLE)' 2>/dev/null )
}

echo "--- 1. both readers agree with the file"
want=$(python3 -c 'import json;d=json.load(open("'"$HERE"'/codes.json"));print(d["pass"],d["fail"],d["could_not_run"],d["not_applicable"])')
got_sh=$(shell_codes "$HERE")
got_py=$(py_codes "$HERE")
echo "    codes.json says: $want"
echo "    shell reads:     ${got_sh:-<nothing>}"
echo "    python reads:    ${got_py:-<nothing>}"
if [ "$got_sh" = "$want" ] && [ "$got_py" = "$want" ]; then
  st_case "both readers take their numbers from the file"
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
if [ "$(printf '%s' "$planted_sh" | cut -d' ' -f3)" = 7 ] && [ "$(printf '%s' "$planted_py" | cut -d' ' -f3)" = 7 ]; then
  st_case "both readers followed the file to the planted number, so neither has its own copy"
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
  st_case "with no codes.json both readers stop non-zero and name the file, instead of defaulting"
else
  echo "FAIL: a reader ran without the convention - absence has to fail loudly"
  rc=1
fi

echo "--- 4. both readers take the four row states from the same file"
want_states=$(python3 -c 'import json;d=json.load(open("'"$HERE"'/codes.json"))["row_states"];print(d["pass"],d["fail"],d["could_not_run"],d["not_applicable"])')
got_states_sh=$( ( . "$HERE/verdict.sh" >/dev/null 2>&1 || exit 1; printf '%s %s %s %s' "$GATE_ROW_PASS" "$GATE_ROW_FAIL" "$GATE_ROW_COULD_NOT_RUN" "$GATE_ROW_NOT_APPLICABLE" ) )
got_states_py=$( cd "$HERE" && python3 -c 'import verdict;print(verdict.ROW_PASS, verdict.ROW_FAIL, verdict.ROW_COULD_NOT_RUN, verdict.NOT_APPLICABLE)' 2>/dev/null )
echo "    codes.json row_states: $want_states"
echo "    shell reads:           ${got_states_sh:-<nothing>}"
echo "    python reads:          ${got_states_py:-<nothing>}"
if [ "$got_states_sh" = "$want_states" ] && [ "$got_states_py" = "$want_states" ]; then
  st_case "the row vocabulary lives with the exit codes and both readers take it from there"
else
  echo "FAIL: a reader disagrees with codes.json about the row states"
  rc=1
fi

echo "--- 5. a planted wrong row state stops both readers"
cp "$HERE/verdict.sh" "$HERE/verdict.py" "$TMP/"
sed 's|"not_applicable": "not-applicable"|"not_applicable": "n/a"|' "$HERE/codes.json" > "$TMP/codes.json"
planted_state_sh=$( ( . "$TMP/verdict.sh" >/dev/null 2>&1; printf '%s' "$GATE_ROW_NOT_APPLICABLE" ) )
planted_state_py=$( cd "$TMP" && python3 -c 'import verdict;print(verdict.NOT_APPLICABLE)' 2>/dev/null )
echo "    shell reads:  ${planted_state_sh:-<nothing>}"
echo "    python reads: ${planted_state_py:-<nothing>}"
if [ "$planted_state_sh" = "n/a" ] && [ "$planted_state_py" = "n/a" ]; then
  st_case "both readers followed the file to the planted state, so neither invents the vocabulary"
else
  echo "FAIL: a reader did not follow the planted row state"
  rc=1
fi
# A vocabulary that is absent is a failure, not a blank: a gate with no state names cannot describe a row.
sed 's|"row_states": {|"row_states_removed": {|' "$HERE/codes.json" > "$TMP/codes.json"
out_absent_sh=$( ( . "$TMP/verdict.sh" ) 2>&1 ); code_absent_sh=$?
out_absent_py=$( cd "$TMP" && python3 -c 'import verdict' 2>&1 ); code_absent_py=$?
echo "    with no row_states: shell exit $code_absent_sh, python exit $code_absent_py"
if [ "$code_absent_sh" != 0 ] && [ "$code_absent_py" != 0 ]; then
  st_case "with no row vocabulary both readers stop non-zero instead of running with a made-up one"
else
  echo "FAIL: a reader ran without the row vocabulary - absence has to fail loudly"
  rc=1
fi

echo "--- 6. the rows decide the run: every N/A measures nothing, a mix passes only on a measured row"
cp "$HERE/verdict.sh" "$HERE/verdict.py" "$HERE/codes.json" "$TMP/"
run_rows_sh() {  # <body>; its exit status is the run's verdict
  ( set -euo pipefail; . "$TMP/verdict.sh" >/dev/null 2>&1; eval "$1" >/dev/null 2>&1; gate_rows_finish >/dev/null 2>&1 )
}
run_rows_py() {  # <body>; its exit status is the same run's verdict, through the python reader
  ( cd "$TMP" && python3 -c '
import verdict as v
r = v.Rows(out=open("/dev/null", "w"))
'"$1"'
r.finish()' >/dev/null 2>&1 )
}
planted=0
check_rows() {  # <label> <shell body> <python body> <expected>
  local label=$1 sbody=$2 pbody=$3 want=$4 got_sh got_py
  run_rows_sh "$sbody"; got_sh=$?
  run_rows_py "$pbody"; got_py=$?
  echo "    $label: shell $got_sh, python $got_py, expected $want"
  if [ "$got_sh" = "$want" ] && [ "$got_py" = "$want" ]; then planted=$((planted+1)); else rc=1; fi
}
check_rows "every row not-applicable" \
  'gate_row "$GATE_ROW_NOT_APPLICABLE" "cover: below API 31 only"; gate_row "$GATE_ROW_NOT_APPLICABLE" "inset: tablet only"' \
  'r.row(v.NOT_APPLICABLE, "cover: below API 31 only"); r.row(v.NOT_APPLICABLE, "inset: tablet only")' \
  3
check_rows "no rows at all" \
  ':' \
  'pass' \
  3
check_rows "one measured pass among N/As" \
  'gate_row "$GATE_ROW_PASS" "back row: the app came back"; gate_row "$GATE_ROW_NOT_APPLICABLE" "cover: below API 31 only"' \
  'r.row(v.ROW_PASS, "back row: the app came back"); r.row(v.NOT_APPLICABLE, "cover: below API 31 only")' \
  0
check_rows "a failed row among N/As" \
  'gate_row "$GATE_ROW_FAIL" "the app left the screen"; gate_row "$GATE_ROW_NOT_APPLICABLE" "cover: below API 31 only"' \
  'r.row(v.ROW_FAIL, "the app left the screen"); r.row(v.NOT_APPLICABLE, "cover: below API 31 only")' \
  1
if [ "$planted" = 4 ]; then
  st_case "all four planted runs landed where the rule says - N/A alone is could-not-run, never a pass"
else
  echo "FAIL: $planted of 4 planted runs landed on the right code"
fi

echo "--- 6. the fourth code: 4 is not-applicable, and it must never share a number with 3"
# 3 is "we could not look"; 4 is "there is nothing here to look at, and the artifact says so". A file that
# gives them the same number makes the two indistinguishable, so both readers must refuse it.
mkdir -p "$TMP/same34"
sed -e 's/"could_not_run": 3/"could_not_run": 4/' "$HERE/codes.json" > "$TMP/same34/codes.json"
cp "$HERE/verdict.sh" "$HERE/verdict.py" "$TMP/same34/"
same_sh=$(shell_codes "$TMP/same34")
same_py=$(py_codes "$TMP/same34")
if [ -z "$same_sh" ] && [ -z "$same_py" ]; then
  st_case "a file giving could-not-run and not-applicable the same number stops both readers"
else
  echo "FAIL: a file giving 3 and 4 the same number was read as ($same_sh / $same_py) instead of refused"
  rc=1
fi
# and the helper demands the artifact's declaration: with no sentence it is a guess and must be a FAIL,
# with one it prints NOT APPLICABLE and exits the fourth code.
na_out=$( ( . "$HERE/verdict.sh" >/dev/null 2>&1; gate_not_applicable "the product declares it has no web build" ) 2>&1 ); na_rc=$?
na_none=$( ( . "$HERE/verdict.sh" >/dev/null 2>&1; gate_not_applicable ) 2>&1 ); na_none_rc=$?
if [ "$na_rc" = 4 ] && printf '%s' "$na_out" | grep -q '^NOT APPLICABLE: the product declares it has no web build'; then
  st_case "a declared not-applicable exits 4 and carries the artifact's own words"
else
  echo "FAIL: gate_not_applicable exited $na_rc with '$na_out'"
  rc=1
fi
if [ "$na_none_rc" = 1 ] && printf '%s' "$na_none" | grep -q 'needs the artifact'; then
  st_case "a not-applicable with no declaration is a FAIL, not a 4"
else
  echo "FAIL: a not-applicable with no declaration exited $na_none_rc with '$na_none'"
  rc=1
fi

echo "CASES RUN: $cases"
if [ "$cases" != "$CASES_DECLARED" ]; then
  echo "FAIL: the declaration says $CASES_DECLARED case(s) and the run executed $cases"
  rc=1
fi
[ "$rc" = 0 ] && echo "DONE: the convention is one source of bytes, absence fails loudly, and the rows decide the run" || echo "FAILED"
exit "$rc"

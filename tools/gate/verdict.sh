#!/usr/bin/env bash
# The gate exit codes, for shell gates. Source it, do not copy it.
#
#   bash tools/gate/verdict.sh --self-test          # the two refusals below, fired
#   . "$(dirname "$0")/../../tools/gate/verdict.sh" || { echo "FAIL: ..."; exit 1; }
#   gate_fail "the app left the screen"            # 1, a measured failure
#   gate_could_not_run "no camera app answered"     # 3, nothing was measured
#
# Or, row by row, which is what a gate with more than one check actually does:
#
#   gate_row "$GATE_ROW_PASS" "back row: the app came back"      # a row that measured
#   gate_row "$GATE_ROW_NOT_APPLICABLE" "cover: below API 31 only"
#   gate_row "$GATE_ROW_COULD_NOT_RUN" "tap: no camera app answered"
#   gate_rows_finish                                              # decides the run from the rows
#
# gate_rows_finish is the part that matters: any failed row is a 1; otherwise a run with at least one
# passing row is a 0; otherwise it is a 3. That last clause is the whole point - five not-applicable
# rows under a green tick is the shape this convention exists to stop, because the run measured
# nothing and a 0 would say it did.
#
# Four exit codes: 0 pass, 1 a measured failure, 3 could not measure, 4 not applicable. 3 and 4 are the
# pair that gets conflated - 3 is "we could not look", 4 is "there is nothing here to look at, and the
# artifact says so" - so a gate that cannot quote the artifact's declaration has not earned a 4 and calls
# gate_could_not_run instead.
#
# Why this file exists: on 10 Dec ORION's gate returned 2 for a row it had not measured, its caller
# turned that into a red, and the same gate set NM=1 and never read it - so a gate that measured
# nothing could exit 0 and call itself green. Each gate picking its own number is how that happens.
#
# Two rules, both from that night:
#   1. Absence fails loudly. If codes.json is missing or a number cannot be read, this file exits
#      non-zero naming it. There is no default: a default is how a flag that was set and never read
#      looked plausible and changed nothing.
#   2. One source of bytes. The numbers are read from codes.json, the same file tools/gate/verdict.py
#      reads, so a change to one number moves both readers. tools/gate/verdict-test.sh proves it by
#      planting a wrong number and watching both report it.

# This file's own refusals get cases, and only when it is EXECUTED: sourced, $1 belongs to the gate that
# sourced it, so an argument must never be able to select a mode here.
#   bash tools/gate/verdict.sh --self-test
if [ "${BASH_SOURCE[0]}" = "$0" ] && [ "${1:-}" = "--self-test" ]; then
  ST=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir, so no case ran"; exit 3; }
  trap 'rm -rf "$ST"' EXIT
  CASES_DECLARED=2
  cases=0; bad=0
  # Copy THIS file, not the canonical one: a case that runs a different file than the one being changed cannot
  # see the change, and a case that cannot fail is not a case. (Measured here: the first version copied
  # tools/gate/verdict.sh, so removing the refusal it claims to prove left the case green.)
  cp "${BASH_SOURCE[0]}" "$ST/verdict.sh"
  # The reader is sed, one key per line, exactly as codes.json is written: a single-line fixture would test the
  # fixture rather than the file.
  cat > "$ST/codes.json" <<'CODES'
{
  "pass": 0,
  "fail": 1,
  "could_not_run": 3,
  "not_applicable": 3,
  "row_states": {
    "pass": "pass",
    "fail": "fail",
    "could_not_run": "could_not_run",
    "not_applicable": "not_applicable"
  }
}
CODES
  cases=$((cases + 1))
  out=$(bash -c ". '$ST/verdict.sh'" 2>&1); rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q "two verdicts the same code"; then
    echo "PASS self-test: two verdicts given the same number are refused"
  else
    echo "SELF-TEST FAIL: two verdicts given the same number -> exit $rc: $out"; bad=$((bad + 1))
  fi
  cat > "$ST/codes.json" <<'CODES'
{
  "pass": 0,
  "fail": 1,
  "could_not_run": 3,
  "row_states": {}
}
CODES
  cases=$((cases + 1))
  out=$(bash -c ". '$ST/verdict.sh'" 2>&1); rc=$?
  # The sentence has to name the key that was missing: the row-vocabulary refusal says "could not be read from"
  # too, so a looser match passed with the exit-code check removed - a case that cannot fail is not a case.
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q "GATE_NOT_APPLICABLE could not be read from"; then
    echo "PASS self-test: a number that is not there is refused, not defaulted"
  else
    echo "SELF-TEST FAIL: a missing number -> exit $rc: $out"; bad=$((bad + 1))
  fi
  echo "CASES RUN: $cases"
  if [ "$cases" != "$CASES_DECLARED" ]; then
    echo "SELF-TEST FAIL: the declaration says $CASES_DECLARED case(s) and the run executed $cases"; exit 1
  fi
  [ "$bad" = 0 ] || { echo "SELF-TEST FAIL: $bad case(s) wrong"; exit 1; }
  echo "PASS self-test: $cases cases, both of this file's own refusals"
  exit 0
fi

_gate_codes="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd)/codes.json"

_gate_read_state() {
  # The row-state vocabulary, read from the row_states block and nowhere else. Reading it from the whole
  # file would find the names wherever they sat, so a file that had lost the block would still answer -
  # and a vocabulary that can be found outside its own home is a vocabulary with no home.
  sed -n '/"row_states"[[:space:]]*:[[:space:]]*{/,/}/p' "$_gate_codes" 2>/dev/null \
    | sed -n "s/^[[:space:]]*\"$1\"[[:space:]]*:[[:space:]]*\"\([^\"]*\)\".*/\1/p" | head -1
}

_gate_read() {
  # A flat JSON object of numbers, read with sed so a shell gate needs no jq and no python for this.
  sed -n "s/^[[:space:]]*\"$1\"[[:space:]]*:[[:space:]]*\([0-9][0-9]*\)[[:space:]]*,\{0,1\}[[:space:]]*$/\1/p" "$_gate_codes" 2>/dev/null | head -1
}

if [ ! -r "$_gate_codes" ]; then
  echo "FAIL: the gate exit codes are not readable at $_gate_codes, so this gate does not know what to exit with. The convention lives in tools/gate/codes.json and is read, never defaulted."
  exit 1
fi

GATE_PASS=$(_gate_read pass)
GATE_FAIL=$(_gate_read fail)
GATE_COULD_NOT_RUN=$(_gate_read could_not_run)
GATE_NOT_APPLICABLE=$(_gate_read not_applicable)

for _v in GATE_PASS GATE_FAIL GATE_COULD_NOT_RUN GATE_NOT_APPLICABLE; do
  case "${!_v}" in
    ''|*[!0-9]*)
      echo "FAIL: $_v could not be read from $_gate_codes (got '${!_v}'), so this gate does not know what to exit with. A gate with no code is not a gate."
      exit 1
      ;;
  esac
done

if [ "$GATE_FAIL" = "$GATE_COULD_NOT_RUN" ] || [ "$GATE_PASS" = "$GATE_COULD_NOT_RUN" ] || [ "$GATE_PASS" = "$GATE_FAIL" ] \
   || [ "$GATE_NOT_APPLICABLE" = "$GATE_COULD_NOT_RUN" ] || [ "$GATE_NOT_APPLICABLE" = "$GATE_PASS" ] || [ "$GATE_NOT_APPLICABLE" = "$GATE_FAIL" ]; then
  echo "FAIL: $_gate_codes gives two verdicts the same code (pass $GATE_PASS, fail $GATE_FAIL, could-not-run $GATE_COULD_NOT_RUN, not-applicable $GATE_NOT_APPLICABLE), so a reader cannot tell them apart. 3 and 4 especially: we could not look and there is nothing to look at are the two a person conflates when they share a number."
  exit 1
fi

GATE_ROW_PASS=$(_gate_read_state pass)
GATE_ROW_FAIL=$(_gate_read_state fail)
GATE_ROW_COULD_NOT_RUN=$(_gate_read_state could_not_run)
GATE_ROW_NOT_APPLICABLE=$(_gate_read_state not_applicable)

for _v in GATE_ROW_PASS GATE_ROW_FAIL GATE_ROW_COULD_NOT_RUN GATE_ROW_NOT_APPLICABLE; do
  case "${!_v}" in
    '')
      echo "FAIL: $_v could not be read from $_gate_codes, so this gate does not know how to describe a row. The row vocabulary lives in the same file as the exit codes, read, never defaulted."
      exit 1
      ;;
  esac
done

gate_fail() { echo "FAIL: $*"; exit "$GATE_FAIL"; }
gate_could_not_run() { echo "COULD-NOT-RUN: $*"; exit "$GATE_COULD_NOT_RUN"; }
# 4 is not a softer 3. A gate says this only when the thing being measured declares that there is nothing
# here to measure - a product that states it has no web build - and the message carries that declaration,
# because a not-applicable verdict with no artifact behind it is the checker's guess wearing a verdict's
# clothes. A gate that cannot quote the declaration did not read one: that is gate_could_not_run, not this.
gate_not_applicable() {
  local why=${1:-}
  if [ -z "$why" ]; then
    echo "FAIL: gate_not_applicable needs the artifact's own words for why there is nothing to measure here; without them this is a guess, not a declaration."
    exit "$GATE_FAIL"
  fi
  echo "NOT APPLICABLE: $why"
  exit "$GATE_NOT_APPLICABLE"
}

# The rows this run has, one line each: "<state>\t<message>". Kept in a file so a gate that prints its
# rows as it goes still decides the run from all of them at the end.
# Where the rows are kept until the run decides. An explicit test rather than a fallback: a fallback on
# a path that later becomes a grep pattern is the shape the defaulted-inputs check exists to stop.
if [ -z "${GATE_ROWS_FILE:-}" ]; then
  GATE_ROWS_FILE="${TMPDIR:-/tmp}/gate-rows.$$"
fi
: > "$GATE_ROWS_FILE"

gate_row() { # <state> <message>
  local state=${1:?state} msg=${2:?message}
  case "$state" in
    "$GATE_ROW_PASS"|"$GATE_ROW_FAIL"|"$GATE_ROW_COULD_NOT_RUN"|"$GATE_ROW_NOT_APPLICABLE") : ;;
    *)
      echo "FAIL: gate_row was given '$state', which is not one of the four row states in $_gate_codes. A row nobody can classify is not a row."
      exit "$GATE_FAIL"
      ;;
  esac
  printf '%s\t%s\n' "$state" "$msg" >> "$GATE_ROWS_FILE"
  echo "ROW $state: $msg"
}

gate_rows_finish() { # decides the run from the rows, and says why
  local total failed measured na cnr
  total=$(wc -l < "$GATE_ROWS_FILE" | tr -d ' ')
  failed=$(grep -c "^$GATE_ROW_FAIL	" "$GATE_ROWS_FILE" || true)
  measured=$(grep -c "^$GATE_ROW_PASS	" "$GATE_ROWS_FILE" || true)
  na=$(grep -c "^$GATE_ROW_NOT_APPLICABLE	" "$GATE_ROWS_FILE" || true)
  cnr=$(grep -c "^$GATE_ROW_COULD_NOT_RUN	" "$GATE_ROWS_FILE" || true)
  echo "--- rows: $total, passed $measured, failed $failed, not-applicable $na, could-not-run $cnr"
  if [ "${failed:-0}" -gt 0 ]; then
    echo "FAIL: $failed row(s) measured and failed"
    exit "$GATE_FAIL"
  fi
  if [ "${measured:-0}" -gt 0 ]; then
    echo "PASS: $measured row(s) measured and passed, $na not applicable, $cnr could not run"
    exit "$GATE_PASS"
  fi
  echo "COULD-NOT-RUN: no row in this run measured anything ($na not applicable, $cnr could not run), so a pass would be a claim about nothing"
  exit "$GATE_COULD_NOT_RUN"
}

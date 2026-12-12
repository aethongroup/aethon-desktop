#!/usr/bin/env bash
# Fixture for the defect that cost ORION Android 0.5.2 its release on 2026-12-12.
#
# Run 48982482381 printed "--- bridges: the page asks, the phone answers" and then nothing: no tap
# line, no verdict, not even the ROW DIED WITHOUT A SENTENCE guard. The gate exited 1 two seconds
# later. The cause was one assignment. run.sh runs under `set -euo pipefail`, and tap_report read
# tap.py's output with `out=$(...); rc=$?`. Under set -e a failing command substitution in an
# assignment is fatal at the assignment, so the first non-zero from tap.py killed the gate before the
# case statement that exists to explain every outcome could run. The five-attempt loop around the
# notification dialog, written to tolerate a dialog that is not up yet, never reached its second try.
#
# Three things are asserted here, because any one of them alone would have let that through:
#   1. With a call site that handles the code, every exit code tap.py can return is reported as a
#      sentence and the gate continues.
#   2. With a bare call site, the sentence still comes out BEFORE the gate stops. A row is allowed to
#      end the run; it is not allowed to end it without saying why.
#   3. Every tap_report call site in run.sh handles the code it reports, because tap_report still
#      returns it.
# The controls at the bottom rebuild the shape that shipped and require it to fail, so a green here
# cannot come from a fixture that stopped looking.
#
# Needs no device and no adb: tap.py is stubbed. Run it from the gate directory or anywhere else.
set -uo pipefail

here=$(cd "$(dirname "$0")" && pwd)
run_sh="$here/run.sh"
[ -f "$run_sh" ] || { echo "FAIL: no run.sh beside this test ($run_sh)"; exit 1; }

fn=$(awk '/^tap_report\(\) \{/{f=1} f{print} f&&/^\}/{exit}' "$run_sh")
[ -n "$fn" ] || { echo "FAIL: tap_report() is not in run.sh, so this fixture measures nothing"; exit 1; }

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

cat > "$tmp/tap.py" <<'PY'
import os
import sys
print('FAIL: stub tap.py, returning %s on purpose' % os.environ.get('TAP_EXIT', '1'))
sys.exit(int(os.environ.get('TAP_EXIT', '1')))
PY

fail=0
say() { printf '%s\n' "$*"; }

# run_case <function body> <tap exit code> <guarded|bare>; prints the gate's output
run_case() {
  local body="$1" code="$2" site="$3" call
  case "$site" in
    guarded) call='  tap_report "a system Allow" "Allow" 8 || true' ;;
    bare)    call='  tap_report "a system Allow" "Allow" 8' ;;
  esac
  {
    printf '%s\n' '#!/usr/bin/env bash' 'set -euo pipefail' "$body"
    printf '%s\n' 'echo "--- bridges: the page asks, the phone answers"'
    printf '%s\n' 'for i in 1 2 3; do'
    printf '%s\n' "$call"
    printf '%s\n' 'done'
    printf '%s\n' 'echo "REACHED the next row"'
  } > "$tmp/gate.sh"
  TAP_EXIT="$code" bash "$tmp/gate.sh" 2>&1
}

expect_reported_and_continued() {  # <label> <tap exit> <text the report must contain>
  local label="$1" code="$2" want="$3" out
  out=$(run_case "$fn" "$code" guarded)
  case "$out" in
    *"$want"*) : ;;
    *) say "FAIL $label: exit $code produced no '$want' line. Output was:"; printf '%s\n' "$out" | sed 's/^/    /'; fail=1; return ;;
  esac
  case "$out" in
    *"REACHED the next row"*) say "PASS $label: exit $code was reported and the gate went on" ;;
    *) say "FAIL $label: exit $code was reported but the gate did not continue. Output was:"; printf '%s\n' "$out" | sed 's/^/    /'; fail=1 ;;
  esac
}

expect_reported_before_stopping() {  # <label> <tap exit> <text the report must contain>
  local label="$1" code="$2" want="$3" out
  out=$(run_case "$fn" "$code" bare)
  case "$out" in
    *"$want"*) say "PASS $label: exit $code at a bare call site was reported before the gate stopped" ;;
    *) say "FAIL $label: exit $code at a bare call site stopped the gate with no sentence. Output was:"; printf '%s\n' "$out" | sed 's/^/    /'; fail=1 ;;
  esac
}

expect_reported_and_continued 'a press that landed'        0 'tap: a system Allow'
expect_reported_and_continued 'nothing matched'            1 'NOTHING MATCHED'
expect_reported_and_continued 'a press the screen ignored' 4 'PRESSED AND THE SCREEN DID NOT ANSWER'
expect_reported_and_continued 'a usage failure'            3 'COULD NOT RUN (exit 3)'
expect_reported_before_stopping 'a bare call site'         4 'PRESSED AND THE SCREEN DID NOT ANSWER'

# Every call site must handle the code, because tap_report returns what it reported.
unguarded=$(awk '/^[[:space:]]*tap_report / && !/\|\|/ && !/^tap_report\(\)/ { print NR": "$0 }' "$run_sh")
if [ -n "$unguarded" ]; then
  say "FAIL: tap_report call sites that do not handle its return code:"
  printf '%s\n' "$unguarded" | sed 's/^/    /'
  fail=1
else
  say "PASS: every tap_report call site in run.sh handles the code it reports"
fi

# Control 1: the shape that shipped - unguarded read, bare call site - must say nothing at all.
old=$(printf '%s\n' "$fn" | sed 's/) || rc=\$?/); rc=$?/')
case "$old" in
  *'); rc=$?'*) : ;;
  *) say "FAIL control: could not rebuild the unguarded assignment, so the control is not a control"; fail=1; old="" ;;
esac
if [ -n "$old" ]; then
  out=$(run_case "$old" 4 bare)
  case "$out" in
    *'tap: a system Allow'*) say "FAIL control: the unguarded assignment still printed a sentence, which it cannot have done"; fail=1 ;;
    *"REACHED the next row"*) say "FAIL control: the unguarded assignment survived at a bare call site"; fail=1 ;;
    *) say "PASS control: the unguarded read at a bare call site died without a sentence, as run 48982482381 did" ;;
  esac
fi

# Control 2: the success path must not die on an unset rc. `local out rc` leaves rc unset in this
# shell, so `|| rc=$?` alone breaks exit 0 under set -u - the fixture caught that in the patch itself.
out=$(run_case "$fn" 0 bare)
case "$out" in
  *'unbound variable'*) say "FAIL control: the success path died on an unset rc under set -u"; printf '%s\n' "$out" | sed 's/^/    /'; fail=1 ;;
  *) say "PASS control: a successful tap does not die on an unset rc" ;;
esac

if [ "$fail" = 0 ]; then
  say "PASS: a gate that knows something can say it - four exit codes reported, a bare call site still speaks before it stops, every call site handled, and the old shape still fails"
else
  say "FAIL: see the lines above"
fi
exit "$fail"

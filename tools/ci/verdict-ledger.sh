#!/usr/bin/env bash
# A CHECK THAT DID NOT RUN IS NOT A CHECK THAT PASSED, and a red in front of it must not be what stops it.
#
# Measured 2026-12-29 on run 52409023377: the width comparison went red on lucid - a true red, the tree had
# widened and the host had not - and steps 13 to 16 of the same job were skipped. Four checks that have
# nothing to do with lucid's width measured nothing on that push, and nothing in the run said so. A failure
# that hides four other answers is the same defect as a cancelled job, just quieter.
#
# So a check records its own verdict instead of being the job's verdict, and one step at the end fails,
# naming every check that failed. Both verbs are here so the shape is written once:
#
#   bash tools/ci/verdict-ledger.sh record "<what it checks>" "$rc"   # rc from the check's own command
#   bash tools/ci/verdict-ledger.sh report                            # every verdict, then the aggregate
#
# The ledger is a file under $RUNNER_TEMP so it survives across steps in one job and cannot leak between
# jobs. A job that records nothing fails at report: an empty ledger is not an empty set of problems.
set -uo pipefail

DIR="${VERDICT_DIR:-${RUNNER_TEMP:-/tmp}/verdicts}"
LEDGER="$DIR/ledger.tsv"

usage() {
  echo "usage: verdict-ledger.sh record <name> <rc> | report | --self-test" >&2
  return 2
}

record() {
  local name="${1:-}" rc="${2:-}" log="${3:-}" why=""
  [ -n "$name" ] || { echo "FAIL: a verdict needs the name of the check it is about" >&2; return 2; }
  case "$rc" in ''|*[!0-9]*) echo "FAIL: a verdict needs the check's own exit status, got '${rc}'" >&2; return 2 ;; esac
  mkdir -p "$DIR" || { echo "FAIL: cannot write the verdict ledger at $DIR" >&2; return 2; }
  # THE SENTENCE THE CHECK ALREADY PRINTED, kept with the verdict so the aggregate can put it on the run.
  # A caller that has the check's log passes it; one that does not still gets a named verdict. An annotation
  # that says only "exit 1" is the same round trip as no annotation, so this is the argument that matters.
  if [ -n "$log" ] && [ -f "$log" ] && [ "$rc" != 0 ]; then
    why=$(grep -hE '^(FAIL|COULD-NOT-RUN|REFUSED|BLOCKED)' "$log" | head -1 | cut -c1-400)
  fi
  printf '%s\t%s\t%s\n' "$name" "$rc" "$why" >> "$LEDGER"
  case "$rc" in
    0) echo "PASS  $name" ;;
    3) echo "COULD-NOT-RUN  $name" ;;
    *) echo "FAIL  $name (exit $rc)" ;;
  esac
  return 0
}

report() {
  if [ ! -s "$LEDGER" ]; then
    echo "FAIL: no check recorded a verdict in this job, so nothing here measured anything"
    echo "      every check step runs with if: always() and calls: bash tools/ci/verdict-ledger.sh record \"<name>\" \"\$rc\""
    return 1
  fi
  local total=0 fails=0 could=0 name rc why code=0
  while IFS=$'\t' read -r name rc why; do
    [ -n "$name" ] || continue
    total=$((total + 1))
    case "$rc" in
      0) echo "PASS  $name" ;;
      3) could=$((could + 1)); echo "COULD-NOT-RUN  $name"
         # The same title gate-exit.sh uses for a gate that could not look, so one reader knows both.
         echo "::error title=COULD NOT MEASURE - $name::${why:-this check could not measure and did not say why}" ;;
      *) fails=$((fails + 1)); echo "FAIL  $name (exit $rc)"
         echo "::error title=FAILED - $name::${why:-this check failed with exit $rc and printed no reason}" ;;
    esac
  done < "$LEDGER"
  echo "verdicts: $total recorded, $fails failed, $could could not run"
  if [ "$fails" -gt 0 ]; then
    echo "FAIL: $fails check(s) failed. Each one is named above with its own status, and none of them was skipped because another failed."
    code=1
  elif [ "$could" -gt 0 ]; then
    echo "COULD-NOT-RUN: $could check(s) could not measure. That is not a pass, and it is not a failure of the tree either."
    code=3
  else
    echo "PASS: every check in this job ran and none of them failed."
  fi
  return "$code"
}

self_test() {
  local fails=0 tmp
  tmp="$(mktemp -d)" || { echo "FAIL: no temporary directory" >&2; return 2; }
  run() { VERDICT_DIR="$tmp/v$1" bash "$0" "${@:2}" >"$tmp/out$1.txt" 2>&1; echo $?; }

  local rc
  rc=$(run 1 record "a check that passes" 0); [ "$rc" = 0 ] || { echo "SELF-TEST FAIL: recording a pass exited $rc"; fails=$((fails+1)); }
  rc=$(run 1 report); [ "$rc" = 0 ] || { echo "SELF-TEST FAIL: one passing check reported exit $rc, wanted 0"; fails=$((fails+1)); }
  grep -q 'PASS  a check that passes' "$tmp/out1.txt" || { echo "SELF-TEST FAIL: the passing check is not named in the report"; fails=$((fails+1)); }

  rc=$(run 2 record "a check that fails" 1); [ "$rc" = 0 ] || { echo "SELF-TEST FAIL: recording a failure exited $rc, so the step would die before the next check ran"; fails=$((fails+1)); }
  rc=$(run 2 report); [ "$rc" = 1 ] || { echo "SELF-TEST FAIL: one failed check reported exit $rc, wanted 1"; fails=$((fails+1)); }
  grep -q 'FAIL  a check that fails (exit 1)' "$tmp/out2.txt" || { echo "SELF-TEST FAIL: the failing check is not named with its status"; fails=$((fails+1)); }

  rc=$(run 3 record "a check that could not measure" 3); [ "$rc" = 0 ] || { echo "SELF-TEST FAIL: recording a could-not-run exited $rc"; fails=$((fails+1)); }
  rc=$(run 3 report); [ "$rc" = 3 ] || { echo "SELF-TEST FAIL: a lone could-not-run reported exit $rc, wanted 3"; fails=$((fails+1)); }

  rc=$(run 4 record "one that fails" 1); rc=$(run 4 record "one that could not measure" 3)
  rc=$(run 4 report); [ "$rc" = 1 ] || { echo "SELF-TEST FAIL: a failure beside a could-not-run reported exit $rc, wanted 1"; fails=$((fails+1)); }
  grep -q 'COULD-NOT-RUN  one that could not measure' "$tmp/out4.txt" || { echo "SELF-TEST FAIL: the could-not-run was lost when another check failed"; fails=$((fails+1)); }

  rc=$(run 5 report); [ "$rc" = 1 ] || { echo "SELF-TEST FAIL: an empty ledger reported exit $rc, wanted 1 - nothing measured is not a pass"; fails=$((fails+1)); }

  # A RED THAT NAMES ITSELF ON THE RUN. The annotation is what a lane reads without the log, so a failing
  # verdict has to produce one, and a check that printed its own sentence has to carry it there.
  printf 'FAIL: the pack gate refused this tree\n' > "$tmp/gate.log"
  rc=$(run 8 record "a check with a sentence" 1 "$tmp/gate.log")
  rc=$(run 8 record "a check with none" 1)
  rc=$(run 8 report)
  grep -q '::error title=FAILED - a check with a sentence::FAIL: the pack gate refused this tree' "$tmp/out8.txt" \
    || { echo "SELF-TEST FAIL: the failing check's own sentence is not in the annotation"; fails=$((fails+1)); }
  grep -q '::error title=FAILED - a check with none::this check failed with exit 1' "$tmp/out8.txt" \
    || { echo "SELF-TEST FAIL: a failing check with no log produced no annotation"; fails=$((fails+1)); }
  rc=$(run 9 record "a check that could not look" 3)
  rc=$(run 9 report)
  grep -q '::error title=COULD NOT MEASURE - a check that could not look::' "$tmp/out9.txt" \
    || { echo "SELF-TEST FAIL: a could-not-run produced no annotation with the gate-exit title"; fails=$((fails+1)); }

  rc=$(run 6 record "" 0); [ "$rc" = 2 ] || { echo "SELF-TEST FAIL: a verdict with no name exited $rc, wanted 2"; fails=$((fails+1)); }
  rc=$(run 7 record "a check" "banana"); [ "$rc" = 2 ] || { echo "SELF-TEST FAIL: a non-numeric status exited $rc, wanted 2"; fails=$((fails+1)); }

  rm -rf "$tmp"
  if [ "$fails" -gt 0 ]; then echo "SELF-TEST FAILED: $fails case(s)"; return 1; fi
  echo "selftest passed: 13 cases"
  return 0
}

case "${1:-}" in
  record) shift; record "$@" ;;
  report) report ;;
  --self-test) self_test ;;
  *) usage ;;
esac

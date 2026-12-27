#!/usr/bin/env bash
# Why did the router roll back? One sentence, derived from the verdict file - and never a cause it cannot prove.
#
# Measured 2026-12-27 on run 52150160720 (commit 6f718c220). The parity sweep printed "97 row(s) compared:
# 96 agree, 0 disagree, ..., 1 behind the release list" and exited through the generation-freshness path. A
# later step failed without writing a verdict of its own, so the file still held "worker-parity:pass" from the
# step before - and the rollback's case statement, which knew only worker-parity:fail and generation-freshness,
# fell through to its default and printed:
#
#   THIS ROLLBACK FIRED ON A ROUTER-PARITY DISAGREEMENT: /latest and /version named different builds in a way
#   the router owns, not on the generation being behind.
#
# Nothing in that run disagreed. The sentence was invented by a default branch, and it sent a reader to look
# for a router defect that the table had explicitly counted as zero. A rollback reason is a verdict in its own
# right: it may say "no verdict", and it may say "the last verdict was a pass", but it may not assert a cause
# the recorded evidence contradicts.
#
#   rollback-reason.sh <verdict-file> [failed-step-name]
#
# Exit 0 always: this prints a sentence, it does not decide anything.
set -uo pipefail

verdict_file="${1:-}"
failed_step="${2:-the step this run names as failed}"

verdict=""
if [ -n "$verdict_file" ] && [ -s "$verdict_file" ]; then
  verdict="$(tr -d '\r\n' < "$verdict_file")"
fi

sentence() {
  case "$1" in
    worker-parity:fail)
      echo "THIS ROLLBACK FIRED ON WORKER PARITY: the served script contradicted the document it names, which is the only verdict allowed to roll this Worker back." ;;
    generation-freshness)
      echo "THIS ROLLBACK DID NOT FIRE ON GENERATION FRESHNESS: the document being behind the release list is never a reason to roll the router back, and something else in this run failed - see the failed step above." ;;
    router-parity:1)
      echo "THIS ROLLBACK FIRED ON A ROUTER-PARITY DISAGREEMENT: /latest and /version named different builds in a way the router owns - the parity sweep recorded exit 1, which is the only parity verdict that may hold this deploy back." ;;
    router-parity:2)
      echo "THIS ROLLBACK DID NOT FIRE ON A ROUTER-PARITY DISAGREEMENT: the parity sweep recorded exit 2, the generation being behind the release list, which is never a reason to roll the router back. Something else in this run failed." ;;
    router-parity:3|router-parity:unrecorded)
      echo "COULD-NOT-RUN: the parity sweep recorded $1 - it could not measure the routes it exists to compare - and that is not a disagreement. A host that refused is not a rule that disagrees, so this rollback is for the deploy's own failure, not for a router defect." ;;
    worker-parity:pass|worker-parity:not-measured|worker-parity:not-reached)
      echo "THIS ROLLBACK DID NOT FIRE ON ANY PARITY DISAGREEMENT: the last recorded verdict was '$1', and the step that failed after it ($failed_step) wrote no verdict of its own. The cause is that step, not the router." ;;
    "")
      echo "COULD-NOT-RUN: no verdict was recorded before this rollback, so which check failed is not established. The cause is the step this run names as failed ($failed_step), and nothing here says the router disagreed with anything." ;;
    *)
      echo "UNKNOWN VERDICT: the verdict file holds '$1', which is not a verdict this file knows. The cause is the step this run names as failed ($failed_step); this is not evidence of a router-parity disagreement and must not be read as one." ;;
  esac
}

self_test() {
  local n=0 fail=0
  ok() { n=$((n + 1)); if eval "$2"; then echo "ok   $1"; else fail=$((fail + 1)); echo "FAIL $1"; fi; }
  local t; t="$(mktemp -d)"; trap 'rm -rf "$t"' RETURN

  printf 'worker-parity:pass' > "$t/pass"
  out="$(bash "$0" "$t/pass" "Every /latest row in the feed hands back the build /version names")"
  ok 'a pass verdict is never narrated as a disagreement' '! printf "%s" "$out" | grep -q "FIRED ON A ROUTER-PARITY DISAGREEMENT"'
  ok 'and it names the failed step as the cause' 'printf "%s" "$out" | grep -q "Every /latest row"'

  printf 'generation-freshness' > "$t/fresh"
  out="$(bash "$0" "$t/fresh")"
  ok 'generation freshness is named as not a rollback reason' 'printf "%s" "$out" | grep -q "DID NOT FIRE ON GENERATION FRESHNESS"'

  printf 'router-parity:1' > "$t/dis"
  out="$(bash "$0" "$t/dis")"
  ok 'a genuine disagreement (exit 1) IS narrated as one' 'printf "%s" "$out" | grep -q "FIRED ON A ROUTER-PARITY DISAGREEMENT"'

  printf 'router-parity:3' > "$t/cnm"
  out="$(bash "$0" "$t/cnm")"
  ok 'a could-not-measure parity sweep is not a disagreement' 'printf "%s" "$out" | grep -q "COULD-NOT-RUN" && ! printf "%s" "$out" | grep -q "FIRED ON A ROUTER-PARITY DISAGREEMENT"'

  printf 'worker-parity:fail' > "$t/wf"
  out="$(bash "$0" "$t/wf")"
  ok 'worker parity fail is still the one verdict that fires on parity' 'printf "%s" "$out" | grep -q "FIRED ON WORKER PARITY"'

  out="$(bash "$0" "$t/absent")"
  ok 'a missing verdict says so rather than inventing a cause' 'printf "%s" "$out" | grep -q "no verdict was recorded"'

  printf 'something:else' > "$t/odd"
  out="$(bash "$0" "$t/odd")"
  ok 'an unknown verdict is named as unknown, not as a disagreement' 'printf "%s" "$out" | grep -q "UNKNOWN VERDICT"'

  echo "rollback-reason: $((n - fail))/$n passed"
  [ "$fail" = 0 ]
}

if [ "${1:-}" = "--self-test" ]; then
  self_test
  exit $?
fi

sentence "$verdict"

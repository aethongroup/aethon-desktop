#!/usr/bin/env bash
# refuse-fleet-wide-cutoff.sh - the check accepts no fleet-wide date, and says so by name.
#
# WHY THIS EXISTS AT ALL. The cut-off is per family: each family is judged from its own first body that names a
# commit, because each family's writer started naming commits at its own moment (tools/release/release-body-commit.mjs,
# deriveRuleFromByFamily). A single date over the whole fleet marks bodies as failures that never named a commit -
# 1,341 of them on 2026-12-28 - and rewriting those would mean inventing a commit. The workflow used to take that
# date from a dispatch input, so one dispatch could quietly replace every family's cut-off with one number and
# nobody reading the run would see which rule had been applied. A parameter that can only do harm stops taking
# a value: the input stays in the workflow so an old dispatch that sends one is REFUSED with a sentence rather
# than ignored.
#
# usage: refuse-fleet-wide-cutoff.sh [<value>]   (or RULE_FROM in the environment)
# Exit: 0 nothing was given, so the per-family derivation stands;
#       1 a value was given, and it is named.
set -uo pipefail

self_test() {
  local fails=0 out rc
  out=$(RULE_FROM="" "$0" 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: no value did not pass (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q '::' && { echo "self-test FAILED: no value annotated the run"; fails=$((fails+1)); }
  out=$(RULE_FROM="2026-12-05T13:39:04Z" "$0" 2>&1); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: a fleet-wide date was accepted (rc=$rc) - this is the hole the script closes"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q '::error::REFUSED' || { echo "self-test FAILED: the refusal is not an error annotation"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q '2026-12-05T13:39:04Z' || { echo "self-test FAILED: the refusal does not name the value it refused"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'per family' || { echo "self-test FAILED: the refusal does not say what the rule is instead"; fails=$((fails+1)); }
  out=$("$0" "2026-12-05T13:39:04Z" 2>&1); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: a value passed as an argument was accepted (rc=$rc)"; fails=$((fails+1)); }
  if [ $fails -gt 0 ]; then echo "self-test FAILED: $fails case(s)"; return 1; fi
  echo "self-test passed: no value passes silently, and a fleet-wide date is refused by name, from the environment and from an argument"
  return 0
}

[ "${1:-}" = "--self-test" ] && { self_test; exit $?; }
VAL=${1:-${RULE_FROM:-}}
if [ -z "$VAL" ]; then
  echo "cut-off: per family, derived from each family's own first body that names a commit"
  exit 0
fi
echo "::error::REFUSED: rule_from='$VAL'. The cut-off is per family, derived at run time from each family's own first body that names a commit (tools/release/release-body-commit.mjs, deriveRuleFromByFamily). One fleet-wide date marks bodies as failures that never named a commit and cannot be repaired without inventing one, and it hides which rule was applied from anyone reading the run. Dispatch this workflow with rule_from empty."
exit 1

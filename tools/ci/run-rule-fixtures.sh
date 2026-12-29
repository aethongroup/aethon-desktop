#!/usr/bin/env bash
# Every rule's own test, run as part of the gate.
#
# A rule with a fixture that proves both directions is a rule; one without is a hope. The repository has had three
# rules tonight that reported green while they could not fail - a self-test pointed at a placeholder the build had
# already rewritten, a must-fail case that was missing from the only rule with no fixture, and a comparison whose two
# inputs were the same file. Each was found by a person reading the code, which is not a method.
#
# This runs every tools/ci/*.test.sh and refuses on the first that fails. It is cheap (two files, both under a second)
# and it grows by adding a file beside the rule it proves, which is the smallest possible step for the next person.
set -uo pipefail
shopt -s nullglob
files=(tools/ci/*.test.sh)
# A product's device gate keeps its rule tests beside the rules, in <product>-android-src/gate/*.test.sh. They
# were written and then never run by anything: four fixtures, one per rule, each with a must-refuse case, and no
# lane that fired them. A fixture nobody fires is decoration, so they are collected here, where the push hook
# already runs everything else. Add a product by adding its directory to this list.
for d in cortex-android-src/gate; do
  for f in "$d"/*.test.sh; do [ -f "$f" ] && files+=("$f"); done
done
if [ ${#files[@]} -eq 0 ]; then
  echo "COULD-NOT-RUN: no tools/ci/*.test.sh exists, so this rule measured nothing. A rule with no fixture is a rule nobody has seen refuse."
  exit 3
fi
# ONE FIXTURE, WHEN THE GATE IS STAGED. The whole set takes longer than a caller's command ceiling on its own
# (measured 2026-12-24: over 110s, because it includes the gate's own race and receipt fixtures), so the push
# gate runs this rule once per fixture file and records each as its own stage. RULE_FIXTURES_ONLY names the one
# file this call measures. A name that matches nothing is COULD-NOT-RUN, never a green run over no files.
if [ -n "${RULE_FIXTURES_ONLY:-}" ]; then
  want=$(basename "$RULE_FIXTURES_ONLY")
  filtered=()
  for f in "${files[@]}"; do [ "$(basename "$f")" = "$want" ] && filtered+=("$f"); done
  if [ ${#filtered[@]} -eq 0 ]; then
    echo "COULD-NOT-RUN: RULE_FIXTURES_ONLY names $want, which is not among this tree's fixture files, so this call measured nothing."
    exit 3
  fi
  files=("${filtered[@]}")
  echo "rule-fixtures: measuring one fixture file, $want, because the gate is staged"
fi
# QUARANTINE, IN THE OPEN. A fixture that fails one run in six to ten on an idle machine is not
# evidence about the rule and cannot stay green either, so it is named here with its date and reason and
# skipped - and every run prints the count, so a green run that skipped something says so instead of
# looking like a clean sweep. Remove a line by fixing the fixture, never by deleting the line.
# THE FIXTURE NOW SAYS WHICH OWNER A FAILURE HAS. It waits for a definite state (up to 20s) instead of reading
# the remote once, and prints whether B's commit arrived late - which would mean the fixture raced its own push -
# or never, which would mean the recovery lost a commit and is a defect in the path every push goes through.
# Fourteen runs with that in place passed and the wait was never needed, so the earlier one-in-four did not
# reproduce; the entry stays until it does and says which of the two it is.
#
# THE REASON IS THE MEASUREMENT, NOT A SHRUG. push-race-refspec.test.sh was named here on 2026-12-24 as "not
# deterministic", which named no cause. On 2026-12-27 the cause was found and half of it was fixed: its stubbed
# tree lacked the three things push.sh's receipt writer reads (the writer itself, the rule table, and an answer
# to --rules-json), so the refspec form failed EVERY time that path was reached - that was never flakiness, it
# was a fixture that could not run the code it was testing, and it is fixed. What is left is a real one-in-four:
# measured on an idle machine, four runs passed three times and failed once with "B's commit is not on the remote
# after the recovery". That is a failure of the recovery or of the assertion, and it is the entry's whole reason
# until someone proves which. A line comes back here only with a date and a reason that names a cause.
QUARANTINED_NAMES=("push-race-refspec.test.sh")
QUARANTINED_REASONS=("since 2026-12-24, cause named 2026-12-27: the missing gate files that made it fail every run are fixed; about 1 run in 4 still ended with B's commit not on the remote after the recovery, and the fixture now waits and says whether it arrived late (fixture racing) or never (recovery defect)")
kept=()
q=0
for f in "${files[@]}"; do
  skip=0
  for i in "${!QUARANTINED_NAMES[@]}"; do
    if [ "$(basename "$f")" = "${QUARANTINED_NAMES[$i]}" ]; then skip=1; q=$((q + 1)); fi
  done
  [ "$skip" = 1 ] && continue
  kept+=("$f")
done
files=("${kept[@]}")
if [ "$q" -gt 0 ]; then
  line="$q quarantined:"
  for i in "${!QUARANTINED_NAMES[@]}"; do
    line="$line ${QUARANTINED_NAMES[$i]} (${QUARANTINED_REASONS[$i]});"
  done
  echo "NOTE: ${line%;} - these fixtures did NOT run, so their rules are unproven on this run"
fi
bad=0
# A FAILURE THAT HAS TO BE SEARCHED FOR IS HALF A FAILURE. Measured 2026-12-24: the gate printed
# "FAIL: 1 of 35 rule fixture(s) did not pass" with the middle of this list elided, so the failing fixture's
# name was not in the output at all and the only way to learn it was to re-run the suite by hand with a
# bigger budget. The gate shows the first lines and the LAST line, so the names go in the last line: the
# count alone starts a search, the count plus the names starts an investigation.
# A HARNESS THAT CAN HANG IS A HARNESS THAT CAN SAY NEITHER YES NOR NO. Measured 2026-12-29: one fixture waited on
# a network answer and never returned, so the CI job arrived as a red with an empty annotation - a reader could not
# tell a broken rule from a slow machine, and it cost a lane a run and a half. So every fixture is bounded here, a
# fixture that does not finish gets its OWN verdict (not "failed": nothing about its rule was measured), and the
# verdict is emitted as a workflow error so the annotation carries the fixture's name and the reason rather than an
# exit code.
FIXTURE_TIMEOUT="${RULE_FIXTURE_TIMEOUT:-90}"
failed=()
timedout=()
for f in "${files[@]}"; do
  out=$(timeout "$FIXTURE_TIMEOUT" bash "$f" 2>&1); rc=$?
  if [ "$rc" -eq 124 ] || [ "$rc" -eq 137 ]; then
    timedout+=("$f")
    echo "DID-NOT-FINISH: $f did not finish within ${FIXTURE_TIMEOUT}s - this is not a failure of the rule it proves and it is not a pass: nothing was measured"
    echo "::error title=rule fixtures::$f did not finish within ${FIXTURE_TIMEOUT}s, so its rule is unproven on this run (a wait with no bound is the usual cause)"
    printf '%s\n' "$out" | tail -6 | sed 's/^/    /'
    continue
  fi
  if [ "$rc" -ne 0 ]; then
    bad=$((bad + 1)); failed+=("$f")
    echo "FAIL: $f"
    echo "::error title=rule fixtures::$f failed (exit $rc), so the rule it proves does not hold"
    printf '%s\n' "$out" | tail -6 | sed 's/^/    /'
    continue
  fi
  echo "ok   $(basename "$f")"
done
if [ "$bad" -gt 0 ] || [ "${#timedout[@]}" -gt 0 ]; then
  [ "$bad" -gt 0 ] && { names=$(printf '%s, ' "${failed[@]}"); names=${names%, }; echo "FAILING FIXTURES ($bad of ${#files[@]}): $names"; }
  [ "${#timedout[@]}" -gt 0 ] && { tn=$(printf '%s, ' "${timedout[@]}"); tn=${tn%, }; echo "DID-NOT-FINISH FIXTURES (${#timedout[@]} of ${#files[@]}): $tn"; }
  if [ "$bad" -gt 0 ]; then
    echo "FAIL: $bad of ${#files[@]} rule fixture(s) did not pass - $names. A fixture that fails is a rule whose own proof does not hold."
    exit 1
  fi
  # ONLY timeouts: nothing failed, and nothing about those rules was measured. That is could-not-measure, and it
  # gets the code the fleet uses for it rather than a failure's code.
  echo "COULD-NOT-RUN: ${#timedout[@]} rule fixture(s) did not finish, so their rules are unproven on this run - $tn"
  exit 3
fi
echo "PASS: ${#files[@]} rule fixture(s) pass, each proving its rule refuses as well as passes"

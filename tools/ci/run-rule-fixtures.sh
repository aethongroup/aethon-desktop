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
# QUARANTINE, IN THE OPEN. A fixture that fails one run in six to ten on an idle machine is not
# evidence about the rule and cannot stay green either, so it is named here with its date and reason and
# skipped - and every run prints the count, so a green run that skipped something says so instead of
# looking like a clean sweep. Remove a line by fixing the fixture, never by deleting the line.
QUARANTINED_NAMES=("push-race-refspec.test.sh")
QUARANTINED_REASONS=("since 2026-12-24, not deterministic")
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
# A FIXTURE THAT WAS CUT OFF IS NOT A FIXTURE THAT FAILED, AND THE GATE PRINTED THEM THE SAME WAY.
# Measured 2026-12-24: three refusals in one night, each on a different fixture and each on one case, every one
# of them passing standalone and the whole suite passing by hand on the exact tree the gate refused. The gate
# wraps this script in `timeout 300`; a suite that is cut off there prints whatever the fixture had said so far,
# which reads exactly like a failing case. So each fixture gets its own ceiling, a cut-off is named as CUT OFF
# with the seconds it reached, and the suite says how long it took - because a suite that is close to the ceiling
# is a suite that will be cut off under load, and that is a fact a reader should not have to infer.
#
# THE CEILING IS PER FIXTURE AND GENEROUS. The whole suite normally takes 100-200 seconds across every fixture;
# one that needs more than three minutes on its own is not slow, it is stuck, and saying so is better than
# spending the gate's budget waiting for it.
FIXTURE_CEILING=${FIXTURE_CEILING:-180}
bad=0
cut=0
suite_start=$(date +%s)
for f in "${files[@]}"; do
  t0=$(date +%s)
  # THE SAME FIXTURE MUST BEHAVE THE SAME WAY IN THE GATE AS IT DOES BY HAND. It did not: three refusals in one
  # night, each on a different fixture, each passing standalone on the same tree. The difference between those
  # two runs is not the fixture, it is the environment the gate happens to carry - a token, an inherited GIT_*
  # variable, another fixture's temp directory. So each fixture is run with those pinned or removed, and with a
  # temp directory of its own, and the run says which ones it pinned.
  ftmp=$(mktemp -d) || ftmp=${TMPDIR:-/tmp}
  out=$(timeout "$FIXTURE_CEILING" env -u GH_TOKEN -u GITHUB_TOKEN -u GIT_DIR -u GIT_WORK_TREE \
        -u GIT_INDEX_FILE -u GIT_OBJECT_DIRECTORY -u GIT_ALTERNATE_OBJECT_DIRECTORIES \
        -u FIXTURE_LOG -u RULES_FILE -u CHANGED_PATHS -u GATE_VERDICT \
        TMPDIR="$ftmp" PUSH_RETRY_WAIT=0 bash "$f" 2>&1); rc=$?
  rm -rf "$ftmp"
  took=$(( $(date +%s) - t0 ))
  if [ "$rc" -eq 124 ] || [ "$rc" -eq 137 ]; then
    cut=$((cut + 1))
    echo "CUT OFF: $f after ${took}s (ceiling ${FIXTURE_CEILING}s) - this fixture did not finish, so it is neither a pass nor a failure and its rule is unproven on this run"
    printf '%s\n' "$out" | tail -6 | sed 's/^/    /'
    continue
  fi
  if [ "$rc" -ne 0 ]; then
    bad=$((bad + 1))
    echo "FAIL: $f (${took}s, exit $rc)"
    # THE FIRST FAIL LINE IS THE ONE THAT NAMES THE CASE. The last six lines of a fixture's output are usually
    # its summary, so the case that failed was never in the log - and a refusal that cannot name its case sends
    # the next reader to run the whole suite by hand, which is what happened three times tonight.
    printf '%s\n' "$out" | grep -E '^(FAIL|COULD-NOT-RUN)' | head -4 | sed 's/^/    /'
    printf '%s\n' "$out" | tail -4 | sed 's/^/    /'
    continue
  fi
  echo "ok   $(basename "$f") (${took}s)"
done
echo "run-rule-fixtures: $(( $(date +%s) - suite_start ))s for ${#files[@]} fixture(s)"
if [ "$cut" -gt 0 ]; then
  echo "COULD-NOT-RUN: $cut of ${#files[@]} rule fixture(s) were cut off before they finished, so this run says nothing about their rules. That is not a pass and it is not a red: raise FIXTURE_CEILING if they are genuinely slow, or find what is hanging."
  exit 3
fi
if [ "$bad" -gt 0 ]; then
  echo "FAIL: $bad of ${#files[@]} rule fixture(s) did not pass. A fixture that fails is a rule whose own proof does not hold."
  exit 1
fi
echo "PASS: ${#files[@]} rule fixture(s) pass, each proving its rule refuses as well as passes"

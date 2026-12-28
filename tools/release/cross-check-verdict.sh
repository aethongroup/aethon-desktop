#!/usr/bin/env bash
# cross-check-verdict.sh - what the duplicate-report comparison's exit code MEANS, in one place.
#
# WHY THIS IS A SCRIPT. The step in downloads-page.yml used to hold this mapping inline, and on 2026-12-28 it
# read exit 1 as "the duplicate report and the release lists disagree" when the run had crashed instead. An exit
# code that means two things must never decide alone: a Python traceback and a real disagreement both exit 1, so
# the code is not evidence on its own. The evidence is the line the instrument printed, and this is the one
# place that reads both.
#
# usage: cross-check-verdict.sh <rc> <output-file>
# Exit: 0 agree, 1 a named fault, 3 could-not-measure (including a crash that left no cause).
set -uo pipefail

RC="${1:-}"
OUT="${2:-}"

verdict() { # <rc> <out> -> prints one line, exits with the code
  local rc="$1" out="$2"
  case "$rc" in
    0) printf 'CROSS-CHECK: the duplicate report agrees with a live read of the release lists\n'; return 0 ;;
    3) printf 'CROSS-CHECK DID NOT RUN: could-not-measure - the lists or the sidecars could not be read, and nothing here is a green\n'; return 3 ;;
    124) printf 'CROSS-CHECK DID NOT RUN: the 200s wrapper stopped it before it finished, so nothing here is a green\n'; return 3 ;;
    1)
      if grep -q '^VERDICT: STALE SOURCE' "$out" 2>/dev/null; then
        printf 'CROSS-CHECK RED: the duplicate report is stale - no full read has regenerated it, so this step measured nothing about the routes and nothing here is a green.\n'
        return 1
      fi
      local cause other
      cause=$(grep -m1 '^CROSS-CHECK CAUSE:' "$out" 2>/dev/null || true)
      if [ -n "$cause" ]; then
        printf 'CROSS-CHECK RED: %s\n' "${cause#CROSS-CHECK CAUSE: }"
        return 1
      fi
      # THE LINE THAT NAMES THE FAULT COMES BEFORE THE ONE THAT AGREES ABOUT THE BUCKETS. Measured 2026-12-28 on
      # run 52218931749: the table gained datum-tv-release.apk as a duplicate and the script printed
      # "duplicate names: 32 payload (unchanged), 80 installer/other (FAILURE - a name entered)", while the wrapper
      # quoted the CLASS AUDIT line instead - which says AGREE - so the red named a sentence that agreed with
      # itself. A red that names the wrong mechanism is the defect this file exists to prevent.
      entered=$(grep -m1 -E 'FAILURE - a name entered|entered a duplicate class' "$out" 2>/dev/null || true)
      if [ -n "$entered" ]; then
        printf 'CROSS-CHECK RED: %s - a name entered a duplicate class since the last table, so the same name now carries two different files\n' "$(printf '%s' "$entered" | sed 's/^ *//')"
        return 1
      fi
      other=$(grep -m1 -E '^RED:|^SIDECAR CONTENTS:|^CLASS AUDIT:' "$out" 2>/dev/null || true)
      if [ -n "$other" ]; then
        printf 'CROSS-CHECK RED: %s - the cause the script named, see the line above for what it measured\n' "${other#RED: }"
        return 1
      fi
      # NOTHING NAMED A CAUSE. Exit 1 with no verdict line is how a crash looks, and a crash is a run that
      # measured nothing - not a disagreement. Saying "they disagree" here is the defect this script exists for.
      printf 'COULD-NOT-MEASURE: route-freshness exited 1 and printed no cause line, which is how this check crashes - nothing here says the duplicate report disagrees with the lists, and nothing here is a green. Read the output above.\n'
      return 3 ;;
    *) printf 'CROSS-CHECK DID NOT RUN: route-freshness exited %s, and nothing here is a green\n' "$rc"; return 3 ;;
  esac
}

if [ "${1:-}" = "--self-test" ]; then
  F=0
  T=$(mktemp -d)
  printf 'VERDICT: STALE SOURCE the report is old\n' > "$T/stale.txt"
  printf 'CROSS-CHECK CAUSE: duplicate-names.json and the release lists do not name the same files - only the release lists have 1 name(s) (x)\n' > "$T/cause.txt"
  printf 'RED: installer/other moved from 78 to 79\n' > "$T/red.txt"
  # The 2026-12-28 shape: a new duplicate entered, and a CLASS AUDIT line that agrees with itself.
  printf 'duplicate names: 32 payload (unchanged), 80 installer/other (FAILURE - a name entered)\nCLASS AUDIT: classify_name over the table says payload 75 / other 105 | AGREE\n' > "$T/entered.txt"
  printf 'Traceback (most recent call last):\n  File "route-freshness.py", line 9\nKeyError\n' > "$T/crash.txt"
  : > "$T/empty.txt"
  check() { # <label> <rc> <file> <want-exit> <want-substr>
    local label="$1" rc="$2" f="$3" want="$4" needle="$5" got out
    out=$(verdict "$rc" "$f"); got=$?
    if [ "$got" != "$want" ] || ! printf '%s' "$out" | grep -qF "$needle"; then
      echo "SELF-TEST FAIL: $label -> exit $got (wanted $want), said: $out"; F=$((F+1))
    else
      echo "PASS: $label -> exit $got"
    fi
  }
  check "agree" 0 "$T/empty.txt" 0 "agrees with a live read"
  check "stale source" 1 "$T/stale.txt" 1 "the duplicate report is stale"
  check "a named cause" 1 "$T/cause.txt" 1 "only the release lists have 1 name(s)"
  check "the script's own RED" 1 "$T/red.txt" 1 "installer/other moved"
  check "a crash with no cause" 1 "$T/crash.txt" 3 "COULD-NOT-MEASURE"
  check "an empty exit 1" 1 "$T/empty.txt" 3 "COULD-NOT-MEASURE"
  check "could-not-measure" 3 "$T/empty.txt" 3 "could-not-measure"
  check "the wrapper timed out" 124 "$T/empty.txt" 3 "200s wrapper"
  check "an unexpected code" 2 "$T/empty.txt" 3 "exited 2"
  # A NEW DUPLICATE NAMES ITSELF, NOT THE CLASS AUDIT THAT AGREES WITH ITSELF.
  check "a name entered a duplicate class" 1 "$T/entered.txt" 1 "a name entered a duplicate class"
  out=$(verdict 1 "$T/entered.txt")
  if printf '%s' "$out" | grep -q 'AGREE'; then
    echo "SELF-TEST FAIL: the red quoted the CLASS AUDIT line, which agrees with itself, instead of the line that names the fault: $out"; F=$((F+1))
  fi
  rm -rf "$T"
  echo "self-test: $((9-F))/9 cases passed"
  [ "$F" = 0 ] || exit 1
  exit 0
fi

verdict "$RC" "$OUT"

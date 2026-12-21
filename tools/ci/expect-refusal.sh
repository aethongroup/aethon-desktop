#!/usr/bin/env bash
# Run a planted case and require that the rule it is meant to prove is the rule that refused it.
#
#   expect-refusal.sh <rule-slug> <what the case proves> -- <command...>
#
# A planted case that only asks "did the check refuse this" is satisfied by whichever rule fires first. On
# 2026-12-21 the fixture proving the secret-guard rule was being refused by the checkout rule added after it
# was written, so the step would have passed a guard regression without noticing. The same shape showed up
# twice more that night: a parity gate that passed on Chrome's first-run screen and an install proof that
# died on an unset variable. Each read green or red for a reason unrelated to the claim it stood for.
#
# So the refusal has to name its rule. Checks print `FAIL [<slug>] <file>: <why>`, and this requires that
# slug in the output. Exit 0 only when the command refused AND named the rule; 1 otherwise, saying which:
# "accepted" (the rule is gone) or "refused by another rule" (the case no longer proves anything, and the
# other rule's own case is the one that fired).
set -uo pipefail

usage() {
  echo "usage: expect-refusal.sh <rule-slug> <what the case proves> -- <command...>" >&2
  exit 2
}

[ $# -ge 4 ] || usage
slug=$1; shift
what=$1; shift
[ "${1:-}" = "--" ] || usage
shift

out=$("$@" 2>&1)
status=$?

if [ "$status" -eq 0 ]; then
  echo "FAIL: the check accepted $what, so that rule is not refusing anything. Output: $out"
  exit 1
fi

if ! printf '%s\n' "$out" | grep -qF "FAIL [$slug]"; then
  # Not a red of the check under test: the case proves nothing until it is refused by the rule it names.
  echo "FAIL: $what was refused, but not by [$slug] - so this case proves nothing about that rule."
  echo "      output: $out"
  exit 1
fi

echo "PASS: [$slug] refuses $what"

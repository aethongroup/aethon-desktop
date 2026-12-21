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

# --self-test: the helper is the thing that stops every plant passing for the wrong reason, so it gets the
# same treatment. Three of its four ways out are refusals, and each one is driven here.
if [ "${1:-}" = "--self-test" ]; then
  cases=0; bad=0
  row() { # <name> <want rc> <must appear> <command...>
    local name="$1" want="$2" text="$3"; shift 3
    cases=$((cases+1))
    local out rc=0
    out=$("$@" 2>&1) || rc=$?
    if [ "$rc" -ne "$want" ]; then echo "FAIL self-test: $name exited $rc, wanted $want - $out"; bad=$((bad+1)); return 0; fi
    case "$out" in
      *"$text"*) echo "PASS self-test: $name (exit $rc, said: $(printf '%s' "$out" | head -1 | cut -c1-70))" ;;
      *) echo "FAIL self-test: $name exited $want but did not say '$text' - $out"; bad=$((bad+1)) ;;
    esac
  }
  T=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir, so nothing was driven"; exit 3; }
  trap 'rm -rf "$T"' EXIT
  printf '#!/bin/sh\necho "FAIL [alpha] x: the first rule"; exit 1\n' > "$T/alpha.sh"
  printf '#!/bin/sh\necho "FAIL [beta] x: the second rule"; exit 1\n' > "$T/beta.sh"
  printf '#!/bin/sh\necho "ok, accepted"; exit 0\n' > "$T/ok.sh"
  chmod +x "$T"/*.sh
  row "no arguments"                 2 "usage:"                          bash "$0"
  row "an accepted case"             1 "the check accepted"               bash "$0" alpha "a thing" -- "$T/ok.sh"
  row "a refusal by another rule"    1 "not by [alpha]"                   bash "$0" alpha "a thing" -- "$T/beta.sh"
  row "the rule it was asked for"    0 "PASS: [alpha] refuses a thing"    bash "$0" alpha "a thing" -- "$T/alpha.sh"
  if [ "$bad" -gt 0 ]; then echo "expect-refusal self-test: $bad of $cases case(s) wrong"; exit 1; fi
  echo "expect-refusal self-test: $cases/$cases - a wrong rule, an accepted case and the right rule all behave"
  exit 0
fi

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

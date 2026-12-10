#!/usr/bin/env bash
# The gate exit codes, for shell gates. Source it, do not copy it.
#
#   . "$(dirname "$0")/../../tools/gate/verdict.sh" || { echo "FAIL: ..."; exit 1; }
#   gate_fail "the app left the screen"            # 1, a measured failure
#   gate_could_not_run "no camera app answered"     # 3, nothing was measured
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

_gate_codes="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd)/codes.json"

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

for _v in GATE_PASS GATE_FAIL GATE_COULD_NOT_RUN; do
  case "${!_v}" in
    ''|*[!0-9]*)
      echo "FAIL: $_v could not be read from $_gate_codes (got '${!_v}'), so this gate does not know what to exit with. A gate with no code is not a gate."
      exit 1
      ;;
  esac
done

if [ "$GATE_FAIL" = "$GATE_COULD_NOT_RUN" ] || [ "$GATE_PASS" = "$GATE_COULD_NOT_RUN" ] || [ "$GATE_PASS" = "$GATE_FAIL" ]; then
  echo "FAIL: $_gate_codes gives two verdicts the same code (pass $GATE_PASS, fail $GATE_FAIL, could-not-run $GATE_COULD_NOT_RUN), so a reader cannot tell them apart."
  exit 1
fi

gate_fail() { echo "FAIL: $*"; exit "$GATE_FAIL"; }
gate_could_not_run() { echo "COULD-NOT-RUN: $*"; exit "$GATE_COULD_NOT_RUN"; }

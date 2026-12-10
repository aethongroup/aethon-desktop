#!/bin/sh
# The three exit codes a gate may use, in one place.
#
# A gate that could not measure something must not be able to say "pass" or "fail" with the same
# number as a gate that measured it. The distinction the fleet needs is exactly three:
#
#   PASS             0  every claim this gate makes was measured and held
#   FAIL             1  something was measured and it is wrong
#   COULD_NOT_MEASURE 3  the gate could not look, so it claims nothing either way
#
# A gate sources this file and uses the names, rather than writing a bare number, so the three codes
# can be changed in one place and a gate that forgets to source it fails loudly instead of quietly
# inventing a fourth meaning for an exit code.
#
# Usage:  . "$(dirname "$0")/../../ci/gate-codes.sh"   (path depends on the gate's depth)
#
# 2 is deliberately not used: it was both a usage refusal and a could-not-measure in older gates, and
# a reader could not tell which. A usage refusal is FAIL: the caller asked for something wrong.

GATE_PASS=0
GATE_FAIL=1
GATE_COULD_NOT_MEASURE=3

# gate_codes_loaded: a gate can call this in its first lines to prove it read the file rather than
# assuming the numbers. Prints nothing and returns 0.
gate_codes_loaded() {
  [ "${GATE_PASS:-}" = "0" ] && [ "${GATE_FAIL:-}" = "1" ] && [ "${GATE_COULD_NOT_MEASURE:-}" = "3" ] || {
    echo "FAIL: gate-codes.sh did not load the three codes, so this gate cannot report a verdict" >&2
    return 1
  }
}

#!/usr/bin/env bash
# A starved machine cannot judge a launch, and the gate must say so instead of going red.
#
# Run 48482948017 went red on the opening row and on the data marker while its own strip was sampling
# at 2042 ms a frame and one frame's shutter was 14340 ms. The rows were right about what they saw and
# wrong about what it meant: a launch cannot be resolved at that rate, so a missing marker there is a
# fact about the box, not about the page.
#
# This runs the real block out of run.sh against planted rates, and checks all three directions, so it
# can fail for the right reason if the block is ever rebuilt wrong:
#   2042 ms a frame -> starved (the run that went red)
#    420 ms a frame -> ok      (a quiet emulator, and a launch can be judged)
#   nothing read    -> unread  (no strip ran: the content-ready-only mode, which must not refuse)
set -uo pipefail
cd "$(dirname "$0")/../../.." || exit 2
SRC=almahdy-android-src/gate/run.sh
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

awk '/^LAUNCH_RATE_MAX=/{f=1} f{print} f&&/so the launch rows are/{exit}' "$SRC" > "$TMP/block.sh"
[ -s "$TMP/block.sh" ] || { echo "FAIL: the launch-rate block was not found in $SRC"; exit 1; }

check() {  # check <planted rate> <expected>
  local got
  got=$(STRIP_RATE="$1" bash -c '. "$1" >/dev/null; printf "%s" "$LAUNCH_MACHINE"' _ "$TMP/block.sh" 2>/dev/null)
  if [ "$got" = "$2" ]; then
    echo "  rate=${1:-unread} -> $got (expected $2) ok"
  else
    echo "FAIL: rate=${1:-unread} gave '$got', expected '$2'"
    return 1
  fi
}

fail=0
check 2042 starved || fail=1
check 420  ok      || fail=1
check ''   unread  || fail=1

# And the other direction, so the test is not just a string comparison: the three launch rows must
# actually consult it. A block that computes the state and never uses it would pass the checks above.
USES=$(grep -c 'LAUNCH_MACHINE" = "starved"' "$SRC" || true)
[ "$USES" -ge 3 ] || { echo "FAIL: only $USES launch row(s) consult LAUNCH_MACHINE, expected 3 (opening, data, cap)"; fail=1; }
echo "launch rows consulting the machine state: $USES"

[ "$fail" = "0" ] && echo "PASS: a starved machine refuses the launch rows, a quiet one judges them, and no strip means no refusal"
exit "$fail"

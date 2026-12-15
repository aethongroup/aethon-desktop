#!/usr/bin/env bash
# Run feed-readback.mjs and translate its exit code into a step conclusion.
#
# feed-readback speaks the repo's contract: 0 pass, 1 fail, 3 could not measure. GitHub's runner knows
# only pass or fail, so a step that calls the script directly turns "the pointer is behind, it may still
# be catching up" into a red. That happened three times on 2026-12-15 alone, and a red everyone learns to
# read as "that one again" is worse than no check at all.
#
#   bash tools/release/feed-readback-step.sh "<label>" -- --product lucid --os linux --version 1.10.56
#
# The label is what the warning annotation says, so it names the question rather than the script.
# COULD-NOT-MEASURE IS NOT A PASS. This wrapper used to hand 3 to gate-exit.sh, which turns it green with a
# warning annotation, and on 2026-12-15 that made a step green that had measured nothing at all: the feed
# readback ran with an empty --version, printed "FAIL --version is required (exit 3: nothing was measured)"
# and the job passed. The rule settled for the device gate applies here too - a step that could not get its
# evidence has not answered the question. So 0 is a pass, 1 is a failure, and 3 is a failure that says in as
# many words that nothing was measured, carrying the instrument's own line so a reader at 2am can tell a
# wrong feed from a blind instrument. The number is printed, not a word, because the number is the contract.
set -uo pipefail
label="${1:-the download feed}"; shift || true
[ "${1:-}" = "--" ] && shift
log=$(mktemp)
node tools/release/feed-readback.mjs "$@" 2>&1 | tee "$log"
rc=${PIPESTATUS[0]}
case "$rc" in
  0)
    rm -f "$log"
    echo "feed-readback-step: exit 0 - $label"
    exit 0 ;;
  1)
    echo "FAIL: $label reported a failure (exit 1) - the feed answered something this publish cannot explain."
    rm -f "$log"
    exit 1 ;;
  3)
    SENT=$(grep -E '^feed-readback: (COULD-NOT-MEASURE|NOT-YET|FAIL)' "$log" | tail -1)
    [ -n "$SENT" ] || SENT=$(grep -v '^[[:space:]]*$' "$log" | tail -1)
    echo "COULD-NOT-MEASURE (exit 3): $label was not measured, so this step is not green."
    [ -n "$SENT" ] && echo "  the instrument's own line: $SENT"
    rm -f "$log"
    exit 3 ;;
  *)
    echo "FAIL: $label exited $rc, which is not 0 (pass), 1 (fail) or 3 (could not measure). An exit code nobody planned for is a defect in the tooling, not a result."
    rm -f "$log"
    exit 1 ;;
esac

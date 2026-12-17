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
# FOUR EXIT CODES, FOUR CONCLUSIONS. 0 is a pass. 1 is a wrong pointer (the feed names something this
# publish cannot explain) and is red. 3 is a blind instrument and is red. 4 is a pointer that is merely
# behind and is GREEN with "published, feed pending" - the release is real, the pointer is late, and a
# person cannot act on late. Before this, behind and blind were both 3 and both went red: on 2026-12-16
# the LUCID mac leg published both dmgs, the feed caught up minutes later, and the run read as a failure.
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
  4)
    # Behind, not wrong. The release this run published is real and the feed's pointer has not caught up
    # yet; the readback printed the pointer's own version and date. That is a state a person should be
    # able to see and cannot act on, so the step is green and says so in as many words - a red here is
    # how three correct releases on 2026-12-15 and 16 taught everyone to ignore red.
    SENT=$(grep -E '^feed-readback: (NOT-YET)' "$log" | tail -1)
    [ -n "$SENT" ] || SENT=$(grep -v '^[[:space:]]*$' "$log" | tail -1)
    # STRICT, for a caller that cannot be green while the route is missing. The publish step of each leg
    # now asks for the rebuild and waits inside the same job that publishes, so by the time it gets here
    # the pointer has had its whole wait. A pointer still behind at that point means this publish left a
    # release public and unservable, which is the 1.10.68 window: the release was public at 12:38:18Z and
    # the rows named 1.10.67 until 12:42:09Z. The four-green rule below stays the default, because for the
    # feed job - which runs after publishing by design - late really is not wrong.
    if [ "${FEED_READBACK_STRICT:-0}" = "1" ]; then
      echo "FAIL: $label - the feed still does not name what this run published, after asking for a rebuild and waiting. The release is public and a client asking for it would be handed nothing."
      [ -n "$SENT" ] && echo "  the instrument's own line: $SENT"
      rm -f "$log"
      exit 1
    fi
    echo "PUBLISHED, FEED PENDING (exit 4): $label - the feed is readable and still names an older version. Nothing about this release is wrong; the pointer has not caught up."
    [ -n "$SENT" ] && echo "  the instrument's own line: $SENT"
    echo "::notice title=published, feed pending::$label - the feed still names an older version. The release is published; only the pointer is late."
    rm -f "$log"
    exit 0 ;;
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

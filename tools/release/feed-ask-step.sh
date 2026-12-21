#!/usr/bin/env bash
# Run ask-feed-rebuild.sh and turn its exit code into a step conclusion.
#
#   bash tools/release/feed-ask-step.sh "<label>" --
#
# ask-feed-rebuild.sh dispatches the download feed's rebuild and then waits for the feed to carry what
# this run published. Its answer is one of four things, and GitHub's runner knows only pass or fail, so
# calling it directly under `set -e` turned the fourth one into a red:
#
#   0  the feed carries the release. Pass.
#   1  the feed answered something this publish cannot explain - a wrong pointer, or a dispatch that was
#      refused. Red, because it is a fact.
#   3  the feed could not be read at all. Red: a blind instrument has not answered the question.
#   4  the feed is readable and still names an older release. The pointer is behind: not a wrong publish,
#      and not a finished one. RED by default, because the release exists and nobody can install it yet.
#   5  the rebuild that writes the feed never got a runner, so the feed was never asked. Also RED - nobody
#      can install the release yet - but it is a different fact, and it says so: the release is not at
#      fault and re-running this gate will not help until the queue moves.
#
# Case 4 has been both ways, and the current rule is the second one. On 2026-12-16 LUCID 1.10.65's Windows
# leg went red on lateness while the release was public and correct, so 4 was made green with "published,
# feed pending" in as many words. Then on 2026-12-17, three publishes (1.1.7 against 1.1.6, 1.1.9 against
# 1.1.8, 1.1.10 against 1.1.9) printed that notice, exited 0, and the run read as DONE while the route
# still handed out the previous version - which is the worse failure of the two, because a green run stops
# anyone looking. So 4 is red unless the lane says FEED_ACCEPT_BEHIND=1, and a lane that says it inherits
# that decision for every cut after it.
#
# This header said "GREEN, with published, feed pending" until 2026-12-20, a day after the code changed
# under it, and almahdy 1.0.32's publish went red while a reader of the header would have called it green.
#
# 4 means "behind" here and not gate-exit.sh's "not applicable": the two are different facts and the words
# say which one this is. A caller that needs the gate contract for something else keeps gate-exit.sh.
set -uo pipefail

conclusion_for() {
  case "$1" in
    0) printf 'pass\n' ;;
    1) printf 'fail\n' ;;
    3) printf 'blind\n' ;;
    4) printf 'behind\n' ;;
    5) printf 'queued\n' ;;
    *) printf 'defect\n' ;;
  esac
}

if [ "${1:-}" = "--self-test" ]; then
  F=0
  check() { # <wanted conclusion> <exit code>
    got=$(conclusion_for "$2")
    if [ "$got" = "$1" ]; then echo "PASS self-test: exit ${2:-<empty>} -> $got"
    else echo "SELF-TEST FAIL: exit ${2:-<empty>} wanted $1, got $got"; F=$((F+1)); fi
  }
  check pass 0
  check fail 1
  check blind 3
  check behind 4
  check queued 5
  # An exit code nobody planned for is a defect in the tooling, not a result, and it must not pass.
  check defect 2
  check defect 6
  check defect 78
  check defect ''
  [ "$F" = 0 ] && { echo "self-test: 9 of 9 mappings correct"; exit 0; }
  echo "self-test: $F mapping(s) wrong"; exit 1
fi

label="${1:-the download feed}"; shift || true
[ "${1:-}" = "--" ] && shift

log=$(mktemp)
# FEED_REASK=1 routes the ask through feed-reask.sh, which re-asks a "behind" answer a bounded number of
# times before accepting it. Off by default: a lane that has not chosen a ceiling should not acquire one.
if [ "${FEED_REASK:-0}" = "1" ]; then
  bash tools/release/feed-reask.sh "$@" 2>&1 | tee "$log"
else
  bash tools/release/ask-feed-rebuild.sh "$@" 2>&1 | tee "$log"
fi
rc=${PIPESTATUS[0]}
conclusion=$(conclusion_for "$rc")

case "$conclusion" in
  pass)
    rm -f "$log"
    echo "feed-ask-step: exit 0 - $label"
    exit 0 ;;
  fail)
    SENT=$(grep -E '^(FAIL|COULD-NOT-RUN)' "$log" | tail -1)
    [ -n "$SENT" ] || SENT=$(grep -v '^[[:space:]]*$' "$log" | tail -1)
    echo "FAIL: $label reported a failure (exit 1) - the feed answered something this publish cannot explain."
    [ -n "$SENT" ] && echo "  the instrument's own line: $SENT"
    rm -f "$log"
    exit 1 ;;
  behind)
    SENT=$(grep -E '^NOT-YET' "$log" | tail -1)
    [ -n "$SENT" ] || SENT=$(grep -v '^[[:space:]]*$' "$log" | tail -1)
    # A publish is not finished while the route still names the previous version: the release exists and
    # nobody can install it. Measured three times on 2026-12-17 (1.1.7 against 1.1.6, 1.1.9 against 1.1.8,
    # 1.1.10 against 1.1.9) - each time this branch printed a notice, exited 0, and the run read as done.
    # A lane that has decided a late pointer is acceptable says so with FEED_ACCEPT_BEHIND=1; nothing is
    # accepted by default, because the default is what the next lane inherits.
    if [ "${FEED_ACCEPT_BEHIND:-0}" = "1" ]; then
      echo "PUBLISHED, FEED PENDING and accepted (FEED_ACCEPT_BEHIND=1): $label - the feed is readable and still names an older release."
      [ -n "$SENT" ] && echo "  the instrument's own line: $SENT"
      rm -f "$log"
      exit 0
    fi
    echo "FAIL: $label - the release is published and the feed still names an older one, so what was just published is not installable yet. This is not done."
    [ -n "$SENT" ] && echo "  the instrument's own line: $SENT"
    echo "::error title=published but not on the route::$label - the feed still names an older release."
    rm -f "$log"
    exit 1 ;;
  queued)
    SENT=$(grep -E '^QUEUED' "$log" | tail -1)
    [ -n "$SENT" ] || SENT=$(grep -v '^[[:space:]]*$' "$log" | tail -1)
    echo "FAIL: $label - the rebuild that writes the feed never got a runner, so the feed was never asked to carry the release. The release is public and its bytes are unchanged; this red is about the queue."
    [ -n "$SENT" ] && echo "  the instrument's own line: $SENT"
    echo "::error title=the feed rebuild never ran::$label - the rebuild sat queued for the whole window, so the feed was never asked."
    rm -f "$log"
    exit 1 ;;
  blind)
    SENT=$(grep -E '^(COULD-NOT-RUN|COULD-NOT-MEASURE|NOT-YET|FAIL)' "$log" | tail -1)
    [ -n "$SENT" ] || SENT=$(grep -v '^[[:space:]]*$' "$log" | tail -1)
    echo "COULD-NOT-MEASURE (exit 3): $label was not measured, so this step is not green."
    [ -n "$SENT" ] && echo "  the instrument's own line: $SENT"
    rm -f "$log"
    exit 3 ;;
  *)
    echo "FAIL: $label exited $rc, which is not 0 (pass), 1 (fail), 3 (could not measure) or 4 (behind). An exit code nobody planned for is a defect in the tooling, not a result."
    rm -f "$log"
    exit 1 ;;
esac

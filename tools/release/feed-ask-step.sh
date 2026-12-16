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
#   4  the feed is readable and still names an older release. The pointer is behind, which is lateness,
#      not a wrong publish. GREEN, with "published, feed pending" in as many words.
#
# The fourth case is why this file exists. On 2026-12-16 LUCID 1.10.65's Windows leg published its exe,
# asked the feed, waited the bound, and went red on "the feed ... was readable for 900s and did not carry
# lucid-desktop-v1.10.65" while the release was public and correct. A person cannot act on late, and a red
# nobody can act on is how a real one gets ignored.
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
  # An exit code nobody planned for is a defect in the tooling, not a result, and it must not pass.
  check defect 2
  check defect 5
  check defect 78
  check defect ''
  [ "$F" = 0 ] && { echo "self-test: 8 of 8 mappings correct"; exit 0; }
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
    echo "PUBLISHED, FEED PENDING (exit 4): $label - the feed is readable and still names an older release. Nothing about this publish is wrong; the pointer has not caught up."
    [ -n "$SENT" ] && echo "  the instrument's own line: $SENT"
    echo "::notice title=published, feed pending::$label - the feed still names an older release. The release is published; only the pointer is late."
    rm -f "$log"
    exit 0 ;;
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

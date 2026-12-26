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
#      and not a finished one. PENDING by default - a warning annotation, neither a pass nor a failure -
#      naming the route, the version it serves, the version published and how long the wait was, because a
#      published release whose feed has not caught up is not a failed publish. It becomes a FAILURE when
#      FEED_PENDING_BOUND_SECONDS is set and the wait has reached it, when FEED_PENDING_IS_FAIL=1, or at
#      the fleet's own longer bound: the daily cross-check reports a published release with no row in the
#      feed as MISSING ROW, so a pointer that never catches up is named there by name. A lane that wants
#      the old red says FEED_PENDING_IS_FAIL=1; a lane that has decided late is fine says
#      FEED_ACCEPT_BEHIND=1 and gets the accepted line instead.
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

# A name a caller forgot must not turn a verdict into a crash. Measured 2026-12-23 on IDENT android
# run 51239044876: this wrapper printed the correct PENDING line - "the release is published and the
# route has not caught up yet. This is not done and it is not a failure." - and then died on
# "feed-ask-step.sh: line 151: FEED_ROUTE_BASE: unbound variable", so a PENDING reported as a red and
# four steps after it were skipped. The route is named when the lane passes it; when it does not, the
# line says so and the verdict stands. Lanes should still pass it (FEED_ROUTE_BASE=${{ vars.DL_WORKER_HOST }}).
FEED_ROUTE_BASE="${FEED_ROUTE_BASE:-}"

# The three-state decision for a pointer that is behind, in one place so it can be tested rather than
# read: accepted (a lane said late is fine), fail (a stated bound expired, or the lane wants the old red),
# pending (the release is real and the feed has not caught up - neither green nor red).
behind_verdict() { # <waited-seconds> <bound-seconds-or-empty> <accept> <pending-is-fail>
  local waited="$1" bound="$2" accept="$3" pif="$4"
  if [ "$accept" = "1" ]; then echo accepted; return; fi
  if [ "$pif" = "1" ]; then echo fail; return; fi
  case "$bound" in
    ''|*[!0-9]*) ;;
    *) [ "$waited" -ge "$bound" ] 2>/dev/null && { echo fail; return; } ;;
  esac
  echo pending
}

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
  # The three-state decision, including the two ways a pending pointer must become a failure.
  vcheck() { # <want> <waited> <bound> <accept> <pif>
    got=$(behind_verdict "$2" "$3" "$4" "$5")
    if [ "$got" = "$1" ]; then echo "PASS self-test: behind waited=$2 bound=${3:-none} accept=$4 pending-is-fail=$5 -> $got"
    else echo "SELF-TEST FAIL: wanted $1, got $got (waited=$2 bound=${3:-none} accept=$4 pending-is-fail=$5)"; F=$((F+1)); fi
  }
  vcheck pending 300 '' 0 0
  vcheck pending 300 7200 0 0
  vcheck fail 7200 7200 0 0
  vcheck fail 8000 7200 0 0
  vcheck fail 300 '' 0 1
  vcheck accepted 300 '' 1 0
  vcheck accepted 9999 7200 1 1
  vcheck pending 300 'abc' 0 0
  [ "$F" = 0 ] && { echo "self-test: 9 of 9 mappings and 8 of 8 behind decisions correct"; exit 0; }
  echo "self-test: $F case(s) wrong"; exit 1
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
# THE EXIT CODE IT RECEIVED, SAID OUT LOUD. On 2026-12-23 IDENT's step printed the ask script's own NOT-YET
# line and then failed, and nothing in the run said which exit code the script had given - so two lanes spent
# an hour inferring whether it was "behind" (4, not red) or "failed" (1, red) from the message rather than
# from the number. One line here makes the next occurrence answer itself.
echo "feed-ask-step: ask-feed-rebuild exited $rc -> $conclusion"

# A QUEUED REBUILD IS A FACT ABOUT THE QUEUE, AND IT IS WORTH ONE RE-ASK. Measured 2026-12-26: three
# publishes in one morning - ORION, Al-Hayat Room and LUCID - each sat out the whole window with the rebuild
# still queued, and each went red over a release that was public and complete. One bounded re-ask gives the
# queue a second chance without turning the step into a wait; after that the red stands and says which fact
# it is. FEED_REASK_ON_QUEUED=0 turns it off for a caller that would rather fail fast.
if [ "$conclusion" = "queued" ] && [ "${FEED_REASK_ON_QUEUED:-1}" = "1" ]; then
  echo "feed-ask-step: the rebuild never got a runner in the first window; asking once more before this becomes a red"
  log2=$(mktemp)
  bash tools/release/ask-feed-rebuild.sh "$@" 2>&1 | tee "$log2"
  rc2=${PIPESTATUS[0]}
  conclusion2=$(conclusion_for "$rc2")
  echo "feed-ask-step: second ask exited $rc2 -> $conclusion2"
  log="$log2"; rc="$rc2"; conclusion="$conclusion2"
fi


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
    # How long the instrument actually waited, read from its own line rather than assumed.
    WAITED=$(grep -oE 'after [0-9]+s|for [0-9]+s' "$log" | tail -1 | grep -oE '[0-9]+' | head -1)
    [ -n "$WAITED" ] || WAITED=0
    # What the route is serving, so a pending line names the thing a person would be handed.
    SERVES=$(printf '%s' "$SENT" | sed -n 's/.*route answers [^ ]* \([^ ,]*\).*/\1/p')
    [ -n "$SERVES" ] || SERVES=unknown
    verdict=$(behind_verdict "$WAITED" "${FEED_PENDING_BOUND_SECONDS:-}" "${FEED_ACCEPT_BEHIND:-0}" "${FEED_PENDING_IS_FAIL:-0}")
    case "$verdict" in
      accepted)
        echo "PUBLISHED, FEED PENDING and accepted (FEED_ACCEPT_BEHIND=1): $label - the feed is readable and still names an older release."
        [ -n "$SENT" ] && echo "  the instrument's own line: $SENT"
        rm -f "$log"
        exit 0 ;;
      pending)
        # NOT GREEN AND NOT RED. The release is public and correct; the pointer has not caught up. A pass
        # here would read as done - the 2026-12-17 mistake - and a red here is what taught everyone to
        # ignore this step: on 2026-12-22 EON's 1.12.35 published at 04:47:53, the feed named 1.12.34 for
        # the whole 900 s window, and the feed caught up on its own minutes later. So the step says
        # PENDING, names what it is waiting for and for how long, and turns neither green nor red.
        echo "PENDING: $label - the release is published and the route has not caught up yet. This is not done and it is not a failure."
        echo "  route: ${FEED_ROUTE_BASE:-the route base this lane did not set}/version/${FEED_PRODUCT:-?}/${FEED_OS:-?} serves ${SERVES}; this publish released ${FEED_VERSION:-the version above}"
        echo "  waited: ${WAITED}s"
        [ -n "$SENT" ] && echo "  the instrument's own line: $SENT"
        if [ -n "${FEED_PENDING_BOUND_SECONDS:-}" ]; then
          echo "  this becomes a failure at ${FEED_PENDING_BOUND_SECONDS}s of waiting; it is at ${WAITED}s."
        else
          echo "  no bound is set on this lane, so it stays PENDING until the feed carries the release; the daily cross-check reports a published release with no row in the feed as MISSING ROW, and that is where a pointer that never catches up becomes a failure by name."
        fi
        echo "::warning title=published, feed pending::$label - the release is published and the route still names an older version. Not done, not failed."
        rm -f "$log"
        exit 0 ;;
      *)
        echo "FAIL: $label - the release is published and the feed still names an older one after ${WAITED}s, so what was just published is not installable yet."
        [ -n "$SENT" ] && echo "  the instrument's own line: $SENT"
        echo "::error title=published but not on the route::$label - the feed still names an older release."
        rm -f "$log"
        exit 1 ;;
    esac ;;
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

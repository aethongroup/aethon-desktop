#!/usr/bin/env bash
# Does this push carry a change the room's page can see?
#
# WHY THIS EXISTS. The room-web workflow used to answer that question with its push trigger: paths named
# alhayat-room/** and nothing else, so a change to a check or to the workflow itself started nothing - and
# the check could not be made to say anything different (measured 2026-12-29: the commit that added the
# notes-store check never ran it). Widening the trigger instead would re-create the other measured failure:
# this workflow ran 250 times in 14.6 hours when tools/** was watched, and every run made a throwaway
# account on the live Worker.
#
# So the trigger is broad and THIS decides. It answers one question - did the payload move - and prints the
# answer with its reason. The deploy jobs are gated on it; the checks are not, so a check change exercises
# the check and publishes nothing.
#
# Exit is always 0: a "no" is an answer, not a failure. The caller reads payload=true|false.
set -u
BEFORE="${1:-}"; HEAD="${2:-}"; shift 2 2>/dev/null || true
if [ -z "$BEFORE" ] || [ -z "$HEAD" ]; then
  echo "payload=true"; echo "payload-changed: no before-commit to compare (a dispatch, or a first push on a branch), so this assumes the payload may have moved rather than assuming it did not"; exit 0
fi
if ! git cat-file -e "$BEFORE^{commit}" 2>/dev/null; then
  echo "payload=true"; echo "payload-changed: the before-commit $BEFORE is not in this clone, so the diff cannot be computed; assuming the payload moved"; exit 0
fi
CHANGED=$(git diff --name-only "$BEFORE" "$HEAD" 2>/dev/null || true)
if [ -z "$CHANGED" ]; then
  echo "payload=true"; echo "payload-changed: git answered with no paths at all for $BEFORE..$HEAD, which is not the same as nothing changed; assuming the payload moved"; exit 0
fi
HIT=$(printf '%s\n' "$CHANGED" | grep -E '^(alhayat-room/app/|alhayat-room-android-src/)' || true)
if [ -n "$HIT" ]; then
  echo "payload=true"
  echo "payload-changed: the payload moved - $(printf '%s\n' "$HIT" | wc -l | tr -d ' ') path(s) under alhayat-room/app or alhayat-room-android-src changed, first: $(printf '%s\n' "$HIT" | head -1)"
  exit 0
fi
echo "payload=false"
echo "payload-changed: nothing under alhayat-room/app or alhayat-room-android-src changed in this push ($(printf '%s\n' "$CHANGED" | wc -l | tr -d ' ') path(s) changed, none of them the payload), so this run checks and publishes nothing"
exit 0

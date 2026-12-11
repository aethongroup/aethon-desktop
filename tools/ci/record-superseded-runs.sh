#!/usr/bin/env bash
# Record, on every commit whose hygiene run was cancelled, which run superseded it.
#
# Workflow hygiene runs on every push with `cancel-in-progress: true`, so a fast push cancels the run
# before it. The cancelled run is visible in the checks list, but nothing on the commit says which run
# covered its tree, and "cancelled" reads as "unknown" to anyone who did not watch it happen. That is the
# one ending this fleet does not allow: not red, not green, and nothing left behind saying which.
#
# So the run that supersedes writes the record, on the commit it superseded: a commit status with the
# context hygiene/superseded, the run id and the commit that run was created for, and a link to it. The
# state is error, deliberately: it is not a pass and it is not a failure, and calling it either would be
# the lie this exists to prevent. A reader on the old commit clicks once and lands on the run that did
# cover their tree.
#
# Only ancestors of this run's commit are recorded: a cancelled run on another branch or on a commit
# that never reached this one is not covered by this run, and saying it was would be worse than silence.
#
# Usage: bash tools/ci/record-superseded-runs.sh [--dry]
# Exit: 0 recorded (or nothing to record), 1 the record could not be written.
set -uo pipefail

DRY=0
[ "${1:-}" = "--dry" ] && DRY=1

REPO=${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}
SHA=${GITHUB_SHA:?GITHUB_SHA is required}
RUN=${GITHUB_RUN_ID:?GITHUB_RUN_ID is required}
BRANCH=${GITHUB_REF_NAME:-main}
CONTEXT=hygiene/superseded
LINK="https://github.com/$REPO/actions/runs/$RUN"

api() { gh api "$@"; }

# pagination-cap-ok: one page of the 100 most recent runs on purpose, not the whole history - this
# workflow runs on every push (199 runs in eight hours on 2026-12-10), and a cancelled run older than
# the last 100 is left unrecorded rather than recorded wrongly. The error is one-way: a truncated list
# can only leave a commit without a record, never put a record on a commit this run did not cover,
# because every candidate is checked for ancestry before anything is written. In practice the run this
# one supersedes is the first or second entry.
cancelled=$(api "repos/$REPO/actions/workflows/workflow-hygiene.yml/runs?branch=$BRANCH&per_page=100" \
  --jq '.workflow_runs[] | select(.conclusion=="cancelled") | "\(.id) \(.head_sha)"') || {
  echo "FAIL: could not read this workflow's runs, so no supersession could be recorded"; exit 1; }

recorded=0
skipped=0
while read -r id sha; do
  if [ -z "${id:-}" ] || [ -z "${sha:-}" ]; then continue; fi
  [ "$sha" = "$SHA" ] && continue
  # Ancestry by the API, not by git: the checkout is shallow and merge-base on a shallow clone answers
  # "no" for a base that really is behind.
  status=$(api "repos/$REPO/compare/$sha...$SHA" --jq '.status' 2>/dev/null) || status=""
  if [ "$status" != "ahead" ]; then
    skipped=$((skipped + 1)); continue
  fi
  already=$(api "repos/$REPO/commits/$sha/statuses?per_page=100" \
    --jq "[.[] | select(.context==\"$CONTEXT\")] | length" 2>/dev/null) || already=""
  if [ "$already" != "0" ]; then
    skipped=$((skipped + 1)); continue
  fi
  desc="superseded by run $RUN on ${SHA:0:7}, which covers this commit"
  if [ "$DRY" = "1" ]; then
    echo "would record on ${sha:0:7}: $CONTEXT error - $desc -> $LINK"
    recorded=$((recorded + 1)); continue
  fi
  if api -X POST "repos/$REPO/statuses/$sha" -f state=error -f context="$CONTEXT" \
       -f description="$desc" -f target_url="$LINK" >/dev/null 2>&1; then
    echo "recorded on ${sha:0:7}: run $id was cancelled, this run ($RUN on ${SHA:0:7}) covers its tree"
    recorded=$((recorded + 1))
  else
    echo "FAIL: could not write the supersession record on $sha (cancelled run $id), so that commit still"
    echo "      has no record of which run covered it"
    exit 1
  fi
done <<< "$cancelled"

echo "supersession record: $recorded written, $skipped left alone (already recorded, not an ancestor, or this run's own commit)"

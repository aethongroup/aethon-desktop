#!/usr/bin/env bash
# Record, on every commit whose hygiene run was cancelled, which completed run covered its tree.
#
# Workflow hygiene runs on every push with `cancel-in-progress: true`, so a fast push cancels the run
# before it. The cancelled run is visible in the checks list, but nothing on the commit says which run
# covered its tree, and "cancelled" reads as "unknown" to anyone who did not watch it happen. That is the
# one ending this fleet does not allow: not red, not green, and nothing left behind saying which.
#
# The rule this holds, and the mistake it was corrected for on 11 December within minutes of shipping:
#
#   Only a run that has concluded may be named. The first version of this script named the run it was
#   executing inside - "superseded by run 48702399398" - and that run was then itself cancelled, so the
#   record pointed at a cancelled run: the exact silence it exists to end, one hop further away and
#   harder to see. A conclusion is immutable; a running job's future is not. So this writes, for each
#   cancelled commit, the newest run that already finished (success or failure) and covers that commit,
#   with the conclusion it reached, and it says plainly when there is none yet.
#
# The state is error in both cases, deliberately: the commit itself was never measured on its own, and
# calling it a pass would be the lie this exists to prevent. The conclusion of the covering run goes in
# the description, so a reader sees both facts in one line: this commit had no run of its own, and the
# run that did cover its tree said success or failure.
#
# Coverage means ancestry, checked through the compare API because the checkout is shallow and
# merge-base on a shallow clone answers "no" for a base that really is behind. A cancelled run on a
# commit that never reached main is not covered by a run on main, and saying it was would be worse than
# silence.
#
# A candidate cap applied newest-first starved the oldest commits: with 87 cancelled runs and a cap of 25,
# the newest dozen are always uncovered and burned the budget, so a commit from twenty minutes earlier was
# never looked at - the record that named a cancelled run on c3f9220a6 survived two completed runs because
# of it. So there is no candidate cap now. Every cancelled run on the page is examined, each for the price
# of one status read, and the work that costs API calls - compares and writes - happens only for commits
# that are unsettled. Writes are capped instead, and a commit left over says so.
#
# Usage: bash tools/ci/record-superseded-runs.sh [--dry]
# Exit: 0 recorded, or nothing to record, 1 a record could not be written.
set -uo pipefail

DRY=0
[ "${1:-}" = "--dry" ] && DRY=1

REPO=${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}
SHA=${GITHUB_SHA:?GITHUB_SHA is required}
RUN=${GITHUB_RUN_ID:?GITHUB_RUN_ID is required}
BRANCH=${GITHUB_REF_NAME:-main}
CONTEXT=hygiene/superseded
MAX_WRITES=40          # a bound on writes per run, printed when it bites; reads are not capped
MAX_COVER_SEARCH=3     # how many completed runs back to look for one that covers a commit

api() { gh api "$@"; }

# One page of the 100 most recent runs on purpose, not the whole history - this workflow runs on every
# push (199 runs in eight hours on 2026-12-10), and a cancelled run older than the last 100 is left
# unrecorded rather than recorded wrongly. The error is one-way: a truncated list can only leave a
# commit without a record, never put a record on a commit no completed run covered, because ancestry is
# checked before anything is written. In practice the run this one supersedes is the first or second.
# pagination-cap-ok: a hundred runs is the bound, and a commit past it keeps no record rather than a wrong one.
# Both workflows, because the push path is not the sweep's: reading only workflow-hygiene.yml's runs would
# leave the commonest cancelled run in the repository unrecorded, which is the same name-change trap the
# reporter fell into an hour earlier. On 2026-12-12 the push path moved from workflow-hygiene-push.yml
# into hygiene-checks.yml, and this line moved with it - a reader keyed by a filename is exactly what the
# merge had to keep working.
runs=$({ api "repos/$REPO/actions/workflows/workflow-hygiene.yml/runs?branch=$BRANCH&per_page=100" \
  --jq '.workflow_runs[] | "\(.id) \(.head_sha) \(.conclusion // "running") \(.created_at)"'
        api "repos/$REPO/actions/workflows/hygiene-checks.yml/runs?branch=$BRANCH&per_page=100" \
  --jq '.workflow_runs[] | "\(.id) \(.head_sha) \(.conclusion // "running") \(.created_at)"'; }) || {
  echo "COULD-NOT-RUN: could not read the hygiene runs on $BRANCH, so no supersession was recorded and nothing about these commits was written"; exit 3; }

# A conclusion is a verdict; anything else, including cancelled, timed_out and a run still going, is not.
completed=$(printf '%s\n' "$runs" | awk '$3=="success" || $3=="failure"')
# Oldest first, deliberately. The newest commits are the ones whose covering run will change again in a
# minute; the oldest are settled, and under a write cap they are the ones that would starve.
cancelled=$(printf '%s\n' "$runs" | awk '$3=="cancelled"' | tac)
# Counted with awk because `grep -c .` exits 1 when it counts zero, and the `|| true` that used to sit
# there turned a count into a value that is zero whether nothing matched or the grep itself failed. A
# record that says "no cancelled runs" when it means "the count did not happen" is the same silence this
# script exists to end, in its own output.
count_lines() { awk 'NF { n++ } END { print n + 0 }'; }
n_completed=$(printf '%s\n' "$completed" | count_lines)
n_cancelled=$(printf '%s\n' "$cancelled" | count_lines)
echo "supersession record: $n_completed completed run(s) to name, $n_cancelled cancelled run(s) to look at"

written=0; already=0; uncovered=0; considered=0; left_over=0
while read -r cid csha _cancelled_conclusion ccreated; do
  if [ -z "${cid:-}" ] || [ -z "${csha:-}" ]; then continue; fi
  if [ "$csha" = "$SHA" ]; then continue; fi
  considered=$((considered + 1))

  # Did that run get as far as starting a job? A run cancelled in the queue measured nothing at all,
  # and "nothing measured" has to be written down rather than left to be inferred from an empty job
  # list a week later: an absent record and a record of absence are different facts.
  njobs=$(api "repos/$REPO/actions/runs/$cid/jobs?per_page=1" --jq '.total_count' 2>/dev/null) || njobs=''
  [ -n "$njobs" ] || njobs=unknown

  # One read decides whether this commit needs anything at all. A record that already names a run which
  # has concluded is left alone: the older completed run still covers this commit, and rewriting it on
  # every push would put dozens of writes on the run for no new fact.
  existing=""
  # The jq program is a constant and the context stays data: a context holding a quote would otherwise change
  # the program instead of the value it compares against, and this script builds contexts out of check names.
  if ! statuses=$(api "repos/$REPO/commits/$csha/statuses?per_page=100" \
       --jq '.[] | "\(.context)\t\(.description // "")"' 2>/dev/null); then
    echo "note: could not read the statuses already on ${csha:0:7}, so this record is written without knowing what is there - a second record on one commit is harmless, a missing one is not"
    existing=""
  else
    # the statuses come newest first, so the first line that matches is the newest one, as `first` was
    existing=$(printf '%s\n' "$statuses" | awk -F'\t' -v want="$CONTEXT" '$1 == want { print $2; exit }')
  fi
  named=$(printf '%s' "$existing" | sed -n 's/.*covered by run \([0-9][0-9]*\).*/\1/p')
  if [ -n "$named" ] && printf '%s\n' "$completed" | awk '{print $1}' | grep -qx "$named"; then
    echo "already right ${csha:0:7}: $existing"
    already=$((already + 1)); continue
  fi

  # The newest completed run that could cover this commit: one created after the cancelled run, whose
  # head descends from the commit. A completed run created before the cancelled run cannot contain it, so
  # it is not worth a compare - that check is what keeps an uncovered commit from costing five calls.
  cover=""; conclusion=""; cover_sha=""; searched=0
  while read -r rid rsha rcon rcreated; do
    if [ -z "${rsha:-}" ]; then continue; fi
    if [ "${rcreated:-}" \< "${ccreated:-}" ]; then continue; fi
    searched=$((searched + 1))
    if [ "$searched" -gt "$MAX_COVER_SEARCH" ]; then break; fi
    status=""
    if ! status=$(api "repos/$REPO/compare/$csha...$rsha" --jq '.status' 2>/dev/null); then
      echo "note: the compare of ${csha:0:7} with ${rsha:0:7} failed, so run $rid is not counted as covering it"
      status=""
    fi
    if [ "$status" = "ahead" ]; then cover="$rid"; conclusion="$rcon"; cover_sha="$rsha"; break; fi
  done <<< "$completed"

  if [ -z "$cover" ]; then
    echo "uncovered ${csha:0:7}: run $cid was cancelled and no completed run in the last 100 covers it yet - this commit still has no verdict"
    uncovered=$((uncovered + 1)); continue
  fi

  if [ "$written" -ge "$MAX_WRITES" ]; then
    echo "left over ${csha:0:7}: needs a record ($cover concluded $conclusion) but this run has already written $written - the next completed run writes it"
    left_over=$((left_over + 1)); continue
  fi

  if [ "$njobs" = "0" ]; then
    desc="run $cid was cancelled before any job ran, nothing measured; the tree was covered by run $cover on ${cover_sha:0:7}, which concluded $conclusion"
  else
    desc="covered by run $cover on ${cover_sha:0:7}, which concluded $conclusion"
  fi
  # A status description is capped at 140 characters by the API, and a description cut in half is a
  # record that lies by omission, so the long form is trimmed here rather than by the API.
  if [ "${#desc}" -gt 140 ]; then desc="cancelled before any job ran, nothing measured; tree covered by run $cover on ${cover_sha:0:7} ($conclusion)"; fi
  if [ "$DRY" = "1" ]; then
    echo "would record on ${csha:0:7}: $CONTEXT error - $desc -> https://github.com/$REPO/actions/runs/$cover"
    written=$((written + 1)); continue
  fi
  if api -X POST "repos/$REPO/statuses/$csha" -f state=error -f context="$CONTEXT" \
       -f description="$desc" -f target_url="https://github.com/$REPO/actions/runs/$cover" >/dev/null 2>&1; then
    echo "recorded ${csha:0:7}: run $cid was cancelled, $desc"
    written=$((written + 1))
  else
    echo "FAIL: could not write the record on $csha (cancelled run $cid), so that commit still has nothing saying which run covered it"
    exit 1
  fi
done <<< "$cancelled"

echo "supersession record: $considered cancelled commit(s) examined, $written written, $already already right, $uncovered with no completed run covering them yet, $left_over left over"
if [ "$uncovered" -gt 0 ]; then
  echo "note: $uncovered commit(s) above are still without a verdict. That is the honest state - no completed run has covered their tree - and a later completed run will record them."
fi
if [ "$left_over" -gt 0 ]; then
  echo "note: $left_over commit(s) have a completed run covering them and no record yet. They are named above and the next completed run writes them."
fi

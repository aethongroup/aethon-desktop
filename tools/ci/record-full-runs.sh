#!/usr/bin/env bash
# Record, on the commit the hourly full run measured, what the measurement said - and on every commit since the
# last completed full run, which run covered its tree.
#
# Why this exists. On 2026-12-11 main took 33 commits in the hour and a full run took 142 seconds, so every
# push-triggered run lost the race by design and five consecutive runs were cancelled while a lane watched. The
# sweep that runs on a cron had a different problem: it finished, and its run 49066654724 was red in seventeen
# jobs for a day, and no commit said so, because a run writes its verdict in its own run page and nowhere else.
# A verdict nobody wrote down is not a verdict - "no record" reads as "nothing to see".
#
# Two records, and they are different facts:
#   - on the head this run measured, context hygiene/full with the state the two job sets reached. This commit
#     was measured, and this is what the measurement said.
#   - on each commit since the last completed full run, context hygiene/full with state error and a description
#     naming the run that covered its tree. Those commits have no full verdict of their own, and saying so is the
#     point. The state is error and never success, because the commit itself was not measured; the covering run's
#     conclusion goes in the description so a reader sees both facts in one line. That is the shape
#     hygiene/superseded already uses for a cancelled run, deliberately: one context, one meaning, everywhere.
#
# The base is the head of the last full run that concluded, not the previous commit. A full run on a schedule has
# no push behind it, and the commit before it is another lane's work: measuring "since the last full run" is the
# only reading that makes "no full verdict" mean anything. A cancelled full run is never a base - it measured
# nothing - so only success and failure count.
#
# Usage: bash tools/ci/record-full-runs.sh [--dry]
#        bash tools/ci/record-full-runs.sh --self-test
# Exit: 0 recorded, or nothing to record; 1 a record could not be written; 3 the run list could not be read.
set -uo pipefail

CONTEXT=hygiene/full
MAX_WRITES=40          # a bound on writes per run, printed when it bites; reads are not capped

api() { gh api "$@"; }

# The state for one commit, from the results of the job sets that ran. A set that was cancelled or skipped
# measured nothing, and nothing measured is error: it is not a red about the tree and it is certainly not a pass.
verdict_of() {
  local r any_nothing=0
  for r in "$@"; do
    case "$r" in
      failure) echo failure; return 0 ;;
      success) ;;
      *) any_nothing=1 ;;
    esac
  done
  if [ "$any_nothing" = 1 ]; then echo error; else echo success; fi
}

head_description() {  # verdict, per-push result, sweep result
  case "$1" in
    success) printf 'the full set passed: the per-push gates and the sweep, run %s' "$RUN" ;;
    failure) printf 'the full set failed on this commit: per-push gates %s, sweep %s' "$2" "$3" ;;
    *)       printf 'nothing was measured on this commit: per-push gates %s, sweep %s' "$2" "$3" ;;
  esac
}

covered_description() {  # covering run id, covering head, its conclusion
  printf 'no full run of its own; the tree was covered by run %s on %s, which concluded %s' "$1" "$2" "$3"
}

trim() {  # the API caps a description at 140 characters, and a description cut in half lies by omission
  local d=$1
  if [ "${#d}" -gt 140 ]; then printf '%s' "${d:0:137}..."; else printf '%s' "$d"; fi
}

write_status() {  # sha, state, description, target url
  if [ "$DRY" = "1" ]; then
    printf 'would record on %s: %s %s - %s -> %s\n' "${1:0:7}" "$CONTEXT" "$2" "$3" "$4"
    return 0
  fi
  if api -X POST "repos/$REPO/statuses/$1" -f state="$2" -f context="$CONTEXT" \
       -f description="$3" -f target_url="$4" >/dev/null 2>&1; then
    printf 'recorded %s: %s - %s\n' "${1:0:7}" "$2" "$3"
    return 0
  fi
  printf 'FAIL: could not write the %s record on %s, so that commit still has nothing saying what measured it\n' \
    "$CONTEXT" "$1"
  return 1
}

self_test() {
  local tmp bad=0 stub log abs
  abs=$(cd "$(dirname "$0")" && pwd)/$(basename "$0")
  tmp=$(mktemp -d) || { echo 'SELF-TEST FAIL: no temp dir'; return 1; }
  trap 'rm -rf "$tmp"' RETURN
  stub="$tmp/bin"; mkdir -p "$stub"
  log="$tmp/writes.log"

  # A stub gh that answers the run list from $tmp/runs.tsv and appends every write to $tmp/writes.log. The
  # script under test is the script that ships: only the network is replaced.
  cat > "$stub/gh" <<'STUB'
#!/bin/sh
for a in "$@"; do case "$a" in
  *actions/workflows/*/runs*) cat "$GH_STUB_RUNS" 2>/dev/null; exit 0 ;;
esac; done
for a in "$@"; do case "$a" in
  *statuses/*)
    sha=${a##*statuses/}; state=''; desc=''
    for b in "$@"; do
      case "$b" in
        state=*) state=${b#state=} ;;
        description=*) desc=${b#description=} ;;
      esac
    done
    printf '%s\t%s\t%s\n' "$sha" "$state" "$desc" >> "$GH_STUB_WRITES"
    exit 0 ;;
esac; done
exit 0
STUB
  chmod +x "$stub/gh"
  export GH_STUB_RUNS="$tmp/runs.tsv" GH_STUB_WRITES="$log"

  local repo="$tmp/tree"
  mkdir -p "$repo"
  ( cd "$repo" && git init -q . && git config user.email a@b && git config user.name a
    for n in 0 1 2 3; do echo "$n" > "f$n"; git add -A; git commit -qm "c$n"; done ) >/dev/null 2>&1
  local c1 c2 c3
  c1=$( cd "$repo" && git rev-parse HEAD~2 )
  c2=$( cd "$repo" && git rev-parse HEAD~1 )
  c3=$( cd "$repo" && git rev-parse HEAD )

  run_case() {  # name, runs.tsv content, FAST, SWEEP, expected writes (as sha state pairs), want exit
    local name=$1 runs=$2 fast=$3 sweep=$4 want=$5 wantrc=$6 out rc
    printf '%s' "$runs" > "$GH_STUB_RUNS"
    : > "$log"
    out=$( cd "$repo" && PATH="$stub:$PATH" GITHUB_REPOSITORY=a/b GITHUB_SHA="$c3" GITHUB_RUN_ID=999 \
      GITHUB_REF_NAME=main FAST_RESULT="$fast" SWEEP_RESULT="$sweep" bash "$abs" 2>&1 ); rc=$?
    local got
    got=$(awk -F'\t' '{ printf "%s %s;", substr($1,1,7), $2 }' "$log" 2>/dev/null)
    if [ "$got" != "$want" ] || [ "$rc" != "$wantrc" ]; then
      bad=$((bad + 1))
      printf '  WRONG %s: wanted [%s] exit %s, got [%s] exit %s\n%s\n' "$name" "$want" "$wantrc" "$got" "$rc" "$out"
    fi
  }

  # A covering run that concluded, so the commit before the head gets a record naming it and the head gets the
  # verdict. Two writes, in that order, and the covered one is error whatever the verdict was.
  run_case 'a head with a verdict and one commit covered by a completed run' \
    "$(printf '77\tfailure\t%s\n999\t\t%s\n' "$c1" "$c3")" success success \
    "$(printf '%s error;%s success;' "${c2:0:7}" "${c3:0:7}")" 0
  # A failed set is a failed commit, and the covered commit is still error rather than inheriting the failure.
  run_case 'a failed set' \
    "$(printf '77\tfailure\t%s\n' "$c1")" failure success \
    "$(printf '%s error;%s failure;' "${c2:0:7}" "${c3:0:7}")" 0
  # A set that never ran measured nothing: error on the head, and the description says which one.
  run_case 'a set that was cancelled' \
    "$(printf '77\tfailure\t%s\n' "$c1")" success cancelled \
    "$(printf '%s error;%s error;' "${c2:0:7}" "${c3:0:7}")" 0
  # The first completed full run has no base, so it records its own verdict and claims nothing about what came
  # before it - an empty list is not the same fact as a list of covered commits.
  run_case 'no earlier completed full run' '' success success \
    "$(printf '%s success;' "${c3:0:7}")" 0

  if [ "$bad" -ne 0 ]; then
    echo 'SELF-TEST FAIL'
    return 1
  fi
  echo 'SELF-TEST PASS: a completed run before this one becomes the base and every commit since it is recorded as' \
       'covered by it, naming the run and its conclusion; a commit this run measured carries the verdict of the' \
       'sets that ran, failure when one failed and error when one measured nothing; and a first full run records' \
       'only itself rather than claiming the commits before it'
  return 0
}

DRY=0
case "${1:-}" in
  --self-test) self_test; exit $? ;;
  --dry) DRY=1 ;;
esac

REPO=${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}
SHA=${GITHUB_SHA:?GITHUB_SHA is required}
RUN=${GITHUB_RUN_ID:?GITHUB_RUN_ID is required}
BRANCH=${GITHUB_REF_NAME:-main}
FAST=${FAST_RESULT:-unknown}
SWEEP=${SWEEP_RESULT:-unknown}

state=$(verdict_of "$FAST" "$SWEEP")
desc=$(trim "$(head_description "$state" "$FAST" "$SWEEP")")
echo "full run record: this run measured $SHA on $BRANCH; per-push gates $FAST, sweep $SWEEP, so $state"

# The newest completed full run, which is the commit the tree was last fully measured at. A cancelled run
# measured nothing and is skipped; a head that is not an ancestor of this commit is another branch's.
runs=$(api "repos/$REPO/actions/workflows/hygiene-full.yml/runs?branch=$BRANCH&per_page=20" \
  --jq '.workflow_runs[] | "\(.id)\t\(.conclusion // "")\t\(.head_sha)"') || {
  echo "COULD-NOT-RUN: could not read the full runs on $BRANCH, so the commits before this one were not recorded; this commit's own verdict is still written below"
  runs=''
}
base=''; base_run=''; base_concl=''
while IFS=$'\t' read -r rid rconcl rsha; do
  [ -n "${rid:-}" ] || continue
  [ "$rid" = "$RUN" ] && continue
  case "$rconcl" in success|failure) ;; *) continue ;; esac
  [ -n "${rsha:-}" ] || continue
  [ "$rsha" = "$SHA" ] && continue
  if git merge-base --is-ancestor "$rsha" "$SHA" 2>/dev/null; then
    base=$rsha; base_run=$rid; base_concl=$rconcl; break
  fi
done <<< "$runs"

written=0; left_over=0
if [ -z "$base" ]; then
  echo "no completed full run before this one is an ancestor of $SHA, so nothing before it has a full verdict to record - this is the first"
else
  # Oldest first: under a write cap the oldest commits are the ones that would starve, and the newest commits are
  # the ones whose covering run may still change.
  # Everything the base does not contain except this run's own head: the head is measured here, so it gets the
  # verdict rather than a "covered by" record, and a commit that carried both would say two things at once.
  commits=$(git rev-list --reverse "$base..$SHA" | awk -v me="$SHA" '$0 != me' | head -n "$((MAX_WRITES + 1))")
  n=$(printf '%s\n' "$commits" | awk 'NF { c++ } END { print c + 0 }')
  echo "commits since the last completed full run (${base:0:7}, run $base_run, concluded $base_concl): $n"
  for c in $commits; do
    if [ "$written" -ge "$MAX_WRITES" ]; then
      left_over=$((left_over + 1)); continue
    fi
    write_status "$c" error "$(trim "$(covered_description "$base_run" "${base:0:7}" "$base_concl")")" \
      "https://github.com/$REPO/actions/runs/$base_run" || exit 1
    written=$((written + 1))
  done
fi

# The head's own verdict last, so it is the newest record on the commit this run measured.
write_status "$SHA" "$state" "$desc" "https://github.com/$REPO/actions/runs/$RUN" || exit 1

echo "full run record: $written commit(s) recorded as covered, 1 verdict on the head, $left_over left over"
[ "$left_over" -gt 0 ] && echo "note: $left_over commit(s) beyond the $MAX_WRITES this run writes are named by the next completed full run"
exit 0

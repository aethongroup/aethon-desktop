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

RECORD=tools/ci/hygiene-full-known-reds.json

# The red jobs of this run, minus the reporter. The identity is the job name as the caller run names it, with the
# calling job's prefix dropped: the same job keeps the same identity whether it runs inside the sweep alone or
# inside the full run, and a rename of the calling job does not rewrite the record.
measured_reds() {
  # The read is the only thing that can fail here: grep -v selects nothing when a run has no red jobs, and under
  # pipefail that exit code would read as "the jobs could not be read" - a green run reported as could-not-run.
  local out
  out=$(gh api "repos/$REPO/actions/runs/$RUN/jobs?per_page=100" \
    --jq '.jobs[] | select(.conclusion == "failure") | .name') || return 1
  printf '%s\n' "$out" | grep -v -e 'Publish a red receipt' -e 'Publish a cancelled receipt' \
    | sed 's|^.* / ||' | sed '/^$/d' | sort -u
  return 0
}

# The declared reds. A record that cannot be read is not "no reds": that would turn every declared red into a new
# one, and the run would go red for the record rather than for the tree.
recorded_reds() {
  python3 - "$RECORD" <<'PYEOF'
import json, sys
try:
    doc = json.load(open(sys.argv[1]))
except (OSError, ValueError):
    sys.exit(3)
for k in sorted(doc.get('reds') or {}):
    print(k)
PYEOF
}

# paste cycles its delimiter characters, so a delimiter of ", " comes out as "a,b c" - the comma and the space land
# in different gaps. Join with a comma and add the spaces after, because this string is read by a person.
first_few() { printf '%s\n' "$1" | awk 'NF' | head -n 2 | paste -sd, - | sed 's/,/, /g'; }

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

  # A stub gh that answers the run list from $GH_STUB_RUNS, the failed-job list from $GH_STUB_JOBS, and appends
  # every write to $GH_STUB_WRITES. The script under test is the script that ships: only the network is replaced.
  cat > "$stub/gh" <<'STUB'
#!/bin/sh
for a in "$@"; do case "$a" in
  *actions/workflows/*/runs*) cat "$GH_STUB_RUNS" 2>/dev/null; exit 0 ;;
  *actions/runs/*/jobs*) cat "$GH_STUB_JOBS" 2>/dev/null; exit 0 ;;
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
  export GH_STUB_RUNS="$tmp/runs.tsv" GH_STUB_JOBS="$tmp/jobs.txt" GH_STUB_WRITES="$log"

  local repo="$tmp/tree"
  mkdir -p "$repo/tools/ci"
  ( cd "$repo" && git init -q . && git config user.email a@b && git config user.name a
    for n in 0 1 2 3; do echo "$n" > "f$n"; git add -A; git commit -qm "c$n"; done ) >/dev/null 2>&1
  local c1 c2 c3
  c1=$( cd "$repo" && git rev-parse HEAD~2 )
  c2=$( cd "$repo" && git rev-parse HEAD~1 )
  c3=$( cd "$repo" && git rev-parse HEAD )

  # name, runs.tsv, failed jobs (as the caller run names them), declared reds, FAST, SWEEP, expected writes, exit
  run_case() {
    local name=$1 runs=$2 jobs=$3 reds=$4 fast=$5 sweep=$6 want=$7 wantrc=$8 wantdesc=${9:-} out rc got desc
    printf '%s' "$runs" > "$GH_STUB_RUNS"
    printf '%s' "$jobs" > "$GH_STUB_JOBS"
    python3 - "$repo/tools/ci/hygiene-full-known-reds.json" "$reds" <<'PYREC'
import json, sys
names = [n for n in sys.argv[2].splitlines() if n.strip()]
json.dump({'why': 'self-test', 'reds': {n: {'owner': 'x', 'reason': 'y'} for n in names}},
          open(sys.argv[1], 'w'))
PYREC
    : > "$log"
    out=$( cd "$repo" && PATH="$stub:$PATH" GITHUB_REPOSITORY=a/b GITHUB_SHA="$c3" GITHUB_RUN_ID=999 \
      GITHUB_REF_NAME=main FAST_RESULT="$fast" SWEEP_RESULT="$sweep" bash "$abs" 2>&1 ); rc=$?
    got=$(awk -F'\t' '{ printf "%s %s;", substr($1,1,7), $2 }' "$log" 2>/dev/null)
    desc=$(awk -F'\t' 'END { print $3 }' "$log" 2>/dev/null)
    if [ "$got" != "$want" ] || [ "$rc" != "$wantrc" ]; then
      bad=$((bad + 1))
      printf '  WRONG %s: wanted [%s] exit %s, got [%s] exit %s\n%s\n' "$name" "$want" "$wantrc" "$got" "$rc" "$out"
    elif [ -n "$wantdesc" ] && ! printf '%s' "$desc" | grep -qF "$wantdesc"; then
      bad=$((bad + 1))
      printf '  WRONG %s: the record says %s, which does not contain %s\n' "$name" "$desc" "$wantdesc"
    fi
  }

  local covering
  covering=$(printf '77\tfailure\t%s\n999\t\t%s\n' "$c1" "$c3")

  # Nothing red, nothing declared: a plain green, and the commit before the head is still recorded as covered by
  # the last completed full run.
  run_case 'a green run with nothing declared' "$covering" '' '' success success \
    "$(printf '%s error;%s success;' "${c2:0:7}" "${c3:0:7}")" 0
  # The case this record exists for: a red that is declared is green WITH the count, so the hourly status means
  # "something happened" rather than "the same ten again".
  run_case 'a declared red that is still red' "$covering" 'sweep / commit-lands
' 'commit-lands
' failure success \
    "$(printf '%s error;%s success;' "${c2:0:7}" "${c3:0:7}")" 0
  # Two names in one line, separated the way a person reads them: the delimiter bug made it "a,b c".
  run_case 'two new reds, named in one readable line' "$covering" 'sweep / commit-lands
sweep / lost-reason
' '' success success \
    "$(printf '%s error;%s failure;' "${c2:0:7}" "${c3:0:7}")" 0 'commit-lands, lost-reason'
  # A red the record does not know about is red, and names itself.
  run_case 'a red that is not declared' "$covering" 'sweep / commit-lands
sweep / lost-reason
' 'commit-lands
' success success \
    "$(printf '%s error;%s failure;' "${c2:0:7}" "${c3:0:7}")" 0
  # A declared red that is gone has to move the number, or the record is a licence for the next one.
  run_case 'a declared red that is no longer red' "$covering" '' 'commit-lands
lost-reason
' success success \
    "$(printf '%s error;%s failure;' "${c2:0:7}" "${c3:0:7}")" 0
  # The reporter going red because the run is red is the reporter working, not a defect, and counting it would make
  # the record self-referential.
  run_case 'a red reporter and nothing else' "$covering" 'Publish a red receipt (files an issue) / report
' '' success success \
    "$(printf '%s error;%s success;' "${c2:0:7}" "${c3:0:7}")" 0
  # A set that never ran measured nothing, and no record can make that a pass.
  run_case 'a set that was cancelled' "$covering" '' 'commit-lands
' success cancelled \
    "$(printf '%s error;%s error;' "${c2:0:7}" "${c3:0:7}")" 0
  # The first completed full run has no base, so it records its own verdict and claims nothing about what came
  # before it - an empty list is not the same fact as a list of covered commits.
  run_case 'no earlier completed full run' '' '' '' success success \
    "$(printf '%s success;' "${c3:0:7}")" 0

  if [ "$bad" -ne 0 ]; then
    echo 'SELF-TEST FAIL'
    return 1
  fi
  echo 'SELF-TEST PASS: a declared red that is still red is green with the count in the line; a red the record does' \
       'not know is failure and names itself; a declared red that is gone is failure, so a fix has to move the' \
       'number; a red reporter is not counted, because counting it would make the record self-referential; a set' \
       'that never ran is error whatever the record says; and every commit since the last completed full run is' \
       'recorded as covered by it, while the head carries the verdict instead'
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

state=''; desc=''
if [ "$(verdict_of "$FAST" "$SWEEP")" = error ]; then
  # A set that never ran measured nothing, and no record can make that a pass.
  state=error; desc="nothing measured: per-push gates $FAST, sweep $SWEEP"
elif ! measured=$(measured_reds); then
  state=error; desc="the jobs of this run could not be read, so what failed here is unknown"
elif ! recorded=$(recorded_reds); then
  state=error; desc="the known-red record could not be read, so a declared red cannot be told from a new one"
else
  new_reds=$(comm -23 <(printf '%s\n' "$measured") <(printf '%s\n' "$recorded") | sed '/^$/d')
  gone_reds=$(comm -13 <(printf '%s\n' "$measured") <(printf '%s\n' "$recorded") | sed '/^$/d')
  n_measured=$(printf '%s\n' "$measured" | awk 'NF { c++ } END { print c + 0 }')
  n_new=$(printf '%s\n' "$new_reds" | awk 'NF { c++ } END { print c + 0 }')
  n_gone=$(printf '%s\n' "$gone_reds" | awk 'NF { c++ } END { print c + 0 }')
  if [ "$n_new" -gt 0 ]; then
    state=failure; desc="new red not in the record: $(first_few "$new_reds")"
  elif [ "$n_gone" -gt 0 ]; then
    state=failure; desc="$n_gone declared red(s) no longer red, so lower the record: $(first_few "$gone_reds")"
  elif [ "$n_measured" -eq 0 ]; then
    state=success; desc="the full set passed with nothing declared red"
  else
    state=success; desc="green with $n_measured declared red(s), none new: $(first_few "$measured")"
  fi
  echo "full run record: $n_measured red job(s) measured, $n_new not in the record, $n_gone declared and no longer red"
  # THE THREE LISTS, NOT ONLY THEIR COUNTS. The reconciliation this record owes is a per-entry judgment - every
  # measured red given an owner and a reason, every declared red that has gone removed - and a count cannot be
  # worked through: on 2026-12-23 the run said "35 measured, 11 not in the record, 1 declared and no longer red"
  # and the names had to be recovered from the job list afterwards, which is not the same set the record compares.
  # Printing them makes the next pass a reading job.
  printf '%s\n' "$new_reds" | sed '/^$/d' | sed 's/^/full run record: NOT IN THE RECORD: /'
  printf '%s\n' "$gone_reds" | sed '/^$/d' | sed 's/^/full run record: DECLARED AND NO LONGER RED: /'
  printf '%s\n' "$measured" | sed '/^$/d' | comm -12 - <(printf '%s\n' "$recorded" | sed '/^$/d') | sed 's/^/full run record: DECLARED AND STILL RED: /'
fi
desc=$(trim "$desc")
echo "full run record: this run measured $SHA on $BRANCH; per-push gates $FAST, sweep $SWEEP, so $state"

# The newest completed full run, which is the commit the tree was last fully measured at. A cancelled run
# measured nothing and is skipped; a head that is not an ancestor of this commit is another branch's.
# pagination-cap-ok: filtered to one branch and read for the newest run, so 20 newer runs of this same workflow on the same branch would have to exist to move the answer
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

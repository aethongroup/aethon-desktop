#!/usr/bin/env bash
# Commit the deployment record line, and survive the retry.
#
# usage: commit-record.sh <surface> [deployment-id] [file]
#        commit-record.sh --self-test
#
# A record line is worth nothing if the step that writes it can fail after the line landed. Measured 2026-12-16
# on lucid-web-deploy run 49686326175: it shipped lucid-aethon, recorded deployment b4784e9a, committed the line,
# had its push rejected because the remote had moved, and then died on
#
#   error: cannot pull with rebase: You have unstaged changes.
#
# because the deploy job's own work leaves the tree dirty. The line was in the record anyway, and the provenance
# check went on reporting that deployment as one no successful run accounts for - a red that stays red after the
# record is correct is the kind that teaches people to ignore the record.
#
# THE LINE NO LONGER GOES TO MAIN. Every deploy appending to main made it the fleet's most contested ref: on
# 2026-12-21 push.sh lost six attempts on three consecutive invocations, each one a rebase of the same one-line
# append. So this script now pushes its line to refs/records/<surface> - a ref nothing else writes - and
# tools/ci/fold-records.sh, run by one scheduled workflow, is the only writer of the file on main. A deploy
# therefore never contends for main, and a fold that is late cannot fail a publish.
#
# So the retry asks the remote whether its own line is already there, and treats its own line as done rather than
# as a conflict. The rebase carries the deploy's dirty tree aside instead of refusing to run. Nothing here can
# turn a missing line into a pass: if the file is unchanged and the remote does not carry the deployment, that is
# a failure, because the step that was supposed to write the line did not.
set -uo pipefail

if [ "${1:-}" = '--self-test' ]; then
  T=$(mktemp -d) || exit 1
  trap 'rm -rf "$T"' EXIT
  git init -q --bare -b main "$T/remote" || exit 1
  git clone -q "$T/remote" "$T/work" 2>/dev/null
  mkdir -p "$T/work/tools/ci"
  cp "$0" "$T/work/tools/ci/commit-record.sh"
  printf '%s\n' '{"surface":"s","deployment_id":"dep-A"}' > "$T/work/tools/ci/surface-deployments.jsonl"
  printf 'stamp v1\n' > "$T/work/stamp.txt"
  ( cd "$T/work" && git add -A && git -c user.name=t -c user.email=t@t commit -qm seed && git push -q origin HEAD:main ) || exit 1
  git clone -q "$T/remote" "$T/other"
  ( cd "$T/other" && echo other > o.txt && git add o.txt && git -c user.name=t -c user.email=t@t commit -qm other && git push -q origin HEAD:main ) || exit 1
  printf '%s\n' '{"surface":"s","deployment_id":"dep-B"}' >> "$T/work/tools/ci/surface-deployments.jsonl"
  # The deploy's own work leaves TRACKED files dirty - a stamp rewritten, an asset rebuilt. An untracked file
  # does not make `git pull --rebase` refuse, which is why the first version of this fixture passed against the
  # broken script: it planted the wrong kind of dirty.
  printf 'stamp v2, rewritten by the deploy\n' > "$T/work/stamp.txt"
  echo 'the deploy also left this behind' > "$T/work/built.txt"
  bad=0
  rc=0; out=$( cd "$T/work" && GITHUB_RUN_ID=1 bash tools/ci/commit-record.sh s dep-B 2>&1 ) || rc=$?
  if [ "$rc" = 0 ] && git --git-dir="$T/remote" show refs/records/s:tools/ci/surface-deployments.jsonl | grep -qF '"deployment_id":"dep-B"'; then
    echo 'PASS: a moved remote and a dirty worktree end with the line on the remote and exit 0'
  else
    bad=$((bad+1)); echo "FAIL: the retry did not land the line (exit $rc): $out"
  fi
  # TWO RUNS APPENDING AT ONCE. Measured 2026-12-16 on run 49844033952: the other side had appended its own line,
  # the push was rejected, the rebase stopped on a conflict in this file, HEAD was left sitting on the remote tip,
  # and the next `git push` answered "Everything up-to-date" - which the script read as success. The line was lost
  # and the run was green, which is the worst pair this record can produce: it is the state the provenance check
  # then reports as "deployed outside the workflow" while the workflow that deployed it says it succeeded.
  # The record is append-only, so a conflict here means both sides appended and the answer is both.
  # The other run appends to the SAME records ref, because that is where a record line goes now: two runs of one
  # surface are the only pair that can still collide, and they must both survive it.
  ( cd "$T/other" && git fetch -q origin refs/records/s && git checkout -q -B rec FETCH_HEAD >/dev/null 2>&1; printf '%s\n' '{"surface":"s","deployment_id":"dep-C"}' >> tools/ci/surface-deployments.jsonl && git add -A && git -c user.name=t -c user.email=t@t commit -qm 'other line' && git push -q origin HEAD:refs/records/s ) || exit 1
  printf '%s\n' '{"surface":"s","deployment_id":"dep-D"}' >> "$T/work/tools/ci/surface-deployments.jsonl"
  rc=0; out=$( cd "$T/work" && GITHUB_RUN_ID=2 bash tools/ci/commit-record.sh s dep-D 2>&1 ) || rc=$?
  if [ "$rc" = 0 ] \
     && git --git-dir="$T/remote" show refs/records/s:tools/ci/surface-deployments.jsonl | grep -qF '"deployment_id":"dep-D"' \
     && git --git-dir="$T/remote" show refs/records/s:tools/ci/surface-deployments.jsonl | grep -qF '"deployment_id":"dep-C"'; then
    echo 'PASS: two runs appending at once end with both lines on the remote, not one of them and a green'
  else
    bad=$((bad+1)); echo "FAIL: a concurrent append lost a line or reported success without it (exit $rc): $out"
  fi
  # This line used to be an early exit: the suite printed "4 passed" after two cases and never ran the last
  # two, so a case that had stopped working could not say so. Found 2026-12-19 while adding the fifth.
  rc=0; out=$( cd "$T/work" && GITHUB_RUN_ID=1 bash tools/ci/commit-record.sh s dep-B 2>&1 ) || rc=$?
  if [ "$rc" = 0 ] && printf '%s' "$out" | grep -q 'already carries'; then
    echo 'PASS: the same line again is done, not a conflict'
  else
    bad=$((bad+1)); echo "FAIL: rerunning the same line did not answer done (exit $rc): $out"
  fi
  rc=0; out=$( cd "$T/work" && GITHUB_RUN_ID=1 bash tools/ci/commit-record.sh s dep-missing 2>&1 ) || rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'never written'; then
    echo 'PASS: a deployment with no line fails instead of passing quietly'
  else
    bad=$((bad+1)); echo "FAIL: a deployment with no line did not fail (exit $rc): $out"
  fi
  # A REMOTE THAT CANNOT BE READ IS NOT A MISSING LINE. Measured 2026-12-19: this script reported a line that
  # had been on origin/main for two days as "never written" because its fetch had failed. The case below points
  # origin at a path that does not exist, so the fetch cannot succeed, and requires the third answer.
  cp -a "$T/work" "$T/blind"
  ( cd "$T/blind" && git remote set-url origin "$T/nowhere.git" ) || exit 1
  printf '%s\n' '{"surface":"s","deployment_id":"dep-E"}' >> "$T/blind/tools/ci/surface-deployments.jsonl"
  rc=0; out=$( cd "$T/blind" && GITHUB_RUN_ID=3 bash tools/ci/commit-record.sh s dep-E 2>&1 ) || rc=$?
  if [ "$rc" = 3 ] && printf '%s' "$out" | grep -q 'COULD-NOT-RUN' && ! printf '%s' "$out" | grep -q 'never written'; then
    echo 'PASS: a remote that cannot be read is COULD-NOT-RUN, not a line that was never written'
  else
    bad=$((bad+1)); echo "FAIL: an unreadable remote was reported as a missing line (exit $rc): $out"
  fi
  # A LINE THAT IS ON THE REMOTE, IN A LARGE RECORD. This case is honest about what it proves: that a line
  # present on the remote is found when the record is big and the match is early. It does NOT reliably go red
  # against the piped form - tried at 4,000 lines and at 300,000 on 2026-12-19 and it passed both ways - so it
  # guards the answer, not the pipe. What proved the pipe was the live case: the same command answered "never
  # written" before the case-pattern change and "already carries" after it, on a line that had been on main
  # since 2026-12-17.
  git clone -q "$T/remote" "$T/big" || exit 1
  ( cd "$T/big" \
    && printf '%s\n' '{"surface":"s","deployment_id":"dep-F"}' >> tools/ci/surface-deployments.jsonl \
    && for i in $(seq 1 20000); do printf '{"surface":"pad","deployment_id":"pad-%s"}\n' "$i"; done >> tools/ci/surface-deployments.jsonl \
    && git add -A && git -c user.name=t -c user.email=t@t commit -qm big && git push -q origin HEAD:main ) || exit 1
  rc=0; out=$( cd "$T/big" && GITHUB_RUN_ID=4 bash tools/ci/commit-record.sh s dep-F 2>&1 ) || rc=$?
  if [ "$rc" = 0 ] && printf '%s' "$out" | grep -q 'already carries'; then
    echo 'PASS: a line on the remote is found in a large record with the match on the first line'
  else
    bad=$((bad+1)); echo "FAIL: a line present on the remote was reported missing (exit $rc): $out"
  fi
  # A SURFACE'S FIRST LINE, IN A TREE THAT CARRIES WORKFLOW FILES. Measured 2026-12-21 on run 50922634121: the record
  # step wrote the line, the push of HEAD was refused because the commit's tree carries .github/workflows/*, the fallback
  # then had no ref to append onto (the refused push was the only thing that could have created it), and the run went red
  # after its deploy had already landed. The local remote has no permission rules, so what this case can prove is the shape
  # that made the refusal impossible: the ref is created by a commit carrying the record file and NOTHING else.
  mkdir -p "$T/work/.github/workflows" || exit 1
  printf 'name: downloads-page\n' > "$T/work/.github/workflows/downloads-page.yml"
  # Committed locally and not pushed: what this case is about is the shape of the record commit, and whether main
  # carries the workflow file changes nothing about it. Pushing would only make the fixture contend with the clone
  # above for main.
  ( cd "$T/work" && git add -A && git -c user.name=t -c user.email=t@t commit -qm workflows ) >/dev/null 2>&1 || true
  printf '%s\n' '{"surface":"fresh","deployment_id":"dep-G"}' >> "$T/work/tools/ci/surface-deployments.jsonl"
  rc=0; out=$( cd "$T/work" && GITHUB_RUN_ID=5 bash tools/ci/commit-record.sh fresh dep-G 2>&1 ) || rc=$?
  listing=$(git --git-dir="$T/remote" ls-tree -r --name-only refs/records/fresh 2>/dev/null)
  if [ "$rc" = 0 ] && [ "$listing" = 'tools/ci/surface-deployments.jsonl' ] \
     && git --git-dir="$T/remote" show refs/records/fresh:tools/ci/surface-deployments.jsonl | grep -qF '"deployment_id":"dep-G"'; then
    echo 'PASS: a surface with no record ref gets one carrying the record file and nothing else, in a tree that carries workflow files'
  else
    bad=$((bad+1)); echo "FAIL: the first line for a surface did not create a record-only ref (exit $rc, tree: ${listing:-none}): $out"
  fi
  if [ "$bad" = 0 ]; then echo 'commit-record self-test: 7 passed'; exit 0; fi
  echo "commit-record self-test: FAILED ($bad case(s))"; exit 1
fi

SURFACE=${1:?usage: commit-record.sh <surface> [deployment-id] [file]}
DEPLOYMENT=${2:-}
FILE=${3:-tools/ci/surface-deployments.jsonl}

# THE MODE COMES FROM THE FILE, NOT FROM A CONSTANT. A helper that writes 100644 for everything silently strips
# the executable bit from anything it commits, and the gate that calls it then dies with "Permission denied" - a
# permissions failure that looks like the product's and is really the tooling's. Measured in the LUCID lane's
# commit helper on 2026-12-22; this file carried the same constant at both of its update-index calls. The record
# is a .jsonl today and never executable, so nothing was broken here yet - which is exactly why the constant is
# worth removing now rather than after someone points the helper at a script.
rec_mode() {  # <path> -> 100755 when any execute bit is set, otherwise 100644
  if [ -x "$1" ]; then echo 100755; return; fi
  m=$(stat -c '%a' "$1" 2>/dev/null || echo 644)
  case "$m" in
    *[1357]) echo 100755 ;;
    *) echo 100644 ;;
  esac
}
RUN=${GITHUB_RUN_ID:-manual}

# The id the record step just wrote, when the caller does not name it: the last line for this surface.
if [ -z "$DEPLOYMENT" ] && [ -f "$FILE" ]; then
  DEPLOYMENT=$(grep -F "\"surface\":\"$SURFACE\"" "$FILE" 2>/dev/null | tail -1 \
    | sed -n 's/.*"deployment_id":"\([^"]*\)".*/\1/p')
fi
if [ -z "$DEPLOYMENT" ]; then
  echo "FAIL: no record line for $SURFACE was found in $FILE, so there is nothing to commit and the deployment this step was meant to record is unrecorded"
  exit 1
fi

on_remote() {
  # 0 the remote carries the line, 1 it does not, 2 the remote could not be read.
  #
  # Measured 2026-12-19 on run 50425392361: the datum-legal line had been on origin/main since 2026-12-17
  # (commit d12a7067c) and this function answered "not there", so the step below printed "the line was never
  # written" about a line that was written two days earlier. The fetch's own error was thrown away with
  # 2>/dev/null, which is how a read that could not happen came out looking like a finding. A check that
  # cannot see must say so; it must never borrow the words of a failure.
  local err
  if ! err=$(git fetch -q origin "+refs/records/*:refs/remotes/records/*" main 2>&1); then
    echo "COULD-NOT-RUN: origin/main could not be read, so whether this line is on the remote is unknown: $(printf '%s' "$err" | head -3)"
    return 2
  fi
  # No pipeline anywhere in this match. Every piped shape has the same defect here: grep -q exits on the first
  # match, the writer is still writing, it takes SIGPIPE, and pipefail turns a successful match into 141. That
  # is why this function answered "not there" for a line that had been on origin/main since 2026-12-17 - and
  # whether it lied depended on how fast the file was read, which is the worst kind of check. Measured again
  # on a 4,000-line record: the piped form fails, a shell case pattern cannot close a pipe and passes.
  local body needle
  needle="\"deployment_id\":\"$DEPLOYMENT\""
  # The ref this surface writes, then main as the fallback: a line folded into main is as done as one on the ref,
  # and asking both is what stops a fold from making a rerun look like a missing line.
  body=$(git show "refs/remotes/records/$SURFACE:$FILE" 2>/dev/null) || body=''
  case "$body" in *"$needle"*) return 0 ;; esac
  body=$(git show "origin/main:$FILE" 2>/dev/null) || body=''
  case "$body" in *"$needle"*) return 0 ;; esac
  # FETCH_HEAD as well, because a fetch that succeeds still leaves origin/main where it was on some git versions.
  body=$(git show "FETCH_HEAD:$FILE" 2>/dev/null) || body=''
  case "$body" in *"$needle"*) return 0 ;; esac
  return 1
}

git config user.name 'aethon-ci-agent'
git config user.email 'ci@aethon.group'

on_remote; ORC=$?
if [ "$ORC" = 0 ]; then
  echo "the record on origin/main already carries $SURFACE deployment $DEPLOYMENT, so this run has nothing to add"
  exit 0
fi
if [ "$ORC" = 2 ]; then
  exit 3
fi
if [ -z "$(git status --porcelain -- "$FILE")" ]; then
  echo "FAIL: $FILE is unchanged and origin/main does not carry $SURFACE deployment $DEPLOYMENT, so the line was never written"
  exit 1
fi
git add -- "$FILE"
if ! git commit -q -m "surface record: $SURFACE deployment from run $RUN"; then
  echo "FAIL: the line for $SURFACE deployment $DEPLOYMENT was staged and git refused to commit it"
  exit 1
fi

for i in 1 2 3; do
  # NOTHING OF THIS WORKING TREE IS EVER PUSHED. The first attempt here used to be `git push origin HEAD:refs/records/...`,
  # and on this repository that is refused: the commit's tree carries .github/workflows/*, and a GitHub App token may not
  # create or update a workflow file. Measured 2026-12-21 on run 50922634121 (almahdy-store, after its deploy had already
  # landed): "refusing to allow a GitHub App to create or update workflow .github/workflows/downloads-page.yml without
  # `workflows` permission", three attempts, "DEPLOY LANDED, RECORD NOT ON THE REMOTE". The same refusal then emptied the
  # fallback too, because the fallback needs the ref to exist and the only thing that could have created it was the push
  # that was refused. A record line is one file; a commit that carries one file cannot be refused for a workflow it does
  # not touch.
  # APPEND ONTO THE RECORD REF'S OWN TIP. NOTHING IS REPLAYED ONTO IT, BECAUSE NOTHING BELONGS THERE.
  #
  # This loop used to rebase HEAD onto refs/records/<surface> when the push was rejected. HEAD carries every
  # commit of main, and the record ref carries only record commits, so the rebase tried to replay main's
  # history onto a branch that has none of it. Measured 2026-12-21 on run 50911024593: "Could not apply
  # 8a4ad3f9d ... release: write the /dl rule from the row the feed serves", then three failed pushes, then
  # "DEPLOY LANDED, RECORD NOT ON THE REMOTE" - and every datum-dl deployment after that landed unrecorded,
  # which is what the provenance check then reported as a surface serving a deployment no run recorded.
  #
  # A record line is an append to one file on an append-only ref. So the line is appended to that ref's own
  # copy of the file, the commit is built with the ref's tip as its only parent, and that commit is pushed.
  # Nothing from this working tree comes along, so there is nothing to conflict with, and a rejected push is
  # resolved by reading the tip again rather than by rewriting a history.
  if ! git fetch -q origin "refs/records/$SURFACE" 2>/dev/null; then
    echo "the record ref could not be fetched, so this attempt has no tip to append onto"
    REC_TIP=""
  else
    REC_TIP=$(git rev-parse FETCH_HEAD 2>/dev/null || true)
  fi
  if [ -z "$REC_TIP" ]; then
    # THE FIRST LINE FOR A SURFACE. No record ref exists yet, so there is nothing to append onto and this run creates it.
    # The commit carries the record file and nothing else: no parent, no other path. That is what makes it pushable from a
    # repository whose own tree carries workflow files, and it is also the only honest shape - a record ref has no business
    # carrying a copy of main.
    REC_BLOB=$(git hash-object -w "$FILE") || { echo "the record file could not be hashed, so this attempt appended nothing"; continue; }
    # Through an index of its own, because `git mktree` refuses a path with a slash in it - it wants a nested tree
    # spelled out, and the record file lives at tools/ci/surface-deployments.jsonl. An empty index plus one cacheinfo
    # entry is the same tree the append path builds, minus every other file.
    REC_IDX0=$(mktemp -u)
    if GIT_INDEX_FILE="$REC_IDX0" git read-tree --empty \
       && GIT_INDEX_FILE="$REC_IDX0" git update-index --add --cacheinfo "$(rec_mode "$FILE"),$REC_BLOB,$FILE" \
       && REC_TREE=$(GIT_INDEX_FILE="$REC_IDX0" git write-tree); then
      :
    else
      REC_TREE=""
    fi
    rm -f "$REC_IDX0"
    [ -n "${REC_TREE:-}" ] || { echo "the record tree could not be built, so this attempt appended nothing"; continue; }
    REC_COMMIT=$(git commit-tree "$REC_TREE" -m "surface record: $SURFACE deployment from run $RUN") || { echo "the record commit could not be built, so this attempt appended nothing"; continue; }
    echo "record: refs/records/$SURFACE does not exist yet; creating it with $REC_COMMIT, which carries $FILE and nothing else"
    if git push origin "$REC_COMMIT:refs/records/$SURFACE"; then
      on_remote; ORC=$?
      if [ "$ORC" = 0 ]; then
        echo "pushed the first record line for $SURFACE deployment $DEPLOYMENT (a ref carrying $FILE and nothing else)"
        exit 0
      fi
      if [ "$ORC" = 2 ]; then
        exit 3
      fi
      echo "the first-line push reported success but the record does not carry $SURFACE deployment $DEPLOYMENT - reading again"
    fi
    continue
  fi
  git show "$REC_TIP:$FILE" > "$FILE.rec-base" 2>/dev/null || : > "$FILE.rec-base"
  # The line this run wrote is the line the working file has and the record tip does not.
  awk 'NR==FNR{seen[$0]=1;next} !($0 in seen)' "$FILE.rec-base" "$FILE" > "$FILE.rec-new" 2>/dev/null || : > "$FILE.rec-new"
  if [ ! -s "$FILE.rec-new" ]; then
    rm -f "$FILE.rec-base" "$FILE.rec-new"
    on_remote; ORC=$?
    if [ "$ORC" = 0 ]; then
      echo "the record ref already carries $SURFACE deployment $DEPLOYMENT, so this run has nothing to append"
      exit 0
    fi
    if [ "$ORC" = 2 ]; then
      exit 3
    fi
    echo "the working file carries no line the record ref does not already have, and the record still does not name $SURFACE deployment $DEPLOYMENT"
    continue
  fi
  REC_ADDED=$(grep -c . "$FILE.rec-new" 2>/dev/null || echo 0)
  cat "$FILE.rec-base" "$FILE.rec-new" > "$FILE.rec-merged"
  REC_BLOB=$(git hash-object -w "$FILE.rec-merged")
  REC_IDX=$(mktemp -u)
  if GIT_INDEX_FILE="$REC_IDX" git read-tree "$REC_TIP" \
     && GIT_INDEX_FILE="$REC_IDX" git update-index --add --cacheinfo "$(rec_mode "$FILE"),$REC_BLOB,$FILE" \
     && REC_TREE=$(GIT_INDEX_FILE="$REC_IDX" git write-tree); then
    REC_COMMIT=$(git commit-tree "$REC_TREE" -p "$REC_TIP" -m "surface record: $SURFACE deployment from run $RUN")
  else
    REC_COMMIT=""
  fi
  rm -f "$REC_IDX" "$FILE.rec-base" "$FILE.rec-new" "$FILE.rec-merged"
  if [ -z "${REC_COMMIT:-}" ]; then
    echo "the record commit could not be built on $REC_TIP, so this attempt appended nothing"
    continue
  fi
  echo "record: appending $REC_ADDED line(s) onto the record ref's tip $REC_TIP as $REC_COMMIT"
  if git push origin "$REC_COMMIT:refs/records/$SURFACE"; then
    on_remote; ORC=$?
    if [ "$ORC" = 0 ]; then
      echo "pushed the record line for $SURFACE deployment $DEPLOYMENT (appended onto the record ref; nothing was replayed)"
      exit 0
    fi
    if [ "$ORC" = 2 ]; then
      exit 3
    fi
    echo "the append pushed and the record still does not carry $SURFACE deployment $DEPLOYMENT - reading the tip again"
  fi
done

echo "FAIL: could not push the record for $SURFACE deployment $DEPLOYMENT after three attempts"
exit 1

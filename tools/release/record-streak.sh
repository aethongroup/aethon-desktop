#!/usr/bin/env bash
# Put a streak record on main, so the count survives the runner that made it.
#
# Why this exists. not-measured-streak.sh keeps the count in a file, and a file a workflow only reads is a
# file that never changes: the count would reset every run and the limit would never be reached, which is the
# quiet green the count exists to end. So the writer has to commit. Every lane in this repository pushes to
# main, so a single non-retried push loses the race most of the time - the same lesson tools/ci/ai-day-total
# records for its own counter - so this rebases and retries, and fails loudly rather than reporting a streak
# it did not record.
#
# usage: record-streak.sh --state <file> [--message "what moved"]
# Exit: 0 the record is on main, or nothing changed | 1 it could not be pushed after the last attempt |
#       3 it could not be committed at all (a dirty index is not a reason to lie about the count).
set -uo pipefail
STATE=""; MSG="the not-measured streak"
while [ $# -gt 0 ]; do
  case "$1" in
    --state) STATE=${2:-}; shift 2 ;;
    --message) MSG=${2:-}; shift 2 ;;
    *) echo "COULD-NOT-RUN: unknown argument $1"; exit 3 ;;
  esac
done
[ -n "$STATE" ] || { echo "COULD-NOT-RUN: no --state file was given, so there is nothing to record"; exit 3; }
[ -f "$STATE" ] || { echo "COULD-NOT-RUN: $STATE does not exist, so there is no record to commit - a streak that was never written is not a zero"; exit 3; }
git rev-parse --git-dir >/dev/null 2>&1 || { echo "COULD-NOT-RUN: this is not a git checkout, so the record cannot be committed"; exit 3; }

if git diff --quiet -- "$STATE"; then
  echo "the streak record is unchanged; nothing to commit"
  exit 0
fi
git config user.name "AETHON CI"
git config user.email "ci@aethongroup.local"
git add -- "$STATE"
if ! git commit -q -m "$MSG"; then
  echo "COULD-NOT-RUN: the streak record could not be committed, so this run's count is not on main"
  exit 3
fi
n=0
until git push -q; do
  n=$((n + 1))
  if [ "$n" -ge 5 ]; then
    echo "FAIL: the streak record was written on this runner but could not be pushed after 5 attempts, so the count on main is one behind and the limit this file enforces is being measured against a stale number"
    exit 1
  fi
  echo "push attempt $n was rejected; fetching and rebasing before attempt $((n + 1))"
  sleep $((n * 5))
  git fetch -q origin main || { echo "COULD-NOT-RUN: the fetch before attempt $((n + 1)) failed, so the rebase cannot be done"; exit 3; }
  if ! git rebase -q origin/main; then
    # The record is generated, so it is regenerated, never merged: a conflict in a counter means two runs
    # wrote two counts, and the one that arrived first is the one the second should have started from.
    git rebase --abort 2>/dev/null || true
    echo "FAIL: the streak record conflicted with main, so two runs counted at once; the file is generated and has to be regenerated from main rather than merged"
    exit 1
  fi
done
echo "the streak record is on main: $(git log --oneline -1)"
exit 0

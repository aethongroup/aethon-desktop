#!/usr/bin/env bash
# Push a commit onto a moving main, and never let a stuck rebase eat the retry budget.
#
# The three dead cuts on 2026-12-20 each show the same three lines: "push rejected on attempt 1", then
# "fatal: It seems that there is already a rebase-merge directory" twice. Attempts 2 and 3 never reached a
# push at all - the rebase from attempt 1 was still in progress, so the retry loop spent two thirds of its
# budget on the same failure and reported "the push failed" as if the remote had refused three times. A
# retry that cannot run is not a retry.
#
# Two rules, both proved by tools/release/push-with-retry.test.sh:
#   1. A rebase already in progress when this script starts is a failure with its own words (STUCK-REBASE),
#      not a retry. It is cleared so the next run is not poisoned, and the exit code is 3 - distinct from a
#      remote that refused us (1) and from success (0).
#   2. Before every retry after the first, the leftover rebase state is aborted and removed, so attempt 2
#      actually runs `git push`.
#
# Usage: push-with-retry.sh --branch main [--attempts 3] [--remote origin]
set -euo pipefail

BRANCH=main; ATTEMPTS=3; REMOTE=origin; BUILT_FROM=
while [ $# -gt 0 ]; do
  case "$1" in
    --branch) BRANCH=${2:-}; shift 2 ;;
    --attempts) ATTEMPTS=${2:-}; shift 2 ;;
    --remote) REMOTE=${2:-}; shift 2 ;;
    # --built-from <sha>: the commit the artifacts in this push were built from. A rebase cannot change
    # what is inside them - they are already packed - but it can change which commit they name, and a
    # release that names a tree it was not built from is the provenance hole one layer out. Main's ruling,
    # 2026-12-21: keep the retry, make it prove the naming. Without this flag the naming is NOT checked and
    # the script says so, because a silent pass is how the next person believes it was.
    --built-from) BUILT_FROM=${2:-}; shift 2 ;;
    *) echo "push-with-retry: unknown argument $1" >&2; exit 64 ;;
  esac
done

# the state a rebase leaves behind when it stops; both names exist in git's own layout
rebase_state() {
  local g
  g=$(git rev-parse --git-path rebase-merge)
  [ -d "$g" ] && { echo "$g"; return 0; }
  g=$(git rev-parse --git-path rebase-apply)
  [ -d "$g" ] && { echo "$g"; return 0; }
  return 1
}
clear_rebase() {
  git rebase --abort >/dev/null 2>&1 || true
  local g
  for g in "$(git rev-parse --git-path rebase-merge)" "$(git rev-parse --git-path rebase-apply)"; do
    [ -e "$g" ] && rm -rf "$g"
  done
  return 0
}

if state=$(rebase_state); then
  echo "::error::STUCK-REBASE: a rebase was already in progress before this push ($state). That is a failure of the previous attempt, not a refusal by the remote, and it is not retried - the state is cleared so the next run starts clean." >&2
  clear_rebase
  exit 3
fi

attempt=1
while [ "$attempt" -le "$ATTEMPTS" ]; do
  if [ "$attempt" -gt 1 ]; then
    # the retry must actually be a retry: whatever the previous attempt left behind goes first
    clear_rebase
  fi
  git fetch -q "$REMOTE" "$BRANCH"
  if git -c rebase.autoStash=true rebase -q "$REMOTE/$BRANCH"; then
    if git push -q "$REMOTE" "HEAD:$BRANCH"; then
      if [ -n "$BUILT_FROM" ]; then
        built_tree=$(git rev-parse "${BUILT_FROM}^{tree}" 2>/dev/null) || {
          echo "FAIL: --built-from $BUILT_FROM does not resolve in this tree, so whether the landed commit names the bytes the artifacts came from was NOT measured." >&2
          exit 1
        }
        landed_tree=$(git rev-parse 'HEAD^{tree}')
        if [ "$built_tree" != "$landed_tree" ]; then
          echo "FAIL: the rebase moved the tree. The artifacts were built from $BUILT_FROM (tree $built_tree) and the push landed $(git rev-parse HEAD) (tree $landed_tree), so the release names a tree it was not built from. The bytes in the release are the ones that were packed; the commit it names is a different one." >&2
          exit 1
        fi
        echo "push-with-retry: pushed on attempt $attempt, and the landed tree is the tree the artifacts were built from"
      else
        echo "push-with-retry: pushed on attempt $attempt (the naming was NOT checked: no --built-from was given, so whether the landed tree is the tree the artifacts came from was not measured)"
      fi
      exit 0
    fi
    echo "push-with-retry: attempt $attempt was refused by the remote"
  else
    echo "push-with-retry: attempt $attempt could not rebase onto $REMOTE/$BRANCH"
    clear_rebase
  fi
  attempt=$((attempt + 1))
  [ "$attempt" -le "$ATTEMPTS" ] && sleep 5
done
echo "::error::push-with-retry: $ATTEMPTS attempts, none of them landed" >&2
exit 1

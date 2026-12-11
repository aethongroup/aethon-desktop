#!/usr/bin/env bash
# Re-run the push-path checks over the last N commits that landed on main, and name each one that would have failed.
#
# Why this exists. A required status check on main does not make a red push red - it refuses every direct push,
# green or red, because the check can only pass once the commit exists. Proved on a scratch branch on 11 December:
# "Required status check ... is expected. [remote rejected] (push declined due to repository rule violations)".
# So the choice is not binding versus loud, it is loud now versus moving the fleet to pull requests tonight.
#
# This is the loud half: nothing is blocked, and a commit that landed with a broken workflow is named within the
# hour, with the check and the reason. It runs on a schedule and on dispatch, never on push, so no push can cancel
# it - a run that goes quiet because somebody else pushed is worse than no run.
#
# usage: main-push-audit.sh [--count N] [--ref REF]
# exit: 0 every audited commit passes / 1 a commit failed and is named / 3 nothing could be audited
set -uo pipefail

COUNT=8
REF="origin/main"
while [ $# -gt 0 ]; do
  case "$1" in
    --count) COUNT="$2"; shift 2;;
    --ref) REF="$2"; shift 2;;
    --self-test) SELFTEST=1; shift;;
    *) echo "unknown argument: $1" >&2; exit 3;;
  esac
done

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)

# The checks that read the whole tree and take seconds. Each one is the same command the push path runs, so this
# audit cannot drift from what a push is judged by.
# Each check stops the run at its own failure: without the `|| return`, the function returned the status of the
# last command, so a workflow that does not parse was masked by a later check that passed - and the audit called a
# broken commit clean. The self-test caught it on the first run.
checks() {
  python3 tools/ci/lint-workflow-shape.py || return $?
  python3 tools/ci/lint-shell-declarations.py || return $?
  python3 tools/ci/lint-fixture-coverage.py || return $?
}

audit_one() { # <commit> -> 0 pass, 1 fail (prints the named line), 3 could not run
  local sha="$1" dir out rc why
  dir=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir, so $sha was not audited"; return 3; }
  if ! git -C "$ROOT" archive "$sha" 2>/dev/null | tar -x -C "$dir" 2>/dev/null; then
    echo "COULD-NOT-RUN: $sha could not be exported, so nothing about it was measured"
    rm -rf "$dir"; return 3
  fi
  out=$(cd "$dir" && checks 2>&1)
  rc=$?
  if [ "$rc" -eq 0 ]; then rm -rf "$dir"; return 0; fi
  # Name the check and its first reason. A line a person can act on, not a log dump.
  why=$(printf '%s\n' "$out" | grep -E '^(FAIL|COULD-NOT-RUN|SELF-TEST FAILED)' | head -1)
  [ -n "$why" ] || why=$(printf '%s\n' "$out" | grep -v '^$' | head -1)
  local subject
  subject=$(git -C "$ROOT" log -1 --format='%h %ad %s' --date=format:'%d %b %H:%M' "$sha" 2>/dev/null)
  printf 'FAILED PUSH  %s  %s\n              %s\n' "${subject:-$sha}" "$(basename "$dir" >/dev/null; echo '')" "$why" \
    | sed 's/  $//'
  rm -rf "$dir"
  return 1
}

if [ "${SELFTEST:-0}" = "1" ]; then
  # Two commits written here: one whose tree passes the checks, one with a workflow that does not parse. The
  # audit has to name the second and pass the first, or it is a check that has only ever been quiet.
  st=$(mktemp -d) || { echo "SELF-TEST: no temp dir"; exit 3; }
  trap 'rm -rf "$st"' EXIT
  ( cd "$st" && git init -q . && git config user.email t@t && git config user.name t
    mkdir -p .github/workflows tools/ci
    # The audited tree carries the checks it is judged by, in both commits, so a missing script cannot be
    # mistaken for a failing one.
    cp "$HERE/lint-workflow-shape.py" "$HERE/findings.py" "$HERE/lint-shell-declarations.py" \
       "$HERE/lint-fixture-coverage.py" "$HERE/fixture-coverage.json" tools/ci/ 2>/dev/null
    printf 'name: ok\non: workflow_dispatch\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo hi\n' \
      > .github/workflows/ok.yml
    git add -A && git commit -qm "a clean commit"
    printf 'name: bad\non: workflow_dispatch\njobs:  a:\n    runs-on: ubuntu-latest\n' > .github/workflows/bad.yml
    git add -A && git commit -qm "a commit with a workflow that does not parse"
  ) || { echo "SELF-TEST: could not build the fixture repo"; exit 3; }
  ROOT="$st" REF="HEAD" COUNT=1
  out=$(audit_one "$(git -C "$st" rev-parse HEAD)" 2>&1); rc=$?
  if [ "$rc" -ne 1 ]; then echo "SELF-TEST FAIL: the bad commit exited $rc, wanted 1"; printf '%s\n' "$out"; exit 1; fi
  printf '%s' "$out" | grep -q "does not parse\|not in its syntax\|FAIL" || { echo "SELF-TEST FAIL: the bad commit was named without a reason"; exit 1; }
  out2=$(audit_one "$(git -C "$st" rev-parse HEAD~1)" 2>&1); rc2=$?
  if [ "$rc2" -ne 0 ]; then echo "SELF-TEST FAIL: the clean commit exited $rc2, wanted 0"; printf '%s\n' "$out2"; exit 1; fi
  echo "self-test: the clean commit passes, the commit with a workflow that does not parse is named with its reason"
  exit 0
fi

if ! git -C "$ROOT" rev-parse --verify -q "$REF" >/dev/null; then
  echo "COULD-NOT-RUN: $REF is not readable, so no commit was audited"
  exit 3
fi

failed=0; audited=0; unmeasured=0
while read -r sha; do
  [ -n "$sha" ] || continue
  audited=$((audited+1))
  audit_one "$sha" || {
    rc=$?
    if [ "$rc" -eq 3 ]; then unmeasured=$((unmeasured+1)); else failed=$((failed+1)); fi
  }
done < <(git -C "$ROOT" rev-list -n "$COUNT" "$REF")

echo
echo "main-push-audit: $audited commit(s) audited, $failed failed, $unmeasured could not be measured"
if [ "$unmeasured" -gt 0 ]; then
  echo "COULD-NOT-RUN: $unmeasured commit(s) could not be exported or checked, so they have no verdict"
  exit 3
fi
[ "$failed" -eq 0 ] || { echo "FAIL: $failed commit(s) landed on main with a push-path check failing. Each is named above with the check and its reason; the push path runs these same three commands."; exit 1; }
echo "PASS: every audited commit passes the push-path checks"

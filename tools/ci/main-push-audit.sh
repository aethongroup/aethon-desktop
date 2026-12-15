#!/usr/bin/env bash
# Re-run the push-path checks over the last N commits that landed on main, and name each commit that introduced a
# refusal without a fixture. Standing debt is named once, not once per commit.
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
# What it blames, and what it does not. These checks read the whole tree, so a tree that carries seven unfixtured
# files fails every commit that lands on top of them. Naming each of those commits "FAILED PUSH" is a line nobody
# can act on: the commit did not touch the file, and the audit has paid for that once already - on 12 December it
# named 574b912f4 for a file that commit never opened. So each commit is compared with the commit before it, and
# only a finding that is new in it is blamed on it. Debt that predates the window is printed once, in full, under
# "standing", and counted in the summary line: green here means "no commit in this window added a refusal without a
# case", not "the tree is clean". The count is printed on every run so the debt does not quietly become normal.
#
# usage: main-push-audit.sh [--count N] [--ref REF] [--self-test]
# exit: 0 no audited commit introduced a finding / 1 a commit introduced one and is named / 3 nothing could be
#       measured, or the comparison had no measured parent to compare against
set -uo pipefail

COUNT=8
REF="origin/main"
SELFTEST=0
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
  # The coverage lint judges a change, not a tree, and this audit exports a tree with no history in it: the
  # commit's own file list is handed to it, so the lint judges exactly what that commit changed. Without it
  # the lint has no scope, refuses with COULD-NOT-RUN, and the audit reads a clean commit as a failed push -
  # which is what happened on run 49443630519 once the lint was scoped to the change.
  if [ -n "${AUDIT_CHANGED+x}" ]; then
    local args=(--changed "")
    local p
    while IFS= read -r p; do
      [ -n "$p" ] && args+=(--changed "$p")
    done <<< "${AUDIT_CHANGED:-}"
    python3 tools/ci/lint-fixture-coverage.py "${args[@]}" || return $?
  else
    python3 tools/ci/lint-fixture-coverage.py || return $?
  fi
}

# One finding per line, sorted, so two trees can be compared with comm. The lints print the reason on the FAIL line;
# a crash prints neither and is caught by the exit status instead.
#
# The aggregate is dropped. lint-fixture-coverage prints "FAIL: 7 file(s) gained a rule without a fixture" after the
# per-file lines, and that sentence changes whenever the count changes - so a commit that FIXED one of the seven
# produced a new summary line and was blamed for it. A finding is about a file; a total is not one.
findings() { grep -E '^(FAIL|COULD-NOT-RUN|SELF-TEST FAILED)' | grep -vE '^FAIL: [0-9]+ file\(s\) gained a rule' | sort -u; }

measure() { # <commit> -> the checks' output on stdout; 0 clean, 1 something failed, 3 could not measure
  local sha="$1" dir out rc
  dir=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir, so $sha was not measured" >&2; return 3; }
  if ! git -C "$ROOT" archive "$sha" 2>/dev/null | tar -x -C "$dir" 2>/dev/null; then
    echo "COULD-NOT-RUN: $sha could not be exported, so nothing about it was measured" >&2
    rm -rf "$dir"; return 3
  fi
  # The commit's own files, read here because the export has no history: --root so a root commit's whole tree
  # counts as its change, which is the strict reading and the honest one.
  changed=$(git -C "$ROOT" diff-tree --no-commit-id --name-only -r --root "$sha" 2>/dev/null) || changed=""
  out=$(cd "$dir" && AUDIT_CHANGED="$changed" checks 2>&1); rc=$?
  rm -rf "$dir"
  printf '%s\n' "$out"
  [ "$rc" -eq 0 ] && return 0
  return 1
}

subject() { git -C "$ROOT" log -1 --format='%h %ad %s' --date=format:'%d %b %H:%M' "$1" 2>/dev/null || printf '%s' "$1"; }

# <commit> <findings of the commit before it> <1 if those findings are known, 0 if not> <file to write this
# commit's own findings into, so the tree is measured once>
# 0 nothing new, 1 it introduced something (printed), 3 could not measure.
audit_one() {
  local sha="$1" before="$2" known="$3" into="$4" out rc cur new
  out=$(measure "$sha"); rc=$?
  [ "$rc" -eq 3 ] && return 3
  cur=$(printf '%s\n' "$out" | findings | sed '/^$/d')
  printf '%s\n' "$cur" > "$into"
  if [ "$known" = 1 ]; then
    new=$(comm -13 <(printf '%s\n' "$before" | sed '/^$/d') <(printf '%s\n' "$cur") | sed '/^$/d')
  else
    # Nothing to compare with: what it carries cannot be attributed to it, so it is not blamed for it.
    new=""
  fi
  [ -n "$new" ] || return 0
  printf 'FAILED PUSH  %s\n' "$(subject "$sha")"
  printf '%s\n' "$new" | sed 's/^/              /'
  return 1
}

if [ "${SELFTEST:-0}" = "1" ]; then
  # Three commits written here: a clean one, one that adds a workflow which does not parse, and one that changes
  # nothing but a line of prose on top of it. The audit has to name the second, pass the third, and print the
  # parse failure once as standing debt - that last part is the rule this file was rewritten for, and a version
  # that blamed every commit carrying it would pass the first two assertions and fail the third.
  st=$(mktemp -d) || { echo "SELF-TEST: no temp dir"; exit 3; }
  trap 'rm -rf "$st"' EXIT
  ( cd "$st" && git init -q . && git config user.email t@t && git config user.name t
    mkdir -p .github/workflows tools/ci
    # The audited tree carries the checks it is judged by, in every commit, so a missing script cannot be
    # mistaken for a failing one.
    cp "$HERE/lint-workflow-shape.py" "$HERE/findings.py" "$HERE/lint-shell-declarations.py" \
       "$HERE/lint-fixture-coverage.py" "$HERE/fixture-coverage.json" tools/ci/ 2>/dev/null
    printf 'name: ok\non: workflow_dispatch\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo hi\n' \
      > .github/workflows/ok.yml
    git add -A && git commit -qm "a clean commit"
    printf 'name: bad\non: workflow_dispatch\njobs:  a:\n    runs-on: ubuntu-latest\n' > .github/workflows/bad.yml
    git add -A && git commit -qm "a commit with a workflow that does not parse"
    printf 'a line of prose\n' > NOTES.md
    git add -A && git commit -qm "a commit that only adds prose"
  ) || { echo "SELF-TEST: could not build the fixture repo"; exit 3; }
  ROOT="$st"
  bad_sha=$(git -C "$st" rev-parse HEAD~1)
  prose_sha=$(git -C "$st" rev-parse HEAD)
  clean_sha=$(git -C "$st" rev-parse HEAD~2)
  f_clean=$(measure "$clean_sha" | findings)
  f_bad=$(measure "$bad_sha" | findings)
  f_prose=$(measure "$prose_sha" | findings)
  if ! printf '%s\n' "$f_bad" | grep -q 'does not parse\|not in its syntax\|FAIL'; then
    echo "SELF-TEST FAIL: the commit that added the broken workflow has no finding to blame it for"; exit 1
  fi
  out=$(audit_one "$clean_sha" "" 1 "$st/f-clean" 2>&1); rc=$?
  if [ "$rc" -ne 0 ]; then echo "SELF-TEST FAIL: the clean commit exited $rc, wanted 0"; printf '%s\n' "$out"; exit 1; fi
  out=$(audit_one "$bad_sha" "$f_clean" 1 "$st/f-bad" 2>&1); rc=$?
  if [ "$rc" -ne 1 ]; then echo "SELF-TEST FAIL: the commit that added the broken workflow exited $rc, wanted 1"; printf '%s\n' "$out"; exit 1; fi
  printf '%s' "$out" | grep -q 'FAILED PUSH' || { echo "SELF-TEST FAIL: the commit that introduced the finding was not named"; exit 1; }
  out=$(audit_one "$prose_sha" "$f_bad" 1 "$st/f-prose" 2>&1); rc=$?
  if [ "$rc" -ne 0 ]; then
    echo "SELF-TEST FAIL: a commit that inherited the finding exited $rc, wanted 0 - it did not introduce it"
    printf '%s\n' "$out"; exit 1
  fi
  if printf '%s' "$out" | grep -q 'FAILED PUSH'; then
    echo "SELF-TEST FAIL: a commit that inherited the finding was named for it anyway"; exit 1
  fi
  printf '%s\n' "$f_prose" | grep -q 'does not parse\|not in its syntax\|FAIL' \
    || { echo "SELF-TEST FAIL: the inherited finding is not in the standing list, so the debt would be invisible"; exit 1; }
  echo "self-test: the commit that introduced a finding is named, the commit that only inherited it is not, and the finding is still printed as standing debt"
  exit 0
fi

if ! git -C "$ROOT" rev-parse --verify -q "$REF" >/dev/null; then
  echo "COULD-NOT-RUN: $REF is not readable, so no commit was audited"
  exit 3
fi

audited=0; blamed=0; unmeasured=0; standing=""; prev_find=""; prev_known=0
first=1
while read -r sha; do
  [ -n "$sha" ] || continue
  audited=$((audited+1))
  if [ "$first" = 1 ]; then
    # The commit before the window is measured too, so debt the oldest audited commit inherited is not blamed on
    # it. A root commit has no parent: everything it carries is its own, and that is a fact, not a guess.
    first=0
    if parent=$(git -C "$ROOT" rev-parse --verify -q "$sha^"); then
      pout=$(measure "$parent"); prc=$?
      if [ "$prc" -eq 3 ]; then
        echo "COULD-NOT-RUN: $parent could not be measured, so what $sha inherited cannot be told from what it added" >&2
        unmeasured=$((unmeasured+1))
      else
        prev_find=$(printf '%s\n' "$pout" | findings | sed '/^$/d'); prev_known=1
      fi
    else
      prev_find=""; prev_known=1
    fi
  fi
  out=$(audit_one "$sha" "$prev_find" "$prev_known" "$HERE/.audit-findings" 2>&1); rc=$?
  case "$rc" in
    1) blamed=$((blamed+1)); printf '%s\n' "$out" ;;
    3) unmeasured=$((unmeasured+1)); printf '%s\n' "$out" >&2 ;;
  esac
  cur=$(sed '/^$/d' "$HERE/.audit-findings" 2>/dev/null)
  standing="$cur"; prev_find="$cur"; prev_known=1
done < <(git -C "$ROOT" rev-list -n "$COUNT" "$REF" | tac)

standing_n=$(printf '%s\n' "$standing" | sed '/^$/d' | wc -l | tr -d ' ')
standing_files=$(printf '%s\n' "$standing" | sed -n 's/^FAIL: \([^:]*\):.*/\1/p' | sort -u | wc -l | tr -d ' ')
rm -f "$HERE/.audit-findings"
if [ "$standing_n" -gt 0 ]; then
  echo
  echo "standing - what the newest audited commit carries and this window did not introduce, named once:"
  printf '%s\n' "$standing" | sed '/^$/d' | sed 's/^/  /'
fi
echo
echo "main-push-audit: $audited commit(s) audited, $blamed introduced a refusal without a case, $standing_n finding(s) in $standing_files file(s) stand in the tree before this window, $unmeasured could not be measured"
if [ "$unmeasured" -gt 0 ]; then
  echo "COULD-NOT-RUN: $unmeasured tree(s) could not be exported or measured, so they have no verdict"
  exit 3
fi
if [ "$blamed" -gt 0 ]; then
  echo "FAIL: $blamed commit(s) landed on main having introduced a refusal without a fixture. Each is named above with the check and its reason; the push path runs these same three commands."
  exit 1
fi
echo "PASS: no commit in this window introduced a refusal without a fixture. The $standing_n finding(s) above predate it and are named, not forgiven."

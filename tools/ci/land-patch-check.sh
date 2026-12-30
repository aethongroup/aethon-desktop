#!/usr/bin/env bash
# A PATCH THAT LOST A HUNK IS A PATCH THAT SHIPS HALF A CHANGE.
#
# Measured 2026-12-27: 1fb7a2f78 declared three files in its patch and carried two. The new test file was
# applied to the tree but never committed - `git commit -a` stages modifications and not additions - so the
# workflow line that runs it landed with no file behind it, and the next dispatch would have gone red on a
# missing file rather than on the product. Nothing compared what the patch said with what the commit held.
#
# This is that comparison, and it is the last thing before the push: the number of files a patch names must
# equal the number of files the commit carries, and a mismatch names both lists and stops.
#
#   land-patch-check.sh <patch> <commit>     exit 0 equal, 1 mismatch, 3 could not measure
#   land-patch-check.sh --self-test
set -uo pipefail

# THE PATCH'S OWN HEADERS, NOT THE TREE. `git apply --numstat` reads the tree as well, so a patch that has
# already been applied - which is exactly the state when this runs, just before the push - would name no
# file at all and the check would pass by measuring nothing.
#
# AND A PATCH THAT FAILS `--check` MAY ALREADY BE IN THE TREE. `git apply --check` answers one question - does
# this patch fit this tree - and a patch that has landed does not fit it any more, so "patch failed" means one
# of two opposite things and the exit code cannot tell them apart. Measured 2026-12-30: four patches were
# reported to main as stale against a main that already carried all four, and the round of re-cutting them was
# avoided by asking the other question first. `git apply --check --reverse <patch>` passes exactly when the
# patch's changes are already present; run it before calling any patch failed, and confirm the landing by
# numstat at the commit that carried it. Same failure as the paragraph above, from the other side: a tool
# answered a question nobody asked, and the answer was read as a verdict.
named_by_patch() { grep -a '^diff --git ' "$1" 2>/dev/null | sed 's|^diff --git a/||; s| b/.*$||' | sort -u; }
carried_by_commit() { git show --name-only --format= "$1" 2>/dev/null | sed '/^$/d' | sort; }

check() {  # $1 patch, $2 commit
  local a b
  a=$(named_by_patch "$1") || true
  b=$(carried_by_commit "$2") || true
  if [ -z "$a" ]; then
    echo "COULD-NOT-RUN: the patch names no file (git apply --numstat read nothing), so what it changes is unknown"
    return 3
  fi
  if [ -z "$b" ]; then
    echo "COULD-NOT-RUN: the commit names no file, so what it carries is unknown"
    return 3
  fi
  if [ "$a" = "$b" ]; then
    echo "PASS: the patch names $(printf '%s\n' "$a" | wc -l) file(s) and the commit carries the same $(printf '%s\n' "$b" | wc -l)"
    printf '%s\n' "$a" | sed 's/^/  /'
    return 0
  fi
  echo "FAIL: the patch names these files and the commit does not carry the same set"
  echo "  in the patch, not in the commit:"
  comm -23 <(printf '%s\n' "$a") <(printf '%s\n' "$b") | sed 's/^/    /'
  echo "  in the commit, not in the patch:"
  comm -13 <(printf '%s\n' "$a") <(printf '%s\n' "$b") | sed 's/^/    /'
  echo "  (a file in the patch and not in the commit is usually an addition that was never staged:"
  echo "   git commit -a does not stage a new file. Stage it by name and amend before pushing.)"
  return 1
}

if [ "${1:-}" = "--self-test" ]; then
  T=$(mktemp -d); rc=0
  cd "$T" || exit 3
  git init -q . && git config user.email t@t && git config user.name t
  printf 'a\n' > keep.txt && printf 'b\n' > lost.txt && git add . && git commit -qm base
  # a patch that touches two files
  printf 'a2\n' > keep.txt && printf 'b2\n' > lost.txt && git diff > two.patch && git checkout -q -- .
  # a commit that carries only one of them: exactly the shape that shipped half a change
  printf 'a2\n' > keep.txt && git add keep.txt && git commit -qm half
  if check "$T/two.patch" HEAD > "$T/out" 2>&1; then echo "FAIL: a commit missing a file the patch names was accepted"; rc=1
  else echo "PASS: a commit that dropped a file the patch names is refused, and the missing file is named"; grep -q 'lost.txt' "$T/out" && echo "PASS: the refusal names lost.txt" || { echo "FAIL: the refusal did not name the missing file"; rc=1; }; fi
  # the same patch on a clean base, committed whole - the shape a landing should have
  git reset -q --hard HEAD~1
  # the patch file itself lives in the tree here; stage only what the patch names, which is what a landing does
  git apply "$T/two.patch" && git add keep.txt lost.txt && git commit -qm full
  if check "$T/two.patch" HEAD > /dev/null 2>&1; then echo "PASS: a commit carrying every file the patch names passes"
  else echo "FAIL: a complete commit was refused"; rc=1; fi
  rm -rf "$T"; exit "$rc"
fi

check "${1:?usage: land-patch-check.sh <patch> <commit>}" "${2:?usage: land-patch-check.sh <patch> <commit>}"

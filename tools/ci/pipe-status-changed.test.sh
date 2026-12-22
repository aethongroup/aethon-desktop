#!/usr/bin/env bash
# Two cases for the pipe-status gate's scoping, both required:
#   A: a file whose finding was already there, edited on a different line  -> PASS (the finding is INHERITED)
#   B: the same file, edited ON the finding's line                          -> FAIL (the finding is NEW)
# Without both, "scoped to the change" is a claim nothing checks: a rule that never refuses passes A, and a rule
# that still scopes by file passes B and fails A.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo_root=$(git -C "$here" rev-parse --show-toplevel)

work=$(mktemp -d) || exit 1
trap 'rm -rf "$work"' EXIT

git -C "$work" init -q
git -C "$work" config user.email t@example.invalid
git -C "$work" config user.name t
mkdir -p "$work/tools/ci"
cp "$here/pipe-status-changed.sh" "$work/tools/ci/"
cp "$here/lint-pipe-status.py" "$work/tools/ci/"

# The finding, in a file that is otherwise ordinary.
printf '%s\n' '#!/bin/sh' 'set -e' 'shasum -a 256 dist/*.dmg | tee ../out.sha256' 'echo done' > "$work/bad.sh"
git -C "$work" add -A && git -C "$work" commit -qm base

run_case() { # run_case <name> <expect: pass|fail>
  local name=$1 expect=$2 rc
  printf 'bad.sh\n' > "$work/changed.txt"
  ( cd "$work" && CHANGED=changed.txt bash tools/ci/pipe-status-changed.sh ) > "$work/out.txt" 2>&1
  rc=$?
  if [ "$expect" = pass ] && [ "$rc" -ne 0 ]; then
    echo "FAIL: case $name should have passed and exited $rc"; sed -n '1,8p' "$work/out.txt"; return 1
  fi
  if [ "$expect" = fail ] && [ "$rc" -eq 0 ]; then
    echo "FAIL: case $name should have been refused and exited 0"; sed -n '1,8p' "$work/out.txt"; return 1
  fi
  if [ "$expect" = pass ] && ! grep -q 'INHERITED' "$work/out.txt"; then
    echo "FAIL: case $name passed without naming the inherited finding, so it passed for the wrong reason"; return 1
  fi
  echo "ok   case $name ($expect)"
}

# A: edit a different line.
printf '%s\n' '#!/bin/sh' 'set -e' 'shasum -a 256 dist/*.dmg | tee ../out.sha256' 'echo done' 'echo added-elsewhere' > "$work/bad.sh"
git -C "$work" commit -qam edit-elsewhere
run_case "a finding already in the file, edited elsewhere" pass || exit 1

# B: edit the finding's own line (the tee target changes, the finding stays).
printf '%s\n' '#!/bin/sh' 'set -e' 'shasum -a 256 dist/*.dmg | tee ../out-2.sha256' 'echo done' 'echo added-elsewhere' > "$work/bad.sh"
git -C "$work" commit -qam edit-the-finding
run_case "the finding's own line changed" fail || exit 1

echo "PASS: pipe-status refuses the change that touches a finding and not the change that does not"

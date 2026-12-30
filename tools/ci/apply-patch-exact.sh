#!/usr/bin/env bash
# Apply a patch to the tree in front of you and prove it landed where the sender said.
#
# THE PROBLEM, MEASURED 2026-12-30 (ORION lane, relayed): a patch with its `index` lines stripped makes no claim
# about a base, and git apply is happy to place a hunk at a different offset when the surrounding context still
# matches - so "applied cleanly" becomes a statement about context, not about content or position. On a file with
# two similar blocks that is a silent wrong landing, and the diff afterwards looks right because it is right in
# content and wrong in place.
#
# So: check it applies, record the line numbers each hunk claims, apply, then read the line numbers git actually
# produced and require them to be the same. A hunk that moved is refused and the tree is put back, because the
# sender tested a tree where it did not move.
#
# WHICH HALF OF THE CHECK THIS IS. This catches the TREE moving: a hunk whose context still matches at a
# different line, applied at an offset the sender never tested. It cannot catch a SENDER who is wrong about where
# the change belongs - if their header names the wrong line and the context matches only there, the patch and the
# tree agree and this passes. The other half is the sender's, and it is not optional: they apply the patch to the
# tree they are sending against and diff the applied files against the files they intended, requiring an empty
# diff. Neither half covers the other, so a patch is trusted only when both have run.
#
# Usage: apply-patch-exact.sh --patch FILE [--root DIR]
# Exit: 0 applied and every hunk landed at the line the patch names; 1 it does not apply; 2 it applied at a
#       different offset and was reverted; 3 nothing was measured (no git, not a repo, no patch).
set -uo pipefail
patch=''; root='.'
while [ $# -gt 0 ]; do
  case "$1" in
    --patch) patch=${2:-}; shift 2 ;;
    --root) root=${2:-}; shift 2 ;;
    --self-test) exec bash "$0.self-test" ;;
    *) echo "apply-patch-exact: unknown argument $1" >&2; exit 3 ;;
  esac
done
[ -n "$patch" ] && [ -f "$patch" ] || { echo "COULD-NOT-RUN: no patch file was named or it does not exist" >&2; exit 3; }
git -C "$root" rev-parse --git-dir >/dev/null 2>&1 || { echo "COULD-NOT-RUN: $root is not a git work tree, so nothing was applied" >&2; exit 3; }

claimed=$(grep -E '^@@ ' "$patch" | sed -E 's/^@@ -([0-9]+)(,[0-9]+)? \+([0-9]+)(,[0-9]+)? @@.*/\1 \3/')
files=$(grep -E '^\+\+\+ ' "$patch" | sed -E 's#^\+\+\+ (b/)?##')

git -C "$root" apply --check "$patch" 2>/tmp/ape.err || {
  echo "FAIL: the patch does not apply to the tree in front of me: $(head -2 /tmp/ape.err | tr '\n' ' ')" >&2; exit 1; }
git -C "$root" apply "$patch" || { echo "FAIL: the patch passed --check and then failed to apply: $(head -2 /tmp/ape.err | tr '\n' ' ')" >&2; exit 1; }
# A PATCH THAT CREATES A FILE IS STILL A CLAIM, AND `git diff` DOES NOT SHOW AN UNTRACKED FILE. Measured 2026-12-30 on
# ORION's 0064: the new build/tests/boot-claims-row.sh has the hunk "@@ -0,0 +1,N @@", the tree showed nothing for it,
# and a correct patch was refused as a wrong landing. Intent-to-add makes the new file visible to the comparison.
for f in $files; do
  git -C "$root" ls-files --error-unmatch "$f" >/dev/null 2>&1 || git -C "$root" add -N -- "$f" >/dev/null 2>&1 || true
done

# THE COMPARISON IS HUNK FOR HUNK, BODY AND HEADER, against what the patch asked for. Header numbers alone
# cannot be compared: the patch's hunks carry the sender's context width, and a -U0 diff of the applied tree
# carries none, so the numbers differ on a landing that is perfectly correct. What must be identical is the
# hunk the patch asked for and the hunk the tree now shows - same old and new line numbers, same lines in the
# same order. A hunk placed at another offset changes the header numbers and is caught; a hunk placed on a
# different block of identical text changes them too.
if ! python3 - "$patch" "$root" $files <<'PYCMP'
import re, subprocess, sys
patch, root, files = sys.argv[1], sys.argv[2], sys.argv[3:]
text = open(patch, encoding='utf-8').read().splitlines()
# THE POSITIONS ARE THE CLAIM, AT THE SENDER'S OWN CONTEXT WIDTH. A body-for-body comparison is too strict: git
# re-segments hunks, so a patch can land in exactly the right place and still show different hunk boundaries
# (measured 2026-12-30 on nur's direction patch). So the width is read from the patch's first hunk and the same
# width is asked of the tree, and the numbers are compared. An offset changes them; nothing else does.
n = 3
for i, line in enumerate(text):
    if line.startswith('@@'):
        k = 0
        for nxt in text[i+1:]:
            if nxt.startswith(' '): k += 1
            else: break
        n = k or 3
        break
def headers(t):
    return re.findall(r'^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@', t, re.M)
want = headers('\n'.join(text))
got = headers(subprocess.run(['git','-C',root,'diff',f'-U{n}','--']+files, capture_output=True, text=True).stdout)
if want != got:
    print('FAIL: the patch names these hunk positions (old, new): %s' % want, file=sys.stderr)
    print('FAIL: and the tree shows (old, new): %s' % got, file=sys.stderr)
    sys.exit(1)
sys.exit(0)
PYCMP
then
  echo "FAIL: the context matched somewhere else, so this is a wrong landing and the tree is put back." >&2
  git -C "$root" apply -R "$patch" >/dev/null 2>&1 || echo "WARNING: the revert failed, inspect $root by hand" >&2
  git -C "$root" reset -q -- $files >/dev/null 2>&1 || true
  exit 2
fi
echo "applied exactly: $(printf '%s\n' "$files" | paste -sd' ' -), $(printf '%s\n' "$claimed" | wc -l | tr -d ' ') hunk(s), every one at the line the patch names"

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

# THE COMPARISON IS HUNK FOR HUNK, BODY AND HEADER, against what the patch asked for. Header numbers alone
# cannot be compared: the patch's hunks carry the sender's context width, and a -U0 diff of the applied tree
# carries none, so the numbers differ on a landing that is perfectly correct. What must be identical is the
# hunk the patch asked for and the hunk the tree now shows - same old and new line numbers, same lines in the
# same order. A hunk placed at another offset changes the header numbers and is caught; a hunk placed on a
# different block of identical text changes them too.
if ! python3 - "$patch" "$root" $files <<'PYCMP'
import subprocess, sys
patch, root, files = sys.argv[1], sys.argv[2], sys.argv[3:]
def sections(text):
    out, cur = {}, None
    for line in text.splitlines():
        if line.startswith('+++ '):
            cur = line[4:].strip()
            if cur.startswith('b/'): cur = cur[2:]
            out.setdefault(cur, [])
        elif line.startswith('@@') and cur:
            out[cur].append([line])
        elif cur and out[cur] and not line.startswith(('--- ', 'diff --git', 'index ')):
            if out[cur][-1] and (line[:1] in ' +-'):
                out[cur][-1].append(line)
    return out
want = sections(open(patch, encoding='utf-8').read())
got = sections(subprocess.run(['git','-C',root,'diff','-U3','--']+files, capture_output=True, text=True).stdout)
bad = 0
for f in files:
    w = [h for h in want.get(f, []) if h]
    g = [h for h in got.get(f, []) if h]
    if w != g:
        bad = 1
        print('FAIL: %s does not show the hunk the patch asked for.' % f, file=sys.stderr)
        for i in range(max(len(w), len(g))):
            a = w[i] if i < len(w) else ['(none)']
            b = g[i] if i < len(g) else ['(none)']
            if a != b:
                print('  asked: %s' % a[0], file=sys.stderr)
                print('  landed: %s' % b[0], file=sys.stderr)
sys.exit(1 if bad else 0)
PYCMP
then
  echo "FAIL: the context matched somewhere else, so this is a wrong landing and the tree is put back." >&2
  git -C "$root" apply -R "$patch" >/dev/null 2>&1 || echo "WARNING: the revert failed, inspect $root by hand" >&2
  exit 2
fi
echo "applied exactly: $(printf '%s\n' "$files" | paste -sd' ' -), $(printf '%s\n' "$claimed" | wc -l | tr -d ' ') hunk(s), every one at the line the patch names"

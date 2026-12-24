#!/usr/bin/env bash
# A rule pointed at a generated tree must refuse when the artifact moves and its source does not.
#
# Measured 2026-12-24: `node ident-web/build.mjs --check` PASSED on a page that had lost 644 lines, because it
# compares the checkout with what the generator produces and a broken source and its broken output agree with
# each other. A drift check is not a proof of the page. What catches it is tools/release/generated-copies.mjs,
# which builds each copy from its source and compares the digests - and this fixture exists so that rule can
# never quietly become another drift check that agrees with itself.
#
# Three cases, and the second is the one that matters:
#   a clean tree is accepted (otherwise the rule refuses everything and proves nothing);
#   a generated page edited by hand, with its source untouched, is refused AND named;
#   restoring the page is accepted again (so the refusal is about the edit, not about the worktree).
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
TMP=$(mktemp -d "${TMPDIR:-/tmp}/gc-fixture.XXXXXX")
cleanup() { git -C "$ROOT" worktree remove --force "$TMP" >/dev/null 2>&1 || rm -rf "$TMP"; }
trap cleanup EXIT

git -C "$ROOT" worktree add --detach "$TMP" HEAD >/tmp/gc-worktree.log 2>&1 || {
  echo "COULD-NOT-RUN: a worktree at HEAD could not be made, so nothing was measured"; tail -3 /tmp/gc-worktree.log; exit 3; }

run() { ( cd "$TMP" && node tools/release/generated-copies.mjs --quiet >"$1" 2>&1 ); }

# THE CONSOLE BUNDLE IS A BUILD OUTPUT AND IS NOT IN A FRESH WORKTREE. Without it the rule answers
# COULD-NOT-RUN (exit 3) for two of the five copies, and a fixture that read that as "refused" would prove
# nothing - so it is built here, and a failure to build is its own COULD-NOT-RUN rather than a red.
if ! ( cd "$TMP" && node ident-console/build.mjs >/tmp/gc-console.log 2>&1 ); then
  echo "COULD-NOT-RUN: the console bundle could not be built in the worktree, so the copies it feeds were not measured"
  tail -3 /tmp/gc-console.log; exit 3
fi

if ! run /tmp/gc-clean.txt; then
  echo "FAIL: the rule refuses a clean tree, so it cannot be the thing that catches a stale one"
  tail -5 /tmp/gc-clean.txt; exit 1
fi

PAGE="$TMP/ident-web/index.html"
test -f "$PAGE" || { echo "COULD-NOT-RUN: ident-web/index.html is not in this tree, so the fixture measured nothing"; exit 3; }
printf '\n<!-- fixture: a line the generator did not write -->\n' >> "$PAGE"

if run /tmp/gc-mutated.txt; then
  echo "FAIL: the rule accepted a tree whose generated page was edited by hand and whose source was not -"
  echo "      that is exactly the lock this rule exists to break, and a pass here means it cannot break it"
  exit 1
fi
grep -q 'ident-web' /tmp/gc-mutated.txt || { echo "FAIL: the rule refused but did not name ident-web"; tail -5 /tmp/gc-mutated.txt; exit 1; }
grep -q 'index.html' /tmp/gc-mutated.txt || { echo "FAIL: the rule refused but did not name the file that moved"; tail -5 /tmp/gc-mutated.txt; exit 1; }

git -C "$TMP" checkout -- ident-web/index.html
if ! run /tmp/gc-restored.txt; then
  echo "FAIL: the rule still refuses after the page was restored, so the refusal was not about the edit"
  tail -5 /tmp/gc-restored.txt; exit 1
fi

echo "PASS: a clean tree is accepted, a hand-edited generated page is refused by name, and restoring it is accepted again"

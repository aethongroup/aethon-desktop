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

# NO PRE-BUILT CONSOLE HERE, DELIBERATELY. A fresh worktree has no ident-console/dist/, and that is the
# machine the gate cannot trust: the rule now joins the console sources into a temp bundle of its own, so the
# clean case must pass on a checkout with no dist/ at all. If this fixture ever has to build the console
# first, the rule has gone back to reading whatever a previous local build left behind.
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

# A FILTER MUST NOT MAKE A CHECK IMPOSSIBLE TO PASS. `--only 'desk console page'` used to filter out the
# console-bundle step that writes the temp bundle, so the page check compared against a file that was never
# made and reported COULD-NOT-MEASURE on a clean tree. Measured 2026-12-31: the full run was green and the
# same check under --only could not measure. This case fails if that comes back, in either direction.
( cd "$TMP" && node tools/release/generated-copies.mjs --only 'desk console page' >/tmp/gc-only.txt 2>&1 )
if grep -q 'COULD-NOT-MEASURE' /tmp/gc-only.txt; then
  echo "FAIL: --only on a page check could not measure - the bundle step it depends on was filtered out"
  tail -3 /tmp/gc-only.txt; exit 1
fi
if grep -q '^FAIL' /tmp/gc-only.txt; then
  echo "FAIL: --only on the desk console page refused a clean tree"
  tail -3 /tmp/gc-only.txt; exit 1
fi
if ! grep -q 'ok    desk console page' /tmp/gc-only.txt; then
  echo "FAIL: --only on the desk console page did not run the check at all"
  tail -3 /tmp/gc-only.txt; exit 1
fi
echo "PASS: --only on a page check measures the copy instead of reporting that it could not"

#!/bin/sh
# The version authority, proved on the tree rather than on the message.
#
# The defect: tools/release/stamp-build.mjs preserved whatever version.json already carried, so on
# 2026-12-13 ident-web's stamp said 2.2.38 while sentrix-desk-src/package.json said 2.2.40, and a tool
# that only preserves cannot notice that what it preserves is behind. It now refuses when nobody names an
# authority, refuses when the authority disagrees with the stamp, and writes only when told which is which.
#
# What this fixture proves that the self-test cannot: a refusal leaves the tree byte-identical. This file's
# history has a refusal that printed "nothing was written" over a page it had already rewritten, so the
# order is checked against the bytes, not against the sentence.
set -u
cd "$(dirname "$0")/../../.." || exit 1
WORK=$(mktemp -d)
trap 'git -C "$(pwd)" worktree remove --force "$WORK/tree" >/dev/null 2>&1 || true; rm -rf "$WORK"' EXIT
bad=0
say() { printf '%s %s\n' "$1" "$2"; [ "$1" = FAIL ] && bad=1; return 0; }

# A git work tree, not a copy: the stamper reads the file list from git, so a copy has no git to ask and
# refuses before it reaches the version decision this test is about.
copy() {
  git -C "$(pwd)" worktree remove --force "$WORK/tree" >/dev/null 2>&1 || true
  rm -rf "$WORK/tree"
  git -C "$(pwd)" worktree add --detach -q "$WORK/tree" HEAD
}
digest() { (cd "$1" && find . -type f | sort | xargs sha256sum) | sha256sum | cut -d' ' -f1; }

# 1. No authority named: refuse, and name the number it would have preserved.
copy
before=$(digest "$WORK/tree/ident-web")
out=$(node tools/release/stamp-build.mjs --src "$WORK/tree/ident-web" --product ident 2>&1); rc=$?
after=$(digest "$WORK/tree/ident-web")
[ "$rc" -ne 0 ] && say PASS "no authority named is refused (exit $rc)" || say FAIL "no authority named exited 0"
printf '%s' "$out" | grep -q "no version authority was named" && say PASS "the refusal says no authority was named" || say FAIL "the refusal did not say why: $out"
printf '%s' "$out" | grep -qE "2\.2\.[0-9]+" && say PASS "the refusal names the number it would have preserved" || say FAIL "the refusal named no number: $out"
[ "$before" = "$after" ] && say PASS "the tree is byte-identical after the refusal" || say FAIL "the tree changed during a refused run"

# 2. An authority that disagrees with the stamp: refuse, name both numbers and both files.
copy
before=$(digest "$WORK/tree/ident-web")
printf '{"version":"9.9.9"}\n' > "$WORK/authority.json"
out=$(node tools/release/stamp-build.mjs --src "$WORK/tree/ident-web" --product ident --version-from "$WORK/authority.json" 2>&1); rc=$?
after=$(digest "$WORK/tree/ident-web")
[ "$rc" -ne 0 ] && say PASS "an authority that disagrees is refused (exit $rc)" || say FAIL "a disagreement was written without being asked"
printf '%s' "$out" | grep -q "9.9.9" && printf '%s' "$out" | grep -q "authority.json" && say PASS "the refusal names both numbers and the authority file" || say FAIL "the refusal did not name both sides: $out"
[ "$before" = "$after" ] && say PASS "the tree is byte-identical after the disagreement refusal" || say FAIL "the tree changed during a refused run"

# 3. The same disagreement, accepted: it writes the authority's number.
copy
printf '{"version":"9.9.9"}\n' > "$WORK/authority.json"
out=$(node tools/release/stamp-build.mjs --src "$WORK/tree/ident-web" --product ident --version-from "$WORK/authority.json" --accept-version-change 2>&1); rc=$?
[ "$rc" -eq 0 ] && say PASS "an accepted change is written (exit 0)" || say FAIL "an accepted change refused: $out"
grep -q '"version": "9.9.9"' "$WORK/tree/ident-web/version.json" && say PASS "version.json carries the authority's number" || say FAIL "version.json did not take the authority's number"

# 4. The tree named as the only authority still preserves, and says so.
copy
before=$(digest "$WORK/tree/ident-web")
out=$(node tools/release/stamp-build.mjs --src "$WORK/tree/ident-web" --product ident --version-authority-is-this-tree 2>&1); rc=$?
[ "$rc" -eq 0 ] && printf '%s' "$out" | grep -q "preserving" && say PASS "the tree as its own authority preserves and says so" || say FAIL "the tree-as-authority path did not preserve: $out"

[ "$bad" -eq 0 ] && echo "stamp-version-authority: every case passed - refusals leave the tree byte-identical, and a change is written only when accepted"
exit "$bad"

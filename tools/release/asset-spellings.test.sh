#!/usr/bin/env bash
# THE RELEASE SAYS WHICH PRODUCT IT IS; THE ASSETS HAVE TO BEGIN WITH THAT SPELLING.
#
# The defect this fixture exists for, measured 2027-01-02 in orion-desktop run 53253210290: the checker read
# everything before "-<version>" as the product's spelling, so "orion-linux-unblock-0.6.94.sh" was reported as a
# product called "orion-linux-unblock" and the release was refused for carrying "4 spellings" when it carried one
# product and two families. Renaming every helper to ORION changed nothing, which is why the anchor had to go.
#
# So the world this fixture builds is a release of one product, and the cases are the ones that decide whether the
# rule can fail on the fault it was built for:
#   1. the actual fault - a helper spelled in the wrong casing - is REFUSED and named;
#   2. an asset with no product prefix at all is REFUSED and named;
#   3. a release whose every asset begins with the product's spelling PASSES;
#   4. an asset declared as not the product's own PASSES, and the pass line names the declaration;
#   5. an asset that is neither prefixed nor declared is REFUSED even when the allowlist is in use - a declared
#      list must not become a hole;
#   6. a run with no product declared is COULD-NOT-RUN (3), never a pass: the checker does not read the product
#      out of a name, so with no product there is nothing to compare;
#   7. an empty asset list is COULD-NOT-RUN (3).
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
checker="$here/asset-spellings.mjs"
pass=0; fail=0
ok() { echo "  ok   $1"; pass=$((pass+1)); }
bad() { echo "  FAIL $1"; fail=$((fail+1)); }

[ -f "$checker" ] || { echo "FAIL: $checker is missing, so the spelling rule was not measured"; exit 1; }
command -v node >/dev/null || { echo "COULD-NOT-RUN: node is not on PATH"; exit 3; }

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# The release as ORION 0.6.94 actually carried it, with the helpers spelled in the product's own casing. This is
# the list case 3 asserts a PASS on, and case 1 breaks one name of.
cat > "$work/clean.txt" <<'L'
ORION-0.6.94-amd64.deb
ORION-0.6.94-arm64.dmg
ORION-0.6.94-linux.sha256
ORION-0.6.94-windows.build.txt
ORION-0.6.94-x64.dmg
ORION-0.6.94-x64.exe
ORION-0.6.94-x86_64.AppImage
ORION-0.6.94.build-identity-linux.json
ORION-linux-unblock-0.6.94.sh
ORION-linux-unblock-0.6.94.txt
ORION-macos-unblock-0.6.94.command
ORION-windows-unblock-0.6.94.cmd
L

run() { node "$checker" "$@" 2>&1; }

# ---- 3. the clean release passes ----------------------------------------------------------------
out=$(run --assets "$work/clean.txt" --product ORION --tag orion-desktop-v0.6.94); rc=$?
if [ "$rc" -eq 0 ]; then ok "a release whose every asset begins with ORION passes"; else bad "clean release wanted 0, got $rc: $out"; fi
case "$out" in *'begins with the product'"'"'s own spelling "ORION"'*) ok "the pass line names the rule it applied" ;; *) bad "the pass line does not name the rule: $out" ;; esac

# ---- 1. THE ACTUAL FAULT: a helper in the wrong casing is refused and named ----------------------
sed 's/^ORION-linux-unblock-0.6.94.sh$/orion-linux-unblock-0.6.94.sh/' "$work/clean.txt" > "$work/wrongcase.txt"
grep -q '^orion-linux-unblock-0.6.94.sh$' "$work/wrongcase.txt" || bad "the fixture did not plant the wrong-cased helper"
out=$(run --assets "$work/wrongcase.txt" --product ORION --tag orion-desktop-v0.6.94); rc=$?
if [ "$rc" -eq 1 ]; then ok "a helper spelled orion-* is refused (the fault that red the real run)"; else bad "wrong casing wanted 1, got $rc: $out"; fi
case "$out" in *'orion-linux-unblock-0.6.94.sh'*) ok "the refusal names the asset it refused" ;; *) bad "the refusal does not name the wrong-cased asset: $out" ;; esac
case "$out" in *'ORION-0.6.94-x64.exe'*) bad "the refusal blames an asset that is correctly spelled: $out" ;; *) ok "the refusal does not blame a correctly spelled asset" ;; esac

# ---- 2. an asset with no product prefix at all is refused and named ------------------------------
{ cat "$work/clean.txt"; echo 'something-else-0.6.94.tar.gz'; } > "$work/foreign.txt"
out=$(run --assets "$work/foreign.txt" --product ORION --tag orion-desktop-v0.6.94); rc=$?
if [ "$rc" -eq 1 ]; then ok "an asset with no product prefix is refused"; else bad "foreign asset wanted 1, got $rc: $out"; fi
case "$out" in *'something-else-0.6.94.tar.gz'*) ok "the refusal names the foreign asset" ;; *) bad "the refusal does not name the foreign asset: $out" ;; esac

# ---- 4. a declared non-product name passes, and the pass says so --------------------------------
{ cat "$work/clean.txt"; echo 'latest.yml'; } > "$work/declared.txt"
out=$(run --assets "$work/declared.txt" --product ORION --tag orion-desktop-v0.6.94 --allow 'latest.yml'); rc=$?
if [ "$rc" -eq 0 ]; then ok "a declared non-product name passes"; else bad "declared name wanted 0, got $rc: $out"; fi
case "$out" in *'latest.yml'*) ok "the pass line names the declaration it used" ;; *) bad "the pass line does not name the declaration: $out" ;; esac

# ---- 4b. a declared pattern is a pattern anywhere, and a pattern that matches nothing is not a hole -------
# Measured 2027-01-02: the LUCID lane declared "build-identity-*.json" for the identity documents it uploads
# under exactly that shape, and a checker that only understood a TRAILING star matched nothing and refused a
# release whose names were all declared. A declaration that silently matches nothing looks like a declaration.
{ cat "$work/clean.txt"; echo 'build-identity-linux.json'; echo 'build-identity-win.json'; } > "$work/pattern.txt"
out=$(run --assets "$work/pattern.txt" --product ORION --tag orion-desktop-v0.6.94 --allow 'build-identity-*.json'); rc=$?
if [ "$rc" -eq 0 ]; then ok "a star in the middle of a declared name matches the names it describes"; else bad "mid-string star wanted 0, got $rc: $out"; fi
case "$out" in *'build-identity-*.json'*) ok "the pass line names the pattern it used" ;; *) bad "the pass line does not name the pattern: $out" ;; esac
out=$(run --assets "$work/pattern.txt" --product ORION --tag orion-desktop-v0.6.94 --allow 'other-*.json'); rc=$?
if [ "$rc" -eq 1 ]; then ok "a pattern that matches nothing leaves the names it does not describe refused"; else bad "non-matching pattern wanted 1, got $rc: $out"; fi

# ---- 5. the allowlist is not a hole: undeclared, unprefixed names still fail ---------------------
out=$(run --assets "$work/foreign.txt" --product ORION --tag orion-desktop-v0.6.94 --allow 'latest.yml'); rc=$?
if [ "$rc" -eq 1 ]; then ok "a declared allowlist does not let an undeclared name through"; else bad "allowlist became a hole: wanted 1, got $rc: $out"; fi

# ---- 6. no product declared is could-not-run, never a pass --------------------------------------
out=$(run --assets "$work/clean.txt" --tag orion-desktop-v0.6.94); rc=$?
if [ "$rc" -eq 3 ]; then ok "no declared product is COULD-NOT-RUN (3), not a pass"; else bad "missing product wanted 3, got $rc: $out"; fi
case "$out" in *'does not read the product out of a name'*) ok "the could-not-run line says why it will not guess" ;; *) bad "the could-not-run line does not say why: $out" ;; esac

# ---- 7. an empty list is could-not-run ----------------------------------------------------------
: > "$work/empty.txt"
out=$(run --assets "$work/empty.txt" --product ORION --tag orion-desktop-v0.6.94); rc=$?
if [ "$rc" -eq 3 ]; then ok "an empty asset list is COULD-NOT-RUN (3)"; else bad "empty list wanted 3, got $rc: $out"; fi

# ---- and the one that proves the fixture is measuring the real thing ----------------------------
# The list from the real run, unchanged, must FAIL: if this passes, the checker has stopped seeing the fault
# that took run 53253210290 down and every case above is decoration.
cat > "$work/real.txt" <<'L'
ORION-0.6.94-x64.exe
ORION-0.6.94-x64.dmg
ORION-0.6.94-x86_64.AppImage
orion-linux-unblock-0.6.94.sh
orion-macos-unblock-0.6.94.command
orion-windows-unblock-0.6.94.cmd
L
out=$(run --assets "$work/real.txt" --product ORION --tag orion-desktop-v0.6.94); rc=$?
if [ "$rc" -eq 1 ]; then ok "the real 0.6.94 asset list is still refused (the checker has not gone blind)"; else bad "the real list wanted 1, got $rc: $out"; fi

# ---- the node fixture for the same rule, run from HERE so it is not a file nobody executes -----------------
# tools/release/run-all-tests.sh discovers *.test.sh, so the .mjs fixture beside this one would never run on its own.
# A fixture that is never executed is not coverage, so this case runs it and repeats its verdict.
if out=$(node "$here/asset-spellings.test.mjs" 2>&1); then
  ok "the node fixture for this rule passes ($(printf '%s' "$out" | tail -1))"
else
  bad "the node fixture for this rule failed: $(printf '%s' "$out" | tail -3)"
fi

echo "asset-spellings: $pass passed, $fail failed"
[ "$fail" -eq 0 ] || exit 1

#!/usr/bin/env bash
# A GATE THAT HAS NEVER REFUSED ANYTHING IS A GATE NOBODY HAS TESTED.
#
# tools/android/inset-zero-proof.mjs claims that a page takes the shell's inset when the WebView reports 0.
# This proves the gate can say no: it builds a copy of the FORGE page with the second source taken out of
# its rule - the exact defect the gate exists for - and requires the gate to refuse it, then runs the gate
# against the real page and requires it to pass.
#
# Exit 0 when both directions hold, 1 when the gate is blind in either, 3 when the fixture could not be built.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../.." && pwd)
GATE="$ROOT/tools/android/inset-zero-proof.mjs"
PAGE="$ROOT/forge-desk-src/app/index.html"
[ -r "$GATE" ] || { echo "COULD-NOT-RUN: $GATE is not readable"; exit 3; }
[ -r "$PAGE" ] || { echo "COULD-NOT-RUN: $PAGE is not readable"; exit 3; }
command -v node >/dev/null 2>&1 || { echo "COULD-NOT-RUN: node is not on PATH"; exit 3; }
command -v google-chrome >/dev/null 2>&1 || command -v chromium >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no Chrome on PATH, so no layout can be computed"; exit 3; }

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
fails=0

# The defect, made real: the rule keeps env() and loses the shell's number.
mkdir -p "$TMP/envonly"
sed 's/max(var(--env-sat, env(safe-area-inset-top, 0px)), var(--native-sat, 0px))/env(safe-area-inset-top, 0px)/' \
  "$PAGE" > "$TMP/envonly/index.html"
if grep -q 'max(var(--env-sat' "$TMP/envonly/index.html"; then
  echo "COULD-NOT-RUN: the fixture could not remove the second source from the rule, so it proves nothing"; exit 3
fi
cp -r "$ROOT/forge-desk-src/app/." "$TMP/envonly/" 2>/dev/null || true
# the copy keeps the mutated page, not the original one the cp brought along
sed 's/max(var(--env-sat, env(safe-area-inset-top, 0px)), var(--native-sat, 0px))/env(safe-area-inset-top, 0px)/' \
  "$PAGE" > "$TMP/envonly/index.html"

out=$(cd "$ROOT" && node "$GATE" --only forge --page-override "forge=$TMP/envonly/index.html" 2>&1); rc=$?
[ "$rc" = "1" ] || { echo "FAIL: the gate exited $rc on a page that only reads env(), so it cannot see the defect it exists for: $out"; fails=$((fails+1)); }
printf '%s' "$out" | grep -q '^FAIL forge' || { echo "FAIL: the gate did not say FAIL for the env()-only page: $out"; fails=$((fails+1)); }

out2=$(cd "$ROOT" && node "$GATE" --only forge 2>&1); rc2=$?
[ "$rc2" = "0" ] || { echo "FAIL: the gate exited $rc2 on the real page, so it refuses a page that is right: $out2"; fails=$((fails+1)); }

[ "$fails" -gt 0 ] && { echo "FAILED: $fails case(s)"; exit 1; }
echo "PASSED: the gate refuses a page that only reads env() and passes the page that takes the shell's number"

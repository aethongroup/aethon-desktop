#!/usr/bin/env bash
# Planted cases for the absolute-pack-directory rule in i18n-placeholders.mjs.
# Run: bash tools/release/i18n-placeholders-absolute.test.sh
#
# Why this file exists: on 2026-12-25 run 51831916083 (i18n source gate) was red because the eon-android surface
# could not be read, and it never could. Its pack directory is an absolute path from eonAndroidPacks(), and the
# surface joined it onto '.' - path.join('.', '/tmp/x') is 'tmp/x' - so it looked for a relative path that does not
# exist and reported "no packs at /tmp/..." about a directory sitting right there. These cases pin the rule that
# an absolute path is used as it is, and that a directory that is genuinely missing still says so.
set -uo pipefail
cd "$(dirname "$0")/../.." || { echo "CALLED WRONG (exit 2): this script could not reach the repo root from $(dirname "$0"), so no path it holds means anything" >&2; exit 2; }
TOOL=tools/release/i18n-placeholders.mjs
pass=0; fail=0
ok() { pass=$((pass + 1)); echo "PASS: $*"; }
no() { fail=$((fail + 1)); echo "FAIL: $*"; }

# 1. The demonstration, in one line of node: this is the whole defect.
joined=$(node -e "const p=require('node:path'); process.stdout.write(p.join('.', '/tmp/eon/web/public/i18n'))")
if [ "$joined" = "tmp/eon/web/public/i18n" ]; then
  ok "path.join('.', <absolute>) drops the leading slash - '$joined' - which is the defect"
else
  no "path.join no longer behaves as this rule assumes ('$joined'), so re-read the rule before trusting it"
fi

T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir -p "$T/eon/web/public/i18n"
printf '{"a":"saved","b":"plain"}\n' > "$T/eon/web/public/i18n/en.json"
printf '{"a":"sauve","b":"simple"}\n' > "$T/eon/web/public/i18n/ar.json"

# 2. An absolute EON_TREE_DIR is read, not joined onto '.'.
out=$(EON_TREE_DIR="$T/eon/web/public" node "$TOOL" --surface eon-android 2>&1); rc=$?
if [ "$rc" = "0" ] && grep -q "eon-android: read 1" <<<"$out"; then
  ok "an absolute pack directory is read: $(grep 'eon-android' <<<"$out")"
else
  no "an absolute pack directory was not read (exit $rc): $(head -2 <<<"$out" | tr '\n' ' ')"
fi

# 3. A directory that is genuinely missing still fails, and names the tree it could not read.
out=$(EON_TREE_DIR="$T/nothing-here" node "$TOOL" --surface eon-android 2>&1); rc=$?
if [ "$rc" = "3" ] && grep -q "COULD-NOT-RUN" <<<"$out"; then
  ok "a missing tree is COULD-NOT-RUN, naming it"
else
  no "a missing tree did not say COULD-NOT-RUN (exit $rc): $(head -1 <<<"$out")"
fi

# 4. The surfaces whose packs are relative are unchanged: lucid-web still reads its own directory.
out=$(node "$TOOL" --surface lucid-web 2>&1); rc=$?
if [ "$rc" = "0" ] && grep -q "lucid-web" <<<"$out"; then
  ok "a relative surface still reads its own directory: $(grep 'lucid-web' <<<"$out" | head -1)"
else
  no "a relative surface stopped working (exit $rc): $(head -2 <<<"$out" | tr '\n' ' ')"
fi

echo ""; echo "$pass passed, $fail failed"; [ "$fail" = "0" ]

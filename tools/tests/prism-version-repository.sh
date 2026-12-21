#!/usr/bin/env bash
# A PRISM deploy must publish /version.json naming the repository that published it, and the deploy must
# refuse a document that does not. The field exists because a check guessed the repository from a commit and
# reported a page 1604 commits behind the tree it was published from (2026-12-21).
set -uo pipefail
cd "$(dirname "$0")/.." && cd ..
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
PASS=0; FAIL=0
ok()  { echo "PASS: $*"; PASS=$((PASS+1)); }
bad() { echo "FAIL: $*"; FAIL=$((FAIL+1)); }
J=tools/release/jqbody.sh
REPO=aethongroup/aethon-desktop

printf '%s\n' '{"product":"prism","build":"v7ccba8a","version":"1.0.150","source_commit":"03c3b50"}' > "$T/bare.json"
printf '%s\n' '{"product":"prism","build":"v7ccba8a","version":"1.0.150","source_commit":"03c3b50","repository":"aethongroup/aethon-desktop"}' > "$T/named.json"

if bash "$J" --file "$T/bare.json" --arg r "$REPO" '.repository==$r' >/dev/null 2>&1; then
  bad "a document with no repository passed the guard"
else ok "a document with no repository is refused by the guard"; fi
if bash "$J" --file "$T/named.json" --arg r "$REPO" '.repository==$r' >/dev/null 2>&1; then
  ok "a document naming the repository passes the guard"
else bad "a document naming the repository was refused"; fi
if bash "$J" --file "$T/named.json" --arg r "aethongroup/other" '.repository==$r' >/dev/null 2>&1; then
  bad "a document naming a different repository passed"; else ok "and a different repository is refused"; fi

# The stamp and the guard are both in the deploy, or the guard could pass on a tree file that already had the
# field while a future deploy stops writing it.
grep -q "jq --arg r \"\$_REPO\" '.repository=\$r'" tools/release/deploy-prism.sh && ok "the deploy stamps the repository into the built version.json" || bad "the deploy no longer stamps the repository"
grep -q "'\.repository==\$r'" tools/release/deploy-prism.sh && ok "and refuses a built version.json that does not carry it" || bad "the deploy no longer guards the field"

echo "---- $PASS passed, $FAIL failed"
[ "$FAIL" = 0 ]

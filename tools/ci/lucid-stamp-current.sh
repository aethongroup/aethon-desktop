#!/usr/bin/env bash
# lucid-stamp-current.sh - does lucid-web/version.json name the build its own tree derives?
#
# Why this exists as a local rule and not only as a CI gate: on 2026-12-26 two commits touched lucid-web
# without stamping it - the 1.10.168 cut, which deleted lucid-web/i18n/ar.json, and the readme-count patch
# after it - so the tree derived v709d86f, the carrier said vbbca84a and the site served v7b47eb8. Three ids
# for one surface, found by three gates going red after the push instead of by one command before it.
#
# The check is the derivation, not a copy of it: build-id.py answers for the tree, and the carrier is compared
# to that answer. Exit 0 the carrier is the derivation, 1 it is not (naming both and the command that fixes it),
# 3 nothing could be measured - which is never a pass.
set -uo pipefail
DIR=${1:-lucid-web}
DERIVED=$(python3 tools/release/build-id.py lucid --from-tree "$DIR" 2>&1)
rc=$?
case "$rc" in
  0) : ;;
  *) echo "COULD-NOT-RUN: the derivation did not answer for $DIR (exit $rc): $(printf '%s' "$DERIVED" | tail -1)"; exit 3 ;;
esac
DERIVED=$(printf '%s' "$DERIVED" | tail -1 | tr -d '[:space:]')
case "$DERIVED" in
  v*) : ;;
  *) echo "COULD-NOT-RUN: the derivation answered '$DERIVED', which is not a build id"; exit 3 ;;
esac
CARRIED=$(python3 -c "import json,sys;print(json.load(open('$DIR/version.json')).get('build') or '')" 2>/dev/null || true)
[ -n "$CARRIED" ] || { echo "COULD-NOT-RUN: $DIR/version.json names no build, so there is nothing to compare with $DERIVED"; exit 3; }
if [ "$CARRIED" != "$DERIVED" ]; then
  echo "FAIL: $DIR derives $DERIVED and its carrier says $CARRIED - the tree moved and the stamp did not."
  echo "      Fix it with the tool that owns the id, then commit every file it rewrites:"
  echo "      node tools/release/lucid-stamp.mjs --dir $DIR --build $DERIVED"
  exit 1
fi
echo "lucid stamp is current: $DIR derives $DERIVED and its carrier names it"

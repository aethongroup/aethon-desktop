#!/usr/bin/env bash
# A deploy must not publish a tree that cannot name itself.
#
# Why this exists: on 2026-12-10 cortex-datum served version.json with build "vplaceholder" and a
# source_commit from the previous tree. build.mjs writes the placeholder into the four carriers first,
# derives the id from the settled tree, and only then replaces it - so a build that dies in between
# leaves a tree whose carriers all say "vplaceholder". They agree with each other, which is why the
# deploy's own agreement check passed: step 1 compared version.json to sw.js and found two identical
# placeholders. Every downstream step then compared the host to the same placeholder and went green.
#
# So the deploy refuses two things before it uploads anything: a placeholder, and a committed tree
# whose id is not the hash of its own bytes.
#
# Usage: tools/release/assert-cortex-stamp.sh [cortex/site-src]
# Exit: 0 the tree can name itself; 1 it cannot and must not publish; 3 the check could not measure.
set -uo pipefail
DIR=${1:-cortex/site-src}
fail() { echo "FAIL: $*"; exit 1; }
cannot() { echo "CANNOT MEASURE: $*"; exit 3; }

[ -f "$DIR/public/version.json" ] || cannot "there is no $DIR/public/version.json to read a build id from"
[ -f "$DIR/public/sw.js" ] || cannot "there is no $DIR/public/sw.js to read a cache name from"
[ -f "$DIR/public/index.html" ] || cannot "there is no $DIR/public/index.html to read a meta tag from"

V=$(python3 -c 'import json,sys
try: print(json.load(open(sys.argv[1])).get("build",""))
except Exception: print("")' "$DIR/public/version.json" 2>/dev/null) || V=""
[ -n "$V" ] || cannot "$DIR/public/version.json carries no build field"

case "$V" in
  vplaceholder|placeholder|none|null|"")
    fail "the tree's version.json says build '$V': that is what a build writes before it stamps itself, so this tree was never stamped. A deploy that cannot stamp itself does not publish." ;;
esac

( cd "$DIR" && node tools/guard-build-stamp.mjs ) || fail "the committed tree's build id is not the hash of its own bytes (see the guard above)"
echo "stamp: $V is the tree's own id, and all four carriers agree"

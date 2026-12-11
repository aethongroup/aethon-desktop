#!/usr/bin/env bash
# A deploy must not publish a tree that cannot name itself.
#
# This is the portable half of the rule CORTEX's deploy learned the hard way: on 2026-12-11
# cortex-datum served build "vplaceholder" because the build writes a placeholder into its carriers,
# stamps the real id after the tree settles, died in between, and the commit carried that state. The
# deploy compared two carriers, found two identical placeholders, and went green - equality between two
# wrong things is not agreement. Every later step then compared the host to the same placeholder.
#
# Any product's deploy can use this: it asks three questions and nothing about CORTEX.
#   1. does the tree carry a build id at all, and is it not the placeholder its build writes?
#   2. does the product's own guard say every carrier agrees?
#   3. does the id the carriers publish equal the id the tree's bytes derive?
#
# Usage:
#   tools/release/assert-stamp.sh --dir cortex/site-src \
#     --id-file public/version.json --field build --placeholder vplaceholder \
#     --guard 'node tools/guard-build-stamp.mjs' \
#     --derive 'python3 ../../tools/release/build-id.py cortex --from-tree public'
#   (--guard and --derive run with the shell inside --dir)
# Exit: 0 the tree can name itself; 1 it must not publish; 3 the check could not measure.
set -uo pipefail
DIR=""; IDFILE="public/version.json"; FIELD="build"; PLACEHOLDER=""; GUARD=""; DERIVE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --dir) DIR=${2:-}; shift 2 ;;
    --id-file) IDFILE=${2:-}; shift 2 ;;
    --field) FIELD=${2:-}; shift 2 ;;
    --placeholder) PLACEHOLDER=${2:-}; shift 2 ;;
    --guard) GUARD=${2:-}; shift 2 ;;
    --derive) DERIVE=${2:-}; shift 2 ;;
    *) echo "CANNOT MEASURE: unknown argument $1"; exit 3 ;;
  esac
done
fail() { echo "FAIL: $*"; exit 1; }
cannot() { echo "CANNOT MEASURE: $*"; exit 3; }

[ -n "$DIR" ] || cannot "no --dir given, so there is no tree to read"
[ -n "$DERIVE" ] || cannot "no --derive command given, so there is no way to know what this tree's id is"
[ -f "$DIR/$IDFILE" ] || cannot "there is no $DIR/$IDFILE to read a build id from"

command -v python3 >/dev/null 2>&1 || { echo "CANNOT MEASURE: python3 is not on this machine, so the build id in $DIR/$IDFILE could not be read"; exit 3; }
ID=$(python3 - "$DIR/$IDFILE" "$FIELD" <<'PY' 2>/dev/null
import json,sys
try:
    v=json.load(open(sys.argv[1]))
    print(v.get(sys.argv[2], "") if isinstance(v, dict) else "")
except Exception:
    print("")
PY
) || ID=""
[ -n "$ID" ] || cannot "$DIR/$IDFILE carries no $FIELD field"

if [ -n "$PLACEHOLDER" ] && [ "$ID" = "$PLACEHOLDER" ]; then
  fail "the tree's $IDFILE says $FIELD '$ID': that is what a build writes before it stamps itself, so this tree was never stamped. A deploy that cannot stamp itself does not publish."
fi
case "$ID" in vplaceholder|placeholder|none|null) fail "the tree's $IDFILE says $FIELD '$ID', which is a placeholder, not a build id" ;; esac

if [ -n "$GUARD" ]; then
  ( cd "$DIR" && bash -c "$GUARD" ) || fail "the tree's carriers do not agree with each other (see the guard above)"
fi

DERIVED=$( cd "$DIR" && bash -c "$DERIVE" 2>/dev/null | tr -d '[:space:]' ) || DERIVED=""
[ -n "$DERIVED" ] || cannot "the derive command printed nothing, so this tree's id could not be computed"
[ "$DERIVED" = "$ID" ] || fail "the carriers say $ID and the tree's own bytes derive $DERIVED: the id does not describe what would be published"
echo "stamp: $ID is the tree's own id, and the product's guard passed"

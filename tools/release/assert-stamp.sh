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
# TWO MODES, AND THEY ARE NOT THE SAME KIND OF CHECK.
#   commit (default)  derives the id from the tree and compares the carriers THE REPOSITORY HOLDS. It runs in a
#                     fresh checkout, which is what makes the claim reproducible by somebody else. A carrier the
#                     build writes and the repository does not hold (version.json) cannot be in it by definition,
#                     and this mode says so in one line instead of failing on its absence.
#   --built           the post-build check: the id file exists because a build wrote it, the product's guard
#                     compares all four carriers, and the id must equal the derived one.
#
# Exit: 0 the tree can name itself; 1 it must not publish; 3 the check could not measure.
set -uo pipefail
DIR=""; IDFILE="public/version.json"; FIELD="build"; PLACEHOLDER=""; GUARD=""; DERIVE=""; MODE="commit"; CARRIERS=()
while [ $# -gt 0 ]; do
  case "$1" in
    --dir) DIR=${2:-}; shift 2 ;;
    --id-file) IDFILE=${2:-}; shift 2 ;;
    --field) FIELD=${2:-}; shift 2 ;;
    --placeholder) PLACEHOLDER=${2:-}; shift 2 ;;
    --guard) GUARD=${2:-}; shift 2 ;;
    --derive) DERIVE=${2:-}; shift 2 ;;
    --built) MODE="built"; shift ;;
    --committed-carrier) CARRIERS+=("${2:-}"); shift 2 ;;
    *) echo "CANNOT MEASURE: unknown argument $1"; exit 3 ;;
  esac
done
fail() { echo "FAIL: $*"; exit 1; }
cannot() { echo "CANNOT MEASURE: $*"; exit 3; }

[ -n "$DIR" ] || cannot "no --dir given, so there is no tree to read"
[ -n "$DERIVE" ] || cannot "no --derive command given, so there is no way to know what this tree's id is"
command -v python3 >/dev/null 2>&1 || { echo "CANNOT MEASURE: python3 is not on this machine, so this tree's build id could not be computed"; exit 3; }

DERIVED=$( cd "$DIR" && bash -c "$DERIVE" 2>/dev/null | tr -d '[:space:]' ) || DERIVED=""
[ -n "$DERIVED" ] || cannot "the derive command printed nothing, so this tree's id could not be computed"

if [ "$MODE" = "commit" ]; then
  # THE CARRIERS THE REPOSITORY HOLDS, against the id the repository's own bytes derive. No build output is read
  # here, so a second party can re-run this from a clone: that is the whole point of the mode.
  [ ${#CARRIERS[@]} -gt 0 ] || cannot "no --committed-carrier was given, so there is nothing to compare the derived id with"
  for c in "${CARRIERS[@]}"; do
    [ -f "$DIR/$c" ] || cannot "$DIR/$c is not in the tree, so the carrier this repository is supposed to hold is missing"
  done
  for c in "${CARRIERS[@]}"; do
    grep -qF "$DERIVED" "$DIR/$c" || fail "$DIR/$c does not carry $DERIVED, which the tree's own bytes derive: the carrier and the bytes disagree"
  done
  echo "stamp: $DERIVED is the tree's own id, and these carriers carry it: ${CARRIERS[*]}"
  echo "stamp: commit mode - version.json is written by the build and is not in the repository, so it is not compared here; run with --built after a build to compare all four."
  exit 0
fi

[ -f "$DIR/$IDFILE" ] || cannot "there is no $DIR/$IDFILE to read a build id from, so the post-build check has nothing to compare - the tree was not built here"
ID=$(python3 - "$DIR/$IDFILE" "$FIELD" <<'PYID'
import json,sys
try:
    v=json.load(open(sys.argv[1]))
    print(v.get(sys.argv[2], "") if isinstance(v, dict) else "")
except Exception:
    print("")
PYID
) || ID=""
[ -n "$ID" ] || cannot "$DIR/$IDFILE carries no $FIELD field"

if [ -n "$PLACEHOLDER" ] && [ "$ID" = "$PLACEHOLDER" ]; then
  fail "the tree's $IDFILE says $FIELD '$ID': that is what a build writes before it stamps itself, so this tree was never stamped. A deploy that cannot stamp itself does not publish."
fi
case "$ID" in vplaceholder|placeholder|none|null) fail "the tree's $IDFILE says $FIELD '$ID', which is a placeholder, not a build id" ;; esac

if [ -n "$GUARD" ]; then
  ( cd "$DIR" && bash -c "$GUARD" ) || fail "the tree's carriers do not agree with each other (see the guard above)"
fi

[ "$DERIVED" = "$ID" ] || fail "the carriers say $ID and the tree's own bytes derive $DERIVED: the id does not describe what would be published"
echo "stamp: $ID is the tree's own id, and the product's guard passed"
echo "stamp: post-build check - it read $IDFILE, which a build wrote. The commit-mode check is the one that runs in a fresh clone."

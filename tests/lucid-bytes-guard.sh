#!/usr/bin/env bash
# Planted faults for tools/release/lucid-bytes-guard.sh.
#
# A guard that has never been shown a failing case is a guard nobody knows works: this project's
# recurring failure is a check that reports zero because it is broken. Each case here fixes both values
# the guard compares and asserts the exit code AND the sentence it printed, so a guard that cannot read
# cannot pass as one that agreed.
set -uo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT" || exit 1
WORK=$(mktemp -d)
PORT=${PORT:-8199}
SITE="http://127.0.0.1:$PORT"
fails=0

pass() { echo "PASS $1"; }
fail() { echo "FAIL $1 :: $2"; fails=$((fails + 1)); }

# The real tree: build-id.py reads committed bytes through git, so a fixture outside a checkout derives
# nothing at all ("the id cannot be a fact about the committed bytes"). Both values are read from the tree
# rather than typed here, so this test does not go stale when the version moves.
TREE_ID=$(python3 tools/release/build-id.py lucid --from-tree lucid-web | tail -1)
TREE_VERSION=$(python3 -c "import json;print(json.load(open('lucid-web/version.json'))['version'])")
[ -n "$TREE_ID" ] || { echo "FAIL: lucid-web derived no id, so no case below could be decided"; exit 1; }
OLDER=$(python3 -c "v='$TREE_VERSION'.split('.');print('%s.%s.%d' % (v[0],v[1],int(v[2])-1))")
echo "tree: $TREE_VERSION $TREE_ID (older version for the moved case: $OLDER)"

# The site the guard reads, served from disk so each case can set its own values.
mkdir -p "$WORK/site"
serve() { printf '%s\n' "$1" > "$WORK/site/version.json"; }
start_site() { (cd "$WORK/site" && python3 -m http.server "$PORT" >/dev/null 2>&1 &) ; sleep 1.2; }
stop_site() { pkill -f "http.server $PORT" >/dev/null 2>&1; sleep 0.3; }

run() { LUCID_SITE="$SITE" LUCID_TREE="lucid-web" PREVIEW="${1:-0}" bash tools/release/lucid-bytes-guard.sh; }

start_site

# 1. The same bytes the site serves: nothing moves, no bump needed.
serve "{\"version\":\"$TREE_VERSION\",\"build\":\"$TREE_ID\"}"
out=$(run); code=$?
if [ "$code" = 0 ] && printf '%s' "$out" | grep -q "nothing moves"; then pass "same bytes passes"; else fail "same bytes passes" "exit $code :: $out"; fi

# 2. Bytes move and the version moves with them: a release being named.
serve "{\"version\":\"$OLDER\",\"build\":\"vdeadbeef\"}"
out=$(run); code=$?
if [ "$code" = 0 ] && printf '%s' "$out" | grep -q "the version moves with them"; then pass "bumped version passes"; else fail "bumped version passes" "exit $code :: $out"; fi

# 3. Bytes move and the version does not: the 14 Dec case, refused with the reason.
serve "{\"version\":\"$TREE_VERSION\",\"build\":\"vdeadbeef\"}"
out=$(run); code=$?
if [ "$code" = 1 ] && printf '%s' "$out" | grep -q "both are labelled $TREE_VERSION" && printf '%s' "$out" | grep -q "would reach nobody"; then
  pass "same version, moved bytes is refused"
else fail "same version, moved bytes is refused" "exit $code :: $out"; fi

# 4. A preview is not held to production's version.
out=$(run 1); code=$?
if [ "$code" = 0 ] && printf '%s' "$out" | grep -q "NOT CHECKED (preview)"; then pass "preview is not checked"; else fail "preview is not checked" "exit $code :: $out"; fi

# 5. Nothing readable is not a pass: it says so and exits 3.
stop_site
out=$(run); code=$?
if [ "$code" = 3 ] && printf '%s' "$out" | grep -q "COULD-NOT-RUN"; then pass "unreadable site exits 3"; else fail "unreadable site exits 3" "exit $code :: $out"; fi

rm -rf "$WORK"
if [ "$fails" -gt 0 ]; then echo "RESULT: FAIL ($fails)"; exit 1; fi
echo "RESULT: PASS (5 cases)"

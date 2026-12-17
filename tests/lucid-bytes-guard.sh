#!/usr/bin/env bash
# Planted faults for the bytes guard: through the lucid shim over the real lucid-web tree, and directly
# against tools/release/web-bytes-guard.sh for FORGE, whose tree lives in aethongroup/forge and so is
# built here as a small git checkout rather than read from this repository.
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

# ---- FORGE, through the shared script rather than the lucid shim. Its tree is not in this repository, so
# the case builds one: build-id.py reads committed bytes through git, and refuses anything else, so the
# fixture is a real checkout with the label beside the tree, which is the shape aethongroup/forge has.
FTREE="$WORK/forge/public"
mkdir -p "$FTREE"
printf '<!doctype html><meta name="build" content="forge-vabc1234">' > "$FTREE/index.html"
printf 'const C="forge-vabc1234";\n' > "$FTREE/sw.js"
printf '{"product":"forge","build":"forge-vabc1234","version":"1.0.44","id_def":4}\n' > "$FTREE/version.json"
git -C "$WORK/forge" init -q
git -C "$WORK/forge" add -A
git -C "$WORK/forge" -c user.email=test@example -c user.name=test commit -qm fixture
FID=$(python3 tools/release/build-id.py forge --from-tree "$FTREE" | tail -1)
FVER=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['version'])" "$FTREE/version.json")
if [ -z "$FID" ]; then echo "FAIL: the forge fixture derived no id, so no forge case could be decided"; fails=$((fails+1)); fi
FOLDER=$(python3 -c "v='$FVER'.split('.');print('%s.%s.%d' % (v[0],v[1],int(v[2])-1))")
echo "forge fixture: $FVER $FID (older version for the moved case: $FOLDER)"
runf() { bash tools/release/web-bytes-guard.sh forge --tree "$FTREE" --site "$SITE"; }

start_site
serve "{\"version\":\"$FVER\",\"build\":\"$FID\"}"
out=$(runf); code=$?
if [ "$code" = 0 ] && printf '%s' "$out" | grep -q "nothing moves"; then pass "forge: same bytes passes"; else fail "forge: same bytes passes" "exit $code :: $out"; fi

serve "{\"version\":\"$FOLDER\",\"build\":\"vdeadbeef\"}"
out=$(runf); code=$?
if [ "$code" = 0 ] && printf '%s' "$out" | grep -q "the version moves with them"; then pass "forge: bumped version passes"; else fail "forge: bumped version passes" "exit $code :: $out"; fi

serve "{\"version\":\"$FVER\",\"build\":\"vdeadbeef\"}"
out=$(runf); code=$?
if [ "$code" = 1 ] && printf '%s' "$out" | grep -q "both are labelled $FVER"; then pass "forge: same version, moved bytes is refused"; else fail "forge: same version, moved bytes is refused" "exit $code :: $out"; fi
stop_site

# 6. A host serving two answers about which build it is: not this tree's fault, and not a refusal of it.
# Measured live on 2026-12-16 - aethonforge.pages.dev served a page stamped vc331498 while its version.json
# and /api/health both said forge-v13bb264 - so a guard that believed version.json would refuse a correct
# deploy. It names both ids and stops instead.
start_site
serve "{\"version\":\"$TREE_VERSION\",\"build\":\"$TREE_ID\"}"
printf '{"build":"vdeadbeef"}\n' > "$WORK/site/build.json"
out=$(run); code=$?
if [ "$code" = 3 ] && printf '%s' "$out" | grep -q "SITE DISAGREES WITH ITSELF" && printf '%s' "$out" | grep -q "vdeadbeef"; then
  pass "a site disagreeing with itself exits 3 and names both ids"
else fail "a site disagreeing with itself exits 3 and names both ids" "exit $code :: $out"; fi
rm -f "$WORK/site/build.json"
stop_site

rm -rf "$WORK"
if [ "$fails" -gt 0 ]; then echo "RESULT: FAIL ($fails)"; exit 1; fi
echo "RESULT: PASS ($((6 + 3)) cases)"

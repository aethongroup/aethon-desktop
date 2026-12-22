#!/usr/bin/env bash
# tools/release/worker-vars-drift.py reads every binding table wrangler can declare, in both of its readers.
#
# The fault this guards, measured 2026-12-22 on run 51103448588: the tomllib path carried its own six-table
# list while the python<3.11 fallback carried TABLE_KIND. The runner has tomllib, so it took the six-table
# path, which did not know analytics_engine_datasets - and aethon-dl and datum-dl, which both declare
# DL_ANALYTICS there, were reported "LIVE and not declared". A true fact about the parser in the words of a
# real finding, and it stopped the download lane's deploy. Two readers of one file that disagree is the same
# defect as two copies of a table.
#
#   bash tests/worker-vars-drift-tables.sh     exit 0 = a declared analytics binding is not called drift
set -uo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT" || exit 1
CHECK="tools/release/worker-vars-drift.py"
fails=0
cases=0
pass() { echo "PASS $1"; cases=$((cases + 1)); }
fail() { echo "FAIL $1 :: $2"; fails=$((fails + 1)); cases=$((cases + 1)); }

[ -f "$CHECK" ] || { echo "FAIL: $CHECK is missing, so this fixture cannot check anything"; exit 1; }

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# a config that declares an analytics binding the way the download lane's do
cat > "$tmp/wrangler.toml" <<'TOML'
name = "fixture-worker"
main = "worker.js"

[[analytics_engine_datasets]]
binding = "DL_ANALYTICS"
dataset = "dl_requests"

[vars]
SITE = "https://example.test"
TOML

cat > "$tmp/live.json" <<'JSON'
{"result":{"bindings":[{"name":"DL_ANALYTICS","type":"analytics_engine"},{"name":"SITE","type":"plain_text"}]}}
JSON

out=$(python3 "$CHECK" --config "$tmp/wrangler.toml" --worker fixture --live-file "$tmp/live.json" 2>&1); rc=$?
[ "$rc" = 0 ] || fail "declared analytics binding" "the check exited $rc on a config that declares DL_ANALYTICS in [[analytics_engine_datasets]]: $out"
case "$out" in
  *'DL_ANALYTICS'*'LIVE and not declared'*) fail "declared analytics binding" "it reported a declared analytics binding as live-only, which is the parser talking: $out" ;;
  *) pass "a binding declared in [[analytics_engine_datasets]] is read as declared" ;;
esac

# and it still sees a live binding that really is not declared
cat > "$tmp/live-extra.json" <<'JSON'
{"result":{"bindings":[{"name":"DL_ANALYTICS","type":"analytics_engine"},{"name":"SITE","type":"plain_text"},{"name":"LEFTOVER","type":"secret_text"}]}}
JSON
out=$(python3 "$CHECK" --config "$tmp/wrangler.toml" --worker fixture --live-file "$tmp/live-extra.json" 2>&1); rc=$?
[ "$rc" = 1 ] || fail "undeclared binding still fails" "a live binding with no line in the config exited $rc, not 1"
case "$out" in
  *'LEFTOVER'*'LIVE and not declared'*) pass "a live binding with no declaration is still drift" ;;
  *) fail "undeclared binding still fails" "the check did not name LEFTOVER: $out" ;;
esac

# ONE MAP, TWO READERS. The drift that caused this was a hand-kept table list inside declared(); the fix is
# that declared() reads TABLE_KIND. That is asserted structurally, because the runtime check needs tomllib and
# this box has python 3.10 - a test that can only run on the runner is a test nobody here can see fail.
python3 "$ROOT/tests/worker-vars-drift-tables-readers.py" "$CHECK"
rc=$?
if [ "$rc" = 0 ]; then pass "declared() reads TABLE_KIND, and every table in the map is read"; else fail "one map, two readers" "declared() does not read TABLE_KIND (see the line above)"; fi

# A SUITE THAT LOSES A CASE MUST NOT GO QUIETER. On 2026-12-22 a suite in site-datum went from 1 case
# to 0 in the same commit that broke the rule it guarded, and the guard read green. The count is written
# down here so deleting a case is a failure, not a quieter pass.
if [ "$cases" -ne 3 ]; then
  echo "FAIL case count :: $cases case(s) ran and 3 are written down - a case was removed or never ran"
  fails=$((fails + 1))
fi
if [ "$fails" = 0 ]; then echo "PASS: both readers know every binding table, and real drift still fails"; fi
exit "$fails"

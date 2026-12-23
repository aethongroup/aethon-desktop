#!/usr/bin/env bash
# A PRODUCT'S ROWS ARE ONE RELEASE, AND THE CHECK MUST SAY SO WITHOUT ASKING ANYBODY.
#
# Measured 2026-12-23: a FORGE release moved four rows to 1.0.57 and left three at 1.0.56, every one of them
# state "build" and every one resolving, so the route was honest and behind at once. This fixture proves the
# rule refuses that shape, passes the same rows once they agree, refuses a row that is not in the baseline,
# and does NOT refuse a row the baseline records.
#
# It builds every feed it reads. A rule's own test that calls GitHub reports zero when the quota is gone -
# the same class as the gate failure at 05:52, where a fixture answered "COULD NOT LOOK: API rate limit
# exceeded for installation" and held a push hostage. This one cannot: there is no network here at all.
#
# exit 0 all cases hold / 1 a case failed / 3 the fixture could not be built.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
RULE="$ROOT/tools/release/feed-rows-agree.mjs"
[ -r "$RULE" ] || { echo "COULD-NOT-RUN: $RULE is not readable"; exit 3; }
command -v node >/dev/null 2>&1 || { echo "COULD-NOT-RUN: node is not here, so the rule could not run"; exit 3; }

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
fails=0
ok()  { echo "PASS: $*"; }
bad() { echo "FAIL: $*"; fails=$((fails+1)); }

mk() { # mk <file> <version-windows> <version-android>
  cat > "$1" <<JSON
{"products":{"forge":{"platforms":{
  "windows":{"state":"build","version":"$2","tag":"forge-desktop-v$2"},
  "android":{"state":"build","version":"$3","tag":"forge-android-v$3"}}}}}
JSON
}

# 1. ROWS THAT DISAGREE ARE REFUSED, and the sentence names both rows and both versions.
mk "$TMP/behind.json" 1.0.57 1.0.56
printf '{"rows":[]}\n' > "$TMP/empty-baseline.json"
out=$(node "$RULE" --feed "$TMP/behind.json" --baseline "$TMP/empty-baseline.json" 2>&1); rc=$?
[ "$rc" = "1" ] || bad "a product whose rows disagree answered $rc, and 1 is the only code that means 'found one'"
printf '%s' "$out" | grep -q 'forge/android still serves 1.0.56' || bad "the refusal did not name the row that did not move: $out"
printf '%s' "$out" | grep -q 'forge/windows serves 1.0.57' || bad "the refusal did not name the row that did move: $out"
[ "$fails" -eq 0 ] && ok "rows that disagree are refused, naming the row that moved and the row that did not"

# 2. ROWS THAT AGREE PASS.
mk "$TMP/agree.json" 1.0.57 1.0.57
node "$RULE" --feed "$TMP/agree.json" --baseline "$TMP/empty-baseline.json" > "$TMP/agree.out" 2>&1; rc=$?
[ "$rc" = "0" ] || bad "rows that agree answered $rc, wanted 0: $(tail -2 "$TMP/agree.out")"
[ "$fails" -eq 0 ] && ok "rows that agree pass"

# 3. A RECORDED ROW IS NOT A NEW FINDING - that is what makes the baseline a work list and not an exception.
cat > "$TMP/recorded.json" <<JSON
{"rows":[{"product":"forge","os":"android","version":"1.0.56","tag":"forge-android-v1.0.56",
  "overtaken_by_os":"windows","top_version":"1.0.57","top_tag":"forge-desktop-v1.0.57","owner":null}]}
JSON
node "$RULE" --feed "$TMP/behind.json" --baseline "$TMP/recorded.json" > "$TMP/rec.out" 2>&1; rc=$?
[ "$rc" = "0" ] || bad "a row the baseline records answered $rc, wanted 0: $(tail -2 "$TMP/rec.out")"
[ "$fails" -eq 0 ] && ok "a row the baseline records does not refuse the generation"

# 4. A ROW THAT IS NOT IN THE BASELINE IS REFUSED even when the count matches - the list may not grow silently.
mk "$TMP/behind2.json" 1.0.58 1.0.57
node "$RULE" --feed "$TMP/behind2.json" --baseline "$TMP/recorded.json" > "$TMP/new.out" 2>&1; rc=$?
[ "$rc" = "1" ] || bad "a row not in the baseline answered $rc, and a new row is a finding whatever the count"
[ "$fails" -eq 0 ] && ok "a row that is not in the baseline is refused"

# 5. A FEED THAT CANNOT BE READ IS COULD-NOT-RUN, never a pass.
node "$RULE" --feed "$TMP/nothing-here.json" --baseline "$TMP/empty-baseline.json" > "$TMP/miss.out" 2>&1; rc=$?
[ "$rc" = "3" ] || bad "an unreadable feed answered $rc, and 3 is the only code that means 'nothing was compared'"
printf '%s' "$(cat "$TMP/miss.out")" | grep -q 'COULD-NOT-RUN' || bad "an unreadable feed did not say COULD-NOT-RUN: $(cat "$TMP/miss.out")"
[ "$fails" -eq 0 ] && ok "an unreadable feed is could-not-run, not a pass"

if [ "$fails" -gt 0 ]; then echo "FAILED: $fails case(s)"; exit 1; fi
echo "PASSED: disagreeing rows are refused naming both rows and both versions, agreeing rows and recorded rows pass, a new row is refused, and an unreadable feed is could-not-run"

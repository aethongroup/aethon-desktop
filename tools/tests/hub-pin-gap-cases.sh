#!/usr/bin/env bash
# The pin may lag hub main, but never silently, and it may never be a commit main does not have.
# Each case is the real input that decides it: a compare document and a pin file.
set -u
HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
RULE="$ROOT/tools/ci/hub-pin-gap.sh"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
PIN=0123456789abcdef0123456789abcdef01234567
GAP='gap: behind aethongroup/datum-hub main - the newer hub look ships with the next hub version, not as a page of its own.'
fails=0
cmp_doc() { printf '%s' "$2" > "$TMP/$1.json"; }
pin_file() { printf '%s\n' "$2" > "$TMP/$1.pin"; }

# The documents below are GitHub's compare of PIN...main, read from main's side: ahead_by is the pin's lag.
# 1. the pin lags main and the gap is named: pass.
cmp_doc behind '{"status":"ahead","ahead_by":6,"behind_by":0,"commits":[]}'
pin_file named "$PIN
$GAP"
out=$(bash "$RULE" "$TMP/named.pin" "$TMP/behind.json" 2>&1); rc=$?
[ $rc -eq 0 ] && printf '%s' "$out" | grep -q 'the gap is named' && echo "ok 1 - a lagging pin with a named gap passes" || { echo "FAIL 1 - a lagging pin with a named gap must pass (rc=$rc): $out"; fails=$((fails+1)); }

# 2. behind, silent: fail, and say what to add.
pin_file silent "$PIN"
out=$(bash "$RULE" "$TMP/silent.pin" "$TMP/behind.json" 2>&1); rc=$?
[ $rc -ne 0 ] && printf '%s' "$out" | grep -q "names no gap" && echo "ok 2 - behind and silent fails" || { echo "FAIL 2 - behind and silent must fail (rc=$rc): $out"; fails=$((fails+1)); }

# 3. behind, and the second line is a shrug: fail. "gap: unknown" names nothing.
pin_file shrug "$PIN
gap: unknown"
out=$(bash "$RULE" "$TMP/shrug.pin" "$TMP/behind.json" 2>&1); rc=$?
[ $rc -ne 0 ] && echo "ok 3 - a gap line that names nothing fails" || { echo "FAIL 3 - a shrug gap must fail (rc=$rc): $out"; fails=$((fails+1)); }

# 4. identical, no gap: pass.
cmp_doc same '{"status":"identical","ahead_by":0,"behind_by":0,"commits":[]}'
out=$(bash "$RULE" "$TMP/silent.pin" "$TMP/same.json" 2>&1); rc=$?
[ $rc -eq 0 ] && echo "ok 4 - identical and no gap passes" || { echo "FAIL 4 - identical must pass (rc=$rc): $out"; fails=$((fails+1)); }

# 5. identical, stale gap: fail. The file would be telling a reader the page is behind when it is not.
out=$(bash "$RULE" "$TMP/named.pin" "$TMP/same.json" 2>&1); rc=$?
[ $rc -ne 0 ] && printf '%s' "$out" | grep -q 'stale declaration' && echo "ok 5 - identical with a stale gap fails" || { echo "FAIL 5 - stale gap must fail (rc=$rc): $out"; fails=$((fails+1)); }

# 6. the pin carries commits main does not: fail, even with a gap named - no release has that tree.
cmp_doc ahead '{"status":"behind","ahead_by":0,"behind_by":2,"commits":[]}'
out=$(bash "$RULE" "$TMP/named.pin" "$TMP/ahead.json" 2>&1); rc=$?
[ $rc -ne 0 ] && printf '%s' "$out" | grep -q 'not on aethongroup/datum-hub main' && echo "ok 6 - a pin carrying commits main does not have fails" || { echo "FAIL 6 - ahead must fail (rc=$rc): $out"; fails=$((fails+1)); }

# 7. diverged: fail.
cmp_doc diverged '{"status":"diverged","ahead_by":1,"behind_by":3,"commits":[]}'
out=$(bash "$RULE" "$TMP/named.pin" "$TMP/diverged.json" 2>&1); rc=$?
[ $rc -ne 0 ] && echo "ok 7 - diverged fails" || { echo "FAIL 7 - diverged must fail (rc=$rc): $out"; fails=$((fails+1)); }

# 8. a pin line that is not a commit id: fail before anything else is judged.
pin_file junk "b4f2445"
out=$(bash "$RULE" "$TMP/junk.pin" "$TMP/behind.json" 2>&1); rc=$?
[ $rc -ne 0 ] && printf '%s' "$out" | grep -q 'not a 40-character commit id' && echo "ok 8 - a short pin fails" || { echo "FAIL 8 - a short pin must fail (rc=$rc): $out"; fails=$((fails+1)); }

# 9. a compare document with no counts says nothing about the pin: fail, and say so rather than reading it as a pass.
printf '%s' '{"message":"Not Found"}' > "$TMP/empty.json"
out=$(bash "$RULE" "$TMP/named.pin" "$TMP/empty.json" 2>&1); rc=$?
[ $rc -ne 0 ] && printf '%s' "$out" | grep -q 'says nothing about the pin' && echo "ok 9 - an unreadable comparison fails as unread" || { echo "FAIL 9 - a count-less comparison must fail (rc=$rc): $out"; fails=$((fails+1)); }

# 10. the tree's own pin file is judged, and passes: whatever state main is in, the file that ships agrees with the rule.
bash "$RULE" "$ROOT/tools/release/datum-hub.pin" "$TMP/behind.json" >/dev/null 2>&1 && echo "ok 10 - the committed pin file passes as behind-and-named" || { echo "FAIL 10 - the committed pin file does not pass"; fails=$((fails+1)); }

[ $fails -eq 0 ] && echo "hub-pin-gap: 10 case(s) ok" || { echo "hub-pin-gap: $fails case(s) failed"; exit 1; }

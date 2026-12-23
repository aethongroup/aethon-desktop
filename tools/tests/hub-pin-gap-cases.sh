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
why_file() { printf '%s\n' "$2" > "$TMP/$1.pin.why"; }

# The documents below are GitHub's compare of PIN...main, read from main's side: ahead_by is the pin's lag.
# 1. the pin lags main and the gap is named: pass.
cmp_doc behind '{"status":"ahead","ahead_by":6,"behind_by":0,"commits":[]}'
pin_file named "$PIN"
why_file named "gap: $GAP"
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

# 10. A pin on a named branch passes when it really is that branch's head. This is the shape main chose on
#     2026-12-23: the page keeps the look the shipped package carries while a fix reaches it from a branch.
pin_file branchpin "$PIN"
why_file branchpin "branch: hub/site-flags
The page builds from this branch so the fix reaches it without main's newer look; folded into main when the next hub version ships."
cmp_doc diverged2 '{"status":"diverged","ahead_by":8,"behind_by":2,"commits":[]}'
out=$(bash "$RULE" "$TMP/branchpin.pin" "$TMP/diverged2.json" "$PIN" 2>&1); rc=$?
[ $rc -eq 0 ] && printf '%s' "$out" | grep -q 'the head of datum-hub branch hub/site-flags' && echo "ok 10 - a pin that is the named branch's head passes" || { echo "FAIL 10 (rc=$rc): $out"; fails=$((fails+1)); }

# 11. A branch that has moved past the pin fails: the page would be built from a commit the branch no longer
#     points at.
out=$(bash "$RULE" "$TMP/branchpin.pin" "$TMP/diverged2.json" ffffffffffffffffffffffffffffffffffffffff 2>&1); rc=$?
[ $rc -ne 0 ] && printf '%s' "$out" | grep -q 'is not the head of datum-hub branch' && echo "ok 11 - a branch that moved past the pin fails" || { echo "FAIL 11 (rc=$rc): $out"; fails=$((fails+1)); }

# 12. A branch pin whose head could not be read is could-not-measure, never a pass and never a failure.
out=$(bash "$RULE" "$TMP/branchpin.pin" "$TMP/diverged2.json" 2>&1); rc=$?
[ $rc -eq 3 ] && printf '%s' "$out" | grep -q 'COULD-NOT-MEASURE' && echo "ok 12 - an unreadable branch head is could-not-measure, exit 3" || { echo "FAIL 12 (rc=$rc): $out"; fails=$((fails+1)); }

# 13. Without the branch line the same document is still a failure: the branch shape is declared, not inferred.
why_file named "gap: behind aethongroup/datum-hub main by the newer look."
out=$(bash "$RULE" "$TMP/named.pin" "$TMP/diverged2.json" "$PIN" 2>&1); rc=$?
[ $rc -ne 0 ] && printf '%s' "$out" | grep -q 'unless the pin file names the branch' && echo "ok 13 - a diverged pin with no branch line still fails" || { echo "FAIL 13 (rc=$rc): $out"; fails=$((fails+1)); }

# 14. the tree's own pin file is judged, and passes, in whichever shape it is committed: a branch pin is
#     judged against its own head, a behind pin against a behind document.
COMMITTED="$ROOT/tools/release/datum-hub.pin"
CPIN=$(sed -n '1p' "$COMMITTED" | tr -d ' \r\n')
if grep -q '^branch:' "$COMMITTED.why" 2>/dev/null; then
  bash "$RULE" "$COMMITTED" "$TMP/diverged2.json" "$CPIN" >/dev/null 2>&1 && echo "ok 14 - the committed pin file passes as a branch head" || { echo "FAIL 14 - the committed branch pin does not pass"; fails=$((fails+1)); }
else
  bash "$RULE" "$COMMITTED" "$TMP/behind.json" >/dev/null 2>&1 && echo "ok 14 - the committed pin file passes as behind-and-named" || { echo "FAIL 14 - the committed pin file does not pass"; fails=$((fails+1)); }
fi

[ $fails -eq 0 ] && echo "hub-pin-gap: 14 case(s) ok" || { echo "hub-pin-gap: $fails case(s) failed"; exit 1; }

#!/usr/bin/env bash
# The FORGE deploy readback may answer current, lagging, or could-not-measure - and it may never answer
# "foreign" from a read that did not see what it needed to see.
set -u
HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
RULE="$ROOT/tools/release/forge-host-verdict.sh"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
OURS=aaaa1111bbbb2222cccc3333dddd4444eeee5555
THEIRS=9999ffff8888eeee7777dddd6666cccc5555bbbb
fails=0
hist() { printf '%s' "$2" > "$TMP/$1.json"; }
entry() { printf '{"id":"%s","created_on":"%s","deployment_trigger":{"metadata":{"commit_hash":"%s"}}}' "$1" "$2" "$3"; }

# 1. The host names this run's build: current, pass.
hist current "{\"result\":[$(entry dep-2 2026-12-23T08:00:00Z $OURS)]}"
out=$(bash "$RULE" --live-id dep-2 --deployed dep-2 --commit $OURS --history "$TMP/current.json" --elapsed 40 2>&1); rc=$?
[ $rc -eq 0 ] && printf '%s' "$out" | grep -q 'HOST: current' && echo "ok 1 - the host names this run: current" || { echo "FAIL 1 (rc=$rc): $out"; fails=$((fails+1)); }

# 2. The host names something else and this run's deployment is newest: lagging, pass.
hist lagging "{\"result\":[$(entry dep-2 2026-12-23T08:00:00Z $OURS),$(entry dep-1 2026-12-22T08:00:00Z $THEIRS)]}"
out=$(bash "$RULE" --live-id dep-1 --deployed dep-2 --commit $OURS --history "$TMP/lagging.json" --elapsed 900 2>&1); rc=$?
[ $rc -eq 0 ] && printf '%s' "$out" | grep -q 'HOST: lagging 900s' && echo "ok 2 - newest is this run: lagging, not a failure" || { echo "FAIL 2 (rc=$rc): $out"; fails=$((fails+1)); }

# 3. The host names something else and a different deployment is newest, ours still in the history: could-not-measure, and it says where ours is.
hist behind "{\"result\":[$(entry dep-9 2026-12-23T08:05:00Z $THEIRS),$(entry dep-8 2026-12-23T08:04:00Z $THEIRS),$(entry dep-7 2026-12-23T08:03:00Z $THEIRS),$(entry dep-2 2026-12-23T08:00:00Z $OURS)]}"
out=$(bash "$RULE" --live-id dep-9 --deployed dep-2 --commit $OURS --history "$TMP/behind.json" --elapsed 70 2>&1); rc=$?
[ $rc -eq 3 ] && printf '%s' "$out" | grep -q 'COULD-NOT-MEASURE' && printf '%s' "$out" | grep -q 'position 3 of the 4' && echo "ok 3 - another deploy is newest: could-not-measure, exit 3, ours named at position 3" || { echo "FAIL 3 (rc=$rc): $out"; fails=$((fails+1)); }

# 4. Ours is nowhere in the history: still could-not-measure, never "foreign", and it says ours is absent.
hist absent "{\"result\":[$(entry dep-9 2026-12-23T08:05:00Z $THEIRS)]}"
out=$(bash "$RULE" --live-id dep-9 --deployed dep-2 --commit $OURS --history "$TMP/absent.json" --elapsed 70 2>&1); rc=$?
[ $rc -eq 3 ] && printf '%s' "$out" | grep -q 'appears nowhere in the 1 newest' && ! printf '%s' "$out" | grep -qi 'foreign' && echo "ok 4 - ours absent: could-not-measure and the word foreign is never used" || { echo "FAIL 4 (rc=$rc): $out"; fails=$((fails+1)); }

# 5. The history could not be read at all: could-not-measure, and it says so rather than guessing.
: > "$TMP/empty.json"
out=$(bash "$RULE" --live-id dep-1 --deployed dep-2 --commit $OURS --history "$TMP/empty.json" --elapsed 70 2>&1); rc=$?
[ $rc -eq 3 ] && printf '%s' "$out" | grep -q 'history could not be read' && echo "ok 5 - an unreadable history is could-not-measure" || { echo "FAIL 5 (rc=$rc): $out"; fails=$((fails+1)); }

# 6. A history with no result: could-not-measure, not a pass and not a foreign verdict.
hist noresult '{"result":[]}'
out=$(bash "$RULE" --live-id dep-1 --deployed dep-2 --commit $OURS --history "$TMP/noresult.json" --elapsed 70 2>&1); rc=$?
[ $rc -eq 3 ] && printf '%s' "$out" | grep -q 'no readable newest entry' && echo "ok 6 - an empty deployment list is could-not-measure" || { echo "FAIL 6 (rc=$rc): $out"; fails=$((fails+1)); }

# 7. The host answered nothing, but this run's deployment is newest: lagging, and it prints <nothing> rather than a blank.
out=$(bash "$RULE" --live-id "" --deployed dep-2 --commit $OURS --history "$TMP/lagging.json" --elapsed 300 2>&1); rc=$?
[ $rc -eq 0 ] && printf '%s' "$out" | grep -q 'still names <nothing>' && echo "ok 7 - a silent host with ours newest is lagging" || { echo "FAIL 7 (rc=$rc): $out"; fails=$((fails+1)); }

# 8. The real shape of run 51290751441: the host named the previous build, seven polls later the newest deployment was still someone else's. Exit 3, and no sentence claims what the host serves.
out=$(bash "$RULE" --live-id 0f2c --deployed 91aa --commit $OURS --history "$TMP/behind.json" --elapsed 70 2>&1); rc=$?
[ $rc -eq 3 ] && printf '%s' "$out" | grep -q 'cannot tell a deployment still queued' && echo "ok 8 - the run that produced this rule exits 3" || { echo "FAIL 8 (rc=$rc): $out"; fails=$((fails+1)); }

# 9. THE STEP THAT COULD NOT START (run 52525926635): the token file is unset, so the history read must say
#    what it could not measure rather than dying on an unbound variable with no output at all.
out=$(bash "$ROOT/tools/release/forge-history-read.sh" --out "$TMP/none.json" 2>&1); rc=$?
[ $rc -eq 3 ] && printf '%s' "$out" | grep -q 'no readable API token file' && echo "ok 9 - an unset token file is could-not-measure, exit 3, with a sentence" || { echo "FAIL 9 (rc=$rc): $out"; fails=$((fails+1)); }

# 10. The same, with the variable set to a path that holds nothing: still could-not-measure, still a sentence.
: > "$TMP/empty-token"
out=$(bash "$ROOT/tools/release/forge-history-read.sh" --token-file "$TMP/empty-token" --out "$TMP/none.json" 2>&1); rc=$?
[ $rc -eq 3 ] && printf '%s' "$out" | grep -q 'no readable API token file' && echo "ok 10 - an empty token file is could-not-measure" || { echo "FAIL 10 (rc=$rc): $out"; fails=$((fails+1)); }

[ $fails -eq 0 ] && echo "forge-host-verdict: 10 case(s) ok" || { echo "forge-host-verdict: $fails case(s) failed"; exit 1; }

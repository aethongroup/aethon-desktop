#!/usr/bin/env bash
# The hub pin must name a commit in datum-hub's history, not necessarily its tip.
#
# Why: the release workflow compared the pin to main with `!=`, so a hub commit landed after the pin - even a
# workflow-only one - reddened the next hub release before anything was built (run 50804917489, 2026-12-21).
# The rule now lives in tools/release/hub-pin-check.py, whose self-test drives it in both directions; this
# test holds the workflow to it, because a script nobody calls proves nothing.
set -uo pipefail
cd "$(dirname "$0")/.." && cd ..
W=.github/workflows/datum-hub.yml
PASS=0; FAIL=0
ok()  { echo "PASS: $*"; PASS=$((PASS+1)); }
bad() { echo "FAIL: $*"; FAIL=$((FAIL+1)); }

if grep -q 'tools/release/hub-pin-check.py --pin' "$W"; then ok "the release workflow asks the pin check"; else bad "the release workflow does not call hub-pin-check.py"; fi
if grep -qE '"\$MAIN" != "\$P"' "$W"; then bad "the workflow still compares the pin to main with !="; else ok "and no longer compares the pin to main with !="; fi
if grep -q '_prc' "$W" && grep -q 'exit 3' "$W"; then ok "a hub that could not be asked is a could-not-run, not a failed release"; else bad "the workflow collapses could-not-measure into a failure"; fi
if python3 tools/release/hub-pin-check.py --self-test >/dev/null 2>&1; then ok "the pin check's own self-test passes"; else bad "hub-pin-check.py --self-test failed"; fi

echo "---- $PASS passed, $FAIL failed"
[ "$FAIL" = 0 ]

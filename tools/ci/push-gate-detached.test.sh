#!/usr/bin/env bash
# push-gate-detached.test.sh - a gate that outlives the command that started it.
#
# THE DEFECT. Measured 2026-12-24: four lanes' gate runs were killed at 110, 115, 118 and 119 seconds. A lane's
# shell allows 120, and the gate on this tree now takes longer than that - rule-fixtures alone is 100 seconds
# for 33 fixtures - so the gate could not finish in the environment it exists for. A gate that cannot finish is
# a wall, and the fix is not to check less: it is to stop making the verdict depend on a caller staying alive.
#
# WHAT THIS PROVES, against the real push.sh and a stub rule runner that is slow on purpose:
#   1. `gate --detach` returns at once and the gate keeps running in its own session;
#   2. a caller that is KILLED, process group and all, does not take the gate with it - the receipt still
#      arrives, which is the whole point;
#   3. `wait` returns 0 with the verdict when the receipt appears;
#   4. `wait` returns 1 and shows the gate's own words when the gate ends without a receipt;
#   5. `wait` returns 3 when the gate is still running, and says nothing is decided.
#
# Usage: bash tools/ci/push-gate-detached.test.sh
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
PUSH="$ROOT/tools/ci/push.sh"
[ -r "$PUSH" ] || { echo "FAIL: no push.sh at $PUSH"; exit 1; }

WORK=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir"; exit 3; }
cleanup() {
  # a detached gate left running would hold the box's process table for the rest of the run
  for p in "$WORK"/*/.git/gate-logs/*.pid; do [ -f "$p" ] && kill -KILL "$(cat "$p" 2>/dev/null)" 2>/dev/null; done
  rm -rf "$WORK"
}
trap cleanup EXIT
cases=0
fails=0
pass() { printf 'ok   %s\n' "$1"; cases=$((cases + 1)); }
fail() { printf 'FAIL %s\n' "$1"; printf '%s\n' "$2" | sed 's/^/     /'; fails=$((fails + 1)); cases=$((cases + 1)); }

# A lane-shaped clone whose rule runner is a stub with a stated duration. The subject is the lifetime of the
# gate, not the rules, and a real gate would take minutes and measure something else.
lane() { # <dir> <sleep seconds> <exit code>
  local dir=$1 nap=$2 rc=$3
  mkdir -p "$dir/tools/ci"
  cp "$PUSH" "$dir/tools/ci/push.sh"
  # the receipt writer is part of the gate half, and a clone without it cannot write a receipt at all
  cp "$ROOT/tools/ci/gate-receipt-reuse.py" "$dir/tools/ci/gate-receipt-reuse.py"
  # THE STUB ANSWERS --rules-json, because push.sh asks the rule runner for the table when it writes a receipt.
  # A stub that ignored that would fail the receipt write and the case would be about the stub, not the gate.
  printf '#!/usr/bin/env bash\ncase "${1:-}" in --rules-json) echo "[]"; exit 0 ;; esac\nsleep %s\nexit %s\n' \
    "$nap" "$rc" > "$dir/tools/ci/pre-push-consistency.sh"
  printf '#!/usr/bin/env bash\nexit 1\n' > "$dir/tools/ci/gate-baseline.sh"
  chmod +x "$dir/tools/ci"/*.sh
  git init -q -b main "$dir" || return 1
  git -C "$dir" config user.email fixture@example.invalid
  git -C "$dir" config user.name fixture
  printf 'one\n' > "$dir/f"
  git -C "$dir" add -A && git -C "$dir" commit -qm one
}

# =====================================================================================================
# CASE 1 and 2: the caller is killed, process group and all, and the gate still finishes.
# =====================================================================================================
D="$WORK/killed"
lane "$D" 2 0 || fail "case 1 setup" "the clone could not be made"
TREE=$(git -C "$D" rev-parse 'HEAD^{tree}')
RECEIPT="$D/.git/gate-receipts/$TREE.json"
# The sandbox kills the whole process group at its command limit, so that is what is simulated: a caller in its
# own session that starts the detached gate and is then SIGKILLed group-wide.
setsid bash -c "cd '$D' && env -u GH_TOKEN bash tools/ci/push.sh gate --detach; sleep 30" >"$WORK/caller.out" 2>&1 &
CALLER=$!
sleep 1
if grep -q 'in its own session' "$WORK/caller.out" 2>/dev/null; then
  pass "case 1: the gate starts in its own session and the caller is told so"
else
  fail "case 1: the gate starts in its own session" "$(cat "$WORK/caller.out" 2>/dev/null)"
fi
kill -KILL -"$CALLER" 2>/dev/null || kill -KILL "$CALLER" 2>/dev/null
wait "$CALLER" 2>/dev/null
if kill -0 "$CALLER" 2>/dev/null; then
  fail "case 1: the caller was killed" "the caller is still alive, so this case would prove nothing about a kill"
else
  pass "case 1: the caller was killed, process group and all"
fi
GOT=""
for _ in $(seq 1 20); do [ -r "$RECEIPT" ] && { GOT=1; break; }; sleep 0.5; done
if [ -n "$GOT" ]; then
  pass "case 2: the gate outlived the kill and wrote its receipt for the tree"
else
  fail "case 2: the gate outlived the kill and wrote its receipt" "no receipt at $RECEIPT after 10s
$(ls -la "$D/.git/gate-logs" 2>/dev/null)
$(cat "$D/.git/gate-logs/$TREE.log" 2>/dev/null | tail -5)"
fi

# =====================================================================================================
# CASE 3: wait returns 0 with the verdict when the receipt appears.
# =====================================================================================================
D="$WORK/waitok"
lane "$D" 1 0 || fail "case 3 setup" "the clone could not be made"
OUT=$(cd "$D" && env -u GH_TOKEN bash tools/ci/push.sh gate --detach 2>&1); rc=$?
if [ "$rc" = "0" ] && printf '%s' "$OUT" | grep -q 'gate is running'; then
  pass "case 3: gate --detach returns at once, and says the gate is running"
else
  fail "case 3: gate --detach returns at once" "it exited $rc: $OUT"
fi
OUT=$(cd "$D" && bash tools/ci/push.sh wait 15 2>&1); rc=$?
if [ "$rc" = "0" ] && printf '%s' "$OUT" | grep -q 'has a verdict for tree'; then
  pass "case 3: wait returns 0 once the receipt exists"
else
  fail "case 3: wait returns 0 once the receipt exists" "exit $rc
$OUT"
fi
TREE3=$(git -C "$D" rev-parse 'HEAD^{tree}')
[ -r "$D/.git/gate-receipts/$TREE3.json" ] && pass "case 3: and the receipt it names is there" \
  || fail "case 3: and the receipt it names is there" "no receipt for $TREE3"

# =====================================================================================================
# CASE 4: a gate that ends without a receipt is a failure, and wait shows its own words rather than guessing.
# =====================================================================================================
D="$WORK/waitfail"
lane "$D" 1 1 || fail "case 4 setup" "the clone could not be made"
OUT=$(cd "$D" && env -u GH_TOKEN bash tools/ci/push.sh gate --detach 2>&1)
OUT=$(cd "$D" && bash tools/ci/push.sh wait 20 2>&1); rc=$?
if [ "$rc" = "1" ] && printf '%s' "$OUT" | grep -q 'ended without writing a receipt'; then
  pass "case 4: wait returns 1 when the gate ends without a receipt"
else
  fail "case 4: wait returns 1 when the gate ends without a receipt" "exit $rc
$OUT"
fi
TREE4=$(git -C "$D" rev-parse 'HEAD^{tree}')
[ -r "$D/.git/gate-receipts/$TREE4.json" ] && fail "case 4: no receipt was written" "a receipt exists for a gate that failed" \
  || pass "case 4: and there is no receipt for it"

# =====================================================================================================
# CASE 5: a gate still running is NO VERDICT YET, not a pass and not a failure.
# =====================================================================================================
D="$WORK/waitlong"
lane "$D" 15 0 || fail "case 5 setup" "the clone could not be made"
OUT=$(cd "$D" && env -u GH_TOKEN bash tools/ci/push.sh gate --detach 2>&1)
OUT=$(cd "$D" && bash tools/ci/push.sh wait 2 2>&1); rc=$?
if [ "$rc" = "3" ] && printf '%s' "$OUT" | grep -q 'NO VERDICT YET'; then
  pass "case 5: a gate still running is exit 3 and says nothing is decided"
else
  fail "case 5: a gate still running is exit 3" "exit $rc
$OUT"
fi
TREE5=$(git -C "$D" rev-parse 'HEAD^{tree}')
[ -r "$D/.git/gate-receipts/$TREE5.json" ] && fail "case 5: no receipt yet" "a receipt exists before the gate could have passed" \
  || pass "case 5: and nothing was written for it"

# =====================================================================================================
# CASE 6: a synchronous gate killed by its caller leaves a note, and nothing calls that a refusal.
# A kill and a refusal used to read the same way - "no gate receipt for this tree" - and one of them means
# nothing was measured at all. That is the difference this case exists for.
# =====================================================================================================
D="$WORK/killedsync"
lane "$D" 6 0 || fail "case 6 setup" "the clone could not be made"
# exec, so that $! is push.sh's own pid: a signal to a wrapping subshell never reaches the trap inside it, and
# the case would then prove nothing about the note while looking like it did.
( cd "$D" && exec env -u GH_TOKEN bash tools/ci/push.sh gate >"$WORK/sync.out" 2>&1 ) &
SYNC=$!
sleep 2
kill -TERM "$SYNC" 2>/dev/null
wait "$SYNC" 2>/dev/null
TREE6=$(git -C "$D" rev-parse 'HEAD^{tree}')
NOTE="$D/.git/gate-receipts/$TREE6.killed"
if [ -r "$NOTE" ]; then
  pass "case 6: a killed gate leaves a note beside the receipt path"
else
  fail "case 6: a killed gate leaves a note beside the receipt path" "no note at $NOTE
$(cat "$WORK/sync.out" 2>/dev/null | tail -5)"
fi
if grep -q 'did not finish' "$NOTE" 2>/dev/null; then
  pass "case 6: and the note says it did not finish rather than that it failed"
else
  fail "case 6: and the note says it did not finish" "$(cat "$NOTE" 2>/dev/null)"
fi
PUSHOUT=$(cd "$D" && env -u GH_TOKEN bash tools/ci/push.sh push origin main 2>&1); prc=$?
if [ "$prc" = "3" ] && printf '%s' "$PUSHOUT" | grep -q 'THIS IS NOT A REFUSAL'; then
  pass "case 6: push says the tree was never measured instead of reporting a missing receipt"
else
  fail "case 6: push says the tree was never measured" "exit $prc
$PUSHOUT"
fi
if printf '%s' "$PUSHOUT" | grep -q 'no gate receipt for this tree'; then
  fail "case 6: and does not also call it a missing receipt" "$PUSHOUT"
else
  pass "case 6: and does not also call it a missing receipt"
fi

# =====================================================================================================
# CASE 7: a gate that finishes records how long it took, clears any stale note, and warns the next caller
# whose declared limit is smaller than that. A warning before the kill costs nothing; a note costs a gate.
# =====================================================================================================
D="$WORK/duration"
lane "$D" 1 0 || fail "case 7 setup" "the clone could not be made"
( cd "$D" && env -u GH_TOKEN bash tools/ci/push.sh gate >"$WORK/d1.out" 2>&1 )
TREE7=$(git -C "$D" rev-parse 'HEAD^{tree}')
SECS="$D/.git/gate-receipts/$TREE7.seconds"
if [ -r "$SECS" ] && [ "$(cat "$SECS")" -ge 1 ] 2>/dev/null; then
  pass "case 7: a gate that finishes records how long it took"
else
  fail "case 7: a gate that finishes records how long it took" "no usable duration at $SECS ($(cat "$SECS" 2>/dev/null))"
fi
: > "$D/.git/gate-receipts/$TREE7.killed"
( cd "$D" && env -u GH_TOKEN bash tools/ci/push.sh gate >"$WORK/d2.out" 2>&1 )
[ -r "$D/.git/gate-receipts/$TREE7.killed" ] && fail "case 7: a finished gate clears a stale note" "the note is still there" \
  || pass "case 7: a finished gate clears a stale note"
OUT=$(cd "$D" && env -u GH_TOKEN GATE_COMMAND_LIMIT_SECONDS=1 bash tools/ci/push.sh gate 2>&1)
if printf '%s' "$OUT" | grep -q 'likely to be killed' && printf '%s' "$OUT" | grep -q 'gate --detach'; then
  pass "case 7: a caller that declares a limit smaller than the last gate is warned, and pointed at --detach"
else
  fail "case 7: a caller that declares a small limit is warned" "$OUT"
fi
OUT=$(cd "$D" && env -u GH_TOKEN GATE_COMMAND_LIMIT_SECONDS=600 bash tools/ci/push.sh gate 2>&1)
if printf '%s' "$OUT" | grep -q 'likely to be killed'; then
  fail "case 7: a caller whose limit is generous is not warned" "$OUT"
else
  pass "case 7: a caller whose limit is generous is not warned"
fi

# A SUITE THAT LOSES A CASE MUST NOT GO QUIETER.
if [ "$cases" -ne 18 ]; then
  echo "FAIL case count :: $cases case(s) ran and 18 are written down - a case was removed or never ran"
  fails=$((fails + 1))
fi
if [ "$fails" -ne 0 ]; then
  echo "push-gate-detached: $fails case(s) failed, $cases ran"
  exit 1
fi
echo "PASS push-gate-detached: $cases case(s) - the gate finishes after its caller is killed, a kill is never reported as a refusal, and wait tells a verdict from a failure from no answer yet"

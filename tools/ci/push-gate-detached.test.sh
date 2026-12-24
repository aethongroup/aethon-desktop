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
#   5. `wait` returns 3 when the gate is still running, and says nothing is decided;
#   6. a synchronous gate killed by its caller leaves a note, and push does not read that as a refusal.
#
# NOTHING HERE DECIDES ANYTHING BY HOW LONG SOMETHING TOOK. The stub rule runner blocks on a GO file this
# fixture owns, so "the gate has not finished" is a fact rather than a guess, and every wait polls for the
# receipt with a deadline. A fixed sleep made this fixture report 6 failures in 10 runs on a loaded box.
#
# Usage: bash tools/ci/push-gate-detached.test.sh
set -uo pipefail

# A FIXTURE THAT RUNS ITSELF IS A SUITE THAT NEVER FINISHES. Measured 2026-12-24: this file was seen running for
# more than four minutes inside rule-fixtures, on a tree where it measures fourteen seconds. Whether the inner
# path is a real gate or a stub, nothing here should ever be able to start the suite that contains it, so the
# marker below is set for everything this fixture spawns and the first line of this file refuses when it is
# already set. That is a check rather than a reading of the code, which is the only kind that survives the next
# edit.
if [ -n "${GATE_FIXTURE_INNER:-}" ]; then
  echo "COULD-NOT-RUN: this fixture is already running (GATE_FIXTURE_INNER is set in the environment), and a fixture that starts itself is a suite that never finishes. Nothing was measured."
  exit 3
fi
export GATE_FIXTURE_INNER=1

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
# WAIT FOR A FILE TO APPEAR, UP TO A DEADLINE. The deadline is generous because it is only reached on a real
# failure; nothing here decides anything by how long something took, only by whether it happened at all.
await_file() { # <path> <seconds>
  local p=$1 end=$(( $(date +%s) + $2 ))
  while [ "$(date +%s)" -lt "$end" ]; do [ -e "$p" ] && return 0; sleep 0.2; done
  return 1
}
cases=0
fails=0
# EVERY CASE SAYS HOW LONG IT TOOK. A fixture whose cost is a function of state rather than of its subject is
# invisible until somebody adds up the numbers - measured 2026-12-24, 19 seconds here and cut off at 180 in the
# real tree, with nothing in the log to say which case spent it.
T0=$(date +%s)
since() { echo "$(( $(date +%s) - T0 ))s"; }
pass() { printf 'ok   %s [%s]\n' "$1" "$(since)"; cases=$((cases + 1)); }
fail() { printf 'FAIL %s [%s]\n' "$1" "$(since)"; printf '%s\n' "$2" | sed 's/^/     /'; fails=$((fails + 1)); cases=$((cases + 1)); }

# WHAT THIS FIXTURE CAN SEE, AND WHERE EACH CASE BEGINS.
# A duration only prints when a case finishes, so a fixture cut off by a ceiling printed nothing at all and
# one gate run could not name the case it died in. Each case now says it is starting, before it runs, and the
# fixture prints every environment variable whose name could change its behaviour - a fixture that behaves
# differently under the gate than beside it is a fixture whose result depends on who ran it.
step() { printf 'CASE start: %s [%s]\n' "$1" "$(since)"; }
for _v in $(env | sed -n 's/^\(GATE_[A-Z_]*\|FIXTURE_[A-Z_]*\|CHANGED[A-Z_]*\|TMPDIR\|CI[A-Z_]*\)=.*/\1/p'); do
  printf 'env: %s=%s\n' "$_v" "${!_v}"
done

# A lane-shaped clone whose rule runner is a stub with a stated duration. The subject is the lifetime of the
# gate, not the rules, and a real gate would take minutes and measure something else.
# THE STUB WAITS ON A FILE THE FIXTURE OWNS, NOT ON A CLOCK. A fixed sleep makes the fixture's verdict depend on
# how busy the machine is: measured 2026-12-24 on the build lane, 10 of 10 standalone in 8.8 seconds and 6 of 10
# under the gate, and the case that failed was the one asserting a gate had NOT finished yet. A stub that cannot
# finish until the fixture says so makes "not yet" a fact rather than a hope, and every wait below polls for the
# receipt with a deadline instead of assuming a window.
lane() { # <dir> <exit code>
  local dir=$1 rc=$2
  mkdir -p "$dir/tools/ci"
  cp "$PUSH" "$dir/tools/ci/push.sh"
  # the receipt writer is part of the gate half, and a clone without it cannot write a receipt at all
  cp "$ROOT/tools/ci/gate-receipt-reuse.py" "$dir/tools/ci/gate-receipt-reuse.py"
  # THE STUB ANSWERS --rules-json, because push.sh asks the rule runner for the table when it writes a receipt.
  # A stub that ignored that would fail the receipt write and the case would be about the stub, not the gate.
  # STARTED is how a case knows the gate is inside the rule run: it is written by the stub itself, so it cannot
  # appear before the gate armed its trap. SLOW exists only for the case that measures an elapsed duration, where
  # a fixed wait is safe because nothing asserts that something has NOT happened yet.
  # IT FINISHES AT ONCE UNLESS THE CASE ASKS IT TO HOLD. The stub used to wait for a GO file in every case, which
  # made every case pay for the ones that need a gate that has NOT finished - and a case that forgot to release it
  # then waited out its own deadline. Measured 2026-12-24 in the real tree: this fixture ran at 19 seconds when
  # things lined up and was cut off at 180 when one did not. A fixture whose cost is a function of state rather
  # than of its subject reds for the wrong reason on a stranger's branch.
  printf '#!/usr/bin/env bash\ncase "${1:-}" in --rules-json) echo "[]"; exit 0 ;; esac\necho "PASS  a stub rule that says what it measured"\n: > "%s/STARTED"\nif [ -f "%s/HOLD" ]; then while [ ! -f "%s/GO" ]; do sleep 0.1; done; fi\nif [ -f "%s/SLOW" ]; then sleep 1.2; fi\nexit %s\n' \
    "$dir" "$dir" "$dir" "$dir" "$rc" > "$dir/tools/ci/pre-push-consistency.sh"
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
step "case 1 and 2"
D="$WORK/killed"
lane "$D" 0 || fail "case 1 setup" "the clone could not be made"
# this case needs a gate that has NOT finished: the stub holds until GO exists
: > "$D/HOLD"
TREE=$(git -C "$D" rev-parse 'HEAD^{tree}')
RECEIPT="$D/.git/gate-receipts/$TREE.json"
# The sandbox kills the whole process group at its command limit, so that is what is simulated: a caller in its
# own session that starts the detached gate and is then SIGKILLed group-wide.
setsid bash -c "cd '$D' && env -u GH_TOKEN bash tools/ci/push.sh gate --detach; sleep 30" >"$WORK/caller.out" 2>&1 &
CALLER=$!
# poll for the caller's own line rather than for a second to have passed
for _ in $(seq 1 100); do grep -q 'in its own session' "$WORK/caller.out" 2>/dev/null && break; sleep 0.2; done
if grep -q 'in its own session' "$WORK/caller.out" 2>/dev/null; then
  pass "case 1: the gate starts in its own session and the caller is told so"
else
  fail "case 1: the gate starts in its own session" "$(cat "$WORK/caller.out" 2>/dev/null)"
fi
kill -KILL -"$CALLER" 2>/dev/null || kill -KILL "$CALLER" 2>/dev/null
# AND THE WAIT IS BOUNDED. `wait` on a caller whose own `sleep 30` survived the group kill blocks for thirty
# seconds, which is the same "cost is a function of state" defect one layer down.
for _ in $(seq 1 100); do kill -0 "$CALLER" 2>/dev/null || break; sleep 0.1; done
if kill -0 "$CALLER" 2>/dev/null; then
  fail "case 1: the caller was killed" "the caller is still alive, so this case would prove nothing about a kill"
else
  pass "case 1: the caller was killed, process group and all"
fi
# THE GATE IS ONLY ALLOWED TO FINISH NOW, and it must not have finished before the kill - otherwise this case
# would be showing a receipt that a live caller had already earned.
if [ -e "$RECEIPT" ]; then
  fail "case 2: the gate had not finished before the kill" "a receipt already exists for $TREE, so the stub is not waiting on the fixture"
fi
: > "$D/GO"
GOT=""
await_file "$RECEIPT" 10 && GOT=1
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
step "case 3"
D="$WORK/waitok"
lane "$D" 0 || fail "case 3 setup" "the clone could not be made"
OUT=$(cd "$D" && env -u GH_TOKEN bash tools/ci/push.sh gate --detach 2>&1); rc=$?
if [ "$rc" = "0" ] && printf '%s' "$OUT" | grep -q 'gate is running'; then
  pass "case 3: gate --detach returns at once, and says the gate is running"
else
  fail "case 3: gate --detach returns at once" "it exited $rc: $OUT"
fi
: > "$D/GO"
OUT=$(cd "$D" && bash tools/ci/push.sh wait 10 2>&1); rc=$?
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
step "case 4"
D="$WORK/waitfail"
lane "$D" 1 || fail "case 4 setup" "the clone could not be made"
OUT=$(cd "$D" && env -u GH_TOKEN bash tools/ci/push.sh gate --detach 2>&1)
: > "$D/GO"
OUT=$(cd "$D" && bash tools/ci/push.sh wait 10 2>&1); rc=$?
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
step "case 5"
D="$WORK/waitlong"
lane "$D" 0 || fail "case 5 setup" "the clone could not be made"
# this case needs a gate that has NOT finished: the stub holds until GO exists
: > "$D/HOLD"
OUT=$(cd "$D" && env -u GH_TOKEN bash tools/ci/push.sh gate --detach 2>&1)
# The stub cannot finish until GO exists, so "the gate has not finished" is a fact here and not a window: this
# is the assertion a fixed sleep could not make, and it is the one that failed under load on 2026-12-24.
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
# AND THE SAME GATE REACHES ITS VERDICT ONCE IT IS LET THROUGH. Without this half, a gate that never finishes
# would pass case 5 too, and case 5 would be satisfied by a gate that does nothing at all.
: > "$D/GO"
OUT=$(cd "$D" && bash tools/ci/push.sh wait 10 2>&1); rc=$?
if [ "$rc" = "0" ] && printf '%s' "$OUT" | grep -q 'has a verdict for tree'; then
  pass "case 5: and the same gate reaches its verdict when it is let through"
else
  fail "case 5: and the same gate reaches its verdict when it is let through" "exit $rc
$OUT"
fi

# =====================================================================================================
# CASE 6: a synchronous gate killed by its caller leaves a note, and nothing calls that a refusal.
# A kill and a refusal used to read the same way - "no gate receipt for this tree" - and one of them means
# nothing was measured at all. That is the difference this case exists for.
# =====================================================================================================
step "case 6"
D="$WORK/killedsync"
lane "$D" 0 || fail "case 6 setup" "the clone could not be made"
# this case needs a gate that has NOT finished: the stub holds until GO exists
: > "$D/HOLD"
# exec, so that $! is push.sh's own pid: a signal to a wrapping subshell never reaches the trap inside it, and
# the case would then prove nothing about the note while looking like it did.
( cd "$D" && exec env -u GH_TOKEN bash tools/ci/push.sh gate >"$WORK/sync.out" 2>&1 ) &
SYNC=$!
# the stub writes STARTED from inside the rule run, so by the time this returns the gate is past its trap and
# is still running (GO does not exist). That is the fact the SIGTERM needs, and a sleep only guessed at it.
await_file "$D/STARTED" 10
kill -TERM "$SYNC" 2>/dev/null
# BASH RUNS A TRAP WHEN THE FOREGROUND CHILD RETURNS, NOT WHEN THE SIGNAL ARRIVES. So the stub is released after
# the signal: the gate's trap then writes its note. A real caller killed at its command limit has its whole
# process group killed, which takes the rule run with it, and the note lands the same way.
: > "$D/GO"
wait "$SYNC" 2>/dev/null
TREE6=$(git -C "$D" rev-parse 'HEAD^{tree}')
NOTE="$D/.git/gate-receipts/$TREE6.killed"
await_file "$NOTE" 10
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
step "case 7"
D="$WORK/duration"
lane "$D" 0 || fail "case 7 setup" "the clone could not be made"
# SLOW and GO together: the stub takes 1.2 seconds and then finishes, which is a duration this case can assert
# on. Nothing here asserts that something has not happened yet, so a fixed wait cannot make it flaky.
: > "$D/SLOW"
: > "$D/GO"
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

# =====================================================================================================
# CASE 8: the gate's own output is kept beside the receipt. A verdict without the lines under it cannot be read
# afterwards, and on 2026-12-24 a receipt said a tree was measured while a fixture it had never seen was failing.
# =====================================================================================================
step "case 8"
D="$WORK/evidence"
lane "$D" 0 || fail "case 8 setup" "the clone could not be made"
: > "$D/GO"
OUT=$(cd "$D" && env -u GH_TOKEN bash tools/ci/push.sh gate 2>&1)
TREE8=$(git -C "$D" rev-parse 'HEAD^{tree}')
SIDE="$D/.git/gate-receipts/$TREE8.gate-output"
if [ -r "$D/.git/gate-receipts/$TREE8.json" ] && [ -r "$SIDE" ]; then
  pass "case 8: a gate that writes a receipt keeps its own output beside it"
else
  fail "case 8: a gate that writes a receipt keeps its own output beside it" "receipt=$([ -r "$D/.git/gate-receipts/$TREE8.json" ] && echo yes || echo no) sidecar=$([ -r "$SIDE" ] && echo yes || echo no)
$OUT"
fi
if grep -q 'a stub rule that says what it measured' "$SIDE" 2>/dev/null; then
  pass "case 8: and the sidecar carries the rule's own words, not a summary of them"
else
  fail "case 8: and the sidecar carries the rule's own words" "$(cat "$SIDE" 2>/dev/null | head -5)"
fi

# =====================================================================================================
# CASE 9: the inner gate cannot reach the real suite. The clone's rule runner is a stub, and the marker makes a
# nested invocation of this file impossible even if something in the tree changed underneath it.
# =====================================================================================================
step "case 9"
D="$WORK/inner"
lane "$D" 0 || fail "case 9 setup" "the clone could not be made"
if grep -q 'a stub rule that says what it measured' "$D/tools/ci/pre-push-consistency.sh" 2>/dev/null \
   && [ ! -e "$D/tools/ci/run-rule-fixtures.sh" ]; then
  pass "case 9: the clone's rule runner is the stub, and the suite's runner is not in the clone at all"
else
  fail "case 9: the clone's rule runner is the stub" "$(cat "$D/tools/ci/pre-push-consistency.sh" 2>/dev/null | head -3)
$(ls "$D/tools/ci" 2>/dev/null)"
fi
OUT=$(cd "$ROOT" && GATE_FIXTURE_INNER=1 bash tools/ci/push-gate-detached.test.sh 2>&1); rc=$?
if [ "$rc" = "3" ] && printf '%s' "$OUT" | grep -q 'already running'; then
  pass "case 9: and a nested invocation of this file refuses before it runs anything"
else
  fail "case 9: and a nested invocation of this file refuses before it runs anything" "exit $rc
$OUT"
fi

# A SUITE THAT LOSES A CASE MUST NOT GO QUIETER.
if [ "$cases" -ne 23 ]; then
  echo "FAIL case count :: $cases case(s) ran and 23 are written down - a case was removed or never ran"
  fails=$((fails + 1))
fi
if [ "$fails" -ne 0 ]; then
  echo "push-gate-detached: $fails case(s) failed, $cases ran"
  exit 1
fi
echo "PASS push-gate-detached: $cases case(s) - the gate finishes after its caller is killed, a kill is never reported as a refusal, and wait tells a verdict from a failure from no answer yet"

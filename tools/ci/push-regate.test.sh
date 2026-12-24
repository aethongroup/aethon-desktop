#!/usr/bin/env bash
# push-regate.test.sh - the branch that runs when main moved: a receipt the table cannot fully explain.
#
# WHY THIS EXISTS. push.sh re-uses a receipt after a rebase when the receipt can answer for the new base. When it
# cannot, it starts the gate again - detached, so a caller killed at its command limit does not kill the gate.
# That branch was the least exercised path in the script and the one most likely to be needed: measured
# 2026-12-24, main took a commit every few minutes, so every lane took it. It carried an unbound variable
# (GATE_LOG_DIR, read on the first line of the function and never set) and it reported a kill, a timeout and a
# failed gate with one sentence, so a lane told "the gate did not pass" when nothing had been measured would
# re-run the gate forever and never look at what broke.
#
# WHAT THIS PROVES:
#   1. a receipt the rule table cannot fully explain, with the base moved, starts the gate in its own session -
#      the "in its own session" line and a GATE-ENDED line in the gate's own log;
#   2. the push lands when that gate passes;
#   3. a detached gate that is killed before it reaches a verdict ends the push with COULD-NOT-RUN and the words
#      "not a refusal", never with "refused".
#
# Case 3 needs a push.sh that writes a kill note beside the receipt. A tree without one is told so, once, and the
# case is counted as skipped rather than passing quietly.
#
# Usage: bash tools/ci/push-regate.test.sh
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
PUSH="$ROOT/tools/ci/push.sh"
[ -r "$PUSH" ] || { echo "COULD-NOT-RUN: no push.sh at $PUSH"; exit 3; }

WORK=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir"; exit 3; }
trap 'for p in "$WORK"/*/.git/gate-logs/*.pid; do [ -f "$p" ] && kill -KILL "$(cat "$p" 2>/dev/null)" 2>/dev/null; done; rm -rf "$WORK"' EXIT

cases=0
fails=0
skips=0
pass() { printf 'ok   %s\n' "$1"; cases=$((cases + 1)); }
fail() { printf 'FAIL %s\n' "$1"; printf '%s\n' "$2" | sed 's/^/     /'; fails=$((fails + 1)); cases=$((cases + 1)); }
skip() { printf 'NOTE %s\n' "$1"; skips=$((skips + 1)); }

# A LANE'S WORLD: a bare remote, a lane clone that carries the real scripts, and a rule table of two cheap rules.
# The receipt is earned with that table, and then the table is narrowed - which is the shape of "a rule was
# removed from the table while a receipt that names it is still on disk". That receipt cannot be reasoned about,
# so push.sh re-gates instead of re-using it.
world() { # <dir>
  local d=$1
  git init -q --bare -b main "$d/remote.git" || return 1
  git clone -q "$d/remote.git" "$d/a" 2>/dev/null || return 1
  git -C "$d/a" config user.email fixture@example.invalid
  git -C "$d/a" config user.name fixture
  mkdir -p "$d/a/tools/ci" "$d/a/lucid-web"
  cp "$PUSH" "$d/a/tools/ci/push.sh"
  for f in pre-push-consistency.sh gate-baseline.sh gate-receipt-reuse.py; do
    [ -r "$ROOT/tools/ci/$f" ] && cp "$ROOT/tools/ci/$f" "$d/a/tools/ci/$f"
  done
  printf 'alpha: measures the lucid-web tree|true|lucid-web/\nomega: measures the whole repository|true|\n' > "$d/a/rules"
  printf 'one\n' > "$d/a/lucid-web/app.js"
  git -C "$d/a" add -A && git -C "$d/a" commit -qm 'base on main' || return 1
  git -C "$d/a" push -q origin HEAD:main || return 1
  git clone -q "$d/remote.git" "$d/b" 2>/dev/null || return 1
  git -C "$d/b" config user.email fixture@example.invalid
  git -C "$d/b" config user.name fixture
  for f in tools/ci/push.sh tools/ci/pre-push-consistency.sh tools/ci/gate-baseline.sh tools/ci/gate-receipt-reuse.py; do
    [ -r "$d/a/$f" ] && { mkdir -p "$d/b/$(dirname "$f")"; cp "$d/a/$f" "$d/b/$f"; }
  done
  cp "$d/a/rules" "$d/b/rules"
}

other_lane_moves() { # <dir> <path> <message>
  mkdir -p "$1/a/$(dirname "$2")"
  printf 'another lane\n' > "$1/a/$2"
  git -C "$1/a" add -A && git -C "$1/a" commit -qm "$3"
  git -C "$1/a" push -q origin HEAD:main
}

# =====================================================================================================
# CASE 1 and 2: the receipt names a rule the table no longer has, the base moved, and the gate re-runs detached.
# =====================================================================================================
W="$WORK/regate"
world "$W" || fail "case 1 setup" "the bare remote or the two clones could not be made"
printf 'lane\n' > "$W/b/lucid-web/lane.js"
git -C "$W/b" add -A && git -C "$W/b" commit -qm 'the lane change'
GATE_OUT=$(cd "$W/b" && env -u GH_TOKEN RULES_FILE="$W/b/rules" bash tools/ci/push.sh gate 2>&1)
if printf '%s' "$GATE_OUT" | grep -q 'rule(s) recorded'; then
  pass "case 1: the gate earns a receipt naming both rules"
else
  fail "case 1: the gate earns a receipt naming both rules" "$GATE_OUT"
fi
# the table loses omega, and main moves - the receipt now names a rule this table cannot explain
# THE RECEIPT THAT CANNOT BE REASONED ABOUT, WRITTEN BY HAND. A receipt with no base is the honest shape of "the
# gate ran, and what it measured against is not recorded" - gate-receipt-reuse.py answers REGATE WHY=no-base for
# it, which is the ending that makes push.sh start the gate again rather than re-use the verdict. Reaching that
# ending any other way takes a table and a receipt that disagree, and that is a longer world for the same branch.
TREE_NOW=$(git -C "$W/b" rev-parse 'HEAD^{tree}')
mkdir -p "$W/b/.git/gate-receipts"
printf '{"tree":"%s","commit":"%s","at":"fixture","verdict":"pass","base":"","ran":1,"rules":[{"name":"alpha: measures the lucid-web tree","scope":"lucid-web/","reads":"scope","base_tokens":"","read_paths":""}]}\n' \
  "$TREE_NOW" "$(git -C "$W/b" rev-parse HEAD)" > "$W/b/.git/gate-receipts/$TREE_NOW.json"
printf 'alpha: measures the lucid-web tree|true|lucid-web/\n' > "$WORK/rules-narrow"
other_lane_moves "$W" lucid-web/other.js 'another lane moves lucid-web'
PUSH_OUT=$(cd "$W/b" && env -u GH_TOKEN RULES_FILE="$WORK/rules-narrow" PUSH_RETRY_WAIT=0 PUSH_BUDGET=300 GATE_WAIT_BUDGET=180 bash tools/ci/push.sh push origin HEAD:main 2>&1); rc=$?
if printf '%s' "$PUSH_OUT" | grep -q 're-running the gate on the rebased tree'; then
  pass "case 1: a receipt the table cannot explain re-runs the gate instead of being reused"
else
  fail "case 1: a receipt the table cannot explain re-runs the gate" "exit $rc
$PUSH_OUT"
fi
if printf '%s' "$PUSH_OUT" | grep -q 'in its own session'; then
  pass "case 1: and the gate it starts is detached, so the caller's command limit is not the gate's clock"
else
  fail "case 1: and the gate it starts is detached" "$PUSH_OUT"
fi
# the log lives wherever push.sh puts it: next to the receipts since bc4b8a5bf, and under .git/gate-logs in the
# versions before it, so both are searched and the assertion is about the ending rather than the directory
if grep -lq 'GATE-ENDED' "$W"/b/.git/gate-receipts/logs/*.log "$W"/b/.git/gate-logs/*.log 2>/dev/null; then
  pass "case 1: and the gate's own log carries its ending, not only the caller's summary"
else
  fail "case 1: and the gate's own log carries its ending" "$(ls "$W"/b/.git/gate-receipts/logs "$W"/b/.git/gate-logs 2>/dev/null)
$(cat "$W"/b/.git/gate-receipts/logs/*.log "$W"/b/.git/gate-logs/*.log 2>/dev/null | tail -10)"
fi
REMOTE_TIP=$(git -C "$W/remote.git" rev-parse main)
# NOT `grep -q` ON THE END OF A PIPE. This assertion went red on 2026-12-24 while the log it was reading plainly
# contained the line it was looking for: `grep -q` exits at the first match, git then dies of SIGPIPE, and
# `set -o pipefail` at the top of this file turns that 141 into the assertion failing - intermittently, because it
# depends on whether the whole log fits in the pipe buffer before grep exits. grep without -q reads to the end.
if git -C "$W/remote.git" log --format=%s main | grep 'the lane change' >/dev/null; then
  pass "case 2: the push lands once the detached gate passes"
else
  fail "case 2: the push lands once the detached gate passes" "remote tip $REMOTE_TIP
the remote's log: $(git -C "$W/remote.git" log --format='%h %s' main 2>&1 | head -5 | tr '\n' ';')
$PUSH_OUT"
fi

# =====================================================================================================
# CASE 3: a detached gate killed before it reached a verdict is COULD-NOT-RUN, not a refusal.
# =====================================================================================================
W2="$WORK/killed"
world "$W2" || fail "case 3 setup" "the second world could not be made"
printf 'lane\n' > "$W2/b/lucid-web/lane.js"
git -C "$W2/b" add -A && git -C "$W2/b" commit -qm 'the lane change'
printf 'alpha: measures the lucid-web tree|sleep 60; true|lucid-web/\n' > "$WORK/rules-slow"
other_lane_moves "$W2" lucid-web/other.js 'another lane moves lucid-web'
# The stub rule runner blocks until a file this fixture owns appears, so the gate is provably still running when
# it is killed - no sleeping for a guessed number of seconds.
cat > "$W2/b/tools/ci/pre-push-consistency.sh" <<STUB
#!/usr/bin/env bash
case "\${1:-}" in --rules-json) echo "[]"; exit 0 ;; esac
: > "$W2/STUB-STARTED"
while [ ! -f "$W2/STUB-GO" ]; do sleep 0.1; done
exit 0
STUB
chmod +x "$W2/b/tools/ci/pre-push-consistency.sh"
# THE STUB IS COMMITTED BEFORE THE RECEIPT IS WRITTEN. An uncommitted file makes the clone dirty, and push.sh
# refuses a rebase on a dirty tree for the right reason - which would be a different case from this one.
git -C "$W2/b" add -A && git -C "$W2/b" commit -qm 'fixture: the rule runner holds until the fixture lets go'
TREE_K=$(git -C "$W2/b" rev-parse 'HEAD^{tree}')
mkdir -p "$W2/b/.git/gate-receipts"
printf '{"tree":"%s","commit":"%s","at":"fixture","verdict":"pass","base":"","ran":1,"rules":[{"name":"alpha: measures the lucid-web tree","scope":"lucid-web/","reads":"scope","base_tokens":"","read_paths":""}]}\n' \
  "$TREE_K" "$(git -C "$W2/b" rev-parse HEAD)" > "$W2/b/.git/gate-receipts/$TREE_K.json"
if true; then
  ( cd "$W2/b" && env -u GH_TOKEN RULES_FILE="$WORK/rules-slow" PUSH_RETRY_WAIT=0 PUSH_BUDGET=120 GATE_WAIT_BUDGET=60 \
      bash tools/ci/push.sh push origin HEAD:main > "$WORK/kill.out" 2>&1 ) &
  PUSHER=$!
  for _ in $(seq 1 100); do [ -e "$W2/STUB-STARTED" ] && break; sleep 0.1; done
  # THE DETACHED GATE IS KILLED BY ITS OWN COMMAND LINE. It is a `bash <clone>/tools/ci/push.sh gate` in its own
  # session, and no version of push.sh writes a pid file for it, so the process table is the only handle - and it
  # is a better one than a path that has moved twice.
  for gp in $(ps -eo pid,args 2>/dev/null | grep -F "$W2/b/tools/ci/push.sh gate" | grep -v grep | awk '{print $1}'); do
    kill -TERM "$gp" 2>/dev/null || true
  done
  # let the killed gate write its note, then the stub so the deferred trap can run
  sleep 0.5
  : > "$W2/STUB-GO"
  for _ in $(seq 1 100); do kill -0 "$PUSHER" 2>/dev/null || break; sleep 0.1; done
  wait "$PUSHER" 2>/dev/null; krc=$?
  OUT=$(cat "$WORK/kill.out")
  if [ "$krc" = "3" ] && printf '%s' "$OUT" | grep -q 'not a refusal'; then
    pass "case 3: a killed detached gate ends the push with COULD-NOT-RUN and says it is not a refusal"
  else
    fail "case 3: a killed detached gate ends the push with COULD-NOT-RUN" "exit $krc
$OUT"
  fi
  if printf '%s' "$OUT" | grep -q 'push.sh: refused - the gate'; then
    fail "case 3: and it does not also call it a refusal" "$OUT"
  else
    pass "case 3: and it does not also call it a refusal"
  fi
fi

# =====================================================================================================
# CASE 4: THE RE-CHECK RUNS IN ITS OWN SESSION. A base delta that reaches a slow scoped rule is re-checked by a
# process the caller does not own: killing the caller at five seconds must leave the re-check running, and its log
# must name the rules BEFORE it starts - a re-check killed at its first second still has to say what it was for.
# =====================================================================================================
W3="$WORK/recheck"
world "$W3" || fail "case 4 setup" "the third world could not be made"
# alpha is scoped to lucid-web/ and slow; omega is unscoped and instant
# alpha marks the moment it starts, so the kill below lands while a rule is RUNNING rather than before the
# re-check has begun - a case that kills too early passes for the wrong reason.
printf 'alpha: measures the lucid-web tree|: > %s; sleep 3; true|lucid-web/\nomega: measures the whole repository|true|\n' "$W3/alpha-started" > "$W3/b/rules-slow"
cp "$W3/b/rules-slow" "$W3/b/rules"
printf 'lane\n' > "$W3/b/lucid-web/lane.js"
git -C "$W3/b" add -A && git -C "$W3/b" commit -qm 'the lane change'
GATE_OUT=$(cd "$W3/b" && env -u GH_TOKEN RULES_FILE="$W3/b/rules" bash tools/ci/push.sh gate 2>&1)
if printf '%s' "$GATE_OUT" | grep -q 'rule(s) recorded'; then
  pass "case 4: the gate earns a receipt naming the slow scoped rule"
else
  fail "case 4: the gate earns a receipt naming the slow scoped rule" "$GATE_OUT"
fi
other_lane_moves "$W3" lucid-web/other.js 'another lane moves lucid-web'
( cd "$W3/b" && env -u GH_TOKEN RULES_FILE="$W3/b/rules" PUSH_RETRY_WAIT=0 PUSH_BUDGET=120 RECHECK_WAIT_BUDGET=90 \
    setsid bash tools/ci/push.sh push origin HEAD:main > "$WORK/recheck.out" 2>&1 ) &
CALLER=$!
RLOG=""
for _ in $(seq 1 100); do
  RLOG=$(ls "$W3"/b/.git/gate-receipts/logs/*.recheck.log 2>/dev/null | head -1)
  [ -n "$RLOG" ] && break
  sleep 0.1
done
if [ -n "$RLOG" ] && grep -qE 'recheck: (the rules the base can reach|no rule needs a by-name run)' "$RLOG"; then
  pass "case 4: the re-check writes the rules it was given before it starts"
else
  fail "case 4: the re-check writes the rules it was given before it starts" "$(cat "$RLOG" 2>/dev/null | head -5)
$(cat "$WORK/recheck.out" 2>/dev/null | tail -5)"
fi
for _ in $(seq 1 200); do [ -e "$W3/alpha-started" ] && break; sleep 0.1; done
if [ -e "$W3/alpha-started" ] && [ -n "$RLOG" ] && [ ! -r "$RLOG.done" ]; then
  pass "case 4: and a rule is running when the caller is killed, so the kill lands mid-rule"
else
  fail "case 4: and it is still running when the caller is killed" "$(cat "$RLOG" 2>/dev/null | tail -5)"
fi
kill -KILL -"$CALLER" 2>/dev/null || kill -KILL "$CALLER" 2>/dev/null
sleep 1
for _ in $(seq 1 400); do [ -r "$RLOG.done" ] && break; sleep 0.2; done
if [ -r "$RLOG.done" ] && [ "$(cat "$RLOG.done" 2>/dev/null)" = "0" ]; then
  pass "case 4: the re-check outlived the caller it was started from and reached its verdict"
else
  fail "case 4: the re-check outlived the caller it was started from" "$(tail -6 "$RLOG" 2>/dev/null)
---- the log directory:
$(ls -la "$(dirname "$RLOG")" 2>/dev/null)"
fi

# =====================================================================================================
# CASE 5: THE WAIT MAY NOT OUTLIVE THE CEILING IT SITS INSIDE. A detached gate that never answers must end the push
# inside the push's own budget with COULD-NOT-RUN - not after its own much larger wait, and never as a refusal.
# =====================================================================================================
W4="$WORK/budget"
world "$W4" || fail "case 5 setup" "the fourth world could not be made"
printf 'lane\n' > "$W4/b/lucid-web/lane.js"
git -C "$W4/b" add -A && git -C "$W4/b" commit -qm 'the lane change'
# a rule runner that never finishes on its own: it blocks until a file this fixture never writes
cat > "$W4/b/tools/ci/pre-push-consistency.sh" <<STUB
#!/usr/bin/env bash
case "\${1:-}" in --rules-json) echo "[]"; exit 0 ;; esac
while : ; do sleep 0.2; done
STUB
chmod +x "$W4/b/tools/ci/pre-push-consistency.sh"
git -C "$W4/b" add -A && git -C "$W4/b" commit -qm 'fixture: a rule runner that never answers'
TREE_B=$(git -C "$W4/b" rev-parse 'HEAD^{tree}')
mkdir -p "$W4/b/.git/gate-receipts"
printf '{"tree":"%s","commit":"%s","at":"fixture","verdict":"pass","base":"","ran":1,"rules":[{"name":"alpha: measures the lucid-web tree","scope":"lucid-web/","reads":"scope","base_tokens":"","read_paths":""}]}\n' \
  "$TREE_B" "$(git -C "$W4/b" rev-parse HEAD)" > "$W4/b/.git/gate-receipts/$TREE_B.json"
other_lane_moves "$W4" lucid-web/other.js 'another lane moves lucid-web'
t0=$(date +%s)
OUT=$(cd "$W4/b" && env -u GH_TOKEN RULES_FILE="$W4/b/rules" PUSH_RETRY_WAIT=0 PUSH_BUDGET=12 GATE_WAIT_BUDGET=600 \
        bash tools/ci/push.sh push origin HEAD:main 2>&1); rc=$?
took=$(( $(date +%s) - t0 ))
if [ "$rc" = "3" ] && printf '%s' "$OUT" | grep -q 'COULD-NOT-RUN'; then
  pass "case 5: a detached gate that never answers ends the push with COULD-NOT-RUN"
else
  fail "case 5: a detached gate that never answers ends the push with COULD-NOT-RUN" "exit $rc
$OUT"
fi
if [ "$took" -lt 25 ]; then
  pass "case 5: and it ends inside the push's own 12s budget (${took}s), not after the wait's 600"
else
  fail "case 5: and it ends inside the push's own budget" "it took ${took}s"
fi
if printf '%s' "$OUT" | grep -q 'push.sh: refused'; then
  fail "case 5: and it does not call an unanswered gate a refusal" "$OUT"
else
  pass "case 5: and it does not call an unanswered gate a refusal"
fi
if printf '%s' "$OUT" | grep -q 'nothing was measured'; then
  pass "case 5: and it says nothing was measured, rather than saying anything about the tree"
else
  fail "case 5: and it says nothing was measured" "$OUT"
fi
# =====================================================================================================
# CASE 6: THE RE-CHECK'S WAIT IS BOUNDED THE SAME WAY. The re-check is the path a lane takes whenever main moved, so
# a re-check that never answers must end the push inside the push's own ceiling too - not after its own 600s wait.
# The rule answers the gate and never answers the re-check, so the second run is the one that hangs.
# =====================================================================================================
W5="$WORK/budget-recheck"
world "$W5" || fail "case 6 setup" "the fifth world could not be made"
printf 'alpha: measures the lucid-web tree|if [ -e %s ]; then : > %s; while :; do sleep 0.2; done; fi; : > %s; sleep 1; true|lucid-web/\nomega: measures the whole repository|true|\n' \
  "$W5/alpha-ran" "$W5/alpha-hangs" "$W5/alpha-ran" > "$W5/b/rules"
printf 'lane\n' > "$W5/b/lucid-web/lane.js"
git -C "$W5/b" add -A && git -C "$W5/b" commit -qm 'the lane change'
GATE6=$(cd "$W5/b" && env -u GH_TOKEN RULES_FILE="$W5/b/rules" bash tools/ci/push.sh gate 2>&1)
if printf '%s' "$GATE6" | grep -q 'rule(s) recorded'; then
  pass "case 6: the gate earns a receipt on a rule that answers it"
else
  fail "case 6: the gate earns a receipt on a rule that answers it" "$GATE6"
fi
other_lane_moves "$W5" lucid-web/other.js 'another lane moves lucid-web'
t0=$(date +%s)
OUT6=$(cd "$W5/b" && env -u GH_TOKEN RULES_FILE="$W5/b/rules" PUSH_RETRY_WAIT=0 PUSH_BUDGET=20 RECHECK_WAIT_BUDGET=600 \
        bash tools/ci/push.sh push origin HEAD:main 2>&1); rc6=$?
took6=$(( $(date +%s) - t0 ))
if [ "$rc6" = "3" ] && printf '%s' "$OUT6" | grep -q 'COULD-NOT-RUN' && printf '%s' "$OUT6" | grep -q 'nothing was measured'; then
  pass "case 6: a re-check that never answers ends the push with COULD-NOT-RUN and nothing measured"
else
  fail "case 6: a re-check that never answers ends the push with COULD-NOT-RUN" "exit $rc6
$OUT6"
fi
if [ "$took6" -lt 40 ]; then
  pass "case 6: and it ends inside the push's own 20s ceiling (${took6}s), not after the re-check's 600"
else
  fail "case 6: and it ends inside the push's own ceiling" "it took ${took6}s"
fi
if printf '%s' "$OUT6" | grep -q 'push.sh: refused'; then
  fail "case 6: and it does not call an unanswered re-check a refusal" "$OUT6"
else
  pass "case 6: and it does not call an unanswered re-check a refusal"
fi
for rp in $(ps -eo pid,args 2>/dev/null | grep -F "$W5/b/tools/ci/push.sh" | grep -v grep | awk '{print $1}'); do kill -TERM "$rp" 2>/dev/null || true; done
for rp in $(ps -eo pid,args 2>/dev/null | grep -F "recheck_body" | grep -F "$W5" | grep -v grep | awk '{print $1}'); do kill -TERM "$rp" 2>/dev/null || true; done

# nothing may be left running: a gate this fixture started is killed by the trap on exit, and the next case would
# otherwise inherit it
for gp in $(ps -eo pid,args 2>/dev/null | grep -F "$W4/b/tools/ci/push.sh gate" | grep -v grep | awk '{print $1}'); do kill -TERM "$gp" 2>/dev/null || true; done

# =====================================================================================================
# THE CASES THIS FILE DOES NOT OWN. The branch this file exercises is the same branch gate-receipt-reuse.test.sh
# exercises from the other side, and on 2026-12-24 a change that passed this file's 11 cases made three of that
# file's 18 fail: the re-check reported a pass on a tree where a rule had failed, and push.sh pushed. A fixture
# that proves only itself is the defect it was written against, one layer out, so that file runs here too.
# =====================================================================================================
if [ -r "$HERE/gate-receipt-reuse.test.sh" ]; then
  REUSE_OUT=$(bash "$HERE/gate-receipt-reuse.test.sh" 2>&1); reuse_rc=$?
  if [ "$reuse_rc" = "0" ]; then
    pass "and the receipt-reuse fixture still passes in full ($(printf '%s' "$REUSE_OUT" | grep -c '^ok') cases)"
  else
    fail "and the receipt-reuse fixture still passes in full" "exit $reuse_rc
$(printf '%s' "$REUSE_OUT" | grep -E '^(FAIL|PASS)' )"
  fi
else
  skip "gate-receipt-reuse.test.sh is not in this clone, so the reuse cases could not be run from here"
fi

if [ "$cases" -lt 18 ]; then
  echo "FAIL case count :: $cases case(s) ran and 18 are written down (2 may be skipped only when the tree has no kill note)"
  fails=$((fails + 1))
fi
if [ "$fails" -gt 0 ]; then
  echo "push-regate: $fails of $cases case(s) failed, $skips skipped"
  exit 1
fi
echo "PASS push-regate: $cases case(s) - a receipt the table cannot explain re-runs the gate in its own session, the push lands when it passes, and a killed gate is could-not-run rather than a refusal ($skips skipped)"

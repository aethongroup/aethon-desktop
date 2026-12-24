#!/usr/bin/env bash
# gate-receipt-reuse.test.sh - a gate receipt survives the rebase it did not measure, and only that.
#
# THE DEFECT. On 2026-12-23/24 a lane was refused five times in a row and could not land anything. The gate
# takes about ninety seconds, main takes a commit every sixty to ninety seconds, and push.sh keyed its receipt
# by the tree's sha - which is exactly what a rebase changes. So every rebase threw away a verdict that was
# still true, the lane re-earned it, and while it re-earned it main moved again. The repository could only
# accept a push by luck.
#
# THE FIX THIS PROVES. The receipt now names the base it measured and the rules that ran, with what each of
# those rules reads. After a rebase the receipt is asked the only question that matters - could any of those
# rules have answered differently on the new base? - and the answer is carried out: re-check the rules the
# base's delta can reach, and nothing else. The whole gate is not run again, and the reuse is written down.
#
# The two cases the fix has to survive, both run against the real push.sh, the real rule runner and a real
# bare remote:
#   1. main moves somewhere no rule the gate ran measures -> the push is accepted, and the runner's own log
#      proves the gate was NOT run again (one scoped re-check, not a whole gate).
#   2. main moves somewhere a rule the gate ran DOES measure, and that rule now fails -> the push is refused,
#      the refusal names the rule, and the remote is left where it was.
# Plus the decision itself: REUSE when nothing can have moved, RECHECK when something can, REGATE when the
# receipt cannot be reasoned about - and a mutated copy of the decision that drops the scope test, which must
# turn case 3 into a pass. That last one is how this file proves it can fail: a fixture that has only ever
# been seen green is a fixture nobody has seen do anything.
#
# Usage: bash tools/ci/gate-receipt-reuse.test.sh
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
PUSH="$ROOT/tools/ci/push.sh"
RUNNER="$ROOT/tools/ci/pre-push-consistency.sh"
DECIDE="$ROOT/tools/ci/gate-receipt-reuse.py"

for f in "$PUSH" "$RUNNER" "$DECIDE"; do
  [ -r "$f" ] || { echo "FAIL: no $(basename "$f") at $f, so this fixture cannot check anything"; exit 1; }
done
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 here, and the decision under test is a python program"; exit 3; }

WORK=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir"; exit 3; }
trap 'rm -rf "$WORK"' EXIT
cases=0
fails=0
pass() { printf 'ok   %s\n' "$1"; cases=$((cases + 1)); }
fail() { printf 'FAIL %s\n' "$1"; printf '%s\n' "$2" | sed 's/^/     /'; fails=$((fails + 1)); cases=$((cases + 1)); }

git_q() { git "$@" >/dev/null 2>&1; }

# THE RULES THE FIXTURE'S GATE RUNS. Two shapes, because they are the two the decision turns on:
#   alpha   measures lucid-web/ and nothing else - a rule the base can reach only through that path.
#   omega   unscoped, so it measures the whole repository and every delta reaches it. This is not decoration:
#           the repository's own rule table is full of these (workflow-yaml exists because a commit that
#           touches no workflow file can still break one), and it is why the honest answer after a rebase is
#           usually RECHECK rather than REUSE.
write_rules() { # <dir> <alpha command>
  local dir=$1 alpha_cmd=$2
  printf 'alpha: measures the lucid-web tree|%s|lucid-web/\nomega: measures the whole repository|true|\n' \
    "$alpha_cmd" > "$dir/rules"
}

# A LANE'S CLONE, WITH THE REAL SCRIPTS AND ONE RECORDING WRAPPER. The wrapper is what makes "the gate was not
# run again" a fact rather than an inference: every invocation of the rule runner is logged with the paths it
# was scoped to, so the assertion is about what happened, not about what the output implied.
setup_lane() { # <dir> <rules file>
  local dir=$1 rules=$2
  mkdir -p "$dir/tools/ci"
  cp "$PUSH" "$dir/tools/ci/push.sh"
  cp "$RUNNER" "$dir/tools/ci/pre-push-consistency.real.sh"
  cp "$DECIDE" "$dir/tools/ci/gate-receipt-reuse.py"
  cp "$rules" "$dir/rules"
  cat > "$dir/tools/ci/pre-push-consistency.sh" <<'WRAP'
#!/usr/bin/env bash
printf 'RUNNER: %s | CHANGED_PATHS=%s\n' "$*" "${CHANGED_PATHS:-}" >> "${FIXTURE_LOG:-/dev/null}"
exec bash "$(dirname "$0")/pre-push-consistency.real.sh" "$@"
WRAP
  chmod +x "$dir/tools/ci/pre-push-consistency.sh" "$dir/tools/ci/pre-push-consistency.real.sh"
  # A baseline that says every failure is this change's. The subject here is the reuse decision, not the
  # inherited-red classification, and a baseline that guessed would make case 2 pass for the wrong reason.
  printf '#!/usr/bin/env bash\nexit 1\n' > "$dir/tools/ci/gate-baseline.sh"
  chmod +x "$dir/tools/ci/gate-baseline.sh"
}

# ONE REMOTE, TWO WRITERS, AND THE LANE ONE COMMIT AHEAD OF WHAT IT FETCHED.
make_world() { # <dir>
  local dir=$1
  git init -q --bare -b main "$dir/remote.git" || return 1
  git clone -q "$dir/remote.git" "$dir/a" 2>/dev/null || return 1
  git -C "$dir/a" config user.email fixture@example.invalid
  git -C "$dir/a" config user.name fixture
  printf 'base\n' > "$dir/a/f"
  git -C "$dir/a" add f
  git -C "$dir/a" commit -qm "base on main"
  git_q -C "$dir/a" push origin HEAD:main || return 1
  git clone -q "$dir/remote.git" "$dir/b" 2>/dev/null || return 1
  git -C "$dir/b" config user.email fixture@example.invalid
  git -C "$dir/b" config user.name fixture
}

lane_commit() { # <dir> <path> <text> <message>
  local dir=$1 p=$2 text=$3 msg=$4
  mkdir -p "$dir/$(dirname "$p")"
  printf '%s\n' "$text" > "$dir/$p"
  git -C "$dir" add -A
  git -C "$dir" commit -qm "$msg"
}

other_lane_lands() { # <dir> <path> <message>
  local dir=$1 p=$2 msg=$3
  mkdir -p "$dir/a/$(dirname "$p")"
  printf '%s\n' "another lane" > "$dir/a/$p"
  git -C "$dir/a" add -A
  git -C "$dir/a" commit -qm "$msg"
  git_q -C "$dir/a" push origin HEAD:main
}

# =====================================================================================================
# CASE 1: main moves where no rule the gate ran measures. The push is accepted, and the gate is not run
# again - the lane pays for one scoped re-check instead of ninety seconds it cannot afford.
# =====================================================================================================
W="$WORK/case1"
mkdir -p "$W"
write_rules "$W" 'true'
make_world "$W" || fail "case 1 setup" "the bare remote or the two clones could not be made"
setup_lane "$W/b" "$W/rules"
lane_commit "$W/b" lucid-web/app.js "the lane's change" "the lane's change"
export FIXTURE_LOG="$W/runner.log"
: > "$FIXTURE_LOG"
GATE_OUT=$(cd "$W/b" && env -u GH_TOKEN RULES_FILE="$W/b/rules" bash tools/ci/push.sh gate 2>&1)
if printf '%s' "$GATE_OUT" | grep -q 'rule(s) recorded'; then
  pass "case 1: the gate writes a receipt for the tree it measured"
else
  fail "case 1: the gate writes a receipt for the tree it measured" "$GATE_OUT"
fi
BASE_BEFORE=$(git -C "$W/b" rev-parse origin/main)
# and the receipt says what it measured, not only which tree - the fact the whole fix rests on
RECEIPT=$(ls "$W"/b/.git/gate-receipts/*.json 2>/dev/null | head -1)
if [ -r "$RECEIPT" ] && python3 - "$RECEIPT" <<'PY'
import json,sys
r=json.load(open(sys.argv[1]))
assert r.get("base"), "no base"
assert r.get("rules"), "no rules"
names=[x["name"] for x in r["rules"]]
assert any(n.startswith("alpha") for n in names), names
assert any(n.startswith("omega") for n in names), names
PY
then
  pass "case 1: the receipt names the base it measured and the rules it ran"
else
  fail "case 1: the receipt names the base it measured and the rules it ran" "$(cat "$RECEIPT" 2>/dev/null)"
fi
: > "$FIXTURE_LOG"
other_lane_lands "$W" tools/release/note.txt "another lane moves tools/release"
PUSH_OUT=$(cd "$W/b" && env -u GH_TOKEN RULES_FILE="$W/b/rules" PUSH_BUDGET=120 PUSH_RETRY_WAIT=0 bash tools/ci/push.sh push origin HEAD:main 2>&1); rc=$?
NOW=$(git -C "$W/remote.git" rev-parse main)
LANE_TIP=$(git -C "$W/b" rev-parse HEAD)
if [ "$NOW" = "$LANE_TIP" ]; then
  pass "case 1: the push is accepted after the base moved somewhere no rule measures"
else
  fail "case 1: the push is accepted after the base moved somewhere no rule measures" "remote main is $NOW and the lane's commit is $LANE_TIP
$PUSH_OUT"
fi
RECHECK_LINE=$(printf '%s\n' "$PUSH_OUT" | grep 're-checking only the rule(s) the base can reach' | head -1)
if printf '%s' "$RECHECK_LINE" | grep -q 'omega: measures the whole repository' && ! printf '%s' "$RECHECK_LINE" | grep -q 'alpha'; then
  pass "case 1: the lane says which rules it re-checked, and the one the base cannot reach is not among them"
else
  fail "case 1: the lane says which rules it re-checked, and only those" "$PUSH_OUT"
fi
# THE ASSERTION THAT MATTERS: exactly one re-check after the gate, scoped to the delta, and no whole-gate run.
# A whole gate would appear as a --changed call with no CHANGED_PATHS.
SCOPED=$(grep -c 'CHANGED_PATHS=[^ ]' "$FIXTURE_LOG" 2>/dev/null || true)
WHOLE=$(grep -c 'CHANGED_PATHS=$' "$FIXTURE_LOG" 2>/dev/null || true)
if [ "${SCOPED:-0}" -ge 1 ] && [ "${WHOLE:-0}" -eq 0 ]; then
  pass "case 1: the gate was not run again - one scoped re-check ($SCOPED), no unscoped run ($WHOLE)"
else
  fail "case 1: the gate was not run again" "runner log: $(cat "$FIXTURE_LOG" 2>/dev/null)"
fi
FINAL_TREE=$(git -C "$W/b" rev-parse 'HEAD^{tree}')
FINAL_RECEIPT="$W/b/.git/gate-receipts/$FINAL_TREE.json"
if python3 - "$FINAL_RECEIPT" <<'PY'
import json,sys
r=json.load(open(sys.argv[1]))
h=r.get("history") or []
assert h, "no history"
assert any("after-the-base-moved" in e for e in h), h
PY
then
  pass "case 1: the receipt for the pushed tree carries the base delta and the reuse it stands on"
else
  fail "case 1: the receipt for the pushed tree carries the reuse it stands on" "$(cat "$FINAL_RECEIPT" 2>/dev/null)"
fi

# =====================================================================================================
# CASE 2: main moves where a rule the gate ran DOES measure, and that rule now fails. The push is refused,
# the refusal names the rule, and nothing lands.
# =====================================================================================================
W="$WORK/case2"
mkdir -p "$W"
write_rules "$W" 'test ! -f "$FIXTURE_ALPHA_FAILS"'
make_world "$W" || fail "case 2 setup" "the bare remote or the two clones could not be made"
setup_lane "$W/b" "$W/rules"
lane_commit "$W/b" lucid-web/app.js "the lane's change" "the lane's change"
export FIXTURE_LOG="$W/runner.log"
: > "$FIXTURE_LOG"
GATE_OUT=$(cd "$W/b" && env -u GH_TOKEN RULES_FILE="$W/b/rules" bash tools/ci/push.sh gate 2>&1)
if printf '%s' "$GATE_OUT" | grep -q 'rule(s) recorded'; then
  pass "case 2: the gate passes on a tree whose rule is still green"
else
  fail "case 2: the gate passes on a tree whose rule is still green" "$GATE_OUT"
fi
: > "$FIXTURE_LOG"
# the base moves INSIDE what alpha measures, and alpha is red on the tree that produces
other_lane_lands "$W" lucid-web/other.js "another lane moves lucid-web"
export FIXTURE_ALPHA_FAILS="$W/alpha-fails"
: > "$FIXTURE_ALPHA_FAILS"
PUSH_OUT=$(cd "$W/b" && env -u GH_TOKEN RULES_FILE="$W/b/rules" FIXTURE_ALPHA_FAILS="$FIXTURE_ALPHA_FAILS" PUSH_BUDGET=120 PUSH_RETRY_WAIT=0 bash tools/ci/push.sh push origin HEAD:main 2>&1); rc=$?
NOW=$(git -C "$W/remote.git" rev-parse main)
if [ "$rc" != "0" ]; then
  pass "case 2: the push is refused when a rule the base can reach fails"
else
  fail "case 2: the push is refused when a rule the base can reach fails" "push.sh exited 0
$PUSH_OUT"
fi
if printf '%s' "$PUSH_OUT" | grep -q 'REFUSED - a rule the base can reach now fails'; then
  pass "case 2: the refusal says what happened rather than calling it a race"
else
  fail "case 2: the refusal says what happened" "$PUSH_OUT"
fi
if printf '%s' "$PUSH_OUT" | grep -q 'alpha: measures the lucid-web tree'; then
  pass "case 2: the refusal names the rule that failed"
else
  fail "case 2: the refusal names the rule that failed" "$PUSH_OUT"
fi
if [ "$NOW" = "$(git -C "$W/a" rev-parse HEAD)" ]; then
  pass "case 2: the remote is left where the other lane put it - nothing landed"
else
  fail "case 2: the remote is left where the other lane put it" "remote main is $NOW, the other lane's tip is $(git -C "$W/a" rev-parse HEAD)"
fi
unset FIXTURE_ALPHA_FAILS

# =====================================================================================================
# CASE 3-6: the decision itself, called directly, on receipts built by hand so each ending is reached on
# purpose. These are the cases that keep the fast path honest: REUSE is a claim, and a claim needs a test.
# =====================================================================================================
D="$WORK/decide"
mkdir -p "$D"
git init -q -b main "$D/repo"
git -C "$D/repo" config user.email fixture@example.invalid
git -C "$D/repo" config user.name fixture
printf 'one\n' > "$D/repo/f"; git -C "$D/repo" add f; git -C "$D/repo" commit -qm one
B0=$(git -C "$D/repo" rev-parse HEAD)
mkdir -p "$D/repo/tools/release"; printf 'two\n' > "$D/repo/tools/release/x"; git -C "$D/repo" add -A; git -C "$D/repo" commit -qm two
B1=$(git -C "$D/repo" rev-parse HEAD)
mkdir -p "$D/repo/lucid-web"; printf 'three\n' > "$D/repo/lucid-web/y"; git -C "$D/repo" add -A; git -C "$D/repo" commit -qm three
B2=$(git -C "$D/repo" rev-parse HEAD)
# B0..B1 moves tools/release; B1..B2 moves lucid-web/.

mk_receipt() { # <file> <rules-json>
  printf '{"tree":"t","commit":"c","at":"now","verdict":"pass","base":"%s","ran":1,"rules":%s}\n' "$B0" "$2" > "$1"
}
scoped_receipt() { mk_receipt "$1" '[{"name":"alpha: measures the lucid-web tree","scope":"lucid-web/","reads":"scope"}]'; }

# 3: the delta misses the scope -> REUSE
scoped_receipt "$D/scoped.json"
out=$(python3 "$DECIDE" --decide --repo "$D/repo" --receipt "$D/scoped.json" --new-base "$B1" 2>&1); rc=$?
if [ "$rc" = "0" ] && printf '%s' "$out" | grep -q '^VERDICT=REUSE'; then
  pass "case 3: a delta outside every scope the receipt covers is a REUSE"
else
  fail "case 3: a delta outside every scope is a REUSE" "exit $rc
$out"
fi
# 4: the delta lands inside the scope -> RECHECK, naming the rule
out=$(python3 "$DECIDE" --decide --repo "$D/repo" --receipt "$D/scoped.json" --new-base "$B2" 2>&1); rc=$?
if [ "$rc" = "4" ] && printf '%s' "$out" | grep -q '^VERDICT=RECHECK.*alpha: measures the lucid-web tree'; then
  pass "case 4: a delta inside a scope the receipt covers is a RECHECK, and it names the rule"
else
  fail "case 4: a delta inside a scope is a RECHECK naming the rule" "exit $rc
$out"
fi
# 5: an unscoped rule reads the whole repository, so any delta reaches it
mk_receipt "$D/whole.json" '[{"name":"omega: measures the whole repository","scope":"","reads":"scope"}]'
out=$(python3 "$DECIDE" --decide --repo "$D/repo" --receipt "$D/whole.json" --new-base "$B1" 2>&1); rc=$?
if [ "$rc" = "4" ] && printf '%s' "$out" | grep -q 'it is unscoped'; then
  pass "case 5: an unscoped rule re-runs on any delta, because it measures the whole repository"
else
  fail "case 5: an unscoped rule re-runs on any delta" "exit $rc
$out"
fi
# 6: a rule that reads the base re-runs even when the delta is somewhere else entirely
mk_receipt "$D/base.json" '[{"name":"gamma: reads the base","scope":"cortex/","reads":"base"}]'
out=$(python3 "$DECIDE" --decide --repo "$D/repo" --receipt "$D/base.json" --new-base "$B1" 2>&1); rc=$?
if [ "$rc" = "4" ] && printf '%s' "$out" | grep -q 'it reads the base itself'; then
  pass "case 6: a rule that reads the base re-runs whatever the delta is"
else
  fail "case 6: a rule that reads the base re-runs whatever the delta is" "exit $rc
$out"
fi
# 7: a receipt that cannot be reasoned about is a REGATE, not a reuse. This is what keeps every receipt
# written before this change working: they carry no base, so they earn the slow path instead of a skip.
mk_receipt "$D/nobase.json" '[{"name":"alpha","scope":"lucid-web/","reads":"scope"}]'
python3 - "$D/nobase.json" <<'PY'
import json,sys
p=sys.argv[1]; r=json.load(open(p)); r["base"]=""; json.dump(r,open(p,"w"))
PY
out=$(python3 "$DECIDE" --decide --repo "$D/repo" --receipt "$D/nobase.json" --new-base "$B1" 2>&1); rc=$?
if [ "$rc" = "5" ] && printf '%s' "$out" | grep -q '^VERDICT=REGATE WHY=no-base'; then
  pass "case 7: a receipt that does not name its base is a REGATE, so an old receipt cannot be reused"
else
  fail "case 7: a receipt that does not name its base is a REGATE" "exit $rc
$out"
fi
# 8: a receipt whose base is not in the new base's history describes a world that no longer exists
printf '{"tree":"t","commit":"c","at":"now","verdict":"pass","base":"%s","ran":1,"rules":[{"name":"alpha","scope":"lucid-web/","reads":"scope"}]}\n' "$B2" > "$D/rewound.json"
out=$(python3 "$DECIDE" --decide --repo "$D/repo" --receipt "$D/rewound.json" --new-base "$B0" 2>&1); rc=$?
if [ "$rc" = "5" ] && printf '%s' "$out" | grep -q '^VERDICT=REGATE WHY=base-not-ancestor'; then
  pass "case 8: a receipt whose base the new base does not contain is a REGATE"
else
  fail "case 8: a receipt whose base the new base does not contain is a REGATE" "exit $rc
$out"
fi

# =====================================================================================================
# CASE 9: THIS FIXTURE CAN FAIL. The scope test is what makes case 4 a re-check instead of a skip, so a copy
# of the decision with that test removed must answer REUSE on the same receipt and the same delta. If it still
# answered RECHECK, case 4 would be passing for some other reason and would prove nothing about the scope test.
# =====================================================================================================
sed 's/^        if hits:$/        if False:/' "$DECIDE" > "$D/mutant.py"
if cmp -s "$DECIDE" "$D/mutant.py"; then
  fail "case 9: the mutation reached the decision" "the sed did not change $DECIDE, so the copy under test is the same file and this case proves nothing"
else
  out=$(python3 "$D/mutant.py" --decide --repo "$D/repo" --receipt "$D/scoped.json" --new-base "$B2" 2>&1); rc=$?
  if [ "$rc" = "0" ] && printf '%s' "$out" | grep -q '^VERDICT=REUSE'; then
    pass "case 9: with the scope test removed the same delta is REUSED, so case 4 fails when the test does"
  else
    fail "case 9: with the scope test removed the same delta is REUSED" "exit $rc
$out"
  fi
fi

# =====================================================================================================
# CASES 10-12: A RULE THAT NAMES THE PATHS IT READS IS RE-RUN ONLY WHEN THE BASE MOVED INSIDE THEM.
# Measured 2026-12-24: workflow-yaml was declared unscoped - "it measures the whole repository" - so every
# commit anywhere re-ran it, and on a rebase it was one of the rules that cost a lane its window. What it
# parses is .github/workflows/*.yml and the checker. A rule that says it reads everything when it reads three
# paths is not being cautious; it makes the gate unrunnable when the repository is busiest.
# =====================================================================================================
mkdir -p "$D/repo/.github/workflows"
printf 'name: ci\n' > "$D/repo/.github/workflows/ci.yml"
git -C "$D/repo" add -A; git -C "$D/repo" commit -qm 'a workflow'
B3=$(git -C "$D/repo" rev-parse HEAD)
paths_receipt() { # <file>
  printf '{"tree":"t","commit":"c","at":"now","verdict":"pass","base":"%s","ran":1,"rules":[{"name":"workflow-yaml: a workflow GitHub would refuse","scope":"","reads":"paths","read_paths":".github/workflows/ tools/ci/check-workflows.py"}]}\n' "$B0" > "$1"
}
# 10: the base moved tools/release, which this rule does not read -> REUSE
paths_receipt "$D/paths.json"
out=$(python3 "$DECIDE" --decide --repo "$D/repo" --receipt "$D/paths.json" --new-base "$B1" 2>&1); rc=$?
if [ "$rc" = "0" ] && printf '%s' "$out" | grep -q '^VERDICT=REUSE'; then
  pass "case 10: a delta outside the paths a rule reads is a REUSE, even though the rule is unscoped for running"
else
  fail "case 10: a delta outside the paths a rule reads is a REUSE" "exit $rc
$out"
fi
# 11: the base moved .github/workflows, which it does read -> RECHECK, naming the rule and the path
out=$(python3 "$DECIDE" --decide --repo "$D/repo" --receipt "$D/paths.json" --new-base "$B3" 2>&1); rc=$?
if [ "$rc" = "4" ] && printf '%s' "$out" | grep -q '^VERDICT=RECHECK.*workflow-yaml' && printf '%s' "$out" | grep -q '.github/workflows/'; then
  pass "case 11: a delta inside the paths it reads re-runs it, and names the path that met it"
else
  fail "case 11: a delta inside the paths it reads re-runs it" "exit $rc
$out"
fi
# 12: THE MECHANISM, REMOVED. A copy whose path test never matches must call case 11 a REUSE.
python3 - "$DECIDE" "$D/mutant-paths.py" <<'CUTP'
import sys
src = open(sys.argv[1]).read()
old = "            hits = scope_hits(read_paths, delta)"
assert src.count(old) == 1
open(sys.argv[2], "w").write(src.replace(old, "            hits = []"))
CUTP
out=$(python3 "$D/mutant-paths.py" --decide --repo "$D/repo" --receipt "$D/paths.json" --new-base "$B3" 2>&1); rc=$?
if [ "$rc" = "0" ] && printf '%s' "$out" | grep -q '^VERDICT=REUSE'; then
  pass "case 12: with the path test cut out, a delta inside the paths reads as a REUSE again - the test is what re-runs it"
else
  fail "case 12: with the path test cut out the delta inside reads as a REUSE again" "exit $rc
$out"
fi

# A SUITE THAT LOSES A CASE MUST NOT GO QUIETER. The count is written down so deleting a case is a failure
# rather than a smaller green.
if [ "$cases" -ne 21 ]; then
  echo "FAIL case count :: $cases case(s) ran and 21 are written down - a case was removed or never ran"
  fails=$((fails + 1))
fi
if [ "$fails" -ne 0 ]; then
  echo "gate-receipt-reuse: $fails case(s) failed, $cases ran"
  exit 1
fi
echo "PASS gate-receipt-reuse: $cases case(s) - a receipt is reused across the rebases it can answer for, re-checks the rules the base can reach, refuses when one of them fails, and cannot be talked into a skip"

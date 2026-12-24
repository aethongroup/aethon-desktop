#!/usr/bin/env bash
# pipe-status-attribution.test.sh - whose finding is it: the push's, or another lane's file the base moved?
#
# THE DEFECT. On 2026-12-24 the site lane's push touched four files and the gate refused it on pipe-status naming
# .github/workflows/redline-win-installer.yml:166 and :169 - lines that push never touched, written by another
# lane. The re-check after a rebase is scoped to the BASE DELTA, because those are the paths whose change can
# reach a rule; every rule that reports "lines this push touched" then read that same list and described another
# lane's file as this push's own. Two questions - which rules must re-run, and whose file is this finding in -
# were being answered by one variable.
#
# THE FIX THIS PROVES. The push's own paths travel beside the scope: PUSH_CHANGED_PATHS in, PUSH_CHANGED out, and
# a finding in a file the push does not touch is INHERITED by file, whatever line it is on.
#
# The cases:
#   1. another lane's workflow carries a finding, this push touches only its own file -> INHERITED, run passes.
#   2. the same finding when the push IS the one that touched that workflow -> NEW, run fails.
#   3. the same as 1 with the ownership check removed from the rule -> it goes back to NEW and fails, which is
#      how this file proves it can fail rather than only having been seen green.
#   4. both at once: the push's own workflow has its own finding and the other lane's file is in scope -> the
#      push's is NEW, the other lane's is INHERITED.
#
# Usage: bash tools/ci/pipe-status-attribution.test.sh
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
RUNNER="$ROOT/tools/ci/pre-push-consistency.sh"
RULE="$ROOT/tools/ci/pipe-status-changed.sh"
LINT="$ROOT/tools/ci/lint-pipe-status.py"
for f in "$RUNNER" "$RULE" "$LINT"; do
  [ -r "$f" ] || { echo "COULD-NOT-RUN: no $(basename "$f") at $f, so this fixture cannot check anything"; exit 3; }
done
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 here, and the lint under test is a python program"; exit 3; }

WORK=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir"; exit 3; }
trap 'rm -rf "$WORK"' EXIT
cases=0
fails=0
pass() { printf 'ok   %s\n' "$1"; cases=$((cases + 1)); }
fail() { printf 'FAIL %s\n' "$1"; printf '%s\n' "$2" | sed 's/^/     /'; fails=$((fails + 1)); cases=$((cases + 1)); }

BAD_WF='.github/workflows/other-lane.yml'
MINE_WF='.github/workflows/mine.yml'
LANE_OWN='tools/ci/lane-note.txt'

# A BAD PIPELINE, IN THE SHAPE lint-pipe-status.py reports: a workflow run block that sets -e and pipes a check
# into tee, so the step cannot fail.
bad_workflow() { # <path> <name>
  mkdir -p "$(dirname "$1")"
  # `- run: |` IS NOT A RUN BLOCK TO THE LINT. run_blocks matches `^\s*run:\s*\|\s*$`, so the step key has to
  # be on its own line; written as `- run: |` the block is invisible and the fixture would prove nothing while
  # looking green. Measured 2026-12-24 while building this file.
  printf 'name: %s\non: push\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n      - name: verify\n        run: |\n          set -e\n          ./verify --print-certs | tee /tmp/certs.txt\n' "$2" > "$1"
}

make_world() { # <dir>
  local d=$1
  git init -q --bare -b main "$d/remote.git" || return 1
  git clone -q "$d/remote.git" "$d/a" 2>/dev/null || return 1
  git -C "$d/a" config user.email fixture@example.invalid
  git -C "$d/a" config user.name fixture
  mkdir -p "$d/a/tools/ci" "$d/a/.github/workflows"
  cp "$RUNNER" "$d/a/tools/ci/pre-push-consistency.sh"
  cp "$RULE" "$d/a/tools/ci/pipe-status-changed.sh"
  cp "$LINT" "$d/a/tools/ci/lint-pipe-status.py"
  printf 'name: clean\non: push\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo clean\n' > "$d/a/.github/workflows/clean.yml"
  printf 'lane\n' > "$d/a/lane.txt"
  git -C "$d/a" add -A && git -C "$d/a" commit -qm 'base on main' || return 1
  git -C "$d/a" push -q origin HEAD:main || return 1
  git clone -q "$d/remote.git" "$d/b" 2>/dev/null || return 1
  git -C "$d/b" config user.email fixture@example.invalid
  git -C "$d/b" config user.name fixture
}

run_rule() { # <clone> <scope paths> <own paths> -> prints output, returns the runner's code
  ( cd "$1" && CHANGED_PATHS="$2" PUSH_CHANGED_PATHS="$3" bash tools/ci/pre-push-consistency.sh --changed --only pipe-status 2>&1 )
}

W="$WORK/attr"
make_world "$W" || { echo "FAIL: the world could not be made"; exit 1; }
# the lane's own change, nowhere near a workflow
mkdir -p "$W/b/tools/ci"
printf 'the lane note\n' > "$W/b/$LANE_OWN"
git -C "$W/b" add -A && git -C "$W/b" commit -qm "the lane's change"
BASE_BEFORE=$(git -C "$W/b" rev-parse HEAD)
# another lane lands a workflow with a finding
bad_workflow "$W/a/$BAD_WF" other
git -C "$W/a" add -A && git -C "$W/a" commit -qm 'another lane moves a workflow'
git -C "$W/a" push -q origin HEAD:main
# THE LANE REBASES ONTO IT, AS push.sh DOES, AND origin/main IS LEFT NAMING THE OLDER BASE. That second half is the
# state the site lane was in on 2026-12-24 and it is why the line-range diff reached another lane's commit at all:
# HEAD carries their commit, the ref the diff is taken against does not name it.
git -C "$W/b" fetch -q origin main
git -C "$W/b" rebase -q origin/main 2>/dev/null || { git -C "$W/b" rebase --abort 2>/dev/null; echo "FAIL: the lane could not be rebased onto the other lane's commit"; exit 1; }
git -C "$W/b" update-ref refs/remotes/origin/main "$BASE_BEFORE"

# CASE 1: the push touches only its own file; the finding is in another lane's workflow. The rule is run twice:
# once directly, because the runner keeps a passing rule's output to itself and the INHERITED line is the whole
# point of this case, and once through the runner, because a rule that explains itself and a runner that refuses
# are different claims.
LIST1=$(mktemp) && OWNF1=$(mktemp)
printf '%s\n' "$BAD_WF" > "$LIST1"
printf '%s\n' "$LANE_OWN" > "$OWNF1"
OUT1=$( cd "$W/b" && CHANGED="$LIST1" PUSH_CHANGED="$OWNF1" bash tools/ci/pipe-status-changed.sh 2>&1 ); rc1=$?
if [ "$rc1" = "0" ] && printf '%s' "$OUT1" | grep -q 'INHERITED  FAIL '"$BAD_WF"':'; then
  pass "case 1: a finding in another lane's file is INHERITED by file, and the rule passes"
else
  fail "case 1: a finding in another lane's file is INHERITED by file, and the rule passes" "exit $rc1
$OUT1"
fi
OUT1B=$(run_rule "$W/b" "$BAD_WF" "$LANE_OWN"); rc1b=$?
if [ "$rc1b" = "0" ]; then
  pass "case 1: and the runner passes the push on that rule's verdict"
else
  fail "case 1: and the runner passes the push on that rule's verdict" "exit $rc1b
$OUT1B"
fi
if printf '%s' "$OUT1" | grep -q 'NEW  .*other-lane'; then
  fail "case 1: and it is not also reported as this push's own" "$OUT1"
else
  pass "case 1: and it is not also reported as this push's own"
fi

# CASE 2: the push is the one that touched that workflow.
OUT2=$(run_rule "$W/b" "$BAD_WF" "$BAD_WF"); rc2=$?
if [ "$rc2" != "0" ] && printf '%s' "$OUT2" | grep -q 'NEW  .*other-lane'; then
  pass "case 2: the same finding is NEW when the push is the one that touched the file"
else
  fail "case 2: the same finding is NEW when the push is the one that touched the file" "exit $rc2
$OUT2"
fi

# CASE 3: THE SAME AS CASE 1 WITH THE OWNERSHIP CHECK REMOVED. If this passes, the fixture is measuring nothing.
cp "$W/b/tools/ci/pipe-status-changed.sh" "$W/rule-kept.sh"
sed 's/if own_has "\$file" && awk/if awk/' "$W/rule-kept.sh" > "$W/b/tools/ci/pipe-status-changed.sh"
if cmp -s "$W/rule-kept.sh" "$W/b/tools/ci/pipe-status-changed.sh"; then
  fail "case 3: the ownership check could be removed to prove this fixture can fail" "the check is not spelled 'if own_has \"\$file\" && awk' in pipe-status-changed.sh any more, so this case proved nothing"
else
  OUT3=$(run_rule "$W/b" "$BAD_WF" "$LANE_OWN"); rc3=$?
  if [ "$rc3" != "0" ]; then
    pass "case 3: with the ownership check removed the same run is refused, so the check is what makes case 1 pass"
  else
    fail "case 3: with the ownership check removed the same run is refused" "exit $rc3
$OUT3"
  fi
  cp "$W/rule-kept.sh" "$W/b/tools/ci/pipe-status-changed.sh"
fi

# CASE 4: BOTH AT ONCE. The push adds its own workflow with its own finding, and the other lane's file is in scope.
bad_workflow "$W/b/$MINE_WF" mine
git -C "$W/b" add -A && git -C "$W/b" commit -qm 'the lane adds a workflow with a finding'
OUT4=$(run_rule "$W/b" "$BAD_WF
$MINE_WF" "$LANE_OWN
$MINE_WF"); rc4=$?
if [ "$rc4" != "0" ] && printf '%s' "$OUT4" | grep -q 'NEW  .*mine.yml' && printf '%s' "$OUT4" | grep -q 'INHERITED  .*other-lane'; then
  pass "case 4: the push's own workflow is NEW and the other lane's stays INHERITED, in one run"
else
  fail "case 4: the push's own workflow is NEW and the other lane's stays INHERITED, in one run" "exit $rc4
$OUT4"
fi

if [ "$cases" -lt 6 ]; then
  echo "FAIL case count :: $cases case(s) ran and 6 are written down"
  fails=$((fails + 1))
fi
if [ "$fails" -gt 0 ]; then
  echo "pipe-status-attribution: $fails of $cases case(s) failed"
  exit 1
fi
echo "PASS pipe-status-attribution: $cases case(s) - a finding in another lane's file is inherited by file, the push's own file is still refused, and the ownership check is what makes the difference"

#!/usr/bin/env bash
# gate-baseline-identity.test.sh - an inherited red is inherited per failure, not per rule name.
#
# THE DEFECT. Measured 2026-12-24: a fixture was added to a tree whose rule-fixtures rule was already red on main,
# the new fixture failed, and gate-baseline.sh called it INHERITED and let the push continue. The receipt then said
# the tree had been measured. The cause was the key: the FAIL line carries the rule's DESCRIPTION, so its message
# hash is identical on every run of every tree, and "red on main and red the same way here" could never be false.
#
# WHAT THIS PROVES:
#   1. a rule red on main and red here on the same fixture is INHERITED and the push continues;
#   2. a rule red on main and red here on a fixture main never had is CHANGED RED and the push is refused;
#   3. a fixture path that does not exist at the baseline's commit cannot be inherited even if its words match;
#   4. a rule that prints no identity at all still compares by message, exactly as before;
#   5. with the identity comparison removed, case 2 goes back to being inherited - so the mechanism, not the
#      message, is what refuses.
#
# Usage: bash tools/ci/gate-baseline-identity.test.sh
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
BASE_SH="$HERE/gate-baseline.sh"
[ -r "$BASE_SH" ] || { echo "COULD-NOT-RUN: no gate-baseline.sh at $BASE_SH"; exit 3; }

WORK=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir"; exit 3; }
trap 'rm -rf "$WORK"' EXIT

cases=0
fails=0
pass() { printf 'ok   %s\n' "$1"; cases=$((cases + 1)); }
fail() { printf 'FAIL %s\n' "$1"; printf '%s\n' "$2" | sed 's/^/     /'; fails=$((fails + 1)); cases=$((cases + 1)); }

# A repository shaped like the real one: the gate script under tools/ci, a baseline beside it, and the fixture
# files themselves so that "does this path exist at the base commit" is a question with a real answer.
R="$WORK/repo"
mkdir -p "$R/tools/ci"
cp "$BASE_SH" "$R/tools/ci/gate-baseline.sh"
printf '{\n  "rule-fixtures": "build-lane",\n  "stamp-upstream": "build-lane"\n}\n' > "$R/tools/ci/gate-rule-owners.json"
git init -q -b main "$R" || { echo "COULD-NOT-RUN: git init failed"; exit 3; }
git -C "$R" config user.email fixture@example.invalid
git -C "$R" config user.name fixture
mkdir -p "$R/tools/ci"
printf '#!/usr/bin/env bash\nexit 0\n' > "$R/tools/ci/alpha.test.sh"
printf 'one\n' > "$R/tools/ci/README.md"
git -C "$R" add -A && git -C "$R" commit -qm 'base: alpha exists and is red on main'

# THE BASE RUN: rule-fixtures is red, and the only thing failing inside it is alpha.test.sh, case 2.
cat > "$WORK/base-gate.txt" <<'BASE'
PASS  build-id
FAIL  rule-fixtures: every rule's own test passes, and each one proves its rule refuses as well as passes
FAIL-AT  rule-fixtures  tools/ci/alpha.test.sh :: FAIL case 2: alpha refuses what it should refuse
      FAIL: tools/ci/alpha.test.sh
          FAIL case 2: alpha refuses what it should refuse
PASS  routes-current
BASE

( cd "$R" && bash tools/ci/gate-baseline.sh --record "$WORK/base-gate.txt" > "$WORK/record.out" 2>&1 ); rc=$?
if [ "$rc" = "0" ] && [ -r "$R/tools/ci/gate-baseline-main.json" ]; then
  pass "setup: the baseline records the red rule and the fixture it was red on"
else
  fail "setup: the baseline records the red rule and the fixture it was red on" "exit $rc
$(cat "$WORK/record.out")"
fi
# the baseline as recorded from the base run, kept because case 4 records a different one
cp "$R/tools/ci/gate-baseline-main.json" "$WORK/base-main.json"
if grep -q 'alpha.test.sh' "$R/tools/ci/gate-baseline-main.json"; then
  pass "setup: and the identity, not only the rule name, is in the file"
else
  fail "setup: and the identity is in the file" "$(cat "$R/tools/ci/gate-baseline-main.json")"
fi

# =====================================================================================================
# CASE 1: the same fixture fails the same way - inherited, and the push continues.
# =====================================================================================================
cat > "$WORK/head-same.txt" <<'SAME'
PASS  build-id
FAIL  rule-fixtures: every rule's own test passes, and each one proves its rule refuses as well as passes
FAIL-AT  rule-fixtures  tools/ci/alpha.test.sh :: FAIL case 2: alpha refuses what it should refuse
      FAIL: tools/ci/alpha.test.sh
          FAIL case 2: alpha refuses what it should refuse
PASS  routes-current
SAME
OUT=$(cd "$R" && bash tools/ci/gate-baseline.sh --compare "$WORK/head-same.txt" 2>&1); rc=$?
if [ "$rc" = "0" ] && printf '%s' "$OUT" | grep -q 'INHERITED RED: rule-fixtures'; then
  pass "case 1: the same failing fixture is inherited and the push continues"
else
  fail "case 1: the same failing fixture is inherited" "exit $rc
$OUT"
fi

# =====================================================================================================
# CASE 2: THE DEFECT. A second fixture, added by this change, fails under the same rule.
# =====================================================================================================
printf '#!/usr/bin/env bash\nexit 0\n' > "$R/tools/ci/beta.test.sh"
cat > "$WORK/head-new.txt" <<'NEW'
PASS  build-id
FAIL  rule-fixtures: every rule's own test passes, and each one proves its rule refuses as well as passes
FAIL-AT  rule-fixtures  tools/ci/alpha.test.sh :: FAIL case 2: alpha refuses what it should refuse;tools/ci/beta.test.sh :: FAIL case 1: beta refuses nothing
      FAIL: tools/ci/beta.test.sh
          FAIL case 1: beta refuses nothing
PASS  routes-current
NEW
OUT=$(cd "$R" && bash tools/ci/gate-baseline.sh --compare "$WORK/head-new.txt" 2>&1); rc=$?
if [ "$rc" = "1" ] && printf '%s' "$OUT" | grep -q 'CHANGED RED: rule-fixtures'; then
  pass "case 2: a new failing fixture under an already-red rule refuses the push"
else
  fail "case 2: a new failing fixture under an already-red rule refuses the push" "exit $rc
$OUT"
fi
if printf '%s' "$OUT" | grep -q 'beta.test.sh'; then
  pass "case 2: and it names the fixture this change added"
else
  fail "case 2: and it names the fixture this change added" "$OUT"
fi
if printf '%s' "$OUT" | grep -q 'INHERITED RED: rule-fixtures'; then
  fail "case 2: and does not also call the rule inherited" "$OUT"
else
  pass "case 2: and does not also call the rule inherited"
fi

# =====================================================================================================
# CASE 3: a path that did not exist at the baseline's commit cannot be inherited, even when its words match.
# The identity here is the one the baseline recorded for alpha, but under a path the base commit never carried -
# so the words alone would match and only the path check can refuse it.
# =====================================================================================================
cat > "$WORK/head-ghost.txt" <<'GHOST'
PASS  build-id
FAIL  rule-fixtures: every rule's own test passes, and each one proves its rule refuses as well as passes
FAIL-AT  rule-fixtures  tools/ci/gamma.test.sh :: FAIL case 2: alpha refuses what it should refuse
      FAIL: tools/ci/gamma.test.sh
          FAIL case 2: alpha refuses what it should refuse
PASS  routes-current
GHOST
OUT=$(cd "$R" && bash tools/ci/gate-baseline.sh --compare "$WORK/head-ghost.txt" 2>&1); rc=$?
if [ "$rc" = "1" ] && printf '%s' "$OUT" | grep -q 'does not exist at the baseline'; then
  pass "case 3: a failing path absent from the baseline commit refuses the push"
else
  fail "case 3: a failing path absent from the baseline commit refuses the push" "exit $rc
$OUT"
fi

# =====================================================================================================
# CASE 4: a rule that prints no identity still compares by message, so nothing that worked before is lost.
# =====================================================================================================
cat > "$WORK/base-noid.txt" <<'B2'
FAIL  stamp-upstream: the probe measures what it says it measures
PASS  build-id
B2
cat > "$WORK/head-noid.txt" <<'H2'
FAIL  stamp-upstream: the probe measures what it says it measures
PASS  build-id
H2
( cd "$R" && bash tools/ci/gate-baseline.sh --record "$WORK/base-noid.txt" > "$WORK/record2.out" 2>&1 )
OUT=$(cd "$R" && bash tools/ci/gate-baseline.sh --compare "$WORK/head-noid.txt" 2>&1); rc=$?
if [ "$rc" = "0" ] && printf '%s' "$OUT" | grep -q 'INHERITED RED: stamp-upstream'; then
  pass "case 4: a rule with no identity is still inherited by its message"
else
  fail "case 4: a rule with no identity is still inherited by its message" "exit $rc
$OUT"
fi

# =====================================================================================================
# CASE 5: THE MECHANISM, REMOVED. A copy with the identity comparison cut out must call case 2 inherited again.
# Without this, case 2 could be passing for a reason that has nothing to do with the fix.
# =====================================================================================================
MUT="$WORK/mutant"
mkdir -p "$MUT/tools/ci"
cp "$WORK/base-main.json" "$MUT/tools/ci/gate-baseline-main.json"
cp "$R/tools/ci/gate-rule-owners.json" "$MUT/tools/ci/gate-rule-owners.json"
python3 - "$BASE_SH" "$MUT/tools/ci/gate-baseline.sh" <<'CUT'
import sys
src = open(sys.argv[1]).read()
# the identity branch, from its first line to the fall-through: replaced by a plain message comparison
start = src.index("    if idents and known is not None:")
end = src.index("\n    if h in hashes:", start)
open(sys.argv[2], "w").write(src[:start] + src[end:])
CUT
chmod +x "$MUT/tools/ci/gate-baseline.sh"
OUT=$(cd "$MUT" && bash tools/ci/gate-baseline.sh --compare "$WORK/head-new.txt" 2>&1); rc=$?
if [ "$rc" = "0" ] && printf '%s' "$OUT" | grep -q 'INHERITED RED: rule-fixtures'; then
  pass "case 5: with the identity comparison cut out, the new fixture is inherited again - the comparison is what refuses"
else
  fail "case 5: with the identity comparison cut out the new fixture is inherited again" "exit $rc
$OUT"
fi

if [ "$cases" -ne 9 ]; then
  echo "FAIL case count :: $cases case(s) ran and 9 are written down - a case was removed or never ran"
  fails=$((fails + 1))
fi

if [ "$fails" -gt 0 ]; then
  echo "push-gate-baseline-identity: $fails of $cases case(s) failed"
  exit 1
fi
echo "PASS push-gate-baseline-identity: $cases case(s) - a red is inherited per fixture and per case, a fixture the base never had refuses the push, and the comparison is what refuses"

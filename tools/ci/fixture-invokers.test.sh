#!/usr/bin/env bash
# fixture-invokers.test.sh - a fixture nobody runs is decoration, and the check that says so must itself refuse.
#
# THE DEFECT. tools/release/tests/stamp-upstream-probe.sh proved the git facts the stamper's "does the remote hold
# this commit" guard rests on. Nothing invoked it. On 2026-12-24 that guard grew a second way to be defeated and
# the proof sat unread for nine days. tools/ci/README.md already said a script with no invoker belongs in its
# run-by-hand list; nothing checked, so the sentence was a wish.
#
# WHAT THIS PROVES:
#   1. a fixture nothing runs is refused BY NAME, with both ways to fix it;
#   2. a fixture a runner script names is accepted, and the runner is named back;
#   3. a fixture declared run-by-hand WITH a reason is accepted, and the reason is printed;
#   4. a declaration with no reason is refused - a declaration without a reason is a note to nobody;
#   5. a stale declaration (the file is gone) is refused;
#   6. a contradicted declaration (something invokes it after all) is refused;
#   7. a glob in collected_by accounts for what it collects, and an EMPTY collected_by means nothing is collected -
#      the first version read the empty list as falsy, took the defaults, and reported a tree that invokes nothing
#      as a tree that invokes everything;
#   8. with the name scan removed, case 2 goes back to being refused - so the scan, not the declaration, is what
#      accounts for it.
#
# Usage: bash tools/ci/fixture-invokers.test.sh
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
SUBJECT="$HERE/fixture-invokers.py"
[ -r "$SUBJECT" ] || { echo "COULD-NOT-RUN: no fixture-invokers.py at $SUBJECT"; exit 3; }

WORK=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir"; exit 3; }
trap 'rm -rf "$WORK"' EXIT

cases=0
fails=0
pass() { printf 'ok   %s\n' "$1"; cases=$((cases + 1)); }
fail() { printf 'FAIL %s\n' "$1"; printf '%s\n' "$2" | sed 's/^/     /'; fails=$((fails + 1)); cases=$((cases + 1)); }

# A tree the checker can read: git is what tells it which files are tracked, and a plain walk is the fallback.
tree() { # <dir>
  local d=$1
  rm -rf "$d"; mkdir -p "$d/tools/ci" "$d/tools/release"
  cp "$SUBJECT" "$d/tools/ci/fixture-invokers.py"
  git init -q -b main "$d" || return 1
  git -C "$d" config user.email fixture@example.invalid
  git -C "$d" config user.name fixture
  printf '#!/usr/bin/env bash\nexit 0\n' > "$d/tools/ci/alpha.test.sh"
  printf '#!/usr/bin/env bash\nexit 0\n' > "$d/tools/release/beta-probe.sh"
  printf 'one\n' > "$d/tools/ci/README.md"
}
commit() { git -C "$1" add -A && git -C "$1" commit -qm fixture; }
declare_hand() { # <dir> <json>
  printf '%s\n' "$2" > "$1/tools/ci/fixture-invokers.json"
}
run() { ( cd "$1" && python3 tools/ci/fixture-invokers.py --root . 2>&1 ); }

# =====================================================================================================
# CASE 1: nothing runs beta-probe.sh and nobody has said a person should.
# =====================================================================================================
D="$WORK/c1"
tree "$D"
declare_hand "$D" '{"collected_by":["tools/ci/*.test.sh"],"run_by_hand":{}}'
commit "$D"
OUT=$(run "$D"); rc=$?
if [ "$rc" = "1" ] && printf '%s' "$OUT" | grep -q '^  tools/release/beta-probe.sh$'; then
  pass "case 1: a fixture nothing runs is refused by name"
else
  fail "case 1: a fixture nothing runs is refused by name" "exit $rc
$OUT"
fi
if printf '%s' "$OUT" | grep -q 'add it to tools/ci/fixture-invokers.json'; then
  pass "case 1: and the refusal says both ways to fix it"
else
  fail "case 1: and the refusal says both ways to fix it" "$OUT"
fi
if printf '%s' "$OUT" | grep -q 'alpha.test.sh'; then
  fail "case 1: and a fixture the glob collects is not refused" "$OUT"
else
  pass "case 1: and a fixture the glob collects is not refused"
fi

# =====================================================================================================
# CASE 2: a runner script names it, so something runs it.
# =====================================================================================================
D="$WORK/c2"
tree "$D"
declare_hand "$D" '{"collected_by":["tools/ci/*.test.sh"],"run_by_hand":{}}'
printf '#!/usr/bin/env bash\nbash tools/release/beta-probe.sh\n' > "$D/tools/release/probes.sh"
commit "$D"
OUT=$(run "$D"); rc=$?
if [ "$rc" = "0" ] && printf '%s' "$OUT" | grep -q 'named by something else in the tree'; then
  pass "case 2: a fixture a runner names is accounted for"
else
  fail "case 2: a fixture a runner names is accounted for" "exit $rc
$OUT"
fi
if printf '%s' "$OUT" | grep -q 'beta-probe.sh'; then
  fail "case 2: and it is not printed as run by hand" "$OUT"
else
  pass "case 2: and it is not printed as run by hand"
fi

# =====================================================================================================
# CASE 3: declared run-by-hand, with the reason a person would reach for it.
# =====================================================================================================
D="$WORK/c3"
tree "$D"
declare_hand "$D" '{"collected_by":["tools/ci/*.test.sh"],"run_by_hand":{"tools/release/beta-probe.sh":"run it after changing what the probe reads"}}'
commit "$D"
OUT=$(run "$D"); rc=$?
if [ "$rc" = "0" ] && printf '%s' "$OUT" | grep -q 'run by hand: tools/release/beta-probe.sh - run it after changing what the probe reads'; then
  pass "case 3: a declared fixture is accepted and its reason is printed back"
else
  fail "case 3: a declared fixture is accepted and its reason is printed back" "exit $rc
$OUT"
fi

# =====================================================================================================
# CASE 4: a declaration with no reason is a note to nobody.
# =====================================================================================================
D="$WORK/c4"
tree "$D"
declare_hand "$D" '{"collected_by":["tools/ci/*.test.sh"],"run_by_hand":{"tools/release/beta-probe.sh":"   "}}'
commit "$D"
OUT=$(run "$D"); rc=$?
if [ "$rc" = "1" ] && printf '%s' "$OUT" | grep -q 'with no reason'; then
  pass "case 4: a declaration with no reason is refused"
else
  fail "case 4: a declaration with no reason is refused" "exit $rc
$OUT"
fi

# =====================================================================================================
# CASE 5 and 6: a declaration that has gone stale, and one that has become false.
# =====================================================================================================
D="$WORK/c5"
tree "$D"
declare_hand "$D" '{"collected_by":["tools/ci/*.test.sh"],"run_by_hand":{"tools/release/gone-probe.sh":"run it after changing the thing it proves"}}'
commit "$D"
OUT=$(run "$D"); rc=$?
if [ "$rc" = "1" ] && printf '%s' "$OUT" | grep -q 'no longer in the tree'; then
  pass "case 5: a declaration for a file that is gone is refused"
else
  fail "case 5: a declaration for a file that is gone is refused" "exit $rc
$OUT"
fi

D="$WORK/c6"
tree "$D"
declare_hand "$D" '{"collected_by":["tools/ci/*.test.sh"],"run_by_hand":{"tools/ci/alpha.test.sh":"nobody runs this"}}'
commit "$D"
OUT=$(run "$D"); rc=$?
if [ "$rc" = "1" ] && printf '%s' "$OUT" | grep -q 'something invokes it after all'; then
  pass "case 6: a declaration for a file the glob collects is refused as contradicted"
else
  fail "case 6: a declaration for a file the glob collects is refused as contradicted" "exit $rc
$OUT"
fi

# =====================================================================================================
# CASE 7: an empty collected_by means nothing is collected. Reading it as falsy took the defaults, and the first
# version then reported a tree that invokes nothing as a tree that invokes everything.
# =====================================================================================================
D="$WORK/c7"
tree "$D"
declare_hand "$D" '{"collected_by":[],"run_by_hand":{}}'
commit "$D"
OUT=$(run "$D"); rc=$?
if [ "$rc" = "1" ] && printf '%s' "$OUT" | grep -q 'alpha.test.sh' && printf '%s' "$OUT" | grep -q 'beta-probe.sh'; then
  pass "case 7: an empty collected_by collects nothing, so both fixtures are refused"
else
  fail "case 7: an empty collected_by collects nothing" "exit $rc
$OUT"
fi

# =====================================================================================================
# CASE 8: THE MECHANISM, REMOVED. A copy with the name scan cut out must refuse case 2's fixture again.
# =====================================================================================================
D="$WORK/c8"
tree "$D"
declare_hand "$D" '{"collected_by":["tools/ci/*.test.sh"],"run_by_hand":{}}'
printf '#!/usr/bin/env bash\nbash tools/release/beta-probe.sh\n' > "$D/tools/release/probes.sh"
commit "$D"
python3 - "$SUBJECT" "$D/tools/ci/fixture-invokers.py" <<'CUT'
import sys
src = open(sys.argv[1]).read()
start = src.index("        where = text_cache.get(base) or []")
end = src.index("        if f in run_by_hand:", start)
# the scan is replaced by "nothing names anything", which is the world before the check existed
open(sys.argv[2], "w").write(src[:start] + "        where = []\n" + src[end:])
CUT
OUT=$(run "$D"); rc=$?
if [ "$rc" = "1" ] && printf '%s' "$OUT" | grep -q '^  tools/release/beta-probe.sh$'; then
  pass "case 8: with the name scan cut out, a fixture a runner names is refused again - the scan is what accounts for it"
else
  fail "case 8: with the name scan cut out the fixture is refused again" "exit $rc
$OUT"
fi

if [ "$cases" -ne 11 ]; then
  echo "FAIL case count :: $cases case(s) ran and 11 are written down - a case was removed or never ran"
  fails=$((fails + 1))
fi

if [ "$fails" -gt 0 ]; then
  echo "fixture-invokers: $fails of $cases case(s) failed"
  exit 1
fi
echo "PASS fixture-invokers: $cases case(s) - a fixture nothing runs is refused by name, a declaration has to carry a reason and stay true, an empty glob list collects nothing, and the scan is what accounts for a fixture a runner names"

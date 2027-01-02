#!/usr/bin/env bash
# The rule that refuses a mapping under a step's `with:`, proved against the two files that broke on 2027-01-02.
#
# BOTH HALVES. A rule that only ever refuses can pass by refusing everything, so this requires the two real broken files
# to be refused BY NAME (slug with-mapping, via expect-refusal.sh) and the two files as they are now to be accepted. The
# fixtures are the real files at the commits that broke, not a shape invented to match the rule.
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 3
FIX=tools/ci/fixtures/with-mapping-under-with
cases=0; bad=0

run() { # <name> <want rc> <must say> <command...>
  local name="$1" want="$2" text="$3"; shift 3
  cases=$((cases+1))
  local out rc=0
  out=$("$@" 2>&1) || rc=$?
  if [ "$rc" -ne "$want" ]; then echo "FAIL: $name exited $rc, wanted $want - $(printf '%s' "$out" | head -2)"; bad=$((bad+1)); return; fi
  case "$out" in
    *"$text"*) echo "PASS: $name" ;;
    *) echo "FAIL: $name exited $want but did not say '$text' - $(printf '%s' "$out" | head -2)"; bad=$((bad+1)) ;;
  esac
}

for f in "$FIX"/majlis-android-2027-01-02.yml "$FIX"/alhayat-room-published-frames-2027-01-02.yml; do
  [ -f "$f" ] || { echo "COULD-NOT-RUN: $f is not in the tree, so this rule has no real evidence to refuse"; exit 3; }
  run "$(basename "$f") is refused by the with-mapping rule" 0 "with-mapping" \
    bash tools/ci/expect-refusal.sh with-mapping "a mapping under a step's with:" -- python3 tools/ci/check-workflows.py "$f"
done

# THE OTHER HALF: the same two workflows as they stand now must pass. If the rule refused them too it would prove nothing
# about the fix, only that it refuses.
for f in .github/workflows/majlis-android.yml .github/workflows/alhayat-room-android-published-frames.yml; do
  run "$(basename "$f") as fixed is accepted" 0 "ok   $f" python3 tools/ci/check-workflows.py "$f"
done

echo "check-workflows with-mapping: $((cases-bad)) of $cases passed"
[ "$bad" -eq 0 ] || exit 1

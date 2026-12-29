#!/usr/bin/env bash
# red-lines-with-provenance.test.sh - the fixture the rule needs before it is trusted.
#
# Case 1 is the one that matters: a self-test's expected refusal, quoted from a log, must not read as a
# finding. That is the defect measured on 2026-12-30, where a sweep quoted lint-gate-exit-unadopted.py's
# planted "FAIL: a.yml | the trapped step..." line as a disagreement in a tree that was clean.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
pass=0; fail=0
ok() { echo "  ok   - $1"; pass=$((pass+1)); }
no() { echo "  FAIL - $1"; fail=$((fail+1)); }

log="$work/run.log"
cat > "$log" <<'LOG'
2026-12-30T23:36:10.000Z ##[group]Run python3 tools/ci/lint-gate-exit-unadopted.py --self-test
2026-12-30T23:36:10.100Z FAIL: a.yml | the trapped step: bypasses gate-exit.sh and is not on the list - the record does not describe the tree
2026-12-30T23:36:10.200Z SELF-TEST PASS: a listed step that still bypasses passes
2026-12-30T23:36:10.300Z ##[endgroup]
2026-12-30T23:36:11.000Z ##[group]Run python3 tools/ci/lint-real-thing.py
2026-12-30T23:36:11.100Z FAIL: docs/real.md | a real finding a reader must act on
2026-12-30T23:36:11.200Z ##[endgroup]
2026-12-30T23:36:12.000Z COULD-NOT-RUN: a line with no group above it
LOG

echo "1. a self-test's expected refusal is labelled, not reported as a finding"
out=$(bash "$here/red-lines-with-provenance.sh" "$log" --name a.yml)
case "$out" in
  *"self-test, an expected refusal and not a finding"*) ok "the a.yml line is attributed to the self-test command" ;;
  *) no "the a.yml line was not attributed to the self-test: $out" ;;
esac

echo "2. a real finding names the command that produced it"
out=$(bash "$here/red-lines-with-provenance.sh" "$log" --name docs/real.md)
case "$out" in
  *"lint-real-thing.py"*"a real finding"*) ok "the finding carries its command" ;;
  *) no "the finding did not carry its command: $out" ;;
esac

echo "3. a line the log cannot place says its provenance is unmeasured"
out=$(bash "$here/red-lines-with-provenance.sh" "$log" --name "no group above")
case "$out" in
  *"provenance unmeasured"*) ok "an unplaceable line says so" ;;
  *) no "an unplaceable line was given a provenance it does not have: $out" ;;
esac

echo "4. a name that appears only in a self-test is never printed as a finding"
out=$(bash "$here/red-lines-with-provenance.sh" "$log" --name a.yml)
case "$out" in
  *"[python3 tools/ci/lint-real-thing.py]"*) no "a self-test name picked up a real command's line: $out" ;;
  *) ok "the self-test name stays with its own command" ;;
esac

echo "5. an unreadable log is could-not-run, not silence"
out=$(bash "$here/red-lines-with-provenance.sh" "$work/there-is-no-log" 2>&1); rc=$?
case "$out" in *COULD-NOT-RUN*) ;; *) rc=99 ;; esac
[ "$rc" = 3 ] && ok "exit 3 with a named reason" || no "exit $rc, output: $out"

echo "6. the receipt uses this, not a naked grep of the log"
wf="$here/../../.github/workflows/gate-red-reaches-a-person.yml"
if grep -q 'tools/ci/red-lines-with-provenance.sh' "$wf" \
   && ! grep -q "grep -aF \"\$f\" /tmp/failed.log" "$wf"; then
  ok "the receipt attributes its lines"
else
  no "the receipt still greps the log without provenance"
fi

echo
echo "red-lines-with-provenance: $pass passed, $fail failed"
[ "$fail" = 0 ]

#!/usr/bin/env bash
# gate-step.test.sh - the fixture the wrapper needs before every sweep step goes through it.
#
# The case that matters is 2: a body that exits 1 must produce exactly one ::error carrying the body's own last
# sentence and the step's own name, and must still exit 1. Measured 2026-12-30: 31 of 33 failing jobs in the
# hygiene full run carried no annotation but the runner's exit-code line, so the page could not tell a lint
# that fired from an instrument that could not run.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
pass=0; fail=0
ok() { echo "  ok   - $1"; pass=$((pass+1)); }
no() { echo "  FAIL - $1"; fail=$((fail+1)); }

echo "1. a body that passes is passed through and annotates nothing"
out=$(bash "$here/gate-step.sh" "a passing step" bash -c 'echo "all good"; exit 0' 2>&1); rc=$?
[ "$rc" = 0 ] && printf '%s' "$out" | grep -q 'all good' && ! printf '%s' "$out" | grep -q '::error' \
  && ok "exit 0, output kept, no annotation" || no "rc=$rc out=$out"

echo "2. a body that fails annotates its own last sentence, under its own name, and keeps its exit"
out=$(bash "$here/gate-step.sh" "No workflow file carries the same key twice" bash -c 'echo "line one"; echo "FAIL: two files carry the same key"; exit 1' 2>&1); rc=$?
case "$out" in
  *'::error title=No workflow file carries the same key twice::FAIL: two files carry the same key'*)
    [ "$rc" = 1 ] && ok "one annotation, the body's sentence, exit 1 kept" || no "rc=$rc" ;;
  *) no "the annotation is not the shape the run page needs: $out" ;;
esac

echo "3. exactly one annotation, however much the body printed"
n=$(bash "$here/gate-step.sh" "a noisy step" bash -c 'for i in 1 2 3 4 5; do echo "FAIL: line $i"; done; exit 1' 2>&1 | grep -c '::error')
[ "$n" = 1 ] && ok "one annotation for five FAIL lines" || no "$n annotation(s)"

echo "4. exit 3 keeps the fleet's meaning and says could not run"
out=$(bash "$here/gate-step.sh" "a step that could not look" bash -c 'echo "COULD-NOT-RUN: no adb on this machine"; exit 3' 2>&1); rc=$?
case "$out" in
  *'::error title=a step that could not look - could not run::COULD-NOT-RUN: no adb on this machine'*)
    [ "$rc" = 3 ] && ok "exit 3 is titled could not run and passed through" || no "rc=$rc" ;;
  *) no "exit 3 was not annotated as could-not-run: $out" ;;
esac

echo "5. a body with its own heredoc is not rewritten"
out=$(printf 'set -e\ncat <<PY\ninside\nPY\necho "FAIL: the heredoc body survived"\nexit 1\n' \
  | bash "$here/gate-step.sh" "a body with a heredoc" 2>&1); rc=$?
case "$out" in
  *inside*survived*) [ "$rc" = 1 ] && ok "the body ran as written" || no "rc=$rc" ;;
  *) no "the body was not passed through intact: $out" ;;
esac

echo "6. a body that prints nothing still says something on the page"
out=$(bash "$here/gate-step.sh" "a silent step" bash -c 'exit 1' 2>&1)
case "$out" in
  *'::error title=a silent step::'*) ok "a silent red names itself rather than leaving a blank" ;;
  *) no "a silent red produced no annotation: $out" ;;
esac

echo "7. the sweep's steps go through this wrapper"
if python3 "$here/lint-sweep-steps-annotate.py" >/dev/null 2>&1; then
  ok "lint-sweep-steps-annotate passes on the tree"
else
  no "a sweep step still goes red without an annotation"
fi

echo
echo "gate-step: $pass passed, $fail failed"
[ "$fail" = 0 ]

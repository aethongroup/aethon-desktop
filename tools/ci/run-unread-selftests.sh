#!/usr/bin/env bash
# Run the self-tests nothing runs, and say what each one's exit means.
#
# tools/ci/selftest-suites.py counts the scripts that expose --self-test and are called by no workflow: 111 on
# 2026-12-16. A count is not work. This runs them, from the list that file records, so the number falls because
# a test ran rather than because somebody moved a number.
#
# Every script is in one of three states here, and the difference is the whole point:
#
#   run      this runs it. Exit 0 is a pass, exit 1 is a real failure and fails this run, exit 3 is
#            COULD-NOT-RUN - a fact about this machine (no device, no network, an input the caller supplies)
#            and not a verdict about the script. A 3 fails this run too, because a self-test that could not
#            run has not measured anything and this run exists to measure.
#   skip     declared in tools/ci/selftest-suites.json with the reason: a device, an emulator, the network, a
#            credential, an input only a dispatch supplies. A skip with no reason is not a skip, it is the
#            silence this file exists to end.
#   absent   the record names a script the tree no longer has. That is a finding, not a quiet pass.
#
# usage: bash tools/ci/run-unread-selftests.sh [--list] [--timeout N]
# exit: 0 every runnable script passed, 1 at least one failed or could not run, 3 the record could not be read
set -uo pipefail

ROOT=$(cd "$(dirname "$0")/../.." && pwd)
RECORD="$ROOT/tools/ci/selftest-suites.json"
TIMEOUT=120
LIST=0
while [ $# -gt 0 ]; do
  case "$1" in
    --list) LIST=1; shift ;;
    --timeout) TIMEOUT=${2:-120}; shift 2 ;;
    *) echo "COULD-NOT-RUN: $1 is not an argument this reads"; exit 3 ;;
  esac
done

command -v python3 >/dev/null || { echo "COULD-NOT-RUN: python3 is not on PATH, so the record cannot be read"; exit 3; }
[ -f "$RECORD" ] || { echo "COULD-NOT-RUN: $RECORD is not there, so which scripts to run is unknown"; exit 3; }

# The list and the reasons, read from the record that selftest-suites.py writes. One reader of one file.
MAP=$(python3 - "$RECORD" <<'PY'
import json, sys
rec = json.load(open(sys.argv[1], encoding='utf-8'))
skip = rec.get('unread_skip') or {}
for path in rec.get('unread_named') or []:
    print('run\t%s' % path)
for path, why in sorted(skip.items()):
    print('skip\t%s\t%s' % (path, why))
PY
) || { echo "COULD-NOT-RUN: the record could not be parsed"; exit 3; }

if [ "$LIST" = 1 ]; then printf '%s\n' "$MAP"; exit 0; fi

run_one() { # <path>
  case "$1" in
    *.mjs|*.js) timeout "$TIMEOUT" node "$ROOT/$1" --self-test ;;
    *.py) timeout "$TIMEOUT" python3 "$ROOT/$1" --self-test ;;
    *.sh) timeout "$TIMEOUT" bash "$ROOT/$1" --self-test ;;
    *) return 3 ;;
  esac
}

n=0; failed=0; couldnot=0; skipped=0; absent=0
while IFS=$'\t' read -r kind path why; do
  [ -n "${path:-}" ] || continue
  if [ "$kind" = skip ]; then
    skipped=$((skipped + 1))
    echo "SKIP  $path - $why"
    continue
  fi
  if [ ! -f "$ROOT/$path" ]; then
    absent=$((absent + 1))
    echo "FAIL  $path is named in the record and is not in the tree"
    continue
  fi
  n=$((n + 1))
  out=$(run_one "$path" 2>&1) && rc=0 || rc=$?
  case "$rc" in
    0) echo "PASS  $path" ;;
    3) couldnot=$((couldnot + 1))
       echo "COULD-NOT-RUN  $path"
       printf '%s\n' "$out" | tail -3 | sed 's/^/      /' ;;
    *) failed=$((failed + 1))
       echo "FAIL  $path (exit $rc)"
       printf '%s\n' "$out" | grep -E 'FAIL|SELF-TEST FAIL|selftest failed|WRONG' | head -3 | sed 's/^/      /' ;;
  esac
done <<< "$MAP"

echo
echo "unread self-tests: ran $n, $((n - failed - couldnot)) passed, $failed failed, $couldnot could not run, $skipped skipped with a reason, $absent named and absent"
if [ "$absent" -gt 0 ]; then
  echo "FAIL: $absent script(s) named in the record are not in the tree, so the list overstates what exists"
  exit 1
fi
if [ "$failed" -gt 0 ] || [ "$couldnot" -gt 0 ]; then
  echo "FAIL: $failed self-test(s) failed and $couldnot could not run. A failure is the script's; a could-not-run is this machine's and is named with its output above, because a test that did not run has not measured anything."
  exit 1
fi
echo "PASS: every self-test nothing else runs was run here, and each one passed"
exit 0

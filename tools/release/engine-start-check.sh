#!/usr/bin/env bash
# Did the linux package start the engine its caller named?
#
# Three endings, because the log can be absent as well as wrong. A missing log means this check observed nothing -
# the open-check that writes it may have stopped before the app was started - and that is could-not-run, not a
# verdict on the engine. A log that says "engine: none configured" when the caller named one, or one that never
# says it is listening, is a failure.
#
# It lives here rather than inline in the workflow so its cases can be run: a step that has never been seen to take
# each of its three branches is a step whose could-not-run may be a failure wearing the wrong exit code.
#
# usage: engine-start-check.sh <log> [--self-test]
# exit: 0 started, 1 did not, 3 nothing was observed
set -uo pipefail

check() { # <log>
  local log=$1
  if [ ! -s "$log" ]; then
    echo "COULD-NOT-RUN: there is no startup log at $log, so whether this package started an engine was not measured - the open-check that writes it may have stopped before the app was started"
    return 3
  fi
  if grep -q 'engine: none configured' "$log"; then
    echo "FAIL: this product names an engine, and the package that was built says none was configured"
    return 1
  fi
  if ! grep -q 'engine: listening on' "$log"; then
    echo "FAIL: the package names an engine and its own log never says it started one"
    return 1
  fi
  echo "PASS: the package named an engine and its own log says it is listening"
  return 0
}

if [ "${1:-}" = "--self-test" ]; then
  T=$(mktemp -d); bad=0
  printf 'engine: listening on 127.0.0.1:8787\n' > "$T/ok.log"
  printf 'engine: none configured\n' > "$T/none.log"
  printf 'starting\nready\n' > "$T/silent.log"
  : > "$T/empty.log"
  case_it() { # <want> <label> <log>
    local want=$1 label=$2 log=$3 got out
    out=$(check "$log" 2>&1); got=$?
    if [ "$got" = "$want" ]; then echo "PASS self-test: $label exits $want"
    else echo "SELF-TEST FAIL: $label wanted exit $want, got $got; said: $out"; bad=1; fi
  }
  case_it 0 "a log that says it is listening" "$T/ok.log"
  case_it 1 "a log that says no engine was configured" "$T/none.log"
  case_it 1 "a log that never says it is listening" "$T/silent.log"
  case_it 3 "a log that is empty" "$T/empty.log"
  case_it 3 "a log that is not there" "$T/gone.log"
  # The 3 must be distinguishable from the 1 in the sentence as well as the code, or a reader sees "could not
  # measure" and "did not start" as the same line.
  # Captured, then grepped: under pipefail a pipeline whose last stage is grep -q reports the check's exit, not
  # the match, so both assertions would have fired on a passing case - the same trap this file's sibling hit.
  gone=$(check "$T/gone.log" 2>&1 || true)
  printf '%s' "$gone" | grep -q '^COULD-NOT-RUN' || { echo "SELF-TEST FAIL: the missing-log case does not open with COULD-NOT-RUN"; bad=1; }
  none=$(check "$T/none.log" 2>&1 || true)
  printf '%s' "$none" | grep -q '^FAIL' || { echo "SELF-TEST FAIL: the none-configured case does not open with FAIL"; bad=1; }
  rm -rf "$T"
  [ "$bad" = 0 ] && { echo "engine-start-check: 5 cases and 2 sentences"; exit 0; }
  exit 1
fi

check "${1:?usage: engine-start-check.sh <log> [--self-test]}"

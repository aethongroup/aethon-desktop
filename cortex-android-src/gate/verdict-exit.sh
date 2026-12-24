#!/usr/bin/env bash
# Contract 16: every check prints PASS, FAIL or NOT MEASURED, and NOT MEASURED fails the run the same way FAIL
# does. A gate that could not get its evidence has not answered the question.
#
# Why this is a file and not three lines copied into each gate script. The three lines were copied into
# perms.sh and fullscreen.sh, so a change to one left the other behind, and neither could be run without a
# device - which is why neither had a fixture. Here the block is one function that a fixture can call.
#
# verdict_exit reads the caller's FAILS and UNMEASURED counters, prints the RESULT line and returns the run's
# status: 1 if anything failed OR anything was not measured, 0 only if every check answered.
verdict_exit() {
  local fails=${FAILS:-0} unmeasured=${UNMEASURED:-0}
  if [ "$fails" -gt 0 ]; then
    echo "RESULT: $fails check(s) failed"
    return 1
  fi
  if [ "$unmeasured" -gt 0 ]; then
    echo "RESULT: NOT MEASURED - $unmeasured check(s) could not get their evidence"
    return 1
  fi
  echo "RESULT: all checks passed"
  return 0
}

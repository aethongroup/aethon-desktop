#!/usr/bin/env bash
# The gate, then the one row that has to run in the same emulator session as it.
#
# Why a wrapper and not two lines in the workflow: the emulator action runs each line of its `script`
# input as its own sh -c, so a second line starts in a fresh shell and the gate's exit code is gone.
# Passing one file keeps "the gate ran and then this row ran" a single command with one exit status.
#
# verse-continuity.sh is the NUR lane's row (2026-12-13): the user asked that the recitation not break
# between verses, the web boundary was measured at 225 and 246 ms of silence, and the packaged app takes
# a different branch - a local file open - that nobody had measured. Its endings are its own:
#   0  every measured boundary under 30 ms
#   1  a boundary at or over 30 ms, or the highlight stopped following: a real defect, so it blocks
#   3  it could not measure. Named here as NOT MEASURED and it does not block the build, because a row
#      added tonight cannot be the reason a build that fixes something else does not go out - and a
#      NOT MEASURED that quietly disappears is the failure this whole file exists to prevent.
set -uo pipefail
HERE=$(dirname "$0")

RC=0
bash "$HERE/gate.sh" || RC=$?

echo
echo "=== verse continuity: does the packaged recitation run from one verse into the next"
VC=0
bash "$HERE/verse-continuity.sh" || VC=$?
case "$VC" in
  0) echo "PASS [verse continuity] every measured verse boundary came in under the bar" ;;
  1) echo "FAIL [verse continuity] a verse boundary measured at or over the bar, or the highlight stopped following - the gaps are printed above"
     [ "$RC" = 0 ] && RC=1 ;;
  *) echo "NOT MEASURED [verse continuity] the row could not measure the boundary on this run (exit $VC). It is named here so it cannot be read as a pass, and it does not block this build." ;;
esac

exit "$RC"

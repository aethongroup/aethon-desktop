#!/usr/bin/env bash
# What a run of cold starts means when the poll for the opening mark runs out.
#
# Both directions, because a rule that can only refuse is as useless as a rule that can only fail:
#   1. strips that were all refused before they judged anything come back as COULD NOT RUN, exit 3;
#   2. one strip that saw a launch and had no mark comes back as a red, naming how many were judged;
#   3. non-numbers are refused rather than computed with.
set -uo pipefail
cd "$(dirname "$0")/../../.." || exit 2
G=almahdy-android-src/gate
fail=0

out=$(bash "$G/strip-verdict.sh" 14 0 14 240); rc=$?
[ "$rc" = "3" ] || { echo "FAIL: 14 refused strips exited $rc, expected 3"; fail=1; }
case "$out" in
  'COULD NOT RUN:'*) : ;;
  *) echo "FAIL: 14 refused strips did not read as COULD NOT RUN: $out"; fail=1 ;;
esac
case "$out" in
  *'never appeared'*) echo "FAIL: a set of refused strips still claimed the mark never appeared"; fail=1 ;;
esac

out=$(bash "$G/strip-verdict.sh" 3 1 2 240); rc=$?
[ "$rc" = "1" ] || { echo "FAIL: one judged strip with no mark exited $rc, expected 1"; fail=1; }
case "$out" in
  'FAIL: the app'"'"'s own opening mark never appeared in 1 cold start(s) whose strip saw the launch, out of 3 attempts'*) : ;;
  *) echo "FAIL: the red did not name how many strips were judged: $out"; fail=1 ;;
esac

out=$(bash "$G/strip-verdict.sh" 2 x 1 240 2>&1); rc=$?
[ "$rc" = "2" ] || { echo "FAIL: non-numbers exited $rc, expected 2"; fail=1; }

[ "$fail" = "0" ] && echo "PASS: a red needs a strip that saw a launch, and refused strips are a could-not-run"
exit "$fail"

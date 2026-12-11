#!/usr/bin/env bash
# The theme persistence verdict has to be able to go red, or it is not a check.
#
# Every case below is a value the row has actually produced or could produce. The one that matters
# most is "came back light": a build that does not persist the choice. On 48707002098 the row went red
# on a page that HAD persisted - so the first two cases are the ones that run produced, and the light
# cases are the ones that prove the row can still fail.
#
# usage: bash nur-android-src/gate/theme-persist-selftest.sh

set -u
V="$(dirname "$0")/theme-persist-verdict.sh"
bad=0; n=0

case_run() { # <name> <state> <MR> <MDB> <want rc> <want text>
  local name=$1 state=$2 mr=$3 mdb=$4 want=$5 text=$6 out rc
  out=$(bash "$V" "$state" "$mr" "$mdb" 2>&1) && rc=0 || rc=$?
  n=$((n+1))
  if [ "$rc" != "$want" ]; then
    bad=$((bad+1)); echo "SELF-TEST FAIL $name: exit $rc, wanted $want"; printf '%s\n' "$out" | sed 's/^/    /'
  elif ! printf '%s' "$out" | grep -qF "$text"; then
    bad=$((bad+1)); echo "SELF-TEST FAIL $name: does not say '$text'"; printf '%s\n' "$out" | sed 's/^/    /'
  else
    echo "PASS self-test: $name -> exit $rc, and it said why"
  fi
}

# What 48707002098 actually produced: dark before, dark after, pixels 139 -> 134.
case_run 48707002098-restored-dark dark 134 139 0 "the app's own dataset.theme says dark"
# The row that failed before this change: same run, no state read, pixels only.
case_run 48707002098-pixels-alone '' 134 139 0 "pixels alone"
# A build that genuinely does not persist: the page comes back light and says so.
case_run came-back-light light 246 139 1 "says light after the kill"
# The same build with the state unreadable: pixels alone must still catch it.
case_run came-back-light-pixels-alone '' 246 139 1 "more than 25 levels lighter"
# A page that came back slightly lighter but within tolerance, state unreadable: still the same page.
case_run within-tolerance '' 150 139 0 "pixels alone"
# Nothing to compare against is not a pass.
case_run no-dark-reading '' 134 '' 3 "nothing to compare"
# No screenshot is not a pass either.
case_run no-screenshot dark '' 139 3 "could not be read"

[ "$bad" -eq 0 ] || { echo "SELF-TEST FAILED: $bad of $n cases did not behave"; exit 1; }
echo "SELF-TEST PASS: $n cases - a restored dark theme passes on the app's own state, a page that comes back light fails on the state and again on the pixels alone, a page within tolerance of the dark reading passes, and a reading that could not be taken is NOT MEASURED rather than a pass"
exit 0

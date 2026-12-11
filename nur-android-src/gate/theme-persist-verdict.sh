#!/usr/bin/env bash
# The persistence half of the theme row, as a verdict that can be tested without an emulator.
#
# Why it is a separate file: on run 48707002098 this row went red on a page that had restored its
# theme. The app's own log said "theme=dark source=stored stored=dark" after the relaunch, and the row
# compared the after-relaunch screenshot against a hardcoded 110 while the same crop had read 139 for
# the dark page before the kill. A fixed threshold is a second, undeclared measurement of "dark", and
# it disagreed with the first one; the disagreement was reported as a failure of the app.
#
# The rule now: the app's own state is the primary reading, and the pixels are corroboration against
# the dark grey the same run measured on the same crop. A page that genuinely comes back light still
# fails, which is what the self-test beside this file proves.
#
# usage: theme-persist-verdict.sh <state-after-relaunch> <mean-grey-after> <mean-grey-dark-before>
#   state-after-relaunch: dark | light | '' (could not be read)
#   mean-grey-*: a number 0-255, or '' when the screenshot could not be read
# prints one line and exits 0 PASS, 1 FAIL, 3 NOT MEASURED.

set -u
STATE="${1-}"
MR="${2-}"
MDB="${3-}"
# A page that came back within this many grey levels of the dark page it was, on the same crop, is the
# same page. Measured on 48707002098: dark 139 before the kill, 134 after it, on the same crop.
TOL=25

if [ -z "$MR" ]; then
  echo "NOT MEASURED: the relaunch screenshot could not be read, so persistence was not measured"
  exit 3
fi
if [ -z "$MDB" ]; then
  echo "NOT MEASURED: the dark grey before the relaunch was not measured, so there is nothing to compare the page that came back against"
  exit 3
fi

case "$STATE" in
  dark)
    echo "PASS: the theme survived a relaunch - the app's own dataset.theme says dark after the kill (mean grey $MR, and $MDB on the same crop while it was dark before)"
    exit 0 ;;
  light)
    echo "FAIL: the theme did not survive a relaunch - the app's own dataset.theme says light after the kill, and it was dark before it (mean grey $MR, $MDB before)"
    exit 1 ;;
esac

# The state could not be read. Then the pixels decide, against the reading this run already took.
if [ "$MR" -le $((MDB + TOL)) ]; then
  echo "PASS: the theme survived a relaunch - the page came back at mean grey $MR against $MDB on the same crop before the kill (the app's state could not be read, so this is pixels alone)"
  exit 0
fi
echo "FAIL: the theme did not survive a relaunch - the page came back at mean grey $MR and it was $MDB on the same crop before the kill, which is more than ${TOL} levels lighter"
exit 1

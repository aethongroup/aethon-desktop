#!/usr/bin/env bash
# Proves the gate's version check fails when it should, before any emulator
# time is spent. A check that has only ever been seen to pass has not been
# tested: this plants the exact line ORION 0.4.9 shipped with and requires a red.
set -uo pipefail
cd "$(dirname "$0")"
# The host is read out of the checker itself, never typed here. This fixture used to
# name the old Worker URL, and when the app's update check moved to the static feed the
# checker asked for the new host while the fixture still said the old one: run
# 48184105138 failed "a good line against the download host" on a check that was right.
HOST=$(sed -n 's/^HOST="\([^"]*\)"$/\1/p' version-check.sh)
test -n "$HOST" || { echo "FAIL: version-check.sh names no download host to test against"; exit 1; }
# The verdict codes are read from tools/gate/codes.json, not typed here: this file proves the
# checker, and a test that hard-codes the contract goes red when the contract moves while the
# checker is right. cwd is this directory, set above.
. ../../tools/gate/verdict.sh || { echo "COULD-NOT-RUN: tools/gate/codes.json could not be read, so this test does not know the verdict codes"; exit 3; }
GOOD_LOG=$(mktemp)
cat > "$GOOD_LOG" <<LOG
release list: $HOST
release list: orion android 0.4.10 at https://github.com/aethongroup/aethon-desktop/releases/download/orion-android-v0.4.10/ORION-Android-0.4.10-release.apk
manual check: up to date at 0.4.10
LOG
OLD_LOG=$(mktemp)
cat > "$OLD_LOG" <<'LOG'
update check skipped: java.io.FileNotFoundException: https://api.github.com/repos/aethongroup/aethon-desktop/releases?per_page=100&page=1
manual update check failed: java.io.FileNotFoundException: https://api.github.com/repos/aethongroup/aethon-desktop/releases
LOG
RC=0

expect() { # expect <0|1> <label> <line> <log>
  local want=$1 label=$2 line=$3 log=$4 got
  bash version-check.sh "$line" "$log" >/tmp/vc.out 2>&1
  got=$?
  if [ "$got" = "$want" ]; then
    echo "PASS: $label -> exit $got (wanted $want)"
  else
    echo "FAIL: $label -> exit $got (wanted $want)"; sed 's/^/    /' /tmp/vc.out; RC=1
  fi
}

expect "$GATE_PASS" "a good line against the download host" "ORION 0.4.10 · up to date" "$GOOD_LOG"
expect "$GATE_FAIL" "the line ORION 0.4.9 shipped with" "ORION 0.4.9 · update check failed" "$GOOD_LOG"
expect "$GATE_FAIL" "a good line, but the log shows the GitHub API failing" "ORION 0.4.10 · up to date" "$OLD_LOG"
expect "$GATE_FAIL" "a good line, but no line naming the download host" "ORION 0.4.10 · up to date" /dev/null
rm -f "$GOOD_LOG" "$OLD_LOG"
if [ "$RC" = "0" ]; then echo "PASS: the version check goes red on a planted failure"; fi
exit "$RC"

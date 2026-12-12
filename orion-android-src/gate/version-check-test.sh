#!/usr/bin/env bash
# Proves the gate's version check fails when it should, before any emulator
# time is spent. A check that has only ever been seen to pass has not been
# tested: this plants the exact line ORION 0.4.9 shipped with and requires a red.
set -uo pipefail
cd "$(dirname "$0")"
# The list URL in these fixtures is the app's own line, and the checker reads it from there - which is why
# the fixture may type it: the fixture is standing in for the app's log, not for the checker's idea of the
# host. The checker used to carry a HOST of its own, and on run 48942502193 it demanded the retired
# datum-dl.pages.dev while the app read the worker: the row failed a working updater.
HOST="https://aethon-dl.aethongroup.workers.dev/version/orion/android"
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

expect() { # expect <0|1> <label> <line> <log> [url from the caller]
  local want=$1 label=$2 line=$3 log=$4 url="${5:-}" got
  bash version-check.sh "$line" "$log" "$url" >/tmp/vc.out 2>&1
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
# The trap this row was born from, planted again now that the URL comes from the app: a build that reads the
# GitHub API for its list must still go red.
GH_LOG=$(mktemp)
cat > "$GH_LOG" <<'LOG'
release list: https://api.github.com/repos/aethongroup/aethon-desktop/releases?per_page=100
manual check: up to date at 0.4.10
LOG
expect "$GATE_FAIL" "the app reading the GitHub API for its list" "ORION 0.4.10 · up to date" "$GH_LOG"
# The URL the app printed at boot, handed in by the gate: the log slice this row reads is taken much later, so
# a log with no list line and a URL from the caller is the normal case on a real run (48944573132 reported "no
# release list URL" about an app that had printed one six minutes earlier).
NOLIST_LOG=$(mktemp)
printf 'manual check: up to date at 0.4.10\n' > "$NOLIST_LOG"
expect "$GATE_PASS" "a log with no list line, but the URL the app printed at boot" "ORION 0.4.10 · up to date" "$NOLIST_LOG" "$HOST"
expect "$GATE_FAIL" "no list line and no URL from the caller either" "ORION 0.4.10 · up to date" "$NOLIST_LOG"
rm -f "$NOLIST_LOG"
rm -f "$GH_LOG"
rm -f "$GOOD_LOG" "$OLD_LOG"
if [ "$RC" = "0" ]; then echo "PASS: the version check goes red on a planted failure"; fi
exit "$RC"

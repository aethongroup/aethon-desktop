#!/usr/bin/env bash
# The version line and the log, read as one verdict.
#
# ORION 0.4.9 published with the line "ORION 0.4.9 · update check failed" and the
# gate called that green, because it only asked whether a version line was on
# screen. A line that reports a failure is a failed gate. So this matches the
# failure itself, and it also requires the check to have run against the
# download host rather than the GitHub API that answered 404.
#
# Usage: version-check.sh "<version line text>" <app log file>
set -uo pipefail

LINE=${1:-}
LOG=${2:-/dev/null}
HOST="https://aethon-dl.aethongroup.workers.dev/dl/versions"

case "$LINE" in
  *"update check failed"*)
    echo "FAIL: the version line reports a failed update check: $LINE"
    exit 1
    ;;
esac
case "$LINE" in
  *ORION*[0-9].[0-9]*) : ;;
  *)
    echo "FAIL: no ORION version line to judge: ${LINE:-not found}"
    exit 1
    ;;
esac
if ! grep -q "release list: $HOST" "$LOG" 2>/dev/null; then
  echo "FAIL: the app never read $HOST"
  exit 1
fi
if grep -qE "manual update check failed|update check skipped" "$LOG" 2>/dev/null; then
  echo "FAIL: the app's own log says the update check failed:"
  grep -E "manual update check failed|update check skipped" "$LOG" | tail -3
  exit 1
fi
if ! grep -q "manual check: up to date" "$LOG" 2>/dev/null; then
  echo "FAIL: tapping the version line did not complete an update check"
  exit 1
fi
echo "PASS: the version line reads \"$LINE\" and the check ran against $HOST"

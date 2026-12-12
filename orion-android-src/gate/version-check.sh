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
LIST_FROM_CALLER=${3:-}
# Where the app looks for its releases is read out of the app's own log, not written here. A host typed
# into a gate asserts the build of last month: on run 48942502193 this checker demanded
# datum-dl.pages.dev/versions.json while the app logged "release list:
# https://aethon-dl.aethongroup.workers.dev/version/orion/android", so the row failed a build whose updater
# was working. That was the second stale host of the night, after the shim note, and the shape is the same
# both times: the address moved and the checker kept asking the old one.
# The caller can hand the URL in, and does: the app prints it once at boot, and the log slice this row is given
# is taken much later, after several restarts and logcat clears - on run 48944573132 the URL was in the buffer
# at 07:04:12 and gone by the time this row read /tmp/orion-log.txt, so the row reported "no release list URL"
# about an app that had printed it. The log is still the fallback, for a caller that has only a log.
LIST_URL=${LIST_FROM_CALLER:-}
if [ -z "$LIST_URL" ]; then
  LIST_URL=$(grep -o 'release list: https\?://[^ ]*' "$LOG" 2>/dev/null | tail -1 | sed 's/^release list: //' || true)
fi
if [ -z "$LIST_URL" ]; then
  echo "FAIL: the app's log carries no 'release list:' URL, so where this build looks for its releases was not measured. The app's own lines about the list:"
  grep 'release list' "$LOG" 2>/dev/null | tail -3 | sed 's/^/    /' || true
  echo "    (the app logged no release list line at all)"
  exit 1
fi
case "$LIST_URL" in
  *api.github.com*)
    echo "FAIL: the app reads the GitHub API for its release list ($LIST_URL). ORION 0.4.9 shipped exactly that way and the API answered 404, so the list has to come from the download host"
    exit 1 ;;
esac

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
if grep -qE "manual update check failed|update check skipped" "$LOG" 2>/dev/null; then
  echo "FAIL: the app's own log says the update check failed:"
  grep -E "manual update check failed|update check skipped" "$LOG" | tail -3
  exit 1
fi
if ! grep -q "manual check: up to date" "$LOG" 2>/dev/null; then
  echo "FAIL: tapping the version line did not complete an update check"
  exit 1
fi
echo "PASS: the version line reads \"$LINE\" and the check ran against the list the app itself names, $LIST_URL"

#!/usr/bin/env bash
# Write what the device gate measured onto the release it measured, so a publisher can read it.
#
# The verdict lives on the release rather than in a run log because a log expires and a publisher cannot
# search it: on 2026-12-22 the android 1.10.127 chain published on the control gate's verdict while the
# device gate had measured nothing, and nothing in the release said so. The line carries the asset's own
# sha256, so a pass recorded for one file can never publish another (require-device-gate.sh refuses that).
#
# usage: record-device-gate.sh TAG ASSET SHA256 EXIT_CODE RUN_ID
#   0 -> PASS, 3 -> COULD-NOT-RUN, 78 -> NOT RUN, anything else -> FAIL
# The same run and asset replaces its own earlier line instead of appending a second one.
set -uo pipefail
TAG=${1:?usage: record-device-gate.sh TAG ASSET SHA256 EXIT RUN_ID}
ASSET=${2:?asset}
SHA=${3:?sha256}
CODE=${4:?exit code}
RUN=${5:?run id}
GH=${GH:-gh}
case "$CODE" in
  0) V=PASS ;;
  3) V=COULD-NOT-RUN ;;
  78) V=NOT RUN ;;
  *) V=FAIL ;;
esac
if ! gh release view "$TAG" --repo "${REPO:-$GITHUB_REPOSITORY}" >/dev/null 2>&1; then
  echo "nothing recorded: there is no release $TAG to write the device gate's verdict onto, so no publisher could read one"
  exit 0
fi
LINE="device-gate: $V run $RUN asset $ASSET sha256 $SHA at $(date -u +%Y-%m-%dT%H:%M:%SZ)"
gh release view "$TAG" --repo "${REPO:-$GITHUB_REPOSITORY}" --json body -q .body 2>/dev/null \
  | grep -v -F "device-gate: $V run $RUN asset $ASSET" > /tmp/dg-body.txt || true
printf '%s\n%s\n' "$(cat /tmp/dg-body.txt)" "$LINE" > /tmp/dg-body-new.txt
gh release edit "$TAG" --repo "${REPO:-$GITHUB_REPOSITORY}" --notes-file /tmp/dg-body-new.txt
echo "recorded on $TAG: $LINE"

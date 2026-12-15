#!/usr/bin/env bash
# Drive the return-leg probe through every case and decide the gate once.
#
#   tools/device/signin_stub/drive.sh <probe.apk>
#
# One case at a time, each in its own evidence directory, every word of each appended to one log so
# tools/release/gate-exit.sh can hand the gate's own sentence to the annotation. The pass case must
# pass, and each planted fault must be caught: a fault that goes green is the finding, because a gate
# that cannot tell a working return leg from a broken one is not a gate.
#
# The 302 answer shape is recorded and not gated - a server redirect is followed inside the WebView and
# may never reach the component's interception, and which way that goes is a fact about the component
# rather than a pass or a fail for this build.
set -u

APK=${1:?usage: drive.sh <probe.apk>}
HERE=$(cd "$(dirname "$0")" && pwd)
EVID=${OUT:-/tmp/evidence}
LOG="$EVID/gate.log"
mkdir -p "$EVID"
: > "$LOG"

rc=0
case_run() { # name, then the run.sh arguments
  local name="$1"; shift
  echo "== case $name: $*" >> "$LOG"
  OUT="$EVID/$name" bash "$HERE/run.sh" "$APK" "$@" >> "$LOG" 2>&1
  local r=$?
  tail -n 25 "$LOG"
  echo
  return $r
}

case_run pass --expect pass --answer script || rc=1
case_run no-token --expect fail --fault no_token --answer script || rc=1
case_run state-mismatch --expect fail --fault state_mismatch --answer script || rc=1

echo "== recorded, not gated: a provider that answers with a 302 instead of a scripted navigation" | tee -a "$LOG"
if OUT="$EVID/redirect-shape" bash "$HERE/run.sh" "$APK" --expect pass --answer redirect >> "$LOG" 2>&1; then
  echo "   the 302 shape delivered the callback" | tee -a "$LOG"
else
  echo "   the 302 shape did not deliver the callback (rc=$?); recorded, not a verdict on this build" | tee -a "$LOG"
fi

echo "NOT COVERED: the provider exchange, a real DATUM account, a real credential. No production" | tee -a "$LOG"
echo "request was made by any of these runs." | tee -a "$LOG"

bash "$HERE/../../release/gate-exit.sh" "the sign-in return leg (stub provider)" "$rc" "$LOG" || exit $?

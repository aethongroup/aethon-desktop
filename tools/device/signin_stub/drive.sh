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

# The probe names its own subject before it draws a verdict. Three times on 15 December a reading was
# drawn from a harness that was not measuring what it named - a promise logged instead of its answer, a
# counter blind to the host that mattered, a modal that took the flow somewhere else. The subject is
# printed first, and the second line is the part that is NOT measured, because that is the line a
# reader needs to keep a green from turning into a lie.
echo "SUBJECT: the handler's authorize-and-return leg, with the provider, the shared auth modal and the"
echo "         provider list replaced by the local stub on 127.0.0.1."
echo "NOT THIS: a person signing in through LUCID's own account control, which opens the shared modal;"
echo "          no run has yet exercised that path with the provider stubbed, or without stubs at all."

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

# The client can only follow a redirect: a 200 HTML answer leaves it with nothing to follow, so the
# script shape cannot exercise the handler at all (runs 49551930451 and 49563784070 both showed
# "the stub did not answer the authorize leg with a redirect"). The pass case uses the shape that can.
case_run pass --expect pass --answer redirect || rc=1
case_run no-token --expect fail --fault no_token --answer redirect || rc=1
case_run state-mismatch --expect fail --fault state_mismatch --answer redirect || rc=1

echo "== recorded, not gated: a provider that answers with a 302 instead of a scripted navigation" | tee -a "$LOG"
if OUT="$EVID/redirect-shape" bash "$HERE/run.sh" "$APK" --expect pass --answer redirect >> "$LOG" 2>&1; then
  echo "   the 302 shape delivered the callback" | tee -a "$LOG"
else
  echo "   the 302 shape did not deliver the callback (rc=$?); recorded, not a verdict on this build" | tee -a "$LOG"
fi

echo "NOT COVERED: the provider exchange, a real DATUM account, a real credential. No production" | tee -a "$LOG"
echo "request was made by any of these runs." | tee -a "$LOG"

bash "$HERE/../../release/gate-exit.sh" "the sign-in return leg (stub provider)" "$rc" "$LOG" || exit $?

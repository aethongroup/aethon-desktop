#!/usr/bin/env bash
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
# Deploy one Worker, and read Cloudflare's code 10013 as the throttle it is.
#
# Cloudflare refuses a second Worker deployment that arrives straight after another one with
# "[code: 10013] An unknown error has occurred". It reads as a bad script and is not one. Measured
# 2026-12-15 on scripts unrelated to the routers: alhayat-room deployed clean, the next deploy started
# the instant it returned and was refused with 10013, and the identical deploy went through after a
# 45-second pause. The refusal follows the second deployment, not the script.
#
# So this waits before deploying when it is told to, and if the refusal still comes it says what it is
# and deploys once more. Two refusals fail the step with the code named, because that is worth looking
# at - but even then it is not evidence about the script, and the message says so.
#
# usage: deploy-worker.sh <label> <pause-seconds> [wrangler args...]
#
# The label is only for the output and the log file. The pause is the wait before the first attempt:
# pass 0 for the first of two deploys and something like 45 for the second.
set -uo pipefail

label=${1:?usage: deploy-worker.sh <label> <pause-seconds> [wrangler args...]}
pause=${2:-0}
shift 2

here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
cd "$here/datum-dl-worker" || { echo "FAIL: the worker's directory is not where this script expects it"; exit 1; }

out="/tmp/deploy-worker-${label}.log"

attempt() {
  bash "$HERE/wrangler3.sh" deploy "$@" >"$out" 2>&1
  local rc=$?
  tail -12 "$out"
  return $rc
}

case "$pause" in
  ''|*[!0-9]*) echo "FAIL: the pause before the $label deployment is not a number of seconds"; exit 1 ;;
esac
if [ "$pause" -gt 0 ]; then
  echo "waiting ${pause}s before the $label deployment: Cloudflare throttles a second Worker deploy that arrives straight after another one (code 10013), and a pause costs less than a refused deploy"
  sleep "$pause"
fi

if attempt "$@"; then
  echo "PASS: the $label deployment went through"
  exit 0
fi

if grep -q 'code: 10013' "$out"; then
  echo "THROTTLED: Cloudflare refused the $label deployment with [code: 10013]. That is its throttle for a second Worker deployment arriving straight after another one - not a defect in the script. Waiting 45s and deploying once more."
  sleep 45
  if attempt "$@"; then
    echo "PASS: the $label deployment went through on the retry after the throttle"
    exit 0
  fi
  if grep -q 'code: 10013' "$out"; then
    echo "FAIL: the $label deployment was refused with [code: 10013] twice, 45s apart. That is Cloudflare throttling deployments on this account, not the script: the same code appears on unrelated scripts when two deploys land back to back. Retry the run; do not go looking for a fault in the worker."
    exit 1
  fi
fi

echo "FAIL: the $label deployment failed, and not with the throttle code; the wrangler output above is the reason."
exit 1

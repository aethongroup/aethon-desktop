#!/usr/bin/env bash
# Publish the rows one run recorded about the copies it holds, without force-pushing or overwriting another run.
#
# The rows arrive in a file the run wrote ($RUNNER_TEMP), not in the ledger: this script checks out origin main
# first and appends afterwards, so a checkout cannot discard them and a push cannot overwrite another run.
set -euo pipefail
rows=${1:?missing rows JSONL}
test -s "$rows"
[[ ${GITHUB_RUN_ID:-} =~ ^[0-9]+$ ]]
ledger=tools/ci/credential-copies.jsonl
# Every row must belong to this run and carry a lane and an entry. A row from somewhere else is not a measurement.
jq -s -e --arg run "$GITHUB_RUN_ID" 'length>0 and all(.[]; ((.run // "")|tostring)==$run and (.lane|type)=="string" and (.entry|type)=="string" and (.length|type)=="number")' "$rows"
git config user.name 'AETHON credential probe'
git config user.email 'ci@aethongroup.local'
for attempt in 1 2 3; do
  git fetch --no-tags origin main
  git checkout --detach FETCH_HEAD
  if grep -q "\"run\":\"${GITHUB_RUN_ID}\"" "$ledger"; then
    echo "Copies ledger already contains run $GITHUB_RUN_ID"
    exit 0
  fi
  cat "$rows" >> "$ledger"
  git add -- "$ledger"
  git commit -m "credential copies: record what run $GITHUB_RUN_ID holds"
  if git push origin HEAD:refs/heads/main; then exit 0; fi
done
echo 'COULD-NOT-RUN: could not publish the copies ledger after three fast-forward attempts.' >&2
exit 3

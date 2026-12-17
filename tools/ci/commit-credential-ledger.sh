#!/usr/bin/env bash
# Publish one run's safe measurements on main, without force-pushing or overwriting another run.
set -euo pipefail
results=${1:?missing results JSONL}
test -s "$results"
[[ ${GITHUB_RUN_ID:-} =~ ^[0-9]+$ ]]
ledger=tools/ci/credential-ledger.jsonl
# A malformed or wrong-run line is not a measurement. The checks also prevent
# a stale results path or repeated row from entering the append-only ledger.
jq -s -e --arg run "$GITHUB_RUN_ID" 'length>0 and all(.[]; (.run|tostring)==$run and (.proven|type)=="boolean") and ((map(.credential)|unique|length)==length)' "$results"
git config user.name 'AETHON credential probe'
git config user.email 'ci@aethongroup.local'
for attempt in 1 2 3; do
  git fetch --no-tags origin main
  git checkout --detach FETCH_HEAD
  if jq -e --arg run "$GITHUB_RUN_ID" 'select((.run|tostring)==$run)' "$ledger" > "$RUNNER_TEMP/credential-prior-run.jsonl" && [ -s "$RUNNER_TEMP/credential-prior-run.jsonl" ]; then
    echo "Ledger already contains run $GITHUB_RUN_ID"; exit 0
  fi
  cat "$results" >> "$ledger"
  git add -- "$ledger"
  git commit -m "credential ledger: record probe run $GITHUB_RUN_ID"
  if git push origin HEAD:refs/heads/main; then exit 0; fi
done
echo 'COULD-NOT-RUN: could not publish the measured ledger after three fast-forward attempts.' >&2
exit 3

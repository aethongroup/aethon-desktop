#!/usr/bin/env bash
# Read the FORGE project's deployment history, and say so when it cannot.
#
# This is the read that decides "lagging" from "a deploy that lost a race". Measured 2026-12-29 on
# forge-site-deploy run 52525926635: the step that calls the verdict died in 0.27s with no output, because
# it read $CLOUDFLARE_API_TOKEN_FILE under `set -u` in a step whose env did not set it. The verdict script
# and its eight fixtures were all correct and none of them ran. A step that cannot start must say what it
# could not measure, not disappear.
#
# usage: forge-history-read.sh --token-file FILE --out FILE [--project NAME] [--account ID]
# Exit: 0 read, 3 could not measure (with the sentence saying which part was missing).
set -uo pipefail
TOKEN_FILE=""; OUT=""; PROJECT="aethonforge"; ACCOUNT="958e5017e0e74e6858938ea978382ae9"
while [ $# -gt 0 ]; do
  case "$1" in
    --token-file) TOKEN_FILE=${2:-}; shift 2 ;;
    --out) OUT=${2:-}; shift 2 ;;
    --project) PROJECT=${2:-}; shift 2 ;;
    --account) ACCOUNT=${2:-}; shift 2 ;;
    *) echo "FAIL: unknown argument $1" >&2; exit 2 ;;
  esac
done
[ -n "$OUT" ] || { echo "FAIL: --out is required" >&2; exit 2; }
: > "$OUT"
if [ -z "$TOKEN_FILE" ] || [ ! -s "$TOKEN_FILE" ]; then
  echo "COULD-NOT-MEASURE: no readable API token file (${TOKEN_FILE:-<unset>}), so this project's deployment history cannot be read and a host that is lagging cannot be told from a deploy that lost a race."
  exit 3
fi
if ! curl -fsS -H "Authorization: Bearer $(cat "$TOKEN_FILE")" \
  "https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/pages/projects/${PROJECT}/deployments?per_page=20" \
  -o "$OUT" 2>/dev/null; then
  : > "$OUT"
  echo "COULD-NOT-MEASURE: the account API did not answer for ${PROJECT}, so the newest deployment was not read."
  exit 3
fi
exit 0

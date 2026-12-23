#!/usr/bin/env bash
# Judge a FORGE deploy against the host it published to, after the wait.
#
# usage: forge-host-verdict.sh --live-id ID --deployed ID --commit SHA --history FILE --elapsed SECONDS
#
# Three answers, and the third is not a fourth kind of failure:
#
#   current            the host names this run's build id
#   lagging            the host names something else, and this run's deployment is the newest on the project:
#                      a wait that ran out, printed with both ids and the seconds, and NOT a failure
#   could-not-measure  the host names something else and the project's newest deployment is not this run's.
#                      This step cannot tell a deploy still queued behind another one from a deploy that lost
#                      a race, and it must not publish a verdict about a thing it did not read: exit 3.
#
# Measured 2026-12-23 on forge-site-deploy run 51290751441: the deploy landed and the served documents were
# verifiable from outside minutes later, but the history read gave up after seven polls and the step printed
# "foreign ... a build this run did not make". The comment above that loop already said why a single read
# after the write is a coin flip; the verdict it printed was still a claim about the world.
set -uo pipefail
command -v jq >/dev/null 2>&1 || { echo "COULD-NOT-MEASURE: no jq on this machine, so the deployment history cannot be read (exit 3)."; exit 3; }
LIVE_ID=""; DEPLOYED=""; COMMIT=""; HISTORY=""; ELAPSED=""
while [ $# -gt 0 ]; do
  case "$1" in
    --live-id) LIVE_ID=${2:-}; shift 2 ;;
    --deployed) DEPLOYED=${2:-}; shift 2 ;;
    --commit) COMMIT=${2:-}; shift 2 ;;
    --history) HISTORY=${2:-}; shift 2 ;;
    --elapsed) ELAPSED=${2:-}; shift 2 ;;
    *) echo "FAIL: unknown argument $1" >&2; exit 2 ;;
  esac
done

if [ "$DEPLOYED" != "" ] && [ "$LIVE_ID" = "$DEPLOYED" ]; then
  echo "HOST: current - names $DEPLOYED after ${ELAPSED}s"
  exit 0
fi

if [ ! -s "$HISTORY" ]; then
  echo "COULD-NOT-MEASURE: the host names ${LIVE_ID:-<nothing>} and this run deployed ${DEPLOYED:-<nothing>}, and the project's deployment history could not be read, so whether the host is lagging or serving someone else's build is unknown (exit 3)."
  exit 3
fi

NEWEST=$(jq -r '.result[0].deployment_trigger.metadata.commit_hash // ""' "$HISTORY" 2>/dev/null || true)
NEWEST_ID=$(jq -r '.result[0].id // ""' "$HISTORY" 2>/dev/null || true)
NEWEST_AT=$(jq -r '.result[0].created_on // ""' "$HISTORY" 2>/dev/null || true)
COUNT=$(jq -r '(.result // []) | length' "$HISTORY" 2>/dev/null || true)
if [ -z "$NEWEST" ] || [ -z "$COUNT" ]; then
  echo "COULD-NOT-MEASURE: the host names ${LIVE_ID:-<nothing>} and this run deployed ${DEPLOYED:-<nothing>}, and the deployment history carries no readable newest entry, so whether the host is lagging or serving someone else's build is unknown (exit 3)."
  exit 3
fi

if [ "$NEWEST" = "$COMMIT" ] && [ -n "$COMMIT" ]; then
  echo "HOST: lagging ${ELAPSED}s - still names ${LIVE_ID:-<nothing>}, this run deployed ${DEPLOYED}. This run's deployment is the newest on the project, so the edge has not caught up. Not a failure; the record of this deploy is the pair of ids."
  exit 0
fi

# Our commit is somewhere in the history or it is not; say which, because that is the fact a reader needs to
# tell "still queued" from "never recorded".
OURS_POS=$(jq -r --arg c "$COMMIT" '(.result // []) | to_entries | map(select(.value.deployment_trigger.metadata.commit_hash == $c)) | if length > 0 then (.[0].key|tostring) else "" end' "$HISTORY" 2>/dev/null || true)
if [ -n "$OURS_POS" ]; then
  OURS_AT=$(jq -r --arg c "$COMMIT" '(.result // []) | map(select(.value.deployment_trigger.metadata.commit_hash == $c)) | .[0].created_on // ""' "$HISTORY" 2>/dev/null || true)
  OURS_SAY="this run's commit appears at position ${OURS_POS} of the ${COUNT} newest deployment(s), created ${OURS_AT:-<unknown>}"
else
  OURS_SAY="this run's commit appears nowhere in the ${COUNT} newest deployment(s)"
fi
echo "COULD-NOT-MEASURE: the host names ${LIVE_ID:-<nothing>} and this run deployed ${DEPLOYED:-<nothing>} from tree ${COMMIT:-<nothing>} after waiting ${ELAPSED}s. The newest deployment on this project is ${NEWEST} (deployment ${NEWEST_ID:-<unknown>}, created ${NEWEST_AT:-<unknown>}), and ${OURS_SAY}. This step cannot tell a deployment still queued behind that one from a deploy that lost a race, so it does not say either; the host's own documents are the evidence for what is served (exit 3)."
exit 3

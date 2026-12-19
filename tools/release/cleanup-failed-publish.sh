#!/usr/bin/env bash
# cleanup-failed-publish.sh - a publish job that failed takes back the assets it uploaded.
#
# A RELEASE EITHER EXISTS COMPLETE OR DOES NOT EXIST. Measured 2026-12-19: nur-android's publish job uploaded
# Nour.apk at 06:21:01, publish-platforms refused at 06:21:15 because the release carried no platform set, and
# the release went public by hand at 06:24:21 with no provenance line in its body - the step that writes that
# line lives in the job that had already failed. The uploaded assets were the only thing between a failed
# publish and a public release, and nothing removed them.
#
# So every publish job calls this on failure. It removes assets from a DRAFT only: a release that has gone
# public is a fact to report, not to undo, and deleting an asset from one would be the damage this exists to
# prevent. Every removal that does not happen says so by name, so a half-built release cannot disappear
# quietly either.
#
#   cleanup-failed-publish.sh <tag> --repo OWNER/NAME [--name NAME]... [--glob PATH]...
#
# --glob takes local paths; their basenames are the asset names to remove. Exit: 0 whatever happens - this
# runs in a job that has already failed, and a cleanup that turns a red into a different red hides the cause.
set -uo pipefail
TAG=""; REPO=""; NAMES=()
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO="${2:?--repo needs OWNER/NAME}"; shift 2 ;;
    --name) NAMES+=("${2:?--name needs a value}"); shift 2 ;;
    --glob) for p in $2; do [ -e "$p" ] && NAMES+=("$(basename "$p")"); done; shift 2 ;;
    -*) echo "cleanup: unknown argument '$1'"; exit 0 ;;
    *) TAG="$1"; shift ;;
  esac
done
[ -n "$TAG" ] && [ -n "$REPO" ] || { echo "cleanup: usage: cleanup-failed-publish.sh <tag> --repo OWNER/NAME [--name NAME]... [--glob PATH]..."; exit 0; }
command -v gh >/dev/null 2>&1 || { echo "cleanup: gh is not on PATH, so nothing was removed"; exit 0; }

RELID=$(gh api "repos/$REPO/releases?per_page=100" --paginate \
          --jq "[.[] | select(.tag_name == \"$TAG\")][0].id" 2>/dev/null || true)
if [ -z "$RELID" ] || [ "$RELID" = "null" ]; then
  echo "cleanup: no release tagged $TAG was found in $REPO, so there is nothing to remove and nothing was removed."
  exit 0
fi
DRAFT=$(gh api "repos/$REPO/releases/$RELID" --jq '.draft' 2>/dev/null || echo unknown)
if [ "$DRAFT" != "true" ]; then
  echo "cleanup: $TAG reads draft=$DRAFT, so nothing was removed. A public release keeps its assets and this"
  echo "         step does not touch them; what went public is a fact to report, not to undo."
  exit 0
fi
REMOVED=0
for NAME in "${NAMES[@]:-}"; do
  [ -n "$NAME" ] || continue
  AID=$(gh api "repos/$REPO/releases/$RELID" --jq ".assets[] | select(.name == \"$NAME\") | .id" 2>/dev/null | head -1)
  if [ -z "$AID" ]; then
    echo "cleanup: $NAME was never uploaded, so there is nothing to remove for it."
    continue
  fi
  if gh api -X DELETE "repos/$REPO/releases/assets/$AID" >/dev/null 2>&1; then
    echo "cleanup: removed $NAME from the draft $TAG"
    REMOVED=$((REMOVED+1))
  else
    echo "COULD-NOT-REMOVE: $NAME (asset $AID) is still on the draft $TAG - a hand could still promote it"
  fi
done
echo "cleanup: $REMOVED asset(s) removed; $TAG stays a draft with what is left of it."
exit 0

#!/usr/bin/env bash
# Build and deploy to a PREVIEW branch in one gated step.
#
# deploy.sh asserts that PRODUCTION serves the build, which a preview can never satisfy - and the day
# someone worked around that by calling wrangler directly, a FAILED build reached a preview deployment.
# This is the gate for previews: the build must exit 0, and the deployment's own alias must serve the
# build id this run just produced before the script calls itself done.
#
# Usage: scripts/deploy-preview.sh <branch>      e.g. instrument, smoke
# Needs CLOUDFLARE_API_TOKEN in the environment.
set -euo pipefail
cd "$(dirname "$0")/.."
BRANCH="${1:?usage: scripts/deploy-preview.sh <branch>}"
# A preview must not be a way to publish production without the guards. Measured 2026-12-15: this script takes
# any branch name, and `deploy-preview.sh main` is a production deploy with none of the workflow's guards.
if [ "$BRANCH" = "main" ] || [ "$BRANCH" = "production" ]; then
  echo "REFUSED: '$BRANCH' is a production branch, and production is deployed by .github/workflows/cortex-web-deploy.yml." >&2
  echo "REFUSED: this script runs the build and wrangler and none of that workflow's guards (stamp guard, served-API assertion, site gate)." >&2
  echo "REFUSED: use a preview branch (preview-<something>), or push to main and let the workflow deploy it." >&2
  exit 3
fi
: "${CLOUDFLARE_API_TOKEN:?CLOUDFLARE_API_TOKEN is not set}"
echo "deploy-preview: building (branch $BRANCH)"
BUILD_OUT="$(node build.mjs)"
printf '%s\n' "$BUILD_OUT"
BUILD_ID="$(printf '%s\n' "$BUILD_OUT" | sed -n 's/^build id: //p' | tail -1)"
: "${BUILD_ID:?build.mjs printed no build id, so nothing can be verified after deploying}"
echo "deploy-preview: build exited 0 (build $BUILD_ID), deploying to $BRANCH"
DEPLOY_OUT="$(npx --yes wrangler@3.114.0 pages deploy public --project-name=cortex-datum --branch="$BRANCH" 2>&1)"
printf '%s\n' "$DEPLOY_OUT" | tail -3
URL="$(printf '%s\n' "$DEPLOY_OUT" | grep -oE 'https://[a-z0-9]+\.cortex-datum\.pages\.dev' | head -1)"
: "${URL:?wrangler printed no deployment URL, so the deploy cannot be verified}"
LIVE=""
for i in $(seq 1 20); do
  LIVE="$(curl -s "$URL/manifest-files.json?cb=$(date +%s%N)" | jq -r .build 2>/dev/null || true)"
  [ "$LIVE" = "$BUILD_ID" ] && break
  sleep 3
done
if [ "$LIVE" != "$BUILD_ID" ]; then
  echo "deploy-preview: FAILED - $URL serves $LIVE after 60s, this build is $BUILD_ID" >&2
  exit 1
fi
echo "deploy-preview: done - $URL serves $BUILD_ID"

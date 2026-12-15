#!/usr/bin/env bash
# Build and deploy in one gated step.
#
# The gate is the point. Twice on 2026-12-08 a deploy ran after a failed build and shipped the
# previous public/ unchanged: once because build and deploy sat on separate lines, once because the
# build's exit status was lost through a pipe (`node build.mjs | tail`). A note in a document cannot
# stop that; this can. set -euo pipefail makes any failure stop the script before wrangler runs.
#
# Usage: scripts/deploy.sh [branch]      (default branch: main)
# Needs CLOUDFLARE_API_TOKEN in the environment.
set -euo pipefail
cd "$(dirname "$0")/.."
BRANCH="${1:-main}"
# Production is the workflow's to publish, not this script's.
#
# Measured 2026-12-15: this script was still callable and it runs the build and wrangler and none of the
# official guards the workflow runs - the stamp guard, the served-API assertion, the site gate. A hand deploy
# that skips guards is the thing the provenance record exists to catch, and the honest place to stop it is
# here, before the upload, rather than in a report afterwards. Preview branches stay available because a
# preview publishes nothing; a deploy of the production branch from a workstation is refused with the reason.
if [ "${GITHUB_ACTIONS:-}" != "true" ] && [ "$BRANCH" = "main" ]; then
  cat >&2 <<'REFUSED'
REFUSED: production is deployed by .github/workflows/cortex-web-deploy.yml, and this script is not that.
This script builds and uploads, and it runs none of the guards that workflow runs: the stamp guard, the
served-API assertion and the site gate. Publishing production from here would put a tree on the host that
no gate saw. Push to main and let the workflow deploy it, or dispatch the workflow with workflow_dispatch.
A preview branch is still allowed from here: scripts/deploy-preview.sh <branch>.
REFUSED
  exit 3
fi
: "${CLOUDFLARE_API_TOKEN:?CLOUDFLARE_API_TOKEN is not set}"
echo "deploy: building (branch $BRANCH)"
BUILD_OUT="$(node build.mjs)"
printf '%s\n' "$BUILD_OUT"
BUILD_ID="$(printf '%s\n' "$BUILD_OUT" | sed -n 's/^build id: //p' | tail -1)"
: "${BUILD_ID:?build.mjs printed no build id, so nothing can be verified after deploying}"
echo "deploy: build exited 0 (build $BUILD_ID), deploying to $BRANCH"
npx --yes wrangler@3.114.0 pages deploy public --project-name=cortex-datum --branch="$BRANCH"
# A tree that is a git repository can make wrangler deploy to a preview alias while printing
# "Deployment complete!", leaving production on the old build. So the last word is production's own
# manifest, compared against the build id this run just produced - not an exit code, not a log line.
# The alias can trail the deployment by 10-40s (PRISM measured ~40s on one deploy), so poll for up to 60s before calling it failed: a check that fails a good build is worse than no check.
LIVE=""
for i in $(seq 1 20); do
  # A deploy that lands while the edge is still switching can answer a Cloudflare error page for a
  # moment ("error code: 1101"), and jq on that is a parse error under set -e: a good deploy reported
  # as a failed one. Guarded like the agreement loop below, so a non-JSON read means "not yet".
  LIVE="$(curl -s "https://cortex-datum.pages.dev/manifest-files.json?cb=$(date +%s%N)" | jq -r .build 2>/dev/null || true)"
  [ "$LIVE" = "$BUILD_ID" ] && break
  sleep 3
done
if [ "$LIVE" != "$BUILD_ID" ]; then
  echo "deploy: FAILED - production serves $LIVE after 60s, this build is $BUILD_ID" >&2
  exit 1
fi
# The same number has to be readable from the page and from version.json, not only from the manifest:
# a drift check that reads one field has to be able to trust it, and a check that reads nothing must not
# look like a pass. All three are read off production and must agree with the build this run made.
# The alias switches per edge location, so one read can catch one file new and another old - measured
# here at 13:11, when a single read said version.json was still the page. Poll, like the check above,
# and only call it failed after the window closes.
AGREE=""
for i in $(seq 1 20); do
  CB=$(date +%s%N)
  M="$(curl -s "https://cortex-datum.pages.dev/manifest-files.json?cb=$CB" | jq -r .build 2>/dev/null || true)"
  V="$(curl -s "https://cortex-datum.pages.dev/version.json?cb=$CB" | jq -r .build 2>/dev/null || true)"
  P="$(curl -s "https://cortex-datum.pages.dev/?cb=$CB" | sed -n 's/.*<meta name="build" content="\([0-9]*\)".*/\1/p' | head -1)"
  if [ "$M" = "$BUILD_ID" ] && [ "$V" = "$BUILD_ID" ] && [ "$P" = "$BUILD_ID" ]; then AGREE=yes; break; fi
  # Said out loud, not silently retried: a slow deploy should be visible in the log, so nobody has to
  # guess later whether a green was a green or a check that happened to look at the right second.
  echo "deploy: not yet (read $i of 20) - manifest ${M:-nothing}, version.json ${V:-nothing}, page ${P:-nothing}; this build is $BUILD_ID" >&2
  sleep 3
done
if [ -z "$AGREE" ]; then
  echo "deploy: FAILED - after 60s production says manifest ${M:-nothing}, version.json ${V:-nothing}, page ${P:-nothing}; this build is $BUILD_ID" >&2
  exit 1
fi
echo "deploy: production manifest, version.json and page all serve $BUILD_ID"
# Every path the site really serves, and the paths it must refuse. A catch-all 404'd app.js, app.css,
# version.json and manifest-files.json for two minutes on 2026-12-08, and a CORTEX Windows build failed
# because it reads this site's manifest. The manifest path is checked here every single time.
node tools/live-web/check-paths.mjs "https://cortex-datum.pages.dev" || { echo "deploy: FAILED - the site does not serve every path it should" >&2; exit 1; }
# The site's own API routes are Pages Functions, and a static deploy that ships without them looks
# exactly like one that ships with them until something calls them. /api/apk-meta answered the site's
# own 404 page in production on 2026-12-08 while the code and the deployment both said the route
# existed, so this is asserted on every deploy rather than noticed later by whoever reads the card.
node tools/live-web/check-api.mjs "https://cortex-datum.pages.dev" || { echo "deploy: FAILED - the site's own API routes are not answering, so the functions did not ship" >&2; exit 1; }
# The list has to describe the bytes on the wire: a CORTEX Windows build mirrors it and refuses to
# package a site it cannot verify, so a list that disagrees with the bytes blocks that build.
node tools/live-web/check-manifest-hashes.mjs "https://cortex-datum.pages.dev" || { echo "deploy: FAILED - the published file list does not match the served bytes" >&2; exit 1; }
echo "deploy: done - production serves $BUILD_ID"

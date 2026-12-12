#!/usr/bin/env bash
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install gh \
  || { echo "CANNOT MEASURE: this gate cannot measure anything without gh, and that is not a verdict on the deploy"; exit 3; }
# Deploy PRISM's web build and publish the file the download router reads, in one command.
#
# Why this exists: prism/web answered 404 for a whole release cycle because publishing
# prism-web-<build> was a step someone had to remember, and the first time it was forgotten nobody was
# watching the route. The route is a build output, so the deploy ends by dispatching
# prism-web-release.yml, which builds the zip from this tree, refuses to publish unless the zip's
# index.html is byte-identical to the live page, and reads the route back cold. A deploy that cannot
# publish the file fails here instead of shipping a dead download.
#
# Usage: tools/release/deploy-prism.sh v267
#
# Exit codes, the fleet rule:
#   0  pass - the deploy landed and the release behind it published
#   1  fail - nothing shipped, or the deploy itself did not land
#   3  could not measure - the run could not establish one of the two outcomes
#   4  shipped without its release - the site serves this build and the download behind it did not
#      publish. Not 3: this was measured, and it is the worst of the four because something is live.
#      Do not redeploy to fix it; rerun prism-web-release.yml for the build.
# Needs: CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in the environment, gh authenticated for the repo.
set -euo pipefail

# The deploy step, as a function so its two refusals can be watched firing. A refusal nobody has seen
# fire is a refusal that may not work: this file can refuse because wrangler exited non-zero, and it can
# pass a deploy whose bundle shipped into an account whose Functions are not answering - which is a
# NOT VERIFIED, not a red, and the difference is decided in deploy-readback.sh.
deploy_step() {
  WRANGLER_CMD=${WRANGLER_CMD:-npx --yes wrangler@3 pages deploy "$OUT" --project-name "$PROJECT" --branch main --commit-dirty=true}
  # Keep every line wrangler prints, not the last three. On 2026-12-12 a CORTEX deploy published a tree
  # with no Functions bundle and this shape of step reported success: its only evidence was wrangler's
  # exit code and tail -3, and those three lines ("Uploading _routes.json", "Deploying...", "Deployment
  # complete!") are identical whether the bundle went up or not - a green run and a red one on that day
  # printed exactly the same three. The deployment's own address is printed in the lines the tail threw
  # away, and it is the only place the deployment can be asked before the alias is read.
  if ! DEPLOY_OUT=$( $WRANGLER_CMD 2>&1 ); then
    printf '%s\n' "$DEPLOY_OUT" | tail -20
    echo "FAIL: wrangler exited non-zero, so nothing is known about what this deploy published"
    return 1
  fi
  printf '%s\n' "$DEPLOY_OUT" | tail -3
  DEPLOYED_AT=$(printf '%s\n' "$DEPLOY_OUT" | grep -oE "https://[a-z0-9]+\.${PROJECT}\.pages\.dev" | head -1 || true)
  echo "== 3b/6 what the deployment answers at /api/health"
  # The verdict, and the reason a bundle that shipped into a broken account is not a red, lives in
  # deploy-readback.sh so the four deploy paths cannot drift apart. It refuses an empty address itself.
  printf '%s\n' "$DEPLOY_OUT" > /tmp/prism-deploy.txt
  set +e
  bash tools/release/deploy-readback.sh --address "$DEPLOYED_AT" --output /tmp/prism-deploy.txt --probe /api/health 2>&1 | tee /tmp/prism-readback.txt
  RB=${PIPESTATUS[0]}
  set -e
  # 0/1/3 in, one step conclusion out, in one place for every deploy path.
  bash tools/release/gate-exit.sh "PRISM's /api/health read-back" "$RB" /tmp/prism-readback.txt
}

# The two cases, run before anything is built: a wrangler that fails, and a deploy whose bundle shipped
# but whose endpoint refuses - the second must be NOT VERIFIED and exit 0, or an outage would red a good
# deploy. Both are local: the refused endpoint is a loopback port nothing listens on.
if [ "${1:-}" = "--self-test" ]; then
  ST=0
  st_case() { echo "PASS self-test: $*"; }
  st_bad() { echo "SELF-TEST FAIL: $*"; ST=$((ST+1)); }
  printf 'Deployment complete!\n' > /tmp/st-noaddr.txt
  printf 'Uploading Functions bundle\nDeployment complete! Take a peek over at https://abc12345.prism.pages.dev\n' > /tmp/st-ok.txt
  rc=0; ( OUT=/tmp PROJECT=prism WRANGLER_CMD=false deploy_step ) >/dev/null 2>&1 || rc=$?
  [ "$rc" = "1" ] && st_case "a wrangler that exits non-zero refuses (exit 1)" || st_bad "non-zero wrangler wanted exit 1, got $rc"
  rc=0; ( OUT=/tmp PROJECT=prism WRANGLER_CMD='cat /tmp/st-noaddr.txt' deploy_step ) >/dev/null 2>&1 || rc=$?
  [ "$rc" = "1" ] && st_case "an output with no deployment address refuses (exit 1)" || st_bad "no-address wanted exit 1, got $rc"
  # abc12345.prism.pages.dev does not exist, so the probe gets no answer: a bundle that shipped into an
  # endpoint that cannot be reached is NOT VERIFIED, exit 0. If this ever exits 1, an outage would red a
  # good deploy, which is the defect this split exists to prevent.
  rc=0; ( OUT=/tmp PROJECT=prism WRANGLER_CMD='cat /tmp/st-ok.txt' deploy_step ) >/dev/null 2>&1 || rc=$?
  [ "$rc" = "0" ] && st_case "a bundle that shipped into an endpoint that does not answer is NOT VERIFIED (exit 0)" || st_bad "not-verified wanted exit 0, got $rc"
  rm -f /tmp/st-noaddr.txt /tmp/st-ok.txt /tmp/prism-deploy.txt
  [ "$ST" = "0" ] && { echo "selftest passed: 3 cases"; exit 0; }
  echo "SELF-TEST FAIL: $ST case(s)"; exit 1
fi

echo "== 3/6 deploy"
if [ "${SKIP_UPLOAD:-0}" = "1" ]; then
  echo "   skipped: the site already serves these exact bytes"
else
  deploy_step
fi

echo "== 4/6 wait for the alias to serve these bytes"
WANT=$(sha256sum "$OUT/index.html" | cut -d' ' -f1)
for i in $(seq 1 12); do
  GOT=$(curl -fsS "https://${PROJECT}-axd.pages.dev/" | sha256sum | cut -d' ' -f1)
  if [ "$GOT" = "$WANT" ]; then echo "   alias serves $GOT"; break; fi
  echo "   alias still on $GOT, waiting (attempt $i of 12)"; sleep 5
  [ "$i" = 12 ] && { echo "FAIL: the alias never served $WANT"; exit 1; }
done
# A deploy without its Functions bundle answers /api/* with the shell page: a 200 that curl -f accepts.
# assert-pages-api.sh fails on HTML, on a 404, on a 5xx, and on a non-JSON body, so this line is the proof
# the bundle shipped, not that the site is up.
bash tools/release/assert-pages-api.sh "https://${PROJECT}-axd.pages.dev" /api/health --expect-json

echo "== 4a/6 what the host actually serves is what was built"
# check-cache-version.mjs --post compares the SERVED bytes - the page, the worker and one pack - against
# the bytes on disk, plus the served cache name against the build's. The step above proves the alias
# serves this index.html; this proves the rest of the app came with it, and that the host is not serving
# an older tree under a newer page. It existed and nothing in the repo ever called it, which is how a page
# whose first 512 bytes were raw CSS shipped tonight: every gate read the tree, none read the host.
# It runs here, after the deploy and before the release, so a deploy that shipped half a tree stops with
# the site live and the download unpublished rather than after both.
node tools/release/check-cache-version.mjs --post "$OUT" "https://${PROJECT}-axd.pages.dev" \
  || { echo "FAIL: the host does not serve the bytes this deploy built; the site is live and the download behind it is not published"; exit 4; }

echo "== 4b/6 /version.json answers JSON, and the page agrees with it"
# A drift check reads /version.json and expects JSON. Without the file the site's fallback serves the
# page: a 200 with 640 KB of HTML, which looks like a hit and parses as nothing. So this reads the live
# URL, requires it to parse, and requires the file and the page stamp to be the same number.
VJ=""; VJB=""
# The alias can start serving the new index a second or two before /version.json, and one read of the
# other file failed a deploy whose bytes were already correct. Read until the two agree, and fail only
# when the retries run out.
for i in $(seq 1 6); do
  VJ=$(curl -fsS "https://${PROJECT}-axd.pages.dev/version.json" || true)
  printf '%s' "$VJ" | jq -e . >/dev/null 2>&1 \
    || { echo "FAIL: /version.json did not answer JSON: $(printf '%s' "$VJ" | head -c 160)"; exit 1; }
  VJB=$(printf '%s' "$VJ" | jq -r '.build // empty')
  [ "$VJB" = "$B" ] && break
  echo "   /version.json still answers '$VJB', waiting (attempt $i of 6)"
  sleep 3
done
[ "$VJB" = "$B" ] || { echo "FAIL: /version.json answers build '$VJB', not $B"; exit 1; }
# The stamp is read by tools/release/stamp-id.mjs, the one reader for the id's shape. A digits-only
# pattern here turned a v92be51a page into "v92" and then reported the page as disagreeing with
# /version.json about a build that was in fact correct.
curl -fsS "$LIVE_BASE/" -o /tmp/live-page.html
PAGEB=$(node tools/release/stamp-id.mjs --page /tmp/live-page.html) \
  || { echo "FAIL: the live page carries no build id, so there is nothing to compare with /version.json"; exit 1; }
[ -n "$PAGEB" ] || { echo "FAIL: the live page carries no build id, so there is nothing to compare with /version.json"; exit 1; }
[ "$VJB" = "$B" ] || { echo "FAIL: /version.json answers build '$VJB', not $B"; exit 1; }
[ "$PAGEB" = "$VJB" ] || { echo "FAIL: the page carries '$PAGEB' while /version.json says '$VJB'"; exit 1; }
echo "   /version.json answers JSON build=$VJB, the page carries $PAGEB"

echo "== 5/6 publish prism-web-${B} and prove the route (CI, not memory)"
# A deploy and the release behind it are two outcomes, not one. This script used to end with a single
# exit code for both, and on 10 Dec 2026 that produced the bad half twice in one afternoon: vc3c9c83
# went live and its release step died on an HTTP 422, so the site served a build with no download
# behind it and the run read as "deploy failed" - inviting the next reader to redeploy something
# already live. So the release half runs in its own shell with its own verdict, and both are printed.
REL=PASS
( set -euo pipefail
START=$(date -u +%s)
# The release checks the tree out at the commit that deployed these bytes: the build id is a hash of
# the tree, so cutting the release from a later main stamps a different id and the build step refuses
# it. This script deploys from a checkout, so its own HEAD is that commit.
SC="$(git rev-parse HEAD 2>/dev/null || true)"
test -n "$SC" || { echo "FAIL: this deploy cannot name the commit it is deploying, so the release would have no tree to cut"; exit 1; }
gh workflow run prism-web-release.yml --repo "$REPO" -f build="$B" -f source_commit="$SC" \
  || { echo "FAIL: could not dispatch the web release workflow for $B"; exit 1; }
ID=""
for i in $(seq 1 24); do
  ID=$(gh run list --repo "$REPO" --workflow prism-web-release.yml --limit 1 \
        --json databaseId,createdAt \
        --jq ".[0] | select((.createdAt | fromdateiso8601) >= ($START - 60)) | .databaseId")
  [ -n "$ID" ] && break
  sleep 5
done
[ -n "$ID" ] || { echo "FAIL: no new prism-web-release run appeared after the dispatch, so nothing proved the route"; exit 1; }
echo "   run $ID"
# gh run watch calls a run that GitHub has not registered yet a failure: it prints
# "failed to get run: HTTP 404" and exits non-zero, so a healthy dispatch reads as a failed
# release. Poll instead, and keep "not registered yet" apart from "finished badly": a 404 is
# not-yet, a conclusion other than success is the failure, and the message names both.
CONC=""
for i in $(seq 1 120); do
  R=$(gh run view "$ID" --repo "$REPO" --json status,conclusion 2>/dev/null || true)
  if [ -n "$R" ]; then
    ST=$(printf '%s' "$R" | jq -r '.status // empty')
    if [ "$ST" = "completed" ]; then CONC=$(printf '%s' "$R" | jq -r '.conclusion // "unknown"'); break; fi
  fi
  sleep 5
done
# A timeout here is "not concluded yet", not "no download". The release's own route wait runs to twenty
# minutes, so a healthy release outlives this ten-minute window: on 2026-12-12 runs 48961884899 and
# 48966451737 both went red here while the release they had dispatched published its zip minutes later and
# the router answered it, and this step told the reader the site was live with nothing behind it. The
# download is a fact that can be read in a second, so it is read instead of inferred.
if [ -z "$CONC" ]; then
  ZIPNAME="prism-$B-web.zip"
  HAVE=$(gh api "repos/$REPO/releases/tags/prism-web-$B" 2>/dev/null \
         | jq -r --arg n "$ZIPNAME" '.assets[]? | select(.name == $n) | .name' | head -1 || true)
  if [ "$HAVE" = "$ZIPNAME" ]; then
    echo "   run $ID has not concluded yet, but prism-web-$B already carries $ZIPNAME: the download is published and"
    echo "   the route proof is that run's to report - it goes red itself if the route never points at $B"
    exit 0
  fi
  echo "FAIL: the web release run $ID reported no conclusion in ten minutes and prism-web-$B carries no $ZIPNAME, so the site is live with nothing to download"
  exit 1
fi
if [ "$CONC" != "success" ]; then
  echo "FAIL: the web release run $ID finished '$CONC', so prism/web may not be serving $B"
  gh run view "$ID" --repo "$REPO" --log-failed 2>/dev/null | tail -30
  exit 1
fi
echo "   run $ID concluded success"

echo "== 6/6 route"
NUM=${B#v}
GOTV=$(curl -s "https://aethon-dl.aethongroup.workers.dev/version/prism/web?refresh=1" | tee /tmp/webroute.json | jq -r '.version // empty')
test "$GOTV" = "$NUM" || { echo "FAIL: prism/web answers version '$GOTV', not $NUM"; head -c 300 /tmp/webroute.json; echo; exit 1; }
echo "PASS: $B deployed and prism/web answers version $GOTV (run $ID)"
) || REL=FAIL
echo "OUTCOME deploy: PASS - $B is live on https://${PROJECT}-axd.pages.dev"
echo "OUTCOME release: $REL - prism-web-$B"
if [ "$REL" != "PASS" ]; then
  echo "FAIL: the deploy published $B and the release behind it did not publish, so the site is live with no download behind it. That is not a failed deploy - do not redeploy to fix it. Rerun prism-web-release.yml for $B."
  exit 4
fi

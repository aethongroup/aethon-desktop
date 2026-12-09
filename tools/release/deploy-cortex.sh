#!/usr/bin/env bash
# Deploy CORTEX's web build, static and Functions, and prove what the host serves afterwards.
#
# Why this exists: cortex-datum was deployed from a working tree on somebody's machine for its last
# two releases - the 09:55 build came from commit 91ad6057, which exists in no ref - so the live site
# was ahead of main and nobody could reproduce it. A surface that ships this way is one bad deploy from
# being unrecoverable. This script deploys the committed tree, with the Functions beside it, and reads
# the bytes back from the host rather than trusting the upload.
#
# Usage: tools/release/deploy-cortex.sh
# Needs: CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in the environment.
set -euo pipefail
SITE=cortex/site-src
OUT="$SITE/public"
PROJECT=cortex-datum
BASE="https://${PROJECT}.pages.dev"
fail() { echo "FAIL: $*"; exit 1; }

echo "== 1/5 the tree is the build we mean to ship"
[ -s "$OUT/wall-blur.png" ] || fail "the tree carries no wall-blur.png, so the wallpaper fix is not in it"
grep -q 'wall-blur\.png' "$OUT/app.css" || fail "app.css does not reference wall-blur.png"
V=$(jq -r .build "$OUT/version.json")
grep -q "cortex-${V}" "$OUT/sw.js" || fail "version.json says build $V and sw.js does not agree"
cmp -s "$OUT/auth.html" tools/release/datum-auth-page.html || fail "/auth is not the shared template"
[ -s "$SITE/functions/api/health.js" ] || fail "there is no Functions tree beside the site, and a deploy without it is a site with no API"
echo "   build $V, wallpaper mask present, /auth is the template, Functions present"

echo "== 2/5 deploy the static build with its Functions"
( cd "$SITE" && npx --yes wrangler@3 pages deploy public --project-name "$PROJECT" --branch main --commit-dirty=true | tail -3 )

echo "== 3/5 the host serves these exact app.css bytes"
WANT=$(sha256sum "$OUT/app.css" | cut -d' ' -f1)
GOT=""
for i in $(seq 1 12); do
  GOT=$(curl -fsS "$BASE/app.css" | sha256sum | cut -d' ' -f1) || GOT=""
  [ "$GOT" = "$WANT" ] && break
  sleep 5
done
[ -n "$GOT" ] || GOT="(no answer)"
[ "$GOT" = "$WANT" ] || fail "the host serves $GOT for app.css, not $WANT"
echo "   app.css $GOT"

echo "== 4/5 the mask answers as an image"
MASK=$(curl -fsS -o /dev/null -w '%{http_code} %{content_type} %{size_download}' "$BASE/wall-blur.png") || MASK="000"
case "$MASK" in
  "200 image/png 41955") echo "   wall-blur.png $MASK" ;;
  *) fail "wall-blur.png answered '$MASK', and it has to be a 200 image of 41,955 bytes" ;;
esac

echo "== 5/5 the build ids and /auth on the host"
curl -fsS "$BASE/version.json" | jq -e --arg b "$V" '.build==$b' >/dev/null || fail "the host's version.json is not build $V"
curl -fsS "$BASE/sw.js" | grep -q "cortex-${V}" || fail "the host's sw.js is not at cortex-$V"
SERVED_AUTH=$(curl -fsS "$BASE/auth" | sha256sum | cut -d' ' -f1)
WANT_AUTH=$(sha256sum tools/release/datum-auth-page.html | cut -d' ' -f1)
[ "$SERVED_AUTH" = "$WANT_AUTH" ] || fail "/auth serves $SERVED_AUTH, not the template $WANT_AUTH"
echo "   version.json and sw.js agree on $V, /auth is the template"
echo "done: $BASE serves build $V"

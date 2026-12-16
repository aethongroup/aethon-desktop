#!/bin/sh
# Scheduled check: the APK copy on almahdy-get.
#
# Runs hourly as the wake wakeschedule-01M9AM3GBJX0Q2K94F0EPKFX5C, which first runs the datum
# version check, deploys the site on an upward pin, and then runs this. The wake's prompt says what
# to do with each outcome. This file is the canonical copy; the machine that runs it calls
# /downloads/almahdy-get-refresh/refresh.sh, so a change here has to be copied there or the wake
# keeps running the old one.
#
# The Cloudflare token is read from /downloads/.cf_token at run time. Nothing in this file holds a
# secret.
# Keep the APK copy on almahdy-get current, and never hand out a stale one.
#
# The page hands out the copy it carries only while the feed still names that copy by version and
# hash; otherwise it links the release route. So a stale copy is safe, but it puts our download host
# in the Sheikh's address bar, which is the thing this copy exists to avoid. Run this on every
# release: it exits without deploying when the copy already matches.
set -e
SITE=/downloads/almahdy-get
FEED=https://datum-dl.pages.dev/versions.json
ROW=$(curl -s --max-time 20 "$FEED" | jq -c '.products.almahdy.platforms.android')
VER=$(printf '%s' "$ROW" | jq -r '.version')
FILE=$(printf '%s' "$ROW" | jq -r '.file')
SHA=$(printf '%s' "$ROW" | jq -r '.sha256')
SIZE=$(printf '%s' "$ROW" | jq -r '.size')
[ -n "$VER" ] && [ "$VER" != "null" ] || { echo "REFUSING: the feed has no almahdy android row"; exit 1; }
CUR=$(jq -r '.version // "none"' "$SITE/copy.json" 2>/dev/null || echo none)
if [ "$CUR" = "$VER" ]; then echo "copy is current at $VER"; exit 0; fi
TMP=$(mktemp)
curl -sL --max-time 300 -o "$TMP" "https://datum-dl.pages.dev/latest/almahdy/android"
GOT=$(sha256sum "$TMP" | cut -d' ' -f1)
if [ "$GOT" != "$SHA" ]; then rm -f "$TMP"; echo "REFUSING: the file hashes $GOT, the feed says $SHA"; exit 1; fi
rm -f "$SITE"/*.apk
mv "$TMP" "$SITE/$FILE"
printf '{"version":"%s","file":"%s","size":%s,"sha256":"%s"}\n' "$VER" "$FILE" "$SIZE" "$SHA" > "$SITE/copy.json"
cd "$SITE"
CLOUDFLARE_API_TOKEN=$(cat /downloads/.cf_token) CLOUDFLARE_ACCOUNT_ID=958e5017e0e74e6858938ea978382ae9 \
  npx --yes wrangler@4.171.0 pages deploy . --project-name=almahdy-get --branch=main \
    --commit-hash "$(git rev-parse HEAD)" \
    --commit-dirty=$([ -z "$(git status --porcelain)" ] && echo false || echo true) 2>&1 | tail -3
COMMIT=$(git rev-parse HEAD)
# The host's own record of what it just took. A deployment that cannot name its commit, or that says the
# tree was dirty, is not evidence of what it published. This line and the flag above are one change:
# until 2026-12-14 these scripts told the host the tree was dirty whatever was true, so no readback could
# have caught anything, and the fix without this check would be the same defect with better manners.
REC=$(curl -sS -H "Authorization: Bearer $(cat /downloads/.cf_token)" \
  "https://api.cloudflare.com/client/v4/accounts/958e5017e0e74e6858938ea978382ae9/pages/projects/almahdy-get/deployments?per_page=1")
python3 - "$REC" "$COMMIT" <<'PYCHK'
import json, sys
d = json.loads(sys.argv[1])
m = (d["result"][0]["deployment_trigger"]["metadata"] if d.get("result") else {})
bad = []
if (m.get("commit_hash") or "") != sys.argv[2]:
    bad.append("the host records commit %s and this tree is %s" % (m.get("commit_hash") or "none", sys.argv[2]))
if m.get("commit_dirty") not in (False, "false"):
    bad.append("the host says the tree this deployment published was dirty (%s)" % (m.get("commit_dirty"),))
if bad:
    sys.exit("DEPLOY RECORD FAILED: " + "; ".join(bad))
print("host record: commit %s, tree clean" % sys.argv[2])
PYCHK

echo "deployed $VER ($FILE, $GOT)"

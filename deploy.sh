#!/bin/sh
# Nur pre-deploy gate + deploy.
# Usage: ./deploy.sh [branch]   (default: main = production)
set -e
cd "$(dirname "$0")"

echo "-- syntax"
node --check app.js
node --check prayer.js
node --check prayer-ui.js
node --check adhkar-ui.js
node --check ramadan-ui.js
node --check sw.js

echo "-- mushaf word-count assertion (all 604 pages)"
python3 ../check_mushaf.py
echo "-- story reference gate (all stories)"
node check_stories.js
echo "-- prophet reference gate (every ayah that names a prophet is in his story)"
node check_prophet_refs.js
echo "-- prophet name gate (a prophet named in a story's prose is named in its verses)"
node check_prophet_names.js
echo "-- search index gate (diacritic-free == vocalised)"
node check_search.js
echo "-- hadith card language gate"
node check_hadith.js
echo "-- chunked hadith data (head + 7 collections = the pack, no losses, no duplicates)"
node check_hadith_split.js
echo "-- ramadan gating (shifted clock)"
node check_gating.js

BRANCH="${1:-main}"

echo "-- build stamp"
STAMP_LINE="$(python3 stamp.py)"
echo "$STAMP_LINE"
STAMP="$(printf '%s' "$STAMP_LINE" | cut -d' ' -f1)"
BUILD="$(printf '%s' "$STAMP_LINE" | cut -d' ' -f2)"

echo "-- desktop manifest + build.json"
python3 desktop_manifest.py . /tmp/nur-files.json
python3 desktop_manifest.py --build-json /tmp/nur-files.json build.json "$STAMP" "$BUILD" "$BRANCH"

# The site publishes its own manifest, so a package can read the deployment it is packaging instead
# of a file someone remembered to update. Written after the manifest and build.json, so it describes
# exactly the files in this cut; it is not itself in the manifest, and its digest covers the app files.
python3 - <<'PYJSON'
import io, json
man = json.load(io.open('/tmp/nur-files.json', encoding='utf-8'))
b = json.load(io.open('build.json', encoding='utf-8'))
out = dict(files=man['files'], count=man['count'], bytes=man['bytes'],
           build=dict(stamp=b.get('stamp'), build=b.get('build'), branch=b.get('branch'),
                      count=b.get('files'), bytes=b.get('bytes'), digest=b.get('digest')))
io.open('nur-files.json', 'w', encoding='utf-8').write(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print('published nur-files.json: %s files, %s bytes, digest %s' % (out['count'], out['bytes'], str(out['build']['digest'])[:16]))
PYJSON

# The whole directory used to be uploaded, so the site published deploy.sh, stamp.py,
# the gates and the patch scripts. Only the allowlist is uploaded now: the cut
# manifest plus _headers (Cloudflare consumes it, so it must be uploaded and is never
# served) and build.json. stage_upload.py refuses to run when the tree holds a file
# that is on neither the allowlist nor deploy-dev-files.txt, so a new app file cannot
# vanish from the site and a new tool file cannot be published by accident.
#
# build.json is the one served file this repository cannot reproduce: it is written
# here, per deploy, with this cut's stamp, digest and the immutable address that does
# not exist until the upload finishes. Do not go looking for its live bytes in git.
echo "-- stage the allowlist"
python3 stage_upload.py . /tmp/nur-files.json .upload

# keep the wrangler log: it carries this deploy's own immutable address, which is what
# the desktop manifest names so a package can be cut later against these exact bytes
deploy_once() {
  rm -rf .wrangler
  CLOUDFLARE_API_TOKEN="$(cat /home/sandbox/.vault/cloudflare-pages-token-aethon-pages-deploy-b80b35/password)" \
  CLOUDFLARE_ACCOUNT_ID=958e5017e0e74e6858938ea978382ae9 \
  npx --yes wrangler@3 pages deploy .upload --project-name=nur --branch="$BRANCH" --commit-dirty=true 2>&1
}

echo "-- deploy pass 1 to $BRANCH (learn this build's immutable address)"
DEPLOY_LOG="$(deploy_once)"
printf '%s\n' "$DEPLOY_LOG" | tail -6
DEPLOY_URL="$(printf '%s\n' "$DEPLOY_LOG" | grep -oE 'https://[a-z0-9]+\.nur-bpc\.pages\.dev' | head -1)"
echo "deployment url: $DEPLOY_URL"

# build.json is uploaded inside the snapshot, so it cannot name its own address: that
# address does not exist until the upload is done. Pass 2 uploads a tree whose only
# change is build.json carrying pass 1's address. build.json is excluded from the
# desktop manifest, so pass 1's address and the alias serve identical app files, and
# anyone regenerating a manifest can pin the exact bytes instead of an alias that moves.
if [ -n "$DEPLOY_URL" ]; then
  python3 desktop_manifest.py --build-json /tmp/nur-files.json build.json "$STAMP" "$BUILD" "$BRANCH" "$DEPLOY_URL"
  echo "-- stage the allowlist again (build.json now names $DEPLOY_URL)"
  python3 stage_upload.py . /tmp/nur-files.json .upload
  echo "-- deploy pass 2 to $BRANCH (build.json now names $DEPLOY_URL)"
  DEPLOY_LOG2="$(deploy_once)"
  printf '%s\n' "$DEPLOY_LOG2" | tail -4
  DEPLOY_URL2="$(printf '%s\n' "$DEPLOY_LOG2" | grep -oE 'https://[a-z0-9]+\.nur-bpc\.pages\.dev' | head -1)"
  echo "alias now serves: $DEPLOY_URL2 (same app files as $DEPLOY_URL)"
else
  echo "!! no deployment url was parsed from the wrangler output; build.json carries no address"
fi

# The desktop package proves it fetched the build we tested by matching every file
# against aethon-desktop/nur-desktop/nur-files.json. That manifest must never lag the
# site, so every deploy regenerates it and compares it to the committed one: drift is
# caught here, at the moment it is created, instead of failing the next desktop build
# against a site that is perfectly fine.
echo "-- desktop manifest"
python3 desktop_manifest.py . /tmp/nur-files.json
# Two things here are fatal rather than printed, because each leaves the committed fallback in
# aethon-desktop with nothing to be refreshed from, and a fallback that lags the site is how one cut's
# bytes ship under another cut's name: no deployment url, so the cut cannot say where its own manifest
# is, and a deployment that publishes no nur-files.json of its own. The deployment is what is served,
# so its manifest is what this cut is held against.
if [ -z "$DEPLOY_URL" ]; then
  echo "FAIL: no deployment url was parsed from the wrangler output, so this cut cannot be held against the deployment it just published"
  exit 1
fi
python3 deploy_url.py /tmp/nur-files.json "$DEPLOY_URL"
if ! curl -fsSL --max-time 20 "$DEPLOY_URL/nur-files.json" -o /tmp/nur-files-deployed.json; then
  echo "FAIL: $DEPLOY_URL publishes no nur-files.json, so the committed fallback has nothing to be refreshed from"
  exit 1
fi
python3 desktop_manifest.py --check /tmp/nur-files-deployed.json /tmp/nur-files.json \
  || { echo "FAIL: the deployment's own manifest and the tree this cut published disagree, so the fallback would be refreshed from bytes nobody built"; exit 1; }
echo "   this cut against the deployment's own manifest, $DEPLOY_URL/nur-files.json"

# The committed copy in aethon-desktop is a pin, not the source of truth, so a difference from it is
# reported and does not fail a deploy whose own manifest has already been proved against the deployment.
if curl -fsSL --max-time 20 https://raw.githubusercontent.com/aethongroup/aethon-desktop/main/nur-desktop/nur-files.json -o /tmp/nur-files-committed.json; then
  python3 desktop_manifest.py --check /tmp/nur-files-committed.json /tmp/nur-files.json || true
else
  echo "!! could not read the committed manifest from GitHub"
  echo "!! before any desktop build, run: python3 desktop_manifest.py . /tmp/nur-files.json and compare by hand"
fi

# Every cut keeps its own manifest. /tmp/nur-files.json is overwritten by the next
# deploy, and without this the only record of what a package was built from is the
# stamp plus a few markers - which is how v91's manifest was lost.
echo "-- archive this cut's manifest"
mkdir -p ../manifests
cp /tmp/nur-files.json "../manifests/$STAMP.json"
python3 - "$STAMP" "$BUILD" "$DEPLOY_URL" <<'PY'
import io, json, sys
# this must never be able to fail a deploy, and must never paste a manifest into the index
stamp, build, url = sys.argv[1], sys.argv[2], sys.argv[3]
try:
    d = json.load(io.open('/tmp/nur-files.json', encoding='utf-8'))
    dig = ''
    try:
        dig = str(json.load(io.open('build.json', encoding='utf-8')).get('digest', ''))[:16]
    except Exception:
        pass
    row = '| %s | %s | %s | %s | %s | %s |' % (
        stamp, build, d.get('count', ''), d.get('bytes', ''), dig, url or '')
    if row.startswith('| nur-web-') and len(row) < 400 and row.count('|') == 7:
        io.open('../manifests/index.md', 'a', encoding='utf-8').write(row + '\n')
        print('   archived', stamp)
    else:
        print('!! refused to append a malformed row:', row[:120])
except Exception as e:
    print('!! manifest archive skipped:', e)
PY

# Proof, not intent: the tooling the site used to publish must be gone. This checks
# the immutable address of this deploy, so it reads the bytes just uploaded rather
# than an alias that may still be settling.
# Two addresses, because the check and the thing being checked must not be the same address.
# The allowlist is proven on the immutable snapshot of this upload, but a person reads the alias,
# and Cloudflare's edge can keep serving a file the deployment no longer contains: on 09 Dec the
# immutable address answered 404 for all nineteen of these while the alias still returned eight of
# them from cache (cf-cache-status: HIT, age 731, cache-control: public, s-maxage=604800). The old
# check queried only the immutable address, so it passed while the site was still handing them out.
# The alias half therefore prints the cache headers, and a cached 200 fails this gate.
# Exit codes are distinct on purpose: 1 means the allowlist failed (our upload is wrong),
# 2 means the upload is clean and only Cloudflare is still holding an old answer. A pipeline
# must not read those as the same fact, so it must not see the same number.
echo "-- leak check: tooling must not be served, on the deployment and on the alias"
CHECK_URL="${DEPLOY_URL2:-$DEPLOY_URL}"
ALIAS_URL="https://nur-bpc.pages.dev"
[ "$BRANCH" = "merged" ] && ALIAS_URL="https://merged.nur-bpc.pages.dev"
LEAK_TOOLING="cut.sh deploy.sh stamp.py deploy_url.py check_stories.js check_search.js check_hadith.js check_hadith_split.js check_gating.js diag2.js _patch_fs.py credits-adhan.txt data.json proof-basmala.html desktop_manifest.py stage_upload.py deploy-dev-files.txt build_adhkar.py make_mark.py patch_adhkar.py"
if [ -z "$CHECK_URL" ]; then
  echo "!! no deployment address was parsed, so the leak check could not run; check by hand"
else
  # Read the origin, not Cloudflare's edge copy: without a cache-buster every file that
  # changes looks like a leak until the edge copy ages out, and an exit 2 you learn to ignore
  # is how a real leak gets missed. The cached copy is left to age out on its own.
  CB="cb=$(date +%s)-$$"
  LEAK=0
  ALIAS_LEAK=0
  RAY=""
  MAXAGE=0
  HDR="$(mktemp)"
  for p in $LEAK_TOOLING; do
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$CHECK_URL/$p?$CB" || echo ERR)"
    case "$code" in
      404|410) echo "   ok       $p -> $code  (deployment)" ;;
      *) echo "   FAIL     $p -> $code  (deployment)"; LEAK=1 ;;
    esac
    acode="$(curl -s -D "$HDR" -o /dev/null -w '%{http_code}' --max-time 20 "$ALIAS_URL/$p?$CB" -H 'Cache-Control: no-cache' || echo ERR)"
    CACHE_ST="$(grep -i '^cf-cache-status:' "$HDR" 2>/dev/null | tr -d '\r' | sed 's/^[^:]*: *//')"
    AGE="$(grep -i '^age:' "$HDR" 2>/dev/null | tr -d '\r' | sed 's/^[^:]*: *//')"
    CC="$(grep -i '^cache-control:' "$HDR" 2>/dev/null | tr -d '\r' | sed 's/^[^:]*: *//')"
    RAY="$(grep -i '^cf-ray:' "$HDR" 2>/dev/null | tr -d '\r' | sed 's/^[^:]*: *//')"
    case "$acode" in
      404|410) echo "   ok       $p -> $acode  (alias, cache=${CACHE_ST:-none} age=${AGE:-0})" ;;
      *) echo "   CACHED   $p -> $acode  (alias, cache=${CACHE_ST:-none} age=${AGE:-0} node=${RAY:-unknown} cache-control=${CC:-none})"
         ALIAS_LEAK=$((ALIAS_LEAK + 1))
         case "$AGE" in
           ''|*[!0-9]*) ;;
           *) if [ "$AGE" -gt "$MAXAGE" ]; then MAXAGE="$AGE"; fi ;;
         esac ;;
    esac
  done
  rm -f "$HDR"
  if [ "$LEAK" = "1" ]; then
    echo "!! tooling is still in the deployment at $CHECK_URL: the allowlist did not take effect"
    exit 1
  fi
  if [ "$ALIAS_LEAK" != "0" ]; then
    echo "!! the deployment is clean, but $ALIAS_URL still serves $ALIAS_LEAK of these paths from Cloudflare's edge cache"
    echo "!! edge node ${RAY:-unknown}, oldest cached copy ${MAXAGE}s old; they are not in this deployment and they age out"
    echo "!! with the cached copy - nothing in this script can purge them. Exit 2, not 1: the upload is not the problem."
    exit 2
  fi
  echo "-- allowlist verified on $CHECK_URL and on $ALIAS_URL"
fi

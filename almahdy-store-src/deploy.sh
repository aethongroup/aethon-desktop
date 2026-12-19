#!/bin/sh
# Guarded deploy for the Mahdy store. Refuses to upload if the worker is missing,
# and fails loudly if the API is not answering after the deploy.
set -e
D=${D:-/tmp/dist}
# النشر مش حاجة بتحصل لوحدها. من غير --publish السكربت بيشغّل كل الفحوصات ويقف قبل الرفع،
# لأن تجربة "هل بيرفض؟" اللي تقدر توصل للرفع مش تجربة، هي نشر. حصلت مرة: ١٤ ديسمبر.
PUBLISH=0
for a in "$@"; do [ "$a" = "--publish" ] && PUBLISH=1; done
# A PUBLISH FROM A DIRTY TREE IS REFUSED HERE, BEFORE ANYTHING IS UPLOADED. On 14 December the live page
# carried build t268-load-size and no branch, tag or commit anywhere held it: the deploy ran from a working
# tree that was never committed, so the only copy was the bytes the edge served. The script already asked the
# host whether the tree was dirty and failed afterwards if it was - which tells you the upload happened and
# nobody can reproduce it. This asks first, and the answer stops the publish.
#
# It is checked against the repository this script lives in, not the caller's directory: the source that gets
# built into /tmp/dist is this tree, so this is the tree whose cleanliness means anything.
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
# The repository root, once, because two things below need it from a script that runs inside the product directory:
# the shared assert and the provenance recorder. Both were relative paths first, and both silently failed.
REC_ROOT="${GITHUB_WORKSPACE:-$(git -C "$HERE" rev-parse --show-toplevel 2>/dev/null || echo "$HERE")}"
DIRTY=$(git -C "$HERE" status --porcelain --untracked-files=no 2>/dev/null || echo "NOT A GIT CHECKOUT")
if [ -n "$DIRTY" ]; then
  if [ "$PUBLISH" = "1" ]; then
    echo "STOP: the source tree has uncommitted changes, so what this would publish is in no commit:"
    printf '%s\n' "$DIRTY" | head -20
    echo "  Commit them (or stash them) and run again. A publish from a dirty tree is how the live page came"
    echo "  to exist with no source on 14 December; this refusal is before the upload, not after it."
    exit 14
  fi
  echo "note: the source tree has uncommitted changes, so --publish would refuse:"
  printf '%s\n' "$DIRTY" | head -10
fi
TOK=${TOK:-/home/sandbox/.vault/cloudflare-pages-deploy-token-mahdy-d41635/password}
ACCT=958e5017e0e74e6858938ea978382ae9
# The project this script publishes to, and the host it then verifies against. Both come from PROJECT,
# because a gate needs a store of its own: a preview project the harness can wipe and reseed, so a gate
# never needs a human's production session and can never damage the day-job data. The default is the
# production pair, so an ordinary run is unchanged.
PROJECT=${PROJECT:-almahdy-store}
BASE=${BASE:-https://${PROJECT}.pages.dev}
need="index.html _worker.js version.json sw.js manifest.webmanifest icon-192.png icon-512.png apple-touch-icon.png mark-512.png _routes.json"
for f in $need; do [ -s "$D/$f" ] || { echo "STOP: $f missing or empty in $D"; exit 1; }; done
[ -s "$D/fonts/fonts.css" ] || { echo "STOP: fonts missing"; exit 1; }
# The worker must name the build this tree is deploying. Its cache name is derived at build time
# (sw.src.js carries mahdy-__BUILD__ and build.py substitutes the build label), so a mismatch here
# means the tree was assembled by hand or built for a different label - and a worker pointing at
# another build's cache never deletes the one a returning browser already has.
B=$(sed -e 's/.*"b": *"//' -e 's/".*//' "$D/version.json")
SWC=$(sed -n "s/.*const C='\([^']*\)'.*/\1/p" "$D/sw.js" | head -1)
[ "$SWC" = "mahdy-$B" ] || { echo "STOP: sw.js names cache '$SWC' but this build is mahdy-$B, so a returning browser would keep the previous build"; exit 7; }
echo "sw cache guard ok: $SWC"
[ -s "$D/tess/ara.traineddata" ] || { echo "STOP: tess missing"; exit 1; }
# الهوية: الشجرة دي لازم تكون عدّت على buildstamp.py، وإلا اللي بيتنشر علامة مش بناء.
# النسخة اللي فاتت نشرت main مرة من غير أي id، فالحية بقيت بلا هوية ومحدش يقدر يقارنها
# بالـ APK. الباب ده بيتقفل هنا.
ID=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("id") or "")' "$D/version.json")
[ -n "$ID" ] || { echo "STOP: version.json carries no content id - this tree never passed buildstamp.py. Run: python3 buildstamp.py --dir $D"; exit 8; }
echo "content id $ID"
# نفس البوابات اللي الوركفلو بيشغّلها، عشان المسار اليدوي ما يكونش باب خلفي.
node gate/lint-edits.mjs "$D/index.html" "$D/_worker.js" "$D/sw.js" || { echo "STOP: a line in the built tree looks like a half-finished edit"; exit 9; }
node gate/routegate.mjs "$D/index.html" "$D/_worker.js" || { echo "STOP: a route this product claims is not reachable in the built bytes"; exit 9; }
# A gate that could not look must not report a verdict about what it did not look at. gate/smoke.mjs exits 3
# when no browser answered on the debug port, and this line used to turn that into "STOP: the built page does
# not render a login" - a sentence that sends the reader to the page, about a page nothing looked at.
# Measured 2026-12-17, run 50053941527: "CANNOT MEASURE: no browser answered on the debug port within 15s, so
# nothing was measured" followed by that STOP, and the same bytes published on the next run untouched. 3 now
# passes through as COULD-NOT-RUN on its own exit code, and nothing is published.
rc=0; node gate/smoke.mjs --file "$D/index.html" || rc=$?
if [ "$rc" = 3 ]; then echo "COULD-NOT-RUN: the smoke gate could not measure the page (no browser answered), so nothing here is a verdict about the built page and nothing was published"; exit 6; fi
[ "$rc" = 0 ] || { echo "STOP: the built page does not render a login"; exit 9; }
rc=0; node gate/bootguard.mjs --file "$D/index.html" || rc=$?
if [ "$rc" = 3 ]; then echo "COULD-NOT-RUN: the boot guard could not measure the page (no browser answered), so nothing here is a verdict about the built page and nothing was published"; exit 6; fi
[ "$rc" = 0 ] || { echo "STOP: a throw while loading leaves a blank page"; exit 9; }
[ -s "$TOK" ] || { echo "STOP: no deploy token file"; exit 1; }
echo "dist ok: $(ls "$D" | tr '\n' ' ')"
# الرفع: فشل wrangler كان بيتوه في `| tail -3`، فالاسكربت كان بيكمّل ويطمن على حيّة
# هي أصلاً البيلد اللي هو عايزه، ويقول "deploy verified" من غير ما يرفع حاجة. النتيجة كانت
# إن سكربت نشر ما نشرش، وقال إنه نشر. الحالة بقت من الرفع نفسه.
WANT=$(sed -e 's/.*"b": *"//' -e 's/".*//' "$D/version.json")
if [ "$PUBLISH" != "1" ]; then
  echo "DRY RUN: every check above passed and nothing was uploaded. Pass --publish to publish $ID ($WANT)."
  exit 0
fi
# NEW BYTES UNDER AN OLD LABEL ARE REFUSED HERE, BEFORE THE UPLOAD.
#
# Every host comparison this script made until 2026-12-19 happened AFTER wrangler had uploaded - it read the
# site back to check what had just landed, which cannot refuse anything. So a tree whose bytes had moved while
# its label had not was uploaded and then reported, which is the shape that stranded LUCID's release on
# 2026-12-16 and the one web-bytes-guard.sh refuses at the edge for the other products.
#
# The comparison is the same rule, over the two values this script already holds: $ID, derived from the built
# tree by buildstamp.py, and $WANT, the label that tree carries. The site's answer is read from the host rather
# than from a record, because a record is what goes stale. An unreadable host is a refusal, not a pass: a guard
# that could not look has not answered.
LIVE_JSON=$(curl -sS --max-time 20 "$BASE/version.json?cb=$RANDOM$$" 2>/dev/null || true)
LIVE_ID=$(printf '%s' "$LIVE_JSON" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("id") or "")' 2>/dev/null || true)
LIVE_B=$(printf '%s' "$LIVE_JSON" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("b") or "")' 2>/dev/null || true)
if [ -z "$LIVE_ID" ]; then
  echo "STOP: $BASE/version.json could not be read or names no id, so whether this tree moves the site forward is unmeasured. Nothing was uploaded."
  exit 9
fi
if [ "$LIVE_ID" = "$ID" ]; then
  echo "the site already serves $ID ($WANT); this deploy uploads the same bytes"
elif [ "$LIVE_B" = "$WANT" ]; then
  echo "STOP: this tree derives $ID and the site serves $LIVE_ID, and both are labelled $WANT."
  echo "      New bytes under a label that did not move: a person cannot tell which of the two is newer, and the"
  echo "      APK cut from this label would not be the page it names. Move the label in build.py, rebuild, then deploy."
  exit 12
else
  echo "the bytes move and the label moves with them: $LIVE_ID ($LIVE_B) -> $ID ($WANT)"
fi
OUT=$(mktemp)
if ! CLOUDFLARE_API_TOKEN="$(tr -d '\n' < "$TOK")" CLOUDFLARE_ACCOUNT_ID=$ACCT \
  npx -y wrangler@3 pages deploy "$D" --project-name "$PROJECT" --branch main \
    --commit-hash "$(git rev-parse HEAD)" \
    --commit-dirty=$([ -z "$(git status --porcelain)" ] && echo false || echo true) > "$OUT" 2>&1; then
  echo "STOP: wrangler failed, so nothing was uploaded:"; tail -20 "$OUT"; rm -f "$OUT"; exit 10
fi
grep -q "Uploading" "$OUT" || { echo "STOP: wrangler exited 0 but printed no upload line, so this run cannot say what it published:"; tail -20 "$OUT"; rm -f "$OUT"; exit 11; }
# الإيصال: عنوان النشر اللي الرفع نفسه رجّعه. الفحص اللي بعد الرفع ما بيفرقش بين "أنا نشرت ده"
# و"الموقع أصلاً بيخدمه" لأن البيلد ثابت - فالإيصال لازم ييجي من الرفع مش من الحية.
ADDR=$(grep -oE "https://[A-Za-z0-9]+\.${PROJECT//./\\.}\.pages\.dev" "$OUT" | tail -1 || true)
if [ -z "$ADDR" ]; then echo "STOP: wrangler printed no deployment address, so this run cannot name what it created:"; tail -20 "$OUT"; rm -f "$OUT"; exit 12; fi
echo "deployment this run created: $ADDR"
COMMIT=$(git rev-parse HEAD)

# The host's own record of what it just took. A deployment that cannot name its commit, or that says the
# tree was dirty, is not evidence of what it published. This line and the flag above are one change:
# until 2026-12-14 these scripts told the host the tree was dirty whatever was true, so no readback could
# have caught anything, and the fix without this check would be the same defect with better manners.
REC=$(curl -sS -H "Authorization: Bearer $(tr -d "\n" < "$TOK")" \
  "https://api.cloudflare.com/client/v4/accounts/$ACCT/pages/projects/$PROJECT/deployments?per_page=1")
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

tail -3 "$OUT"; rm -f "$OUT"
DEP_ID=""; for i in $(seq 1 12); do
  DEP_ID=$(curl -s "$ADDR/version.json?cb=$RANDOM$$i" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("id") or "")' 2>/dev/null || true)
  [ "$DEP_ID" = "$ID" ] && break
  sleep 5
done
[ "$DEP_ID" = "$ID" ] || { echo "FAIL: the deployment at $ADDR serves id ${DEP_ID:-none}, not $ID - the upload and this tree disagree"; exit 13; }
R=/tmp/deploy-receipt-$ID.json
python3 -c 'import json,sys,datetime;json.dump({"id":sys.argv[1],"tag":sys.argv[2],"deployment":sys.argv[3],"at":datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")},open(sys.argv[4],"w"))' "$ID" "$WANT" "$ADDR" "$R"
echo "receipt: $R $(cat "$R")"
# wait for the edge to serve the build we just uploaded, then check the API
GOT=""
for i in $(seq 1 20); do
  GOT=$(curl -s "$BASE/version.json?cb=$RANDOM$$i" | sed -e 's/.*"b": *"//' -e 's/".*//')
  [ "$GOT" = "$WANT" ] && break
  sleep 3
done
echo "version local=$WANT live=$GOT"
[ "$GOT" = "$WANT" ] || { echo "FAIL: live still serves $GOT after 60s"; exit 3; }
# حارس المحتوى: الصفحة اللي بتتخدم لازم تكون نفس بايتات البيلد، والحافة بتتأخر ١٠-٢٠ ثانية
# فبنعيد المحاولة لحد ٤٥ ثانية قبل ما نقول إن الديبلوي واقف على بيلد قديم
SRV=$(mktemp); OK=0; A=""; B=$(md5sum < "$D/index.html" | cut -d' ' -f1); T0=$(date +%s)
for i in $(seq 1 15); do
  curl -s "$BASE/?cb=$RANDOM$$$i" -o "$SRV"
  if grep -q "$WANT" "$SRV"; then
    A=$(md5sum < "$SRV" | cut -d' ' -f1)
    if [ "$A" = "$B" ]; then OK=1; break; fi
  fi
  sleep 3
done
if [ "$OK" != "1" ]; then echo "FAIL: served html never matched the build within 45s (served=$A built=$B)"; rm -f "$SRV"; exit 5; fi
echo "content guard ok after $(( $(date +%s) - T0 ))s: served html md5 $A carries $WANT"
rm -f "$SRV"
U=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/users")
S=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/state")
V="{\"b\": \"$GOT\"}"
echo "api/users=$U api/state=$S version=$V"
[ "$U" = "401" ] || { echo "FAIL: /api/users is $U (must refuse without a session - it lists people)"; exit 2; }
[ "$S" = "401" ] || { echo "FAIL: /api/state is $S (worker missing or broken)"; exit 2; }
# THE SHARED ASSERT, after the two 401s rather than instead of them. Those two catch a missing Functions bundle
# (a 200 carrying the page is not a 401), and they cannot tell an account-wide Functions outage from a bundle this
# deploy did not carry - both are the same bytes. assert-pages-api.sh asks the control route on the same account
# when the target does not answer as data, so an outage is COULD-NOT-RUN (exit 3) rather than a false red against
# this deploy, and a 200 carrying HTML is a red rather than a green. This is the call the workflow's own comment
# has been describing since 2026-12-15; until now the comment named a call that did not exist.
if [ -x "$REC_ROOT/tools/release/assert-pages-api.sh" ] || [ -f "$REC_ROOT/tools/release/assert-pages-api.sh" ]; then
  bash "$REC_ROOT/tools/release/assert-pages-api.sh" "$BASE" /api/state || exit $?
else
  echo "COULD-NOT-RUN: $REC_ROOT/tools/release/assert-pages-api.sh is missing, so whether the deployed API answers as data was not measured"
  exit 3
fi
echo "deploy verified"

# Record the deployment so provenance can see it. This is a local deploy - its Actions path is billing-blocked -
# so the line says by: local and names the operator. It is reported as could-not-run, never as a pass: the
# deployment is real and visible, and no workflow run proves it, which is the truth of this path rather than a
# reason to hide it. A failure here does not undo a deployment that is already live and verified; it says so.
# A deployment that landed with no record is not a failed deploy and it is not a recorded one: it is the one
# state the record exists to make impossible, so it says so in those words instead of leaving a generic NOTE
# that a reader can take for "nothing deployed". Measured 2026-12-19 on the gate-store reseed: the site went to
# 1.0.29 and the record step refused because no CF token had been passed to it.
if [ -z "${CF_API_TOKEN:-${CLOUDFLARE_API_TOKEN:-}}" ]; then
  echo "DEPLOYED, UNRECORDED: $PROJECT is live and verified, and no provenance line was written, because no CF API token reached this script. The site is serving; provenance cannot trace it. Pass CF_API_TOKEN to this step."
else
  node tools/ci/record-deployment.mjs --surface "$PROJECT" --project "$PROJECT" --from-host \
    --commit "$(git rev-parse HEAD)" --by local --operator "${ALMAHDY_OPERATOR:-$(git config user.name || echo unknown)}" \
    || echo "DEPLOYED, UNRECORDED: $PROJECT is live and verified, and the provenance line was not written (the reason is above). The deployment is real; the record is missing."
fi

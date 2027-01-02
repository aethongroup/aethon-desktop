#!/usr/bin/env bash
# tools/ci/lint-tool-absence.py: these are read without an assertion, so assert them here.
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 on this machine, so nothing was proved here"; exit 3; }
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install curl \
  || { echo "FAIL: this gate cannot measure anything without curl"; exit 3; }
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
# Three seams exist for --self-test and nothing else, and the deploy one is honoured only when
# CORTEX_SELFTEST=1: a stray environment variable in CI must not be able to point this script at another
# tree, another host, or another deploy command. Defaults are what every real run uses.
SITE=${CORTEX_SITE:-cortex/site-src}

# Production is the workflow's to publish, and this script is the workflow's own body - so the refusal is keyed on
# WHERE it runs, not on what it does. Measured 2026-12-15: this file was callable by hand and would build, stamp and
# upload from a workstation, which is how the site once came to be served from a tree no workflow had produced.
# CORTEX_SELFTEST=1 keeps the self-test paths working, because those exercise the refusals themselves.
# One convention for running the refusals: the flag every other gate in this tree answers to. The script
# answered only CORTEX_SELFTEST=1, so `--self-test` fell through this guard and came back as the REFUSED text
# with exit 3 - a gate that refuses to be tested. The variable still works, because the cases below set it
# around the child they run; the flag is what a person and a runner type.
if [ "${1:-}" = "--self-test" ]; then CORTEX_SELFTEST=1; fi
if [ "${GITHUB_ACTIONS:-}" != "true" ] && [ "${CORTEX_SELFTEST:-}" != "1" ]; then
  cat >&2 <<'REFUSED'
REFUSED: this repository deploys CORTEX through .github/workflows/cortex-web-deploy.yml, and this script is the
body of that workflow. A local production deploy needs a decision, not an override: a tree published from a
workstation is a tree no gate saw and no record can trace, which is exactly what the provenance record exists
to catch. Push to main and let the workflow deploy it, or dispatch the workflow with workflow_dispatch.
To exercise this script's own refusals without deploying, run it with --self-test (CORTEX_SELFTEST=1 does the
same and is what the cases inside this file set for the child they run).
REFUSED
  exit 3
fi
OUT="$SITE/public"
# The page that ships has to have inline scripts that parse: a page that cannot parse cannot work, and this is
# the last moment before it is at a URL. See tools/release/check-inline-scripts.mjs for the ORION case.
node tools/release/check-inline-scripts.mjs --allow-empty "$OUT/index.html" "$OUT/auth.html" \
  || { echo "FAIL: the page's own inline scripts do not parse, so the shell it carries cannot run; not deploying"; exit 1; }
PROJECT=cortex-datum
# THE HOST IS READ, NOT ASSEMBLED. It used to be built from ${PROJECT}, which is a product name standing in for an
# address: two facts that can drift apart with nothing comparing them, and the lint that refuses hand-built hosts
# named this file for it. tools/release/product-hosts.json carries cortex-site and host-from-config.sh reads it.
# CORTEX_BASE still overrides, which is how the self-test points this script at a local server. PROJECT stays,
# because wrangler needs the project NAME - that is not a host.
BASE=${CORTEX_BASE:-}
if [ -z "$BASE" ]; then
  BASE=$(bash "$(dirname "$0")/host-from-config.sh" cortex-site) || { echo "COULD-NOT-RUN: no cortex site host could be read from tools/release/product-hosts.json, so nothing was deployed"; exit 3; }
fi
SELFTEST=${CORTEX_SELFTEST:-0}
DEPLOY_CMD=""
if [ "$SELFTEST" = "1" ] && [ -n "${CORTEX_DEPLOY_CMD:-}" ]; then DEPLOY_CMD=$CORTEX_DEPLOY_CMD; fi
fail() { echo "FAIL: $*" ; exit 1; }

# The refusals in this file, each made to fire. A refusal nobody has watched fire is a refusal that may not
# work, and this script's refusals are the only thing between a broken tree and a published site.
#   tools/release/deploy-cortex.sh --self-test
# Every case runs this script in a throwaway copy of the tree, mutates exactly one thing, and asserts both the
# exit code and the sentence. The deploy itself is replaced through CORTEX_DEPLOY_CMD, honoured only under
# CORTEX_SELFTEST=1, so a case can make wrangler say anything without touching the account. What this cannot
# prove is the part that needs a host: steps 4 to 8 grade what a deployment answers, and a local stub host
# would prove the stub. Those are proven by a real deploy.
selftest() {
  local T; T=$(mktemp -d) || { echo "SELF-TEST FAIL: no temp dir"; return 1; }
  local fails=0 cases=0
  # A throwaway repo with the real tools reachable and the real public tree copied, so the stamp guard and the
  # routes check run against bytes that genuinely carry the build id.
  mkdir -p "$T/cortex/site-src" "$T/tools"
  cp -a tools/release "$T/tools/release"
  cp -a tools/ci "$T/tools/ci"
  cp -a "cortex/site-src/public" "$T/cortex/site-src/public"
  cp -a "cortex/site-src/functions" "$T/cortex/site-src/functions"
  cp -a "cortex/site-src/tools" "$T/cortex/site-src/tools"
  cp -a "cortex/site-src/package.json" "$T/cortex/site-src/package.json"
  # RUN THIS FROM A CLEAN WORKTREE WHEN THE RESULT MATTERS. The cases derive their id from the tree they are
  # given, so a long-lived working tree that has run a build carries generated state - ignored packs, a
  # version.json from an earlier stamp - and four of the ten cases fail there while the same commit passes from a
  # fresh worktree. Measured 2026-12-30: 4 of 10 in a working tree that had been building all day, 10 of 10 from
  # `git worktree add` at the same commit. The failures are real about that tree, which is the point of the guard
  # they fire in, but they say nothing about this script; do not read them as "the script is broken", and do not
  # "fix" the script to make them go away.
  # A throwaway REPOSITORY, not just a throwaway directory: tools/release/build-id.py refuses to derive an id
  # outside a git work tree, and it is right to - an id from a disk walk would hash untracked files. The
  # comment above has said "throwaway repo" since this harness was written, but nothing ever ran git init, so
  # every case that derives or re-derives an id died on "is not in a git work tree". Nothing to do with the
  # machine it runs on: it could not pass anywhere.
  git -C "$T" init -q
  git -C "$T" -c user.name=selftest -c user.email=selftest@example.invalid add -A >/dev/null 2>&1
  git -C "$T" -c user.name=selftest -c user.email=selftest@example.invalid commit -qm "selftest tree" >/dev/null 2>&1
  # version.json is a build output and has not been committed since 2026-12-15, so a throwaway tree has none -
  # and the re-stamp step, which is the step this harness exists to exercise, could never run: it read a file
  # the tree does not carry and died on FileNotFoundError. The harness now writes the document the build
  # writes, carrying the id build-id.py derives for this tree, so the stamp guard and the re-stamp agree about
  # what the tree is before any case moves it.
  ST_ID=$( cd "$T/cortex/site-src" && python3 ../../tools/release/build-id.py cortex --from-tree public ) \
    || { echo "SELF-TEST FAIL: build-id.py could not derive an id for the throwaway tree, so no case below could re-stamp it"; return 1; }
  # The document carries the version as well as the id: the stamp guard reads both, and a version.json without
  # one stops the run at "carries no x.y.z version" before any case reaches its own refusal.
  ST_VER=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["version"])' "$T/cortex/site-src/package.json") \
    || { echo "SELF-TEST FAIL: the throwaway tree's package.json carries no version, so the stamp guard could not be satisfied"; return 1; }
  # id_def travels with it: the script refuses a version.json without one as "a legacy-shape tree, not a cortex
  # site build", which is the same refusal the 2026-12-14 publish from the standalone repo earned. The number is
  # read from the same products.json the gates read, never typed here.
  ST_IDDEF=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["cortex"]["web"]["build"]["id_def"])' \
    "$T/tools/release/products.json") \
    || { echo "SELF-TEST FAIL: products.json names no id_def for cortex, so the tree shape could not be written"; return 1; }
  printf '{"product": "cortex", "build": "%s", "version": "%s", "id_def": %s, "commit": "selftest", "generated": "2026-01-01T00:00:00.000Z"}\n' \
    "$ST_ID" "$ST_VER" "$ST_IDDEF" > "$T/cortex/site-src/public/version.json"
  cp -a "$T/cortex/site-src/public" "$T/public.orig"
  cp -a "$T/cortex/site-src/functions" "$T/functions.orig"
  # A host that serves one thing: an old build.json, so the backwards-deploy guard can be satisfied without
  # the account. Every case that reaches step 3 needs it.
  mkdir -p "$T/host/api"
  printf '%s\n' '{"product":"cortex","commit":"0000000000000000000000000000000000000000","generated":"2020-01-01T00:00:00.000Z"}' > "$T/host/build.json"
  # The stub host also answers /version.json and /api/health, which the read-back asks for before it can say
  # anything about a deploy. Without them every case that got as far as the read-back stopped at CANNOT MEASURE
  # and never reached its own refusal - which is how "no bundle line" reported exit 3 where it wanted 1.
  printf '%s\n' '{"product":"cortex","build":"__BUILD__","version":"0.0.0"}' > "$T/host/version.json"
  printf '%s\n' '{"ok":true}' > "$T/host/api/health"
  local PORT; PORT=$(python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')
  python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$T/host" >/dev/null 2>&1 &
  echo $! > "$T/host.pid"
  sleep 1
  local HOSTBASE="http://127.0.0.1:$PORT"

  # one <name> <expected-exit> <expected-substring> <deploy-cmd> <mutation...>
  one() {
    local name=$1 want=$2 text=$3 cmd=$4; shift 4
    rm -rf "$T/cortex/site-src/public" "$T/cortex/site-src/functions"
    cp -a "$T/public.orig" "$T/cortex/site-src/public"
    cp -a "$T/functions.orig" "$T/cortex/site-src/functions"
    ( cd "$T" && eval "$@" ) >/dev/null 2>&1 || true
    [ -n "${RESTAMP_CASE:-}" ] && restamp
    local out rc=0
    out=$( cd "$T" && CORTEX_SELFTEST=1 CORTEX_BASE="$HOSTBASE" CORTEX_DEPLOY_CMD="$cmd" \
             GITHUB_SHA=0000000000000000000000000000000000000000 \
             bash tools/release/deploy-cortex.sh 2>&1 ) || rc=$?
    cases=$((cases + 1))
    if [ "$rc" != "$want" ]; then
      echo "SELF-TEST FAIL: $name exited $rc, expected $want"; printf '%s\n' "$out" | tail -4; fails=$((fails + 1)); return
    fi
    case "$out" in
      *"$text"*) echo "PASS self-test: $name (exit $rc, said '$text')" ;;
      *) echo "SELF-TEST FAIL: $name exited $want but never said '$text'"; printf '%s\n' "$out" | tail -4; fails=$((fails + 1)) ;;
    esac
  }

  # A mutation changes the tree's bytes, so the build id must be re-derived before the stamp guard will let the
  # run past step 1 - otherwise every tree-shape case would trip the stamp guard and prove nothing about the
  # refusal it names. This is what build.mjs does; here it is the four carriers and nothing else.
  restamp() {
    local id
    id=$( cd "$T/cortex/site-src" && python3 ../../tools/release/build-id.py cortex --from-tree public ) || return 1
    ( cd "$T/cortex/site-src/public" \
      && python3 - "$id" <<'RESTAMP'
import json,re,sys
i=sys.argv[1]
v=json.load(open('version.json')); v['build']=i; open('version.json','w').write(json.dumps(v,indent=2)+"\n")
for f in ('sw.js','index.html','manifest-files.json'):
    t=open(f,encoding='utf-8').read()
    t=re.sub(r'v[0-9a-f]{7,}(?![0-9a-f])', i, t)
    open(f,'w',encoding='utf-8').write(t)
RESTAMP
    )
  }

  local OKCMD='echo "✨ Uploading Functions bundle"; echo "✨ Deployment complete! Take a peek over at https://abc12345.cortex-datum.pages.dev"'

  one "no wall-blur.png in the tree"            1 "carries no wall-blur.png"        "$OKCMD" 'rm -f cortex/site-src/public/wall-blur.png'
  RESTAMP_CASE=1 one "app.css does not reference the mask" 1 "does not reference wall-blur.png" "$OKCMD" 'sed -i "s/wall-blur\.png/selftest-removed.png/g" cortex/site-src/public/app.css' 
  one "no Functions tree beside the site"       1 "there is no Functions tree"       "$OKCMD" 'rm -rf cortex/site-src/functions'
  # A sw.js carrying another id is caught by the stamp guard upstream of this script's own "sw.js does not
  # agree" line, so the case asserts the sentence a person actually sees. The line it was written for cannot
  # fire while the guard is in front of it - worth knowing rather than faking.
  one "sw.js carries another build id" 1 "cannot name its own build" "$OKCMD" 'sed -i "s/cortex-v[a-z0-9]*/cortex-vselftest/" cortex/site-src/public/sw.js' 
  RESTAMP_CASE=1 one "/auth is not the shared template" 1 "is not the shared template" "$OKCMD" 'printf "not the template\\n" > cortex/site-src/public/auth.html' 
  RESTAMP_CASE=1 one "a served file the routes do not know" 1 "does not match the tree" "$OKCMD" 'printf "x" > cortex/site-src/public/selftest-extra.css' 
  one "wrangler printed no address"             1 "printed no deployment address"    'echo "✨ Deployment complete!"'
  one "wrangler exited non-zero"                1 "wrangler exited non-zero"         'echo "boom"; exit 1'
  one "no bundle line in the deploy output"     1 "provably did not ship" 'echo "✨ Deployment complete! Take a peek over at https://abc12345.cortex-datum.pages.dev"'

  # The instrument missing is its own case: no curl means nothing here can measure anything, and the script
  # says so with exit 3 rather than borrowing a failure's words.
  cases=$((cases + 1))
  local noout rc2=0 BASH; BASH=$(command -v bash)
  noout=$( cd "$T" && CORTEX_SELFTEST=1 PATH=/nonexistent-selftest "$BASH" tools/release/deploy-cortex.sh 2>&1 ) || rc2=$?
  if [ "$rc2" = "3" ]; then echo "PASS self-test: no curl exits 3 with cannot-measure (exit 3)"
  else echo "SELF-TEST FAIL: no curl exited $rc2, expected 3"; printf '%s\n' "$noout" | tail -3; fails=$((fails + 1)); fi

  kill "$(cat "$T/host.pid" 2>/dev/null)" 2>/dev/null || true
  rm -rf "$T"
  if [ "$fails" != "0" ]; then echo "SELF-TEST FAIL: $fails of $cases case(s)"; return 1; fi
  echo "selftest: all $cases cases passed"
  return 0
}

if [ "${1:-}" = "--self-test" ]; then selftest; exit $?; fi

# A CDN in front of the thing being verified answers confidently and can be wrong. On 2026-12-10 a
# verification fetch read stale copies of two i18n packs and would have reported them unchanged - a wrong
# number in the safe direction, which is the direction nobody re-checks. So every read-back below asks for
# no-cache and prints what the edge says about the copy it served, so a stale read is visible as a stale read
# rather than as an unchanged file.
cache_note() { # <path>
  curl -fsSI -H 'Cache-Control: no-cache' -H 'Pragma: no-cache' "$BASE$1" 2>/dev/null \
    | awk 'BEGIN{IGNORECASE=1} /^cf-cache-status:|^age:|^cache-control:/{gsub(/\r/,""); printf "%s; ", $0}' || true
  echo
}

echo "== 1/8 the tree is the build we mean to ship"
[ -s "$OUT/wall-blur.png" ] || fail "the tree carries no wall-blur.png, so the wallpaper fix is not in it"
grep -q 'wall-blur\.png' "$OUT/app.css" || fail "app.css does not reference wall-blur.png"
# The tree must be able to name itself before anything is uploaded. On 2026-12-11 this deploy published
# build "vplaceholder": build.mjs writes a placeholder into four carriers and stamps the real id after
# the tree settles, a build died in between, and the commit carried that state. The check below used to
# compare version.json to sw.js, find two identical placeholders, and go green - every later step then
# compared the host to the same placeholder. A check that reads a placeholder reports a pass.
# --built, BECAUSE THIS DEPLOY ALWAYS RUNS AFTER A BUILD. Commit mode compares the three carriers the
# repository holds and explicitly leaves version.json alone - it is a build output and the tree does not carry
# it - so a call without this flag reads three carriers and the fourth goes uncompared. Measured 2027-01-02:
# this line called commit mode in a deploy whose previous step had run node build.mjs, so version.json was
# sitting there with a build id nothing compared. The flag is not decoration: it is the difference between
# "the page, the cache name and the manifest agree" and "everything this deploy ships agrees".
bash "$(dirname "$0")/assert-cortex-stamp.sh" "$SITE" --built || fail "the tree cannot name its own build; nothing was deployed"
V=$(jq -r .build "$OUT/version.json")
# The tree must also say WHAT it is. On 2026-12-14 this host was published from a clone of the old
# standalone aethongroup/cortex repo, whose root public/ is not this deploy's tree: its version.json was
# {"product":"cortex","build":"2026..."} with no version and no id_def, and the site then served 154
# manifest files against a source tree of 268. Every guard here read a build id and passed, because a
# legacy tree has a build id too. This refuses that shape before anything is uploaded.
bash "$(dirname "$0")/assert-cortex-site-shape.sh" "$SITE"
SHAPE_RC=$?
if [ "$SHAPE_RC" = "3" ]; then
  echo "CANNOT MEASURE: the site tree's version.json could not be read, so this deploy was not judged and nothing was uploaded"
  exit 3
elif [ "$SHAPE_RC" != "0" ]; then
  fail "the tree cannot say what it is (the refusal is above); nothing was deployed"
fi
# There is no sw.js check here on purpose. assert-cortex-stamp.sh above, called with --built, reads all four
# carriers - the page, the cache name, version.json and the manifest - and refuses when they disagree, so a
# check here could never fire: it would only tell a reader that sw.js disagreement is caught in this file. The
# self-test's "sw.js carries another build id" case asserts the sentence a person actually sees, "cannot name
# its own build", which is the guard's.
#
# THE FOURTH CARRIER IS THE ONE THIS COMMENT USED TO OVERSTATE. Until 2027-01-02 this line above called the
# guard in commit mode, which compares three carriers and says in its own output that version.json is not one
# of them - while this comment claimed all four were read. A reader who trusted it would not have looked at
# version.json either.
cmp -s "$OUT/auth.html" tools/release/datum-auth-page.html || fail "/auth is not the shared template"
[ -s "$SITE/functions/api/health.js" ] || fail "there is no Functions tree beside the site, and a deploy without it is a site with no API"
echo "   build $V, wallpaper mask present, /auth is the template, Functions present"

echo "== 2/8 the routes file decides whether a handler ever runs"
# Without it wrangler generates one, and on 2026-12-10 the generated one did not route the root
# catch-all: a missing file answered the 404 page in text/html while the contract said JSON.
node "$SITE/tools/gen-routes.mjs" --check || fail "public/_routes.json does not match the tree; run node $SITE/tools/gen-routes.mjs and commit it"

echo "== 2b/8 stamp when this build was generated"
# Written here, after assert-cortex-stamp.sh has derived the id from the tree, and not before: the id IS a hash
# of these bytes, so a file added to public/ earlier changes the id the page must carry and the guard above
# refuses the deploy. That is what happened on run 48963761256 - the stamp step in the workflow wrote build.json
# first and the deploy stopped with "the page says vaf4d888, the bytes derive v44c7840".
STAMP_COMMIT="${GITHUB_SHA:-$(git -C "$(dirname "$0")/../.." rev-parse HEAD 2>/dev/null || echo '')}"
if [ -z "$STAMP_COMMIT" ]; then
  fail "no commit to stamp: GITHUB_SHA is empty and git could not be read here, so build.json would say unknown and no guard could compare this deploy"
fi
# WHICH REPOSITORY PUBLISHED THIS, and it is not decoration. A document naming a commit and not the
# repository the commit is in has to be read by guessing one: on 2026-12-21 a check guessed and reported
# a page 1604 commits behind a repository it had been published from all along. GITHUB_REPOSITORY is the
# identity of the job that writes this file, so it cannot drift the way a literal can.
STAMP_REPO="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"
STAMP_COMMIT="$STAMP_COMMIT" STAMP_REPO="$STAMP_REPO" python3 - "$OUT/build.json" <<'PYSTAMP'
import json, os, sys
from datetime import datetime, timezone
now = datetime.now(timezone.utc)
d = {'product': 'cortex', 'repository': os.environ['STAMP_REPO'], 'commit': os.environ['STAMP_COMMIT'],
     'generated': now.strftime('%Y-%m-%dT%H:%M:%S.') + '%03dZ' % (now.microsecond // 1000)}
open(sys.argv[1], 'w').write(json.dumps(d, indent=2) + '\n')
print('   build.json:', json.dumps(d))
PYSTAMP

# Refuse to publish a build older than the one the site is already serving. Here, and not in the workflow,
# because this is where the stamp exists: the workflow has no build.json to compare until the script writes
# it, and a guard that runs before its own input exists can only refuse. The comparison is against the live
# site's own build.json, which now carries a real commit and a real stamp.
node "$(dirname "$0")/refuse-backwards-deploy.mjs" "$OUT" --live "$BASE/build.json" \
  || fail "the deploy guard refused this build - its own sentence is above, and nothing was deployed"

echo "== 3/8 deploy the static build with its Functions"
# Keep every line wrangler prints, not the last three. On 2026-12-12 a deployment went out with no API
# and this step reported success: its only evidence was wrangler's exit code and tail -3, and those three
# lines ("Uploading _routes.json", "Deploying...", "Deployment complete!") are identical whether Functions
# were uploaded or not - a green run and a red run on that day printed exactly the same three. The
# deployment's own address is printed in the lines the tail threw away, and it is the only place the
# deployment can be asked what it carries before anything is trusted about it.
DEPLOY_LOG=$(mktemp)
# Kept, not deleted: the comment above says every line is kept, but the trap removed the only copy at exit,
# so on 2026-12-16 a run could report "no Functions upload line" and could not show what wrangler did print.
# The file is copied to a path the workflow uploads, and the temp file still goes at exit.
KEEP_LOG="${CORTEX_DEPLOY_LOG:-/tmp/cortex-deploy-out.txt}"
trap 'cp -f "$DEPLOY_LOG" "$KEEP_LOG" 2>/dev/null || true; rm -f "$DEPLOY_LOG"' EXIT
if [ -n "$DEPLOY_CMD" ]; then
  DEPLOY_OUT=$( eval "$DEPLOY_CMD" 2>&1 ) || DEPLOY_RC=$?
  DEPLOY_RC=${DEPLOY_RC:-0}
else
  DEPLOY_RC=0
  DEPLOY_OUT=$( cd "$SITE" && bash "$HERE/wrangler3.sh" pages deploy public --project-name "$PROJECT" --branch main --commit-dirty=true 2>&1 ) || DEPLOY_RC=$?
fi
if [ "$DEPLOY_RC" != "0" ]; then
  printf '%s\n' "$DEPLOY_OUT" | tail -20
  fail "wrangler exited non-zero, so nothing is known about what this deploy published"
fi
printf '%s\n' "$DEPLOY_OUT" > "$DEPLOY_LOG"
# Copied here rather than only at exit, because the read-back below grades this file and the script may stop
# before the trap runs: on 2026-12-16 the run reported "no Functions upload line" while the artifact it
# uploaded held "Uploading Functions bundle". The capture has to exist before anything reads it.
cp -f "$DEPLOY_LOG" "$KEEP_LOG" 2>/dev/null || true
printf '%s\n' "$DEPLOY_OUT" | tail -3
DEPLOYED_AT=$(printf '%s\n' "$DEPLOY_OUT" | grep -oE "https://[a-z0-9]+\.${PROJECT}\.pages\.dev" | head -1 || true)
[ -n "$DEPLOYED_AT" ] || fail "wrangler printed no deployment address, so the deployment cannot be asked what it carries - and every later step here grades the alias, not this deploy"

echo "== 3b/8 the deployment this run made says what it published"
# The decision lives in tools/release/deploy-readback.sh, shared by every deploy path so four of them
# cannot drift apart. It keeps this deployment's own evidence apart from the account's state: a bundle
# that shipped, with a probe that did not answer as data, is NOT VERIFIED and exits 0, because during an
# account-wide Functions outage the probe is measuring the account rather than this deploy - on
# 2026-12-12 every Pages Function on the account answered the shell page for hours, including deployments
# that had served /api/health as data an hour earlier. No upload line at all is a FAIL: then the bundle
# provably did not ship. The address and the captured output are this script's to supply, and both are
# checked above rather than left to be discovered inside the read-back.
RB=0
# Two probes, two facts. The stamp comes from the deployment's own record, because that is what says THIS
# run's bundle is being served. The probe asks the alias, because Functions do not run on a per-deployment
# host: probing there asked a path that can only answer 404, and on 2026-12-15 that read a deploy that had
# landed correctly as a could-not-measure (run 49586787015). --expect-build is what keeps the alias from
# being a weaker question than the deployment: production must be serving this run's id, not just answering.
# The version the read-back holds the alias to is the one this run's own document carries, read from the
# tree it built rather than typed here: a version passed in from outside is a second fact that can disagree
# with the file that was uploaded.
EXPECT_VER=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("version",""))' "$OUT/version.json" 2>/dev/null || true)
bash "$(dirname "$0")/deploy-readback.sh" --address "$DEPLOYED_AT" --alias "$BASE" --expect-version "$EXPECT_VER" --expect-build "$V" --output "$DEPLOY_LOG" --probe /api/health --stamp-file "$OUT/build.json" || RB=$?
# Each exit is its own sentence. The first version folded every non-zero into the "did not ship" one, and
# a harness that could not find the read-back at all (127) was reported as a bundle that provably did not
# ship - a missing instrument borrowing a verdict's words, which is the defect this whole step exists to
# stop. 1 is the read-back's only "the bundle did not ship"; 3 is cannot measure; anything else is neither.
case "$RB" in
  0) ;;
  1) # This sentence used to assert that the deploy's output carried no Functions upload line, without
     # looking: on 2026-12-16 it said so on a run whose captured output held "Uploading Functions bundle", so
     # a reader was told the bundle had not shipped when it had. It reads the capture now and says which of
     # the two it found. Both spellings are accepted because wrangler has already renamed this line once
     # (4.173.1 prints "Uploading Worker bundle"), and a guard that pins another program's wording expires.
     BUNDLE_SEEN=$(grep -cE 'Uploading (Functions|Worker) bundle' "$KEEP_LOG" 2>/dev/null || true); BUNDLE_SEEN=${BUNDLE_SEEN:-0}
     if [ "$BUNDLE_SEEN" = "0" ]; then
       fail "the read-back refused this deploy and its own captured output ($KEEP_LOG) carries no Functions upload line either - it looked for 'Uploading Functions bundle' or 'Uploading Worker bundle' - so the bundle provably did not ship. The read-back's own sentence is above."
     else
       fail "the read-back refused this deploy, but its own captured output ($KEEP_LOG) carries the Functions upload line x$BUNDLE_SEEN, so the bundle did go up and what failed is the read-back's sentence above, not the upload."
     fi ;;
  3) echo "COULD-NOT-RUN: the read-back could not measure this deploy - its own sentence is above - so nothing here knows what this deploy published. The deploy itself published: its stamp is this run's own. This is not a verdict on the deploy, and it is still not a green: since 2026-12-15 gate-exit.sh fails a step that exits 3, so a deploy whose read-back could not see stops here and a person decides. Until then this sentence said gate-exit reads 3 as green-with-a-warning, which stopped being true the same day."
     exit 3 ;;
  *) fail "the read-back exited $RB, which is neither a verdict nor a measurement (its own output is above), so nothing here knows what this deploy published" ;;
esac

echo "== 4/8 the host serves these exact app.css bytes"
WANT=$(sha256sum "$OUT/app.css" | cut -d' ' -f1)
GOT=""
for i in $(seq 1 12); do
  GOT=$(curl -fsS -H 'Cache-Control: no-cache' -H 'Pragma: no-cache' "$BASE/app.css" | sha256sum | cut -d' ' -f1) || GOT=""
  [ "$GOT" = "$WANT" ] && break
  sleep 5
done
[ -n "$GOT" ] || GOT="(no answer)"
[ "$GOT" = "$WANT" ] || fail "the host serves $GOT for app.css, not $WANT"
echo "   app.css $GOT"
echo "   edge says: $(cache_note /app.css)"

echo "== 5/8 the mask answers as an image"
MASK=$(curl -fsS -o /dev/null -w '%{http_code} %{content_type} %{size_download}' "$BASE/wall-blur.png") || MASK="000"
case "$MASK" in
  "200 image/png 41955") echo "   wall-blur.png $MASK" ;;
  *) fail "wall-blur.png answered '$MASK', and it has to be a 200 image of 41,955 bytes" ;;
esac

echo "== 6/8 the build ids and /auth on the host"
# The host answers from an edge that switches its alias per location, so a deploy that has landed can
# still be read as the previous build for a few seconds. On 2026-12-09 run 48297777051 reported itself
# failed while the site was already serving the new id - a good deploy calling itself broken, which costs
# more trust than a real failure. Retry with a bounded budget and fail with the last answer actually seen.
# The thing this step grades is /auth, so /auth is what the poll watches. Polling version.json and
# sw.js and then hashing /auth is the proxy shape gate rule 49 refuses: a proxy that updates first
# proves the deploy started, not that the page landed, and the page's alias lands a moment after the
# document's - which fails a good deploy and, worse, can pass on the previous page. The two ids are
# still read, because they say which build the host thinks it has; the loop does not break until the
# page it grades is the page this tree publishes.
WANT_AUTH=$(sha256sum tools/release/datum-auth-page.html | cut -d' ' -f1)
tries=0
while :; do
  HOSTV=$(curl -fsS -H 'Cache-Control: no-cache' -H 'Pragma: no-cache' "$BASE/version.json" 2>/dev/null | jq -r '.build // "none"' 2>/dev/null || echo unreadable)
  HOSTW=$(curl -fsS -H 'Cache-Control: no-cache' -H 'Pragma: no-cache' "$BASE/sw.js" 2>/dev/null | grep -o 'cortex-[0-9a-z]*' | head -1 || true)
  [ -n "$HOSTW" ] || HOSTW=none
  HOSTA=$(curl -fsS -H 'Cache-Control: no-cache' -H 'Pragma: no-cache' "$BASE/auth" 2>/dev/null | sha256sum | cut -d' ' -f1 || true)
  [ -n "$HOSTA" ] || HOSTA=none
  [ "$HOSTV" = "$V" ] && [ "$HOSTW" = "cortex-$V" ] && [ "$HOSTA" = "$WANT_AUTH" ] && break
  tries=$((tries + 1))
  if [ "$tries" -ge 12 ]; then
    # Two different facts used to leave here as one failure. "unreadable" means the host never answered, so
    # nobody knows what it serves and a reader should look again; anything else means it answered and the
    # answer was another build, which is a deploy that landed wrong. Exit 3 and exit 1 say which.
    if [ "$HOSTV" = "unreadable" ]; then
      echo "cannot compare: after $((tries * 5))s the host never answered $BASE/version.json, so what it serves is unknown (sw.js said $HOSTW)"
      exit 3
    fi
    fail "after $((tries * 5))s the host still says version.json=$HOSTV, sw.js=$HOSTW, and /auth $HOSTA (want $WANT_AUTH), not build $V"
  fi
  echo "   host not switched yet: version.json=$HOSTV sw.js=$HOSTW /auth=$HOSTA (attempt $tries of 12)"
  sleep 5
done
SERVED_AUTH="$HOSTA"
echo "   edge says: $(cache_note /version.json)"
[ "$SERVED_AUTH" = "$WANT_AUTH" ] || fail "/auth serves $SERVED_AUTH, not the template $WANT_AUTH"
echo "   version.json and sw.js agree on $V, /auth is the template"
echo "done: $BASE serves build $V"

echo "== 7/8 a path that cannot exist answers JSON, not the shell"
# Status alone does not prove this: on 2026-12-10 every missing path answered 404 with the site's own
# HTML page, so a caller that parses the body got a document it could not read. The check reads the
# content type and the parsed body, and it has been seen red on this host.
#
# It asks the deployment this run made, not the alias. The alias answers for the project, which is not
# the same question as what this run published, and on 2026-12-12 it answered the same HTML 404 for a
# deployment that had served the API an hour earlier.
#
# And when the contract fails, the grade has to say which of three things happened rather than blame the
# deploy by default. The discriminator is already in this run's own log: whether wrangler uploaded a
# Functions bundle, whether this deployment's static assets read back, and what the endpoint answers.
# A bundle that went up, assets that read back, and an endpoint answering HTML is the account failing to
# run Functions - a could-not-measure, not this deploy's defect. A bundle that never went up is the real
# defect this step was written for and stays a failure, and assets that do not read back are a different
# failure again. The three facts are printed either way, so a reader can disagree with the grade.
tries=0
CONTRACT_OUT=""
while :; do
  if CONTRACT_OUT=$(node "$SITE/tools/check-not-found-contract.mjs" --base "$DEPLOYED_AT" 2>&1); then
    printf '%s\n' "$CONTRACT_OUT"
    break
  fi
  tries=$((tries + 1))
  if [ "$tries" -ge 6 ]; then
    printf '%s\n' "$CONTRACT_OUT"
    BUNDLE=$(grep -cE 'Uploading (Functions|Worker) bundle' "$KEEP_LOG" 2>/dev/null || true)
    [ -n "$BUNDLE" ] || BUNDLE=0
    WANT_CSS=$(sha256sum "$OUT/app.css" | cut -d' ' -f1)
    GOT_CSS=$(curl -fsS -H 'Cache-Control: no-cache' -H 'Pragma: no-cache' "$DEPLOYED_AT/app.css" 2>/dev/null | sha256sum | cut -d' ' -f1) || GOT_CSS=""
    ASSETS=no
    [ -n "$GOT_CSS" ] && [ "$GOT_CSS" = "$WANT_CSS" ] && ASSETS=yes
    EP=$(curl -s -o /dev/null -w '%{http_code} %{content_type}' -H 'Cache-Control: no-cache' -H 'Pragma: no-cache' "$DEPLOYED_AT/api/health" 2>/dev/null || true)
    EP_CODE=${EP%% *}; EP_TYPE=${EP#* }
    [ "$EP_TYPE" = "$EP" ] && EP_TYPE=none
    echo "   decided on: bundle uploaded=$BUNDLE, static assets read back=$ASSETS, /api/health answered ${EP_CODE:-nothing} '${EP_TYPE:-none}' on $DEPLOYED_AT"
    if [ "$BUNDLE" = "0" ]; then
      fail "no Functions bundle was uploaded by this deploy, so the deployment has no API to answer with - that is the defect this step exists for"
    fi
    if [ "$ASSETS" != "yes" ]; then
      fail "this deployment's own app.css does not read back as the bytes we built, so its static side did not publish and that is a different failure from the API contract"
    fi
    case "$EP_TYPE" in
      *json*) fail "the Functions bundle shipped and this deployment serves its assets, but /api/health answered ${EP_CODE:-nothing} as JSON while a missing path still answered the shell page - the routes contract is wrong on a deploy that did publish its API" ;;
      *) echo "   the bundle was uploaded (x$BUNDLE), this deployment's assets read back, and its API endpoint answers ${EP_CODE:-nothing} '${EP_TYPE:-none}' instead of data: the account is not running Functions, which is not a verdict on this deploy"
         echo "CANNOT MEASURE: the JSON 404 contract could not be graded because nothing on this account answers as data; the deploy published and its assets read back"
         exit 3 ;;
    esac
  fi
  echo "   the deployment has not switched its routes yet (attempt $tries of 6)"
  sleep 5
done

echo "== 8/8 the deployment can be named from outside"
# A routes or Functions change ships no new build id: version.json and sw.js stay identical and the page
# stamp does not move, so /api/health is the only thing an auditor can ask which deployment they are
# reading. On 2026-12-10 it answered build:"" on a live deployment while the page stamp read va3e5016,
# because it re-derived the id from sw.js with a regex for 8+ digits and ids had become va3e5016.
# The route now imports public/version.json, the same file /version.json serves, and this step requires
# /api/health, /version.json and the page's <meta name="build"> to agree on one non-empty id. Same bounded
# retry as steps 6 and 7, for the same reason: the edge switches per location.
tries=0
while :; do
  if OUT=$(node "$SITE/tools/check-build-handle.mjs" --base "$BASE" 2>&1); then
    printf '%s\n' "$OUT"
    break
  fi
  tries=$((tries + 1))
  if [ "$tries" -ge 12 ]; then
    printf '%s\n' "$OUT"
    # This step asserts two things - that /api/health, /version.json and the page meta agree on one id, and
    # that the page's asset pins name the bytes the host serves - and it used to report only the first one's
    # name when either failed. Measured 2026-12-14: the id half was true throughout while a stale pin made
    # the step red, and the log said "cannot be named from outside", which sent the search the wrong way.
    fail "after $((tries * 5))s the deployment could not be named from outside, or its page pins do not name the served bytes - the line above says which"
  fi
  echo "   edge has not switched its Functions yet (attempt $tries of 12)"
  sleep 5
done

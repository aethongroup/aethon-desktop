#!/usr/bin/env bash
# The thing that promotes the Mahdy site is the product's own deploy script, so that is what this grades.
#
# Until 2026-12-14 the promote logic lived as a step in almahdy-site-deploy.yml and this file lifted that
# step out of the YAML and ran it against stubs. Commit 48ebbdc7f replaced the step with one line -
# `bash deploy.sh --publish` - so the lift found nothing and the Hygiene job went red on "the workflow
# declares no env BASE". Re-pointing the lift at that one line would grade a call, not a decision.
#
# So the subject is now almahdy/deploy.sh itself, run with stubbed node, npx, curl and clock, and each
# case is a refusal that script claims. A refusal is only worth having if it can fail, so --self-test
# takes each one out and requires the case that proves it to go red.
#
#   usage: site-deploy-promote-test.sh [--self-test] [path/to/deploy.sh]
#          DEPLOY_SH=/path/to/deploy.sh site-deploy-promote-test.sh
#
# Cases, each one a way a deploy could have gone wrong while saying it was fine:
#   1. no --publish                     -> exit 0, DRY RUN, the uploader was never called
#   2. a tree with no content id        -> exit 8
#   3. a gate that fails                -> exit 9
#   4. wrangler itself failed           -> exit 10, wrangler's output shown
#   5. wrangler printed no upload line  -> exit 11
#   6. wrangler printed no address      -> exit 12
#   7. the deployment serves another id -> exit 13
#   8. a clean deploy                   -> exit 0, a receipt naming the deployment it created
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
MODE=run
ARGS=()
for a in "$@"; do
  case "$a" in
    --self-test) MODE=self ;;
    -*) echo "usage: $0 [--self-test] [path/to/deploy.sh]" >&2; exit 2 ;;
    *) ARGS+=("$a") ;;
  esac
done
DEPLOY_SH=${DEPLOY_SH:-${ARGS[0]:-$ROOT/almahdy/deploy.sh}}
[ -s "$DEPLOY_SH" ] || DEPLOY_SH="$ROOT/almahdy/deploy.sh"
if [ ! -s "$DEPLOY_SH" ]; then
  echo "COULD-NOT-RUN: no deploy script at ${DEPLOY_SH} - the product is not checked out here, so nothing was graded"
  exit 3
fi

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
SRCDIR=$(cd "$(dirname "$DEPLOY_SH")" && pwd)
# The sandbox mirrors the repo layout: deploy.sh runs the SHARED tools/release/assert-pages-api.sh after the
# upload and tools/ci/record-deployment.mjs at the end, both by absolute path from the repository root. A sandbox
# holding only deploy.sh and gate/ cannot run either half at all - the clean case died at 127, not at a refusal.
# The product's own copy of the assert was deleted on 2026-12-18: nothing called it, and a second copy of a gate is
# the same trap as a comment describing a call that does not exist.
PRODUCT=$TMP/repo/almahdy-store-src
mkdir -p "$PRODUCT"
cp -r "$SRCDIR"/. "$PRODUCT"/
[ -d "$ROOT/tools" ] && cp -r "$ROOT/tools" "$TMP/repo/tools"
# The deploy script refuses a publish from a dirty tree, so the tree it is graded in is a clean
# checkout - the same condition CI gives it - not this harness's own working directory.
( cd "$PRODUCT" && git init -q . && git add -A && git -c user.email=t@t -c user.name=t commit -qm base ) >/dev/null 2>&1
DEPLOY_SH=$PRODUCT/deploy.sh
BIN=$TMP/bin; DIST=$TMP/dist; TOKF=$TMP/token
mkdir -p "$BIN" "$DIST/fonts" "$DIST/tess"
printf 'tok\n' > "$TOKF"

# --- the tree deploy.sh inspects -------------------------------------------------
TAG=t999-promote-test
printf '<html><body>%s</body></html>' "$TAG" > "$DIST/index.html"
printf 'worker\n' > "$DIST/_worker.js"
printf '{"product":"almahdy","version":"9.9.9","b":"%s","id":"vTESTID"}' "$TAG" > "$DIST/version.json"
# THE CACHE NAME CARRIES THE PAGE'S HASH, which is the rule the deploy script enforces since 2026-12-29: a label that
# moves only with the version produced a byte-identical worker across two deploys under one version, so the browser
# kept the old build. A fixture naming only the label is the stale shape, and it fails on the rule it was written for.
SWPAGE=$(md5sum < "$DIST/index.html" | cut -d' ' -f1 | cut -c1-12)
printf "const C='mahdy-%s-%s';\n" "$TAG" "$SWPAGE" > "$DIST/sw.js"
for f in manifest.webmanifest icon-192.png icon-512.png apple-touch-icon.png mark-512.png _routes.json 404.html; do printf 'x' > "$DIST/$f"; done
printf 'css\n' > "$DIST/fonts/fonts.css"
printf 'tess\n' > "$DIST/tess/ara.traineddata"

# --- stubs: the script's whole world, so a case cannot reach the network ----------
printf '#!/usr/bin/env bash\nexit 0\n' > "$BIN/sleep"
cat > "$BIN/node" <<'SH'
#!/usr/bin/env bash
[ "${STUB_NODE:-ok}" = fail ] && exit 1
case "$*" in
  *smoke.mjs*)     [ "${STUB_SMOKE:-ok}" = cannotrun ] && { echo "CANNOT MEASURE: no browser answered on the debug port within 15s, so nothing was measured"; exit 3; } ;;
  # THE SELF-TEST IS A DIFFERENT CALL FROM THE MEASUREMENT, and the stub has to answer both. deploy.sh runs
  # `bootguard.mjs --self-test` first and stops with exit 9 if it fails, so a stub that answers every bootguard call with
  # "cannot measure" made the could-not-measure case unreachable - measured 2026-12-22: "a boot guard that could not
  # measure FAIL: expected exit 6, got 9", with deploy.sh printing its own STOP line about the self-test. The real boot
  # guard's self-test passes (its four cases are in the suite), so the stub answers it 0 unless a case asks otherwise.
  *bootguard.mjs*)
    case "$*" in *--self-test*) [ "${STUB_BOOT_SELFTEST:-ok}" = fail ] && { echo "FAIL: the boot guard does not decide its own cases"; exit 1; }; exit 0 ;; esac
    [ "${STUB_BOOT:-ok}"  = cannotrun ] && { echo "CANNOT MEASURE: the browser could not be started, so nothing was measured"; exit 3; } ;;
esac
exit 0
SH
cat > "$BIN/npx" <<'SH'
#!/usr/bin/env bash
echo "called" >> "${STUB_CALLS:-/dev/null}"
case "${STUB_NPX:-ok}" in
  fail)  echo "✘ [ERROR] A request to the Cloudflare API failed." >&2; exit 1 ;;
  noline) echo "nothing to see here"; exit 0 ;;
  noaddr) echo "Uploading... (3/3)"; echo "✨ Deployment complete!"; exit 0 ;;
  *)     echo "Uploading... (3/3)"
         echo "✨ Deployment complete! Take a peek over at https://d3pl0ytest.almahdy-store.pages.dev"
         exit 0 ;;
esac
SH
cat > "$BIN/curl" <<'SH'
#!/usr/bin/env bash
url=""; out=""; fmt=""; hdr=""
while [ $# -gt 0 ]; do
  case "$1" in
    -o) out=$2; shift 2 ;;
    -w) fmt=$2; shift 2 ;;
    -D) hdr=$2; shift 2 ;;
    -H) shift 2 ;;
    --max-redirs|--retry) shift 2 ;;
    -s|-sS|-fsS|-L|-i|--retry-all-errors) shift ;;
    *) url=$1; shift ;;
  esac
done
code=200; ctype="application/json"; body=""
case "$url" in
  *api.cloudflare.com/*deployments*)
      body=$(printf '{"result":[{"deployment_trigger":{"metadata":{"commit_hash":"%s","commit_dirty":%s}}}]}' \
        "${STUB_REC_COMMIT:-$PRODUCT_HEAD}" "${STUB_REC_DIRTY:-false}") ;;
  *d3pl0ytest.almahdy-store.pages.dev/version.json*)
      body=$(printf '{"id":"%s"}' "${STUB_DEP_ID:-vTESTID}") ;;
  *almahdy-store.pages.dev/version.json*)
      body=$(printf '{"b":"%s"}' "${STUB_TAG:-t999-promote-test}") ;;
  *api/users*)
      # what production answers: a stranger is refused, and refused as data rather than as the shell page
      code=${STUB_API_USERS:-401}; ctype=${STUB_API_CTYPE:-application/json}
      if [ "$ctype" = "text/html" ]; then body='<!doctype html><html><body>the shell page</body></html>'; else body=$(printf '{"error":"auth"}'); fi ;;
  *api/state*)
      code=${STUB_API_STATE:-401}; ctype=${STUB_API_STATE_CTYPE:-application/json}
      if [ "$ctype" = "text/html" ]; then body='<!doctype html><html><body>the shell page</body></html>'; else body=$(printf '{"error":"auth"}'); fi ;;
  *almahdy-store.pages.dev/\?*|*almahdy-store.pages.dev/)
      code=200; ctype="text/html"
      if [ -n "$out" ] && [ "$out" != "/dev/null" ]; then cp "${STUB_PAGE:-/dev/null}" "$out" 2>/dev/null; fi ;;
  *) body="{}" ;;
esac
if [ -n "$out" ] && [ "$out" != "/dev/null" ] && [ -n "$body" ]; then printf '%s' "$body" > "$out"; fi
if [ -n "$hdr" ]; then printf 'HTTP/1.1 %s\r\ncontent-type: %s\r\n\r\n' "$code" "$ctype" > "$hdr"; fi
if [ -z "$out" ] && [ -n "$body" ]; then printf '%s' "$body"; fi
if [ -n "$fmt" ]; then
  f=${fmt//\%\{http_code\}/$code}
  f=${f//\%\{num_redirects\}/0}
  f=${f//\%\{url_effective\}/$url}
  f=${f//\%\{content_type\}/$ctype}
  printf '%s' "$f"
fi
exit 0
SH
chmod +x "$BIN"/*

# The stub control host comes from the override, or from product-hosts.json, or the test stops. It defaulted
# to a live host, which the defaulted-inputs check refuses - a test measuring a control endpoint it did not choose
# is a test whose result nobody can act on.
CONTROL=${STUB_CONTROL:-}
if [ -z "$CONTROL" ]; then
  CONTROL="$(bash "$(dirname "$0")/../release/host-from-config.sh" cortex-stub-control)" \
    || { echo "COULD-NOT-RUN: STUB_CONTROL is not set and the control host could not be read from product-hosts.json"; exit 3; }
fi
run_case() { # run_case <name> <expect> <env...> -> prints "name ok|FAIL ..." and returns 0/1
  local name=$1 expect=$2; shift 2
  local log=$TMP/log; : > "$log"
  ( cd "$PRODUCT" && env PATH="$BIN:$PATH" D="$DIST" TOK="$TOKF" STUB_PAGE="$DIST/index.html" PRODUCT_HEAD="$(git -C "$PRODUCT" rev-parse HEAD)" ASSERT_PAGES_API_CONTROL="$CONTROL" GITHUB_WORKSPACE="$TMP/repo" \
      "$@" bash deploy.sh "${CASE_ARGS[@]}" ) > "$log" 2>&1
  local got=$?
  if [ "$got" = "$expect" ]; then echo "$name ok (exit $got)"; return 0; fi
  echo "$name FAIL: expected exit $expect, got $got"; sed -n "1,60p" "$log" | sed 's/^/    /'; return 1
}
CASE_ARGS=(--publish)
fails=0

case_dry()      { CASE_ARGS=(); : > "$TMP/calls"; run_case "no --publish is a dry run" 0 STUB_CALLS="$TMP/calls"; }
case_noid()     { local v=$TMP/v.bak; cp "$DIST/version.json" "$v"; python3 - "$DIST/version.json" <<'PY'
import json,sys
p=sys.argv[1]; d=json.load(open(p)); d.pop('id',None); d.pop('build',None); json.dump(d,open(p,'w'))
PY
  CASE_ARGS=(--publish); run_case "a tree with no content id" 8; rc=$?; cp "$v" "$DIST/version.json"; return $rc; }
case_gate()     { CASE_ARGS=(--publish); run_case "a gate that fails" 9 STUB_NODE=fail; }
case_wrfail()   { CASE_ARGS=(--publish); run_case "wrangler failed" 10 STUB_NPX=fail; }
case_noline()   { CASE_ARGS=(--publish); run_case "no upload line" 11 STUB_NPX=noline; }
case_noaddr()   { CASE_ARGS=(--publish); run_case "no deployment address" 12 STUB_NPX=noaddr; }
case_depid()    { CASE_ARGS=(--publish); run_case "deployment serves another id" 13 STUB_DEP_ID=vOTHER; }
case_record()   { CASE_ARGS=(--publish); run_case "the host records another commit" 1 STUB_REC_COMMIT=deadbeef; }
# The fail-open shape this whole todo exists for: the site answers its own HTML where an API should answer data.
# Two cases, because two things now catch it and each has to be shown doing so: the product's own 401 expectation
# catches a 200 carrying the page, and the shared assert catches a 401 that carries the page - which the 401
# expectation cannot tell from a real refusal.
case_apihtml()  { CASE_ARGS=(--publish); run_case "an API that answers the shell page with 200" 2 STUB_API_STATE=200 STUB_API_STATE_CTYPE=text/html; }
case_apihtml401() { CASE_ARGS=(--publish); run_case "an API that answers 401 carrying the shell page" 1 STUB_API_STATE_CTYPE=text/html; }
case_dirty()    { CASE_ARGS=(--publish); printf "x" >> "$PRODUCT/deploy.sh"; run_case "a publish from a dirty tree" 14; rc=$?; git -C "$PRODUCT" checkout -- deploy.sh; return $rc; }
case_smokecnr() { CASE_ARGS=(--publish); run_case "a smoke gate that could not measure" 6 STUB_SMOKE=cannotrun; }
case_bootcnr()  { CASE_ARGS=(--publish); run_case "a boot guard that could not measure" 6 STUB_BOOT=cannotrun; }
# The other half of the same line: a boot guard that cannot decide its own cases must stop the deploy, not be read as a
# measurement. Without this case the self-test call was covered by nothing at all.
case_bootself() { CASE_ARGS=(--publish); run_case "a boot guard that cannot decide its own cases" 9 STUB_BOOT_SELFTEST=fail; }
case_swcache()  { local f="$DIST/sw.js" bak=$TMP/sw.bak; cp "$f" "$bak"; printf "const C='mahdy-%s';\n" "$TAG" > "$f";
  CASE_ARGS=(--publish); run_case "a cache name that does not carry the page hash" 7; rc=$?; cp "$bak" "$f"; return $rc; }
case_clean()    { CASE_ARGS=(--publish); run_case "a clean deploy" 0; }

suite() {
  fails=0
  case_dry    || fails=$((fails+1))
  case_noid   || fails=$((fails+1))
  case_gate   || fails=$((fails+1))
  case_wrfail || fails=$((fails+1))
  case_noline || fails=$((fails+1))
  case_noaddr || fails=$((fails+1))
  case_depid  || fails=$((fails+1))
  case_record || fails=$((fails+1))
  case_dirty  || fails=$((fails+1))
  case_swcache || fails=$((fails+1))
  case_smokecnr || fails=$((fails+1))
  case_bootcnr  || fails=$((fails+1))
  case_bootself || fails=$((fails+1))
  case_apihtml || fails=$((fails+1))
  case_apihtml401 || fails=$((fails+1))
  case_clean  || fails=$((fails+1))
  [ "$fails" = 0 ] && echo "PROMOTE TEST OK: all 15 cases passed" || echo "PROMOTE TEST FAILED: $fails case(s)"
  [ "$fails" = 0 ]
}

if [ "$MODE" = run ]; then suite; exit $?; fi

# --self-test: take each refusal out of the script and require its case to go red.
ORIG=$DEPLOY_SH
self_fails=0
for spec in "7:case_swcache" "8:case_noid" "9:case_gate" "10:case_wrfail" "11:case_noline" "12:case_noaddr" "13:case_depid" "14:case_dirty" "6:case_smokecnr" "6:case_bootcnr"; do
  code=${spec%%:*}; fn=${spec##*:}
  mut=$TMP/deploy-mut.sh
  sed "s/exit $code\b/exit 0/" "$ORIG" > "$mut"
  if cmp -s "$ORIG" "$mut"; then echo "self-test FAIL: could not remove the refusal that exits $code"; self_fails=$((self_fails+1)); continue; fi
  cp "$mut" "$PRODUCT/deploy.sh"
  out=$($fn 2>&1); rc=$?
  if [ $rc -ne 0 ]; then
    echo "self-test ok: without the exit-$code refusal, $fn goes red"
  else
    echo "self-test FAIL: $fn still passed with the exit-$code refusal removed - that case proves nothing"
    self_fails=$((self_fails+1))
  fi
  git -C "$PRODUCT" checkout -- deploy.sh
done
# And a wrong expectation must be reported rather than swallowed.
DEPLOY_SH=$ORIG
out=$(CASE_ARGS=(--publish); run_case "deliberately wrong expectation" 77 2>&1); rc=$?
if [ $rc -ne 0 ]; then echo "self-test ok: a wrong expectation is reported as FAIL"; else echo "self-test FAIL: a wrong expectation was swallowed"; self_fails=$((self_fails+1)); fi

if [ "$self_fails" = 0 ]; then echo "SELF-TEST OK: every refusal is load-bearing and a wrong expectation is reported"; else echo "SELF-TEST FAILED: $self_fails problem(s)"; fi
exit $(( self_fails > 0 ))

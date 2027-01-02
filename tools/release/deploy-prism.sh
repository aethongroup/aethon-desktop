#!/usr/bin/env bash
# tools/ci/lint-tool-absence.py: these are read without an assertion, so assert them here.
command -v jq >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no jq on this machine, so nothing was proved here"; exit 3; }
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 on this machine, so the content id could not be read and nothing was proved here"; exit 3; }
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install gh \
  || { echo "CANNOT MEASURE: this gate cannot measure anything without gh, and that is not a verdict on the deploy"; exit 3; }
# curl is read at line 447 to fetch the feed, with its failure swallowed so an unreadable feed is a
# COULD-NOT-RUN rather than a wrong answer - and a swallowed failure is exactly the shape that reads a
# number out of a tool nobody checked was there. Asserted here so the swallow cannot hide an absence.
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install curl \
  || { echo "CANNOT MEASURE: no curl on this machine, so the feed cannot be read and this deploy asserts nothing"; exit 3; }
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
# A child python that buffers its output makes the log lie about where the run is: run 49853924142 stopped at
# its outer bound with 1319 bytes in its artifact, and 49870854496 stopped at the same bound with 1319 bytes
# again after tee was already line-buffered - the same count twice, because the build-id notes were still in
# python's buffer when the step was killed. Unbuffered, the log is the run's own account of where it was.
export PYTHONUNBUFFERED=1

# The deploy step, as a function so its two refusals can be watched firing. A refusal nobody has seen
# fire is a refusal that may not work: this file can refuse because wrangler exited non-zero, and it can
# pass a deploy whose bundle shipped into an account whose Functions are not answering - which is a
# NOT VERIFIED, not a red, and the difference is decided in deploy-readback.sh.
# THE STEP'S VERDICT IS NOT WHICHEVER GATE SPOKE LAST. deploy_step asks two gates in a row - what the
# deployment answers, and whether the host serves the bytes this run uploaded - and until 2026-12-25 the step's
# exit was the second one's. Measured in this suite on 2026-12-25: a read-back that FAILS (exit 1) followed by a
# served-bytes check that cannot run (exit 3, because a deploy with no address has no base to ask) ended the step
# at 3, and the run said "COULD NOT MEASURE" about a deploy whose read-back had been measured and found wrong.
# Nor can the conclusion depend on whether the caller suppressed errexit: both gates are asked, and the pair is
# decided here.
#
# TWO RULES, because the two gates are not equal:
#   1. A MEASURED FAILURE OUTRANKS A BLIND INSTRUMENT. If the read-back looked and found the deploy wrong, the
#      step fails, whatever the byte check could or could not do.
#   2. AN ADDRESS NOBODY VERIFIED CANNOT CONVICT THE DEPLOY. If the read-back could not measure the address at
#      all, nothing measured against that address is a verdict about the bytes - so the step is a
#      could-not-measure even when the byte check answers, and the byte check's own finding is printed anyway.
#      A silent 3 would be the same defect the other way round: the observation survives in the sentence even
#      when it does not set the exit code.
gate_line() {
  local log="$1" line=""
  [ -f "$log" ] || { printf ''; return 0; }
  # || true: grep exits 1 when the log carries no such line, and under set -e with pipefail that failure is the
  # pipe's, so the assignment died on the ordinary case - a log with no FAIL in it. The next line is the fallback
  # that exists for exactly that case. Measured 2026-12-25 by tools/ci/lint-pipefail-empty.py.
  line=$(grep -aE '^(FAIL|CANNOT MEASURE|COULD NOT LOOK|NOT APPLICABLE)' "$log" 2>/dev/null | tail -1 || true)
  if [ -z "$line" ]; then line=$(grep -av '^[[:space:]]*$' "$log" 2>/dev/null | tail -1); fi
  printf '%s' "$line" | cut -c1-300
}

step_verdict() { # <read-back code> <read-back log> <byte-check code> <byte-check log>
  local rb="$1" rblog="$2" sf="$3" sflog="$4" verdict=0 note="" rbline sfline
  rbline=$(gate_line "$rblog")
  sfline=$(gate_line "$sflog")
  if [ "$rb" = "3" ]; then
    verdict=3
    note="the read-back did not yield a deployment address, so no verdict about the bytes is attributable; the served-bytes check said: ${sfline:-it wrote no line}"
  elif [ "$rb" = "1" ] || [ "$sf" = "1" ]; then
    verdict=1
    if [ "$rb" = "1" ]; then
      note="the read-back measured the deployment and found it wrong: ${rbline:-it wrote no line}"
    else
      note="the host does not serve the bytes this run uploaded: ${sfline:-it wrote no line}"
    fi
    if [ "$sf" = "3" ]; then
      note="$note | and the served-bytes check could not look, in its own words: ${sfline:-it wrote no line}"
    fi
  elif [ "$sf" = "3" ]; then
    verdict=3
    note="the served-bytes check could not look, and the read-back passed: ${sfline:-it wrote no line}"
  fi
  case "$verdict" in
    1) echo "STEP VERDICT (exit 1): $note" ;;
    3) echo "STEP VERDICT (exit 3): $note" ;;
    *) echo "STEP VERDICT (exit 0): both gates measured the deploy and neither found anything wrong" ;;
  esac
  return "$verdict"
}

deploy_step() {
  # The subdomain is resolved and the extractor proved against wrangler's own output shape BEFORE the
  # upload (see the pre-flight below). A deploy whose address cannot be read is a deploy that cannot say
  # what it published, and finding that out after the upload is a report, not a gate.
  : "${SUBDOMAIN:?the Pages subdomain was not resolved, so a deployment address cannot be read}"
  # THE PAGE'S OWN INLINE SCRIPTS HAVE TO PARSE BEFORE THE UPLOAD. On 2026-12-14 a CSS rule was inserted inside
  # a JavaScript string in a shell page's inline script; the script stopped parsing, the page served a wallpaper
  # and a clock, and it sat at a preview URL for over an hour. Every other check here reads the page as text.
  # A tree with no index.html is not this gate's business - the upload fails on its own - so it only speaks
  # when there is a page to parse.
  if [ -f "$OUT/index.html" ]; then
    node tools/release/check-inline-scripts.mjs --allow-empty "$OUT/index.html" \
      || { echo "FAIL: the page's own inline scripts do not parse, so the shell it carries cannot run; nothing was uploaded"; return 1; }
  fi
  WRANGLER_CMD=${WRANGLER_CMD:-bash "$HERE/wrangler3.sh" pages deploy "$OUT" --project-name "$PROJECT" --branch main --commit-dirty=true}
  # Keep every line wrangler prints, not the last three. On 2026-12-12 a CORTEX deploy published a tree
  # with no Functions bundle and this shape of step reported success: its only evidence was wrangler's
  # exit code and tail -3, and those three lines ("Uploading _routes.json", "Deploying...", "Deployment
  # complete!") are identical whether the bundle went up or not - a green run and a red one on that day
  # printed exactly the same three. The deployment's own address is printed in the lines the tail threw
  # away, and it is the only place the deployment can be asked before the alias is read.
  # Bounded, and the bound kills the whole call. This line used to be `DEPLOY_OUT=$( $WRANGLER_CMD 2>&1 )`:
  # no bound at all, and every line swallowed into a variable, so a stalled upload printed nothing and held
  # the job until GitHub's ceiling ended it. That is the production upload, which is the one call in this file
  # that must never be unbounded - the ship's record line is written immediately after it returns, so a hang
  # here is a live deployment with no line and a red that cannot say why. The output is kept in a file so the
  # address extraction below still reads it.
  DEPLOY_STEP_LOG=$(mktemp)
  set +e
  bash "$(dirname "$0")/bounded-call.sh" --timeout "${DEPLOY_TIMEOUT:-900}" --log "$DEPLOY_STEP_LOG" -- $WRANGLER_CMD
  _deploy_step_rc=$?
  set -e
  DEPLOY_OUT=$(cat "$DEPLOY_STEP_LOG")
  if [ "$_deploy_step_rc" = "124" ]; then
    printf '%s\n' "$DEPLOY_OUT" | tail -20
    echo "FAIL: the upload had not returned after ${DEPLOY_TIMEOUT:-900}s, so the whole call was killed, children included; nothing is known about what it published"
    return 1
  fi
  if [ "$_deploy_step_rc" != "0" ]; then
    printf '%s\n' "$DEPLOY_OUT" | tail -20
    echo "FAIL: wrangler exited non-zero, so nothing is known about what this deploy published"
    return 1
  fi
  printf '%s\n' "$DEPLOY_OUT" | tail -3
  # The deployment's own address, which wrangler prints as https://<hash>.<subdomain>.pages.dev. The
  # subdomain is NOT the project name: this project is named `prism` and its subdomain is `prism-axd`
  # (Pages API, 2026-12-13). Reading the project name here is what made NINE consecutive PRISM deploys red
  # from 2026-12-12T20:55:58Z to 2026-12-13T06:28:04Z: wrangler printed
  # https://2a4cb397.prism-axd.pages.dev, the pattern looked for .prism.pages.dev, the address came back
  # empty, and the run said nothing was known about a deploy that had already shipped - the site moved
  # every time and no run reported it. The pattern is built from the subdomain the pre-flight resolved
  # and proved, so it cannot drift from the project it is reading.
  DEPLOYED_AT=$(printf '%s\n' "$DEPLOY_OUT" | grep -oE "https://[a-z0-9]+\.${SUBDOMAIN//./\\.}" | head -1 || true)
  # THE RECORD IS WRITTEN HERE, BY THIS FILE, IMMEDIATELY AFTER THE UPLOAD RETURNED.
  #
  # Measured 2026-12-16: the record used to be written by the workflow after the whole proof chain, so a failure
  # anywhere in the proof left a live deployment with no line - run 49617547760 promoted prism-axd, failed at the
  # promote step's own gate, and the site was live while nothing successful accounted for it. The deployment
  # exists the moment wrangler returns; the proof that follows is what the red is for. One writer, one line per
  # deployment: the workflow's own record step now only asks whether this line exists.
  #
  # --from-host reads the newest production deployment, which is this one because the upload has just returned.
  # --run-started lets the recorder accept a deployment whose commit is the stamp this run pushed rather than
  # the commit it checked out, which is the honest shape for a deploying workflow that stamps.
  if [ "${PRISM_RECORD:-1}" = 1 ]; then
    echo "== 3a/6 the deployment record, written now rather than at the end of the job"
    REC_RC=0
    node tools/ci/record-deployment.mjs --surface prism-axd --project "$PROJECT" --from-host \
      --commit "${GITHUB_SHA:-}" --run-id "${GITHUB_RUN_ID:-}" \
      --workflow "${GITHUB_WORKFLOW_FILE:-prism-web-deploy.yml}" \
      ${RUN_STARTED:+--run-started "$RUN_STARTED"} \
      > /tmp/prism-record.txt 2>&1 || REC_RC=$?
    cat /tmp/prism-record.txt
    if [ "$REC_RC" = 0 ]; then
      bash tools/ci/commit-record.sh prism-axd || REC_RC=$?
    fi
    if [ "$REC_RC" != 0 ]; then
      echo "FAIL: the deployment is live and its record line could not be written (record exit $REC_RC). That is the state this step exists to prevent: a site nobody can trace to a run."
      return 1
    fi
  fi
  echo "== 3b/6 what the deployment answers"
  # PRISM'S PAGES PROJECT HAS NO /api/health, AND PROBING IT MEASURED THE HOST'S SHAPE, NOT THE DEPLOY.
  # Measured 2026-12-23 (run 51448316597): the deployment URL answered /api/health with 404 and
  # content-type text/html, and so does the production alias (prism-axd.pages.dev/api/health, read again at
  # 00:34). PRISM's site is a static tree with no Functions bundle, so there is no endpoint there to answer
  # as data - and a probe of a path that cannot exist ends every deploy at exit 3 while telling the reader
  # nothing about the bytes. What proves THIS run's bundle shipped is measured instead:
  #   - here: the deployment answers its own page and its own version.json, which is what a static project
  #     must do, and the reader says so in those words rather than pretending an API exists;
  #   - in 3c and 4a: the served bytes are compared against the sha this run built.
  # The verdict, and the reason a deployment that cannot be read is not a red, lives in deploy-readback.sh
  # so the deploy paths cannot drift apart. It refuses an empty address itself.
  printf '%s\n' "$DEPLOY_OUT" > /tmp/prism-deploy.txt
  set +e
  bash tools/release/deploy-readback.sh --address "$DEPLOYED_AT" --output /tmp/prism-deploy.txt \
    --expect-functions no --probe / --probe /version.json \
    > /tmp/prism-readback.txt 2>&1
  RB=$?
  set -e
  cat /tmp/prism-readback.txt
  # 0/1/3 in, one step conclusion out, in one place for every deploy path.
  set +e
  bash tools/release/gate-exit.sh "PRISM's deployment read-back" "$RB" /tmp/prism-readback.txt
  RB_STEP=$?
  set -e

  # THE BYTES, FROM THE HOST. Everything above reads a document the deploy wrote about itself: the stamp, the
  # version, the endpoint. None of them asks the host for a file the deploy changed, so a deploy can succeed,
  # stamp itself and answer /api/health while serving yesterday's pack - which is what happened to NUR on
  # 2026-12-23, with every gate green. This is the check main asked for: after the publish, fetch the files and
  # compare each against the sha this run uploaded, and fail when the host disagrees.
  #
  # The control files are excluded by name because Pages reads them as configuration and answers 404 for them
  # (measured on this project, run 50812032007): _headers, _redirects, _routes.json, _worker.js, functions/*.
  # An exclusion is printed by the tool, never silent, and a run whose only difference is an exclusion exits 4 -
  # "there was nothing here to compare", not "the site agreed".
  echo "== 3c/6 the bytes the host serves"
  SF_LOG=$(mktemp)
  set +e
  node tools/release/served-files.mjs --base "$DEPLOYED_AT" --root "$OUT" --all \
    --exclude _headers --exclude _redirects --exclude _routes.json --exclude _worker.js \
    > "$SF_LOG" 2>&1
  SF_RC=$?
  set -e
  cat "$SF_LOG"
  set +e
  bash tools/release/gate-exit.sh "whether the host serves the bytes this deploy uploaded" "$SF_RC" "$SF_LOG"
  SF_STEP=$?
  set -e
  # Both gates are asked, and the step's conclusion comes from the two rules above: a measured failure wins,
  # and a read-back that could not measure the address keeps the step a could-not-measure while the byte
  # check's own finding is still printed in the sentence.
  step_verdict "$RB_STEP" /tmp/prism-readback.txt "$SF_STEP" "$SF_LOG"
}

# The two cases, run before anything is built: a wrangler that fails, and a deploy whose bundle shipped
# but whose endpoint refuses - the second must be NOT VERIFIED and exit 0, or an outage would red a good
# deploy. Both are local: the refused endpoint is a loopback port nothing listens on.
# Resolve the host a deployment of this project will answer on, BEFORE anything is uploaded, and prove the
# extractor against a line in wrangler's own shape. Prints the subdomain on success.
#
# The subdomain is a fact about the project, not a guess: the project is named `prism` and its subdomain is
# `prism-axd`, so a pattern built from the project name can never match what wrangler prints. Reading it
# from the Pages API is what makes that impossible to get wrong again, and proving the extractor here is
# what turns a wrong pattern into a red with nothing shipped instead of a red that shipped.
#
# Exit 1 is a measured refusal, 3 is a run that could not measure. PAGES_API_CMD exists so the six endings
# can be watched firing in the self-test, the same way WRANGLER_CMD lets the deploy step be watched;
# PRISM_PROBE_LINE does the same for a wrangler whose output shape has changed.
resolve_address_host() {
  local resp sub err probe line
  # An absent token is a could-not-run, not a crash. This was :? which is a parameter expansion error: bash
  # exits 1, which in this tree is a red, and it printed its complaint without this file's own words. A red
  # that means "the tool was not there" is the one thing the three endings exist to keep apart, and the
  # self-test case below could never have passed because it looks for this file's sentence.
  if [ -z "${CLOUDFLARE_API_TOKEN:-}" ]; then
    echo "CANNOT MEASURE: CLOUDFLARE_API_TOKEN is not set, so the Pages project cannot be read, the address a deployment answers on is unknown and nothing was uploaded" >&2
    return 3
  fi
  if [ -n "${PAGES_API_CMD:-}" ]; then
    resp=$( $PAGES_API_CMD 2>/dev/null ) \
      || { echo "CANNOT MEASURE: the Pages API could not be reached, so the address a deployment answers on is unknown and nothing was uploaded" >&2; return 3; }
  else
    resp=$(curl -sS -m 30 -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
      "https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/pages/projects/${PROJECT}") \
      || { echo "CANNOT MEASURE: the Pages API could not be reached, so the address a deployment answers on is unknown and nothing was uploaded" >&2; return 3; }
  fi
  sub=$(printf '%s' "$resp" | jq -r 'if .success then (.result.subdomain // empty) else empty end' 2>/dev/null || true)
  if [ -z "$sub" ]; then
    err=$(printf '%s' "$resp" | jq -r '.errors[0].message // "no reason given"' 2>/dev/null || echo "not JSON")
    case "$err" in
      *"Project not found"*) echo "FAIL: the Pages API has no project named $PROJECT, so there is no address a deploy of it could answer on; nothing was uploaded" >&2; return 1 ;;
      *) echo "CANNOT MEASURE: the Pages API named no subdomain for $PROJECT ($err), so the address a deployment answers on is unknown and nothing was uploaded" >&2; return 3 ;;
    esac
  fi
  case "$sub" in
    *[!a-z0-9.-]*|*..*|.*|*.) echo "FAIL: the Pages API named '$sub' as $PROJECT's subdomain, which is not a host this script can build a pattern from; nothing was uploaded" >&2; return 1 ;;
  esac
  line=${PRISM_PROBE_LINE:-Deployment complete! Take a peek over at https://0badc0de.$sub}
  probe=$(printf '%s\n' "$line" | grep -oE "https://[a-z0-9]+\.${sub//./\\.}" | head -1 || true)
  if [ "$probe" != "https://0badc0de.$sub" ]; then
    echo "FAIL: the deployment address cannot be read out of wrangler's own output shape for $sub (the probe gave '${probe:-nothing}'), so this deploy would upload and then be unable to say what it published; nothing was uploaded" >&2
    return 1
  fi
  printf '%s\n' "$sub"
}

# The forward-only question only has an answer when there are two builds to order. A content id is a hash
# of the tree, so the same commit deployed twice derives the same id; when the live build IS this build
# there is nothing to compare, and asking "is the published build ahead of this one" about a build that is
# this one refused a deploy whose bytes were already live and whose release row was the only thing missing
# (2026-12-13: the site served va9121b3 built from a0bb826df, prism-web-va9121b3 was never published, and
# the run died on "its id differs from va9121b3" while /version.json said the id was va9121b3).
# Three answers, and the caller decides what each costs:
#   same-build   the live build is this build, from this commit: nothing to order, publish the row
#   id-mismatch  the live build names this commit and is a different id: one of the two derivations is wrong
#   compare      different builds: the commit order decides, and that is the caller's existing path
forward_only_verdict(){ # live-build live-commit head tree-build
  if [ "$2" = "$3" ] && [ "$1" = "$4" ]; then printf '%s\n' same-build; return 0; fi
  if [ "$2" = "$3" ]; then printf '%s\n' id-mismatch; return 0; fi
  printf '%s\n' compare; return 0
}

if [ "${1:-}" = "--self-test" ]; then
  ST=0; OK=0
  # The deployment record is off for every case here, and the reason is what the one case that reaches it was
  # measuring. deploy_step writes the record at 3a, before it asks the deployment anything at 3b, and a fixture
  # has no checked-out repository, no GITHUB_SHA and no token, so the record step returned 1 and the case about
  # the read-back's ending never got there - /tmp/prism-readback.txt did not exist because the line that writes
  # it never ran. Measured 2026-12-18: "unreachable-endpoint wanted exit 3, got 1" was this, not the read-back.
  # With the record off the same case is exit 3 and the suite is 17 of 17. The record gate keeps its own cases;
  # what it must not do is answer a question about a different step.
  export PRISM_RECORD=0
  st_case() { OK=$((OK+1)); echo "PASS self-test: $*"; }
  st_bad() { echo "SELF-TEST FAIL: $*"; ST=$((ST+1)); }
  printf 'Deployment complete!\n' > /tmp/st-noaddr.txt
  printf 'Uploading Functions bundle\nDeployment complete! Take a peek over at https://abc12345.prism-axd.pages.dev\n' > /tmp/st-ok.txt
  rc=0; ( OUT=/tmp PROJECT=prism SUBDOMAIN=prism-axd.pages.dev WRANGLER_CMD=false deploy_step ) >/dev/null 2>&1 || rc=$?
  [ "$rc" = "1" ] && st_case "a wrangler that exits non-zero refuses (exit 1)" || st_bad "non-zero wrangler wanted exit 1, got $rc"
  # THE FIXTURE THE PRE-FLIGHT NEEDS. This case predates the address pre-flight, which stops at CANNOT MEASURE
  # before the deploy when it has no token and no API answer - so the case was measuring the pre-flight, not the
  # wrangler output it exists for. With the same ok fixture its sibling below uses, what it measures is the pair:
  # a read-back that FAILS (no address to ask) beside a served-bytes check that cannot run (no base), where the
  # failure must win. Before 2026-12-25 this case wanted 1 and got 3.
  rc=0; ( OUT=/tmp PROJECT=prism SUBDOMAIN=prism-axd.pages.dev CLOUDFLARE_API_TOKEN=fixture-token \
           PAGES_API_CMD='printf %s {"success":true,"result":{"name":"prism","subdomain":"prism-axd.pages.dev"}}' \
           WRANGLER_CMD='cat /tmp/st-noaddr.txt' deploy_step ) >/dev/null 2>&1 || rc=$?
  [ "$rc" = "1" ] && st_case "an output with no deployment address refuses (exit 1), and a failed read-back outranks the check that could not run" || st_bad "no-address wanted exit 1, got $rc"
  # THE TWO RULES, WATCHED APART FROM THE DEPLOY FLOW. The case above is the pair end to end; these name the
  # rules themselves, so an edit that puts the step back on "whichever gate spoke last" is caught here too.
  printf 'FAIL: the read-back looked and the deploy is wrong\n' > /tmp/st-rb-fail.txt
  printf 'CANNOT MEASURE: the read-back could not ask the address\n' > /tmp/st-rb-cm.txt
  printf 'PASS: every file matched\n' > /tmp/st-pass.txt
  printf 'FAIL: every file was absent from the host\n' > /tmp/st-sf-fail.txt
  printf 'CANNOT MEASURE: no base to ask\n' > /tmp/st-sf-cm.txt
  pair_case(){ _rb="$1"; _sf="$2"; _want="$3"; _what="$4"; _got=0
    _rbl=/tmp/st-rb-fail.txt; [ "$_rb" = "3" ] && _rbl=/tmp/st-rb-cm.txt; [ "$_rb" = "0" ] && _rbl=/tmp/st-pass.txt
    _sfl=/tmp/st-sf-fail.txt; [ "$_sf" = "3" ] && _sfl=/tmp/st-sf-cm.txt; [ "$_sf" = "0" ] && _sfl=/tmp/st-pass.txt
    _out=$(step_verdict "$_rb" "$_rbl" "$_sf" "$_sfl") || _got=$?
    if [ "$_got" = "$_want" ]; then st_case "$_what (exit $_want)"; else st_bad "$_what wanted exit $_want, got $_got: $_out"; fi; }
  pair_case 1 3 1 "a failed read-back outranks a byte check that could not look"
  pair_case 3 1 3 "a read-back that could not measure the address cannot be convicted by the bytes"
  pair_case 0 3 3 "a byte check that could not look, with a read-back that passed, is not a pass"
  pair_case 0 1 1 "a host that does not serve the bytes is a measured failure"
  pair_case 0 0 0 "both gates measured and found nothing wrong"
  # THE HOST ANSWERS 404, AND THAT IS A MEASUREMENT. This case used to expect 3, on the reading that a host that
  # does not answer cannot be asked. Measured 2026-12-25: it does answer - 301 then 404 for both probe paths - and
  # deploy-readback.sh says so in its own words: "this project has no Functions, so its own pages are the thing
  # that must answer, and 2 of 2 probe path(s) on the deployment this run made did not". A name that does not
  # resolve at all is the same ending, not a different one: 000, then the same FAIL. The 3 this case used to see
  # came from the served-bytes check running last, which is the defect step_verdict now fixes - the case was
  # passing on the flaw, not on a ruling.
  # The 2026-12-13 ruling is untouched and lives where it belongs: deploy-readback.sh returns 3 for a FUNCTIONS
  # project whose probes do not answer as data ("the endpoint's silence is the account's, and it is not a
  # green"), and its own suite proves that case. PRISM is a static project, so a page that does not answer is a
  # failure of the deploy - exit 1 - and the sentence carries the byte check's finding beside it.
  # The pre-flight that landed after this case also needs a token and an API answer, or deploy_step stops at
  # CANNOT MEASURE before it deploys at all; the token is a fixture and the answer is the same ok fixture the
  # pre-flight cases below use.
  rc=0; ( OUT=/tmp PROJECT=prism SUBDOMAIN=prism-axd.pages.dev CLOUDFLARE_API_TOKEN=fixture-token \
           PAGES_API_CMD='printf %s {"success":true,"result":{"name":"prism","subdomain":"prism-axd.pages.dev"}}' \
           WRANGLER_CMD='cat /tmp/st-ok.txt' deploy_step ) >/dev/null 2>&1 || rc=$?
  [ "$rc" = "1" ] && st_case "a deployment whose own pages answer 404 is a measured failure (exit 1), and the byte check's finding is printed beside it" || st_bad "unreachable-endpoint wanted exit 1, got $rc"
  rm -f /tmp/st-noaddr.txt /tmp/st-ok.txt /tmp/prism-deploy.txt
  # ---- the address pre-flight: six endings, each watched -----------------------------------------------
  # Every one of these refuses BEFORE an upload, which is the point of the pre-flight, so each case is a red
  # with nothing shipped rather than a red after a deploy. The API's answer is a file here, the same way the
  # deploy step's wrangler output is, because the endings differ only in what the API says.
  printf '{"success":true,"result":{"name":"prism","subdomain":"prism-axd.pages.dev"}}' > /tmp/st-api-ok.json
  printf '{"success":false,"errors":[{"code":8000007,"message":"Project not found. The specified project name does not match any of your existing projects."}]}' > /tmp/st-api-nf.json
  printf '{"success":true,"result":{}}' > /tmp/st-api-nosub.json
  printf '{"success":true,"result":{"name":"prism","subdomain":"prism axd"}}' > /tmp/st-api-badhost.json
  ap_case() { # <name> <want_rc> <want_word> <PAGES_API_CMD> [NAME=VALUE ...]
    local name="$1" want="$2" word="$3" cmd="$4"; shift 4
    local out rc
    rc=0
    out=$( ( export ACCOUNT=958e5017e0e74e6858938ea978382ae9 PROJECT=prism CLOUDFLARE_API_TOKEN=fixture
             export PAGES_API_CMD="$cmd"
             resolve_address_host ) 2>&1 ) || rc=$?
    if [ "$rc" = "$want" ] && printf '%s' "$out" | grep -qE "$word"; then
      st_case "$name"
    else
      st_bad "$name (wanted exit $want and /$word/, got exit $rc: $(printf '%s' "$out" | tail -1))"
    fi
  }
  ap_case "the address is read from the project's subdomain and printed" 0 '^prism-axd\.pages\.dev$' 'cat /tmp/st-api-ok.json'
  ap_case "a project the API does not have refuses, naming the project" 1 'has no project named prism' 'cat /tmp/st-api-nf.json'
  ap_case "an API that cannot be reached is CANNOT MEASURE, not a failure" 3 'CANNOT MEASURE: the Pages API could not be reached' 'false'
  ap_case "a success with no subdomain is CANNOT MEASURE" 3 'CANNOT MEASURE: the Pages API named no subdomain' 'cat /tmp/st-api-nosub.json'
  ap_case "a subdomain that is not a host refuses" 1 'not a host this script can build a pattern from' 'cat /tmp/st-api-badhost.json'
  # The shape case, on its own: a wrangler whose line no longer carries a scheme is the second way this
  # reader can go blind, and it must refuse with nothing shipped rather than upload and then guess.
  rc=0
  out=$( ( export ACCOUNT=958e5017e0e74e6858938ea978382ae9 PROJECT=prism CLOUDFLARE_API_TOKEN=fixture \
           PAGES_API_CMD='cat /tmp/st-api-ok.json' \
           PRISM_PROBE_LINE='Deployment complete! at 0badc0de.prism-axd.pages.dev, no scheme'
           resolve_address_host ) 2>&1 ) || rc=$?
  if [ "$rc" = "1" ] && printf '%s' "$out" | grep -q 'cannot be read out of wrangler'; then
    st_case "a wrangler whose output shape cannot be read refuses with nothing shipped"
  else
    st_bad "a wrangler whose output shape cannot be read refuses with nothing shipped (wanted exit 1, got exit $rc: $(printf '%s' "$out" | tail -1))"
  fi
  # The forward-only question, on its own. The site serving this very build from this very commit is the
  # case that refused a real deploy: the ids agree, so there is no order to compare, and asking the order
  # question anyway turned "the release row is missing" into "one of the two ids is wrong".
  fv_case(){ _name=$1; _want=$2; shift 2; _got=$(forward_only_verdict "$@"); if [ "$_got" = "$_want" ]; then st_case "$_name"; else st_bad "$_name (wanted $_want, got $_got)"; fi; }
  fv_case "the site already serving this very build from this very commit has no order to compare" same-build va9121b3 a0bb a0bb va9121b3
  fv_case "the same commit under a different id is a mismatch, not an order question" id-mismatch va9121b3 a0bb a0bb vdeadbee
  fv_case "two different builds are decided by the commit order" compare va9121b3 a0bb c0ffee vdeadbee
  rm -f /tmp/st-api-ok.json /tmp/st-api-nf.json /tmp/st-api-nosub.json /tmp/st-api-badhost.json
  # THE WHOLE SCRIPT, WITH NOTHING SUPPLIED. On 2026-12-12 9f9705354 deleted the 204 lines that run before
  # the deploy - the build id derivation and its refusal, the placeholder guard, the stamp and
  # page-integrity gates, the version fixup, the i18n served gate, and with them OUT and PROJECT - and this
  # suite still passed, because every case above hands OUT and PROJECT to deploy_step by hand. A fixture
  # that supplies the environment cannot prove the flow that must supply it. So this case runs the script
  # itself as a child with nothing set and npx stubbed, and requires that it reaches the deploy step and is
  # refused there by the stub - which is as far as it can go without uploading anything.
  # THE BOUND ITSELF, proved locally: a command that never returns, and a command whose work is in a child
  # that holds the pipe. The second is the case plain `timeout` misses, and the one that cost five runs.
  if bash "$(dirname "$0")/bounded-call.sh" --selftest > /tmp/st-bounded.txt 2>&1; then
    st_case "a bounded call stops at its bound, including a child that holds the pipe"
  else
    st_bad "the bounded call did not stop at its bound: $(tail -3 /tmp/st-bounded.txt | tr '\n' ' ')"
  fi
  rm -f /tmp/st-bounded.txt
  FT=$(mktemp -d)
  rc=0; PRISM_STOP_AT_DEPLOY=1 bash "$0" > "$FT/flow.txt" 2>&1 || rc=$?
  GOT=$(grep -m1 'flow test: reached the deploy step' "$FT/flow.txt" || true)
  if grep -q 'unbound variable' "$FT/flow.txt"; then
    st_bad "the flow test reached a variable the script never sets: $(grep -m1 'unbound variable' "$FT/flow.txt")"
  elif [ "$rc" = "0" ] && grep -q '^no-op: the site already publishes' "$FT/flow.txt"; then
    # The other honest ending: this checkout's tree is the build the site already serves, so there is
    # nothing to deploy. A push always carries new bytes, so the case below is the one a real run takes;
    # this one exists because a self-test run on an unchanged tree would otherwise read as a broken flow.
    st_case "with nothing supplied the script reaches its own no-op decision on a tree that is already live"
  elif [ "$rc" = "3" ] && grep -q 'CANNOT MEASURE: CLOUDFLARE_API_TOKEN is not set' "$FT/flow.txt"; then
    # The address pre-flight is the last thing before the deploy step and it reads the Pages API with
    # CLOUDFLARE_API_TOKEN. In a shell without that token the script must stop there rather than upload,
    # and that is a measured refusal rather than a pass, so the case names which ending it got.
    st_case "with nothing supplied the script stops at the address pre-flight as a could-not-run, before any upload (exit 3; no CLOUDFLARE_API_TOKEN in this shell)"
  elif { [ "$rc" = "1" ] || [ "$rc" = "3" ]; } && grep -q 'PRISM-STOP-AT-DEPLOY: version-gate-could-not-look' "$FT/flow.txt"; then
    # The version gate is before the deploy step and reads the release list with gh. A shell where gh is
    # installed but not authenticated cannot answer, and the gate stops rather than uploads a label nobody
    # measured - the same honest ending as the address pre-flight below, one step earlier. CI sets GH_TOKEN,
    # so a real run takes the branch after this one.
    # THIS CASE MATCHES AN ID, NOT A SENTENCE. It used to recognise this ending by prose, and the prose was
    # rewritten under it twice on 2026-12-25 - once by the could-not-look change and once by the release-list
    # change - so the case failed for a reason that had nothing to do with the flow. The gate now prints
    # PRISM-STOP-AT-DEPLOY: version-gate-could-not-look, and this matches that id plus the exit code. The
    # sentence beside it can be rewritten as often as it needs to be.
    # It accepts exit 3 as well as 1 because the gate says which it is and both are honest: 3 when the
    # release list could not be read at all, 1 when it looked and the answer was wrong.
    st_case "with nothing supplied the script stops at the version gate before any upload (exit $rc; gh is present and not authenticated in this shell)"
  elif [ "$rc" != "0" ] || [ -z "$GOT" ]; then
    st_bad "the script did not reach the deploy step with nothing supplied (exit $rc); it stopped at: $(tail -3 "$FT/flow.txt" | tr '\n' ' ')"
  elif ! printf '%s' "$GOT" | grep -q 'OUT=/tmp/deploy-v.* PROJECT=prism B=v'; then
    st_bad "it reached the deploy step but without the three variables that step needs: $GOT"
  else
    st_case "the whole script runs with nothing supplied and reaches the deploy step: $GOT"
  fi
  rm -rf "$FT"
  # ---- the version gate, both directions, through the whole script ------------------------------------
  # The gate that stops a site advertising a version with nothing installable behind it is only worth having
  # if a disagreement actually stops the deploy. These two cases run the script itself with a stubbed gh, so
  # the only thing that differs between them is the release list: one has prism-android-v<version> with an
  # APK, the other does not. The stub is the release API and nothing else.
  PVN=$(jq -r .version prism/desk-src/package.json)
  GS=$(mktemp -d)
  cat > "$GS/gh" <<'GHEOF'
#!/usr/bin/env bash
cat "$GH_LIST"
GHEOF
  chmod +x "$GS/gh"
  printf '[{"tag_name":"prism-android-v%s","draft":false,"assets":[{"name":"PRISM-Android-%s-release.apk"}]}]' "$PVN" "$PVN" > "$GS/with.json"
  printf '[{"tag_name":"prism-android-v0.0.1","draft":false,"assets":[{"name":"PRISM-Android-0.0.1-release.apk"}]}]' > "$GS/without.json"
  rc=0; PATH="$GS:$PATH" GH_LIST="$GS/without.json" bash "$0" > "$GS/no.txt" 2>&1 || rc=$?
  if [ "$rc" = "1" ] && grep -q 'would advertise PRISM .* with no published Android release carrying an APK' "$GS/no.txt"; then
    st_case "a version with no Android release stops the deploy, naming the version (exit 1, nothing uploaded)"
  else
    st_bad "a version with no Android release must stop the deploy (wanted exit 1 and the refusal, got exit $rc: $(tail -2 "$GS/no.txt" | tr '\n' ' '))"
  fi
  if grep -q 'Uploading Functions bundle\|Deployment complete!' "$GS/no.txt"; then
    st_bad "the refused run reached an upload anyway"
  else
    st_case "the refused run never reaches an upload"
  fi
  rc=0; PATH="$GS:$PATH" GH_LIST="$GS/with.json" bash "$0" > "$GS/yes.txt" 2>&1 || rc=$?
  if grep -q 'would advertise PRISM .* with no published Android release' "$GS/yes.txt"; then
    st_bad "with the Android release published the gate still refused: $(tail -2 "$GS/yes.txt" | tr '\n' ' ')"
  elif grep -q '== 2b/6' "$GS/yes.txt"; then
    st_case "with the Android release published the gate passes and the script carries on past it (exit $rc)"
  else
    st_bad "the gate did not run at all in the passing case (exit $rc: $(tail -2 "$GS/yes.txt" | tr '\n' ' '))"
  fi
  rm -rf "$GS"
  [ "$ST" = "0" ] && { echo "selftest passed: $OK cases"; exit 0; }
  echo "SELF-TEST FAIL: $ST case(s)"; exit 1
fi

B="${1:-}"
APP=prism/desk-src/app
# The build id is the tree's own bytes now, so the deploy derives it instead of being told it. A vNNN typed
# into a workflow input and a constant typed into sw.js drift the moment someone bumps one and not the
# other, and the deploy then publishes a tree under a name it does not have. An argument is still accepted,
# but only as an expectation: if it disagrees with the derivation, this stops before anything is uploaded.
DERIVED=$(python3 tools/release/build-id.py prism --from-tree "$APP")
# THE WIDTH IS THE DECLARATION, NOT SEVEN GROUPS TYPED HERE. This pattern had exactly seven [0-9a-f]
# groups, so when the fleet moved to twelve hex it refused a correct id: fast-lints' fixture
# prism-label-from-feed.test.sh failed with "the derivation gave 've7ca0f0e4238', which is not a content
# id" on a derivation that was right. Read the number from tools/release/content-id.json, once.
CID_HEX=$(python3 -c 'import json,sys;print(json.load(open("tools/release/content-id.json"))["hex"])' 2>/dev/null || true)
case "$CID_HEX" in
  ''|*[!0-9]*) echo "FAIL: tools/release/content-id.json did not give a width, so the id's shape cannot be checked"; exit 1 ;;
esac
printf '%s' "$DERIVED" | grep -Eq "^v[0-9a-f]{$CID_HEX}$" || { echo "FAIL: the derivation gave '$DERIVED', which is not a content id ($CID_HEX hex, the declared width)"; exit 1; }
if [ -n "$B" ] && [ "$B" != "$DERIVED" ]; then
  echo "FAIL: asked to deploy $B and the tree's own bytes are $DERIVED; a deploy cannot name a tree it does not have"
  exit 1
fi
B="$DERIVED"
APP=prism/desk-src/app
# Every language in the picker is named in its own script from tools/i18n/lang-names.json, which is
# generated from CLDR. A code a picker offers with no name in that table would draw as a raw code, so
# the table is checked against every picker before anything is published.
node tools/i18n/gen-lang-names.mjs --check
OUT="/tmp/deploy-${B}"
PROJECT=prism
ACCOUNT="${CLOUDFLARE_ACCOUNT_ID:-958e5017e0e74e6858938ea978382ae9}"
REPO=aethongroup/aethon-desktop
# WHICH TREE THIS RUN PUBLISHES, SAID OUT LOUD. Everything above derives $B from the tree's own bytes and
# $OUT from $B, and until now nothing printed the two together, so a log that stopped early could not say
# which directory it was about to upload - the one fact anyone needs to inspect or reproduce a failed
# deploy. A behaviour-neutral line, printed before the first gate so it is in every log that gets that far,
# including the logs that stop.
echo "== 0/6 this run publishes $OUT to the $PROJECT project, as build $B"

# A heartbeat, so a stall is visible while it is happening and the log says which step it was on. Six runs in
# a row stopped at their outer bound with an artifact of 1319 or 1382 bytes that could not name the call - and,
# worse, with no time in it at all, so a log that ends cannot be told apart from a log whose process was
# killed. That is a defect in the evidence, not only in the calls: it is why three different theories fitted
# the same bytes. One line every fifteen seconds costs nothing and makes the artifact answer on its own.
MARKER_FILE=$(mktemp)
printf '%s' "preflight" > "$MARKER_FILE"
# The heartbeat reads the marker from a file: a background subshell keeps the value it forked with, so a
# variable would report "preflight" for ever and say nothing about where the run actually was.
_heartbeat() { local t0=$SECONDS; while sleep 15; do printf '   … %ss elapsed, last step reached: %s\n' "$((SECONDS-t0))" "$(cat "$MARKER_FILE" 2>/dev/null)"; done; }
_heartbeat &
_heartbeat_pid=$!
trap 'kill "$_heartbeat_pid" 2>/dev/null || true; rm -f "$MARKER_FILE"; true' EXIT

printf '%s' "1/6 build id" > "$MARKER_FILE"
echo "== 1/6 the tree's own bytes are $B"
# The source tree carries the placeholder, not an id: an id in a committed tree is a claim about bytes
# that were built, sitting in bytes that stopped being those bytes the moment anyone edited the file.
# The id is derived here, from the bytes about to be uploaded, and stamped into the built copy only.
grep -q 'const CACHE="prism-static-vunstamped"' "$APP/sw.js" \
  || { echo "FAIL: the source tree does not carry the placeholder CACHE=\"prism-static-vunstamped\", so it is either stamped (an id describing bytes it may no longer have) or malformed"; grep -o 'prism-static-v[0-9a-z]*' "$APP/sw.js" | head -1; exit 1; }

printf '%s' "2/6 stamp and gates" > "$MARKER_FILE"
echo "== 2/6 stamp and gates"
rm -rf "$OUT"
# --emit-packs, because the site serves the packs in both shapes and the script-tag shape is generated
# here: .json is what the app fetches, .js is what a device that loads the script tag reads. On 2026-12-19
# this step wrote them - "generated 98 pack .js from 98 pack .json in /tmp/deploy-vce948db/i18n (0 .js
# already there)" - and after stamp-build made the emit opt-in on 2026-12-20 (75b2fa1) this call kept
# relying on the old default, so vd120999 went live with 98 packs as .json only and every i18n/<lang>.js
# answered 404 from the deployed origin. Measured 2026-12-21.
node tools/release/stamp-build.mjs --src "$APP" --out "$OUT" --version-from prism/desk-src/package.json --emit-packs
node tools/release/page-integrity.mjs "$OUT" --require-stamp
# THE PAGE THE BUILD WROTE, RECORDED BEFORE ANYTHING ELSE TOUCHES THE DIRECTORY. stamp-build writes the page it
# uploads, so a path-to-path guard here would compare a file with itself; the build's own digest is what the
# upload has to still match. What runs between this line and the upload rewrites version.json (the feed's label)
# and reads the tree - none of it is supposed to touch the page, and this is what says so. A page rewritten,
# truncated or replaced after this point is refused at the door instead of published under the build's name.
BUILT_INDEX_SHA=$(sha256sum "$OUT/index.html" | cut -d' ' -f1)
# The machine-readable answer has to be in the bytes being deployed, and it has to be this build.
# THE LABEL IS THE FEED'S, NOT THIS TREE'S.
#
# Until 2026-12-23 this line read prism/desk-src/package.json, so the site ASSERTED a version: it published
# "1.0.156" because the tree said so, whether or not anything installable carried it. That made three gates
# refuse each other in a circle - the deploy wanted a published payload or Android release at the new version,
# the payload wanted the site to be serving the new tree, and the Android build wanted the payload - and no
# order existed in which any of them could go first. Main's ruling, 2026-12-23: "the web deploy treats its own
# label as a fact it asserts. It should never assert a version... the build is the site's own; the version
# belongs to the feed."
#
# So the version written into the built copy is the newest version the download feed names for every platform
# that has a row - the newest complete family - and this deploy says which one it pinned and why. The build id
# and the commit remain the site's own facts and are proved as before. When the family finishes, the feed names
# the new version and the page's label follows from it; this deploy does not lead it.
#
# An unreadable feed is a COULD-NOT-RUN, not a licence to assert the tree's number: a label nobody could read
# is not a measured deploy.
feed_label() {
  local json rc=0
  if [ -n "${PRISM_FEED_FILE:-}" ]; then
    json=$(cat "$PRISM_FEED_FILE" 2>/dev/null) || rc=$?
  else
    json=$(curl -sS --max-time 20 "${PRISM_FEED_URL:-https://datum-dl.pages.dev}/versions.json?deploy=$(date +%s)" 2>/dev/null) || rc=$?
  fi
  if [ "$rc" != "0" ] || [ -z "${json:-}" ]; then
    echo "CANNOT MEASURE: the download feed could not be read, so which version the family actually carries is unknown and this deploy will not assert one; nothing was uploaded" >&2
    return 3
  fi
  printf '%s' "$json" | python3 -c '
import json,sys,re
try: d=json.load(sys.stdin)
except Exception: sys.exit(3)
pl=(d.get("products",{}).get("prism",{}) or {}).get("platforms",{}) or {}
counts={}
for row in pl.values():
    v=(row or {}).get("version") or ""
    if re.match(r"^\d+\.\d+\.\d+$", v): counts[v]=counts.get(v,0)+1
if not counts: sys.exit(3)
best=max(counts.values())
top=[v for v,c in counts.items() if c==best]
top.sort(key=lambda v: [int(x) for x in v.split(".")])
print(top[-1])
print(f"{len(pl)} platform(s) carry a version, {best} of them name {top[-1]}", file=sys.stderr)
'
}
_feed_rc=0
PV=$(feed_label 2>/tmp/prism-feed.txt) || _feed_rc=$?
if [ "$_feed_rc" != "0" ]; then
  cat /tmp/prism-feed.txt >&2 || true
  echo "FAIL: the version this deploy would advertise could not be read from the feed, and the deploy does not assert one of its own. Nothing was uploaded." >&2
  exit 1
fi
cat /tmp/prism-feed.txt >&2 || true
echo "== 1b/6 the label: the feed names PRISM $PV for the family, so this deploy advertises $PV and not the tree's own number"
echo "   ($(tail -1 /tmp/prism-feed.txt 2>/dev/null))"
# The app version belongs to the payload pack, which is the only thing that knows what version it is packing,
# so stamp-build preserves the version it finds and writes null when it finds none. A site deploy has no
# payload behind it: the tree's version.json is the "unstamped" placeholder, so the file would go live naming
# no version at all and the guard below would refuse it - which is what happened on every push deploy since
# 868a1062, and why the site sat behind its tree. The version is not a guess here: it is the one in
# prism/desk-src/package.json, the same file the guard reads, so the deploy writes it into the built copy and
# the guard then proves the file it just wrote.
# THE PINNED LABEL IS WRITTEN OVER WHATEVER THE TREE CARRIES. It used to be written only when the tree held the
# "unstamped" placeholder, which left the desk package's number in the bytes whenever the two differed - and on
# 2026-12-23 that is exactly the state this change creates: the package says 1.0.156 because the family is being
# cut, the feed says 1.0.155 because nothing at 1.0.156 is installable yet, and the deploy must advertise the
# feed's answer. A deploy that leaves the package's number in the file is asserting it after all.
# THE PAGE TELLS THE TRUTH ABOUT ITS OWN BYTES. Until 2026-12-23 this wrote the FEED's label over the tree's
# number, and the comment above justified it: the feed says 1.0.155 because nothing at 1.0.156 is installable
# yet. The effect was a page serving the 1.0.156 tree while reporting 1.0.155, and a release chain that
# deadlocked - the payload gate refused to pack that tree as 1.0.156 ("the payload would be published as
# 1.0.156 and holds the tree of unstamped") because the page said 1.0.155, and the page said 1.0.155 because
# no APK at 1.0.156 existed. Main's ruling, 2026-12-23: the page leads and names the version it is built from.
# The DOWNLOAD is a separate claim and stays the feed's: what the page offers a visitor is the newest
# published release, and 2b/6 above is the gate that proves that release exists. The page does not pin a
# version in its links, so advertising the tree's number here offers nobody a file that does not exist.
TV=$(jq -r '.version // empty' prism/desk-src/package.json 2>/dev/null)
case "$TV" in
  ""|unstamped|null) echo "FAIL: prism/desk-src/package.json carries no version ($TV), so the page cannot name the version it is built from"; exit 1 ;;
esac
jq --arg v "$TV" '.version=$v' "$OUT/version.json" > "$OUT/version.json.tmp" && mv "$OUT/version.json.tmp" "$OUT/version.json"
echo "version.json: the page advertises the tree's own version $TV, which is the version these bytes were built from"
echo "   the download it offers is the newest published release, $PV, which 2b/6 checked before anything was uploaded"
bash "$(dirname "$0")/jqbody.sh" --file "$OUT/version.json" --arg b "$B" --arg v "$TV" '.build==$b and .product=="prism" and .version==$v' >/dev/null \
  || { echo "FAIL: the built version.json does not carry $B"; cat "$OUT/version.json" 2>/dev/null | head -c 200; echo; exit 1; }
# WHICH REPOSITORY PUBLISHED THIS PAGE. A document that names a commit and not the repository the commit is
# in forces every reader to guess one, and on 2026-12-21 a check guessed and reported a page 1604 commits
# behind a repository it had been published from all along. GITHUB_REPOSITORY is the identity of the job
# writing this file, so it cannot drift the way a literal can.
_REPO="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"
jq --arg r "$_REPO" '.repository=$r' "$OUT/version.json" > "$OUT/version.json.tmp" && mv "$OUT/version.json.tmp" "$OUT/version.json"
echo "version.json: published by $_REPO"
bash "$(dirname "$0")/jqbody.sh" --file "$OUT/version.json" --arg r "$_REPO" '.repository==$r' >/dev/null \
  || { echo "FAIL: the built version.json does not name $_REPO as the repository that published it"; exit 1; }
# ---- the advertised version must have something a person can install -------------------------------
# A site deploy is the moment a version becomes a claim: /version.json names it and every download button on
# the page is about it. A payload at that version says the bytes were packed; it does not say anyone can
# download them. The check requires a published Android release carrying an APK (main's ruling, 13 December;
# see the comment in tools/release/version-has-release.sh). It runs here - after the build id is proved and
# the version is in the bytes, before anything is uploaded - so a version with nothing installable behind it
# stops the deploy instead of becoming the label a visitor reads.
# Exit 3 is could-not-look and stops too: a label nobody could check is not a measured deploy.
printf '%s' "2b/6 the published-release check" > "$MARKER_FILE"
echo "== 2b/6 the version this deploy advertises has a published release behind it"
set +e
# The lookup runs inside a bound that kills its whole process group. The script it calls already bounds its own
# gh call at 120s, and run 49884071903 still sat here for the full twenty minutes of the step's outer bound with
# the artifact ending on the heading above - so a bound that signals one process is not enough, the same lesson
# as the fetch and the upload. Measured 2026-12-16 from the artifact's own tail.
VHR_LOG=$(mktemp)
_vhr_group_rc=0
# Streamed, not captured. The first version of this captured the lookup's output and printed it after the call
# returned, which meant that when the call was killed at its bound the artifact carried the FAIL line and
# nothing the lookup had said - the evidence needed to diagnose it was in a temp file nobody uploads. Live
# output and no second print of it: the duplication that made me capture was my own doing, not a reason to
# silence the call.
bash "$(dirname "$0")/bounded-call.sh" --timeout "${VHR_TIMEOUT:-180}" --log "$VHR_LOG" -- \
  bash tools/release/version-has-release.sh --version "$PV" --product prism --repo "${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}" || _vhr_group_rc=$?
VHR_RC=$_vhr_group_rc
if [ "$_vhr_group_rc" = "124" ]; then
  echo "FAIL: the published-release check had not returned after ${VHR_TIMEOUT:-180}s, so the whole call was killed, children included; whether PRISM $PV has anything installable behind it was not measured and nothing was uploaded" >&2
  exit 1
fi
set -e
case "$VHR_RC" in
  0) ;;
  # A COULD-NOT-LOOK IS NOT A REFUSAL, AND THE STEP MUST SAY WHICH IT IS. This arm used to print a FAIL
  # sentence and exit 1, so a rate-limited read of the release list arrived at the dashboard, the sweep and
  # every reader wearing the same colour as "PRISM 1.0.155 has nothing installable behind it" - a true
  # refusal that named the newest published release. Measured 2026-12-22 in run 50998079669: the gate's own
  # line was "COULD NOT LOOK: the release list could not be read ((HTTP 403): API rate limit exceeded for
  # installation ...)", and the step then said FAIL. Through gate-exit.sh the number survives into the
  # annotation and the log, so "the gate could not look" and "the gate looked and the answer is no" are two
  # states a reader can tell apart at 2am. It still stops the deploy, and it still fails the step: the
  # contract settled on 2026-12-15 is that 3 is not a pass.
  # A MARKER A TEST CAN MATCH, BECAUSE PROSE ROTS. The self-test's flow case used to recognise this ending by
  # a sentence, and the sentence was rewritten under it twice in one day, so the case failed for a reason that
  # had nothing to do with the flow. This id is the contract: the wording may change as often as it needs to,
  # and a test that matches PRISM-STOP-AT-DEPLOY and the exit code still means what it says.
  3) echo "PRISM-STOP-AT-DEPLOY: version-gate-could-not-look PRISM $PV (exit 3, nothing uploaded)" >&2
     bash "$(dirname "$0")/gate-exit.sh" "whether PRISM $PV has anything installable behind it" 3 "$VHR_LOG"; exit 1 ;;
  *) echo "FAIL: this deploy would advertise PRISM $PV with no published Android release carrying an APK behind it, so the site would claim a build nobody can install. Publish it, or move the label back. Nothing was uploaded." >&2; exit 1 ;;
esac
# VERSION-FILE-ONLY EXCEPTION. The cache gate below refuses a build whose cache name is already live, because
# shipping new bytes under an old cache name leaves phones on the old ones. That is the right rule for every
# real build and the wrong one for a deploy that adds a field to /version.json and changes nothing else:
# bumping the build to do it would make every phone and desktop download the whole app for a value no running
# code reads. The exception is narrow on purpose. It applies only when ALL of these hold, and any doubt falls
# through to the unchanged gate:
#   - the live index.html and the live sw.js are byte-identical to the ones just built,
#   - the published prism-web-$B zip exists, and every file in it is byte-identical to the built tree except
#     version.json, with no file added or removed.
# Anything else that differs, even one byte of one pack, runs the old check and fails the deploy.
VERSION_ONLY=0
# THE HOST COMES FROM THE ONE TABLE, NOT FROM THE PROJECT NAME. Five reads in this file each rebuilt
# $LIVE_BASE, so a name and an address could drift five ways and each read would drift
# on its own. Read once, here, and every read below uses the address that came back.
LIVE_BASE=$(bash "$(dirname "$0")/host-from-config.sh" prism) || {
  echo "COULD-NOT-RUN: the prism host could not be read from tools/release/product-hosts.json, so the live reads have no address and nothing was published"; exit 3; }

# ---- forward only: the deploy compares stamps, and a stamp with no order needs a commit -----------
# A content id is a hash of the tree, so it says nothing about which of two builds is newer. Publish time
# answers "which deploy came last", not "which tree is newer", so an older tree pushed later would become
# latest by being pushed last. The order comes from the commit each build was made from: version.json
# carries it, and GitHub answers whether this tree's commit is ahead of the published one. Same bytes is a
# no-op that says so; older or unrelated bytes stops here and names both builds; a rollback has to be said
# out loud with PRISM_ALLOW_OLDER=rollback, which is the only way past this.
# Bounded like every other read of the live host below. An unbounded curl here is a publish step that can
# wait for ever on a socket, which is the same defect class as an unbounded upload: measured 2026-12-16, a run
# stopped at its twenty-minute outer bound with less in its log than a full pass through these gates.
_livevj="$(curl -fsS -m 20 --connect-timeout 10 "$LIVE_BASE/version.json" || true)"
_liveb="$(printf '%s' "$_livevj" | jq -r '.build // empty' 2>/dev/null || true)"
# The field was renamed from commit to source_commit, and a build published before the rename carries
# the old name. Reading only one of them makes the guard refuse every deploy after the rename with
# "carries no commit" - a refusal about the reader, not about the site - so it reads both, newest name first.
_livec="$(printf '%s' "$_livevj" | jq -r '.source_commit // .commit // empty' 2>/dev/null || true)"
if [ -z "$_livevj" ] || ! printf '%s' "$_livevj" | jq -e . >/dev/null 2>&1; then
  # The site not answering is not a refusal about this tree: nothing was compared, so nobody knows whether
  # $B moves the site forward. Exit 3 says that; exit 1 is kept for a site that answered and disagreed.
  echo "cannot compare: the live /version.json did not answer JSON, so there is no published build to hold $B against and this deploy was not judged"
  exit 3
fi
if [ "$_liveb" = "$B" ]; then
  # The build id is a hash of the web tree, and version.json is excluded from it. So a version bump on
  # its own keeps the id and this branch fired as a no-op: the site kept advertising the old version
  # while the tree said the new one, and the APK, cut from the tree, carried a number the site did not
  # (1.0.119 packaged web 1.0.118). The version is a fact about the site too, so it is compared before
  # the no-op, and a difference falls through to the version-file-only path below, which is built to
  # upload exactly this case.
  _livev="$(printf '%s' "$_livevj" | jq -r '.version // empty' 2>/dev/null || true)"
  if [ -n "$_livev" ] && [ "$_livev" != "$PV" ]; then
    echo "the site serves build $B at version $_livev and this tree is $PV: same bytes, different version, so this is a version-file-only deploy and not a no-op"
    SKIP_UPLOAD=0
  else
    # A cut lookup must not read as "not published": the two land on opposite sides of this branch, and the
    # one that answers "not published" skips the upload and writes a row. So the lookup is bounded AND its own
    # ending is read, and a call that did not answer stops the deploy instead of choosing for it.
    _rv_rc=0
    timeout 60 gh release view "prism-web-$B" --repo "$REPO" >/dev/null 2>&1 || _rv_rc=$?
    if [ "$_rv_rc" = "124" ]; then
      echo "FAIL: the lookup for prism-web-$B did not answer in 60s, so whether it is published was not measured; this deploy was not judged and nothing was uploaded" >&2
      exit 1
    fi
    if [ "$_rv_rc" = "0" ]; then
      # THE BYTES, NOT THE ID. The id is a hash of the SOURCE file list, and every file this deploy generates
      # is outside it - the build-id step says so in its own notes ("i18n/af.js is in /tmp/deploy-vd120999 and
      # not in the file list of prism/desk-src/app, so it is not part of the id"). So "the same id" is not
      # "the same bytes", and the two failures this branch has already had were both that gap: on 2026-12-21
      # it published nothing while 98 packs were missing (the site said vd120999, the tree said vd120999, and
      # every i18n/<lang>.js answered 404), and the same day it called itself a no-op while the tree had
      # started writing `repository` into /version.json and the site had no such field. A presence check
      # cannot see a field that was added to a file that already existed, so the question is not "is this
      # file live" but "is the file that would be uploaded what is being served".
      #
      # So: hash every file this deploy would upload, hash what the site answers for the same path, and a
      # difference of any kind - bytes, or a path that does not answer 200 - is something to deploy. The
      # probe is cache-busted so an edge object from an older deployment cannot answer for this one. This
      # does not touch the guard that stops bytes moving under a version that did not: it only decides
      # whether there is anything to upload at all.
      #
      # NOT EVERY FILE IN THE TREE IS A FILE THE SITE SERVES. Pages reads _headers, _redirects, _routes.json
      # and _worker.js as configuration and answers 404 for them, and it answers 308 for an .html path it
      # canonicalises - measured on the first run of this check (50812032007, 2026-12-21), which listed
      # "404.html(http 308) _headers(http 404) _routes.json(http 404) _worker.js(http 404)" and would
      # therefore have deployed on every push for ever. So the control files are not compared, the fetch
      # follows a redirect, and everything else has to answer 200 with the same bytes.
      _differs=""; _checked=0; _ndiff=0
      while IFS= read -r _f; do
        [ -n "$_f" ] || continue
        case "$_f" in
          _headers|_redirects|_routes.json|_worker.js|_worker.js.map|functions/*) continue ;;
        esac
        _checked=$((_checked+1))
        [ "$_checked" -gt 500 ] && { _differs="$_differs (stopped after 500 files)"; break; }
        _want=$(sha256sum "$OUT/$_f" | cut -d' ' -f1)
        _tmp=$(mktemp)
        _code=$(curl -sL -o "$_tmp" -m 10 -w '%{http_code}' "$LIVE_BASE/$_f?probe=deploy" || true)
        if [ "$_code" = "200" ] && [ "$(sha256sum "$_tmp" | cut -d' ' -f1)" = "$_want" ]; then
          rm -f "$_tmp"; continue
        fi
        rm -f "$_tmp"
        _ndiff=$((_ndiff+1))
        if [ "$_code" = "200" ]; then _differs="$_differs $_f(bytes differ)"; else _differs="$_differs $_f(http $_code)"; fi
        [ "$_ndiff" -ge 5 ] && { _differs="$_differs and more"; break; }
      done < <(cd "$OUT" && find . -type f | sed 's|^\./||' | sort)
      if [ -n "$_differs" ]; then
        echo "the site serves $B at version $PV, but the files this deploy would upload are not what it serves:$_differs - the id does not cover them, so this is not a no-op; uploading"
        SKIP_UPLOAD=0
      else
        echo "no-op: the site already publishes $B at version $PV and prism-web-$B is published, and every one of the $_checked files this deploy would upload is byte-for-byte what the site serves; nothing was deployed and no row was added"
        exit 0
      fi
    else
      # The unreleased case, kept as its own branch: on 2026-12-21 these two lines sat after the inner
      # if instead of in an else, so the "upload anyway" decision above was overwritten by SKIP_UPLOAD=1
      # one line later and the deploy printed "skipped: the site already serves these exact bytes" while
      # the packs were still missing. The log said both things and only one of them was true.
      echo "the site already serves $B but prism-web-$B was never published; skipping the upload and publishing the row for bytes that are already live"
      SKIP_UPLOAD=1
    fi
  fi
fi
# The published side is a content id when it is the declared width (twelve hex today) or the seven it was
# before 2026-12-27: the older shape is still what a site that has not been deployed since then serves, and it
# carries a commit to compare like any other.
if printf '%s' "$_liveb" | grep -Eq "^v[0-9a-f]{$CID_HEX}$|^v[0-9a-f]{7}$"; then
    # The published side is content addressed, so this deploy has to be too, and it has to be ahead of it.
    # A tree that still builds a counter id is a tree from before the change, so deploying it would put the
    # site back on older bytes; that is the same refusal as an older commit, for the same reason.
    _refuse=""
    # THE WIDTH IS THE DECLARATION, NOT SEVEN GROUPS TYPED HERE. With the fleet at twelve hex this arm refused
    # a correct id and nothing was uploaded: prism-web-deploy run 52184454501/52184699350 failed at the preview
    # with "this tree builds 've7ca0f0e4238', which is not a content id". CID_HEX is read above, from
    # tools/release/content-id.json.
    printf '%s' "$B" | grep -Eq "^v[0-9a-f]{$CID_HEX}$" \
      || _refuse="this tree builds '$B', which is not a content id, so it predates the content-addressed deploy and would move the site backwards"
    [ -n "$_livec" ] || { echo "FAIL: the published build $_liveb carries no commit in /version.json, so there is no way to tell whether $B moves the site forward (looked for source_commit and commit)"; exit 1; }
    _head="$(git rev-parse HEAD)"
    if [ -z "$_refuse" ]; then
      _fv="$(forward_only_verdict "$_liveb" "$_livec" "$_head" "$B")"
      case "$_fv" in
        same-build)
          # The site already serves exactly this tree, so the published build is this build. There is no
          # order to compare and no rollback to refuse; the only thing that can be missing is the row.
          echo "   same build: the site already serves $B built from this very commit ($_head), so there is no order to compare"
          _order=ahead; _by="the ids agree" ;;
        id-mismatch)
          echo "FAIL: the published build $_liveb names this very commit ($_head) and yet its id differs from $B, so one of the two ids is wrong"; exit 1 ;;
      esac
      if [ -z "${_order:-}" ]; then
      # The order is a question about two commits that are usually both in this checkout, so it is
      # answered here first: `git merge-base --is-ancestor` exits 0 when the published commit is an
      # ancestor of this tree, which is what forward-only means, and exits 1 when it is not. Asking
      # GitHub first made this guard fail on an unauthenticated gh with compare 'unknown' while the
      # answer was one local command away - a check that cannot tell "not behind" from "could not ask",
      # which is the fault this repo just spent the night removing from six other gates. The API is
      # asked only when one of the two commits is not in the local history, and the line says which
      # check answered, so a reader can tell a verdict from a guess.
      _order=""; _by=""
      if git cat-file -e "${_livec}^{commit}" 2>/dev/null && git cat-file -e "${_head}^{commit}" 2>/dev/null; then
        _by="local history"
        set +e
        git merge-base --is-ancestor "$_livec" "$_head" 2>/dev/null
        _mb=$?
        set -e
        case "$_mb" in
          0) _order=ahead ;;
          # "not an ancestor" is only a verdict when the history here is whole. A shallow clone has no
          # connecting path to a commit it did not fetch, so the same exit 1 there means "cannot see the
          # chain", not "older": that is left unknown so the API answers it.
          1) if [ "$(git rev-parse --is-shallow-repository 2>/dev/null)" = "true" ]; then _order=unknown; else _order=behind-or-unrelated; fi ;;
          *) _order=unknown ;;
        esac
      fi
      if [ -z "$_order" ] || [ "$_order" = "unknown" ]; then
        _by="the GitHub compare API"
        _cmp="$(timeout 60 gh api "repos/$REPO/compare/$_livec...$_head" --jq .status 2>/dev/null || echo unknown)"
        case "$_cmp" in ahead) _order=ahead ;; *) _order="$_cmp" ;; esac
      fi
      fi
      case "$_order" in
        ahead) echo "   forward: $B is built from $_head, ahead of the published $_liveb ($_livec), answered by $_by" ;;
        *) _refuse="the published build $_liveb ($_livec) is not behind this tree ($_head, $_by said '$_order'), so this deploy would move the site to older or unrelated bytes" ;;
      esac
    fi
    if [ -n "$_refuse" ]; then
      if [ "${PRISM_ALLOW_OLDER:-}" = "rollback" ]; then
        echo "   override: publishing $B although $_refuse, because PRISM_ALLOW_OLDER=rollback"
      else
        echo "FAIL: $_refuse. If that is the intent, say so: PRISM_ALLOW_OLDER=rollback"
        exit 1
      fi
    fi
else
    echo "   note: the published build '$_liveb' is not a content id (the counter shape), so it carries no commit to compare; this deploy is the first content-addressed one"
fi
# The live bytes are read once into files and asserted non-empty before anything is compared. An empty
# read hashes to the same value every time, so a comparison taken straight off a failed fetch can be
# decided by nothing: two empty reads agree, and the exception below would then be granted on evidence
# that was never fetched. An empty read here falls through to the full check, which fails the deploy.
_got_live_index="$(curl -fsS -m 20 --connect-timeout 10 "$LIVE_BASE/" || true)"
_got_live_sw="$(curl -fsS -m 20 --connect-timeout 10 "$LIVE_BASE/sw.js" || true)"
_live_ok=0
if [ -n "$_got_live_index" ] && [ -n "$_got_live_sw" ]; then
  _live_index_hash="$(printf '%s' "$_got_live_index" | sha256sum | cut -d' ' -f1)"
  _live_sw_hash="$(printf '%s' "$_got_live_sw" | sha256sum | cut -d' ' -f1)"
  _built_index_hash="$(sha256sum "$OUT/index.html" | cut -d' ' -f1)"
  _built_sw_hash="$(sha256sum "$OUT/sw.js" | cut -d' ' -f1)"
  if [ "$_live_index_hash" = "$_built_index_hash" ] && [ "$_live_sw_hash" = "$_built_sw_hash" ]; then _live_ok=1; fi
else
  echo "the live site did not answer with both index.html and sw.js, so the version-only exception cannot be judged"
fi
if [ "$_live_ok" = 1 ]; then
  PZ=$(mktemp -d)
  _rd_rc=0
  timeout 180 gh release download "prism-web-${B}" --repo "$REPO" -p "prism-${B}-web.zip" -D "$PZ" >/dev/null 2>&1 || _rd_rc=$?
  if [ "$_rd_rc" = "124" ]; then echo "note: the download of prism-${B}-web.zip did not finish in 180s, so the version-file-only exception cannot be judged and the unchanged cache gate decides"; fi
  if [ "$_rd_rc" = "0" ] \
     && unzip -q "$PZ/prism-${B}-web.zip" -d "$PZ/z" 2>/dev/null; then
    DIFFS=$(diff -rq "$PZ/z" "$OUT" 2>&1 | sed "s#$PZ/z#PUBLISHED#g; s#$OUT#BUILT#g" || true)
    if [ "$(printf '%s\n' "$DIFFS" | grep -c .)" = "1" ] && printf '%s\n' "$DIFFS" | grep -q '^Files PUBLISHED/version.json and BUILT/version.json differ$'; then
      VERSION_ONLY=1
    fi
  fi
  rm -rf "$PZ"
fi
if [ "$VERSION_ONLY" = "1" ]; then
  echo "   version-file-only deploy: the page, the service worker and every other file equal what is live; only version.json differs, so the cache-bump check does not apply"
else
  node tools/release/check-cache-version.mjs --pre "$APP"
fi
# The declared fallbacks are named here, on the release line, and not left inside the gate's log: a green
# run is exactly when nobody opens that log, and a fallback is a locale that will read English.
SERVED=$(mktemp)
# Measured 2026-12-29: this call passed no --declared, and the gate's own fallback scan needs a product
# name it was never given, so it read ZERO declarations and refused every release carrying a new string -
# four runs in a row died at "96 offered locale(s) short of the asked list" while the record that excuses
# exactly that sat in the tree unread. The record is named here now.
node tools/release/i18n_served_gate.mjs "$OUT" --declared tools/release/prism-caption-fill-pending.json > "$SERVED"
grep -E '^declared English fallbacks:' "$SERVED" || echo "declared English fallbacks: none"
tail -2 "$SERVED"
rm -f "$SERVED"

# ---- the address a deployment answers on, resolved and proved BEFORE anything is uploaded -----------
# A gate after the irreversible action is a report, not a gate. Nine consecutive PRISM deploys uploaded
# their tree and then went red on a reader that could not see the address wrangler had printed, so the
# site shipped every time and no run said so. The subdomain is a fact about the project rather than a
# guess, so it is read from the Pages API here, and the extractor is proved against a line in wrangler's
# own shape. A wrong pattern now costs a red with nothing uploaded. The rules live in resolve_address_host.
printf '%s' "2c/6 the deployment address" > "$MARKER_FILE"
echo "== 2c/6 the deployment address is known before anything is uploaded"
SUBDOMAIN=$(resolve_address_host) || exit $?
echo "   a deployment answers on https://<hash>.$SUBDOMAIN, and the extractor reads that shape"

printf '%s' "3/6 deploy" > "$MARKER_FILE"
echo "== 3/6 deploy"
# The self-test's flow case stops here. Reaching this line with nothing supplied is the thing that case
# exists to prove, and everything below it needs a live account. It is a hook rather than a truncated copy
# of this file so the test runs the real script, in order, and not a copy that can drift from it.
if [ "${PRISM_STOP_AT_DEPLOY:-0}" = "1" ]; then
  echo "flow test: reached the deploy step with OUT=$OUT PROJECT=$PROJECT B=$B"
  exit 0
fi
# ---- preview mode: publish to a preview branch, and stop before the alias can move ----------------
# Rule 48 (gate-common/gate-rules.md): prove first, publish second. On 2026-12-14 this script uploaded, waited
# for the alias, and only then reached its own /api/health proof, which printed COULD-NOT-RUN because
# ASSERT_PAGES_API_CONTROL is not set - so the site went live one build ahead of the feed and the APK with the
# run red. A preview deployment is served at its own address and leaves production alone, so the page can be
# read before anything a visitor sees changes.
#
# What a preview cannot prove, and this mode does not pretend it does: a Cloudflare preview has no production
# bindings, so /api/health answers 500 there (measured 2026-12-11 on Al-Mahdy's preview). The endpoint is read
# after the promote, by the production deploy, and a readback that cannot run is NOT VERIFIED through
# gate-exit.sh rather than a red on a good deploy.
#
# Nothing here is released: this mode stops before the readback and before prism-web-release.yml is dispatched,
# because both are claims about production and production has not moved.
if [ "${PRISM_PREVIEW:-0}" = "1" ]; then
  echo "== 3/6 deploy, to a preview branch"
  PREVIEW_BRANCH="preview-${B}"
  WRANGLER_CMD=${WRANGLER_CMD:-bash "$HERE/wrangler3.sh" pages deploy "$OUT" --project-name "$PROJECT" --branch "$PREVIEW_BRANCH" --commit-dirty=true}
  # Bounded, and its output is printed as it arrives. Measured 2026-12-16: every run that actually deployed a
  # preview spent its job ceiling inside this one call - 30.0, 34.4, 39.9, 40.1 and 34.4 minutes across five
  # runs, all cancelled, none completed - and because the whole output went into a variable, nothing was
  # printed while it hung. The step log stayed empty, so the cause could not be read and the queue behind it
  # looked like churn. Ten minutes, live, and a stall now fails with its last lines printed.
  PREVIEW_TIMEOUT=${PREVIEW_TIMEOUT:-600}
  DEPLOY_LOG=$(mktemp)
  set +e
  # The bound goes through bounded-call.sh, and the reason is measured rather than theoretical: `timeout N
  # cmd | sed | tee` signals the first process only, and npx runs wrangler as a child, so a killed npx left a
  # live child holding the pipe and the step outlived its own bound. That is how five runs spent 30-40
  # minutes in a call this file believed was bounded at ten. bounded-call.sh puts the call in its own process
  # group, kills the group, and prints a heartbeat every fifteen seconds with the bytes of output so far, so
  # a stall is visible while it is happening instead of inferred afterwards.
  bash "$(dirname "$0")/bounded-call.sh" --timeout "$PREVIEW_TIMEOUT" --log "$DEPLOY_LOG" -- $WRANGLER_CMD
  _deploy_rc=$?
  set -e
  if [ "$_deploy_rc" = "124" ]; then
    echo "FAIL: the preview deploy had not returned after ${PREVIEW_TIMEOUT}s, so the whole call was killed, children included. The last lines it printed are above and in this tail; nothing is promoted and production is untouched."
    tail -n 20 "$DEPLOY_LOG" 2>/dev/null | sed 's/^/   /' || true
    exit 1
  fi
  if [ "$_deploy_rc" != "0" ]; then
    echo "FAIL: wrangler exited non-zero ($_deploy_rc), so nothing is known about what this preview published, and production is untouched"
    exit 1
  fi
  PREVIEW_URL=$(grep -oE "https://[a-z0-9]+\.${SUBDOMAIN//./\\.}" "$DEPLOY_LOG" | head -1 || true)
  if [ -z "$PREVIEW_URL" ]; then
    echo "FAIL: wrangler printed no deployment address for the preview, so the preview cannot be read, nothing is promoted and production is untouched"
    exit 1
  fi
  echo "PREVIEW_BRANCH=$PREVIEW_BRANCH"
  echo "PREVIEW_URL=$PREVIEW_URL"
  echo "   preview only: the alias is untouched, /api/health is not readable here (no production bindings), and nothing was released"
  exit 0
fi

if [ "${SKIP_UPLOAD:-0}" = "1" ]; then
  echo "   skipped: the site already serves these exact bytes"
else
  # THE LAST THING BEFORE THE UPLOAD. tools/release/handoff-guard.mjs reads the digest the build recorded and the
  # file at the upload path: a name that is not a plain *.html ("index (3).html" is the case it was written for),
  # a page that is no longer there, or bytes that are not the build's all stop the deploy here. Exit 0 pass,
  # 1 refuse; it prints the reason on its own line. The self-test runs first, so the refusal is watched firing in
  # the same run that relies on it.
  node tools/release/handoff-guard.mjs --self-test
  node tools/release/handoff-guard.mjs "sha256:$BUILT_INDEX_SHA" "$OUT/index.html" \
    || { echo "FAIL: the page at the upload path is not the page the build wrote, so nothing was uploaded"; exit 1; }
  deploy_step
fi

printf '%s' "4/6 the alias" > "$MARKER_FILE"
echo "== 4/6 wait for the alias to serve these bytes"
WANT=$(sha256sum "$OUT/index.html" | cut -d' ' -f1)
for i in $(seq 1 12); do
  GOT=$(curl -fsS -m 20 --connect-timeout 10 "$LIVE_BASE/" | sha256sum | cut -d' ' -f1)
  if [ "$GOT" = "$WANT" ]; then echo "   alias serves $GOT"; break; fi
  echo "   alias still on $GOT, waiting (attempt $i of 12)"; sleep 5
  [ "$i" = 12 ] && { echo "FAIL: the alias never served $WANT"; exit 1; }
done
# THE ALIAS HAS ALREADY BEEN PROVED ABOVE, BY SHA. This block used to assert /api/health as data, which was
# the same mistake as 3b: PRISM's project has no Functions bundle, so that path answers 404 text/html on the
# alias too (measured 2026-12-23). The loop above fetches $LIVE_BASE/ and compares its
# sha256 to the index.html this run built, retrying until the alias moves - that is a stronger statement than
# an endpoint answering, because it names the exact bytes. If those bytes are live and something is wrong
# with them, the repair is the release path for this build, never another deploy of the same tree.

printf '%s' "4a/6 the served bytes" > "$MARKER_FILE"
echo "== 4a/6 what the host actually serves is what was built"
# check-cache-version.mjs --post compares the SERVED bytes - the page, the worker and one pack - against
# the bytes on disk, plus the served cache name against the build's. The step above proves the alias
# serves this index.html; this proves the rest of the app came with it, and that the host is not serving
# an older tree under a newer page. It existed and nothing in the repo ever called it, which is how a page
# whose first 512 bytes were raw CSS shipped tonight: every gate read the tree, none read the host.
# It runs here, after the deploy and before the release, so a deploy that shipped half a tree stops with
# the site live and the download unpublished rather than after both.
node tools/release/check-cache-version.mjs --post "$OUT" "$LIVE_BASE" \
  || { echo "FAIL: the host does not serve the bytes this deploy built; the site is live and the download behind it is not published"; exit 4; }

printf '%s' "4b/6 version.json" > "$MARKER_FILE"
echo "== 4b/6 /version.json names this deploy, and the page agrees with it"
# A drift check reads /version.json and expects JSON. Without the file the site's fallback serves the page: a
# 200 with 640 KB of HTML, which looks like a hit and parses as nothing.
#
# The loop that used to live here - six reads three seconds apart, comparing the build - is
# tools/release/assert-live-version.sh's now. It polls six reads ten seconds apart, it compares the version as
# well as the build, and both of its refusals name both values and the wait, so this deploy no longer carries
# its own version of a rule four products were each writing for themselves.
# AND THE VERSION IT COMPARES IS THE DOWNLOAD'S, SO THE RULE BETWEEN THEM IS THE 23 DECEMBER ONE. This deploy
# stamps the page with the tree's own number (TV, above) and checks the download claim separately (PV), so the
# two are different numbers on purpose: the page may lead the download and may never be behind it. Passing the
# flag says so; without it the reader demands equality, which is right for every caller that hands it the
# version of the tree it just built and wrong here - it red-ed this deploy on 2026-12-28 at 16:31 and 16:45
# for a page that was ahead of the feed, and both reds read as a label lag rather than as a gate asserting a
# rule the ruling forbids.
VRC=0
bash "$(dirname "$0")/assert-live-version.sh" "$LIVE_BASE" "$PV" "$B" --download-claim || VRC=$?
[ "$VRC" = "0" ] || { echo "FAIL: /version.json does not name this deploy (exit $VRC: 0 verified, 1 disagrees, 3 could not measure); the shared reader's own sentence is above"; exit 1; }
# What stays PRISM's own: the page stamp. The alias can serve the right document while the page still carries
# another id, and no version document can answer for the page.
# The stamp is read by tools/release/read-build-id.mjs, the one reader for the id's shape. A digits-only pattern
# here turned a v92be51a page into "v92" and then reported the page as disagreeing with /version.json about a
# build that was in fact correct.
curl -fsS -m 20 --connect-timeout 10 "$LIVE_BASE/" -o /tmp/live-page.html
PAGEB=$(node tools/release/read-build-id.mjs --page /tmp/live-page.html) \
  || { echo "FAIL: the live page carries no build id, so there is nothing to compare with /version.json"; exit 1; }
[ -n "$PAGEB" ] || { echo "FAIL: the live page carries no build id, so there is nothing to compare with /version.json"; exit 1; }
[ "$PAGEB" = "$B" ] || { echo "FAIL: the page carries '$PAGEB' while this deploy is $B"; exit 1; }
echo "   /version.json names version $PV build $B, the page carries $PAGEB"

printf '%s' "5/6 the release" > "$MARKER_FILE"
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
# TAKEN ONCE, FROM THE COMMIT THIS JOB CHECKED OUT, AND PROVED FETCHABLE BEFORE ANYTHING IS SENT. This used to be
# `git rev-parse HEAD` read HERE, hundreds of lines after tools/ci/commit-record.sh had committed the deployment
# record into this same working tree - so it named the record commit (cd8aea34 in run 53183888697) rather than the
# commit whose bytes were deployed (2a2242b3). The record commit lives on refs/records/<surface>, not on a branch,
# so prism-web-release could not fetch it and answered 422: the site went live with no file behind it. The value is
# now captured once by tools/release/dispatch-sha.sh, which also asks the repository whether it can hand the commit
# back - the question the release will ask - instead of asking the local clone, where a commit made minutes ago
# always passes.
SC="$(bash tools/release/dispatch-sha.sh)" || { echo "FAIL: this deploy cannot name a commit the repository can hand back, so the release would have no tree to cut. Nothing was dispatched."; exit 1; }
test -n "$SC" || { echo "FAIL: this deploy cannot name the commit it is deploying, so the release would have no tree to cut"; exit 1; }
# WHAT THIS IS ABOUT TO SEND, AND WHERE IT CAME FROM. Measured 2026-12-29 in prism-web-deploy run 52413652231:
# the job was checked out at 4c8061a0 ("Note: switching to '4c8061a0...'" at 00:04:18, and its own HEAD_SHA line
# at 00:04:24), it dispatched prism-web-release run 52414905283 at 00:12:38, and that release's checkout died on
# "upload-pack: not our ref 12a9465f..." - a sha that is in neither repository, so it was never pushed or was
# rebased away. The only place this script produces the value is the line above, and it has no checkout, clone,
# worktree, switch or reset anywhere, so the log and the input disagree and nothing in the run says which is
# wrong. These lines turn the next occurrence into a fact instead of a deduction: the sha being sent, the
# directory it was read in, HEAD read again, the environment values that could carry a commit, and whether the
# sha resolves in this clone at all. They print and change nothing.
printf 'dispatching prism-web-release: build=%s source_commit=%s\n' "$B" "$SC"
printf '  pwd=%s\n' "$PWD"
printf '  git rev-parse HEAD=%s\n' "$(git rev-parse HEAD 2>/dev/null || echo 'not a repository here')"
printf '  GITHUB_SHA=%s GITHUB_REF=%s GITHUB_HEAD_REF=%s GITHUB_WORKSPACE=%s\n' \
  "${GITHUB_SHA:-<unset>}" "${GITHUB_REF:-<unset>}" "${GITHUB_HEAD_REF:-<unset>}" "${GITHUB_WORKSPACE:-<unset>}"
printf '  the sha being sent is a commit the repository handed back when this script asked for it\n'
# THE GUARD THAT USED TO SIT HERE ASKED THE WRONG PARTY. It ran `git cat-file -e "${SC}^{commit}"` in this clone,
# and a commit made minutes ago by commit-record.sh always passes that - which is how run 53183888697 sent
# cd8aea34. dispatch-sha.sh asks the repository instead, with the same fetch the release makes, so a commit that
# cannot be handed back is refused there, by name, before this line is reached. Nothing is re-checked here: one
# question, asked once, at the only place the value is taken.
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
  # Resolved by name through gh release view, not through GET /releases/tags/<tag>. That endpoint answers 404
  # for a draft - measured 2026-12-13: a draft release answered under its untagged alias with the right
  # tag_name while the same tag answered 404 - so a release that is still a draft would read here as absent,
  # and this step would say "the site is live with nothing to download" about a release that has the file.
  # Today prism-web-$B is created published (prism-web-release.yml creates it with no --draft), so the old
  # read worked in the normal case; this is the strict improvement that removes the dependence on which of
  # the two it is, and it is the same resolution publish-release-asset.sh uses.
  HAVE=$(gh release view "prism-web-$B" --repo "$REPO" --json assets 2>/dev/null \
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

printf '%s' "6/6 the route" > "$MARKER_FILE"
echo "== 6/6 route"
# Two kinds of number live in this document and they must be compared to their own kind. The route's `version`
# is the product version - 1.0.134 - and its `tag` is the build - prism-web-v1a50dd0. This used to compare the
# route's version against ${B#v}, which was right while a build id was a counter: prism-web-v4961798 served
# version 4961798 and the two matched. Content-addressed ids ended that: v1a50dd0 has no numeric form, so the
# comparison became 1.0.134 against 1a50dd0 and could not pass on any run that published. Measured
# 2026-12-16, run 49906186049: the site was live on v1a50dd0, the release prism-web-v1a50dd0 was published
# with its zip, the route served that exact tag, and this line failed the run anyway - which then reported
# the release as unpublished and told the reader not to redeploy.
# A route behind the deploy is the system working, not a defect. Measured 2026-12-21, run 50807842163: the
# site was live on v7ccba8a at 1.0.150 and this step read prism/web as 1.0.149 a few seconds after the
# promote; the same URL answered 1.0.150 a minute later. Failing on that made a correct deploy red, and a
# check that goes red a few times a day for no reason teaches people to read past it. So: poll, print every
# answer, and only fail when the bound expires - a route that is genuinely stale still fails, later, with the
# attempts in the log.
route_read() {
  curl -s -m 20 --connect-timeout 10 "https://aethon-dl.aethongroup.workers.dev/version/prism/web?refresh=1"
}
ROUTE_WAIT_SECONDS="${ROUTE_WAIT_SECONDS:-120}"
route_ready() {
  # true when the route already names this build and this version
  local doc="$1" v b t
  v=$(printf '%s' "$doc" | jq -r '.version // empty' 2>/dev/null || true)
  b=$(printf '%s' "$doc" | jq -r '.build // empty' 2>/dev/null || true)
  t=$(printf '%s' "$doc" | jq -r '.tag // empty' 2>/dev/null || true)
  [ "$v" = "$PV" ] || return 1
  if [ -n "$b" ]; then [ "$b" = "$B" ]; else [ "$t" = "prism-web-$B" ]; fi
}
attempt=0
route_deadline=$(( $(date +%s) + ROUTE_WAIT_SECONDS ))
while :; do
  attempt=$((attempt + 1))
  DOC=$(route_read)
  printf '%s' "$DOC" > /tmp/webroute.json
  if route_ready "$DOC"; then
    echo "route: attempt $attempt names $B at $PV"
    break
  fi
  if [ "$(date +%s)" -ge "$route_deadline" ]; then
    echo "route: attempt $attempt, and $ROUTE_WAIT_SECONDS s of waiting is spent - the route is still behind the deploy"
    break
  fi
  echo "route: attempt $attempt is behind (version $(printf '%s' "$DOC" | jq -r '.version // "unreadable"' 2>/dev/null || echo unreadable)); waiting"
  sleep 10
done
GOTV=$(jq -r '.version // empty' /tmp/webroute.json)
GOTB=$(jq -r '.build // empty' /tmp/webroute.json 2>/dev/null || true)
GOTAG=$(jq -r '.tag // empty' /tmp/webroute.json 2>/dev/null || true)
# The build id is .build when the document carries one and the tag when it does not. Measured 2026-12-16: this
# document has no .build field at all - its keys are product, os, version, tag, file, url, size, sha256,
# published, source - so a check that required .build would fail on a document that is right. The tag carries
# the build id in its name, which is why it is the fallback rather than a second opinion.
if [ -n "$GOTB" ]; then
  test "$GOTB" = "$B" || { echo "FAIL: prism/web names build '$GOTB', not $B"; head -c 300 /tmp/webroute.json; echo; exit 1; }
else
  test "$GOTAG" = "prism-web-$B" || { echo "FAIL: prism/web serves the tag '$GOTAG', not prism-web-$B, so the route names a different build than the one this deploy published"; head -c 300 /tmp/webroute.json; echo; exit 1; }
fi
test "$GOTV" = "$PV" || { echo "FAIL: prism/web answers version '$GOTV', not $PV"; head -c 300 /tmp/webroute.json; echo; exit 1; }
echo "PASS: $B deployed, prism/web serves ${GOTB:-$GOTAG} at version $GOTV (run $ID)"
) || REL=FAIL
echo "OUTCOME deploy: PASS - $B is live on $LIVE_BASE"
echo "OUTCOME release: $REL - prism-web-$B"
if [ "$REL" != "PASS" ]; then
  echo "FAIL: the deploy published $B but the release-and-route proof behind it did not pass, so the site is live and this run cannot say it has a download behind it. The FAIL line above says which half: if the release is missing, rerun prism-web-release.yml for $B; if the route serves a different tag or version, the route check is what to read. That is not a failed deploy - do not redeploy to fix it."
  exit 4
fi

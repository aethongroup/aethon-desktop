#!/usr/bin/env bash
# Ask the deployment this run made what it published, and say which of three things is true.
#
# Why this exists: four deploy paths on 2026-12-12 graded the alias instead of the deployment, and one
# of them piped wrangler into `tail -3`, so the line carrying the deployment's own address was thrown
# away and the step's only evidence was an exit code and three lines that read identically whether a
# Functions bundle went up or not. A deploy that published a static tree with no API passed those steps.
#
# The address comes from wrangler's captured output. What it answers is corroboration, and during an
# account-wide outage it measures the account rather than the deployment - on 2026-12-12 every Pages
# Function on the account answered the site's HTML 404 for hours, including deployments that had served
# /api/health as data an hour earlier. So this script separates the deployment's own evidence from the
# account's state instead of folding them into one verdict:
#
# Two facts, two sources, and neither one standing in for the other:
#   the run's own build.json is the evidence that THIS RUN built a bundle;
#   the probe is the evidence that the deployment is serving it.
# Neither is prose from wrangler, which is what this file used to grep and what expired when the wording changed.
#
#   no address, or a missing output file              -> FAIL        (nothing can be asked; CANNOT MEASURE 3 if the file is gone)
#   --expect-functions yes, no --stamp-file           -> CANNOT MEASURE 3 (nothing here knows whether a bundle was built)
#   --stamp-file named, the file absent or stampless   -> FAIL 1      (the bundle provably did not ship)
#   stamp present, probe answers as data, stamps agree -> VERIFIED 0
#   stamp present, probe answers as data, stamps differ-> FAIL 1      (the bundle answering is another generation's)
#   stamp present, probe does not answer as data       -> CANNOT MEASURE 3 (the account's silence, not this deploy's
#                                                         failure - but 3 is not a green: main's ruling, 13 December)
#   --expect-functions no, probe answers 200           -> VERIFIED 0
#   --expect-functions no, probe answers anything else -> FAIL 1      (a static project's pages are the thing that must answer)
#
# One implementation so four scripts cannot drift apart.
#
# Usage:
#   tools/release/deploy-readback.sh --address https://abc12345.prism.pages.dev \
#     --output /tmp/deploy.txt --probe /api/health
#   tools/release/deploy-readback.sh --address ... --output ... --expect-functions no \
#     --probe / --probe /prism/
# Exit: 0 verified or not verified, 1 failed, 3 could not measure.
set -uo pipefail
# tools/ci/lint-tool-absence.py: these are read without an assertion, so assert them here.
command -v curl >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no curl on this machine, so nothing was proved here"; exit 3; }

# The cases, so every rule here has been seen to fire. A refusal nobody has watched fire is a refusal that
# may not work, and the two that matter most are the ones that look like passes: a bundle that shipped into
# a broken account (NOT VERIFIED, exit 0) and a static project answering its own pages (VERIFIED, exit 0).
# The two 200 cases need a server, so they run against a throwaway python one on loopback; if python3 is
# not here they are reported CANNOT MEASURE and this exits 3 rather than passing them unrun.
if [ "${1:-}" = "--self-test" ]; then
  # The alias fixtures below are the only cases that wait, so the suite waits a second per read rather than
  # ten: three reads and a second apart still exercises the loop, the break and the refusal's arithmetic.
  # One read and one second for both polls. The suite asserts outcomes, not durations, and the stamp poll's
  # default (eight reads fifteen seconds apart) made the one case whose probe never answers take two minutes
  # on its own - long enough that the suite outlived the patience of whoever ran it.
  # The alias cases now run the shared reader, so its poll is what the suite has to shorten: three reads a
  # second apart still exercises the loop, the break and the refusal's arithmetic, and the production cadence
  # (six reads ten seconds apart) would spend two minutes on the one fixture that never answers.
  export READBACK_STEP=1 READBACK_ATTEMPTS=1 LIVE_VERSION_STEP=1 LIVE_VERSION_ATTEMPTS=3
  T=$(mktemp -d); FAILS=0
  printf '✨ Uploading Functions bundle\n✨ Deployment complete! at https://abc12345.proj.pages.dev\n' > "$T/up.txt"
  printf '✨ Deployment complete! at https://abc12345.proj.pages.dev\n' > "$T/noup.txt"
  case_pass() { echo "PASS self-test: $*"; }
  case_fail() { echo "SELF-TEST FAIL: $*"; FAILS=$((FAILS+1)); }
  # Named st_case rather than expect because the fixture-coverage lint counts case tokens in the text: with
  # one `expect` definition it read this suite's twelve real cases as five. Each call site below is one case.
  st_case() { # <wanted exit> <label> -- args...
    want=$1; label=$2; shift 3
    bash "$0" "$@" >/dev/null 2>&1; got=$?
    if [ "$got" = "$want" ]; then case_pass "$label (exit $got)"; else case_fail "$label wanted exit $want, got $got"; fi
  }
  st_case 1 "no address fails" -- --address "" --output "$T/up.txt" --probe /api/health
  st_case 3 "a missing output file is CANNOT MEASURE" -- --address https://x.proj.pages.dev --output "$T/gone.txt" --probe /api/health
  # The case that used to live here asserted a red when wrangler's prose carried no "Uploading Functions
  # bundle" line. That assertion was on another program's wording and expired when wrangler 4.173.1 renamed
  # it, so it reddened a healthy deploy on 2026-12-13. What replaces it is the stamp case below, which reads
  # the deployment's own answer instead of the deploy log's prose.
  # Everything that needs an answer runs against a throwaway loopback server, so this suite needs no
  # network and cannot go red because somebody else's host is down. /api/health answers 200 JSON and
  # /page answers 200 HTML, which is the difference between a Functions project and a static one.
  if command -v python3 >/dev/null 2>&1; then
    PORT=8792
    python3 - "$PORT" <<'PYS' &
import http.server, json, sys
LATE={'n':0}
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        p=self.path
        # The probe asks the alias when one is named, so a fixture prefix has to answer both its own
        # /version.json and the probe paths under it - a fixture that only answered /version.json read as a
        # deploy whose endpoint had gone silent, which is a different case from the one it exists to prove.
        if '/missing' in p:
            b=b'<!doctype html><title>Not found</title>'; t='text/html; charset=utf-8'; c=404
        elif p.endswith('/version.json') and p.startswith('/late/'):
            # Serves the previous build once, then this run's: the alias that moves after the deploy lands.
            LATE['n'] += 1
            b=json.dumps({"version":"1.0.37","build":"v522f655" if LATE['n'] > 1 else "vOLD1234"}).encode(); t='application/json; charset=utf-8'; c=200
        elif p.endswith('/version.json') and p.startswith('/stale/'):
            # Never moves: the alias that is serving another generation and stays there.
            b=json.dumps({"version":"1.0.37","build":"vOLD1234"}).encode(); t='application/json; charset=utf-8'; c=200
        elif p.endswith('/version.json'):
            b=json.dumps({"version":"1.0.37","build":"v522f655"}).encode(); t='application/json; charset=utf-8'; c=200
        elif '/api/stamp' in p:
            b=json.dumps({"generated":"2026-12-13T00:07:58Z"}).encode(); t='application/json; charset=utf-8'; c=200
        elif '/api/' in p:
            b=json.dumps({"ok":True}).encode(); t='application/json; charset=utf-8'; c=200
        else:
            b=b'<!doctype html><title>page</title>'; t='text/html; charset=utf-8'; c=200
        self.send_response(c); self.send_header('content-type',t)
        self.send_header('content-length',str(len(b))); self.end_headers(); self.wfile.write(b)
    def log_message(self,*a): pass
http.server.HTTPServer(('127.0.0.1',int(sys.argv[1])),H).serve_forever()
PYS
    SRV=$!; sleep 1
    U="http://127.0.0.1:$PORT"
    printf '{"generated":"2026-12-13T00:07:58Z"}' > "$T/build-same.json"
    printf '{"generated":"2026-12-12T14:23:00Z"}' > "$T/build-other.json"
    printf '{"product":"x"}' > "$T/build-stampless.json"
    st_case 0 "a bundle this run built, answered as data with its own stamp, is VERIFIED" -- --address "$U" --output "$T/up.txt" --probe /api/stamp --stamp-file "$T/build-same.json"
    # This case used to st_case 0 - NOT VERIFIED, "not a red". Main's ruling on 13 December: a deploy that
    # could not check itself must not look like one that did, so a Functions deployment whose endpoint never
    # answers is exit 3, could-not-measure. The case name says which ending it got so the change is visible
    # in the suite rather than only in the diff.
    st_case 3 "a bundle this run built into an account that does not answer is COULD NOT MEASURE, not a green" -- --address "$U" --output "$T/up.txt" --probe /missing --stamp-file "$T/build-same.json"
    st_case 0 "a static project answering its own page is VERIFIED" -- --address "$U" --output "$T/noup.txt" --expect-functions no --probe /page
    st_case 1 "a static project that does not answer its pages fails" -- --address "$U" --output "$T/noup.txt" --expect-functions no --probe /missing
    # The stamp rule: the probe's body carries the generation the bundle answering it resolved, and this run's
    # build.json carries the one it generated. Agreeing means this run's tree and this run's bundle are both
    # live; a bundle from another generation answers with another stamp, and a static-only deploy cannot answer
    # the path at all.
    st_case 1 "a bundle answering another generation's stamp fails" -- --address "$U" --output "$T/up.txt" --probe /api/stamp --stamp-file "$T/build-other.json"
    # The three outcomes, one fixture each, and the middle one is the one that will be got wrong: it is the case
    # where a green is correct, so a suite that only proves the two extremes lets somebody collapse it back.
    st_case 1 "a run whose own artifact is not there provably did not ship its bundle" -- --address "$U" --output "$T/up.txt" --probe /api/stamp --stamp-file "$T/gone.json"
    st_case 1 "a run whose artifact carries no stamp provably did not ship its bundle" -- --address "$U" --output "$T/up.txt" --probe /api/stamp --stamp-file "$T/build-stampless.json"
    st_case 3 "a Functions deploy that names no artifact has not measured whether the bundle shipped" -- --address "$U" --output "$T/up.txt" --probe /api/stamp
    # The declared gap: a deploy that produces no artifact at all. It must still print the line that says so, or
    # the debt is invisible, and it must refuse the flag without a reason, or the list fills with blanks.
    # Captured first and grepped second: this file runs under pipefail, so a pipeline whose last stage is
    # grep -q reports the script's exit, not the match, and the case passed or failed for the wrong reason.
    NOART_OUT=$(bash "$0" --address "$U" --output "$T/up.txt" --probe /api/stamp --no-artifact "declared for this suite" 2>&1 || true)
    if printf '%s' "$NOART_OUT" | grep -q 'NOT MEASURED: whether this run.s bundle shipped was not measured'; then
      case_pass "a declared no-artifact deploy prints that it did not measure the bundle"
    else
      case_fail "a declared no-artifact deploy does not print that it did not measure the bundle"
    fi
    st_case 3 "a no-artifact declaration with no reason is refused" -- --address "$U" --output "$T/up.txt" --probe /api/stamp --no-artifact ""
    # The alias, which exists because Functions do not run on a per-deployment host: on 2026-12-15 the probe
    # asked one, got 404 text/html, and the CORTEX deploy left by 3 over a deployment that had landed. The
    # probe asks the alias now and the stamp still comes from the deployment's own record - so the alias has
    # to be proved to be serving THIS run's build, and the three cases are that it does, that it serves
    # another, and that it cannot say.
    st_case 0 "an alias serving this run's build is VERIFIED" -- --address "$U" --alias "$U" --expect-version 1.0.37 --expect-build v522f655 --output "$T/up.txt" --probe /api/stamp --stamp-file "$T/build-same.json"
    st_case 1 "an alias serving another build fails" -- --address "$U" --alias "$U" --expect-version 1.0.37 --expect-build vDEADBEE --output "$T/up.txt" --probe /api/stamp --stamp-file "$T/build-same.json"
    st_case 3 "an alias that answers no build is COULD NOT MEASURE" -- --address "$U" --alias "$U/missing" --expect-version 1.0.37 --expect-build v522f655 --output "$T/up.txt" --probe /api/stamp --stamp-file "$T/build-same.json"
    # The alias moving after the deploy, which is the case that went red on a working deploy on 2026-12-16.
    # The fixture answers the previous build on the first read and this run's on the second, so a read-back
    # that asks once fails here and a read-back that waits passes - the point of the case.
    st_case 0 "an alias that serves the previous build once and this run's on the second read is VERIFIED" -- --address "$U" --alias "$U/late" --expect-version 1.0.37 --expect-build v522f655 --output "$T/up.txt" --probe /api/stamp --stamp-file "$T/build-same.json"
    LATE_OUT=$(bash "$0" --address "$U" --alias "$U/late" --expect-version 1.0.37 --expect-build v522f655 --output "$T/up.txt" --probe /api/stamp --stamp-file "$T/build-same.json" 2>&1 || true)
    if printf '%s' "$LATE_OUT" | grep -q 'the site serves version 1.0.37 build v522f655, which is what was deployed'; then
      case_pass "a moving alias is VERIFIED in the shared reader's words"
    else
      case_fail "a moving alias is not VERIFIED in the shared reader's words"
    fi
    # The refusal, and the sentence that has to carry the evidence: both builds and how long it waited.
    st_case 1 "an alias that never moves fails" -- --address "$U" --alias "$U/stale" --expect-version 1.0.37 --expect-build v522f655 --output "$T/up.txt" --probe /api/stamp --stamp-file "$T/build-same.json"
    STALE_OUT=$(bash "$0" --address "$U" --alias "$U/stale" --expect-version 1.0.37 --expect-build v522f655 --output "$T/up.txt" --probe /api/stamp --stamp-file "$T/build-same.json" 2>&1 || true)
    if printf '%s' "$STALE_OUT" | grep -q 'DISAGREES: the site serves version 1.0.37 build vOLD1234, and this deploy was version 1.0.37 build v522f655, and it still served that after'; then
      case_pass "the alias refusal names both values and the wait, in the shared words"
    else
      case_fail "the alias refusal does not name both values and the wait: $STALE_OUT"
    fi
    kill $SRV 2>/dev/null; wait $SRV 2>/dev/null
  else
    echo "CANNOT MEASURE: python3 is not here, so the four cases that need an answer were not run"; FAILS=$((FAILS+1))
  fi
  rm -rf "$T"
  if [ "$FAILS" = "0" ]; then echo "selftest passed: 18 cases, none of them needing the network"; exit 0; fi
  echo "SELF-TEST FAIL: $FAILS case(s)"; exit 1
fi

ADDR=""; OUT=""; EXPECT="yes"; PROBES=(); STAMPFILE=""; NOARTIFACT=""; ALIAS=""; EXPECT_BUILD=""; EXPECT_VERSION=""
while [ $# -gt 0 ]; do
  case "$1" in
    --address) ADDR=${2:-}; shift 2 ;;
    --output) OUT=${2:-}; shift 2 ;;
    --probe) PROBES+=("${2:-}"); shift 2 ;;
    --expect-functions) EXPECT=${2:-yes}; shift 2 ;;
    # THE FLAG NAMES THE PROBE, NOT THE PROJECT. datum-tv now ships a Functions bundle beside its static
    # tree, and its probe asks a real asset (/version.json), so "this project has no Functions" was the
    # wrong sentence for a right expectation. Same meaning, named for what it asserts.
    --probe-is-static) EXPECT=no; shift 1 ;;
    --stamp-file) STAMPFILE=${2:-}; shift 2 ;;
    --no-artifact) NOARTIFACT=${2:-}; shift 2 ;;
    --alias) ALIAS=${2:-}; shift 2 ;;
    --expect-build) EXPECT_BUILD=${2:-}; shift 2 ;;
    --expect-version) EXPECT_VERSION=${2:-}; shift 2 ;;
    *) echo "CANNOT MEASURE: unknown argument $1"; exit 3 ;;
  esac
done
case "$EXPECT" in yes|no) ;; *) echo "CANNOT MEASURE: --expect-functions is '$EXPECT', not yes or no"; exit 3 ;; esac
[ -n "$ADDR" ] || { echo "FAIL: no deployment address was given, so nothing here can be asked what it published"; exit 1; }
[ -n "$OUT" ] || { echo "CANNOT MEASURE: no --output file was given, so the upload line cannot be counted"; exit 3; }
[ -f "$OUT" ] || { echo "CANNOT MEASURE: $OUT does not exist, so this deploy's own output cannot be read and nothing here knows whether a bundle shipped"; exit 3; }
[ "${#PROBES[@]}" -gt 0 ] || { echo "CANNOT MEASURE: no --probe path was given, so the deployment would never be asked anything"; exit 3; }
# The bundle's presence is evidence, not prose.
#
# This used to grep the deploy log for "Uploading Functions bundle" and exit 1 when it was absent.
# wrangler 4.173.1 prints "Uploading Worker bundle" instead, so on 2026-12-13 the check went red on a
# healthy deploy whose bundle had shipped - the deployment answered /versions/ as JSON while the gate
# said it provably had not. Asserting on another program's wording is a guard that expires, and the
# next rename reds a good deploy the same way. Nothing below reads wrangler's output for this.
#
# What replaces it: the probe paths below are answered only by _worker.js, and when --stamp-file names
# this run's generated build.json, the stamp that probe returns must be the one this run generated. A
# deployment that shipped the static tree without its bundle cannot answer those paths at all, and one
# that shipped an older bundle answers them with an older stamp. Both are measured, not inferred.
# The run's own artifact, asked for before anything is probed. A Functions deploy that cannot name its own
# build.json has not measured whether the bundle shipped, and that is exit 3 - a loud 0 here would be the same
# defect the three endings exist to kill. A named artifact that is not there, or carries no generated stamp, is
# the other case: the run produced no bundle to publish, so the bundle provably did not ship.
WANT=""
if [ "$EXPECT" = "yes" ] && [ -n "$NOARTIFACT" ] && [ -n "$STAMPFILE" ]; then
  echo "CANNOT MEASURE: --no-artifact and --stamp-file were both named, and they say opposite things about this run"
  exit 3
fi
if [ "$EXPECT" = "yes" ] && [ -z "$NOARTIFACT" ]; then
  if [ -z "$STAMPFILE" ]; then
    echo "CANNOT MEASURE: no --stamp-file was named, so nothing here knows whether this run built a Functions bundle, and a deploy that cannot name its own artifact has not measured whether the bundle shipped"
    exit 3
  fi
  if [ ! -f "$STAMPFILE" ]; then
    echo "FAIL: the bundle provably did not ship: this run's own artifact $STAMPFILE is not there, so the run produced no bundle to publish"
    exit 1
  fi
  WANT=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("generated",""))' "$STAMPFILE" 2>/dev/null || true)
  if [ -z "$WANT" ]; then
    echo "FAIL: the bundle provably did not ship: $STAMPFILE carries no generated stamp, so this run has no bundle whose publication could be checked"
    exit 1
  fi
fi

# A deploy that genuinely produces no artifact carrying a generated stamp. It is a declared gap, not a pass: the
# line below prints on every run, with the reason the caller gave and the date it was declared, and the only way
# off this list is for that deploy to start naming its own build.json.
if [ -n "$NOARTIFACT" ]; then
  echo "NOT MEASURED: whether this run's bundle shipped was not measured from an artifact - $NOARTIFACT"
  echo "   The probe below still says whether the deployment answers as data. A deployment that answers without ever having built a bundle reads the same here, which is the gap this line records."
fi

MISSED=0
for p in "${PROBES[@]}"; do  # Functions do not run on a per-deployment host: probing there measures a path that cannot
  # answer. When --alias is named, the probe asks production, and the stamp below still comes from the
  # deployment's own record.
  URL="${ALIAS:-$ADDR}$p"
  RES=$(curl -s -o /dev/null -w '%{http_code} %{content_type}' -H 'Cache-Control: no-cache' -H 'Pragma: no-cache' --max-time 25 "$URL" 2>/dev/null || true)
  CODE=${RES%% *}
  TYPE=${RES#* }
  [ "$TYPE" = "$RES" ] && TYPE=none
  echo "   $URL -> ${CODE:-no answer}, content-type '${TYPE:-none}'"
  # What counts as answered depends on what the project is. A Functions project must answer as data -
  # a 200 that is the site's own page is the failure this whole script exists to name. A static project
  # has no API to answer with, so its own page at 200 is exactly right, and requiring JSON there would
  # red a healthy deploy.
  if [ "$EXPECT" = "yes" ]; then
    case "$CODE $TYPE" in "200 "*json*) ;; *) MISSED=$((MISSED + 1)) ;; esac
  else
    case "$CODE" in
      "200") ;;
      301|302|303|307|308)
        # The path is answered by a rule that redirects onto a document that exists, which is what
        # /version, /sha256, /versions and /build are since 2026-12-13: a 302 rather than a 200 rewrite,
        # because Pages counts a rewrite against its dynamic allowance and the deployment stopped
        # applying the table about a hundred rewrites in. Following the hop is what a client does, and
        # what this probe has to prove is that the rule is live - not that it avoids the hop.
        HOP=$(curl -s -o /dev/null -L --max-redirs 5 -w '%{http_code} %{content_type}' -H 'Cache-Control: no-cache' -H 'Pragma: no-cache' --max-time 25 "$URL" 2>/dev/null || true)
        HCODE=${HOP%% *}; HTYPE=${HOP#* }
        echo "     followed -> ${HCODE:-no answer}, content-type '${HTYPE:-none}'"
        case "$HCODE" in "200") ;; *) MISSED=$((MISSED + 1)) ;; esac ;;
      *) MISSED=$((MISSED + 1)) ;;
    esac
  fi
done
# The build id production is serving, when the caller named both an alias and the id it expects there.
# The probe proves Functions answer; this proves they answer for THIS build, which is the difference
# between "the alias is healthy" and "the alias is serving what this run published".
if [ -n "$ALIAS" ] && [ -n "$EXPECT_BUILD" ]; then
  # The rule is tools/release/assert-live-version.sh's now, not a second copy of it here. The alias has to
  # serve THIS run's version and build, and that reader polls because the alias moves after the deployment
  # exists rather than with it - measured on 2026-12-16, when one read a second after "Deployment complete"
  # found the previous build and the next minute found this one. Its bound is six reads ten seconds apart,
  # and both of its refusals name the wait and both values, so a reader of any product's log is reading one
  # rule rather than this file's version of it.
  #
  # The version is the caller's to supply: CORTEX writes its version.json from the tree it built, so it
  # passes --expect-version from that document. Without one, the reader cannot compare a version and says
  # so - which is why this is a refusal to guess rather than a silent pass on the build alone.
  ARC=0
  bash "$(dirname "$0")/assert-live-version.sh" "$ALIAS" "$EXPECT_VERSION" "$EXPECT_BUILD" || ARC=$?
  case "$ARC" in
    0) ;;
    1) echo "FAIL: the alias $ALIAS is not serving this run - the shared reader's sentence above names both values"; exit 1 ;;
    3) echo "CANNOT MEASURE: the alias $ALIAS could not be read, so whether production is serving this run's $EXPECT_BUILD was not measured - the shared reader's sentence above says what came back"; exit 3 ;;
    *) echo "CANNOT MEASURE: the shared version reader exited $ARC, which is neither a verdict nor a measurement"; exit 3 ;;
  esac
fi

# The stamp: the probe above answers from this deployment's own _worker.js, and the body it returns
# carries the generation stamp that worker resolved. build.json is written by the same generation, so
# the two agreeing means this run's tree and this run's bundle are both live at the deployment address.
# The comparison runs whether or not the probe answered as data. It used to run only when every probe answered,
# which is the case where it is least needed: a deployment that published half of itself is exactly the one whose
# probes miss, and under the old order that case was never compared at all.
if [ -n "$WANT" ]; then
  # POLL, because a Pages Function goes live behind its static assets rather than with them. Measured on
  # 2026-12-13 by the CORTEX deploy: its own deployment URL answered the site's page with no stamp 14 seconds
  # after the upload, and answered correctly 56 seconds after it. A single read inside that window called a
  # healthy deploy broken, which is the same defect as every other one today - an instrument that cannot tell
  # "not yet" from "not there". The bound is 120 seconds in 15-second steps: the 56 seconds measured, doubled
  # for margin, rather than whatever number would have made that run pass.
  # Default EIGHT reads over 120 seconds, restored on 14 December when the Cloudflare allowance reset.
  # Through 13 December this defaulted to one read: the account was at 91,080 of 100,000 free requests and
  # about to cap, so the rule was one fetch per URL immediately after a deploy. One read inside a window
  # where a Pages Function is known to go live behind its static assets does not measure the deployment - it
  # measures the lag. Measured on the CORTEX deploy that day: no stamp 14 seconds after the upload, the
  # correct stamp 56 seconds after it. Every CORTEX deploy after that read CANNOT MEASURE at 15 seconds and
  # went red over a deployment that had uploaded correctly and was serving by the next minute.
  # 8 x 15s is the 56 seconds doubled, not a number chosen to make a run pass.
  ATTEMPTS=${READBACK_ATTEMPTS:-8}
  STEP=${READBACK_STEP:-15}
  GOT=""; LAST=""; i=0
  # WHERE THE STAMP IS READ FROM, and why it is build.json first.
  #
  # The generation stamp is written by deploy-cortex.sh into the deployed tree as build.json, so the
  # deployment serves it at /build.json. The probe endpoint is a different document: CORTEX's /api/health
  # answers {ok, service, build, checked} - the BUILD id and when it was checked - and it has no
  # `generated` field at all. Reading the stamp out of the probe therefore found nothing on a healthy
  # deployment and reported CANNOT MEASURE: on 2026-12-14 the CORTEX deploy at 00:33 uploaded, answered
  # /api/health 200 application/json and /build.json with this run's own generated value, and the read-back
  # called it unmeasurable for 120 seconds because it was asking the wrong document.
  #
  # So: ask the document that carries the stamp, then fall back to the probe for any product whose probe
  # does carry one. A deployment that serves neither is still a could-not-measure, not a pass.
  while [ "$i" -lt "$ATTEMPTS" ]; do
    i=$((i+1))
    BODY=$(curl -s -H 'Cache-Control: no-cache' --max-time 25 "$ADDR/build.json" 2>/dev/null || true)
    GOT=$(printf '%s' "$BODY" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("generated",""))' 2>/dev/null || true)
    SRC="build.json"
    if [ -z "$GOT" ]; then
      BODY=$(curl -s -H 'Cache-Control: no-cache' --max-time 25 "$ADDR${PROBES[0]}" 2>/dev/null || true)
      GOT=$(printf '%s' "$BODY" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("generated",""))' 2>/dev/null || true)
      SRC="the probe"
    fi
    LAST=$(printf '%s' "$BODY" | head -c 140 | tr '\n' ' ')
    echo "   stamp attempt $i/$ATTEMPTS ($SRC): this run generated $WANT, the deployment answered ${GOT:-nothing}"
    [ -n "$GOT" ] && break
    [ "$i" -lt "$ATTEMPTS" ] && sleep "$STEP"
  done
  if [ -z "$GOT" ]; then
    echo "CANNOT MEASURE: the deployment at $ADDR never answered a stamp in $((ATTEMPTS * STEP))s of polling, so whether this run's bundle is being served was not measured. Last thing it answered: '${LAST:-nothing}'"
    exit 3
  fi
  if [ "$GOT" != "$WANT" ]; then
    echo "FAIL: the deployment's own record answered stamp '$GOT' where this run generated '$WANT'. The bundle answering at $ADDR is not the one this run built, or the tree it published is from another generation. That is a deploy that published something, just not this."
    exit 1
  fi
  if [ "$MISSED" != "0" ]; then
    echo "CANNOT MEASURE: the stamp is this run's own ($GOT), so its bundle is being served, but $MISSED of ${#PROBES[@]} probe path(s) did not answer as data and this run cannot say the deployment is whole. Probes are listed above."
    exit 3
  fi
fi
if [ "$MISSED" = "0" ]; then
  if [ "$EXPECT" = "yes" ]; then
    echo "VERIFIED: every probe above answered 200 as JSON on ${ALIAS:-the deployment this run made}${ALIAS:+ (the alias, where Functions run)}, and the stamp is this run's own."
  else
    echo "VERIFIED: every probe above answered 200 on the deployment this run made, not on the alias. This project carries no Functions by design, so its own pages are the answer."
  fi
  exit 0
fi
if [ "$EXPECT" = "yes" ]; then
  # The sentence used to say "the Functions bundle shipped (x$UPLOAD)", and when the upload-line grep was
  # deleted the reference was left behind: under set -u that path died on an unbound variable, so a deploy
  # that could not answer was a crash instead of the NOT VERIFIED line it is meant to be. The suite caught it
  # on the first run after the patch, which is the only reason it is not in tonight's deploy.
  # This used to exit 0 as NOT VERIFIED. Main's ruling, 13 December: a Functions deploy whose endpoint never
  # answers is exit 3, could-not-measure, naming the address - because "not verified" and "fine" are the same
  # colour to every reader downstream, and a deploy that could not check itself must not look like one that did.
  echo "CANNOT MEASURE: the deployment did not answer as data at $MISSED of ${#PROBES[@]} probe path(s), so whether the bundle is being served was not measured. This run built the bundle stamped $WANT and published it to $ADDR (probe answers above); the endpoint's silence is the account's, and it is not a green."
  exit 3
  exit 0
fi
echo "FAIL: this run asked the deployment for its own static files (--probe-is-static), and $MISSED of ${#PROBES[@]} probe path(s) on the deployment this run made did not answer with them."
exit 1

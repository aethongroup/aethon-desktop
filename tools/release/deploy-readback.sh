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
#   no address, or a missing output file          -> FAIL        (nothing can be asked; CANNOT MEASURE 3 if the file is gone)
#   --stamp-file named and the probe answers      -> FAIL        (the bundle answering is another generation's)
#   upload line, probe answers 200 JSON           -> VERIFIED    (exit 0)
#   upload line, probe answers anything else      -> NOT VERIFIED (exit 0, and says why)
#   --expect-functions no, probe answers 200      -> VERIFIED    (exit 0)
#   --expect-functions no, probe answers anything -> FAIL        (a static project's pages are the thing that must answer)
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

# The cases, so every rule here has been seen to fire. A refusal nobody has watched fire is a refusal that
# may not work, and the two that matter most are the ones that look like passes: a bundle that shipped into
# a broken account (NOT VERIFIED, exit 0) and a static project answering its own pages (VERIFIED, exit 0).
# The two 200 cases need a server, so they run against a throwaway python one on loopback; if python3 is
# not here they are reported CANNOT MEASURE and this exits 3 rather than passing them unrun.
if [ "${1:-}" = "--self-test" ]; then
  T=$(mktemp -d); FAILS=0
  printf '✨ Uploading Functions bundle\n✨ Deployment complete! at https://abc12345.proj.pages.dev\n' > "$T/up.txt"
  printf '✨ Deployment complete! at https://abc12345.proj.pages.dev\n' > "$T/noup.txt"
  case_pass() { echo "PASS self-test: $*"; }
  case_fail() { echo "SELF-TEST FAIL: $*"; FAILS=$((FAILS+1)); }
  expect() { # <wanted exit> <label> -- args...
    want=$1; label=$2; shift 3
    bash "$0" "$@" >/dev/null 2>&1; got=$?
    if [ "$got" = "$want" ]; then case_pass "$label (exit $got)"; else case_fail "$label wanted exit $want, got $got"; fi
  }
  expect 1 "no address fails" -- --address "" --output "$T/up.txt" --probe /api/health
  expect 3 "a missing output file is CANNOT MEASURE" -- --address https://x.proj.pages.dev --output "$T/gone.txt" --probe /api/health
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
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith('/api/stamp'):
            b=json.dumps({"generated":"2026-12-13T00:07:58Z"}).encode(); t='application/json; charset=utf-8'; c=200
        elif self.path.startswith('/api/'):
            b=json.dumps({"ok":True}).encode(); t='application/json; charset=utf-8'; c=200
        elif self.path.startswith('/missing'):
            b=b'<!doctype html><title>Not found</title>'; t='text/html; charset=utf-8'; c=404
        else:
            b=b'<!doctype html><title>page</title>'; t='text/html; charset=utf-8'; c=200
        self.send_response(c); self.send_header('content-type',t)
        self.send_header('content-length',str(len(b))); self.end_headers(); self.wfile.write(b)
    def log_message(self,*a): pass
http.server.HTTPServer(('127.0.0.1',int(sys.argv[1])),H).serve_forever()
PYS
    SRV=$!; sleep 1
    U="http://127.0.0.1:$PORT"
    expect 0 "a bundle that shipped and answers 200 JSON is VERIFIED" -- --address "$U" --output "$T/up.txt" --probe /api/health
    expect 0 "a bundle that shipped into a broken account is NOT VERIFIED, not a red" -- --address "$U" --output "$T/up.txt" --probe /missing
    expect 0 "a static project answering its own page is VERIFIED" -- --address "$U" --output "$T/noup.txt" --expect-functions no --probe /page
    expect 1 "a static project that does not answer its pages fails" -- --address "$U" --output "$T/noup.txt" --expect-functions no --probe /missing
    # The stamp rule: the probe's body carries the generation the bundle answering it resolved, and this run's
    # build.json carries the one it generated. Agreeing means this run's tree and this run's bundle are both
    # live; a bundle from another generation answers with another stamp, and a static-only deploy cannot answer
    # the path at all.
    printf '{"generated":"2026-12-13T00:07:58Z"}' > "$T/build-same.json"
    printf '{"generated":"2026-12-12T14:23:00Z"}' > "$T/build-other.json"
    expect 0 "the deployment answers this run's own stamp" -- --address "$U" --output "$T/up.txt" --probe /api/stamp --stamp-file "$T/build-same.json"
    expect 1 "a bundle answering another generation's stamp fails" -- --address "$U" --output "$T/up.txt" --probe /api/stamp --stamp-file "$T/build-other.json"
    expect 3 "a stamp file that is not there is CANNOT MEASURE" -- --address "$U" --output "$T/up.txt" --probe /api/stamp --stamp-file "$T/gone.json"
    kill $SRV 2>/dev/null; wait $SRV 2>/dev/null
  else
    echo "CANNOT MEASURE: python3 is not here, so the four cases that need an answer were not run"; FAILS=$((FAILS+1))
  fi
  rm -rf "$T"
  if [ "$FAILS" = "0" ]; then echo "selftest passed: 9 cases, none of them needing the network"; exit 0; fi
  echo "SELF-TEST FAIL: $FAILS case(s)"; exit 1
fi

ADDR=""; OUT=""; EXPECT="yes"; PROBES=(); STAMPFILE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --address) ADDR=${2:-}; shift 2 ;;
    --output) OUT=${2:-}; shift 2 ;;
    --probe) PROBES+=("${2:-}"); shift 2 ;;
    --expect-functions) EXPECT=${2:-yes}; shift 2 ;;
    --stamp-file) STAMPFILE=${2:-}; shift 2 ;;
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
MISSED=0
for p in "${PROBES[@]}"; do
  URL="$ADDR$p"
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
    case "$CODE" in "200") ;; *) MISSED=$((MISSED + 1)) ;; esac
  fi
done
# The stamp: the probe above answers from this deployment's own _worker.js, and the body it returns
# carries the generation stamp that worker resolved. build.json is written by the same generation, so
# the two agreeing means this run's tree and this run's bundle are both live at the deployment address.
if [ "$MISSED" = "0" ] && [ "$EXPECT" = "yes" ] && [ -n "$STAMPFILE" ]; then
  [ -f "$STAMPFILE" ] || { echo "CANNOT MEASURE: --stamp-file $STAMPFILE does not exist, so the deployment's stamp cannot be compared to this run's"; exit 3; }
  WANT=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("generated",""))' "$STAMPFILE" 2>/dev/null || true)
  [ -n "$WANT" ] || { echo "CANNOT MEASURE: $STAMPFILE carries no generated stamp, so there is nothing to compare the deployment against"; exit 3; }
  GOT=$(curl -s -H 'Cache-Control: no-cache' --max-time 25 "$ADDR${PROBES[0]}" 2>/dev/null | python3 -c 'import json,sys;print(json.load(sys.stdin).get("generated",""))' 2>/dev/null || true)
  echo "   stamp: this run generated $WANT, the deployment answered ${GOT:-nothing}"
  if [ "$GOT" != "$WANT" ]; then
    echo "FAIL: the deployment's own Function answered stamp '${GOT:-nothing}' where this run generated '$WANT'. The bundle answering at $ADDR is not the one this run built, or the tree it published is from another generation. That is a deploy that published something, just not this."
    exit 1
  fi
fi
if [ "$MISSED" = "0" ]; then
  if [ "$EXPECT" = "yes" ]; then
    echo "VERIFIED: every probe above answered 200 as JSON on the deployment this run made, not on the alias."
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
  echo "NOT VERIFIED: the deployment did not answer as data at $MISSED of ${#PROBES[@]} probe path(s). Nothing here says whether the bundle shipped: the endpoint did not answer, which measures the account's state rather than this deployment's. Not a red, not a green."
  exit 0
fi
echo "FAIL: this project has no Functions, so its own pages are the thing that must answer, and $MISSED of ${#PROBES[@]} probe path(s) on the deployment this run made did not."
exit 1

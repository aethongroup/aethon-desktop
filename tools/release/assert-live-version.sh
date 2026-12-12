#!/usr/bin/env bash
# assert-live-version.sh - ask a deployed site what version and build it serves, and say which of three
# things happened. Shared by every product's deploy so the answer is read the same way everywhere.
#
# Why it exists: a deploy that could not read /version.json back and a deploy whose /version.json named
# something else are two different facts, and both used to arrive as one failure. The first means nobody
# knows what the site serves - a network or edge fault, or a page that answers no version at all. The
# second means the site answered, and the answer was wrong: a deploy that did not land, or landed with
# someone else's bytes. A reader who cannot tell them apart cannot tell "wait and look again" from
# "this deploy is wrong", and the usual outcome is that the second gets re-run as if it were the first.
#
# Usage: tools/release/assert-live-version.sh <site> <expected-version> <expected-build>
#        tools/release/assert-live-version.sh --self-test
#
# Exit codes, one meaning each:
#   0  the site answered, and it serves the expected version and build
#   1  the site answered, and it serves something else
#   3  the site could not be read, or answered no version/build, so no comparison was possible
set -uo pipefail

self_test() {
  local tmp rc fails=0
  tmp=$(mktemp -d)
  run() { # name expected-rc json-or-empty
    local name=$1 want=$2 body=$3 got
    mkdir -p "$tmp/v"
    if [ -n "$body" ]; then printf '%s' "$body" > "$tmp/v/version.json"; else rm -f "$tmp/v/version.json"; fi
    bash "$0" "file://$tmp/v" 1.0.37 forge-vabc1234 >"$tmp/out" 2>&1; got=$?
    if [ "$got" = "$want" ]; then echo "  ok   $name -> $got"; else echo "  FAIL $name -> $got, wanted $want"; cat "$tmp/out" | sed 's/^/       /'; fails=$((fails+1)); fi
  }
  echo "self-test: three outcomes, three exit codes"
  run "site serves the version and build" 0 '{"version":"1.0.37","build":"forge-vabc1234"}'
  run "site serves the same build, spelled without the product prefix" 0 '{"version":"1.0.37","build":"vabc1234"}'
  run "site serves a different build" 1 '{"version":"1.0.37","build":"forge-vffffffff"}'
  run "site serves a different version" 1 '{"version":"1.0.36","build":"forge-vabc1234"}'
  run "site answers no build at all" 3 '{"version":"1.0.37"}'
  run "site cannot be read" 3 ''
  rm -rf "$tmp"
  [ "$fails" = 0 ] && { echo "self-test: all six cases behaved"; exit 0; }
  echo "self-test: $fails case(s) wrong"; exit 1
}

[ "${1:-}" = "--self-test" ] && { self_test; }

SITE=${1:-}; WANT_V=${2:-}; WANT_B=${3:-}
if [ -z "$SITE" ] || [ -z "$WANT_V" ] || [ -z "$WANT_B" ]; then
  echo "usage: assert-live-version.sh <site> <expected-version> <expected-build> | --self-test"; exit 3
fi
command -v curl >/dev/null 2>&1 || { echo "cannot compare: no curl on this machine, so the site was not asked"; exit 3; }

BODY=$(curl -fsS --max-time 20 -H 'Cache-Control: no-cache' -H 'Pragma: no-cache' "$SITE/version.json" 2>&1) || {
  echo "cannot compare: $SITE/version.json could not be read, so what the site serves is unknown"
  echo "curl said: $(printf '%s' "$BODY" | head -c 300)"; exit 3; }
GOT_V=$(printf '%s' "$BODY" | jq -r '.version // empty' 2>/dev/null)
GOT_B=$(printf '%s' "$BODY" | jq -r '.build // empty' 2>/dev/null)
if [ -z "$GOT_V" ] || [ -z "$GOT_B" ]; then
  echo "cannot compare: $SITE/version.json answered no version or no build, so it cannot be held against $WANT_V $WANT_B"
  echo "it answered: $(printf '%s' "$BODY" | head -c 300)"; exit 3
fi
# One build id has two spellings in this chain and both are correct: a payload manifest records the bare hash
# its packer derives (vf88cd2d) while version.json and sw.js carry the product prefix (forge-vf88cd2d). Read
# raw, that pair is two names for one build, and the reader reported "the site serves version 1.0.39 build
# forge-vf88cd2d, and this deploy was version 1.0.39 build vf88cd2d" about a deploy that was exactly right - a
# red on the one line a person reads to decide whether the site moved. The prefix is stripped on both sides and
# only there; a real disagreement still differs, which the different-build case proves on every self-test run.
norm_b() { printf '%s' "${1#*-}"; }
if [ "$GOT_V" != "$WANT_V" ] || [ "$(norm_b "$GOT_B")" != "$(norm_b "$WANT_B")" ]; then
  echo "DISAGREES: the site serves version $GOT_V build $GOT_B, and this deploy was version $WANT_V build $WANT_B"; exit 1
fi
echo "the site serves version $GOT_V build $GOT_B, which is what was deployed"
exit 0

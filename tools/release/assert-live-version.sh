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
  # The poll waits a second per read and reads three times at most: the suite asserts outcomes, not durations,
  # and at the production cadence (six reads ten seconds apart) its one disagreeing case alone takes a minute.
  export LIVE_VERSION_STEP=1 LIVE_VERSION_ATTEMPTS=3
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
  # The two cases the poll exists for, on the same file:// fixture: a document that still names the previous
  # build on the first read and this run's on the second, and one that never moves. A background writer flips
  # the file once, one second in, so the first case can only pass by reading twice.
  local late
  late=$(mktemp -d); mkdir -p "$late/v"
  printf '%s' '{"version":"1.0.37","build":"forge-vffffffff"}' > "$late/v/version.json"
  ( sleep 1; printf '%s' '{"version":"1.0.37","build":"forge-vabc1234"}' > "$late/v/version.json" ) &
  local writer=$!
  LIVE_VERSION_STEP=1 LIVE_VERSION_ATTEMPTS=3 bash "$0" "file://$late/v" 1.0.37 forge-vabc1234 >"$tmp/out" 2>&1; got=$?
  wait $writer 2>/dev/null
  if [ "$got" = 0 ]; then echo "  ok   a document that moves on the second read is VERIFIED -> $got"; else echo "  FAIL a document that moves on the second read -> $got, wanted 0"; cat "$tmp/out" | sed 's/^/       /'; fails=$((fails+1)); fi
  local still
  still=$(mktemp -d); mkdir -p "$still/v"
  printf '%s' '{"version":"1.0.37","build":"forge-vffffffff"}' > "$still/v/version.json"
  LIVE_VERSION_STEP=1 LIVE_VERSION_ATTEMPTS=3 bash "$0" "file://$still/v" 1.0.37 forge-vabc1234 >"$tmp/out2" 2>&1; got=$?
  if [ "$got" = 1 ] && grep -q 'and it still served that after' "$tmp/out2"; then echo "  ok   a document that never moves refuses, and names the wait -> $got"; else echo "  FAIL a document that never moves -> $got, wanted 1 with the wait in the sentence"; cat "$tmp/out2" | sed 's/^/       /'; fails=$((fails+1)); fi
  # THE 23 DECEMBER RULING: a page may lead the download and may never be behind it. These four cases are the
  # rule in both directions, on the flag the prism deploy passes and no other caller does.
  run_flag() { # name expected-rc body
    local name=$1 want=$2 body=$3 got
    mkdir -p "$tmp/v"
    if [ -n "$body" ]; then printf '%s' "$body" > "$tmp/v/version.json"; else rm -f "$tmp/v/version.json"; fi
    bash "$0" "file://$tmp/v" 1.0.37 forge-vabc1234 --download-claim >"$tmp/out" 2>&1; got=$?
    if [ "$got" = "$want" ]; then echo "  ok   $name -> $got"; else echo "  FAIL $name -> $got, wanted $want"; cat "$tmp/out" | sed 's/^/       /'; fails=$((fails+1)); fi
  }
  run_flag "download claim: page equal to the download" 0 '{"version":"1.0.37","build":"forge-vabc1234"}'
  run_flag "download claim: page AHEAD of the download is a record, not a disagreement" 0 '{"version":"1.0.38","build":"forge-vabc1234"}'
  run_flag "download claim: page BEHIND the download refuses" 1 '{"version":"1.0.36","build":"forge-vabc1234"}'
  run_flag "download claim: a wrong build still refuses even when the version is ahead" 1 '{"version":"1.0.38","build":"forge-vffffffff"}'
  # THE PRODUCT REFUSAL, WHICH NOTHING RAN. Every case above calls this script without a product argument, so
  # the check that refuses a host answering for the wrong product was never reached: changing its `exit 1` to
  # `exit 0` left the whole self-test green. Measured 2026-12-30. It is the check that exists because
  # cortex.pages.dev answers 200 and is not CORTEX.
  run_product() { # name expected-rc json body-product caller-product
    local name=$1 want=$2 body=$3 got
    mkdir -p "$tmp/v"
    printf '%s' "$body" > "$tmp/v/version.json"
    bash "$0" "file://$tmp/v" 1.0.37 forge-vabc1234 "$4" >"$tmp/out" 2>&1; got=$?
    if [ "$got" = "$want" ]; then echo "  ok   $name -> $got"; else echo "  FAIL $name -> $got, wanted $want"; cat "$tmp/out" | sed 's/^/       /'; fails=$((fails+1)); fi
  }
  run_product "a host answering for another product is refused" 1 '{"version":"1.0.37","build":"forge-vabc1234","product":"cortex"}' forge
  run_product "a host answering with no product named is refused" 1 '{"version":"1.0.37","build":"forge-vabc1234"}' forge
  run_product "a host answering for the named product is compared" 0 '{"version":"1.0.37","build":"forge-vabc1234","product":"forge"}' forge
  run "site serves a different version" 1 '{"version":"1.0.36","build":"forge-vabc1234"}'
  run "site answers no build at all" 3 '{"version":"1.0.37"}'
  run "site cannot be read" 3 ''
  rm -rf "$tmp"
  [ "$fails" = 0 ] && { echo "self-test: all cases behaved, including the four that hold the 23 December ruling in both directions"; exit 0; }
  echo "self-test: $fails case(s) wrong"; exit 1
}

[ "${1:-}" = "--self-test" ] && { self_test; }

# --download-claim: the expected version is the DOWNLOAD's number, not the tree being deployed. It changes
# one comparison and nothing else - see the rule below - and it is a flag rather than a mode of the script
# because every other caller passes the version of the tree it just built, and for those a site serving a
# different version still means the deploy did not land.
DOWNLOAD_CLAIM=""
_args=()
for _a in "$@"; do case "$_a" in --download-claim) DOWNLOAD_CLAIM=yes;; *) _args+=("$_a");; esac; done
set -- "${_args[@]}"
SITE=${1:-}; WANT_V=${2:-}; WANT_B=${3:-}; WANT_P=${4:-}
if [ -z "$SITE" ] || [ -z "$WANT_V" ] || [ -z "$WANT_B" ]; then
  echo "usage: assert-live-version.sh <site> <expected-version> <expected-build> [expected-product] [--download-claim] | --self-test"; exit 3
fi
command -v curl >/dev/null 2>&1 || { echo "cannot compare: no curl on this machine, so the site was not asked"; exit 3; }

# POLL, because the document moves after the deployment exists, not with it. Measured on 2026-12-16 on
# the CORTEX alias: the deploy printed "Deployment complete" and the alias still answered the previous
# build one second later, then answered the new one by the next minute. One read right after an upload
# measures propagation, and it reports a working deploy as a wrong one.
# Bounded: six reads ten seconds apart is fifty seconds, short enough that a document still naming the old
# build after it is not late, and both refusals name the wait so a reader can tell the two apart.
norm_b() { printf '%s' "${1#*-}"; }
# THE 23 DECEMBER RULING, AS A PREDICATE. The page leads the download and may never be behind it: the page
# names the version its bytes were built from, and the download claim is the newest published release, so
# the two are different numbers on purpose and equality is the wrong test between them. It was the test
# until 2026-12-28, and it red-ed two prism deploys whose pages were ahead of the feed - reds that read as a
# label lag and were a gate asserting a rule the ruling forbids. For a caller that passes the version of the
# tree it just built, the old equality is still exactly right: a site serving another version there means
# the deploy did not land.
ver_ok() { # got want
  if [ "$DOWNLOAD_CLAIM" = yes ]; then
    _later=$(printf '%s\n%s\n' "$1" "$2" | sort -V | tail -1)
    [ "$_later" = "$1" ]
  else
    [ "$1" = "$2" ]
  fi
}
ATTEMPTS=${LIVE_VERSION_ATTEMPTS:-6}
STEP=${LIVE_VERSION_STEP:-10}
BODY=""; GOT_V=""; GOT_B=""; i=0
while [ "$i" -lt "$ATTEMPTS" ]; do
  i=$((i+1))
  BODY=$(curl -fsS --max-time 20 -H 'Cache-Control: no-cache' -H 'Pragma: no-cache' "$SITE/version.json" 2>&1) || BODY=""
  GOT_V=$(printf '%s' "$BODY" | jq -r '.version // empty' 2>/dev/null)
  GOT_B=$(printf '%s' "$BODY" | jq -r '.build // empty' 2>/dev/null)
  # BOTH SIDES OF THE BUILD COMPARISON ARE READS: two values that both normalized to nothing compared equal and
  # the poll passed on a document that carried no build.
  _nb_got=$(norm_b "$GOT_B" 2>/dev/null || true); _nb_want=$(norm_b "$WANT_B" 2>/dev/null || true)
  [ -n "$_nb_got" ] && [ -n "$_nb_want" ] || { echo "COULD-NOT-RUN: the served build and the wanted build could not both be normalized ('$_nb_got', '$_nb_want'), so they were not compared"; exit 3; }
  [ -n "$GOT_V" ] && [ -n "$GOT_B" ] && ver_ok "$GOT_V" "$WANT_V" && [ "$_nb_got" = "$_nb_want" ] && break
  [ "$i" -lt "$ATTEMPTS" ] && sleep "$STEP"
done
WAITED=$(( (i - 1) * STEP ))
# A HOST THAT ANSWERS IS NOT A HOST THAT IS THE RIGHT PRODUCT. Measured 2026-12-17: cortex.pages.dev answers
# 200 with 872 bytes and is not CORTEX, so a verification pointed at it would compare whatever it found and
# could report agreement with a confident wrong answer. When the caller names the product, the document has
# to say it is that product before anything is compared.
if [ -n "$WANT_P" ]; then
  GOT_P=$(printf '%s' "$BODY" | jq -r '.product // empty' 2>/dev/null)
  if [ "$GOT_P" != "$WANT_P" ]; then
    echo "REFUSING: $SITE/version.json says product '${GOT_P:-<none>}' and this check was for '$WANT_P', so the host that answered is not the product being verified. Nothing was compared." >&2
    exit 1
  fi
fi
if [ -z "$GOT_V" ] || [ -z "$GOT_B" ]; then
  echo "cannot compare: $SITE/version.json answered no version or no build in $i read(s) over ${WAITED}s, so it cannot be held against $WANT_V $WANT_B"
  echo "it answered: $(printf '%s' "$BODY" | head -c 300)"; exit 3
fi
# One build id has two spellings in this chain and both are correct: a payload manifest records the bare hash
# its packer derives (vf88cd2d) while version.json and sw.js carry the product prefix (forge-vf88cd2d). Read
# raw, that pair is two names for one build, and the reader reported "the site serves version 1.0.39 build
# forge-vf88cd2d, and this deploy was version 1.0.39 build vf88cd2d" about a deploy that was exactly right - a
# red on the one line a person reads to decide whether the site moved. The prefix is stripped on both sides and
# only there; a real disagreement still differs, which the different-build case proves on every self-test run.
# (norm_b is defined above the poll, because the poll compares builds with it.)
if ! ver_ok "$GOT_V" "$WANT_V" || [ "$(norm_b "$GOT_B")" != "$(norm_b "$WANT_B")" ]; then
  if [ "$DOWNLOAD_CLAIM" = yes ] && [ "$(printf '%s\n%s\n' "$GOT_V" "$WANT_V" | sort -V | tail -1)" = "$WANT_V" ] && [ "$GOT_V" != "$WANT_V" ]; then
    echo "the page is behind the download: the page serves $GOT_V build $GOT_B, and the feed offers $WANT_V, so a visitor reads a page older than the file it will hand them (after $i read(s) over ${WAITED}s)"; exit 1
  fi
  echo "DISAGREES: the site serves version $GOT_V build $GOT_B, and this deploy was version $WANT_V build $WANT_B, and it still served that after $i read(s) over ${WAITED}s"; exit 1
fi
if [ "$DOWNLOAD_CLAIM" = yes ] && [ "$GOT_V" != "$WANT_V" ]; then
  echo "the page leads the download: page $GOT_V, download $WANT_V, which is the 23 December ruling and not a disagreement (the build $GOT_B is the one this deploy uploaded)"
  exit 0
fi
echo "the site serves version $GOT_V build $GOT_B, which is what was deployed"
exit 0

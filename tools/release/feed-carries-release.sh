#!/usr/bin/env bash
# Does the download feed's own row name the release this run published?
#
# The mac lane asked for a feed rebuild, waited for A run of the rebuild workflow, and printed
# "PASS: the download feed rebuilt from this release" on run 50827315222 - which had concluded at 14:53:58,
# six minutes BEFORE the release it was supposed to carry was published at 15:00:20. The feed then answered
# 1.0.47 and the next step went red with a verdict about the release for a fact about the wait.
#
# A rebuild concluding is not the fact this asks for. The fact is the feed's own row naming this release's
# version and the bytes it published, so this reads the row, prints what the row says on every attempt, and
# answers for that. The rebuild run is context in the message, never the test.
#
# usage: feed-carries-release.sh --product forge --os mac --version 1.0.53 [--sha <hex>]
#                                [--feed https://datum-dl.pages.dev/versions.json | /path/to/feed.json]
#                                [--bound 300] [--interval 15] [--rebuild-run ID]
# exit 0 the row names it; 1 the bound passed with the row naming something else; 3 could not read the feed.
set -uo pipefail
PRODUCT=""; OS=""; VERSION=""; SHA=""; FEED="https://datum-dl.pages.dev/versions.json"
BOUND=300; INTERVAL=15; REBUILD=""
while [ $# -gt 0 ]; do
  case "$1" in
    --product) PRODUCT=${2:-}; shift 2 ;;
    --os) OS=${2:-}; shift 2 ;;
    --version) VERSION=${2:-}; shift 2 ;;
    --sha) SHA=${2:-}; shift 2 ;;
    --feed) FEED=${2:-}; shift 2 ;;
    --bound) BOUND=${2:-300}; shift 2 ;;
    --interval) INTERVAL=${2:-15}; shift 2 ;;
    --rebuild-run) REBUILD=${2:-}; shift 2 ;;
    *) echo "COULD-NOT-RUN: tools/release/feed-carries-release.sh does not know the argument '$1', so nothing was measured." >&2; exit 3 ;;
  esac
done
[ -n "$PRODUCT" ] && [ -n "$OS" ] && [ -n "$VERSION" ] || {
  echo "COULD-NOT-RUN: feed-carries-release.sh needs --product, --os and --version to know which row to read." >&2; exit 3; }

read_feed() { # prints the feed document, or nothing when it cannot be read
  case "$FEED" in
    http://*|https://*) curl -sfL --max-time 20 "$FEED?cb=$RANDOM$RANDOM" 2>/dev/null ;;
    *) cat "$FEED" 2>/dev/null ;;
  esac
}

start=$(date +%s); n=0
while :; do
  n=$((n + 1))
  doc=$(read_feed)
  if [ -z "$doc" ]; then
    echo "COULD-NOT-RUN: $FEED answered nothing, so which release the feed names is unknown and this is not a finding about the release." >&2
    exit 3
  fi
  row=$(printf '%s' "$doc" | jq -r --arg p "$PRODUCT" --arg o "$OS" \
        '(.products[$p].platforms[$o]) // empty | "\(.version // "")|\(.tag // "")|\(.sha256 // "")"' 2>/dev/null)
  if [ -z "$row" ]; then
    echo "COULD-NOT-RUN: $FEED has no row for $PRODUCT/$OS, so this cannot say whether the release is carried." >&2
    exit 3
  fi
  got_v=${row%%|*}; rest=${row#*|}; got_t=${rest%%|*}; got_s=${rest#*|}
  ok=1
  [ "$got_v" = "$VERSION" ] || ok=0
  if [ -n "$SHA" ] && [ "$got_s" != "$SHA" ]; then ok=0; fi
  where=${REBUILD:+, after rebuild run $REBUILD}
  echo "attempt $n$where: feed names $PRODUCT/$OS version=${got_v:-nothing} tag=${got_t:-nothing} sha256=${got_s:0:12}${got_s:+…} (this run: version=$VERSION${SHA:+ sha256=${SHA:0:12}…})"
  if [ "$ok" = 1 ]; then
    echo "PASS: the feed's own row names $PRODUCT/$OS $got_v${SHA:+ with the bytes this run published}"
    exit 0
  fi
  now=$(date +%s)
  if [ $((now - start)) -ge "$BOUND" ]; then
    echo "FAIL: after $((now - start))s the feed still names $PRODUCT/$OS version=${got_v:-nothing}${SHA:+ sha256=${got_s:0:12}…}, not version=$VERSION${SHA:+ sha256=${SHA:0:12}…} - the rebuild did not pick up this release"
    exit 1
  fi
  sleep "$INTERVAL"
done

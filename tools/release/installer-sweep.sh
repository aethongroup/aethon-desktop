#!/usr/bin/env bash
# installer-sweep.sh - every Windows installer we publish, fetched from its own download route and
# tested with the archive's own check.
#
#   bash tools/release/installer-sweep.sh
#   bash tools/release/installer-sweep.sh --json
#
# Why this exists: LUCID's 1.9.97 installer failed its NSIS integrity check on a user's machine
# ("Installer integrity check has failed") while its size and sha256 matched the published sidecar
# exactly - because the hash was computed from the same broken build. A hash proves the transfer. Only
# an archive test proves the file. The same sweep found FORGE's published installer broken in the same
# place, on the same day.
#
# Every product gets a line, and the line says which of three things is true:
#   CLEAN           fetched, tested, the archive says "Everything is Ok"
#   BROKEN          fetched, tested, the archive reports data errors - this file will fail on a user's machine
#   NO FEED TO TEST this product publishes no /version/<product>/windows feed, so nothing was tested
# A product with nothing to test is named rather than left out: a blank reads like a pass, and four of
# these have no Windows route at all.
#
# Exit: 0 every product that has an installer is clean, 1 at least one published installer is broken,
# 3 nothing was broken but something could not be measured (no curl, no 7z, a download that failed).
# A product with no feed is not a measurement failure; it is a named gap and the line says so.

set -uo pipefail

FEED=https://aethon-dl.aethongroup.workers.dev/version
JSON=0
[ "${1:-}" = "--json" ] && JSON=1

# The list is explicit, not discovered: a sweep that only visits products that happen to answer would
# have said nothing at all about the four that have no Windows route.
PRODUCTS="lucid prism eon ident stash almahdy al-mahdi redline cortex forge downloader"

command -v curl >/dev/null 2>&1 || { echo "COULD NOT MEASURE: no curl here, so no installer was fetched"; exit 3; }
command -v jq >/dev/null 2>&1 || { echo "COULD NOT MEASURE: no jq here, so the feed cannot be read"; exit 3; }
SEVEN=$(command -v 7z || command -v 7za || command -v 7z.exe || true)
[ -n "$SEVEN" ] || { echo "COULD NOT MEASURE: no 7z here, so no archive could be tested"; exit 3; }

T=$(mktemp -d) || { echo "COULD NOT MEASURE: no temp dir"; exit 3; }
trap 'rm -rf "$T"' EXIT

broken=0; unmeasured=0; clean=0; nofeed=0
rows=""

for p in $PRODUCTS; do
  f=$(curl -sS -m 20 "$FEED/$p/windows" 2>/dev/null || true)
  url=$(printf '%s' "$f" | jq -r '.url // empty' 2>/dev/null || true)
  tag=$(printf '%s' "$f" | jq -r '.tag // empty' 2>/dev/null || true)
  if [ -z "$url" ]; then
    nofeed=$((nofeed+1))
    rows="$rows$(printf '%-6s %-10s %s' NO_FEED "$p" "this product publishes no /version/$p/windows feed, so nothing was tested")"$'\n'
    continue
  fi
  out="$T/$p.exe"
  if ! curl -sSL -m 120 -o "$out" "$url" 2>"$T/$p.err"; then
    unmeasured=$((unmeasured+1))
    rows="$rows$(printf '%-6s %-10s %s' COULD_NOT "$p" "the feed names $url and it could not be downloaded: $(tail -1 "$T/$p.err" 2>/dev/null)")"$'\n'
    continue
  fi
  bytes=$(stat -c %s "$out" 2>/dev/null || echo 0)
  t=$("$SEVEN" t "$out" 2>&1 || true)
  if printf '%s' "$t" | grep -q 'Everything is Ok'; then
    clean=$((clean+1))
    rows="$rows$(printf '%-6s %-10s %s' CLEAN "$p" "$tag | $bytes bytes | the archive says Everything is Ok")"$'\n'
  else
    broken=$((broken+1))
    errs=$(printf '%s' "$t" | grep -E 'Data Error|ERROR' | head -3 | tr '\n' ';' | sed 's/;  */; /g')
    rows="$rows$(printf '%-6s %-10s %s' BROKEN "$p" "$tag | $bytes bytes | $errs")"$'\n'
  fi
  rm -f "$out"
done

if [ "$JSON" = 1 ]; then
  printf '%s' "$rows" | jq -R -s 'split("\n") | map(select(length > 0)) | map({verdict: .[0:6] | sub(" +$"; ""), product: .[7:17] | sub(" +$"; ""), detail: .[18:]}) | {rows: ., clean: ('"$clean"'), broken: ('"$broken"'), no_feed: ('"$nofeed"'), could_not_test: ('"$unmeasured"')}'
else
  printf '%s' "$rows"
  echo
  echo "summary: $clean clean, $broken broken, $nofeed with no Windows feed to test, $unmeasured could not be fetched"
fi

[ "$broken" -gt 0 ] && exit 1
[ "$unmeasured" -gt 0 ] && exit 3
exit 0

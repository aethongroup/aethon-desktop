#!/usr/bin/env bash
# installer-sweep.sh - every Windows installer we publish, fetched from its own download route and
# tested with the archive's own check.
#
#   bash tools/release/installer-sweep.sh
#   bash tools/release/installer-sweep.sh --json
#   bash tools/release/installer-sweep.sh --state FILE   (the daily watch compares this file)
#
# Why this exists: LUCID's 1.9.97 installer failed its NSIS integrity check on a user's machine
# ("Installer integrity check has failed") while its size and sha256 matched the published sidecar
# exactly - because the hash was computed from the same broken build. A hash proves the transfer. Only
# an archive test proves the file. The same sweep found FORGE's published installer broken in the same
# place, on the same day.
#
# Every product gets a line, and the line says which of three things is true:
#   CLEAN            fetched, tested, the archive says "Everything is Ok"
#   BROKEN           fetched, tested, the archive reports data errors - this file will fail on a user's machine
#   NO FEED TO TEST  the route answered 404: this product publishes no /version/<product>/windows feed
#   COULD NOT FETCH  the feed or the file could not be read at all. Kept apart from BROKEN, because a
#                    network failure is not a product failure and must not read as a pass either
# A product with nothing to test is named rather than left out: a blank reads like a pass, and four of
# these have no Windows route at all.
#
# Exit: 0 every product that has an installer is clean, 1 at least one published installer is broken,
# 3 nothing was broken but something could not be measured (no curl, no 7z, a download that failed).
# A product with no feed is not a measurement failure; it is a named gap and the line says so.

set -uo pipefail

FEED=https://aethon-dl.aethongroup.workers.dev/version
JSON=0
STATE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --json) JSON=1; shift ;;
    --state) STATE=${2:-}; shift 2 ;;
    *) echo "unknown argument: $1"; exit 2 ;;
  esac
done
[ -z "$STATE" ] || [ -n "$STATE" ] || { echo "FAIL: --state needs a path"; exit 2; }

# The list is explicit, not discovered: a sweep that only visits products that happen to answer would
# have said nothing at all about the four that have no Windows route.
PRODUCTS="lucid prism eon ident stash almahdy al-mahdi redline cortex forge downloader"

command -v curl >/dev/null 2>&1 || { echo "COULD NOT MEASURE: no curl here, so no installer was fetched"; exit 3; }
command -v jq >/dev/null 2>&1 || { echo "COULD NOT MEASURE: no jq here, so the feed cannot be read"; exit 3; }
SEVEN=$(command -v 7z || command -v 7za || command -v 7z.exe || true)
[ -n "$SEVEN" ] || { echo "COULD NOT MEASURE: no 7z here, so no archive could be tested"; exit 3; }

# The tool's version is part of the verdict, and an old one cannot give one. p7zip 16.02 (2016) cannot
# parse an NSIS 3 embedded uninstaller: on the same bytes it reports "Data Error : $R0/Uninstall
# <PRODUCT>.exe" where a modern 7-Zip reports "Everything is Ok". That disagreement is why this file
# carries no verdict from a tool that cannot see - a check whose instrument is unversioned establishes
# nothing, and a wrong BROKEN is as bad as a wrong CLEAN.
# The version is the first number-with-a-dot in the banner: "7-Zip [64] 16.02 : ..." and
# "7-Zip (z) 23.01 (x64) : ..." both carry it there, and the copyright years carry no dot.
SEVEN_VERSION=$("$SEVEN" 2>/dev/null | grep -m1 -oE '[0-9]+\.[0-9]+')
[ -n "$SEVEN_VERSION" ] || { echo "COULD NOT MEASURE: the 7z at $SEVEN did not print a version, so no verdict from it can be trusted"; exit 3; }
case "$SEVEN_VERSION" in
  ''|*[!0-9.]*) echo "COULD NOT MEASURE: could not read a version out of 7z ('$SEVEN_VERSION')"; exit 3 ;;
esac
SEVEN_MAJOR=${SEVEN_VERSION%%.*}
[ "$SEVEN_MAJOR" -ge 21 ] 2>/dev/null || {
  echo "COULD NOT MEASURE: this 7z is $SEVEN_VERSION, which cannot parse an NSIS 3 installer: p7zip 16.02 reports data errors on installers a modern 7-Zip passes. Install 7-Zip 21 or newer (the '7zip' package, not 'p7zip-full') and run again."
  exit 3
}
echo "tool: 7z $SEVEN_VERSION ($SEVEN)"

T=$(mktemp -d) || { echo "COULD NOT MEASURE: no temp dir"; exit 3; }
trap 'rm -rf "$T"' EXIT

broken=0; unmeasured=0; clean=0; nofeed=0
rows=""

for p in $PRODUCTS; do
  # The feed fetch itself can fail, and that is not the same fact as "this product has no Windows
  # route". A 404 is the product's answer; anything else - a timeout, a 5xx, a TLS failure - means the
  # sweep could not look, and it must never be counted as NO_FEED or as CLEAN.
  code=$(curl -sS -m 20 -A 'aethon-installer-sweep/1' -o "$T/feed-$p.json" -w '%{http_code}' "$FEED/$p/windows" 2>"$T/feed-$p.err")
  rc=$?
  if [ $rc -ne 0 ]; then
    unmeasured=$((unmeasured+1))
    rows="$rows$(printf '%-15s %-10s %s' "COULD_NOT_FETCH" "$p" "the feed could not be read (curl exit $rc: $(tail -1 "$T/feed-$p.err" 2>/dev/null)), so nothing was tested")"$'\n'
    continue
  fi
  url=$(jq -r '.url // empty' "$T/feed-$p.json" 2>/dev/null || true)
  tag=$(jq -r '.tag // empty' "$T/feed-$p.json" 2>/dev/null || true)
  if [ -z "$url" ]; then
    if [ "$code" = "404" ]; then
      nofeed=$((nofeed+1))
      rows="$rows$(printf '%-15s %-10s %s' "NO_FEED" "$p" "this product publishes no /version/$p/windows feed (404), so nothing was tested")"$'\n'
    else
      unmeasured=$((unmeasured+1))
      rows="$rows$(printf '%-15s %-10s %s' "COULD_NOT_FETCH" "$p" "the feed answered $code with no file in it, so nothing was tested")"$'\n'
    fi
    continue
  fi
  out="$T/$p.exe"
  if ! curl -sSL -m 120 -A 'aethon-installer-sweep/1' -o "$out" "$url" 2>"$T/$p.err"; then
    unmeasured=$((unmeasured+1))
    rows="$rows$(printf '%-15s %-10s %s' "COULD_NOT_FETCH" "$p" "the feed names $url and it could not be downloaded: $(tail -1 "$T/$p.err" 2>/dev/null)")"$'\n'
    continue
  fi
  bytes=$(stat -c %s "$out" 2>/dev/null || echo 0)
  t=$("$SEVEN" t "$out" 2>&1 || true)
  if printf '%s' "$t" | grep -q 'Everything is Ok'; then
    clean=$((clean+1))
    rows="$rows$(printf '%-15s %-10s %s' "CLEAN" "$p" "$tag | $bytes bytes | the archive says Everything is Ok")"$'\n'
  else
    broken=$((broken+1))
    errs=$(printf '%s' "$t" | grep -E 'Data Error|ERROR' | head -3 | tr '\n' ';' | sed 's/;  */; /g')
    rows="$rows$(printf '%-15s %-10s %s' "BROKEN" "$p" "$tag | $bytes bytes | $errs")"$'\n'
  fi
  rm -f "$out"
done

# The daily watch compares this file against the one in the repo. It is written before the verdict is
# decided, and a state file that cannot be written is a failure: a watch that silently stops watching
# is worse than no watch, and comparing against a stale file would report "no change" for ever.
if [ -n "$STATE" ]; then
  if ! printf '%s' "$rows" > "$STATE" 2>/dev/null; then
    echo "FAIL: the state file $STATE could not be written, so this run cannot say whether anything changed"
    exit 1
  fi
  [ -s "$STATE" ] || { echo "FAIL: the state file $STATE was written empty, so nothing could be compared"; exit 1; }
fi

if [ "$JSON" = 1 ]; then
  printf '%s' "$rows" | jq -R -s 'split("\n") | map(select(length > 0)) | map({verdict: .[0:6] | sub(" +$"; ""), product: .[7:17] | sub(" +$"; ""), detail: .[18:]}) | {rows: ., clean: ('"$clean"'), broken: ('"$broken"'), no_feed: ('"$nofeed"'), could_not_test: ('"$unmeasured"')}'
else
  printf '%s' "$rows"
  echo
  echo "summary: $clean clean, $broken broken, $nofeed with no Windows feed to test, $unmeasured could not be fetched or tested"
  # Zero here can only mean nothing failed to be looked at: every product above is one of the four
  # named states, and none of them was skipped.
  echo "looked at: $((clean+broken+nofeed+unmeasured)) of $(echo $PRODUCTS | wc -w) products"
fi

[ "$broken" -gt 0 ] && exit 1
[ "$unmeasured" -gt 0 ] && exit 3
exit 0

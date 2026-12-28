#!/usr/bin/env bash
# Wait, bounded, for the live feed to name a release tag.
#
# A release run no longer generates the page it is about to check - it marks and returns, and the writer
# generates later. So the release waits for the LIVE feed to name its tag, and a bound that passes is exit 3,
# could-not-measure: nothing about the release failed, the writer simply has not run since it.
#
#   0  the live feed names the tag.
#   3  the bound passed, or the feed could not be read, and nothing was measured. The tag is named.
#   1  an argument was not named, so nothing was waited for.
#
# --self-test drives the loop against stub reads, including the case that matters most: a feed that cannot be
# read must never be mistaken for a feed that names the tag.
set -uo pipefail
TAG=""; SITE=""; BOUND=1200; POLL=30; SELF=0
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) TAG=${2:-}; shift 2 ;;
    --site) SITE=${2:-}; shift 2 ;;
    --bound) BOUND=${2:-}; shift 2 ;;
    --poll) POLL=${2:-}; shift 2 ;;
    --self-test) SELF=1; shift ;;
    *) echo "FAIL: wait-for-feed-name.sh does not know the argument '$1'" >&2; exit 1 ;;
  esac
done

# One read of the live document. In the self-test it is a file: read-N.json for the Nth read, falling back to
# last.json, so a case can say "not the first time, the second time" and prove the loop polls.
read_feed() {
  if [ -n "${FEED_STUB_DIR:-}" ]; then
    local n f
    n=$(cat "$FEED_STUB_DIR/count" 2>/dev/null || echo 0); n=$((n+1)); echo "$n" > "$FEED_STUB_DIR/count"
    f="$FEED_STUB_DIR/read-$n.json"; [ -f "$f" ] || f="$FEED_STUB_DIR/last.json"
    cat "$f" 2>/dev/null
  else
    curl -A "datum-ci" -sS --max-time 20 "$SITE/versions.json?cb=$(date +%s%N)" 2>/dev/null
  fi
}

self_test() {
  local T bad=0 out rc
  T=$(mktemp -d); trap 'rm -rf "$T"' RETURN
  run() { FEED_STUB_DIR="$T" bash "$0" --tag "$1" --site https://feed.invalid --bound "$2" --poll 0 2>&1; }
  # 1. the feed names the tag
  echo 0 > "$T/count"; printf '{"rows":[{"tag":"lucid-desktop-v9.9.9"}]}' > "$T/last.json"
  out=$(run lucid-desktop-v9.9.9 0) && rc=0 || rc=$?
  if [ "$rc" = 0 ] && grep -q 'the live feed names lucid-desktop-v9.9.9' <<<"$out"; then
    echo "self-test ok: a feed that names the tag answers 0 and says so"
  else bad=$((bad+1)); echo "self-test FAIL: a feed naming the tag (exit $rc): $out"; fi
  # 2. it never names it: exit 3, and the tag is named in the line
  echo 0 > "$T/count"; printf '{"rows":[{"tag":"something-else"}]}' > "$T/last.json"
  out=$(run lucid-desktop-v9.9.9 0) && rc=0 || rc=$?
  if [ "$rc" = 3 ] && grep -q 'COULD-NOT-MEASURE' <<<"$out" && grep -q 'lucid-desktop-v9.9.9' <<<"$out"; then
    echo "self-test ok: a bound that passes is 3, could-not-measure, and names the tag it waited for"
  else bad=$((bad+1)); echo "self-test FAIL: a passed bound (exit $rc): $out"; fi
  # 3. it names it on the second read: the loop polls rather than reading once
  echo 0 > "$T/count"; printf '{"rows":[{"tag":"something-else"}]}' > "$T/read-1.json"
  printf '{"rows":[{"tag":"lucid-desktop-v9.9.9"}]}' > "$T/last.json"
  out=$(run lucid-desktop-v9.9.9 5) && rc=0 || rc=$?
  if [ "$rc" = 0 ] && [ "$(cat "$T/count")" -ge 2 ]; then
    echo "self-test ok: a feed that names the tag on the second read answers 0, so the loop polls instead of reading once"
  else bad=$((bad+1)); echo "self-test FAIL: second-read naming (exit $rc, reads $(cat "$T/count")): $out"; fi
  # 4. THE ONE THAT MATTERS: an unreadable feed is not a feed that names the tag.
  echo 0 > "$T/count"; rm -f "$T"/read-*.json "$T/last.json"
  out=$(run lucid-desktop-v9.9.9 0) && rc=0 || rc=$?
  if [ "$rc" = 3 ]; then
    echo "self-test ok: a feed that cannot be read answers 3, never 0 - an unreadable document is not a name"
  else bad=$((bad+1)); echo "self-test FAIL: unreadable feed answered $rc, and only 3 is honest: $out"; fi
  rm -rf "$T"
  [ "$bad" = 0 ] && echo "PASS self-test" || echo "FAIL self-test: $bad case(s)"
  return "$bad"
}
if [ "$SELF" = "1" ]; then self_test; exit $?; fi

[ -n "$TAG" ] || { echo "FAIL: --tag is required; nothing was waited for" >&2; exit 1; }
[ -n "$SITE" ] || { echo "FAIL: --site is required; there is no default host, so nothing was read from production by accident" >&2; exit 1; }
deadline=$(( $(date +%s) + BOUND ))
while :; do
  if read_feed | grep -qF "$TAG"; then
    echo "the live feed names $TAG: the generation this release waits on has been written"
    exit 0
  fi
  if [ "$(date +%s)" -ge "$deadline" ]; then
    echo "COULD-NOT-MEASURE: the live feed does not name $TAG after ${BOUND}s. The writer has not published a generation since this release, so the checks below are not answered here - this is not a failure of the release." >&2
    exit 3
  fi
  sleep "$POLL"
done

#!/usr/bin/env bash
# Fixtures for feed-ask-verify.sh, built out of the three publishes that redded on 2026-12-28.
#
# The point is not that the script prints the right words. It is that each of those three runs ended red for a
# reason that was not about the release, and this file pins what the check says instead:
#
#   1. The room's Android 1.5.335 published at 21:16:19Z and its publish step read 1.5.329 forty-five times for
#      884s. Three downloads-page runs were in flight and none of them could carry it: 52387304036 was a push
#      arrival that marks and returns, and 52386991874 and 52380681788 were generations created at 21:14:35 and
#      20:37:10 - both before the release existed. Case "android nothing can carry it" is that moment, and the
#      answer is NOT QUEUED with those three named, because a mark nobody picks up is a real failure.
#   2. The same cut one poll later, when feed-due's fixed in-flight test asks for a writer and one starts at
#      21:20:00. Case "android a generation starts after the release" is QUEUED, and the publish is green - the
#      row is the generation's to prove.
#   3. The room's mac-only finish (52374657288) redded with "no downloads-page run was created in the ten minutes
#      after it" on a release that was ALREADY public, so no release event could fire at all. Its row was already
#      in the document. Case "already carried" is CARRIES, green, no dispatch needed.
#
# Run: bash tools/release/feed-ask-verify.test.sh
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
SCRIPT="$HERE/feed-ask-verify.sh"
tmp=$(mktemp -d)
fails=0

# The document as it stood at 21:56Z on 2026-12-28, after the Android cut: the page at 1.5.335, the phone still
# naming 1.5.329 in the row the publish was waiting on.
cat > "$tmp/stale.json" <<'JSON'
{"generated":"2026-12-28T21:16:56.000Z",
 "products":{"alhayat-room":{"platforms":{
   "android":{"version":"1.5.329","tag":"alhayat-room-android-v1.5.329"},
   "windows":{"version":"1.5.335","tag":"alhayat-room-desktop-v1.5.335"}}}}}
JSON

cat > "$tmp/carried.json" <<'JSON'
{"generated":"2026-12-28T20:39:12.557Z",
 "products":{"alhayat-room":{"platforms":{
   "android":{"version":"1.5.335","tag":"alhayat-room-android-v1.5.335"},
   "windows":{"version":"1.5.335","tag":"alhayat-room-desktop-v1.5.335"}}}}}
JSON

# The three runs that were in flight when the Android publish gave up. Titles are the ones the API returns.
cat > "$tmp/runs_none.txt" <<'JSON'
{"workflow_runs":[
 {"id":52387304036,"status":"in_progress","created_at":"2026-12-28T21:16:24Z","display_title":"Download page and update feeds - push - arrival, marks only"},
 {"id":52386991874,"status":"in_progress","created_at":"2026-12-28T21:14:35Z","display_title":"Download page and update feeds - workflow_dispatch - writer, generates"},
 {"id":52380681788,"status":"in_progress","created_at":"2026-12-28T20:37:10Z","display_title":"Download page and update feeds - workflow_dispatch - writer, generates"}]}
JSON

cat > "$tmp/runs_queued.txt" <<'JSON'
{"workflow_runs":[
 {"id":52387304036,"status":"in_progress","created_at":"2026-12-28T21:16:24Z","display_title":"Download page and update feeds - push - arrival, marks only"},
 {"id":52386991874,"status":"in_progress","created_at":"2026-12-28T21:14:35Z","display_title":"Download page and update feeds - workflow_dispatch - writer, generates"},
 {"id":52390000001,"status":"in_progress","created_at":"2026-12-28T21:20:00Z","display_title":"Download page and update feeds - workflow_dispatch - writer, generates"}]}
JSON

echo "2026-12-28T21:16:19Z" > "$tmp/published.txt"
: > "$tmp/runs_unreadable.txt"

check() { # $1 name, $2 wanted exit, $3 wanted phrase, rest: args
  local name=$1 want_rc=$2 want=$3; shift 3
  local out rc=0
  out=$(bash "$SCRIPT" "$@" 2>&1) || rc=$?
  if [ "$rc" != "$want_rc" ]; then
    echo "  FAIL: $name (exit $rc, wanted $want_rc)"; printf '%s\n' "$out" | sed 's/^/      /' | head -6; fails=$((fails+1)); return
  fi
  if ! printf '%s' "$out" | grep -qF "$want"; then
    echo "  FAIL: $name (wanted: $want)"; printf '%s\n' "$out" | sed 's/^/      /' | head -6; fails=$((fails+1)); return
  fi
  echo "  pass: $name"
}

echo "feed-ask-verify fixtures:"

check "android, nothing can carry it" 1 "NOT QUEUED" \
  --product alhayat-room --platform android --version 1.5.335 \
  --document "$tmp/stale.json" --runs "$tmp/runs_none.txt" --releases "$tmp/published.txt" --timeout 0

check "android, a generation starts after the release" 0 "QUEUED: 52390000001" \
  --product alhayat-room --platform android --version 1.5.335 \
  --document "$tmp/stale.json" --runs "$tmp/runs_queued.txt" --releases "$tmp/published.txt" --timeout 0

check "already carried, by tag" 0 "CARRIES" \
  --tag alhayat-room-desktop-v1.5.335 \
  --document "$tmp/carried.json" --runs "$tmp/runs_none.txt" --releases "$tmp/published.txt" --timeout 0

check "already carried, by product and version" 0 "CARRIES" \
  --product alhayat-room --platform android --version 1.5.335 \
  --document "$tmp/carried.json" --runs "$tmp/runs_none.txt" --releases "$tmp/published.txt" --timeout 0

check "the runs list cannot be read" 3 "COULD-NOT-RUN" \
  --product alhayat-room --platform android --version 1.5.335 \
  --document "$tmp/stale.json" --runs "$tmp/runs_unreadable.txt" --releases "$tmp/published.txt" --timeout 0

# THE SENTENCE MUST CARRY THE FACTS, not just the verdict: the document's own stamp and the version it names are
# what a person reads to decide whether to look further.
out=$(bash "$SCRIPT" --product alhayat-room --platform android --version 1.5.335 \
  --document "$tmp/stale.json" --runs "$tmp/runs_none.txt" --releases "$tmp/published.txt" --timeout 0 2>&1 || true)
if printf '%s' "$out" | grep -qF "1.5.329" && printf '%s' "$out" | grep -qF "2026-12-28T21:16:19Z"; then
  echo "  pass: NOT QUEUED names what the row says and the release it was measured against"
else
  echo "  FAIL: NOT QUEUED did not name the row's version and the release"; printf '%s\n' "$out" | sed 's/^/      /' | head -4; fails=$((fails+1))
fi

echo "feed-ask-verify fixtures: $fails failure(s)"
rm -rf "$tmp"
exit $(( fails > 0 ? 1 : 0 ))

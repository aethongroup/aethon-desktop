#!/usr/bin/env bash
# A script that fetches /latest must say who it is.
#
# Why: on 2026-12-21 the 10:00-11:00Z hour on aethon-dl.aethongroup.workers.dev carried 27,323 requests, and
# 20,605 of them arrived as the bare User-Agent "node" - 300 distinct /latest/<product>/<os> paths, 6 to 349
# requests each, none of it a person. On a 100,000-a-day Worker ceiling that hour is a fifth of the day spent
# by something nobody could name from the traffic. A fetch that sets no User-Agent is unattributable by
# construction; naming it costs one header and makes the next hour's analytics an answer instead of a search.
#
# The rule: every script under tools/ that reads a door route (/latest, /dl, /gh) over the network sets a
# User-Agent. Widened on 2026-12-22: it covered /latest only, and the 91,472 unattributable requests that day
# were walks of all three. A guard that names one of three doors leaves the other two in the dark. Tests are
# not covered - they fetch local stubs - and neither is a script that only reads the feed.
set -uo pipefail
cd "$(dirname "$0")/.." && cd ..
PASS=0; FAIL=0
ok()  { echo "PASS: $*"; PASS=$((PASS+1)); }
bad() { echo "FAIL: $*"; FAIL=$((FAIL+1)); }

# Only the files that MAKE a read: a script that merely names /latest in a comment has nothing to attribute.
mapfile -t FILES < <(grep -rlE --include=*.mjs --include=*.js --include=*.py "/latest/|/dl/|/gh/" tools/ 2>/dev/null | sort)
[ "${#FILES[@]}" -gt 0 ] || { echo "FAIL: no files mention /latest, so this test is looking at nothing"; exit 1; }

# One exclusion, by name and with a reason: patch-site-worker.py carries a Worker's source in a string, so
# the fetch it "contains" runs in Cloudflare, not from this script. A test that counted it would demand a
# User-Agent on a string literal.
EXCLUDE="tools/release/sentrix-site/patch-site-worker.py"
for f in "${FILES[@]}"; do
  [ "$f" = "$EXCLUDE" ] && continue
  # Does it make a network read at all?
  grep -qE "fetch\(|urlopen|requests\.(get|head)\(" "$f" || continue
  if grep -qiE "user-agent|useragent" "$f"; then
    ok "$f names itself"
  else
    bad "$f fetches over the network and mentions /latest, and sets no User-Agent"
  fi
done

echo "---- $PASS passed, $FAIL failed"
[ "$FAIL" = 0 ]

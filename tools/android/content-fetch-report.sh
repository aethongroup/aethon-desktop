#!/usr/bin/env bash
# What the device answered about the course, said in one line, with planted cases that prove it can say each of them.
#
# The job this serves exists to answer one question: is the door's card about a missing file, a server that answered
# with the page, or a request that never left the device? Run 52023433411 answered it - "AlHayatContent: loaded
# subjects=6 (http://127.0.0.1:8731/:97565)" - and that line was read by a grep in a workflow, which is a check with
# no failing side: a log with none of the page's lines and a log with all of them were the same to it.
#
#   bash tools/android/content-fetch-report.sh --logcat out/logcat.txt [--net out/device-network.txt]
#   bash tools/android/content-fetch-report.sh --selftest
set -uo pipefail

verdict() {
  local log="$1"
  if [ ! -f "$log" ]; then echo "COULD-NOT-RUN: there is no logcat at $log, so the page said nothing this script could read"; return 3; fi
  if grep -q 'AlHayatContent: loaded subjects=' "$log"; then
    echo "LOADED: $(grep -o 'AlHayatContent: loaded subjects=[0-9]*' "$log" | tail -1) - the course arrived from inside the app"
    return 0
  fi
  if grep -q 'AlHayatContent: failed status=' "$log"; then
    echo "FAILED: $(grep -o 'AlHayatContent: failed status=[^)]*' "$log" | tail -1) - the request was made and this is what came back"
    return 0
  fi
  if grep -q 'AlHayatContent: failed to reach' "$log"; then
    echo "UNREACHABLE: $(grep -o 'AlHayatContent: failed to reach[^)]*' "$log" | tail -1) - the request never left the device"
    return 0
  fi
  echo "NOTHING SAID: the log carries none of the page's content lines, so this run measured nothing about the course"
  return 3
}

if [ "${1:-}" = "--selftest" ]; then
  TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
  printf 'AlHayatContent: loaded subjects=6 (http://127.0.0.1:8731/:97565)\n' > "$TMP/loaded.txt"
  printf 'AlHayatContent: failed status=404 type=text/html len=?\n' > "$TMP/failed.txt"
  printf 'AlHayatContent: failed to reach content.js net::ERR_NAME_NOT_RESOLVED\n' > "$TMP/unreachable.txt"
  printf 'nothing about content here\n' > "$TMP/silent.txt"
  cases=0; bad=0
  t() { cases=$((cases+1)); local want="$1" file="$2" name="$3"; local got; got=$(verdict "$file" | cut -d: -f1); if [ "$got" = "$want" ]; then echo "ok   selftest: $name -> $got"; else bad=$((bad+1)); echo "FAIL selftest: $name -> wanted $want, got $got"; fi; }
  t LOADED      "$TMP/loaded.txt"      "a course that arrived"
  t FAILED      "$TMP/failed.txt"      "a server that answered with a status"
  t UNREACHABLE "$TMP/unreachable.txt" "a request that never left"
  t "NOTHING SAID" "$TMP/silent.txt"   "a log with none of the page's lines"
  t "COULD-NOT-RUN" "$TMP/missing.txt" "a log that is not there"
  echo "CASES RUN: $cases"
  if [ "$bad" -gt 0 ]; then echo "FAIL: content-fetch self-test: $bad of $cases cases did not behave"; exit 1; fi
  echo "PASS: content-fetch self-test"
  exit 0
fi

LOG=""; NET=""
while [ $# -gt 0 ]; do case "$1" in --logcat) LOG="$2"; shift 2;; --net) NET="$2"; shift 2;; *) shift;; esac; done
[ -n "$LOG" ] || { echo "COULD-NOT-RUN: no --logcat given, so there was nothing to read"; exit 3; }
verdict "$LOG"; rc=$?
if [ -n "$NET" ] && [ -f "$NET" ]; then
  echo "--- what the device itself answered:"
  sed 's/^/    /' "$NET"
fi
exit $rc

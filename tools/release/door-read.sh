#!/usr/bin/env bash
# Does the door serve the bytes this run published?
#
# A pointer is a promise about a file. This asks the promise's own URL and compares what comes back
# with the digest the release carries. It is a separate script, not four lines in a workflow, because
# it has three outcomes that must not be confused (tools/release/door-read.test.sh proves each):
#   0  the door answered with exactly these bytes
#   1  the door answered with other bytes, or with nothing, after its attempts
#   3  the door could not be asked at all (no curl, no digest given) - COULD-NOT-RUN, not a red
#
# Usage: door-read.sh <url> <sha256> [attempts] [sleep-seconds]
set -uo pipefail
URL=${1-}
WANT=${2-}
[ -n "$URL" ] || { echo "COULD-NOT-RUN: no URL was given, so the door was not asked"; exit 3; }
TRIES=${3:-1}
NAP=${4:-5}

case "$WANT" in
  ''|*[!0-9a-f]*) echo "COULD-NOT-RUN: no usable sha256 was given ('$WANT'), so the door was not asked"; exit 3 ;;
esac
case "$WANT" in
  ????????????????????????????????????????????????????????????????) ;;
  *) echo "COULD-NOT-RUN: '$WANT' is not a sha256, so the door was not asked"; exit 3 ;;
esac
command -v curl >/dev/null 2>&1 || { echo "COULD-NOT-RUN: curl is not on this machine, so the door was not asked"; exit 3; }

i=0
while :; do
  i=$((i+1))
  OUT=$(mktemp)
  CODE=$(curl -sSL --max-time 60 -w '%{http_code}' -o "$OUT" "$URL" 2>/dev/null) || CODE=000
  GOT=$(sha256sum "$OUT" | cut -d' ' -f1)
  BYTES=$(wc -c < "$OUT" | tr -d ' ')
  rm -f "$OUT"
  if [ "$CODE" = "200" ] && [ "$GOT" = "$WANT" ]; then
    echo "the door serves these bytes: $URL ($BYTES bytes, sha256 $GOT)"
    exit 0
  fi
  if [ "$i" -ge "$TRIES" ]; then
    case "$CODE" in
      000) echo "FAIL: the door could not be reached at $URL after $i attempt(s) - not a statement about the asset" ;;
      404) echo "FAIL: the door answered 404 at $URL after $i attempt(s): the release it names is not published, or carries no such asset" ;;
      200) echo "FAIL: the door answered 200 at $URL but served $BYTES bytes with sha256 $GOT, and this run measured $WANT" ;;
      *)   echo "FAIL: the door answered HTTP $CODE at $URL after $i attempt(s)" ;;
    esac
    exit 1
  fi
  sleep "$NAP"
done

#!/usr/bin/env bash
# Whether a publish may continue when its release tag already exists: same bytes -> continue, anything else -> refuse.
#
# Measured 2026-12-29 in ident-android runs 52436349249 and 52438333927: the store release published at 02:57:29Z,
# the run then failed on a later check, and the re-dispatch could not get past the store step - "REFUSED: release
# tag ident-android-store-v2.2.100 already exists" - so the channel build behind it never ran. A cut that
# half-succeeded could not be resumed without spending a new version number.
#
# The rule that a published tag never gains or swaps assets is not weakened: identical bytes are already published,
# so there is nothing to publish; different bytes are a refusal exactly as before. Unknown on either side is a
# refusal, because "I could not read the digest" must never be read as "the bytes are the same".
#
# Usage: publish-idempotent-decision.sh <published-digest> <this-run-digest>
# Exit: 0 continue (same bytes), 1 refuse (different bytes or an unreadable digest), 2 usage.
set -uo pipefail

decide() {
  local have="$1" want="$2"
  # Accept the "sha256:" prefix the API uses and a bare hex digest alike.
  have="${have#sha256:}"; want="${want#sha256:}"
  if [ -z "$have" ] || [ -z "$want" ]; then
    echo "refuse: one side carries no digest (published='${have}', this run='${want}'), and an unreadable digest is not a match"
    return 1
  fi
  if [ "$have" = "$want" ]; then
    echo "continue: the published asset already carries these exact bytes (${want:0:12})"
    return 0
  fi
  echo "refuse: the published asset carries ${have:0:12} and this run built ${want:0:12}, so publishing would swap bytes under a tag that is already public"
  return 1
}

if [ "${1:-}" = "--self-test" ]; then
  bad=0
  arm() { # $1 name, $2 have, $3 want, $4 expected exit
    out=$(decide "$2" "$3"); rc=$?
    if [ "$rc" = "$4" ]; then echo "ok   $1 -> $out"; else echo "FAIL $1 -> exit $rc (expected $4): $out"; bad=$((bad+1)); fi
  }
  A=aa11bb22cc33dd44ee55ff6600112233445566778899aabbccddeeff00112233
  B=ff11bb22cc33dd44ee55ff6600112233445566778899aabbccddeeff00112233
  arm 'same bytes continue' "$A" "$A" 0
  arm 'the API prefix is not a difference' "sha256:$A" "$A" 0
  arm 'different bytes refuse' "$A" "$B" 1
  arm 'no published digest refuses' "" "$A" 1
  arm 'no digest from this run refuses' "$A" "" 1
  if [ "$bad" = 0 ]; then echo "self-test: both arms behave - identical bytes continue, different or unreadable bytes refuse"; exit 0; fi
  echo "self-test: FAILED on $bad case(s)"; exit 1
fi

if [ $# -ne 2 ]; then echo "usage: publish-idempotent-decision.sh <published-digest> <this-run-digest> | --self-test" >&2; exit 2; fi
decide "$1" "$2"

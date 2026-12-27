#!/bin/bash
# wait-for-commit.sh <owner/repo> <sha> [tries] [seconds]
#
# WAIT UNTIL A RUNNER COULD ACTUALLY CLONE THIS COMMIT, BY ASKING THE SERVER THE SAME QUESTION A RUNNER ASKS.
#
# Run 52080804329 (27 Dec) dispatched a payload about ten seconds after its cut was pushed, and the job died at checkout:
#
#   fatal: remote error: upload-pack: not our ref 222c56ff8fba7c012cd7c0a1b65637baacc6e93f
#
# Nothing was spent and nothing was published; the cost was the run. The fix is not a longer sleep in someone's head.
#
# The first version of this file asked the commits API instead, and that was the wrong oracle twice over: the API answered
# 422 "No commit found" for 222c56ff8 for minutes after the object was already present - it is the parent of the tip the
# remote serves, which could not be true if the object were missing - while `git ls-remote` answered about the ref and not
# about the object. A wait that can be wrong in both directions is not a wait. So this performs the same shallow fetch a
# checkout performs, against the same server, and returns only when that fetch succeeds:
#   0  the fetch succeeded, so a runner can clone this commit now
#   3  COULD-NOT-RUN: it never succeeded inside the window, and a dispatch after this would be a guess
#   2  refused: the argument is not a 40-character sha
# The token travels in an http.extraheader, never in the remote URL, so it cannot be read out of the repository's config.
set -u
REPO="${1:?owner/repo}"; SHA="${2:?commit sha}"
TRIES="${3:-20}"; SLEEP="${4:-3}"
case "$SHA" in
  [0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]*) ;;
  *) echo "REFUSED: '$SHA' is not a 40-character commit sha, so there is nothing to wait for"; exit 2 ;;
esac
TOKEN="${GITHUB_TOKEN:-${GH_TOKEN:-}}"
[ -n "$TOKEN" ] || { echo "COULD-NOT-RUN: no GITHUB_TOKEN or GH_TOKEN, so whether $SHA can be fetched was not asked"; exit 3; }
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
git init -q "$WORK"
n=0
while [ "$n" -lt "$TRIES" ]; do
  n=$((n + 1))
  # GitHub's git endpoint takes basic auth for a token, not a bearer header: the same pair actions/checkout writes.
  BASIC="$(printf 'x-access-token:%s' "$TOKEN" | base64 | tr -d '\n')"
  if git -C "$WORK" -c http.extraheader="AUTHORIZATION: basic $BASIC" fetch -q --depth=1 --no-tags \
       "https://github.com/$REPO.git" "$SHA" 2>"$WORK/err"; then
    echo "fetchable: a shallow fetch of $SHA from $REPO succeeded (attempt $n of $TRIES)"
    exit 0
  fi
  echo "not yet: $REPO would not hand out $SHA (attempt $n of $TRIES): $(head -2 "$WORK/err" | tr '\n' ' ')"
  case "$(cat "$WORK/err")" in
    *"Authentication failed"*|*"could not read Username"*|*"403"*)
      echo "COULD-NOT-RUN: $REPO refused the credentials, and waiting will not change that"
      exit 3 ;;
  esac
  sleep "$SLEEP"
done
echo "COULD-NOT-RUN: $SHA could not be fetched from $REPO after $TRIES attempts - not dispatching into a commit a runner cannot clone"
exit 3

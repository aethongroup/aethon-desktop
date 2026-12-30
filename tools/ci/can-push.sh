#!/usr/bin/env bash
# Can this token write this repository? Ask before you cut the patch, not at the push.
#
# Measured 2026-12-30: a lane applied three patches to aethongroup/overdrive, verified them,
# committed them - and the push answered "remote: Permission to aethongroup/overdrive.git
# denied to aethongroup", HTTP 403, twice. The commits were correct and they could not land.
#
# The API is not the instrument here, and that is the point of this script. `GET /repos/{o}/{r}`
# answers `.permissions.push: true` for that token, because that field reports the ACCOUNT's role
# on the repository and not what the token itself was granted. A fine-grained token can carry
# Contents: read while its account is an admin, and the API will happily say push: true.
#
# `git push --dry-run` is the instrument: it contacts the remote, authenticates, and reports the
# refusal - and it writes nothing. Two seconds, no branch created, no object uploaded.
#
#   tools/ci/can-push.sh aethongroup/overdrive
#   tools/ci/can-push.sh aethongroup/aethon-desktop
#
# Exit 0 can write, 1 cannot, 3 could not tell (no git, no network, no token).
set -uo pipefail

REPO="${1:-}"
[ -n "$REPO" ] || { echo "usage: can-push.sh <owner/repo> [ref]"; exit 2; }
REF="${2:-main}"

TOKEN_FILE="${TOKEN_FILE:-$HOME/.vault/github-token-instinct-land-lane-dcdcf7/password}"
if [ -r "$TOKEN_FILE" ]; then
  TOKEN="$(cat "$TOKEN_FILE")"
else
  TOKEN="${GITHUB_TOKEN:-${GH_TOKEN:-}}"
fi
[ -n "$TOKEN" ] || { echo "COULD-NOT-RUN: no token in $TOKEN_FILE and none in the environment, so whether this token can write $REPO was not measured"; exit 3; }

# The remote is named by the token, never written to a config, so nothing here can leave a
# credential behind in a clone.
URL="https://x-access-token:${TOKEN}@github.com/${REPO}.git"

OUT="$(git ls-remote "$URL" "refs/heads/$REF" 2>&1)" || {
  echo "COULD-NOT-RUN: ${REPO} could not be read at all, so push permission was not measured: $(printf '%s' "$OUT" | tail -1)"
  exit 3
}

# A dry-run push of the ref that is already there: the remote authenticates the write, compares,
# and answers "Everything up-to-date" - or refuses. Nothing is created and nothing is uploaded.
OUT="$(git push --dry-run "$URL" "HEAD:refs/heads/$REF" 2>&1)"
case "$OUT" in
  *"denied"*|*"403"*|*"Permission to"*)
    echo "CANNOT WRITE $REPO: the token is refused (measured with git push --dry-run, nothing written)."
    printf '%s\n' "$OUT" | tail -2
    echo "The API may still say permissions.push: true - that field is the account's role, not the token's grant."
    exit 1 ;;
  *"Everything up-to-date"*|*"->"*)
    echo "CAN WRITE $REPO: the remote accepted the write path for refs/heads/$REF (dry run, nothing written)."
    exit 0 ;;
  *)
    echo "COULD-NOT-RUN: git answered something this script does not classify, so push permission was not measured:"
    printf '%s\n' "$OUT" | tail -3
    exit 3 ;;
esac

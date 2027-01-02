#!/usr/bin/env bash
# THE COMMIT A RELEASE IS CUT FROM: TAKEN ONCE, AND PROVED FETCHABLE BEFORE ANYTHING IS SENT.
#
# Measured 2027-01-01 in prism-web-deploy run 53183888697. The promote job checked out 2a2242b3, deployed those
# bytes, and then dispatched prism-web-release at cd8aea34 - the DEPLOYMENT RECORD commit, made minutes earlier by
# tools/ci/commit-record.sh, which pushes to refs/records/<surface> and not to a branch. The release's own checkout
# could not fetch it and answered 422, so the site went live with no file behind it.
#
# Two things were wrong and both are answered here:
#   1. the value was read with `git rev-parse HEAD` at the moment of the dispatch, hundreds of lines after the
#      record commit, so it named whatever HEAD had become. It is taken ONCE, at the top, from the environment a
#      workflow sets for the commit it checked out, and only from HEAD when nothing set it - and the caller passes
#      this value down rather than re-reading it.
#   2. the guard asked the clone (`git cat-file -e`), and a locally-made commit always passes that. The release
#      asks the REPOSITORY whether it can hand the commit back, so this asks the repository the same question with
#      the same fetch, and refuses before anything is dispatched.
#
# It prints the commit on stdout and nothing else, so a caller can do SC="$(bash tools/release/dispatch-sha.sh)".
set -uo pipefail
SC="${GITHUB_SHA:-}"
if [ -z "$SC" ]; then
  SC="$(git rev-parse HEAD 2>/dev/null || true)"
  [ -n "$SC" ] || { echo "FAIL: nothing named the commit this deploy is of - no GITHUB_SHA and no HEAD - so a release cut from it would have no tree" >&2; exit 1; }
  echo "note: GITHUB_SHA is not set, so this took HEAD ($SC); a workflow sets it to the commit the job checked out" >&2
fi
# THE RELEASE'S OWN QUESTION, ASKED HERE FIRST, OF THE SAME PARTY THE RELEASE WILL ASK. The release checks the
# tree out through the API and answers 422 for a commit the repository does not have - so this asks the API the
# same question, and refuses before anything is dispatched. Two things this is not: it is not `git cat-file -e`,
# which passes for any commit made in this clone, and it is not `git fetch origin <sha>`, which hands back a
# commit that sits on refs/records/<surface> even though the release's checkout cannot use it.
REPO="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"
if ! gh api "repos/$REPO/commits/$SC" --jq .sha >/dev/null 2>&1; then
  echo "FAIL: the repository has no commit $SC, so prism-web-release could not check out the tree this deploy is of. Nothing was dispatched. (This is what a record commit looks like: it is made in this clone by tools/ci/commit-record.sh and lives on refs/records/<surface>, not on a branch, so the commit that deployed the bytes is not the commit HEAD happens to be.)" >&2
  exit 1
fi
printf '%s\n' "$SC"

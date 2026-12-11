#!/usr/bin/env bash
# Ask for a router deploy, unless one for this commit is already in flight.
#
# Why this exists. dl-worker-deploy.yml regenerates the router's static /latest rules from the release feed,
# and five places dispatch it: a CORTEX desktop publish, a LUCID web deploy, a PRISM desktop build, a PRISM
# web release, and feed-on-release.yml when the feed moves. They all ask for the same regeneration, from the
# same feed, for the same commit - so on a push to main that several lanes react to, the same commit is
# dispatched several times. Measured on 2026-12-11 between 08:52Z and 09:08Z: fourteen runs carrying six
# distinct SHAs, one of them dispatched four times in 37 seconds. Each duplicate queues behind the shared
# `dl-worker-aethon-dl` concurrency group and cancels the run already waiting there, so the duplicates do not
# make the deploy faster, they make it lose runs.
#
# The rule: ask once per commit. A run of dl-worker-deploy.yml for the same SHA that is queued or running
# already covers this caller, because the deploy reads the tree and the feed at its own run time, which is
# after this caller published.
#
# A read that fails asks anyway. Not asking could leave a /latest route pointing at the previous build, and
# that is worse than one extra deploy: the direction of the failure is chosen, not fallen into.
#
# usage: ask-router-deploy.sh [sha]        (default: $GITHUB_SHA, then the local HEAD)
# exit:  0 asked, or a deploy was already in flight; 1 the dispatch itself was refused.
set -uo pipefail

REPO="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"
SHA="${1:-${GITHUB_SHA:-}}"
if [ -z "$SHA" ]; then
  SHA=$(git rev-parse HEAD 2>/dev/null || true)
fi
if [ -z "$SHA" ]; then
  echo "COULD-NOT-RUN: no commit to ask about (no argument, no GITHUB_SHA, no git HEAD), so the router deploy was not asked for"
  exit 1
fi

WORKFLOW="dl-worker-deploy.yml"

# gh resolves the repository from the working tree when it has none, and fails before it asks anything.
state=$(gh run list --repo "$REPO" --workflow "$WORKFLOW" --limit 20 \
          --json headSha,status --jq "[.[] | select(.headSha == \"$SHA\") | select(.status == \"queued\" or .status == \"in_progress\" or .status == \"pending\" or .status == \"requested\" or .status == \"waiting\")] | length" 2>/tmp/ask-router-deploy.err)
if [ $? -ne 0 ] || ! printf '%s' "$state" | grep -Eq '^[0-9]+$'; then
  echo "note: the run list could not be read ($(tr '\n' ' ' < /tmp/ask-router-deploy.err | cut -c1-160)), so this asks for the deploy rather than risk leaving a route stale"
  state=0
fi

if [ "$state" -gt 0 ]; then
  echo "a router deploy for ${SHA:0:9} is already queued or running, so this does not ask for another"
  exit 0
fi

if gh workflow run "$WORKFLOW" --repo "$REPO" --ref main; then
  echo "asked for the router deploy at ${SHA:0:9}"
  exit 0
fi
echo "FAIL: the router deploy could not be dispatched, so the static /latest rules will not be regenerated from this release"
exit 1

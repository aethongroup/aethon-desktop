#!/usr/bin/env bash
# Ask the download feed to rebuild, now that a release is public.
#
# The feed rebuilds on `release: published` and daily at 03:37 UTC. But GitHub does not create a
# workflow run for an event a workflow raised with the default GITHUB_TOKEN, so our own releases
# never fire that trigger - the feed kept serving the previous version while every status in
# between was green. On 2026-12-09 that cost three agents a night: a pin table, a generator and a
# worker were each blamed in turn, and the answer was that nothing had told the rebuild to run.
#
# So the publish path asks explicitly. It fails loudly: a release that flips public and then
# cannot ask for the rebuild must say so in the run rather than exit green and leave the feed a
# version behind. The daily cron stays as the backstop.
set -euo pipefail
: "${GH_TOKEN:?ask-feed-rebuild.sh needs GH_TOKEN}"
: "${GITHUB_REPOSITORY:?ask-feed-rebuild.sh needs GITHUB_REPOSITORY}"
if ! out=$(gh workflow run downloads-page.yml --repo "$GITHUB_REPOSITORY" 2>&1); then
  echo "FAIL: the release is public but the download feed rebuild could not be dispatched."
  echo "      The feed stays a version behind until the 03:37 UTC cron or a manual dispatch."
  echo "      gh said: $out"
  exit 1
fi
echo "download feed rebuild dispatched${out:+: $out}"

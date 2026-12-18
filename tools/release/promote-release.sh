#!/usr/bin/env bash
# Publish a draft release - and refuse if publishing it would move the product backwards.
#
# Every lane that flips a release public should call this instead of `gh release edit --draft=false`. The guard
# is not advice: on 2026-12-18 cortex-desktop v5.87.3 was published four days after v5.87.4, nothing refused it,
# and the downloads gate then refused the deploy that followed - a live feed stalled for a product that had done
# nothing wrong. A guard that exists but is not called is the same as no guard.
#
# Usage: promote-release.sh <tag> [--repo OWNER/NAME]
#   exit 0  the release is now public
#   exit 1  refused: the tag is older than the newest published release of its product (nothing was changed)
#   exit 2  could not measure: the release list could not be read (nothing was changed)
set -euo pipefail
TAG="${1:?usage: promote-release.sh <tag> [--repo OWNER/NAME]}"
REPO="${3:-${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}}"
[ "${2:-}" = "--repo" ] && REPO="${3:?--repo needs OWNER/NAME}"
EXTRA=()
for a in "$@"; do case "$a" in --draft=false) ;; --repo) ;; *) EXTRA+=("$a") ;; esac; done
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
node "$HERE/assert-version-forward.mjs" "$TAG" --repo "$REPO"
rc=$?
if [ "$rc" -ne 0 ]; then
  echo "REFUSED: $TAG was not made public. The version check above says why."
  exit "$rc"
fi
gh release edit "$TAG" --repo "$REPO" --draft=false "${EXTRA[@]}"
echo "PUBLISHED: $TAG is public"

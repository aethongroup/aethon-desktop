#!/usr/bin/env bash
# Every generated-at-release resource that a checked-in file references must be checked in as a
# placeholder, so the tree compiles on its own - and the release must prove it regenerated it.
#
# Why: almahdy's adaptive icon names three layers and the third, the monochrome layer, was written
# only by gate/mark.sh at release time. So the wrapper compile check, which compiles the tree as
# committed, failed on a resource that genuinely was not there, and every fix for that was worse
# than making the tree buildable: either the check learns about the generator and its network fetch,
# or the check skips the wrapper.
#
# The placeholder is a plain grey silhouette of the mark at the size the generator writes, so it is
# obviously not the real thing and can never be mistaken for it. This script is the other half of
# that bargain: after the generator runs, each file it was supposed to write must DIFFER from the
# committed one. If it does not, the generator did not run and the placeholder would ship.
#
# usage: assert-regenerated.sh <path> [<path>...]
#        exits 1 and names every file that still matches the committed placeholder.
set -uo pipefail
rc=0
for f in "$@"; do
  if [ ! -f "$f" ]; then
    echo "FAIL: $f does not exist, so nothing regenerated it"
    rc=1
    continue
  fi
  now=$(sha256sum "$f" | cut -d' ' -f1)
  was=$(git show "HEAD:$f" 2>/dev/null | sha256sum | cut -d' ' -f1)
  if [ -z "${was:-}" ] || [ "$was" = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855" ]; then
    echo "NOTE: $f is not in HEAD, so there is no committed placeholder to compare with"
    continue
  fi
  if [ "$now" = "$was" ]; then
    echo "FAIL: $f is still the committed placeholder (sha256 $now), so the generator did not run"
    echo "      and the placeholder would have shipped in the release"
    rc=1
  else
    echo "regenerated: $f"
  fi
done
exit $rc

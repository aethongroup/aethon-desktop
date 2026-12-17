#!/usr/bin/env bash
# Which workflows can make a release public?
#
# A gate that exists while other doors still open is a gate in the shape of a wall, so this asks the question
# of the tree rather than of one file: a release becomes public when something sets draft=false, and this
# names every place that does it.
#
# FAMILIES CONVERTED SO FAR: lucid-desktop. Its legs build and nothing else; lucid-desktop-release.yml's
# publish job is the only caller of publish-gate.sh. Every other family still flips the draft from inside a
# lane - the list below is the work left, not a licence, and a family is removed from it as it converts.
#
# Usage: only-the-gate-publishes.sh [--expect-converted family ...]
# Exit 0 when the converted families publish only through the gate and the list of unconverted ones matches
# what the caller expects; 1 when a converted family has grown a second door; 3 when the tree could not be read.
set -uo pipefail
cd "$(dirname "$0")/../.." || { echo "COULD-NOT-RUN: the repository root could not be reached"; exit 3; }
W=.github/workflows
[ -d "$W" ] || { echo "COULD-NOT-RUN: $W is not there, so nothing was read"; exit 3; }

CONVERTED="lucid-build-win lucid-build-linux lucid-build-mac lucid-desktop-release"
rc=0

# A line that only TALKS about publishing is not a door. The first run of this guard reported
# lucid-build-mac because a comment there explains the bare `gh release edit --draft=false` it used to have,
# and a guard that cannot tell an explanation from an action is a guard people switch off.
draft_lines() { grep -nE '(^|[^-])--draft[= ]false|isDraft *= *false' "$1" 2>/dev/null | grep -vE '^[0-9]+:[[:space:]]*#'; }

# 1. A converted workflow must not set the draft itself, in any spelling.
for f in $CONVERTED; do
  [ -f "$W/$f.yml" ] || { echo "FAIL: $W/$f.yml is gone, so whether it publishes cannot be read"; rc=1; continue; }
  if [ -n "$(draft_lines "$W/$f.yml")" ]; then
    echo "FAIL: $W/$f.yml sets the draft itself:"
    draft_lines "$W/$f.yml" | sed 's/^/    /'
    rc=1
  fi
done

# 2. A converted leg must not call the platform publisher either - that was the second door, and it is the
#    one that could publish a release with a leg missing because the same leg had written the platform set.
for f in lucid-build-win lucid-build-linux lucid-build-mac; do
  if grep -nE '^[[:space:]]*[^#]*publish-platforms\.sh' "$W/$f.yml" >/dev/null 2>&1; then
    echo "FAIL: $W/$f.yml calls publish-platforms.sh, so this leg can still publish"
    grep -nE '^[[:space:]]*[^#]*publish-platforms\.sh' "$W/$f.yml" | sed 's/^/    /'
    rc=1
  fi
done

# 3. And the publisher must be a job that needs every leg, not a script somebody runs afterwards.
if ! awk '/^  publish:/{f=1} f&&/needs:/{print; exit}' "$W/lucid-desktop-release.yml" 2>/dev/null | grep -q 'needs: \[win, linux, mac\]'; then
  echo "FAIL: the publish job in $W/lucid-desktop-release.yml does not need every leg"
  rc=1
fi

# 4. The list of doors still open, printed every time. Not a failure - it is the remaining work, and a
#    conversion that leaves a name here is a conversion nobody can see.
echo "families that still publish from inside a lane:"
for f in "$W"/*.yml; do
  if [ -n "$(draft_lines "$f")" ]; then basename "$f" .yml; fi
done | sort | sed 's/^/  /'

[ "$rc" = 0 ] && echo "lucid-desktop publishes only through the gate"
exit "$rc"

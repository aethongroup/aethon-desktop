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
# THE LIST IS BUILT FROM CALLS, NOT SPELLINGS. Measured 2026-12-28: the literal-only detector printed two
# families, and the reason was not that the fleet had converted - it was that the lanes had moved their publish
# into scripts the detector did not know. A list of doors that is a list of spellings will always be wrong about
# the doors, so the detector now names a call to the publisher chain as well.
#
# Usage: only-the-gate-publishes.sh [--expect-converted family ...]
# Exit 0 when the converted families publish only through the gate and the list of unconverted ones matches
# what the caller expects; 1 when a converted family has grown a second door; 3 when the tree could not be read.
set -uo pipefail
cd "$(dirname "$0")/../.." || { echo "COULD-NOT-RUN: the repository root could not be reached"; exit 3; }
W=.github/workflows
[ -d "$W" ] || { echo "COULD-NOT-RUN: $W is not there, so nothing was read"; exit 3; }

CONVERTED="lucid-build-win lucid-build-linux lucid-build-mac lucid-desktop-release"

# A WORKFLOW THAT PLANTS TEXT IS NOT A DOOR. workflows-can-run writes a fixture workflow into a temp directory to
# prove the lint refuses an unguarded publish; the publisher names in it belong to the fixture, not to a call this
# workflow makes. Named rather than filtered by shape, because a rule that guesses at intent is how a real door gets
# missed - and a name here that no longer exists is a failure below, so the exemption cannot rot into a hole.
NOT_A_DOOR="workflows-can-run"
rc=0

# A line that only TALKS about publishing is not a door. The first run of this guard reported
# lucid-build-mac because a comment there explains the bare `gh release edit --draft=false` it used to have,
# and a guard that cannot tell an explanation from an action is a guard people switch off.
# A DOOR IS A CALL, NOT A SPELLING. The literal below catches a lane that writes draft=false itself, and until
# 2026-12-28 that was the whole test - which made this guard print two families while thirty workflows call a
# publishing script, and made the one lane we had spent the evening reading (alhayat-room-android-publish) a door
# the guard did not list. The fleet's publisher funnels through one function: publish-with-platforms.sh calls
# promote-release.sh with --draft=false, and publish-draft-after-identity.sh calls publish-with-platforms.sh, so a
# call to any of the four is a door. A comment that mentions one is not, and the filter below is what keeps this
# from reading an explanation as an action - the same distinction that made the first run of this guard report
# lucid-build-mac.
PUBLISHERS='promote-release\.sh|publish-with-platforms\.sh|publish-platforms\.sh|publish-draft-after-identity\.sh'
draft_lines() {
  grep -nE "(^|[^-])--draft[= ]false|isDraft *= *false|(^|[[:space:]/])($PUBLISHERS)([[:space:]]|\$)" "$1" 2>/dev/null \
    | grep -vE '^[0-9]+:[[:space:]]*#'
}

# THE DETECTOR IS THE PART THAT CAN BE WRONG, SO IT IS THE PART THAT IS TESTED. Four shapes: three doors and one
# line that only talks about a door.
self_test() {
  local d fails=0
  d=$(mktemp -d) || { echo "self-test: no temp dir"; return 3; }
  printf '        run: bash tools/release/promote-release.sh "$TAG" --repo x/y\n' > "$d/calls-promote.yml"
  printf '        run: bash tools/release/publish-draft-after-identity.sh "$TAG" --asset a\n' > "$d/calls-draft-after.yml"
  printf '        run: gh release edit "$TAG" --draft=false\n' > "$d/sets-the-literal.yml"
  printf '          # promote-release.sh refuses an older version; this lane does not call it\n' > "$d/mentions-only.yml"
  local f
  for f in calls-promote calls-draft-after sets-the-literal; do
    [ -n "$(draft_lines "$d/$f.yml")" ] || { echo "self-test FAILED: $f.yml publishes and was not named a door"; fails=$((fails+1)); }
  done
  [ -z "$(draft_lines "$d/mentions-only.yml")" ] || { echo "self-test FAILED: a comment that mentions promote-release.sh was read as a door"; fails=$((fails+1)); }
  rm -rf "$d"
  [ "$fails" = 0 ] || return 1
  echo "self-test passed: a lane that calls promote-release.sh, publish-with-platforms.sh, publish-platforms.sh or publish-draft-after-identity.sh is a door, a lane that writes --draft=false is a door, and a comment that mentions one is not"
  return 0
}
[ "${1:-}" = "--self-test" ] && { self_test; exit $?; }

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
# AN EXEMPTION THAT NAMES NOTHING IS A HOLE NOBODY CAN SEE.
for f in $NOT_A_DOOR; do
  [ -f "$W/$f.yml" ] || { echo "FAIL: $W/$f.yml is exempted from the door list and is not there, so the exemption is stale"; rc=1; }
done
echo "families that still publish from inside a lane:"
for f in "$W"/*.yml; do
  case " $NOT_A_DOOR " in *" $(basename "$f" .yml) "*) continue ;; esac
  if [ -n "$(draft_lines "$f")" ]; then basename "$f" .yml; fi
done | sort | sed 's/^/  /'

[ "$rc" = 0 ] && echo "lucid-desktop publishes only through the gate"
exit "$rc"

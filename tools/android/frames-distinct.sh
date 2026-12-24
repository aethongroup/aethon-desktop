#!/usr/bin/env bash
# NO TWO FRAMES IN A RUN MAY BE THE SAME PICTURE.
#
# Measured 2026-12-24 on run 51672004068: 3-reference.png and 4-chat.png were both 98,576 bytes and both
# the subjects screen, because the drive looked for a label the build does not have, missed it, and then
# photographed whatever was already on the glass under the next name. The run was red for the missing
# labels, but the pictures would have gone to the owner as "here are the reference and chat screens" if
# the run had been green - a duplicate frame is a claim about a screen nobody looked at.
#
# So the run compares its own frames before it calls them frames. Every file is hashed and printed, two
# files with one hash fail the run naming both, and a missing file is a could-not-run rather than a pass:
# a comparison over the files that happened to exist is not a comparison of the run.
#
# Usage: frames-distinct.sh frames/*.png
set -u
[ "$#" -ge 2 ] || { echo "COULD-NOT-RUN: frames-distinct needs at least two frames to compare, and was given $#"; exit 3; }
declare -A seen
dup=0
for f in "$@"; do
  if [ ! -f "$f" ]; then echo "COULD-NOT-RUN: $f is not a file, so the run's frames were not all compared"; exit 3; fi
  h=$(sha256sum "$f" | cut -d' ' -f1)
  printf '%s  %s\n' "$h" "$(basename "$f")"
  if [ -n "${seen[$h]:-}" ]; then
    echo "FAIL: $(basename "$f") and ${seen[$h]} are the same picture ($h). Two frames under two names is one frame and a claim about a screen nobody looked at."
    dup=1
  else
    seen[$h]="$f"
  fi
done
[ "$dup" = 0 ] || exit 1
echo "PASS: $# frame(s), every one a different picture"

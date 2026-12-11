#!/usr/bin/env bash
# The second strip's environment must reach its command.
#
# Run 48475119096 lost FRAME_LAUNCH_LABEL and FRAME_CAP_ENDED because a comment sat between the env
# assignments and `python3`, which ends the backslash continuation: the assignments ran as separate
# commands and the strip fell back to the old rule, with nothing in the log saying so. Two commands
# that look identical in the source and are not.
#
# This reads the block out of run.sh, runs it against a stub python3 that prints what it received, and
# checks both directions: the block as it stands must deliver the three values, and the broken shape
# must deliver nothing - so the test can fail for the right reason if the block is ever rebuilt wrong.
set -uo pipefail
cd "$(dirname "$0")/../../.." || exit 2
SRC=almahdy-android-src/gate/run.sh
TMP=$(mktemp -d)
printf '#!/bin/sh\necho "LABEL=${FRAME_LAUNCH_LABEL}|CAP=${FRAME_CAP_ENDED}|RELEASE=${SPLASH_RELEASE_MS}"\n' > "$TMP/python3"
chmod +x "$TMP/python3"

# The block ends where the second strip's status is taken, not at SECOND_VERDICT=: that assignment moved
# above set +e when the status started being read from PIPESTATUS instead of defaulted, and this test
# then could not find its block at all - it exited 1 on every run since, unrun by any workflow. The end
# marker is the PIPESTATUS capture, which only the second strip has.
awk '/^set \+e$/{buf=""; grab=1} grab{buf=buf $0 "\n"} /^SECOND_PIPE=/{if(grab){print buf; grab=0}}' "$SRC" > "$TMP/block.sh"
[ -s "$TMP/block.sh" ] || { echo "FAIL: the second strip's block was not found in $SRC"; exit 1; }

# OPENING_DECLARED_DP is set here exactly as the run sets it, and OPENING_MARK_DECLARED_DP is NOT
# pre-set: run 48477225659 died at this line with "OPENING_MARK_DECLARED_DP: unbound variable" because
# the block read the variable it was assigning, and a test that pre-set it could not see that.
OUT=$(SECOND_CAP=1 SECOND_REVEAL=2247 FIRSTFRAME2_MS=137 COVER_FADE2= COVER_GONE2= \
      OPENING_DECLARED_DP=72.3 PATH="$TMP:$PATH" \
      bash -c 'set -uo pipefail; adb() { case "$1" in shell) echo "Physical density: 480";; esac; }
               eval "$(cat '"$TMP"'/block.sh)"' 2>&1)
printf '%s\n' "$OUT" | sed 's/^/  as it stands: /'
if printf '%s' "$OUT" | grep -q "LABEL=the second launch (warm, the first launch already ran)|CAP=1|RELEASE=2247"; then
  echo "PASS: the block delivers the launch label, the cap-ended state and the splash release"
else
  echo "FAIL: the block did not deliver its three values"; exit 1
fi

# The broken shape is written with printf rather than a heredoc on purpose. The shape under test IS a
# comment sitting inside a line continuation, and a heredoc holding it puts that shape in this file's
# own bytes - where tools/ci/lint-continuation-comments.py reads it as code and fails the whole hygiene
# workflow on a fixture. The lint cannot tell a heredoc body from a command, and it is right about the
# shape it looks for; the fix is to keep the shape out of the file's physical lines, not to weaken the
# test. printf emits the identical bytes, and the check below proves the broken shape still delivers
# nothing.
{
  printf 'set +e\n'
  printf 'FRAME_LAUNCH_LABEL="%s" \\\n' "the second launch (warm, the first launch already ran)"
  printf 'FRAME_CAP_ENDED=1 SPLASH_RELEASE_MS=2247 \\\n'
  printf '  # a comment between the assignments and the command\n'
  printf '  python3 tool.py\n'
} > "$TMP/broken.sh"
OUT2=$(PATH="$TMP:$PATH" bash "$TMP/broken.sh" 2>&1)
printf '%s\n' "$OUT2" | sed 's/^/  broken shape: /'
if printf '%s' "$OUT2" | grep -q 'LABEL=|CAP=|RELEASE='; then
  echo "PASS: the broken shape delivers nothing, so this test can tell the two apart"
else
  echo "FAIL: the broken shape still delivered its values, so the test cannot tell them apart"; exit 1
fi
rm -rf "$TMP"

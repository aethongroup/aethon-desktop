#!/usr/bin/env bash
# The emulator step for the install-over check.
#
# It exists as a file because reactivecircus/android-emulator-runner runs each line of its `script:` as its
# own `sh -c`: a multi-line `if ... fi` block is split, and the first line alone is a syntax error. That is
# exactly how run 48962623437 failed - the emulator booted, then `/usr/bin/sh: 1: Syntax error: end of file
# unexpected (expecting "fi")` and the job ended before a single install. One line that calls one script is
# the shape this action can run.
set -uo pipefail

: "${OLDER:?the older APK path is required}"
: "${SETTLE:?the settle seconds are required}"
NEW_APK=${NEW_APK:-new.apk}
LOG=${LOG:-proof.log}

args=(--apk "$NEW_APK" --over-existing "$OLDER" --settle "$SETTLE")
if [ -n "${EXPECT_VISIBLE:-}" ]; then
  args+=(--expect-visible "$EXPECT_VISIBLE")
fi

bash "$(dirname "${BASH_SOURCE[0]}")/apk-install-proof.sh" "${args[@]}" 2>&1 | tee "$LOG"
rc=${PIPESTATUS[0]}
echo "proof exit: $rc"
exit "$rc"

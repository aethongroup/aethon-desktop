#!/usr/bin/env bash
# Run feed-readback.mjs and translate its exit code into a step conclusion.
#
# feed-readback speaks the repo's contract: 0 pass, 1 fail, 3 could not measure. GitHub's runner knows
# only pass or fail, so a step that calls the script directly turns "the pointer is behind, it may still
# be catching up" into a red. That happened three times on 2026-12-15 alone, and a red everyone learns to
# read as "that one again" is worse than no check at all.
#
#   bash tools/release/feed-readback-step.sh "<label>" -- --product lucid --os linux --version 1.10.56
#
# The label is what the warning annotation says, so it names the question rather than the script.
set -uo pipefail
label="${1:-the download feed}"; shift || true
[ "${1:-}" = "--" ] && shift
log=$(mktemp)
node tools/release/feed-readback.mjs "$@" 2>&1 | tee "$log"
rc=${PIPESTATUS[0]}
if [ "$rc" = 0 ]; then rm -f "$log"; exit 0; fi
bash tools/release/gate-exit.sh "$label" "$rc" "$log" || exit $?

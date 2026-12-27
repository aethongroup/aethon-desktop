#!/usr/bin/env bash
# The predecessor resolver's own cases, run on every push.
#
# Why this file exists at all: the three ways "which build do we install over" can be wrong - a draft read as
# published, a versionCode that did not rise, a previous build under another key - all decide whether a release
# goes out, and each one is a case in the script. A self-test nobody runs is a comment, so this runs it and reads
# the count, the same way proof-selftests.yml reads the install proof's.
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 3
out=$(mktemp)
bash tools/release/previous-published.sh --self-test 2>&1 | tee "$out"
rc=${PIPESTATUS[0]}
line=$(grep -E '^self-test: [0-9]+/[0-9]+$' "$out" | tail -1 || true)
[ -n "$line" ] || { echo "FAIL: the self-test printed no summary line, so how many cases behaved is not known"; exit 1; }
ok=${line#self-test: }; ok=${ok%%/*}
total=${line##*/}
[ "$ok" = "$total" ] || { echo "FAIL: $ok of $total cases behaved - every case has to, because a case that does not is a check nobody is making"; exit 1; }
[ "$ok" -gt 0 ] || { echo "FAIL: the self-test ran zero cases and called that a pass"; exit 1; }
[ "$rc" = 0 ] || { echo "FAIL: the self-test exited $rc"; exit 1; }
echo "PASS: all $total cases of the predecessor resolver behave"

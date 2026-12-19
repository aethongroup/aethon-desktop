#!/usr/bin/env bash
# A cold pass of the hub click-path check: nothing carried in from an earlier pass.
#
# Why this exists as its own entry point: the hourly run keeps a link cache and re-proves a rotation of it,
# which is the right cadence for a monitor and the wrong answer to "does the site work right now". A cold
# pass proves every link on the page in the same window and measures every click path, so the number it
# prints has nothing assumed in it. Measured 2026-12-19: 73 of 73 links proven, 146 of 146 click paths
# measured, in 31 seconds.
#
# It installs its results into the warm cache only when it exits 0. A pass that stopped at its deadline, or
# that could not read a row, leaves the warm cache alone: a partial pass is not evidence to carry forward.
set -u
cd "$(dirname "$0")/../.." || exit 1

CACHE="${DL_CACHE:-/downloads/watch/datum-dl-verified.json}"
COLD="${CACHE%.json}-cold.json"
rm -f "$COLD"

DL_CACHE="$COLD" \
DL_REPROVE=0 \
DL_PARALLEL="${DL_PARALLEL:-16}" \
DL_DEADLINE_SEC="${DL_DEADLINE_SEC:-100}" \
  python3 tools/release/dl-hub-route-check.py
rc=$?

if [ "$rc" = 0 ]; then
  cp "$COLD" "$CACHE" || exit 3
  echo "cold pass: every row on the page was proved in this pass; the warm cache now holds this pass's proofs"
else
  echo "cold pass exited $rc, so the warm cache was left as it was"
fi
exit "$rc"

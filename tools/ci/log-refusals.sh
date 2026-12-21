#!/usr/bin/env bash
# The files a failed job's log refused on, read from the log alone.
#
# Why this is a script and not one grep in the workflow: GitHub prints every step's script into the job log
# (##[group]Run <step> ... ##[endgroup]). A script line that mentions a refusal - an echo, a comment, a grep
# pattern - lands in that log looking exactly like a refusal. The gate that consumes this puts a person's
# name on each file it names, so a script echo read as a refusal is a false red with a person's name on it.
# The echo block is dropped before the pattern runs, and the number of blocks dropped is stated, so a run
# where the strip ate the real refusal is visible rather than silent.
#
# Usage: tools/ci/log-refusals.sh /tmp/failed.log      one file per line, sorted, on stdout
set -uo pipefail
log="${1:-}"
[ -n "$log" ] || { echo "COULD-NOT-RUN: tools/ci/log-refusals.sh was given no log to read" >&2; exit 78; }
[ -r "$log" ] || { echo "COULD-NOT-RUN: tools/ci/log-refusals.sh cannot read $log, so no refusal was read" >&2; exit 78; }
MARKER='(FAIL|COULD-NOT-RUN|CANNOT MEASURE|COULD NOT LOOK)'
PATHRE='(tools|tests|gate-common|\.github)/[A-Za-z0-9_./-]+\.(sh|yml|mjs|js|py)'
awk '
  /^##\[group\]Run / { inecho = 1; n++; next }
  inecho && /^##\[endgroup\]/ { inecho = 0; next }
  inecho { next }
  { print }
  END { printf "note: %d platform script-echo block(s) dropped before the refusal pattern ran\n", n > "/dev/stderr" }
' "$log" \
  | grep -aoE "$MARKER[: ]+$PATHRE" \
  | sed -E "s/^$MARKER[: ]+//" \
  | sort -u || true   # an empty list is an answer: this log refused on nothing, and the caller says so

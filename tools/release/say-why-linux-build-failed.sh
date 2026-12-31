#!/usr/bin/env bash
# SAY WHY THE LINUX BUILD FAILED, FROM THE LOG THE BUILD WROTE FOR ITSELF.
#
# The archive route answers 404 on every form of its URL and the job page's panel keeps only the tail of a job's
# output, so a failure that happens before that window is unreadable after the fact. Two causes in a row were
# guessed from a truncated tail and both were wrong. build-lucid-desktop-linux.sh now records its whole output to
# a file it names; this reads that file and puts the FIRST line that is a failure into the job summary, with the
# marker below, so the next reader starts from a sentence instead of a search.
#
# The order is deliberate: this repo's own shapes (FAIL, COULD-NOT-RUN) are searched first, because bash's own
# "Error: Process completed with exit code 1" is true of every failed step and names no cause. If only that shape
# is there, it says so rather than presenting it as the cause.
set -e
SUMMARY="${GITHUB_STEP_SUMMARY:-/dev/stdout}"
LOG="${LUCID_BUILD_LOG:-${RUNNER_TEMP:-/tmp}/lucid-build-linux.log}"
TAIL_AFTER=200

# The three answers this can give are driven here, from temp files, because a reporter nobody has watched answer
# is not evidence: a log that holds a FAIL deep past any tail has to come back with that line, a log that holds
# only bash's own exit line has to say it names no cause, and a missing log has to say it was never written
# instead of printing an empty box that reads as fine.
if [ "${1:-}" = "--self-test" ]; then
  ST=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir, so nothing was driven"; exit 3; }
  trap 'rm -rf "$ST"' EXIT
  SELF=$(cd "$(dirname "$0")" && pwd)/$(basename "$0")
  drive() { # <name> <log body or the word MISSING> <what the summary must say>
    local name="$1" body="$2" want="$3" log="$ST/$1.log" sum="$ST/$1.md"
    : > "$sum"
    if [ "$body" != "MISSING" ]; then printf '%s\n' "$body" > "$log"; fi
    LUCID_BUILD_LOG="$log" GITHUB_STEP_SUMMARY="$sum" bash "$SELF"
    if grep -qF "$want" "$sum"; then echo "PASS $name"; else
      echo "FAIL: $name did not say '$want'"; sed -n '1,5p' "$sum"; return 1; fi
  }
  { for i in $(seq 1 400); do echo "step line $i"; done
    echo "FAIL: the packaged web is not the expected build: v0 expected v1"
    for i in $(seq 1 50); do echo "after line $i"; done; } > "$ST/deep.txt"
  LUCID_BUILD_LOG="$ST/deep.txt" GITHUB_STEP_SUMMARY="$ST/deep.md" bash "$SELF"
  grep -qF 'FAIL: the packaged web is not the expected build' "$ST/deep.md" \
    && echo "PASS a FAIL 400 lines in comes back" || { echo "FAIL: a FAIL past the tail was not reported"; exit 1; }
  drive generic 'Error: Process completed with exit code 1' 'names no cause on its own'
  drive missing MISSING 'NOT WRITTEN'
  echo "say-why: self-test passed"
  exit 0
fi

say() { printf '%s\n' "$*" >> "$SUMMARY"; }

# An empty box reads as fine, so a log that is missing or empty is said out loud and never rendered as nothing.
if [ ! -f "$LOG" ]; then
  say "=== LINUX BUILD LOG: NOT WRITTEN ==="
  say "The build wrote no log at \`$LOG\`, so it died before it recorded anything. Read the step's own output above;"
  say "there is no first-failure line to quote because the build never got far enough to write one."
  exit 0
fi
if [ ! -s "$LOG" ]; then
  say "=== LINUX BUILD LOG: EMPTY ==="
  say "The log at \`$LOG\` exists and holds nothing. That is not a clean run: the build died before its first line."
  exit 0
fi

LINE=$(grep -n -m1 -E 'FAIL|COULD-NOT-RUN' "$LOG" | cut -d: -f1 || true)
SHAPE="this repo's own failure shape"
if [ -z "$LINE" ]; then
  LINE=$(grep -n -m1 -E 'Error|error:|exit code' "$LOG" | cut -d: -f1 || true)
  SHAPE="no FAIL or COULD-NOT-RUN line is in the log, so this is the first Error or exit-code line, which names no cause on its own"
fi

say "=== LINUX BUILD LOG: \`$LOG\` ($(wc -l < "$LOG") lines) ==="
if [ -z "$LINE" ]; then
  say "=== FIRST FAILURE LINE: NONE FOUND ==="
  say "The log holds $(wc -l < "$LOG") lines and none of them matches FAIL, COULD-NOT-RUN, Error or exit code. The build"
  say "exited non-zero without saying why in words. The last $TAIL_AFTER lines are below."
  echo "--- last $TAIL_AFTER lines of $LOG ---" >> "$SUMMARY"
  tail -"$TAIL_AFTER" "$LOG" >> "$SUMMARY"
  exit 0
fi

say "=== FIRST FAILURE LINE (line $LINE of the log; $SHAPE) ==="
say '```'
sed -n "${LINE},$((LINE+TAIL_AFTER))p" "$LOG" >> "$SUMMARY"
say '```'
exit 0

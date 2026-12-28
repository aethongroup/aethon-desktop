#!/usr/bin/env bash
# Fixture proof for feed-due-inflight.sh: the runs that may answer a mark, and the ones that only look like they can.
#
# The shapes are the real ones, taken from the 2026-12-28 evening when the room's 1.5.335 publish waited 884s for a
# row nobody was going to write: a release-event ARRIVAL that marks and returns, a clock generation and a writer
# generation that both started before the release published, and - the case that must stand down - a generation that
# started after it.
set -uo pipefail
cd "$(dirname "$0")"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
n=0; bad=0
ok() { n=$((n+1)); if [ "$2" = "$3" ]; then :; else bad=$((bad+1)); echo "FAIL $1: want [$3], got [$2]"; fi; }

run() {  # run <json> <published>
  printf '%s' "$1" > "$T/runs.json"
  OUT=$(bash feed-due-inflight.sh --runs "$T/runs.json" --published "$2" 2>"$T/err.txt")
}

PUB=2026-12-28T21:16:19Z

# 1. THE ARRIVAL. 52387304036 marked the feed and returned; it cannot generate, so it must not stand the ask down.
run '{"workflow_runs":[{"id":52387304036,"status":"in_progress","created_at":"2026-12-28T21:16:24Z","display_title":"Download page and update feeds - release - arrival, marks only"}]}' "$PUB"
ok 'a mark-only arrival in flight does not stand the ask down' "$OUT" "ask"

# 2. A GENERATION OLDER THAN THE RELEASE. 52386991874 started at 21:14:35 and read the release list before 1.5.335
#    existed at 21:16:19, so it cannot carry this mark.
run '{"workflow_runs":[{"id":52386991874,"status":"in_progress","created_at":"2026-12-28T21:14:35Z","display_title":"Download page and update feeds - schedule - clock, generates"}]}' "$PUB"
ok 'a generation that started before the release does not stand the ask down' "$OUT" "ask"

# 3. THE EVENING'S ACTUAL LIST: the arrival plus two generations, all older than the release.
run '{"workflow_runs":[{"id":52387304036,"status":"in_progress","created_at":"2026-12-28T21:16:24Z","display_title":"Download page and update feeds - release - arrival, marks only"},{"id":52386991874,"status":"in_progress","created_at":"2026-12-28T21:14:35Z","display_title":"Download page and update feeds - schedule - clock, generates"},{"id":52380681788,"status":"in_progress","created_at":"2026-12-28T20:37:10Z","display_title":"Download page and update feeds - workflow_dispatch - writer, generates"}]}' "$PUB"
ok 'the three runs that stood the ask down tonight no longer do' "$OUT" "ask"

# 4. A GENERATION NEWER THAN THE RELEASE. This is the one run that can answer the mark, and asking again would only
#    queue behind it and take the group's pending slot.
run '{"workflow_runs":[{"id":52392173710,"status":"queued","created_at":"2026-12-28T21:45:22Z","display_title":"Download page and update feeds - workflow_dispatch - writer, generates"}]}' "$PUB"
ok 'a generation that started after the release stands the ask down' "$OUT" "stand-down 52392173710 Download page and update feeds - workflow_dispatch - writer, generates"

# 5. TWO GENERATIONS, ONE OLDER: the newer one is the answer, and the older one must not be named instead.
run '{"workflow_runs":[{"id":11,"status":"in_progress","created_at":"2026-12-28T20:37:10Z","display_title":"a - writer, generates"},{"id":12,"status":"in_progress","created_at":"2026-12-28T22:00:00Z","display_title":"b - writer, generates"}]}' "$PUB"
ok 'the newest qualifying generation is the one named' "$OUT" "stand-down 12 b - writer, generates"

# 6. NOTHING IN FLIGHT. A finished run cannot answer a mark that arrived after it.
run '{"workflow_runs":[{"id":13,"status":"completed","created_at":"2026-12-28T22:00:00Z","display_title":"c - writer, generates"}]}' "$PUB"
ok 'a completed generation is not in flight' "$OUT" "ask"

# 7. NO RELEASE TIME TO COMPARE AGAINST. Nothing can be shown to be newer than an unknown release, so nothing stands
#    the ask down - the safe direction is one extra generation.
run '{"workflow_runs":[{"id":14,"status":"in_progress","created_at":"2026-12-28T22:00:00Z","display_title":"d - writer, generates"}]}' ""
ok 'an unreadable release time stands nothing down' "$OUT" "ask"

# 8. A TITLE THAT IS NEITHER SHAPE. Unknown is not a generation; it is asked.
run '{"workflow_runs":[{"id":15,"status":"in_progress","created_at":"2026-12-28T22:00:00Z","display_title":"something nobody classified"}]}' "$PUB"
ok 'an unclassified run does not stand the ask down' "$OUT" "ask"

# 9. A RUNS LIST THAT CANNOT BE READ is exit 3, not "nothing is running".
printf 'not json' > "$T/bad.json"
bash feed-due-inflight.sh --runs "$T/bad.json" --published "$PUB" >/dev/null 2>&1; rc=$?
ok 'an unreadable runs list is could-not-run' "$rc" "3"

if [ "$bad" = 0 ]; then echo "feed-due-inflight self-test: $n passed"; exit 0; fi
echo "feed-due-inflight self-test: FAILED ($bad of $n)"; exit 1

#!/usr/bin/env bash
# A comparison that was not measured is declared once, counted, and after N consecutive runs it is the defect.
#
# Why this exists. Six steps in this fleet can each answer "could not measure" for a real reason - a quota
# refusal, an account that will not answer, a mirror that 429s every row - and each of them was written to
# turn that into a warning so a correct run does not go red. The warning is right once and is a standing
# excuse forever: a comparison nobody has made for thirty runs looks exactly like one that passes, and the
# run page says so in a line nobody reads. Parent's ruling, 2026-12-23: keep 3 (tried, could not look) and 4
# (declared, nothing to measure) distinct, print the declared line with what was not compared, and count the
# consecutive runs; the run that exceeds the limit goes red with its own sentence.
#
# State lives in a committed file, not in a runner: a counter kept in a workflow's own temp directory is a
# counter that resets every run, which is the thing this file exists to stop.
#
# usage:
#   not-measured-streak.sh --state FILE --key NAME --limit N miss  --why "every row was refused with 429"
#   not-measured-streak.sh --state FILE --key NAME --limit N hit
#
#   miss  records one more consecutive run without the comparison and prints
#         "NOT MEASURED (declared): <key> was not compared: <why>. This is run N of an allowed M in a row."
#         exit 4 while N <= M (declared, nothing measured), exit 1 when N > M (the streak is the defect).
#   hit   records that the comparison happened, resets the streak to 0, prints
#         "MEASURED: <key> was compared (streak reset from N)." and exits 0.
#
# Exit: 0 measured | 1 the streak exceeds the limit | 3 the state file could not be read or written, or the
#       arguments are not a state this can record (an unreadable counter is not a zero).
set -uo pipefail

STATE=""; KEY=""; LIMIT=""; MODE=""; WHY=""
while [ $# -gt 0 ]; do
  case "$1" in
    --state) STATE=${2:-}; shift 2 ;;
    --key) KEY=${2:-}; shift 2 ;;
    --limit) LIMIT=${2:-}; shift 2 ;;
    --why) WHY=${2:-}; shift 2 ;;
    miss|hit) MODE=$1; shift ;;
    *) echo "COULD-NOT-RUN: unknown argument $1"; exit 3 ;;
  esac
done
[ -n "$STATE" ] || { echo "COULD-NOT-RUN: no --state file was given, so there is nowhere to keep the count and every run would look like the first"; exit 3; }
[ -n "$KEY" ] || { echo "COULD-NOT-RUN: no --key was given, so a miss would be recorded against nothing"; exit 3; }
[ -n "$LIMIT" ] || { echo "COULD-NOT-RUN: no --limit was given, so a declared miss would be allowed forever - which is the state this file exists to end"; exit 3; }
case "$LIMIT" in ''|*[!0-9]*) echo "COULD-NOT-RUN: --limit is '$LIMIT', which is not a whole number"; exit 3 ;; esac
[ -n "$MODE" ] || { echo "COULD-NOT-RUN: neither miss nor hit was given, so nothing was recorded"; exit 3; }
if [ "$MODE" = miss ] && [ -z "$WHY" ]; then
  echo "COULD-NOT-RUN: a miss must say what was not compared (--why), or the run page reports a failure without saying what is unverified"
  exit 3
fi
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 here, so the counter cannot be read or written"; exit 3; }

# One reader/writer for the state, so a concurrent edit cannot produce two half-updated counters: the file is
# replaced atomically, and a file that cannot be parsed is refused rather than read as zero.
python3 - "$STATE" "$KEY" "$LIMIT" "$MODE" "${WHY:-}" <<'PY'
import json, os, sys, tempfile
state_path, key, limit, mode, why = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4], sys.argv[5]
doc = {"comparisons": {}}
if os.path.exists(state_path) and os.path.getsize(state_path) > 0:
    try:
        with open(state_path, encoding="utf-8") as fh:
            doc = json.load(fh)
    except Exception as exc:
        print(f"COULD-NOT-RUN: the streak record {state_path} is not JSON ({exc}), so the count cannot be read - and an unreadable count is not a zero")
        sys.exit(3)
if not isinstance(doc.get("comparisons"), dict):
    print(f"COULD-NOT-RUN: {state_path} carries no comparisons map, so the count cannot be read")
    sys.exit(3)
entry = doc["comparisons"].get(key) or {"streak": 0}
streak = entry.get("streak", 0)
if not isinstance(streak, int):
    print(f"COULD-NOT-RUN: the recorded streak for {key} is {streak!r}, which is not a number")
    sys.exit(3)

if mode == "hit":
    entry = {"streak": 0}
    if streak:
        entry["last_reset_from"] = streak
    doc["comparisons"][key] = entry
    print(f"MEASURED: {key} was compared (streak reset from {streak}).")
    rc = 0
else:
    streak += 1
    entry["streak"] = streak
    entry["last_why"] = why
    doc["comparisons"][key] = entry
    if streak > limit:
        print(f"FAIL: {key} has not been compared for {streak} consecutive runs, which is itself the defect. The last reason given was: {why}. A quota refusal is a reason to miss one measurement, never a standing excuse to stop making it - the comparison has to run, or the thing it compares has to be fixed.")
        rc = 1
    else:
        print(f"NOT MEASURED (declared): {key} was not compared: {why}. This is run {streak} of an allowed {limit} in a row.")
        rc = 4

directory = os.path.dirname(os.path.abspath(state_path)) or "."
fd, tmp = tempfile.mkstemp(dir=directory, prefix=".streak-", suffix=".json")
with os.fdopen(fd, "w", encoding="utf-8") as fh:
    json.dump(doc, fh, indent=1, sort_keys=True)
    fh.write("\n")
os.replace(tmp, state_path)
sys.exit(rc)
PY

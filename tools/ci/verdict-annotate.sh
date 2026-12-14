#!/usr/bin/env bash
# A red that says, without a log, whether it is about the product or about the harness.
#
# The fleet has three endings - 0 measured green, 1 measured red, 3 could not measure - and a job that exits
# 3 marks the run failed exactly as a job that exits 1 does. On 12 December ORION's updater job went red with
# "COULD-NOT-RUN - no published orion-android-v* release exists, so there is no older build to install", which
# is a truthful statement about a state it could not measure and reads in the run list exactly like a product
# failure. A person then opens a log to find out which of the two they are looking at.
#
# So every path that ends a gate with 1 or 3 also writes one line to the run's summary and emits one annotation:
#   COULD-NOT-RUN: <why>   red, and it is the instrument   (warning annotation, the job still fails)
#   FAIL: <why>            red, and it is the product      (error annotation)
# The exit code is untouched. This makes the red legible; it does not soften it.
#
# Usage:  bash tools/ci/verdict-annotate.sh <code> "<why>"
#         bash tools/ci/verdict-annotate.sh --self-test
# Exit:   0 always - this is a reporter, and a reporter that fails the run it is describing would be the same
#         defect it exists to fix. A missing GITHUB_STEP_SUMMARY is said out loud rather than passed over.
set -uo pipefail

annotate() { # <code> <why>
  local code="${1:-}" why="${2:-}" word
  case "$code" in
    0) return 0 ;;
    1) word="FAIL" ;;
    3) word="COULD-NOT-RUN" ;;
    *) word="COULD-NOT-RUN" ;;
  esac
  [ -n "$why" ] || why="exit $code with no sentence saying why"
  # One line, because an annotation and a summary row are one line each: a newline in the message truncates
  # both and the reason is the part that gets lost.
  why=$(printf '%s' "$why" | tr '\n' ' ' | sed 's/  */ /g')
  case "$word" in
    FAIL) printf '::error title=%s::%s\n' "$word" "$why" ;;
    *)    printf '::warning title=%s::%s\n' "$word" "$why" ;;
  esac
  if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
    printf '%s: %s\n' "$word" "$why" >> "$GITHUB_STEP_SUMMARY"
  else
    echo "verdict-annotate: GITHUB_STEP_SUMMARY is not set, so this $word is on the log and in the annotation but not in the run's summary" >&2
  fi
  return 0
}

self_test() {
  local bad=0 d out rc
  d=$(mktemp -d) || { echo "SELF-TEST: no temp dir, so no case was exercised"; exit 3; }
  run_case() { # <label> <code> <why> <want in stdout> <want in summary> <summary set?>
    local label="$1" code="$2" why="$3" want_out="$4" want_sum="$5" setit="$6"
    : > "$d/summary.txt"
    out=$(GITHUB_STEP_SUMMARY="$d/summary.txt" bash "$0" "$code" "$why" 2>/dev/null)
    rc=$?
    case "$out" in
      *"$want_out"*) : ;;
      *) echo "FAIL self-test/$label: the annotation does not carry '$want_out' (got: ${out:-nothing})"; bad=1; return ;;
    esac
    if [ "$setit" = yes ]; then
      case "$(cat "$d/summary.txt")" in
        "$want_sum"*) : ;;
        *) echo "FAIL self-test/$label: the summary reads '$(cat "$d/summary.txt")', expected it to start '$want_sum'"; bad=1; return ;;
      esac
    fi
    echo "PASS self-test/$label -> $out"
  }
  run_case "a could-not-measure is a warning, and the summary says so" 3 "no published build to install" \
    "::warning title=COULD-NOT-RUN::no published build to install" "COULD-NOT-RUN: no published build to install" yes
  run_case "a measured red is an error, and the summary says FAIL" 1 "the dock overflows at 360" \
    "::error title=FAIL::the dock overflows at 360" "FAIL: the dock overflows at 360" yes
  run_case "a newline in the reason does not break the line" 3 "line one
line two" "::warning title=COULD-NOT-RUN::line one line two" "COULD-NOT-RUN: line one line two" yes
  # The defect this file exists for is a red that does not say which of the two it is: an empty reason must
  # still name the code, and an exit code nobody expected must not be filed as a pass.
  run_case "an empty reason still names the code" 3 "" "::warning title=COULD-NOT-RUN::exit 3 with no sentence saying why" \
    "COULD-NOT-RUN: exit 3 with no sentence saying why" yes
  run_case "an unexpected code is could-not-run, never a pass" 7 "the gate returned 7" \
    "::warning title=COULD-NOT-RUN::the gate returned 7" "COULD-NOT-RUN: the gate returned 7" yes
  # A pass writes nothing: a summary row on every green would make the summary unreadable.
  : > "$d/summary.txt"
  out=$(GITHUB_STEP_SUMMARY="$d/summary.txt" annotate 0 "everything held"); rc=$?
  if [ -n "$out" ] || [ -s "$d/summary.txt" ]; then
    echo "FAIL self-test/a pass writes nothing: it wrote '${out:-}' and the summary holds '$(cat "$d/summary.txt")'"; bad=1
  else
    echo "PASS self-test/a pass writes nothing"
  fi
  # No summary file is said out loud rather than passed over - the failure mode that made the whole
  # distinction invisible in the first place.
  out=$(env -u GITHUB_STEP_SUMMARY bash "$0" 3 "no summary file here" 2>&1)
  case "$out" in
    *"GITHUB_STEP_SUMMARY is not set"*) echo "PASS self-test/no summary file is said out loud" ;;
    *) echo "FAIL self-test/no summary file is said out loud: got '${out:-nothing}'"; bad=1 ;;
  esac
  rm -rf "$d"
  [ "$bad" = 0 ] || return 1
  echo "verdict-annotate self-test: 1 is a FAIL line, 3 and anything unexpected are COULD-NOT-RUN, a newline cannot truncate the reason, an empty reason still names its code, a pass writes nothing, and a missing summary file is said out loud"
  return 0
}

if [ "${1:-}" = "--self-test" ]; then
  self_test
  exit $?
fi
if [ -z "${1:-}" ]; then
  echo "usage: verdict-annotate.sh <code> \"<why>\"  (this is a reporter: it does not set an exit code)" >&2
  exit 3
fi
annotate "${1:-}" "${2:-}"
exit 0

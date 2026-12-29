#!/usr/bin/env bash
# verdict.sh - one record of what each row found, and one decision made from that record.
#
# WHY THIS EXISTS. A device job that prints COULD-NOT-RUN and exits 3 makes the runner print
# "##[error]The process ... failed with exit code 3", so a reader of the run's conclusion cannot tell an
# inability to measure from a finding. The same job that exits 1 on an absent artifact reports the absence of
# evidence as if it were evidence of a fault. Measured 2026-12-28 in almahdy run 327, where the APK was absent
# because the android job had failed for its own reason and the device job went red for it.
#
# So a row records what it found, and one step at the end decides:
#   rc=0  the row measured and the thing held
#   rc=1  the row measured and the thing was refused - the job fails, naming the row and its sentence
#   rc=3  the row could not measure - the job does not fail, it warns, and says what could not be measured
#   no record at all is COULD-NOT-RUN, not a pass: nothing was measured, so nothing is claimed
#
# SEEN BOTH WAYS, ON ONE WORKFLOW, WITHIN AN HOUR - and that is the reason to trust the distinction rather than
# the code that implements it. aethon-desktop's stash-android-emu gate, 2026-12-29: run 52557591555 ended GREEN
# carrying "COULD-NOT-RUN: 1 row(s) could not measure, so this run claims nothing about them. It is not a pass and
# it is not a failure", and run 52567119809 ended RED carrying real FAIL rows beside a NOT MEASURED one. The next
# reader's question is not whether this file handles that case; it is whether anybody has ever seen it happen.
#
# USAGE
#   verdict.sh record <file> <rc> <row> <sentence...>
#   verdict.sh decide <file>
#
# EXIT (decide): 0 when nothing was refused (pass or could-not-run), 1 when a row refused.
set -uo pipefail

cmd="${1:-}"; shift || true

case "$cmd" in
  record)
    file="${1:-}"; rc="${2:-}"; row="${3:-}"; shift 3 || true
    sentence="$*"
    [ -n "$file" ] || { echo "FAIL: verdict.sh record needs a file"; exit 2; }
    case "$rc" in 0|1|3) ;; *) echo "FAIL: verdict.sh record takes rc 0, 1 or 3, not '$rc'"; exit 2 ;; esac
    [ -n "$row" ] || { echo "FAIL: verdict.sh record needs the row's name"; exit 2; }
    mkdir -p "$(dirname "$file")"
    printf 'rc=%s\t%s\t%s\n' "$rc" "$row" "$sentence" >> "$file"
    ;;

  decide)
    file="${1:-}"
    [ -n "$file" ] || { echo "FAIL: verdict.sh decide needs a file"; exit 2; }
    if [ ! -s "$file" ]; then
      echo "::warning::COULD-NOT-RUN: no row recorded a verdict ($file is missing or empty), so nothing is claimed about this build. That is not a pass."
      exit 0
    fi
    refused=$(awk -F'\t' '$1=="rc=1"' "$file")
    unmeasured=$(awk -F'\t' '$1=="rc=3"' "$file")
    passed=$(awk -F'\t' '$1=="rc=0"' "$file")
    if [ -n "$passed" ]; then
      printf '%s\n' "$passed" | while IFS=$'\t' read -r _row _sentence; do
        printf 'PASS: %s\n' "$_sentence"
      done
    fi
    if [ -n "$unmeasured" ]; then
      printf '%s\n' "$unmeasured" | while IFS=$'\t' read -r _row _sentence; do
        printf '::warning::COULD-NOT-RUN: %s\n' "$_sentence"
      done
    fi
    if [ -n "$refused" ]; then
      printf '%s\n' "$refused" | while IFS=$'\t' read -r _row _sentence; do
        printf '::error::FAIL: %s\n' "$_sentence"
      done
      echo "FAIL: $(printf '%s\n' "$refused" | wc -l | tr -d ' ') row(s) refused what they measured; the could-not-run rows above are not a verdict about the app and did not cause this."
      exit 1
    fi
    if [ -n "$unmeasured" ]; then
      echo "COULD-NOT-RUN: $(printf '%s\n' "$unmeasured" | wc -l | tr -d ' ') row(s) could not measure, so this run claims nothing about them. It is not a pass and it is not a failure."
    else
      echo "PASS: every row measured and held."
    fi
    ;;

  self-test)
    bad=0
    ok() { if [ "$1" = "$2" ]; then printf 'ok   %s\n' "$3"; else printf 'FAIL self-test: %s (got %s, wanted %s)\n' "$3" "$1" "$2"; bad=$((bad+1)); fi; }
    d=$(mktemp -d); f="$d/verdict.txt"
    # 1. no record at all
    out=$("$0" decide "$f" 2>&1); ok "$?" 0 'no record does not fail the job'; case "$out" in *COULD-NOT-RUN*) ok yes yes 'no record says COULD-NOT-RUN';; *) ok no yes 'no record says COULD-NOT-RUN';; esac
    # 2. every row could not measure
    "$0" record "$f" 3 'abi' 'the device did not report its ABI'; out=$("$0" decide "$f" 2>&1); ok "$?" 0 'could-not-run does not fail the job'
    case "$out" in *"::warning::COULD-NOT-RUN"*) ok yes yes 'could-not-run is a warning';; *) ok no yes 'could-not-run is a warning';; esac
    # 3. a row refused
    rm -f "$f"; "$0" record "$f" 1 'digest' 'the APK is not the build this run was given'; out=$("$0" decide "$f" 2>&1); ok "$?" 1 'a refusal fails the job'
    case "$out" in *"::error::FAIL"*) ok yes yes 'a refusal is an error annotation';; *) ok no yes 'a refusal is an error annotation';; esac
    # 4. everything passed
    rm -f "$f"; "$0" record "$f" 0 'install' 'the APK installed and launched'; out=$("$0" decide "$f" 2>&1); ok "$?" 0 'a pass does not fail'
    case "$out" in *"PASS: every row"*) ok yes yes 'a pass says PASS';; *) ok no yes 'a pass says PASS';; esac
    # 5. a pass beside a could-not-run: the pass is reported and the job does not fail, and it does not claim a pass overall
    rm -f "$f"; "$0" record "$f" 0 'install' 'the APK installed'; "$0" record "$f" 3 'update' 'the published app could not be fetched'
    out=$("$0" decide "$f" 2>&1); ok "$?" 0 'mixed pass and could-not-run does not fail'
    case "$out" in *"PASS: every row"*) ok no yes 'a mixed run does not claim a clean pass';; *) ok yes yes 'a mixed run does not claim a clean pass';; esac
    # 6. a refusal beside a could-not-run still fails
    rm -f "$f"; "$0" record "$f" 3 'abi' 'the device did not report its ABI'; "$0" record "$f" 1 'digest' 'the APK is not the build'
    "$0" decide "$f" >/dev/null 2>&1; ok "$?" 1 'a refusal beside a could-not-run still fails'
    # 7. the record refuses a nonsense code rather than filing it
    rm -f "$f"; "$0" record "$f" 7 'x' 'y' >/dev/null 2>&1; ok "$?" 2 'a row with a code that is not 0, 1 or 3 is refused'
    rm -rf "$d"
    if [ "$bad" -ne 0 ]; then echo "FAIL self-test: $bad case(s)"; exit 1; fi
    echo "self-test: all seven cases behaved - no record, all could-not-run, a refusal, a clean pass, a pass beside a could-not-run, a refusal beside a could-not-run, and a nonsense code"
    ;;

  *)
    echo "usage: verdict.sh record <file> <0|1|3> <row> <sentence...> | decide <file> | self-test"
    exit 2
    ;;
esac

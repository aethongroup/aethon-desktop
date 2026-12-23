#!/usr/bin/env bash
# The sentence a run publishes about its own verdict, in one place, because two gates had it twice.
#
# Why: LUCID's control gate and device gate each wrote their summary with
# `case "${GATE_EXIT:-missing}" in ... *) echo "GATE: FAILED (exit ${GATE_EXIT:-missing}) ..."`.
# The gate step writes GATE_EXIT when it finishes. When it never runs - a step that failed earlier,
# a job that was cut off - the variable is absent, and the fallback word 'missing' fell into the
# same arm as a real failure. The summary then said "GATE: FAILED (exit missing) - a check did not
# pass, or the gate never ran", which reads as a verdict on the product and hides the fact that
# nothing was measured. A read that produced nothing is not an answer (gate-common/gate-rules.md 4),
# and a could-not-measure is exit 3 (rule 2).
#
# So the absent case is now its own branch, it says the verdict does not exist, and it exits 3.
# Everything else prints the same words the workflows printed before, unchanged.
#
# Usage:
#   bash gate-common/verdict-summary.sh control "$GATE_EXIT" "$API_LEVEL" "$GATE_STOP"
#   bash gate-common/verdict-summary.sh device  "$GATE_EXIT"
#   bash gate-common/verdict-summary.sh --self-test
#
# Exit: 0 when a verdict existed and was printed; 3 when there was none to print.
set -uo pipefail

absent() { # kind
  cat <<TXT
GATE: NOT MEASURED - the $1 gate never wrote its exit code, so this run has no verdict and is not
evidence about LUCID. Nothing may be published on the strength of this run. The usual causes are a
step that failed before the gate ran and a job that was cut off; the log above names which.
TXT
  return 3
}

control() { # exit, api_level, gate_stop
  local rc="${1:-}" api="${2:-}" stop="${3:-}"
  case "$rc" in
    0)
      echo "GATE: PASS on API ${api} (emulator)."
      case "$stop" in
        yes) echo "The permission, the task, Stop and the 360 layout all held on that image." ;;
        no)  echo "The permission, the task and the 360 layout held. Stop was not exercised: the task finished before the gate could press it, so this run does not say whether Stop stops a running task. The notification carried its Stop action while the task ran, which the gate verified." ;;
        *)   echo "The permission, the task and the 360 layout held. The gate did not report whether Stop was exercised." ;;
      esac ;;
    2) echo "ARGUMENT ERROR (exit 2) - the gate was called with inputs it could not use, so nothing was measured. Per tools/gate/codes.json 2 belongs to the caller, not to a verdict on LUCID: a gate that could not measure now exits 3 and lands in the arm below." ;;
    3) echo "COULD-NOT-RUN (exit 3) - the build under test was never reached: the control build or the image could not measure phone control, or the panel assertion was never taken. This is not a verdict on LUCID, and nothing may be published on the strength of this run." ;;
    *) echo "GATE: FAILED (exit $rc) - a check did not pass." ;;
  esac
}

device() { # exit [log the gate wrote]
  local rc="${1:-}" logf="${2:-}" line n=0
  case "$rc" in
    0) echo "GATE: clean pass - every check passed and the emulator did not interfere." ;;
    # EXIT 3 IS "MEASURED NOTHING", AND THE REASON COMES FROM THE GATE, NOT FROM HERE. Until 2026-12-23 this
    # arm printed "the emulator's Play Services died mid-run and killed the app; the harness relaunched it" -
    # an assertion about a cause this script cannot see, published over a log whose own line said "relaunches
    # because the system killed the app: 0" (run 51241209284, whose two send checks could not be driven). It
    # now says what an exit 3 is and quotes the gate's own COULD-NOT-RUN lines verbatim when it is handed the
    # log. A summary that names a cause it did not measure is the same defect as a check that grades its own
    # input.
    3) echo "GATE: INFRASTRUCTURE (exit 3) - measured nothing: every check that ran passed, but the harness recorded a fault that stopped at least one check, so this run is neither a clean pass nor a verdict about the build."
       if [ -n "$logf" ] && [ -f "$logf" ]; then
         while IFS= read -r line; do
           echo "  the gate's own line: ${line}"
           n=$((n+1))
           [ "$n" -ge 3 ] && break
         done < <(grep -a 'COULD-NOT-RUN' "$logf" 2>/dev/null \
                  | sed -e 's/\x1b\[[0-9;]*m//g' -e 's/\r$//' \
                  | sed -E 's/^([^\t]*\t){2}[0-9T:.Z-]+ //' \
                  | sed -E 's/^[[:space:]]+//' \
                  | grep -a '^COULD-NOT-RUN' \
                  | awk '!seen[$0]++')
         [ "$n" -eq 0 ] && echo "  the gate wrote no COULD-NOT-RUN line, which is itself a defect: an exit 3 with nothing said about what could not be driven"
       else
         echo "  (this summary was given no log, so the gate's own COULD-NOT-RUN lines are not quoted here; they are in the step above)"
       fi ;;
    # 78 IS THE MACHINE REFUSING TO RUN THE MEASUREMENT, NOT A CHECK THAT DID NOT PASS. Until 2026-12-23 this
    # fell into the arm below and a run whose own log said "nothing about this build was measured" published
    # "GATE: FAILED (exit 78) - a check did not pass": the product's name next to a failure it did not cause.
    78) echo "GATE: NOT RUN (exit 78) - the machine would not run the measurement, so this run has no verdict and is not evidence about LUCID. A start the system refused, or a guest that never finished booting, is the usual cause, and the gate's own line above names it. The answer is another run, not a fix to the build." ;;
    *) echo "GATE: FAILED (exit $rc) - a check did not pass." ;;
  esac
}

self_test() {
  local bad=0 out rc
  # A GLOBAL, NOT A LOCAL: the trap fires at EXIT, after this function's scope is gone, and a local there is
  # an unbound variable in the trap itself.
  ST=$(mktemp -d); trap 'rm -rf "$ST"' EXIT
  run() { # kind, then the rest
    local k="$1"; shift
    out=$("$0" "$k" "$@" 2>&1); rc=$?
  }
  # 1. The defect this file exists for: no exit code at all is not a failure verdict.
  run control ""
  [ "$rc" -eq 3 ] || { echo "FAIL: an absent GATE_EXIT exited $rc, not 3"; bad=1; }
  case "$out" in *"NOT MEASURED"*) ;; *) echo "FAIL: an absent GATE_EXIT did not say NOT MEASURED: $out"; bad=1 ;; esac
  case "$out" in *FAILED*) echo "FAIL: an absent GATE_EXIT was reported as a failed gate: $out"; bad=1 ;; esac
  # 2. A pass still passes, and names the image.
  run control 0 33 yes
  [ "$rc" -eq 0 ] || { echo "FAIL: a pass exited $rc"; bad=1; }
  case "$out" in *"PASS on API 33"*) ;; *) echo "FAIL: a pass did not name the API level: $out"; bad=1 ;; esac
  # 3. A pass that did not exercise Stop says so rather than claiming it did.
  run control 0 33 no
  case "$out" in *"Stop was not exercised"*) ;; *) echo "FAIL: a pass with Stop unexercised did not say so: $out"; bad=1 ;; esac
  # 4. Could-not-run is named, not turned into a product failure.
  run control 3
  [ "$rc" -eq 0 ] || { echo "FAIL: printing a could-not-run exited $rc"; bad=1; }
  case "$out" in *"COULD-NOT-RUN"*) ;; *) echo "FAIL: exit 3 was not reported as COULD-NOT-RUN: $out"; bad=1 ;; esac
  # 5. A real failure keeps its own code in the sentence.
  run device 1
  case "$out" in *"FAILED (exit 1)"*) ;; *) echo "FAIL: a failure did not carry its exit code: $out"; bad=1 ;; esac
  # 6. The device gate's absent case is the same rule.
  run device ""
  [ "$rc" -eq 3 ] || { echo "FAIL: the device gate with no exit code exited $rc, not 3"; bad=1; }
  case "$out" in *FAILED*) echo "FAIL: the device gate with no exit code was reported as a failure: $out"; bad=1 ;; esac
  # 7. AN EXIT 3 MAY NOT NAME A CAUSE IT DID NOT MEASURE. Run 51241209284 ended 3 with the gate's own line
  # saying zero relaunches, and this arm published "Play Services died mid-run and killed the app".
  printf 'COULD-NOT-RUN: the frame holds two equally accent-filled controls\n' > "$ST/log3.txt"
  out=$("$0" device 3 "$ST/log3.txt" 2>&1); rc=$?
  [ "$rc" -eq 0 ] || { echo "FAIL: printing an infrastructure result exited $rc"; bad=1; }
  case "$out" in *"the gate's own line: COULD-NOT-RUN: the frame holds two equally accent-filled controls"*) ;; *) echo "FAIL: an exit 3 did not quote the gate's own line: $out"; bad=1 ;; esac
  case "$out" in *"measured nothing"*) ;; *) echo "FAIL: an exit 3 did not say it measured nothing: $out"; bad=1 ;; esac
  case "$out" in *"INFRASTRUCTURE"*) ;; *) echo "FAIL: exit 3 was not reported as INFRASTRUCTURE: $out"; bad=1 ;; esac
  case "$out" in *"Play Services"*) echo "FAIL: exit 3 asserted the Play Services cause without measuring it: $out"; bad=1 ;; esac
  # 8. A NOT RUN must never read as a failed check: the app is not blamed for the machine's refusal.
  run device 78
  [ "$rc" -eq 0 ] || { echo "FAIL: printing a NOT RUN exited $rc"; bad=1; }
  case "$out" in *"NOT RUN (exit 78)"*) ;; *) echo "FAIL: exit 78 was not reported as NOT RUN: $out"; bad=1 ;; esac
  case "$out" in *FAILED*) echo "FAIL: a NOT RUN was reported as a failed gate: $out"; bad=1 ;; esac
  if [ "$bad" -eq 0 ]; then echo "verdict-summary: 8 of 8 planted cases behave"; else echo "verdict-summary: FAIL"; fi
  return "$bad"
}

kind="${1:-}"
case "$kind" in
  --self-test) self_test; exit $? ;;
  control|device) ;;
  *) echo "verdict-summary: usage: $0 control|device <exit> [api_level] [gate_stop] | --self-test" >&2; exit 2 ;;
esac
# Before the dispatch, not after it: the first version of this file printed the failure sentence for an
# absent exit code and then said NOT MEASURED underneath it, which is the same defect wearing the
# summary's own words. The self-test's first case caught it on the first run.
if [ -z "${2:-}" ]; then absent "$kind"; exit 3; fi
case "$kind" in
  control) control "$2" "${3:-}" "${4:-}" ;;
  device)  device  "$2" "${3:-}" ;;
esac
exit 0

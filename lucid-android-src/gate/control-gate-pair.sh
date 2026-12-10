#!/usr/bin/env bash
# The control gate with its own control: the build under test is measured beside a build that is known
# to pass, on the same image, with the same script, in the same pass.
#
# Why this exists. On 9 December the control gate failed on 1.9.98, on 1.9.97 and on 1.9.95 - and 1.9.95
# had passed at 10:15 the same morning on the same image. The accessibility service was bound for every
# check and could not read a single window, so the Wi-Fi task ended "unreadable" on all three. The verdict
# line said FAIL for all three, which is the same word a real product fault gets, and a morning went into
# suspecting a build that had done nothing wrong. A gate that cannot tell "the product is broken" from "I
# could not look" cannot be trusted in either direction.
#
# So the instrument is tested with the thing it measures. The decision table, and nothing else:
#
#   control PASS, build PASS, panel read in flight   -> 0  PASS
#   control PASS, build FAIL                         -> 1  FAIL: the only shape that has ever been evidence
#   control PASS, build could-not-run (exit 3)       -> 1  FAIL: it could not read a screen the control read
#   control could-not-run (exit 3)                   -> 3  COULD-NOT-RUN: the instrument never got its input
#   control FAIL                                     -> 3  COULD-NOT-RUN: a build known to pass failed, so the
#                                                          instrument is not trustworthy either way
#   build PASS, panel assertion not taken (exit 3)   -> 3  COULD-NOT-RUN: one assertion was never measured
#   both FAIL, same reasons                          -> 0  PASS with preexisting=1: one behaviour, already shipped
#   both FAIL, different reasons                     -> 1  FAIL with reasons_differ=1: two defects, not one. A
#                                                          shared exit code is not evidence that the two builds
#                                                          behave alike, and this build does not publish on this
#                                                          row until someone says which mode is acceptable
#   (exit 2 was this pair's old reading of that case; the repo spells could-not-run 3, per
#    tools/release/gate/README.md, and the panel assertion now says 3 too)
#
# Exit 3 is deliberate: the build under test was never reached, so it must never be published on the
# strength of this run and must never be blamed by it either.
#
# Env:
#   CONTROL_APK  the APK of a build that passes this gate on this image (required)
#   BUILD_APK    the APK under test (required)
#   OUT          evidence directory (default /tmp/lucid-control-pair)
#   GATE_SCRIPT  the per-build gate (default lucid-android-src/gate/control-gate.sh)
#   MIDTASK_SCRIPT the panel assertion (default lucid-android-src/gate/panel-midtask-gate.sh)
set -u
OUT="${OUT:-/tmp/lucid-control-pair}"
# defaulted-input-ok: names this repo's own per-build gate, and the guard a few lines below exits 3
# when the file is absent, so a missing input cannot become a plausible run of something else.
GATE_SCRIPT="${GATE_SCRIPT:-lucid-android-src/gate/control-gate.sh}"
# defaulted-input-ok: the same rule as GATE_SCRIPT above: this repo's own panel assertion, held by
# the same existence guard.
MIDTASK_SCRIPT="${MIDTASK_SCRIPT:-lucid-android-src/gate/panel-midtask-gate.sh}"
CONTROL_APK="${CONTROL_APK:?set CONTROL_APK to the APK of a build known to pass this gate}"
BUILD_APK="${BUILD_APK:?set BUILD_APK to the APK under test}"
for SCRIPT in "$GATE_SCRIPT" "$MIDTASK_SCRIPT"; do
  [ -f "$SCRIPT" ] || { echo "COULD-NOT-RUN: $SCRIPT is not there, so the gate never ran it"; exit 3; }
done
mkdir -p "$OUT/control" "$OUT/build" "$OUT/midtask" "$OUT/midtask-control"
note() { echo "  $*"; }

# What a leg failed on, as comparable lines. This guard used to compare two exit codes and call a match "same
# behaviour", which run 48444109051 showed is a claim the run did not measure: the control failed to bring the
# panel back after a task and could not start one at 360, while the build under test took the screen for a task
# nothing had started. Both exit 1, different defects. So the reason lines are compared, with the volatile parts
# stripped: the width label, and the detail after the first colon or dash, which names a window or a file and
# differs run to run.
# The lines a leg failed on, verbatim, minus its own summary count: "N check(s) do not hold (...)" counts checks
# rather than naming a reason, and it differs between two builds that failed for the same reason (0 panels read
# against 2), so leaving it in would make one defect look like two.
fail_lines_of() {
  sed -n 's/^FAIL: //p' "$1" | grep -v '^[0-9][0-9]* check(s) do not hold' || true
}
last_line_of() { grep -v '^[[:space:]]*$' "$1" | tail -1 | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//'; }
reasons_of() {
  local out
  out=$(fail_lines_of "$1" | sed -e 's/[[:space:]]*([0-9][0-9][0-9])//g' | sed -e 's/[[:space:]]*:.*$//' -e 's/[[:space:]]*-.*$//' | sed -e 's/[[:space:]]*$//' | sort -u)
  if [ -z "$out" ]; then
    # A leg can fail without a FAIL line - cut off, or out before its first check. The last line it printed is
    # what it said on the way out, and a leg with no reason is not the same as a leg that failed for none.
    out=$(last_line_of "$1")
  fi
  printf '%s\n' "$out"
}
# Printed, not just counted: a reader of a red row needs what each build actually said, and a leg that failed
# without a FAIL line has to show the words it left instead of an empty list.
print_fails() {
  if [ -n "$(fail_lines_of "$1")" ]; then
    fail_lines_of "$1" | sed "s/^/$2/"
  else
    echo "${2}no FAIL line; the last thing it printed was: $(last_line_of "$1")"
  fi
}

# The rules that decide what this gate asserts are proven before they judge a build. A gate whose own
# classifier is broken cannot say anything about LUCID, and its failure is the instrument's, not the
# build's - so it stops here, exit 3, rather than after ninety seconds of waiting for a task it could
# never have classified. The self-test was written for 48429872812 and until now nothing in CI ran it.
if bash "$MIDTASK_SCRIPT" --selftest; then
  note "the panel assertion's own rules pass"
else
  echo "COULD-NOT-RUN: the panel assertion's own self-test failed, so this gate cannot judge a build"
  exit 3
fi

echo "== the control build: a build that passes this gate on this image"
note "control apk: $CONTROL_APK ($(sha256sum "$CONTROL_APK" 2>/dev/null | cut -d' ' -f1))"
APK="$CONTROL_APK" OUT="$OUT/control" bash "$GATE_SCRIPT"
CONTROL_EXIT=$?
echo "  control exit: $CONTROL_EXIT"
case "$CONTROL_EXIT" in
  0) note "the control build passed, so this image and this script can measure phone control" ;;
  3)
    echo
    echo "COULD-NOT-RUN: the control build could not be measured on this image (exit 3). The instrument never got its input, so this run says nothing about the build under test either way. Exit 3."
    exit 3 ;;
  *)
    echo
    echo "COULD-NOT-RUN: a build known to pass this gate failed on it (exit $CONTROL_EXIT), so the instrument is not trustworthy and a red on the build under test would mean nothing. Exit 3."
    exit 3 ;;
esac

echo
echo "== the panel mid-task, with the control build installed"
# The panel assertion runs on the control FIRST, while the control is still installed from its own gate
# run above. Without that, a red on this row cannot be told apart from behaviour both builds share: run
# 48441840945 (10 December) failed "the panel took the screen for a task it did not start" on the build
# under test with no control beside it, so that red was evidence about neither build. Whoever reads this
# row now reads two exits.
OUT="$OUT/midtask-control" bash "$MIDTASK_SCRIPT" 2>&1 | tee "$OUT/midtask-control.log"
MIDCTL_EXIT=${PIPESTATUS[0]}
echo "  panel mid-task (control) exit: $MIDCTL_EXIT"

echo
echo "== the build under test"
note "build apk: $BUILD_APK ($(sha256sum "$BUILD_APK" 2>/dev/null | cut -d' ' -f1))"
APK="$BUILD_APK" OUT="$OUT/build" bash "$GATE_SCRIPT"
BUILD_EXIT=$?
echo "  build exit: $BUILD_EXIT"
case "$BUILD_EXIT" in
  0) note "the build under test passed every check the control passed" ;;
  3)
    echo
    echo "FAIL: the control build could read the screen on this image and this build could not (exit 3), so the accessibility path is broken in this build. That is the one shape where a could-not-run on the build under test is evidence. Exit 1."
    exit 1 ;;
  *)
    echo
    echo "FAIL: the build under test failed $BUILD_EXIT against a control that passed on the same image. Exit 1."
    exit 1 ;;
esac

echo
echo "== the panel mid-task, with the build under test installed"
OUT="$OUT/midtask" bash "$MIDTASK_SCRIPT" 2>&1 | tee "$OUT/midtask.log"
MID_EXIT=${PIPESTATUS[0]}
echo "  panel mid-task exit: $MID_EXIT"
# Two exits, one row. A row measured on the build under test alone cannot say whether the build
# regressed: the same behaviour may be what the control does too, and the control is a build that has
# already shipped. So the four shapes are named here, and the last one is the only regression.
if [ "$MIDCTL_EXIT" -eq 3 ] || [ "$MID_EXIT" -eq 3 ]; then
  echo
  echo "COULD-NOT-RUN: the panel assertion was not measured on $( [ "$MIDCTL_EXIT" -eq 3 ] && echo 'the control build' || echo 'the build under test' ) (exit 3), so this row says nothing about either build. Exit 3."
  exit 3
fi
case "$MID_EXIT:$MIDCTL_EXIT" in
  0:0) note "the panel showed the task and not the setup block while a task ran, on both the control and the build under test"
       PREEXISTING=0 ;;
  0:*) note "the panel assertion passes on the build under test and failed on the control (exit $MIDCTL_EXIT) - the build is better than the control here, and this is not a failure"
       PREEXISTING=0 ;;
  *:0) echo
       echo "FAIL: the panel assertion passes on the control (exit 0) and fails on the build under test (exit $MID_EXIT). That is a regression in this build, and it is the shape this row exists for. Exit 1."
       exit 1 ;;
  *)
    CTL_REASONS=$(reasons_of "$OUT/midtask-control.log")
    BLD_REASONS=$(reasons_of "$OUT/midtask.log")
    if [ "$CTL_REASONS" = "$BLD_REASONS" ]; then
      note "PRE-EXISTING ON BOTH BUILDS: the panel assertion fails on the control (exit $MIDCTL_EXIT) and on the build under test (exit $MID_EXIT), on the same reasons. Same behaviour on a build that has already shipped, so this is not a regression in the build under test - it is a behaviour both builds share, it is a finding in its own right, and it is named here rather than dropped."
      print_fails "$OUT/midtask-control.log" "    shared reason: "
      PREEXISTING=1
      REASONS_DIFFER=0
    else
      echo
      echo "FAIL: REASONS DIFFER: both builds fail the panel assertion, and not on the same failure. A shared exit code is not evidence that the two builds behave alike, so this is not called pre-existing."
      echo "  control ($MIDCTL_EXIT) failed on:"
      print_fails "$OUT/midtask-control.log" "    - "
      echo "  build under test ($MID_EXIT) failed on:"
      print_fails "$OUT/midtask.log" "    - "
      echo "  At least one of these is a failure mode the shipped build does not have, which is what this row exists to notice. reasons_differ=1: the build does not publish on this row until someone has said which failure mode is acceptable, and until then neither 'pre-existing' nor 'not a regression' is a sentence this run supports. Exit 1."
      exit 1
    fi ;;
esac

echo
# PREEXISTING is assigned by every arm of the case above, so it is read bare: a fallback here would let a
# case that set nothing print a clean PASS, and this is the flag that says whether the row above was
# already red on a build that shipped.
if [ "$PREEXISTING" = 1 ]; then
  echo "PASS: the control build and the build under test both passed, and the panel assertion was measured on both - with the row above pre-existing on both builds on the same reasons, not a regression. preexisting=1 reasons_differ=0 Exit 0."
else
  echo "PASS: the control build and the build under test both passed, and the panel assertion was measured on both. preexisting=0 reasons_differ=0 Exit 0."
fi
exit 0

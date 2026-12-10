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
mkdir -p "$OUT/control" "$OUT/build" "$OUT/midtask"
note() { echo "  $*"; }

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
OUT="$OUT/midtask" bash "$MIDTASK_SCRIPT"
MID_EXIT=$?
echo "  panel mid-task exit: $MID_EXIT"
case "$MID_EXIT" in
  0) note "the panel showed the task and not the setup block while a task ran" ;;
  3)
    echo
    echo "COULD-NOT-RUN: the build under test passed the control gate, and the panel assertion was never taken (exit 3), so one thing this gate is for was not measured. Exit 3."
    exit 3 ;;
  *)
    echo
    echo "FAIL: the panel assertion failed (exit $MID_EXIT) on a build that passed the control gate. Exit 1."
    exit 1 ;;
esac

echo
echo "PASS: the control build and the build under test both passed, and the panel assertion was measured. Exit 0."
exit 0

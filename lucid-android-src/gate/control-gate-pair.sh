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
#   control FAILs a leg, build PASSES it             -> 3  NOT MEASURED: better than the control is not a pass
#                                                          when no build on this image has passed that leg
#   ...unless every row the control failed is         -> 0  PASS, named fixture-proven: those rows have no
#   fixture-proven (panel-after, start)                     known-good build because 1.9.97 fails them itself,
#                                                          so a recorded screen that passes and one that fails
#                                                          are their known-good, and the build still has to pass
#                                                          the row live, in this run, with its dumps kept
#   both FAIL, same reasons                          -> 0  PASS with preexisting=1: one behaviour, already shipped
#   both FAIL, different reasons                     -> 3  NOT MEASURED with reasons_differ=1: two defects, not
#                                                          one. The panel leg has no known-good in that run, so
#                                                          it cannot be called a regression - but a build whose
#                                                          failure mode is not the control's does not publish
#                                                          until someone says which mode is acceptable
#   panel assertion not measured on the control      -> 3  NOT MEASURED: that leg has no known-good, so nothing
#                                                          it says about the build under test is a verdict
#   (exit 2 was this pair's old reading of that case; the repo spells could-not-run 3, per
#    tools/release/gate/README.md, and the panel assertion now says 3 too)
#
# Every leg has its own known-good - the control's run of the same leg, on the same image, minutes earlier,
# except the two rows no shipped build can pass, whose known-good is a fixture pair (see below) -
# and the verdict line names each leg's state, so a leg the control also failed is visible as having no
# known-good and is excluded from the comparison instead of being counted against the build. Run 48457803021
# printed "the build under test failed 1 against a control that passed" while the panel assertion had failed
# on the control as well and the build's panel legs had never run at all.
#
# Exit 3 is deliberate: the build under test was never reached, so it must never be published on the
# strength of this run and must never be blamed by it either.
#
# Env:
#   CONTROL_APK  the APK of a build that passes this gate on this image (required)
#   BUILD_APK    the APK under test (required)
#   OUT          evidence directory (default /tmp/lucid-control-pair)
#   PAIR_GATE_SCRIPT     the per-build gate (default lucid-android-src/gate/control-gate.sh)
#   PAIR_MIDTASK_SCRIPT  the panel assertion (default lucid-android-src/gate/panel-midtask-gate.sh)
#
# The names are prefixed for a reason. The harness that runs this script (.github/actions/android-emu) exports
# GATE_SCRIPT as the WHOLE command line it was handed, so one name meant two things: a path here, a command
# there. On 14 Dec that made this pair exit 3 with "COULD-NOT-RUN: set +e; timeout 4800 bash ... is not there,
# so the gate never ran it" on both drives - the control gate could not measure at all, which is why 1.10.37's
# APK is still a draft. An inherited GATE_SCRIPT is now named and ignored instead of obeyed.
set -u
OUT="${OUT:-/tmp/lucid-control-pair}"
# defaulted-input-ok: names this repo's own per-build gate, and the guard a few lines below exits 3
# when the file is absent, so a missing input cannot become a plausible run of something else.
PAIR_GATE_SCRIPT="${PAIR_GATE_SCRIPT:-lucid-android-src/gate/control-gate.sh}"
# defaulted-input-ok: the same rule as PAIR_GATE_SCRIPT above: this repo's own panel assertion, held by
# the same existence guard.
PAIR_MIDTASK_SCRIPT="${PAIR_MIDTASK_SCRIPT:-lucid-android-src/gate/panel-midtask-gate.sh}"
if [ -n "${GATE_SCRIPT:-}" ]; then
  echo "note: GATE_SCRIPT is set here to '${GATE_SCRIPT}' - the harness exports the whole command line under that name. This script reads PAIR_GATE_SCRIPT and PAIR_MIDTASK_SCRIPT, so the inherited value is ignored rather than treated as a path."
fi
CONTROL_APK="${CONTROL_APK:?set CONTROL_APK to the APK of a build known to pass this gate}"
BUILD_APK="${BUILD_APK:?set BUILD_APK to the APK under test}"
for SCRIPT in "$PAIR_GATE_SCRIPT" "$PAIR_MIDTASK_SCRIPT"; do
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

# The decision table this script runs on is itself a test (tests/lucid-control-gate-pair.sh), and until now
# it lived in a workflow of its own that nothing watched: on 10 December one of its rows was red - exit 1
# against an expected 0 - and no run said so. A red in the harness's own tests that no run surfaces is a
# check whose result nobody receives, which is the same defect as a row that cannot go red. So it runs here,
# before this gate judges anything, and a red row stops the run with that row's name.
#
# PAIR_TEST_DEPTH keeps this from recursing: the decision table runs this script with stubs, and those runs
# must not run the table again.
if [ "${PAIR_TEST_DEPTH:-0}" -eq 0 ]; then
  # No default is substituted for a missing input here. The override starts empty - which is the script
  # saying what it does when no override arrives - and the path this gate runs the table from is then set
  # from this script's own location and stopped on if it is not there. A defaulted path that feeds a run is
  # a path that measures nothing while looking configured.
  PAIR_TEST_SCRIPT="${PAIR_TEST_SCRIPT-}"
  if [ -z "$PAIR_TEST_SCRIPT" ]; then
    PAIR_TEST_SCRIPT="$(dirname "$0")/../../tests/lucid-control-gate-pair.sh"
  fi
  if [ ! -f "$PAIR_TEST_SCRIPT" ]; then
    echo "COULD-NOT-RUN: $PAIR_TEST_SCRIPT is not there, so the decision table this gate runs on was never proven. Exit 3."
    exit 3
  fi
  if PAIR_TEST_DEPTH=1 bash "$PAIR_TEST_SCRIPT"; then
    note "the pair gate's own decision table passes"
  else
    echo
    echo "COULD-NOT-RUN: the pair gate's own decision table has a red row - the row and what it said are above, and it is named there. A gate whose own rules are red cannot judge a build, and this is the instrument, not LUCID. Exit 3."
    exit 3
  fi
  echo
fi

# Two rows cannot be paired against 1.9.97, the only shipped build, because 1.9.97 fails them itself:
#
#   panel-after  - it presses the switch on the Wi-Fi Settings screen and leaves the person there instead of
#                  coming back to its panel (run 48461507111, six reads of WifiSettingsActivity in front).
#   start        - at 360 it showed the setup block instead of its Start button, so no task could be put in
#                  flight (same run: "the panel never showed 'Start the task' in 4 reads with scrolling").
#
# A build that cannot pass a row cannot be that row's known-good, so neither row has a known-good build. What
# they have instead is a fixture pair: a recorded screen that passes and a recorded screen that fails, replayed
# through the same decision the gate runs (lucid-android-src/gate/fixtures/panel-after/cases.txt, run by the
# panel gate's --selftest, which this pair runs before it judges anything). That proves the check can say yes
# and can say no. It does not prove a release: the build under test still has to pass the row live, in this run,
# and the run keeps its own dumps so the pass can be replayed.
#
# So a row established this way is named fixture-proven, never as a pair that happened, and 1.9.97 keeps its
# planted-negative status for both rows - it stays out of their control slot permanently.
fixture_proven_reason() {
  printf '%s\n' "$1" | grep -Eq 'after the task the window in front|does not carry the task it just ran|the panel never showed .Start the task'
}
# The control's failures that are NOT on a fixture-proven row. If none are left, the leg's only failures are
# rows no shipped build can pass, and the build's own pass on them is judged on the fixtures.
# A row can be pairable at one width and not another - start is exactly that: 1.9.97 does show Start at 412,
# so a pair was possible there, and at 360 it shows the setup block, so no pair was possible there. A reader
# who sees only "fixture-proven" cannot tell whether a comparison that could have been made was skipped, so
# the line says which width had a pair and which did not.
fixture_proven_note() {
  local line notes=""
  while IFS= read -r line; do
    [ -n "$line" ] || continue
    case "$line" in
      *"after the task the window in front"*|*"does not carry the task it just ran"*)
        notes="$notes; panel-after: no pair at either width - 1.9.97 never returns to its panel after a task, so it fails the row at 412 and 360 alike" ;;
      *"never showed"*"Start the task"*|*"never showed"*Start*)
        notes="$notes; start: pair possible at 412 (1.9.97 shows Start there), not at 360 (it shows the setup block, so Start is never on screen), so fixture-proven at both widths" ;;
      *) notes="$notes; $(printf '%s' "$line" | cut -c1-80): fixture-proven" ;;
    esac
  done <<EOF3
$(reasons_of "$OUT/midtask-control.log")
EOF3
  printf '%s' "${notes#; }"
}
control_pair_reasons() {
  local line
  while IFS= read -r line; do
    [ -n "$line" ] || continue
    fixture_proven_reason "$line" && continue
    printf '%s\n' "$line"
  done <<EOF2
$(reasons_of "$OUT/midtask-control.log")
EOF2
}

# The rules that decide what this gate asserts are proven before they judge a build. A gate whose own
# classifier is broken cannot say anything about LUCID, and its failure is the instrument's, not the
# build's - so it stops here, exit 3, rather than after ninety seconds of waiting for a task it could
# never have classified. The self-test was written for 48429872812 and until now nothing in CI ran it.
if bash "$PAIR_MIDTASK_SCRIPT" --selftest; then
  note "the panel assertion's own rules pass"
else
  echo "COULD-NOT-RUN: the panel assertion's own self-test failed, so this gate cannot judge a build"
  exit 3
fi

echo "== the control build: a build that passes this gate on this image"
note "control apk: $CONTROL_APK ($(sha256sum "$CONTROL_APK" 2>/dev/null | cut -d' ' -f1))"
APK="$CONTROL_APK" OUT="$OUT/control" bash "$PAIR_GATE_SCRIPT"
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
OUT="$OUT/midtask-control" bash "$PAIR_MIDTASK_SCRIPT" 2>&1 | tee "$OUT/midtask-control.log"
MIDCTL_EXIT=${PIPESTATUS[0]}
echo "  panel mid-task (control) exit: $MIDCTL_EXIT"

echo
echo "== the build under test"
note "build apk: $BUILD_APK ($(sha256sum "$BUILD_APK" 2>/dev/null | cut -d' ' -f1))"
APK="$BUILD_APK" OUT="$OUT/build" bash "$PAIR_GATE_SCRIPT"
BUILD_EXIT=$?
echo "  build exit: $BUILD_EXIT"

# Two legs are compared in this pair, and each has its own known-good: the gate script, whose known-good is
# the control's run of the same script above, and the panel assertion, whose known-good is the control's own
# run of it a few minutes ago. A leg the control also failed has no known-good in this run, so a failure on
# that leg is not evidence against the build - it is a leg nobody passed, and it is excluded from the
# comparison and named in the verdict line.
#
# Run 48457803021 is why this is spelled out. Its verdict read "FAIL: the build under test failed 1 against a
# control that passed on the same image", while the panel assertion had failed on the control too - that leg
# had no known-good at all - and the build's own panel legs never ran, because the gate-script failure exited
# before them. A reader of that line would have taken the whole row for a build regression.
GATE_STATE=pass
case "$BUILD_EXIT" in
  0) note "the build under test passed every check the control passed" ;;
  3) GATE_STATE=could_not_run
     note "the build under test could not read the screen (exit 3) where the control read it, which on this leg is evidence" ;;
  *) GATE_STATE=fail ;;
esac

echo
echo "== the panel mid-task, with the build under test installed"
# Run even when the gate script has already failed: a leg that is not run cannot be excluded on its merits,
# and the reader of a red row needs the build's own panel lines beside the control's.
OUT="$OUT/midtask" bash "$PAIR_MIDTASK_SCRIPT" 2>&1 | tee "$OUT/midtask.log"
MID_EXIT=${PIPESTATUS[0]}
echo "  panel mid-task exit: $MID_EXIT"

PREEXISTING=0
REASONS_DIFFER=0
PANEL_KNOWN_GOOD=yes
PANEL_STATE=pass
PANEL_WHY="the panel assertion passed on the control and on the build under test"
if [ "$MIDCTL_EXIT" -eq 0 ]; then
  case "$MID_EXIT" in
    0) PANEL_STATE=pass ;;
    3) PANEL_STATE=not_measured
       PANEL_WHY="the panel assertion was not measured on the build under test (exit 3), where the control read it" ;;
    *) PANEL_STATE=fail
       PANEL_WHY="the panel assertion passes on the control and fails on the build under test (exit $MID_EXIT), which is a regression in this build" ;;
  esac
else
  # The control failed this assertion too, so this run has no build that passes it. The leg is excluded from
  # the comparison and named as having no known-good in the verdict line; what the two builds said is still
  # printed and still graded for whether they failed alike, because two failure modes are worth knowing about
  # even when neither can be called a regression.
  PANEL_KNOWN_GOOD=no
  if [ "$MIDCTL_EXIT" -eq 3 ]; then
    # The control's own run of the panel assertion could not look, so this leg has no reading on either
    # build and nothing to compare. Named as such, and not a word about the build under test.
    PANEL_STATE=excluded
    PANEL_WHY="the panel assertion was not measured on the control build (exit 3), so this leg has no known-good and is excluded - whatever the build under test did here, nothing passed it"
  elif [ "$MID_EXIT" -eq 0 ] && [ -z "$(control_pair_reasons)" ]; then
    # The build passed the whole leg, and the control's failures are all on the fixture-proven row.
    PANEL_STATE=fixture_proven
    PANEL_WHY="the build under test passed the panel leg, and every row the control failed is fixture-proven rather than paired (no shipped build passes it; 1.9.97 is the recorded negative): $(reasons_of "$OUT/midtask-control.log" | tr '\n' ';')"
  elif [ "$MID_EXIT" -eq 3 ]; then
    PANEL_STATE=excluded
    PANEL_WHY="the panel assertion was not measured on the build under test either (exit 3), and the control failed it too (exit $MIDCTL_EXIT), so this leg has no known-good and is excluded"
  elif [ "$MID_EXIT" -eq 0 ]; then
    # The build passes a leg the control failed. That is not a regression, and it is not a pass either: no
    # build on this image has been shown to pass this leg, so "it works here" is a claim nothing beside it
    # supports. It publishes nothing and blames nobody - the same shape as two different failures - until
    # something known-good passes the leg.
    PANEL_STATE=excluded
    PANEL_WHY="the panel assertion passes on the build under test and failed on the control (exit $MIDCTL_EXIT), so the build is better than the control here - but no build on this image has passed this leg, so it has no known-good and is excluded: it publishes nothing and blames nobody"
  else
    CTL_REASONS=$(reasons_of "$OUT/midtask-control.log")
    BLD_REASONS=$(reasons_of "$OUT/midtask.log")
    echo "  control ($MIDCTL_EXIT) failed on:"
    print_fails "$OUT/midtask-control.log" "    - "
    echo "  build under test ($MID_EXIT) failed on:"
    print_fails "$OUT/midtask.log" "    - "
    if [ "$CTL_REASONS" = "$BLD_REASONS" ]; then
      PREEXISTING=1
      PANEL_STATE=preexisting
      PANEL_WHY="the panel assertion fails on the control (exit $MIDCTL_EXIT) and on the build under test (exit $MID_EXIT) on the same reasons - one behaviour, already shipped, with no known-good in this run and therefore not counted as a regression"
    else
      REASONS_DIFFER=1
      PANEL_STATE=excluded
      PANEL_WHY="both builds fail the panel assertion and not on the same failure (control exit $MIDCTL_EXIT, build exit $MID_EXIT) - with no known-good this leg is excluded, and the build does not publish on two failure modes nobody has called acceptable"
      # Said here, where the verdict is read, because run 48464589952 put the same build in both slots and the
      # two slots still failed on different rows: 1.9.97 has more than one defect and the 360 leg stops at
      # whichever one it reaches first. Read in a month, "the two slots failed differently" would look like a
      # finding about a build.
      note "a build with more than one defect can fail differently in two slots, so 'the two slots failed differently' is not evidence about either build - only a named row failing in a named slot is"
    fi
  fi
fi

# The verdict, composed from the two legs rather than from whichever one exited first. A failure counts only
# on a leg that has a known-good: a leg the control also failed cannot make a red, and a run whose only
# trouble is on such a leg publishes nothing and blames nobody.
LEGS="gate=${GATE_STATE}(known-good: the control passed it) panel=${PANEL_STATE}"
if [ "$PANEL_KNOWN_GOOD" = no ]; then
  LEGS="$LEGS(no known-good in this run: the control failed it, so it is excluded from the comparison)"
fi
# Which gate judged this build, not only which build: the gate changes too, and a verdict that names the
# build's commit but not its own cannot be compared with a later run. Read from the checkout this run is on;
# a tree without git says unknown rather than a plausible-looking sha.
GATE_COMMIT=$(git -C "$(dirname "$0")" rev-parse --short HEAD 2>/dev/null || echo unknown)
IDENT="gate_commit=${GATE_COMMIT} sdk=$(adb shell getprop ro.build.version.sdk 2>/dev/null | tr -d '\r') control_exit=$CONTROL_EXIT build_exit=$BUILD_EXIT panel_control_exit=$MIDCTL_EXIT panel_build_exit=$MID_EXIT"

echo
if [ "$GATE_STATE" = could_not_run ]; then
  echo "FAIL: the control build could read the screen on this image and this build could not (exit 3), so the accessibility path is broken in this build. That is the one shape where a could-not-run on the build under test is evidence, and this leg has a known-good. legs: $LEGS. $IDENT. Exit 1."
  exit 1
fi
if [ "$GATE_STATE" = fail ]; then
  echo "FAIL: the gate script failed on the build under test, where the control passed it on the same image, and that leg has a known-good. legs: $LEGS. $IDENT. Exit 1."
  exit 1
fi
if [ "$PANEL_STATE" = fail ]; then
  echo "FAIL: $PANEL_WHY. legs: $LEGS. $IDENT. Exit 1."
  exit 1
fi
if [ "$PANEL_STATE" = excluded ] || [ "$PANEL_STATE" = not_measured ]; then
  echo "NOT MEASURED: nothing failed on a leg with a known-good, and one leg was not compared - $PANEL_WHY. legs: $LEGS. $IDENT. Nothing here is a verdict on the build under test, and it must not be published on this run. Exit 3."
  exit 3
fi
if [ "$PANEL_STATE" = fixture_proven ]; then
  echo "PASS: the build under test passed the panel leg, and every row the control failed is fixture-proven - established by fixtures rather than by a pair: a recorded screen that passes and one that fails prove the check both ways, and this run's own dumps are kept so the pass can be replayed. rows: $(fixture_proven_note). legs: $LEGS. preexisting=0 reasons_differ=0 $IDENT. Exit 0."
  exit 0
fi
if [ "$PANEL_STATE" = preexisting ]; then
  echo "PASS: the control build and the build under test both passed the gate script, and the panel assertion was measured on both - with that row pre-existing on both builds on the same reasons, not a regression. legs: $LEGS. preexisting=1 reasons_differ=0 $IDENT. Exit 0."
else
  echo "PASS: the control build and the build under test both passed, and the panel assertion was measured on both. legs: $LEGS. preexisting=0 reasons_differ=0 $IDENT. Exit 0."
fi
exit 0

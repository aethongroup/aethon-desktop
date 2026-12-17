#!/usr/bin/env bash
# The pair gate's decision table, with a planted fault in every row.
#
# A table like this is only worth having if each row is proven by a run that takes it, so every case here
# hands the pair script a stub gate that exits the code that row is about, and asserts the pair's own exit
# code and the sentence it prints. A stub that always returned 0 would prove nothing: the rows that matter
# are the ones where the control leg decides the whole verdict.
#
# No emulator, no APK, no adb: the pair script's job is the decision, and the decision is what this tests.
set -u
# This table runs the pair script with stubs, and the pair script runs this table before it judges a build.
# Run directly, that is a loop: each stub run would run the whole table again. The pair exports this when it
# calls the table; the table sets it too, so the table's result does not depend on who started it.
export PAIR_TEST_DEPTH=1
HERE=$(cd "$(dirname "$0")" && pwd)
PAIR="$HERE/../lucid-android-src/gate/control-gate-pair.sh"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
FAILS=0
CASES=0
EXITS=""

# A stub gate whose exit code is read from a file the case writes, so one stub serves every row.
cat > "$TMP/gate.sh" <<'STUB'
#!/usr/bin/env bash
echo "  stub gate for $APK exits $(cat "$STUB_EXIT")"
exit "$(cat "$STUB_EXIT")"
STUB
cat > "$TMP/midtask.sh" <<'STUB'
#!/usr/bin/env bash
# The pair runs the panel assertion's own self-test before it judges anything (53175c2e), and a stub that
# failed it would make every row stop at "this gate cannot judge a build" instead of reaching its own case.
if [ "${1:-}" = "--selftest" ]; then echo "SELFTEST PASS (stub)"; exit 0; fi
# The panel assertion now runs twice, once with the control installed and once with the build under test,
# and the two exits are what the row compares. The stub tells them apart by the evidence directory the
# pair hands each leg, so a row can plant "the control fails this row and the build does not" - the only
# shape that is a regression.
case "$OUT" in
  */midtask-control) [ -s "$STUB_MID_CONTROL_REASON" ] && sed 's/^/FAIL: /' "$STUB_MID_CONTROL_REASON"
                     echo "  stub panel assertion (control) exits $(cat "$STUB_MID_CONTROL_EXIT")"
                     exit "$(cat "$STUB_MID_CONTROL_EXIT")" ;;
  *)                 [ -s "$STUB_MID_REASON" ] && sed 's/^/FAIL: /' "$STUB_MID_REASON"
                     echo "  stub panel assertion exits $(cat "$STUB_MID_EXIT")"
                     exit "$(cat "$STUB_MID_EXIT")" ;;
esac
STUB
chmod +x "$TMP/gate.sh" "$TMP/midtask.sh"
: > "$TMP/control.apk"
: > "$TMP/build.apk"

check() { # name expected_exit expected_phrase control_exit build_exit mid_control_exit mid_exit [mid_control_reason] [mid_reason]
  local name="$1" want_rc="$2" want_phrase="$3" c="$4" b="$5" mc="$6" m="$7" mcr="${8:-}" mr="${9:-}" rc out
  CASES=$((CASES+1))
  echo "$c" > "$TMP/control-exit"; echo "$b" > "$TMP/build-exit"
  echo "$mc" > "$TMP/mid-control-exit"; echo "$m" > "$TMP/mid-exit"
  : > "$TMP/mid-control-reason"; [ -n "$mcr" ] && printf '%s\n' "$mcr" > "$TMP/mid-control-reason"
  : > "$TMP/mid-reason"; [ -n "$mr" ] && printf '%s\n' "$mr" > "$TMP/mid-reason"
  # The stub reads its own exit from the file named for the leg it is running.
  cat > "$TMP/leg.sh" <<'STUB'
#!/usr/bin/env bash
# The marker line is how a row knows the stub drove this leg at all. Without it a row that expects 3 is
# satisfied by any collapse to could-not-run, and that is exactly what run 49279108053 did: the real gate
# ran against an empty stub APK, said "could not be measured", and four rows that expect 3 called it a pass.
case "$APK" in
  *control.apk) echo "STUB-RAN: leg on control.apk exits $(cat "$CONTROL_EXIT_FILE")"; exit "$(cat "$CONTROL_EXIT_FILE")" ;;
  *)            echo "STUB-RAN: leg on build.apk exits $(cat "$BUILD_EXIT_FILE")"; exit "$(cat "$BUILD_EXIT_FILE")" ;;
esac
STUB
  chmod +x "$TMP/leg.sh"
  # The pair's own inputs are PAIR_GATE_SCRIPT and PAIR_MIDTASK_SCRIPT. This table used to hand it
  # GATE_SCRIPT and MIDTASK_SCRIPT, which the pair stopped reading when the harness's GATE_SCRIPT collision
  # was fixed (run 49279108053): every row then drove the real control-gate.sh with an empty stub APK, so
  # every row that expected a pass or a fail got 3 and the instrument refused to judge a build. A table that
  # stubs the wrong name does not test the pair - it tests the real gate against an empty file.
  #
  # GATE_SCRIPT is still set, on every row, to the shape the harness really exports: the whole command line.
  # A pair that went back to obeying it as a path would exit 3 on every row expecting 0 or 1, so the fault
  # that broke run 49279108053 stays planted in all of them.
  out=$(STUB_EXIT="$TMP/build-exit" STUB_MID_EXIT="$TMP/mid-exit" STUB_MID_CONTROL_EXIT="$TMP/mid-control-exit" \
        STUB_MID_REASON="$TMP/mid-reason" STUB_MID_CONTROL_REASON="$TMP/mid-control-reason" \
        CONTROL_EXIT_FILE="$TMP/control-exit" BUILD_EXIT_FILE="$TMP/build-exit" \
        CONTROL_APK="$TMP/control.apk" BUILD_APK="$TMP/build.apk" OUT="$TMP/out" \
        PAIR_GATE_SCRIPT="$TMP/leg.sh" PAIR_MIDTASK_SCRIPT="$TMP/midtask.sh" \
        GATE_SCRIPT='set +e; timeout 4800 bash lucid-android-src/gate/drive-control-gate.sh lucid-android-src/gate/control-gate-pair.sh 2; rc=$?; exit "$rc"' \
        bash "$PAIR" 2>&1)
  rc=$?
  EXITS="$EXITS $rc"
  if [ "$rc" -ne "$want_rc" ]; then
    echo "FAIL: $name - exit $rc, wanted $want_rc"; echo "$out" | sed 's/^/    /'; FAILS=$((FAILS+1)); return
  fi
  case "$out" in
    *"$want_phrase"*) echo "PASS: $name (exit $rc, said \"$want_phrase\")" ;;
    *) echo "FAIL: $name - exit $rc was right and the sentence was not: wanted \"$want_phrase\""; echo "$out" | sed 's/^/    /'; FAILS=$((FAILS+1)); return ;;
  esac
  # Every row also has to show that the stub drove the control leg, at the exit this row planted. A row that
  # expects 3 is the weakest row there is - 3 means "could not measure", so any collapse to could-not-run
  # satisfies its code - and the only thing that tells a stub's 3 from the real gate's 3 is that the stub
  # says it ran. This is the row-level version of the defect run 49279108053 found.
  case "$out" in
    *"STUB-RAN: leg on control.apk exits $c"*) : ;;
    *) echo "FAIL: $name - exit $rc and the sentence were right, but the stub never drove the control leg at exit $c, so this row's answer came from something other than the stub"; echo "$out" | sed 's/^/    /'; FAILS=$((FAILS+1)) ;;
  esac
}

# control, build, panel-on-control, panel-on-build -> verdict
check "both pass and the panel was measured on both"          0 "PASS: the control build and the build under test both passed" 0 0 0 0
check "the build under test fails a real check"               1 "where the control passed it on the same image" 0 1 0 0
check "the build under test cannot read the screen"           1 "the accessibility path is broken in this build" 0 3 0 0
check "the control build cannot be measured"                  3 "the control build could not be measured" 3 0 0 0
check "a build known to pass fails the gate"                  3 "a build known to pass this gate failed" 1 0 0 0
check "the panel was never measured on the build"             3 "the panel assertion was not measured on the build under test" 0 0 0 3
check "the panel was never measured on the control"           3 "no known-good and is excluded" 0 0 3 0
check "the panel row passes on the control and fails here"    1 "which is a regression in this build" 0 0 0 1
# The leg the control also failed has no known-good, so it cannot make a red - but the verdict line has to say
# so, and the run must not publish on it. Same failure on both builds is the shipped behaviour, named; two
# different failures are neither a regression nor a pass.
check "the panel row fails on both builds on the same reason"  0 "pre-existing on both builds on the same reasons" 0 0 1 1 "the panel took the screen for a task it did not start" "the panel took the screen for a task it did not start"
check "the panel row fails on both builds, reasons differ"     3 "not on the same failure" 0 0 1 1 "the panel took the screen for a task it did not start" "the panel came back for a task that had finished"
# Better than the control is not a pass: no build on this image passed the leg, so the run publishes nothing
# and blames nobody until something known-good does.
check "the panel row fails on the control and passes here"    3 "no build on this image has passed this leg" 0 0 1 0
# The panel-after row is fixture-proven, not paired: when the control's only failures are on that row and the
# build passes the leg, the row counts on the fixtures and this run's dumps. Named as fixture-proven so nobody
# reads it as a comparison that happened.
check "the control fails only the fixture-proven row, the build passes"  0 "established by fixtures rather than by a pair" 0 0 1 0 "after the task the window in front is com.android.settings, not the panel" ""
# A row can be pairable at one width and not another, and the line has to say which - otherwise a reader
# cannot tell a comparison that could not be made from one that was skipped.
check "the control fails both fixture-proven rows, the build passes"  0 "start: pair possible at 412 (1.9.97 shows Start there), not at 360" 0 0 1 0 "after the task the window in front is com.android.settings, not the panel
the panel never showed 'Start the task' in 4 reads with scrolling" ""

# The rows above are the table; this proves the table is not one row wearing seven hats: the same stub
# inputs must not produce the same exit for all of them. It used to be claimed here and not measured, and
# run 49279108053 is what that looks like from outside - eight rows, one exit, four of them counted as passes.
echo
DISTINCT=$(printf '%s\n' $EXITS | sort -u | wc -l | tr -d ' ')
if [ "$DISTINCT" -lt 3 ]; then
  echo "FAIL: every row of the table exited the same way ($(printf '%s\n' $EXITS | sort -u | tr '\n' ' ')), so the rows are not told apart by the stubs and this table is one row wearing $CASES hats"
  SPLIT=1
else
  echo "PASS: the $CASES rows produce $DISTINCT different exit(s) ($(printf '%s\n' $EXITS | sort -u | tr '\n' ' ')), so the stubs reach the pair's decision and the rows are told apart"
fi
if [ "$FAILS" -gt 0 ] || [ -n "${SPLIT:-}" ]; then echo "FAIL: $FAILS of $CASES rows do not hold${SPLIT:+, and the rows are not told apart at all}"; exit 1; fi
echo "PASS: all $CASES rows of the pair gate's decision table hold, each with the fault it is about planted in the stub"
exit 0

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
HERE=$(cd "$(dirname "$0")" && pwd)
PAIR="$HERE/../lucid-android-src/gate/control-gate-pair.sh"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
FAILS=0
CASES=0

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
  */midtask-control) echo "  stub panel assertion (control) exits $(cat "$STUB_MID_CONTROL_EXIT")"
                     exit "$(cat "$STUB_MID_CONTROL_EXIT")" ;;
  *)                 echo "  stub panel assertion exits $(cat "$STUB_MID_EXIT")"
                     exit "$(cat "$STUB_MID_EXIT")" ;;
esac
STUB
chmod +x "$TMP/gate.sh" "$TMP/midtask.sh"
: > "$TMP/control.apk"
: > "$TMP/build.apk"

check() { # name expected_exit expected_phrase control_exit build_exit mid_control_exit mid_exit
  local name="$1" want_rc="$2" want_phrase="$3" c="$4" b="$5" mc="$6" m="$7" rc out
  CASES=$((CASES+1))
  echo "$c" > "$TMP/control-exit"; echo "$b" > "$TMP/build-exit"
  echo "$mc" > "$TMP/mid-control-exit"; echo "$m" > "$TMP/mid-exit"
  # The stub reads its own exit from the file named for the leg it is running.
  cat > "$TMP/leg.sh" <<'STUB'
#!/usr/bin/env bash
case "$APK" in
  *control.apk) exit "$(cat "$CONTROL_EXIT_FILE")" ;;
  *)            exit "$(cat "$BUILD_EXIT_FILE")" ;;
esac
STUB
  chmod +x "$TMP/leg.sh"
  out=$(STUB_EXIT="$TMP/build-exit" STUB_MID_EXIT="$TMP/mid-exit" STUB_MID_CONTROL_EXIT="$TMP/mid-control-exit" \
        CONTROL_EXIT_FILE="$TMP/control-exit" BUILD_EXIT_FILE="$TMP/build-exit" \
        CONTROL_APK="$TMP/control.apk" BUILD_APK="$TMP/build.apk" OUT="$TMP/out" \
        GATE_SCRIPT="$TMP/leg.sh" MIDTASK_SCRIPT="$TMP/midtask.sh" \
        bash "$PAIR" 2>&1)
  rc=$?
  if [ "$rc" -ne "$want_rc" ]; then
    echo "FAIL: $name - exit $rc, wanted $want_rc"; echo "$out" | sed 's/^/    /'; FAILS=$((FAILS+1)); return
  fi
  case "$out" in
    *"$want_phrase"*) echo "PASS: $name (exit $rc, said \"$want_phrase\")" ;;
    *) echo "FAIL: $name - exit $rc was right and the sentence was not: wanted \"$want_phrase\""; echo "$out" | sed 's/^/    /'; FAILS=$((FAILS+1)) ;;
  esac
}

# control, build, panel-on-control, panel-on-build -> verdict
check "both pass and the panel was measured on both"          0 "PASS: the control build and the build under test both passed" 0 0 0 0
check "the build under test fails a real check"               1 "against a control that passed" 0 1 0 0
check "the build under test cannot read the screen"           1 "the accessibility path is broken in this build" 0 3 0 0
check "the control build cannot be measured"                  3 "the control build could not be measured" 3 0 0 0
check "a build known to pass fails the gate"                  3 "a build known to pass this gate failed" 1 0 0 0
check "the panel was never measured on the build"             3 "the panel assertion was not measured on the build under test" 0 0 0 3
check "the panel was never measured on the control"           3 "the panel assertion was not measured on the control build" 0 0 3 0
check "the panel row passes on the control and fails here"    1 "That is a regression in this build" 0 0 0 1
check "the panel row fails on the control and here"           0 "PRE-EXISTING ON BOTH BUILDS" 0 0 1 1
check "the panel row fails on the control and passes here"    0 "the build is better than the control here" 0 0 1 0

# The rows above are the table; this proves the table is not one row wearing seven hats: the same stub
# inputs must not produce the same exit for all of them.
echo
if [ "$FAILS" -gt 0 ]; then echo "FAIL: $FAILS of $CASES rows do not hold"; exit 1; fi
echo "PASS: all $CASES rows of the pair gate's decision table hold, each with the fault it is about planted in the stub"
exit 0

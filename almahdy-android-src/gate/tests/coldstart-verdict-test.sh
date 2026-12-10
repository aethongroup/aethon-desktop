#!/usr/bin/env bash
# The negative test for the cold-start verdict. Each case feeds the verdict a measurement and states
# the exit code and the lines it must produce. The three branches that matter: a real regression in the
# main thread has to go red, a stall on a box that cannot sample has to be quarantined rather than
# called either, and a strip that cannot sample has to say so without passing anything.
set -u
V="$(dirname "$0")/../coldstart-verdict.py"
PASS=0; FAIL=0
case_run() {
  local name="$1" want_rc="$2" want_text="$3"; shift 3
  OUT=$(python3 "$V" "$@" 2>&1); RC=$?
  if [ "$RC" = "$want_rc" ] && printf '%s' "$OUT" | grep -qF "$want_text"; then
    echo "PASS  $name  (exit $RC)"; PASS=$((PASS+1))
  else
    echo "FAIL  $name  wanted exit $want_rc containing: $want_text"; echo "$OUT" | sed 's/^/        /'
    FAIL=$((FAIL+1))
  fi
}
# 1. A healthy launch on a fast-sampling device.
case_run "main thread within the ceiling" 0 "main thread: PASS" \
  --mainthread-ms 1450 --ceiling-ms 4000 --strip-ms-per-frame 120 --strip-frames 40
# 2. A real regression: the app stalls past the ceiling, and the gate has to go red.
case_run "main thread over the ceiling goes red" 1 "main thread: FAIL" \
  --mainthread-ms 6800 --ceiling-ms 4000 --strip-ms-per-frame 120 --strip-frames 40
# 3. The emulator that cannot sample: the strip must say it is unmeasured, and the verdict must still
#    come from the main thread rather than from the strip.
case_run "strip cannot sample is unmeasured, not a pass" 0 "strip: UNMEASURED" \
  --mainthread-ms 1500 --ceiling-ms 4000 --strip-ms-per-frame 1400 --strip-frames 40
# 4. Same unresolvable strip, and a wait over the ceiling - but on a box sampling at 1400 ms/frame a
#    5200 ms wait is the machine, not the app (a quiet run on this emulator samples near 330-500). The
#    verdict is neither a pass nor a failure: it is quarantined, exit 4, and a run on a quiet machine
#    decides it. The red branch stays covered by case 2, where the same stall is on a box that can
#    sample; a red must mean the product failed, never that the box was busy.
case_run "a stall on a box that cannot sample is quarantined, not a pass and not a red" 4 "main thread: QUARANTINED" \
  --mainthread-ms 5200 --ceiling-ms 4000 --strip-ms-per-frame 1400 --strip-frames 40
# 4b. ...and the same wait on a box that CAN sample is a red, so the quarantine is not a hiding place.
case_run "the same stall on a sampling box is still a red" 1 "main thread: FAIL" \
  --mainthread-ms 5200 --ceiling-ms 4000 --strip-ms-per-frame 330 --strip-frames 40
# 5. No main-thread number at all: nothing is judged, and it is not a pass.
case_run "no main-thread number is not measured" 3 "main thread: NOT MEASURED" \
  --mainthread-ms "" --ceiling-ms 4000 --strip-ms-per-frame 120 --strip-frames 40
# 6. No frames at all.
case_run "no frames is an unmeasured strip" 0 "strip: no sampling rate" \
  --mainthread-ms 1200 --ceiling-ms 4000 --strip-ms-per-frame "" --strip-frames 0
echo
echo "$PASS passed, $FAIL failed"
[ "$FAIL" = 0 ]

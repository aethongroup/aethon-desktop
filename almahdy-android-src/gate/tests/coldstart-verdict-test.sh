#!/usr/bin/env bash
# The negative test for the cold-start verdict. Each case feeds the verdict a measurement and states
# the exit code and the lines it must produce. The two branches that matter: a real regression in the
# main thread has to go red, and a strip that cannot sample has to say so without passing anything.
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
# 4. Same unresolvable strip, but the app really did stall: the gate still goes red.
case_run "unresolvable strip does not hide a stall" 1 "main thread: FAIL" \
  --mainthread-ms 5200 --ceiling-ms 4000 --strip-ms-per-frame 1400 --strip-frames 40
# 5. No main-thread number at all: nothing is judged, and it is not a pass.
case_run "no main-thread number is not measured" 3 "main thread: NOT MEASURED" \
  --mainthread-ms "" --ceiling-ms 4000 --strip-ms-per-frame 120 --strip-frames 40
# 6. No frames at all.
case_run "no frames is an unmeasured strip" 0 "strip: no sampling rate" \
  --mainthread-ms 1200 --ceiling-ms 4000 --strip-ms-per-frame "" --strip-frames 0
echo
echo "$PASS passed, $FAIL failed"
[ "$FAIL" = 0 ]

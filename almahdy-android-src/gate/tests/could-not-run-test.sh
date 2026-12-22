#!/usr/bin/env bash
# The rows that say "could not measure" are proved to say it, and the gate is proved to exit 3 rather than 0 when they do.
#
# Why (2026-12-22, main's instruction): the Al-Mahdi call site declares `logcat-declared: none` to the shared emulator
# action, on the grounds that this gate reads its own `adb logcat -d` dumps instead of the action's captured file. That
# declaration is only honest if an empty dump here really does end the gate as COULD-NOT-RUN rather than as a pass over
# nothing. Until this file existed that was a reading of the code, not a measurement of it.
#
# Three things are proved, each by running the real thing rather than a copy of its words:
#   1. paint-probe.py on an empty log is exit 3 with NOT MEASURED - the app's own clock, unmeasured.
#   2. the insets the centring row is judged against are left EMPTY when the device reports nothing, never zero. An empty
#      inset makes frames.py report the centring as could-not-measure; a zero would make it judge the mark against the
#      screen's middle and call a correct launch off centre.
#   3. the gate's own exit chain, taken out of opening.sh and run with each flag planted: a row that could not measure
#      exits 3, a row that failed exits 1, and a clean run exits 0.
set -uo pipefail
cd "$(dirname "$0")/../../.." || exit 2
SRC=almahdy-android-src/gate/opening.sh
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
n=0; fail=0
ok() { n=$((n+1)); if eval "$2"; then echo "ok   $1"; else fail=$((fail+1)); echo "FAIL $1"; fi; }

# 1. The app's own clock, unmeasured.
: > "$TMP/empty-log.txt"
OUT=$(python3 almahdy-android-src/gate/paint-probe.py "$TMP/empty-log.txt" 2>&1); RC=$?
ok 'an empty log is NOT MEASURED with exit 3 from the paint probe' \
   '[ "$RC" = 3 ] && printf "%s" "$OUT" | grep -q "NOT MEASURED"'

# 2. The insets, with a device that reports nothing. The two reads are taken out of opening.sh itself.
awk '/^  INSET_BOTTOM_ALL=/{f=1} f&&/^  INSET_TOP_LAST=/{print; exit} f' "$SRC" > "$TMP/insets.sh"
ok 'the insets block was found in opening.sh' '[ -s "$TMP/insets.sh" ]'
mkdir -p "$TMP/bin"
printf '#!/bin/sh\nexit 0\n' > "$TMP/bin/adb"; chmod +x "$TMP/bin/adb"   # adb present, says nothing
OUT=$(PATH="$TMP/bin:/usr/bin:/bin" bash -c ". '$TMP/insets.sh'; printf 'TOP=[%s] BOTTOM=[%s] LAST=[%s/%s]\n' \"\$INSET_TOP\" \"\$INSET_BOTTOM\" \"\$INSET_TOP_LAST\" \"\$INSET_BOTTOM_LAST\"" 2>&1)
ok 'a device that reports nothing leaves the insets empty, not zero' \
   'printf "%s" "$OUT" | grep -q "TOP=\[\] BOTTOM=\[\] LAST=\[/\]"'

# 3. The exit chain, out of the same file, with each flag planted.
awk '/^\[ "\$PAINT_BAD" = "0" \] \|\| exit "\$GATE_FAIL"/{f=1} f{print} f&&/^exit "\$GATE_PASS"/{exit}' "$SRC" > "$TMP/chain.sh"
ok 'the exit chain was found in opening.sh' '[ -s "$TMP/chain.sh" ]'
chain() {  # $1..: assignments; prints the exit code
  bash -c "GATE_PASS=0 GATE_FAIL=1 GATE_COULD_NOT_MEASURE=3; $1; . '$TMP/chain.sh'" >/dev/null 2>&1; echo $?
}
ok 'a clean run exits 0'            '[ "$(chain "PAINT_BAD=0 FRAME_RC=0 SAFE_BAD=0 PAINT_NM=0 SAFE_NM=0")" = 0 ]'
ok 'a row that could not measure exits 3 (paint)'  '[ "$(chain "PAINT_BAD=0 FRAME_RC=0 SAFE_BAD=0 PAINT_NM=1 SAFE_NM=0")" = 3 ]'
ok 'a row that could not measure exits 3 (strip)'  '[ "$(chain "PAINT_BAD=0 FRAME_RC=3 SAFE_BAD=0 PAINT_NM=0 SAFE_NM=0")" = 3 ]'
ok 'a row that could not measure exits 3 (safe area)' '[ "$(chain "PAINT_BAD=0 FRAME_RC=0 SAFE_BAD=0 PAINT_NM=0 SAFE_NM=1")" = 3 ]'
ok 'a row that failed exits 1, not 3'              '[ "$(chain "PAINT_BAD=1 FRAME_RC=0 SAFE_BAD=0 PAINT_NM=0 SAFE_NM=0")" = 1 ]'


# 4. The previous build measured on this runner wins over the recorded baseline, and the verdict says which it used.
awk '/^  # THE PREVIOUS BUILD, MEASURED ON THIS MACHINE/{f=1} f{print} f&&/^  fi$/{print; exit}' "$SRC" > "$TMP/override.sh"
ok 'the same-run override was found in opening.sh' '[ -s "$TMP/override.sh" ]'
printf '2046\n' > "$TMP/prev.txt"
OUT=$(bash -c "PAGE_PAINT_PREV_MS=3000 PAGE_PAINT_PREV_RUNNER_MS=1898 PREV_MEASURED_MS_FILE='$TMP/prev.txt'; . '$TMP/override.sh'; printf 'PREV=%s RUNNER=[%s]\n' \"\$PAGE_PAINT_PREV_MS\" \"\$PAGE_PAINT_PREV_RUNNER_MS\"" 2>&1)
ok 'the measured previous build replaces the recorded baseline and drops the runner correction' \
   'printf "%s" "$OUT" | grep -q "PREV=2046 RUNNER=\[\]"'
OUT=$(bash -c "PAGE_PAINT_PREV_MS=3000 PAGE_PAINT_PREV_RUNNER_MS=1898 PREV_MEASURED_MS_FILE='$TMP/nothing.txt'; . '$TMP/override.sh'; printf 'PREV=%s\n' \"\$PAGE_PAINT_PREV_MS\"" 2>&1)
ok 'with no same-run number the recorded baseline is used and kept' 'printf "%s" "$OUT" | grep -q "PREV=3000"'

if [ "$fail" = 0 ]; then echo "could-not-run self-test: $n passed"; exit 0; fi
echo "could-not-run self-test: FAILED ($fail of $n)"; exit 1

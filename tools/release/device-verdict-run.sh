#!/usr/bin/env bash
# device-verdict-run.sh - run a device gate, record what it found, and let one step decide the colour.
#
# WHY. alhayat-android-device's emulator step ran alhayat-android-gate/device.sh directly, so its exit code WAS the
# job's conclusion: a 3 (nothing measured) printed "##[error]The process ... failed with exit code 3" and a reader
# could not tell an inability to measure from a finding. That is the shape tools/ci/verdict.sh exists for, and the
# same one already fixed in stash-android-emu.
#
# The composite action runs a `script:` value one line at a time, each line in its own shell, so the record cannot
# be a multi-line block in the workflow - it is this file, called as one line.
#
# ONE FILE FOR EVERY LANE, because the alternative is a copy per product and the copy that is forgotten is the one
# that goes wrong. The gate's own path is the argument.
#
# USAGE  bash tools/release/device-verdict-run.sh <gate script> [outdir] [--exit-with-gate]
# EXIT   always 0, unless --exit-with-gate is given: the verdict is in the file, and tools/ci/verdict.sh decide
#        turns it into the job's colour. A record that could not be written is itself recorded as 3, because a
#        step that ends 0 without a record would read as a pass.
#
# WHY THE FLAG EXISTS AND WHY IT DEFAULTS OFF. The composite action runs a `script:` line under /usr/bin/sh and
# uses the gate's own exit code for three things it must keep: 3 and 4 become COULD NOT MEASURE and NOT
# APPLICABLE in the summary, and 79 is the SYSTEM KILL case that must not publish. A caller that needs those
# must still see the gate's code. A caller that has its own decide step (majlis, alhayat) must keep exit 0, or
# its step starts failing for a reason nobody asked for. So the flag is opt-in and the default is unchanged.
set -uo pipefail
EXIT_WITH_GATE=0
args=()
for a in "$@"; do
  case "$a" in
    --exit-with-gate) EXIT_WITH_GATE=1 ;;
    *) args+=("$a") ;;
  esac
done
set -- ${args[@]+"${args[@]}"}
GATE=${1:?the gate script to run, for example alhayat-android-gate/device.sh}
OUT=${2:-ev}
mkdir -p "$OUT" 2>/dev/null || true
VERDICT="$OUT/verdict.txt"
SENT="$OUT/gate-sentence.txt"

rc=0
bash "$GATE" > "$OUT/gate.log" 2>&1 || rc=$?
tail -40 "$OUT/gate.log" 2>/dev/null || true

# THE ROW'S OWN SENTENCE, taken from the gate's last line that is not blank. A record with a number and no words
# is what makes a reader open the log; the point of the record is that the sentence travels with the number.
sentence=$(grep -v '^[[:space:]]*$' "$OUT/gate.log" 2>/dev/null | tail -1)
[ -n "$sentence" ] || sentence="the gate printed nothing, so nothing it measured is named here"

# A SYSTEM KILL LEAVES NO GATE SENTENCE, so the row says what happened rather than leaving a bare 3 that reads
# as an ordinary inability to measure. The action's own 79 branch still sees the code, and nothing here is
# printed to stdout - see below.
if [ "$rc" = "79" ]; then
  sentence="the system killed the gate (exit 79), so nothing about the app was measured"
fi

case "$rc" in
  0) row_rc=0 ;;
  1) row_rc=1 ;;
  *) row_rc=3 ;;   # 3, and anything unplanned, is an inability to measure rather than a finding
esac

if ! bash tools/ci/verdict.sh record "$VERDICT" "$row_rc" "$(basename "$GATE")" "$sentence" 2>>"$OUT/verdict-errors.txt"; then
  # A RECORD THAT CANNOT BE WRITTEN IS NOT A PASS. Say so in the record itself, if there is still one to write.
  printf 'COULD-NOT-RUN device gate: the verdict record could not be written (%s), so nothing about this run is claimed\n' \
    "$(tail -1 "$OUT/verdict-errors.txt" 2>/dev/null)" > "$VERDICT" 2>/dev/null || true
fi
# NOTHING ON STDOUT AFTER THE GATE RETURNS. The caller may be the composite action, which tees the script's
# output and annotates the LAST non-empty line as "the gate's own sentence" (commit 19969a913). A recorder that
# prints "recorded: rc 3 for ..." becomes that line, so the annotation carries a paraphrase written by the
# recorder instead of the row the gate printed - tonight's fix undone by adopting it. The record and
# $OUT/gate-sentence.txt carry the confirmation instead; the gate's own output above is untouched.
printf '%s\n' "$sentence" > "$SENT" 2>/dev/null || true
[ "$EXIT_WITH_GATE" = "1" ] && exit "$rc"
exit 0

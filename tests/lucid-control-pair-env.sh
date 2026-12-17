#!/usr/bin/env bash
# The control gate pair must not read a path out of a variable the harness uses for a command line.
#
# On 14 Dec .github/actions/android-emu began exporting GATE_SCRIPT as the whole command it was handed, and
# control-gate-pair.sh read GATE_SCRIPT as the path of the per-build gate. Both drives exited 3 with
# "COULD-NOT-RUN: set +e; timeout 4800 bash ... is not there", so the control gate could not measure at all
# and the APK it was judging stayed a draft. This holds the two cases that make that impossible to repeat
# silently, and the case that keeps the existence guard doing its job.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1
PAIR=lucid-android-src/gate/control-gate-pair.sh
WORK=$(mktemp -d)
fails=0
pass() { echo "PASS $1"; }
fail() { echo "FAIL $1 :: $2"; fails=$((fails + 1)); }

# 1. An inherited GATE_SCRIPT (a command line, not a path) is named and ignored: the pair gets past its
#    existence check instead of exiting 3 on it. The run then fails later for want of real APKs, which is
#    not what this case is about, so only the two strings are judged.
out=$(GATE_SCRIPT='set +e; timeout 4800 bash lucid-android-src/gate/drive-control-gate.sh x 2; rc=$?; exit "$rc"' \
      CONTROL_APK=/nonexistent-control.apk BUILD_APK=/nonexistent-build.apk OUT="$WORK/1" \
      timeout 60 bash "$PAIR" 2>&1)
if printf '%s' "$out" | grep -q "GATE_SCRIPT is set here" && ! printf '%s' "$out" | grep -q "is not there, so the gate never ran it"; then
  pass "an inherited GATE_SCRIPT is ignored, not treated as a path"
else
  fail "an inherited GATE_SCRIPT is ignored, not treated as a path" "$(printf '%s' "$out" | head -3)"
fi

# 2. The existence guard still guards: a per-build gate that really is missing is still exit 3 with the
#    sentence, so case 1 cannot have been achieved by deleting the check.
out=$(PAIR_GATE_SCRIPT=/nonexistent-gate.sh CONTROL_APK=/nonexistent-control.apk BUILD_APK=/nonexistent-build.apk OUT="$WORK/2" \
      bash "$PAIR" 2>&1); code=$?
if [ "$code" = 3 ] && printf '%s' "$out" | grep -q "COULD-NOT-RUN: /nonexistent-gate.sh is not there"; then
  pass "a missing per-build gate is still exit 3"
else
  fail "a missing per-build gate is still exit 3" "exit $code :: $(printf '%s' "$out" | head -2)"
fi

rm -rf "$WORK"
if [ "$fails" -gt 0 ]; then echo "RESULT: FAIL ($fails)"; exit 1; fi
echo "RESULT: PASS (2 cases)"

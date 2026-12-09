#!/usr/bin/env bash
# The one line the emulator runner executes. It has to be a file, not a script block: the runner
# hands each LINE of its `script:` input to /usr/bin/sh -c separately, so a multi-line if/fi, or a
# variable set on one line and read on the next, does not survive. Run 48275120171 died on exactly
# that - "/usr/bin/sh: 1: Syntax error: end of file unexpected (expecting "fi")" - before it measured
# anything. Everything below therefore lives in this file and the workflow calls it once.
#
# env: APK, PKG, REFAPK, REFPKG (required), MODE=ratio|legacy|both, KNOWN_BAD=true|false, RUNS=3
set -uo pipefail
: "${APK:?launch-ratio-ci.sh needs APK}"
: "${PKG:?launch-ratio-ci.sh needs PKG}"
: "${REFAPK:?launch-ratio-ci.sh needs REFAPK}"
: "${REFPKG:?launch-ratio-ci.sh needs REFPKG}"
: "${MODE:?launch-ratio-ci.sh needs MODE - ratio, legacy or both; the workflow passes it and a hand run must too}"
: "${KNOWN_BAD:?launch-ratio-ci.sh needs KNOWN_BAD - true or false; the workflow passes it and a hand run must too}"

echo "app under test: $PKG $(sha256sum "$APK" | cut -d' ' -f1)"
echo "reference     : $REFPKG $(sha256sum "$REFAPK" | cut -d' ' -f1)"
echo "mode          : $MODE   known-bad proof: $KNOWN_BAD"

rc=0
if [ "$MODE" = ratio ] || [ "$MODE" = both ]; then
  echo "=== mode: ratio (tools/release/gate/launch-ratio.sh)"
  bash tools/release/gate/launch-ratio.sh || rc=$?
fi
if [ "$MODE" = legacy ] || [ "$MODE" = both ]; then
  echo "=== mode: legacy (the ANR check as it stands, reported and not gated)"
  if [ -f cortex-android-src/gate-port/anr-probe.sh ]; then
    APK="$APK" PKG="$PKG" RUNS="${RUNS:-3}" bash cortex-android-src/gate-port/anr-probe.sh || true
    echo "NOTE: legacy is printed for comparison. Its pass rate is the host's speed, which is why the"
    echo "      ratio exists; it does not decide this run."
  else
    echo "NOTE: legacy mode not present in this tree"
  fi
fi

if [ "$KNOWN_BAD" = true ]; then
  if [ "$rc" -eq 0 ]; then
    echo "FAIL: the gate PASSED a build that is 4 s slower than the reference."
    echo "      A gate that cannot fail proves nothing, so this run is a failure of the gate."
    exit 1
  fi
  echo "EXPECTED RED CONFIRMED: the gate failed the known-bad build (exit $rc), which is what it is for."
  exit 0
fi
exit "$rc"

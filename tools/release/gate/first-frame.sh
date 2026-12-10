#!/usr/bin/env bash
bash "$(dirname "$0")/../../../tools/ci/require-binaries.sh" --no-install adb \
  || { echo "FAIL: this gate cannot measure anything without adb"; exit 3; }
# Did this APK reach a drawn frame, or did it die before it ever opened?
#
# PRISM 1.0.97 to 1.0.100 shipped four releases that crashed before their first frame: WebViewAssetLoader's
# builder throws on a handler path that does not end in "/", the activity never started, and every gate stayed
# green because none of them asserted that the app opens. This is that assertion, and it is meant to run for
# every wrapper: install, launch, wait for a frame, and on failure say what the process said.
#
# usage: first-frame.sh <apk> <package> <activity> [timeout seconds]
#   activity is what `am start -n` takes: app.sentrix/.MainActivity
# exit: 0 a frame was drawn, 1 no frame or the process died, 3 the APK did not install (nothing was
#       measured about the app, so it is not a verdict about it)
# The gate exit codes come from one file: 1 is a measured failure, 3 is could-not-run. An APK that will
# not install measured nothing about the app, and calling that "the app did not reach a drawn frame"
# names the wrong thing.
. "$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")/../../gate" 2>/dev/null && pwd)/verdict.sh" \
  || { echo "FAIL: the gate exit-code convention (tools/gate/codes.json) could not be read, so this gate does not know what to exit with"; exit 1; }
set -uo pipefail

APK=${1:?apk path}
PKG=${2:?package}
ACT=${3:?activity}
TIMEOUT=${4:-60}

echo "== install"
if ! adb install -r -g "$APK" >/tmp/ff-install.txt 2>&1; then
  tail -5 /tmp/ff-install.txt
  gate_could_not_run "the APK did not install, so nothing about the app was measured - this is not a verdict about it"
fi
tail -1 /tmp/ff-install.txt

adb logcat -c >/dev/null 2>&1 || true
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true

echo "== launch $ACT"
adb shell am start -W -n "$ACT" >/tmp/ff-start.txt 2>&1 || true
grep -E 'Status|Activity|TotalTime|Error' /tmp/ff-start.txt | head -6 || true

echo "== wait up to ${TIMEOUT}s for a drawn frame"
frames=0
started=$(date +%s)
while :; do
  pid=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
  frames=$(adb shell dumpsys gfxinfo "$PKG" 2>/dev/null | grep -oE 'Total frames rendered: [0-9]+' | grep -oE '[0-9]+' | head -1)
  # defaulted-input-ok: zero is the fail-closed reading: the next test needs more than zero drawn frames and refuses the run otherwise
  frames=${frames:-0}
  focus=$(adb shell dumpsys window 2>/dev/null | grep -E 'mCurrentFocus' | head -1 | tr -d '\r')
  if [ -n "$pid" ] && [ "$frames" -gt 0 ] 2>/dev/null; then
    echo "PASS: $PKG drew $frames frame(s) (pid $pid, ${focus#*mCurrentFocus=})"
    exit 0
  fi
  if [ -z "$pid" ]; then
    echo "the process is gone after $(( $(date +%s) - started ))s"
    break
  fi
  if [ $(( $(date +%s) - started )) -ge "$TIMEOUT" ]; then
    echo "no frame after ${TIMEOUT}s (pid $pid, frames=$frames, $focus)"
    break
  fi
  sleep 2
done

echo "== what the process said"
adb logcat -d -t 400 2>/dev/null | grep -iE 'FATAL|AndroidRuntime|IllegalArgument|Exception|died' | head -25 || true
echo "FAIL: $PKG did not reach a drawn frame"
exit 1

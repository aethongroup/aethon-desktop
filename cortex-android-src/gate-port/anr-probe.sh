#!/usr/bin/env bash
#
# THE TIMINGS FROM THIS PROBE ARE NOT PRODUCT MEASUREMENTS. Same APK, same emulator image, same probe,
# an hour apart: 3.3-5.0 s in one run and 13.47 s in the next, with the Arabic strip never reaching the
# header inside 8.46 s. The runner has no GPU, the emulator substitutes renderer modes without saying so
# ("Selected GPU option 'angle_indirect' is not valid, switching to 'auto' mode"), and screenrecord only
# writes a frame when the surface updates - so twelve static seconds is either the app not painting or
# the emulator not getting CPU, and the artifact cannot tell you which. Quote these numbers nowhere.
# The startup numbers that matter come from the app itself: About > Speed, recorded per cold start on
# the device in someone's hand (src/startup.js).
# Is the app responsive when it cold starts, and does it raise an ANR?
#
# The device gate reported "the app raised an ANR on cold start" and "the app raised an ANR during the
# session" on 5.16.18, with no number attached: an ANR line in a logcat is a fact, not a measurement of
# how bad it is. This asks the same question three times in a row, on the same device, and prints the
# three numbers that decide it - how long the launch took, when the page first painted, and whether an
# ANR was logged - so a slow start and a blocked main thread can be told apart.
#
# env: APK (required), PKG (required: the package the APK declares), RUNS (default 3)
set -u
PKG=${PKG:?anr-probe.sh needs PKG - the package the APK declares}
APK=${APK:?anr-probe.sh needs APK}
HERE=$(cd "$(dirname "$0")" && pwd)
if [ -n "${GITHUB_WORKSPACE:-}" ] && [ -d "$GITHUB_WORKSPACE/cortex-android-src/gate-port" ]; then
  ROOT=$GITHUB_WORKSPACE
else
  ROOT=$(cd "$HERE/../.." && pwd)
fi
[ -d "$ROOT/cortex-android-src/gate-port" ] || { echo "FAIL: $ROOT does not hold cortex-android-src/gate-port"; exit 1; }
case "$APK" in /*) ;; *) APK="$PWD/$APK" ;; esac
cd "$ROOT" || exit 1
mkdir -p ev/anr
RUNS=${RUNS:?anr-probe.sh needs RUNS - how many cold starts}
SUMMARY=ev/anr/summary.txt
: > "$SUMMARY"

echo "== apk $APK"
echo "== pkg $PKG"
adb install -r -g "$APK" 2>&1 | tail -1
adb shell pm list packages 2>/dev/null | tr -d '\r' | grep -qx "package:$PKG" \
  || { echo "FAIL: the APK is not installed as $PKG, so nothing below measures the app"; exit 1; }

fail=0
for i in $(seq 1 "$RUNS"); do
  adb shell am force-stop "$PKG" >/dev/null 2>&1
  sleep 2
  adb logcat -c >/dev/null 2>&1 || true
  started=$(adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r')
  total=$(printf '%s\n' "$started" | sed -n 's/^TotalTime: //p' | head -1)
  waited=$(printf '%s\n' "$started" | sed -n 's/^WaitTime: //p' | head -1)
  # Long enough to cover the page's own first paint on this emulator (measured 1.5-3 s) with margin.
  sleep 12
  adb logcat -d > "/tmp/logcat-$i.txt" 2>/dev/null || true
  # grep -c prints 0 and exits 1 when nothing matches, so the count is read from its output and
  # never defaulted: an empty count would be a probe that read nothing.
  # Ours only. Run 48258648166 counted "ANR in com.google.android.apps.nexuslauncher" as the app's,
  # because the pattern was "ANR in " with nothing after it: a probe that reads any process's ANR will
  # blame the app for the launcher's. The device's own ANRs are counted separately, because they say
  # the emulator was under load and that is worth seeing next to the app's.
  anr=$(grep -cE "ANR in .*${PKG}|am_anr.*${PKG}" /tmp/logcat-"$i".txt 2>/dev/null || true)
  dev=$(grep -cE 'ANR in com\.(google\.android\.apps\.nexuslauncher|android\.systemui)|ANR in system_server' /tmp/logcat-"$i".txt 2>/dev/null || true)
  [ -n "$anr" ] || { echo "FAIL: logcat gave no count at all for run $i, so nothing was measured"; exit 1; }
  [ -n "$dev" ] || { echo "FAIL: logcat gave no device-ANR count for run $i"; exit 1; }
  paint=$(grep -o 'pagepaint ms=[0-9]*' /tmp/logcat-"$i".txt 2>/dev/null | tail -1)
  crash=$(grep -c 'FATAL EXCEPTION' /tmp/logcat-"$i".txt 2>/dev/null || true)
  echo "run $i: am start TotalTime=${total:-?} ms WaitTime=${waited:-?} ${paint:-pagepaint: none} anr-lines=$anr device-anr-lines=$dev crashes=${crash:-0}" | tee -a "$SUMMARY"
  if [ "$anr" -gt 0 ]; then
    fail=1
    {
      echo "  the ANR lines, as logcat wrote them:"
      grep -E "ANR in .*${PKG}|am_anr.*${PKG}" /tmp/logcat-"$i".txt | head -3 | cut -c1-220
      echo "  dumpsys lastanr: $(adb shell dumpsys activity lastanr 2>/dev/null | tr -d '\r' | head -2 | tr '\n' ' ')"
    } | tee -a "$SUMMARY"
  fi
  cp /tmp/logcat-"$i".txt ev/anr/ 2>/dev/null || true
done

echo "== the three lines, together"
cat "$SUMMARY"
if [ "$fail" -ne 0 ]; then
  echo "FAIL: an ANR was logged during a cold start (see the lines above); the numbers say whether the start was slow or the main thread was blocked"
  exit 1
fi
echo "PASS: no ANR was logged across $RUNS cold starts"

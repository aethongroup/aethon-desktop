#!/usr/bin/env bash
# The gate, then the one row that has to run in the same emulator session as it.
#
# Why a wrapper and not two lines in the workflow: the emulator action runs each line of its `script`
# input as its own sh -c, so a second line starts in a fresh shell and the gate's exit code is gone.
# Passing one file keeps "the gate ran and then this row ran" a single command with one exit status.
#
# verse-continuity.sh is the NUR lane's row (2026-12-13): the user asked that the recitation not break
# between verses, the web boundary was measured at 225 and 246 ms of silence, and the packaged app takes
# a different branch - a local file open - that nobody had measured. Its endings are its own:
#   0  every measured boundary under 30 ms
#   1  a boundary at or over 30 ms, or the highlight stopped following: a real defect, so it blocks
#   3  it could not measure. Named here as NOT MEASURED and it does not block the build, because a row
#      added tonight cannot be the reason a build that fixes something else does not go out - and a
#      NOT MEASURED that quietly disappears is the failure this whole file exists to prevent.
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of adb without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was proved here"; exit 3; }
HERE=$(dirname "$0")

RC=0
bash "$HERE/gate.sh" || RC=$?

echo
echo "=== verse continuity: does the packaged recitation run from one verse into the next"
# Twice, on two surahs. One measurement is a reading; two are the shape of the thing. 113 rather than 108:
# the row needs four boundaries before it will say anything, and 108 is al-Kawthar, three verses, so it can
# never supply more than two - on 13 Dec it measured 23 and 6 ms and was then reported NOT MEASURED for the
# only reason that the surah is too short. 113 is five verses and gives four boundaries; 109 gives five.
# The user's own instruction after the 108 run was to measure on 113 or 111 and never 108 again.
VC=0
for S in 113 109; do
  echo "--- surah $S"
  V=0
  bash "$HERE/verse-continuity.sh" "$S" || V=$?
  case "$V" in
    0) echo "PASS [verse continuity $S] every measured verse boundary came in under the bar" ;;
    1) echo "FAIL [verse continuity $S] a verse boundary measured at or over the bar, or the highlight stopped following - the gaps are printed above"
       [ "$VC" = 0 ] && VC=1 ;;
    *) echo "NOT MEASURED [verse continuity $S] the row could not measure the boundary on this run (exit $V). It is named here so it cannot be read as a pass."
       [ "$VC" = 0 ] && VC=$V ;;
  esac
done
# A MEASURED FAIL OUTRANKS A COULD-NOT-RUN, and this line is where that is decided. Measured 2026-12-15
# on run 49429311764: the gate returned 3 from a row it could not measure, verse continuity then measured
# a 51 ms boundary against a 30 ms bar, and this wrapper exited 3 - so the run wore "could not run" while
# its own log carried a red about the app. A defect that was measured is the strongest thing here; a
# could-not-run is the weakest. So a measured FAIL sets RC to 1 whatever RC was.
[ "$VC" = 1 ] && RC=1

# The offline path, in the same session: does "Available offline" mean anything in the packaged app?
# offline.js checks window.caches and not whether a service worker controls the page, and in the package
# the page is served through WebViewAssetLoader - so a download can store 67 MB, the card can say the
# surah is available offline, and every verse can still go to the network. Only playing one in flight
# mode answers it. Its endings are its own, and like the continuity row a could-not-measure is named
# rather than allowed to disappear:
#   0  a verse played with the phone in flight mode
#   1  nothing played with no network - the card claims something the package cannot do
#   3  it could not measure
echo
echo "=== offline path: is a downloaded surah playable with no network"
OF=0
bash "$HERE/offline-path.sh" || OF=$?
case "$OF" in
  0) echo "PASS [offline path] a downloaded surah played with the phone in flight mode" ;;
  1) echo "FAIL [offline path] nothing played with the network off, so the download card claims what the package cannot do"
     RC=1 ;;
  *) echo "NOT MEASURED [offline path] the row could not measure it (exit $OF), named here so it cannot be read as a pass"
     [ "$RC" = 0 ] && RC=$OF ;;
esac

# The evidence for the tap rows' rect, printed rather than assumed. A row that refuses because
# probe=weborigin is missing is only believable if the run shows whether the app emitted it: measured
# 2026-12-15, a reader of the job log concluded "the app never reported its origin" from an absence in
# the log, when the log simply does not echo the device's logcat. So the device is asked here, and the
# answer is printed either way - "zero in the log" is not "zero on the device", and a row that never ran
# is not a row that failed.
echo
echo "=== the rect the tap rows place a press from, read from the device's own logcat"
# Read the session's capture, not a snapshot of the ring buffer. The emulator action starts
# `adb logcat -v time > /tmp/gate-logcat.txt` before the app is installed and leaves it running, so a line the
# app logs on page load is in that file even after the buffer has rotated it away. Measured 2026-12-16 on NUR:
# the four probe=audio lines, logged later, survived an `adb shell logcat -d` dump while the load-time
# probe=weborigin did not appear at all, and run 49584367952 lost all five. A snapshot answers "what is in the
# buffer now", which is not the question this row asks. The dump stays as the fallback for a machine with no file.
WORIGIN_SRC=""
if [ -s /tmp/gate-logcat.txt ]; then
  WORIGIN_SRC=/tmp/gate-logcat.txt
  echo "   reading the session's own capture: $(wc -l < "$WORIGIN_SRC") line(s) in $WORIGIN_SRC"
else
  echo "   no session capture on this machine, so this row falls back to a snapshot of the buffer"
fi
if [ -n "$WORIGIN_SRC" ]; then
  WORIGIN_LINE=$(grep -o 'probe=weborigin x=-\{0,1\}[0-9]* y=-\{0,1\}[0-9]*' "$WORIGIN_SRC" | tail -1)
else
  WORIGIN_LINE=$(adb shell logcat -d -v brief 2>/dev/null | grep -o 'probe=weborigin x=-\{0,1\}[0-9]* y=-\{0,1\}[0-9]*' | tail -1)
fi
if [ -n "$WORIGIN_LINE" ]; then
  echo "PASS [weborigin evidence] the app reported its page origin: $WORIGIN_LINE"
else
  echo "NOT MEASURED [weborigin evidence] neither the session capture nor the device's logcat carries a probe=weborigin line, so the two tap rows have no rect to press from - the app did not report one on this run"
  [ "$RC" = 0 ] && RC=3
fi

exit "$RC"

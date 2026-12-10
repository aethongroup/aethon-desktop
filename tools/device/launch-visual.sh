#!/usr/bin/env bash
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install adb \
  || { echo "FAIL: this gate cannot measure anything without adb"; exit 3; }
# When does the opening screen actually leave the screen?
#
# Not with a burst. Thirty-five screencaps in a row starve the renderer, so the capture lags the
# compositor and a stale frame is indistinguishable from a late hide - measured: the same build read
# 1.4 s and 10.5 s on two runs, purely from load. This takes ONE capture per launch, at a known offset,
# and anchors the offset to the compositor's own first presented frame for the app's layer, so the
# number does not depend on how the machine felt that minute.
set -euo pipefail
mkdir -p ev

pkg=dev.aethongroup.prism
activity=$pkg/.MainActivity

# The layer to time is the app's own window surface, not the input sink. Run 47734776093 picked
# "ActivityRecordInputSink dev.aethongroup.prism/.MainActivity#166", which never presents a frame, so
# every timestamp came back none and the check passed on nothing. All candidates are written to the
# artifact so the choice can be audited.
adb shell dumpsys SurfaceFlinger --list | tr -d '\r' > ev/visual-layers.txt
# set -e kills the script on an assignment whose command substitution exits non-zero, and a grep with no
# match does exactly that: run 47735203956 died here, one line in, with no output at all. Every one of
# these is `|| true` and the emptiness is checked explicitly.
layer=$(grep -F "$pkg" ev/visual-layers.txt | grep -viE 'InputSink|Background|Cursor|Bounds' | grep -E '#0$' | head -1 || true)
[ -n "${layer:-}" ] || layer=$(grep -F "$pkg" ev/visual-layers.txt | grep -viE 'InputSink|Background|Cursor|Bounds' | head -1 || true)
if [ -z "${layer:-}" ]; then
  echo "VERDICT NOT MEASURED [visual]: no surface layer for $pkg in SurfaceFlinger --list"
  exit 1
fi
echo "layer: $layer" | tee ev/visual-layer.txt

for off in 600 1400 1900 2400 3500 5200 6500 8000; do
  adb shell dumpsys SurfaceFlinger --latency-clear >/dev/null 2>&1 || true
  adb shell am force-stop "$pkg" || true
  sleep 2
  adb logcat -c || true
  adb shell am start -n "$activity" >/dev/null
  sleep "$(awk "BEGIN{printf \"%.3f\", $off/1000}")"
  t_before=$(adb shell date +%s%3N | tr -d '\r')
  adb exec-out screencap -p > "ev/visual-$off.png"
  t_after=$(adb shell date +%s%3N | tr -d '\r')
  # The anchor: Android's own "Displayed <pkg>/<activity>: +NNNms" line, in epoch seconds because
  # logcat is asked for -v epoch. That is the platform's own first-frame timestamp for this activity, in
  # the same clock as `date +%s%3N`, so no layer picking and no clock conversion is needed. Two earlier
  # attempts timed SurfaceFlinger layers that never present (the input sink, then an ActivityRecord) and
  # both came back none; this cannot come back none on a launch that happened.
  # The Displayed line is written a moment after the frame, so it is read with a short retry: at the
  # 600 ms offset it had not been flushed yet and that capture came back unanchored.
  first=""
  for _try in 1 2 3 4 5; do
    first=$(adb logcat -d -v epoch 2>/dev/null | grep -F "Displayed $pkg" | head -1 | awk '{print $1}' || true)
    # defaulted-input-ok: an empty first-frame line is kept as the string none and reported as unmeasured, never as a duration
    [ -n "${first:-}" ] && break
    sleep 1
  done
  # defaulted-input-ok: an empty first-frame line is kept as the string none and reported as unmeasured, never as a duration
  first_ms=$(awk -v f="${first:-}" 'BEGIN{ if (f=="") {print "none"} else {printf "%.0f", f*1000} }')
  echo "$off $t_before $t_after $first_ms" >> ev/visual-times.txt
  echo "offset ${off}ms  capture window $t_before..$t_after  first frame ${first_ms}"
  # The app's own clock. A frame strip is slower than the thing it measures, so it cannot answer "when
  # did the overlay hide" - the same build gave 1939 and 4084 ms depending on which instrument was
  # asked (run 47738996742). These lines come from performance.now() inside the page and are the timing
  # answer; the frames answer whether the mark was actually drawn.
  # Epoch-prefixed, so the page's marks and the capture window are on one timeline: logcat stamps the
  # line when MainActivity writes it, and visual-times.txt already holds each capture window in the same
  # epoch. Without that, the clock and the strip cannot be compared at all - which is how a stale capture
  # and a late hide looked identical.
  # The epoch prefix is kept, not stripped: it is what puts these marks on the same timeline as the
  # capture windows. Stripping it (the first cut did) leaves launch_clock.py with durations and no way
  # to compare them to a frame, and the gate then reports NOT MEASURED - which is what happened on run
  # 47742964134.
  adb logcat -d -v epoch 2>/dev/null | grep -F "PRISMCLOCK" \
    | tee -a "ev/visual-clock-$off.txt" | sed "s/^/  clock@${off}ms  /" || true
  # Every capture is taken at a fixed offset, and at the early ones the page has not written its
  # overlay-hide line yet - that is the point of capturing early. Read the buffer again a few seconds
  # later, before the next launch clears it, so every launch is measured rather than only the late ones.
  # The 600 ms capture is the cold launch (first start after install, the only one that pays for a fresh
  # renderer); the rest are warm.
  sleep 3
  adb logcat -d -v epoch 2>/dev/null | grep -F "PRISMCLOCK" \
    | tee -a "ev/visual-clock-$off.txt" | sed "s/^/  clock@${off}ms (later)  /" || true
done

mark_rc=0
python3 tools/device/mark_present.py ev/visual-times.txt ev || mark_rc=$?
echo "== when, from the app's own clock"
python3 tools/device/launch_clock.py ev || clock_rc=$?
echo "NOTE: the frames above answer whether the mark was drawn; the clock answers when it went away."
echo "NOTE: a frame that still shows the opening screen after the clock says it hid is a stale capture, not a defect."
# Both halves of the rule have to hold, and neither instrument may stand in for the other: the clock
# proves WHEN the mark went away, the frames prove that the mark was drawn and that the app's own chrome
# was there when it went. A green gate on one instrument alone is the false pass this file exists to
# avoid, so a failure in either is a failure of the gate.
# defaulted-input-ok: the exit status of the clock probe, and a non-zero one is what the lines below test for
if [ "$mark_rc" -ne 0 ] && [ "${clock_rc:-0}" -eq 0 ]; then
  echo "NOTE: the clock is within the ceiling but the frames did not show the hand-over - the strip may be"
  echo "      stale or too short; the gate fails until a capture shows the mark gone with chrome present."
fi
# defaulted-input-ok: the exit status of the clock probe, and a non-zero one is exactly what the test below looks for
if [ "${clock_rc:-0}" -ne 0 ] && [ "$mark_rc" -eq 0 ]; then
  echo "NOTE: the frames look right but the app's own clock is over the ceiling - the clock wins on timing."
fi
# defaulted-input-ok: the exit status of the clock probe, and a non-zero one is exactly what the test below looks for
[ "${clock_rc:-0}" -eq 0 ] || exit 1
[ "$mark_rc" -eq 0 ] || exit 1

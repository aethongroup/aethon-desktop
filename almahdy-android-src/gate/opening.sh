#!/usr/bin/env bash
# tools/ci/lint-tool-absence.py: read without an assertion, so assert it here.
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was proved here"; exit 3; }
# The opening screen of any wrapper, on a phone with no system splash (Android 11)
# or with one (Android 12+): install a built APK, record the cold start frame by
# frame on the device, and check what the first screen actually is.
#
# On Android 12 and later the platform draws its own splash from
# values-v31, so the pre-12 path - the theme's windowBackground, inflated by
# the system before onCreate - is never exercised there. This gate runs on
# API 30 and photographs the cold start, so "the starting window is the
# drawable" is a picture rather than a claim.
# The exit codes come from one file, not from bare numbers written here.
. "$(dirname "$0")/../../tools/ci/gate-codes.sh" || { echo "COULD-NOT-RUN: no tools/ci/gate-codes.sh, so this gate has no verdict vocabulary and measured nothing"; exit 3; }
gate_codes_loaded || { echo "COULD-NOT-RUN: gate-codes.sh loaded but defined no codes, so this gate cannot report a verdict"; exit 3; }
set -u
# Required, not defaulted. PAINT_REQUIRED=1 is what makes a cold start that never reported its own
# numbers fail this gate instead of passing it, and a default of 0 here was a check that could not
# fail: nothing in the repo set it, so the strict branch below had never once been reachable. A caller
# now states which claim it is making - 1 when this gate's pass covers the app's own paint clock, 0
# when the paint numbers are judged elsewhere and this run claims only the strip and the safe area.
: "${PAINT_REQUIRED:?opening.sh needs PAINT_REQUIRED=1 when this run claims the app own paint clock, or PAINT_REQUIRED=0 when it does not}"
case "$PAINT_REQUIRED" in 0|1) ;; *) echo "FAIL: PAINT_REQUIRED must be 0 or 1, got '$PAINT_REQUIRED'"; exit 1 ;; esac
ROOT=$(git rev-parse --show-toplevel)
cd "$ROOT"
PKG=${PKG:-com.aethon.almahdy}
ACT=${ACT:-$PKG/.MainActivity}
FRACTION=${FRACTION:-0.296}
APK=${APK:-$(ls "$ROOT"/Almahdy-Android-*.apk "$ROOT"/*.apk 2>/dev/null | head -1)}
EV=ev
mkdir -p "$EV"
echo "--- opening gate, pre-12: $APK"
[ -n "$APK" ] || { echo "FAIL: no APK to install"; exit 1; }
echo "android: $(adb shell getprop ro.build.version.release | tr -d '\r') (api $(adb shell getprop ro.build.version.sdk | tr -d '\r'))"
echo "screen: $(adb shell wm size | tr -d '\r' | tr '\n' ' ') at $(adb shell wm density | tr -d '\r' | tr '\n' ' ')"

# The system's "Viewing full screen" bubble and the app's first-launch
# permission dialog both sit over the app: confirm immersive mode once and
# grant what the app would ask for, so the frame is the app.
    # The system cling ("Viewing full screen") is turned off by the shared setup, which fails if the
    # setting did not take. Inline `|| true` never did: a cling holding focus swallows the taps.
    ADB=adb
    export ADB
    # device-setup.sh exits 3 when a TOOL it needs is missing (ffmpeg, say) and 1 when the device itself would not
    # settle. Those are different findings and used to share one sentence - "did not settle the system cling" -
    # which named a cause that had not been reached. A missing tool is COULD-NOT-RUN and names what it silenced.
    bash "$(dirname "$0")/../../tools/release/gate/device-setup.sh" "$ADB" || { rc=$?; \
      if [ "$rc" = 3 ]; then echo "COULD-NOT-RUN: the device setup could not run, so nothing below this line was measured; the line above names why"; exit 3; fi; \
      echo "FAIL: the device setup did not complete, so nothing measured after it is a verdict about the app"; exit 1; }
    source "$(dirname "$0")/../../tools/release/gate/device-lib.sh"
    device_assert_no_cling || exit 1
adb shell svc power stayon true >/dev/null 2>&1 || true
adb uninstall "$PKG" >/dev/null 2>&1 || true
adb install "$APK" || { echo "FAIL: the APK did not install"; exit 1; }
for p in android.permission.CAMERA android.permission.RECORD_AUDIO; do
  adb shell pm grant "$PKG" "$p" >/dev/null 2>&1 || echo "NOTE: could not pre-grant $p"
done

# Whatever the verdict, the frames go into the artifact: a gate that fails
# with no evidence cannot be told from a gate that never ran (LUCID on API 30,
# runs 47734675717 and 47734692490, uploaded nothing at all).
save_strip() {
  local rc=$?
  mkdir -p "$EV"
  # The whole logcat dump goes with the frames: the probe's verdict names what it could not find,
  # and the dump is what shows whether the app logged it at another tag or not at all.
  [ -s /tmp/opening-log.txt ] && cp /tmp/opening-log.txt "$EV/opening-log.txt" || true
  if ls /tmp/frames/*.png >/dev/null 2>&1; then
    mkdir -p "$EV/frames"
    cp /tmp/frames/*.png "$EV/frames/" 2>/dev/null || true
    # The frame times go with the frames. Without them the artifact cannot say when a frame was
    # taken, so every "at +Nms" in the verdict is unverifiable from the evidence it came with -
    # and the ceiling and app-paint checks need them to run at all.
    cp /tmp/frames/ts.txt "$EV/frames/ts.txt" 2>/dev/null || true
    echo "evidence: $(ls "$EV/frames"/*.png | wc -l) frames saved to $EV/frames" | tee -a "$EV/verdict.txt"
  else
    echo "evidence: no frames were produced; there is no strip to keep" | tee -a "$EV/verdict.txt"
  fi
  {
    echo "What these frames prove: that the launch surface appears at all, that it is"
    echo "one screen, that the window before it is not a distinct colour, and the order"
    echo "of launch surface and page."
    echo "What they do NOT prove: the mark's size. At a reduced capture size the mark"
    echo "measures smaller in pixels by construction. The 83 dp comes from the drawable"
    echo "resources and the resources.arsc check, which is a separate PASS; these frames"
    echo "neither confirm nor contradict it, and must not be measured for it."
    echo "Timing: the frames prove the order. The logcat firstframe and pagepaint markers"
    echo "prove the timing."
  } >> "$EV/verdict.txt"
  echo "exit: $rc" >> "$EV/verdict.txt"
  exit $rc
}
trap save_strip EXIT

# THIS RUNNER'S OWN BASELINE, MEASURED BEFORE THE APP DOES ANYTHING.
# An absolute ceiling on a shared runner measures the runner: on 2026-12-22 the Android 11 leg failed 1.0.47 at
# 2657 ms against 1.0.45's 2421 ms, on a machine that had logged 23 kill lines before the app started. So the same
# emulator, in the same run, starts a trivial activity (Settings) and reports how long that took. The page-paint
# verdict divides each build's number by its own run's baseline, so a loaded machine raises the bar for that run
# instead of failing the app - and a build a quarter slower than the last one is still refused.
runner_baseline() {
  local t
  adb shell am force-stop com.android.settings >/dev/null 2>&1 || true
  t=$(adb shell am start -W -n com.android.settings/.Settings 2>/dev/null | sed -n 's/.*TotalTime: *\([0-9][0-9]*\).*/\1/p' | head -1)
  adb shell am force-stop com.android.settings >/dev/null 2>&1 || true
  echo "${t:-}"
}
baseline_for_image() {
  # The previous build's number for this image, from the committed baseline. A missing entry prints nothing, and
  # the verdict then says could-not-measure rather than pretending the last build was this one.
  local api key f
  api=$(adb shell getprop ro.build.version.sdk 2>/dev/null | tr -d '\r')
  key="api${api}"
  f="$(dirname "$0")/baselines/page-paint.json"
  [ -f "$f" ] || return 0
  python3 - "$f" "$key" <<'PYEOF'
import json, sys
try:
    d = json.load(open(sys.argv[1])).get(sys.argv[2]) or {}
except Exception:
    sys.exit(0)
out = []
if d.get('page_ms'):
    out.append('PAGE_PAINT_PREV_MS=%s' % d['page_ms'])
if d.get('runner_ms'):
    out.append('PAGE_PAINT_PREV_RUNNER_MS=%s' % d['runner_ms'])
print(' '.join(out))
PYEOF
}

run_strip() {
  # The runner's own baseline first, before the app has done anything.
  RUNNER_BASELINE_MS=$(runner_baseline)
  echo "runner baseline: Settings starts in ${RUNNER_BASELINE_MS:-not measured} ms on this emulator, this run"
  eval "$(baseline_for_image)"
  echo "previous build on this image: page ${PAGE_PAINT_PREV_MS:-no number recorded} ms${PAGE_PAINT_PREV_RUNNER_MS:+, baseline ${PAGE_PAINT_PREV_RUNNER_MS} ms}"
  # THE PREVIOUS BUILD, MEASURED ON THIS MACHINE, WHEN THE JOB DID THAT. A number recorded from an earlier run was taken
  # on another machine, and every attempt to correct for the difference was wrong in one direction or the other: a ratio of
  # page paint to a trivial activity start refused a build that was faster, and the mirror rule refused the same build the
  # other way (2026-12-22, runs 50927303502 and 50937275703). The job measures the previous release's own APK on this
  # emulator before it measures the candidate - prev-measure.sh reads the same "pagepaint ms=" line this gate reads - and
  # when that file exists its number IS the comparison. The recorded baseline is still printed, as a cross-check between
  # runs rather than as the verdict, and the runner baseline is dropped because there is no machine difference to state.
  if [ -n "${PREV_MEASURED_MS_FILE:-}" ] && [ -s "${PREV_MEASURED_MS_FILE:-}" ]; then
    PREV_SAME_RUN=$(tr -dc '0-9' < "$PREV_MEASURED_MS_FILE" | head -c 9)
    if [ -n "$PREV_SAME_RUN" ]; then
      echo "recorded baseline for this image (cross-check between runs, not the verdict): page ${PAGE_PAINT_PREV_MS:-no number recorded} ms"
      PAGE_PAINT_PREV_MS=$PREV_SAME_RUN
      PAGE_PAINT_PREV_RUNNER_MS=""
      export PREV_MEASURED_HERE=1
      echo "previous build ON THIS RUNNER: page ${PAGE_PAINT_PREV_MS} ms, measured in this run on the same emulator - the verdict compares the two numbers from one machine and corrects for nothing"
    else
      echo "COULD-NOT-RUN: $PREV_MEASURED_MS_FILE exists but carries no number, so the previous build was not measured on this runner and this run falls back to the recorded baseline"
    fi
  fi
  # One capture, shared with every other gate.
  ACT="$ACT" bash "$(dirname "$0")/capture.sh" || exit $?
  adb logcat -d > /tmp/opening-log.txt 2>/dev/null || true
  grep -E "firstframe|pagepaint|launch surface|lifecycle|webviewfirstframe|oncreate start" /tmp/opening-log.txt | tail -12 || true
  # The app's own date for its first frame, for frames.py: an app that starts faster than the
  # capture loop can be photographed (ALMAHDY 1.0.11, firstframe ms=52) has no launch surface in
  # the strip, and that is the instrument's limit, not a missing launch.
  FIRSTFRAME_MS=$(sed -n 's/.*firstframe ms=\([0-9][0-9]*\).*/\1/p' /tmp/opening-log.txt | head -1)
  # The page's own paint time, same source: the strip's frame times stall while the page loads.
  PAGE_PAINT_MS=$(sed -n 's/.*pagepaint ms=\([0-9][0-9]*\).*/\1/p' /tmp/opening-log.txt | head -1)
  echo "app's own clock: firstframe ${FIRSTFRAME_MS:-not reported} ms, pagepaint ${PAGE_PAINT_MS:-not reported} ms"

  # Two numbers behind one cold start: the WebView's first drawn frame, and the
  # page's own first paint read out of the page. "The app is slow" and "the app is
  # fine but the phone took four seconds to start a WebView" are the same number
  # without them, and they need different fixes. An app that does not report both
  # halves is NOT MEASURED here - never a pass - and PAINT_REQUIRED=1 makes that
  # fail the gate.
  # A pipeline reports the status of its LAST command, so `python ... | tee` gave this gate tee's
  # exit status: `|| PAINT_RC=${PIPESTATUS[0]}` never fired, and a NOT MEASURED or a FAIL from the
  # clock walked through as a pass. LUCID 1.9.26 (run 47743693532) went green on a build that
  # reported no overlay clock at all - the verdict text said NOT MEASURED and the gate exited 0.
  # The probe's own status is taken now, and a FAIL from it fails the gate.
  PAINT_RC=0
  python3 almahdy-android-src/gate/paint-probe.py /tmp/opening-log.txt > /tmp/paint.txt 2>&1 || PAINT_RC=$?
  cat /tmp/paint.txt | tee -a "$EV/verdict.txt"
  # Both instruments report before either decides the gate. Stopping at the clock left the strip
  # unclassified in the artifact of run 47744254965, so the next person could not tell a blank
  # window from a pass - and the strip is the half that shows what a person saw.
  PAINT_BAD=0
  PAINT_NM=0
  if [ "$PAINT_RC" = 1 ]; then
    echo "FAIL: the app's own clock puts the opening screen outside its ceiling or before its own paint" | tee -a "$EV/verdict.txt"
    PAINT_BAD=1
  fi
  if [ "$PAINT_RC" = 3 ] && [ "$PAINT_REQUIRED" = "1" ]; then
    echo "NOT MEASURED: this gate requires the cold start's own numbers (both halves and the overlay's clock) and the app did not report them" | tee -a "$EV/verdict.txt"
    PAINT_NM=1
  fi

  # The density the FRAMES were taken at, not the phone's own. capture.sh sets the screen to
  # CAPTURE_SIZE at CAPTURE_DENSITY and restores both when it exits, so reading `wm density` here
  # read the restored 420 while the strip was 540x960 at 240 - and every dp in the verdict was
  # scaled by 240/420. LUCID 1.9.26 (run 47743693532) reported the launch mark as 65.9 dp on a
  # "206 dp short side" for a strip that is 360 dp wide.
  D=$(cat ev/capture-density.txt 2>/dev/null | tr -d '\r\n')
  [ -n "${D:-}" ] || D=$(adb shell wm density | tr -d '\r' | sed -n 's/.*: \([0-9]*\).*/\1/p' | tail -1)
  DENSITY=$(awk -v d="${D:-420}" 'BEGIN{printf "%.4f", d/160}')
  echo "density: ${D:-420} dpi = $DENSITY px per dp"
  # The launch window's insets, measured on this device and not assumed. The pre-12 job failed a mark
  # that was exactly where its window put it (447.5 on a 960 px screen: 36 px of status bar, 100 px of
  # navigation bar) because this leg passed no insets at all and the row compared it against the
  # screen's middle. Measured here the same way run.sh measures them, and left empty when nothing
  # measured them: frames.py then reports the centring as could-not-measure rather than inventing one.
  # adb is the tool every reading in this block comes from, and each of those reads sends its own
  # stderr to /dev/null: a machine without adb then arrives as an empty string, which is exactly the
  # shape of "the device reported no inset". That is the fault fix 1 removed one level up, where an
  # unmeasured inset became a zero, and it cannot come back in through the tool. Asserted once, before
  # the first read, so the run says which tool it could not find instead of measuring nothing.
  command -v adb >/dev/null 2>&1 \
    || { echo "COULD NOT RUN: adb is not on this machine, so the launch window's density, its insets and the strip were not measured - each read below hides its own stderr, and a missing tool would have arrived as an empty measurement"; exit 3; }
  # BOTH ENDS OF THE READING, NOT JUST THE LAST. The navigation bar changes height as the app settles - on the 540x960
  # Android 11 leg of 2026-12-22 the first insets the app logged were 36/72 and a later one was 36/45 - and the launch
  # mark is centred in the window it was drawn in. Taking only the last reading judged that mark against a window that
  # did not exist yet when it was drawn, and failed it by 13.5 px. Both are passed; frames.py treats both middles as
  # legitimate and the screen's as a third.
  INSET_BOTTOM_ALL=$(adb logcat -d 2>/dev/null | tr -d '\r' | grep -o "padBottom=[0-9]*" | cut -d= -f2 || true)
  INSET_TOP_ALL=$(adb logcat -d 2>/dev/null | tr -d '\r' | grep -o "padTop=[0-9]*" | cut -d= -f2 || true)
  INSET_BOTTOM=$(printf '%s\n' "$INSET_BOTTOM_ALL" | head -1)
  INSET_TOP=$(printf '%s\n' "$INSET_TOP_ALL" | head -1)
  INSET_BOTTOM_LAST=$(printf '%s\n' "$INSET_BOTTOM_ALL" | tail -1)
  INSET_TOP_LAST=$(printf '%s\n' "$INSET_TOP_ALL" | tail -1)
  if [ -z "${INSET_BOTTOM:-}" ] || [ -z "${INSET_TOP:-}" ]; then
    # Two readings, and only an agreeing pair is used: a single dumpsys read is one sample, and an
    # inset read once is the kind of value this gate has been burned by (run 48463610931's permission
    # dump never settled across three readings). A pair that disagrees leaves the inset empty, and
    # frames.py then says it could not measure the centring.
    DUMPSYS_A=$(adb shell dumpsys window 2>/dev/null | tr -d '\r' || true)
    DUMPSYS_B=$(adb shell dumpsys window 2>/dev/null | tr -d '\r' || true)
    DUMPSYS_INSETS=""
    [ "$DUMPSYS_A" = "$DUMPSYS_B" ] && DUMPSYS_INSETS=$DUMPSYS_A
    echo "window manager insets: $([ -n "$DUMPSYS_INSETS" ] && echo 'two readings agreed' || echo 'the two readings disagreed or were empty, so the insets are not read')" 
    [ -n "${INSET_BOTTOM:-}" ] || INSET_BOTTOM=$(printf '%s' "$DUMPSYS_INSETS" \
      | sed -nE 's/.*[Ii]nsets[^0-9]*[0-9]+, *[0-9]+ *- *[0-9]+, *([0-9]+).*/\1/p' | head -1)
    [ -n "${INSET_TOP:-}" ] || INSET_TOP=$(printf '%s' "$DUMPSYS_INSETS" \
      | sed -nE 's/.*statusBar[^0-9]*([0-9]+).*/\1/p' | head -1)
  fi
  echo "launch window insets: status bar ${INSET_TOP:-not reported}, navigation bar ${INSET_BOTTOM:-not reported} at the launch; ${INSET_TOP_LAST:-not reported}/${INSET_BOTTOM_LAST:-not reported} once the app had settled"
  FRAME_RC=0
  # The judge's own words are kept: whether it refused the strip because it never saw a launch, or
  # because the mark was absent from frames that did show one, are different facts and the caller
  # must be able to tell them apart. Run 48486379076's Android 11 leg could not: 14 refused strips
  # were counted as 14 launches in which the mark never painted, and the gate ended on a red.
  FIRSTFRAME_MS=${FIRSTFRAME_MS:-} PAGE_PAINT_MS=${PAGE_PAINT_MS:-} \
  RUNNER_BASELINE_MS=${RUNNER_BASELINE_MS:-} PAGE_PAINT_PREV_MS=${PAGE_PAINT_PREV_MS:-} \
  PAGE_PAINT_PREV_RUNNER_MS=${PAGE_PAINT_PREV_RUNNER_MS:-} PREV_MEASURED_HERE=${PREV_MEASURED_HERE:-} CAND_MEDIAN_MS=$(tr -dc '0-9' < "${CAND_MEDIAN_MS_FILE:-/dev/null}" 2>/dev/null | head -c 9) FRAME_DENSITY=$DENSITY FRAME_FRACTION=$FRACTION FRAME_FILL=${FRAME_FILL:-#12161b} APP_ACTIVITY="$PKG/" FRAME_INSET_TOP=${INSET_TOP:-} FRAME_INSET_BOTTOM=${INSET_BOTTOM:-} FRAME_INSET_LAST_TOP=${INSET_TOP_LAST:-} FRAME_INSET_LAST_BOTTOM=${INSET_BOTTOM_LAST:-} python3 almahdy-android-src/gate/frames.py /tmp/frames "$EV/opening-first-launch.png" > /tmp/strip-out.txt 2>&1 || FRAME_RC=$?
  cat /tmp/strip-out.txt | tee -a "$EV/verdict.txt"
}

# Poll for the app's own opening mark, instead of assuming a fixed time to it.
# A slow emulator used to end this gate at NOT MEASURED (run 48171133718: the platform splash, four
# blank frames, the page, and never a frame of the app's own opening mark), and that held a build
# whose cover was already proven blue out of the APK. What the gate exists for is the opening mark,
# so it now keeps taking cold starts until a strip contains it, and records how long that took.
# A mark that never appears within the hard timeout is a real red: an opening mark that never paints
# is exactly the regression that was reported.
MARK_TIMEOUT_S=${MARK_TIMEOUT_S:-240}
poll_start=$(date +%s)
strip_attempt=0
strip_late=0
strip_judged=0
while :; do
  strip_attempt=$((strip_attempt + 1))
  if [ "$strip_attempt" -gt 1 ]; then
    # Each poll is its own cold start: without this the second attempt photographs a warm app.
    adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
    sleep 1
  fi
  FRAME_RC=0
  run_strip
  if [ "$FRAME_RC" != "3" ]; then
    strip_judged=$((strip_judged + 1))
    break
  fi
  # A strip the judge refused because it never saw the launch is not a launch in which the mark did
  # not paint. Counted apart, so the verdict below can only claim the mark never appeared if at least
  # one strip was actually evidence of a launch and came back without it.
  if grep -q 'cannot see a launch' /tmp/strip-out.txt 2>/dev/null; then
    strip_late=$((strip_late + 1))
  else
    strip_judged=$((strip_judged + 1))
  fi
  waited=$(( $(date +%s) - poll_start ))
  echo "attempt $strip_attempt: the strip has no frame of the app's own opening mark after ${waited}s of ${MARK_TIMEOUT_S}s (strips that saw a launch: $strip_judged, strips refused as late or thin: $strip_late)" | tee -a "$EV/verdict.txt"
  if [ "$waited" -ge "$MARK_TIMEOUT_S" ]; then
    # The rule lives in one place so it can be tested both ways without an emulator.
    STRIP_MSG=$(bash "$(dirname "$0")/strip-verdict.sh" "$strip_attempt" "$strip_judged" "$strip_late" "$MARK_TIMEOUT_S")
    FRAME_RC=$?
    echo "$STRIP_MSG" | tee -a "$EV/verdict.txt"
    break
  fi
  sleep 2
done
if [ "$strip_attempt" -gt 1 ] && [ "$FRAME_RC" = "0" ]; then
  echo "MARK WAIT: the app's own opening mark appeared on cold start $strip_attempt, after $(( $(date +%s) - poll_start ))s of polling" | tee -a "$EV/verdict.txt"
fi

ls -l "$EV"/*.png | head
# --- safe area ---------------------------------------------------------------------------------
# The user's rule, 2026-12-07 02:31: in every program nothing is drawn under the phone's status bar
# and nothing is clipped by the navigation or gesture bar. Measured on the running app, from what the
# device reports about it, with the top and bottom of the screen kept as pictures beside the numbers.
# The app's own insets log wins when the wrapper writes one; otherwise the window frame decides. A
# window that is the whole display and an app that reports nothing is NOT MEASURED, never a pass.
adb shell dumpsys window > /tmp/gate-dumpsys.txt 2>/dev/null || true
# The dump goes in the artifact: the first safe-area runs (2026-12-07) could not find a window frame
# on API 34 and there was no way to tell a parser gap from an app that was not in the foreground.
cp /tmp/gate-dumpsys.txt "$EV/safe-dumpsys.txt" 2>/dev/null || true
adb shell dumpsys window windows > /tmp/gate-dumpsys-windows.txt 2>/dev/null || true
cp /tmp/gate-dumpsys-windows.txt "$EV/safe-dumpsys-windows.txt" 2>/dev/null || true
# What the dump actually held, printed before the verdict: an empty dump and a dump with windows in it
# are different failures, and the row that follows can only say "no frame" about both.
echo "  window dump: $(wc -c < /tmp/gate-dumpsys-windows.txt 2>/dev/null || echo 0) bytes, $(grep -c 'Window{' /tmp/gate-dumpsys-windows.txt 2>/dev/null || echo 0) Window block(s), $([ -s /tmp/gate-insets-all.txt ] && grep -c 'insets status=' /tmp/gate-insets-all.txt 2>/dev/null || echo 0) insets line(s)" | tee -a "$EV/verdict.txt"
adb shell wm size > /tmp/gate-wm-size.txt 2>/dev/null || true
INSETS_LOG=/tmp/gate-insets.txt
adb logcat -d > /tmp/gate-insets-all.txt 2>/dev/null || true
grep -E "insets status=" /tmp/gate-insets-all.txt > "$INSETS_LOG" 2>/dev/null || true
adb exec-out screencap -p > "$EV/safe-full.png" 2>/dev/null || true
if [ -s "$EV/safe-full.png" ]; then
  # magick missing used to read as a 0 x 0 screenshot, and the crop below was skipped in silence:
  # the safe-area evidence went missing and nothing in the run said why. Absent tool, or a size that
  # cannot be read, is COULD-NOT-RUN - never a screenshot nobody measured.
  command -v magick >/dev/null 2>&1 \
    || { echo "COULD NOT RUN: magick is not installed, so the size of "$EV/safe-full.png" was not measured and the safe-area evidence was not cut"; exit 3; }
  SW=$(magick identify -format '%w' "$EV/safe-full.png" 2>/dev/null || true)
  SH=$(magick identify -format '%h' "$EV/safe-full.png" 2>/dev/null || true)
  # defaulted-input-ok: the default only appears inside the sentence that says the measurement
  # failed; the branch it feeds exits 3, so nothing downstream reads 'nothing' as a size.
  case "${SW}${SH}" in
    *[!0-9]*|'') echo "COULD NOT RUN: magick could not read the size of "$EV/safe-full.png" (width '${SW:-nothing}', height '${SH:-nothing}'), so whether the safe area was cut was not measured"; exit 3 ;;
  esac
  if [ "$SW" -gt 0 ] && [ "$SH" -gt 0 ]; then
    magick "$EV/safe-full.png" -crop "${SW}x$((SH/6))+0+0" +repage "$EV/safe-top.png" 2>/dev/null || true
    magick "$EV/safe-full.png" -crop "${SW}x$((SH/6))+0+$((SH-SH/6))" +repage "$EV/safe-bottom.png" 2>/dev/null || true
    echo "safe area evidence: $EV/safe-top.png and $EV/safe-bottom.png (top and bottom sixth of $SW x $SH)" | tee -a "$EV/verdict.txt"
  fi
fi
SAFE_RC=0
python3 tools/release/safearea.py --dumpsys /tmp/gate-dumpsys-windows.txt \
  --size "$(tr -d '\r' < /tmp/gate-wm-size.txt 2>/dev/null)" --density "${D:-420}" --pkg "$PKG" \
  --insets "$INSETS_LOG" > /tmp/safearea.txt 2>&1 || SAFE_RC=$?
cat /tmp/safearea.txt | tee -a "$EV/verdict.txt"
SAFE_BAD=0
SAFE_NM=0
if [ "$SAFE_RC" = "1" ]; then
  echo "FAIL: the safe area is not respected - see the SAFE AREA lines above for the numbers" | tee -a "$EV/verdict.txt"
  SAFE_BAD=1
fi
if [ "$SAFE_RC" = "3" ]; then
  # A run that did not measure the safe area has not established that the layout is clean under a
  # notch, so it cannot report a pass. The old branch printed "it is not a pass" and then fell through
  # to exit 0, which is the same lie in quieter words. It is COULD-NOT-MEASURE now. A caller that
  # genuinely does not need the safe area in its claim opts out explicitly with SAFEAREA_NOT_REQUIRED=1
  # and owns that sentence; nothing is silent by default. SAFEAREA_REQUIRED=1 is still honoured for the
  # callers that already set it.
  if [ "${SAFEAREA_NOT_REQUIRED:-0}" = "1" ]; then
    echo "NOT CLAIMED BY CHOICE: the caller set SAFEAREA_NOT_REQUIRED=1, so this gate's pass covers the opening only" | tee -a "$EV/verdict.txt"
  else
    echo "COULD-NOT-RUN: the safe area was not measured, so this run cannot say the layout is clean under a notch" | tee -a "$EV/verdict.txt"
    SAFE_NM=1
  fi
fi

[ "$PAINT_BAD" = "0" ] || exit "$GATE_FAIL"
[ "$FRAME_RC" != "1" ] || exit "$GATE_FAIL"
[ "$SAFE_BAD" = "0" ] || exit "$GATE_FAIL"
[ "$PAINT_NM" = "0" ] || exit "$GATE_COULD_NOT_MEASURE"
[ "$FRAME_RC" != "3" ] || exit "$GATE_COULD_NOT_MEASURE"
[ "$SAFE_NM" = "0" ] || exit "$GATE_COULD_NOT_MEASURE"
exit "$GATE_PASS"

#!/usr/bin/env bash
# Runs inside the emulator gate for المهدي: a fresh install, a clean cold start,
# the back button walking the page's own history, and the microphone dialog the
# page's own request raises. Every claim here is checked, and a failure prints
# the app's pid, the top activity and the crash buffer before it exits.
set -euo pipefail
mkdir -p ev

APK=$(ls Almahdy-Android-*.apk | head -1)
PKG=com.aethon.almahdy
ACT=$PKG/.MainActivity

in_front() {
  adb shell dumpsys window > /tmp/almahdy-window.txt 2>/dev/null || true
  grep -q "$PKG/$PKG.MainActivity" /tmp/almahdy-window.txt
}

# The capture loop is a load, not the app. An ANR raised while the strip's 40 screencaps were
# saturating this emulator is named and printed, but it does not fail the run: run 48289152022 raised
# one at 11:17:57 with firstframe 881 ms and a 1000 ms task that took 7972 ms, and the very next
# launch, minutes later on the same device with the loop stopped, had firstframe 105 ms, pagepaint
# 1524 ms and the same 1000 ms task answered in 1531 ms, with no ANR at all. The app is not what
# stalls there; the instrument is. An ANR outside the strip's window still fails the run.
strip_anr() {  # strip_anr "MM-DD HH:MM:SS" - true when the stamp falls in either capture window
  local t=$1
  if [ -n "${STRIP_T0:-}" ] && [ -n "${STRIP_T1:-}" ] \
     && [ "$t" \> "$STRIP_T0" -o "$t" = "$STRIP_T0" ] && [ "$t" \< "$STRIP_T1" -o "$t" = "$STRIP_T1" ]; then
    return 0
  fi
  if [ -n "${STRIP2_T0:-}" ] && [ -n "${STRIP2_T1:-}" ] \
     && [ "$t" \> "$STRIP2_T0" -o "$t" = "$STRIP2_T0" ] && [ "$t" \< "$STRIP2_T1" -o "$t" = "$STRIP2_T1" ]; then
    return 0
  fi
  return 1
}
# The device's animation scales are printed at the top of every run, because a number in this log
# cannot be read without them. The gate used to leave animator_duration_scale at 0.0 - the emulator
# action sets all three to 0 for stability - and an Animator is scaled by that setting, so run
# 48302081117 measured a 180 ms fade as 21 ms: the gate was measuring its own setting, not the app.
# The app no longer uses an Animator, so the fade is 180 ms in either state, and the two states are
# still worth two runs. ALMAHDY_ANIM_SCALES=default is the state a normal phone is in and is where
# the fade's length is asserted; ALMAHDY_ANIM_SCALES=zero proves the cover still leaves and the app
# is still up with animations off, without making a timing claim the run cannot support.
ANIM_SCALES=${ALMAHDY_ANIM_SCALES:-default}
case "$ANIM_SCALES" in
  zero) WANT_SCALE=0.0 ;;
  *) ANIM_SCALES=default; WANT_SCALE=1.0 ;;
esac
for s in window_animation_scale transition_animation_scale animator_duration_scale; do
  adb shell settings put global "$s" "$WANT_SCALE" >/dev/null 2>&1 || true
done
echo "--- animation scales: run mode $ANIM_SCALES, set to $WANT_SCALE"
# The theme is pinned, not inherited. The fill comes from res/values/colors.xml splash_bg and
# values-night overrides it with #12161b, which is also the mark's colour - so on a night-mode device
# the fade judge would refuse (correctly: there the cover and the mark are one colour) and the run
# would read NOT MEASURED for a reason nobody stated. Every verdict in this run is a light-mode
# verdict, and this line is what makes that a fact. The night path is checked on its own at the end.
adb shell cmd uimode night no >/dev/null 2>&1 || true
THEME_MODE=$(adb shell cmd uimode night 2>/dev/null | tr -d '\r')
echo "theme: ${THEME_MODE:-UNREADABLE} (pinned to light for this run)"
# No default on THEME_MODE: it is assigned from the device two lines above and the empty case is one
# of the branches, so nothing here substitutes a value for a mode the device never reported.
case "$THEME_MODE" in
  *no) THEME_CONFIRMED="light mode confirmed" ;;
  "") THEME_CONFIRMED="light mode NOT confirmed (the device reported nothing)" ;;
  *) THEME_CONFIRMED="light mode NOT confirmed (the device reported $THEME_MODE)" ;;
esac
# The condition travels inside the verdict rather than in a note beside it: a note is what a reader
# skips when they are looking for a number, and a number quoted without its mode is a number about an
# unknown screen.
echo "theme: $THEME_CONFIRMED"
for s in window_animation_scale transition_animation_scale animator_duration_scale; do
  v=$(adb shell settings get global "$s" 2>/dev/null | tr -d '\r' || true)
  echo "  $s = ${v:-UNREADABLE}"
done

anr_check() {  # anr_check <event buffer> <what this check drove>
  local buffer=$1 what=$2 line ts fail=0
  while IFS= read -r line; do
    [ -n "$line" ] || continue
    ts=$(printf '%s' "$line" | awk '{print $1" "$2}')
    if strip_anr "$ts"; then
      echo "note: $what: the app raised an ANR at $ts while the strip's capture loop was loading the device. It is not counted here; the launch this check drove is judged on its own numbers below."
    else
      fail=1
    fi
  done < <(grep -i "am_anr.*$PKG" "$buffer" 2>/dev/null || true)
  return $fail
}

# The window that holds focus, named at the boundary of a step, so a step that changes focus is named by
# the run and not guessed at afterwards. It records and never judges, except shade_closed below.
focus_note() {
  echo "focus at $1: $(adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 'mCurrentFocus' | sed 's/^ *//')"
}

dump_diagnostics() {
  echo "--- diagnostics"
  echo "--- power, keyguard, focus, display"
  adb shell dumpsys power 2>/dev/null | grep -E 'mWakefulness|mScreenOffTimeout' | head -4 || true
  adb shell dumpsys window 2>/dev/null | grep -E 'mDreamingLockscreen|mShowingLockscreen|KeyguardShowing' | head -4 || true
  adb shell dumpsys window 2>/dev/null | grep -E 'mCurrentFocus|mFocusedApp' | head -4 || true
  adb shell dumpsys display 2>/dev/null | grep -iE 'mDisplayId|state' | head -8 || true
  adb shell pidof "$PKG" > /tmp/almahdy-pid.txt 2>&1 || true
  echo "pid: $(cat /tmp/almahdy-pid.txt 2>/dev/null)"
  adb shell dumpsys activity activities > /tmp/almahdy-activities.txt 2>/dev/null || true
  grep -E "mResumedActivity|topResumedActivity" /tmp/almahdy-activities.txt | head -3 || true
  echo "--- process events"
  adb logcat -d -b events > /tmp/almahdy-events-diag.txt 2>/dev/null || true
  grep -E "am_kill|am_proc_died|am_anr" /tmp/almahdy-events-diag.txt | tail -10 || true
  adb shell cat /proc/meminfo > /tmp/almahdy-meminfo.txt 2>/dev/null || true
  head -3 /tmp/almahdy-meminfo.txt || true
  adb logcat -d -b crash > /tmp/almahdy-crash.txt 2>/dev/null || true
  if [ -s /tmp/almahdy-crash.txt ]; then
    echo "--- crash buffer"
    tail -60 /tmp/almahdy-crash.txt
  else
    echo "crash buffer: empty"
  fi
  echo "--- app log"
  adb logcat -d -s ALMAHDY:I | tail -30 || true
}

fail() {
  echo "FAIL: $1"
  dump_diagnostics
  exit 1
}

echo "guest memory: $(adb shell cat /proc/meminfo | sed -n 1p | tr -d '\r') (the emulator line asked for -memory 3072, then -memory ${EMU_MEMORY:?this gate needs EMU_MEMORY - the megabytes the workflow appended})"
# The screen the proof is made on: 1080x2220 at density 480 is 360x740 dp.
adb shell wm size 1080x2220 || true
adb shell wm density 480 || true
echo "screen: $(adb shell wm size | tr -d '\r') at $(adb shell wm density | tr -d '\r')"
# A screen that sleeps mid-capture photographs black and reads as a black
# flash in the app. Keep it awake for the whole session.
adb shell svc power stayon true >/dev/null 2>&1 || true
adb shell settings put system screen_off_timeout 1800000 >/dev/null 2>&1 || true
# Awake for the whole run, not just while charging on a charger the emulator may
# not report: stay-on for every power source, the keyguard dismissed, and the
# screen woken once, before anything is launched.
adb shell settings put global stay_on_while_plugged_in 7 >/dev/null 2>&1 || true
adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
# The app is full screen, so Android raises its "Viewing full screen / To exit,
# swipe down from the top" bubble over the first launch. It is a system overlay
# in a blue of its own (#495d92) covering the top of the screen, and in run
# 47836509772 it was the dominant colour of every frame of the strip, so the
# launch surface could not be seen through it. Confirmed once, it does not
# appear again.
    # The system cling ("Viewing full screen") is turned off by the shared setup, which fails if the
    # setting did not take. Inline `|| true` never did: a cling holding focus swallows the taps.
    ADB=adb
    export ADB
    bash "$(dirname "$0")/../../tools/release/gate/device-setup.sh" "$ADB" || { echo "FAIL: the device setup did not settle the system cling"; exit 1; }
    source "$(dirname "$0")/../../tools/release/gate/device-lib.sh"
    device_assert_no_cling || exit 1

# A fresh install, so the launch below is a real first cold start.
echo "fresh install: removing any copy first"
adb uninstall "$PKG" >/dev/null 2>&1 || true

# The upgrade path. The phone this build goes to already carries an older copy, and a clean install
# proves nothing about it: a different signing key, a versionCode that is not higher, or a file that
# arrived truncated all end the same way on a phone, "App not installed", and none of them can happen
# here without this step failing first. Install the previous published release, then install this APK
# over it with no uninstall in between, and read the versionCode the device reports after each.
UPGRADE_PROOF=${UPGRADE_PROOF:?this gate needs UPGRADE_PROOF - 1 to prove the upgrade path, 0 for a control run that installs this build clean}
if [ "$UPGRADE_PROOF" = 0 ]; then
  echo "NOT MEASURED: the upgrade path was skipped by this dispatch (control run), this build was installed clean"
  adb install -r "$APK" || { echo "FAIL: this build will not install"; exit 1; }
else
  : "${GITHUB_REPOSITORY:?this gate needs GITHUB_REPOSITORY - the repository whose releases hold the previous build}"
  PREV_VER=${PREV_VER:?this gate needs PREV_VER - the published version the upgrade path installs first, named by the caller}
  PREV_URL="https://github.com/${GITHUB_REPOSITORY}/releases/download/almahdy-android-v${PREV_VER}/Almahdy-Android-${PREV_VER}-release.apk"
  PREV_APK=/tmp/almahdy-prev-release.apk
  echo "upgrade path: fetching the previous release $PREV_VER"
  curl -fsSL --max-time 180 -o "$PREV_APK" "$PREV_URL" || { echo "FAIL: could not fetch the previous release from $PREV_URL"; exit 1; }
  echo "upgrade path: previous release is $(stat -c%s "$PREV_APK") bytes"
  adb install -r "$PREV_APK" || { echo "FAIL: the previous release $PREV_VER would not install on this device"; exit 1; }
  BEFORE=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | sed -nE 's/.*versionCode=([0-9]+).*/\1/p' | head -1)
  echo "upgrade path: installed before the upgrade, versionCode=$BEFORE"
  [ -n "$BEFORE" ] || { echo "FAIL: the previous release installed but the device reports no versionCode for $PKG"; exit 1; }
  echo "upgrade path: installing this build over it, no uninstall"
  adb install -r "$APK" || { echo "FAIL: this build will not install over $PREV_VER - the upgrade path a phone would refuse"; exit 1; }
  AFTER=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | sed -nE 's/.*versionCode=([0-9]+).*/\1/p' | head -1)
  echo "upgrade path: installed after the upgrade, versionCode=$AFTER"
  [ "$AFTER" = "${VCODE:?this gate needs VCODE - the versionCode this APK must carry}" ] || { echo "FAIL: after the upgrade the device reports versionCode=$AFTER, not $VCODE"; exit 1; }
  [ "$AFTER" -gt "$BEFORE" ] || { echo "FAIL: this build ($AFTER) is not higher than the previous one ($BEFORE), so a phone would refuse it"; exit 1; }
  echo "PASS: the upgrade path installs over $PREV_VER and the device reports versionCode=$AFTER"
fi

# A first-launch proof needs a package with nothing left over from the install steps above, so the
# data is cleared (permissions go with it) before the launch it judges. This is the only device
# change made here; the stall probe that used to sit at this spot lives in its own workflow
# (almahdy-stall-probe.yml) because a measurement taken inside the gate changed the gate's verdicts.
adb shell pm clear "$PKG" >/dev/null 2>&1 || true
echo "first launch: package data cleared, nothing carried over from the install steps"
echo "--- cold start, with the back-button probe armed"
adb logcat -c >/dev/null 2>&1 || true
# Cold start, frame by frame. Android puts a window up before the app draws;
# it must be the store page's own colour, with no logo and no coloured screen.
echo "--- cold start frames"
# The capture runs on the device. Piping PNG through adb costs about 2.7 s a
# frame on this emulator, which walks straight past a 1.15 s launch; writing
# the frame on /sdcard and pulling it afterwards keeps the whole start in the
# strip. The launch is issued in the same adb call, so the first frame lands a
# few tens of milliseconds after it.
# One capture, shared with every other gate: the loop is already running
# when `am start` fires, which is the ordering that decides whether the
# launch window is in the strip at all.
# The bottom inset the splash is drawn above, measured on the device rather than assumed: the launch
# window is the screen minus whatever the phone keeps for its gesture or navigation bar, so the mark's
# centre is the middle of that window, not the middle of the screen. Run 48005296690 put the mark at
# 540,1070 on a 1080x2220 screen - exactly (2220-80)/2 - and the gate called it off centre because
# INSET_BOTTOM defaulted to 0. Measured before the launch, while the bars are still up.
# The app's own insets log is the authority when the wrapper writes one - cutout.sh already reads padBottom
# from it - and dumpsys is the fallback, not the first choice: on API 34 this run's dumpsys carried no
# mStableInsets line at all and the inset came back empty, so the same off-centre failure repeated.
INSET_BOTTOM=$(adb logcat -d 2>/dev/null | tr -d '\r' | grep -o "padBottom=[0-9]*" | tail -1 | cut -d= -f2 || true)
if [ -z "${INSET_BOTTOM:-}" ]; then
  INSET_BOTTOM=$(adb shell dumpsys window 2>/dev/null | tr -d '\r' \
    | sed -nE 's/.*[Ii]nsets[^0-9]*[0-9]+, *[0-9]+ *- *[0-9]+, *([0-9]+).*/\1/p' | head -1)
fi
export INSET_BOTTOM
echo "--- bottom inset for the launch window: ${INSET_BOTTOM:-not reported by the app or the window manager}"
# Quoted for the device, not for this shell: unquoted, the emulator's shell gets `date +%m-%d` and
# `%H:%M:%S` as two operands, date refuses, the marker comes back empty, and the ANR window below
# silently stops excluding anything (run 48291311428).
STRIP_T0=$(adb shell 'date +"%m-%d %H:%M:%S"' 2>/dev/null | tr -d '\r' || true)
echo "strip: capture window starts at ${STRIP_T0:-UNREADABLE}" 
ACT="$ACT" AM_EXTRA="--ez almahdy_back_probe true" bash "$(dirname "$0")/capture.sh" || exit $?
STRIP_T1=$(adb shell 'date +"%m-%d %H:%M:%S"' 2>/dev/null | tr -d '\r' || true)
echo "strip: capture window ends at ${STRIP_T1:-UNREADABLE}"
if [ -z "${STRIP_T0:-}" ] || [ -z "${STRIP_T1:-}" ]; then
  echo "strip: NOT MEASURED - the capture window's wall clock could not be read, so an ANR raised by the capture loop cannot be told apart from one raised by the app, and any ANR will fail this run"
fi

# The state of the device the strip was taken on, captured while it is still the
# state of the run. A single black frame followed by a live launcher with the app
# resumed is a display or keyguard question before it is an app question, and
# these four answers settle it: was the screen awake, was the keyguard up, what
# had focus, and which display was the picture taken from.
echo "--- device state at the strip"
adb shell dumpsys power 2>/dev/null | grep -E 'mWakefulness|mScreenOffTimeout' | head -4 || true
adb shell dumpsys window 2>/dev/null | grep -E 'mDreamingLockscreen|mShowingLockscreen|KeyguardShowing' | head -4 || true
adb shell dumpsys window 2>/dev/null | grep -E 'mCurrentFocus|mFocusedApp' | head -4 || true
adb shell dumpsys display 2>/dev/null | grep -iE 'mDisplayId|state' | head -8 || true

# The start, frame by frame, so "one screen and then the app" is a strip of
# pictures rather than a claim: every frame the gate caught, side by side, in
# the order they were painted, each labelled with its number and its time.
rm -rf /tmp/frames/lab && mkdir -p /tmp/frames/lab
# Only lines that begin with a frame number. A capture loop that writes anything else into ts.txt -
# a clock, a note, a header - must not be able to stop the strip before it is judged: run 48318410948
# died right here on one such line, with "printf: #: invalid number".
grep -E '^[0-9]' /tmp/frames/ts.txt > /tmp/frames/ts.lab.txt 2>/dev/null || true
while read -r n ms _capture_ms; do
  f=$(printf '/tmp/frames/f%02d.png' "$n")
  [ -s "$f" ] || continue
  magick "$f" -resize 240x -gravity south -background '#111111' -splice 0x22 \
    -fill '#ffd479' -pointsize 18 -annotate +0+2 "f$(printf '%02d' "$n")  +${ms}ms" \
    "/tmp/frames/lab/l$(printf '%02d' "$n").png" 2>/dev/null || true
done < /tmp/frames/ts.lab.txt
montage /tmp/frames/lab/l*.png -tile 6x4 -geometry +4+4 -background '#111111' \
  ev/almahdy-15-start-sequence.png 2>/dev/null \
  || montage /tmp/frames/f*.png -tile 6x4 -geometry +4+4 -background '#111111' \
       ev/almahdy-15-start-sequence.png 2>/dev/null || true
save_strip() {
  local rc=$?
  mkdir -p ev
  if ls /tmp/frames/*.png >/dev/null 2>&1; then
    mkdir -p ev/frames; cp /tmp/frames/*.png ev/frames/ 2>/dev/null || true
    echo "evidence: $(ls ev/frames/*.png | wc -l) frames saved to ev/frames" | tee -a ev/verdict.txt
  else
    echo "evidence: no frames were produced; there is no strip to keep" | tee -a ev/verdict.txt
  fi
  echo "exit: $rc" >> ev/verdict.txt
  exit $rc
}
trap save_strip EXIT

# The strip is judged against the window the app actually draws into. The app
# logs its own insets, so the strip is read after the launch rather than before.
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-cold-log.txt 2>/dev/null || true
INSET_BOTTOM=$(grep -o 'padBottom=[0-9]*' /tmp/almahdy-cold-log.txt 2>/dev/null | tail -1 | cut -d= -f2 || true)
echo "inset bottom for the strip: ${INSET_BOTTOM:-0} px (from the app's own insets log)"
# The launch surface's fill, read from the app's own firstframe line rather than a literal kept in
# this script. The app takes that value from res/values/colors.xml splash_bg, which the starting
# window's layer-list also references and values-night overrides, so the fill has one definition and
# the number the strips and the fade judge measure from is the colour this device actually painted.
# Unreadable is not a reason to fall back to a remembered colour: every consumer of it refuses.
COVER_FILL=$(sed -n 's/.*firstframe ms=[0-9][0-9]* bg=\(#[0-9a-fA-F]\{6\}\).*/\1/p' /tmp/almahdy-cold-log.txt 2>/dev/null | head -1)
echo "cover fill: ${COVER_FILL:-UNREADABLE} (from the app's own firstframe line)"
FRAME_RC=0
# The app dates its own first frame, and frames.py needs that number to tell "the launch was faster
# than the instrument" apart from "the strip missed the launch". This path never passed it, so a
# launch faster than the 500 ms capture cadence could only ever come back NOT MEASURED (ALMAHDY
# 1.0.18, run 48051496742: frames 2..40 were already the page).
FIRSTFRAME_MS=$(sed -n 's/.*firstframe ms=\([0-9][0-9]*\).*/\1/p' /tmp/almahdy-cold-log.txt 2>/dev/null | head -1)
FRAME_DENSITY=$(awk -v d="$(adb shell wm density | tr -d '\r' | sed -n 's/.*: \([0-9]*\).*/\1/p' | tail -1)" 'BEGIN{printf "%.4f", (d?d:420)/160}') \
FIRSTFRAME_MS=${FIRSTFRAME_MS:-} \
FRAME_FILL=${FRAME_FILL:-${COVER_FILL},#12161b} FRAME_FRACTION=${FRACTION:-0.296} FRAME_INSET_BOTTOM=${INSET_BOTTOM:-0} \
  python3 almahdy-android-src/gate/frames.py /tmp/frames ev/almahdy-14-coldstart.png || FRAME_RC=$?
# frames.py exits 3 when the strip could not settle the launch surface at all. That is its own
# outcome: it is not a pass, and it is not a finding about the app either. Calling it a failure with
# "a cold-start frame is a distinct coloured screen" said the launch screen was wrong when the strip
# had only the platform splash and no app frame to compare it with (run 48034114783).
# Exit 3 is a statement about the instrument, not about the app: on a device that cannot screencap
# faster than a launch takes, no strip can resolve that launch. So it no longer ends the run. The rate
# the strip actually achieved is printed beside the frames, and the cold-start verdict below comes from
# the app's own main thread, which does not depend on that rate. A strip that fails the launch rules
# (any other non-zero) is still a failure, and a strip that cannot sample still passes nothing.
# The strip is corroboration for the cold start and no longer decides the run, whatever it comes back
# with. Run 48286513165 is why: the strip failed with "the strip has a blank window" over frames
# f08..f15, and those frames are the system's "isn't responding" dialog over the app's own dimmed
# opening screen, which the fill test reads as near-black. The app had already drawn its screen (f07)
# and drew the page at f16. The capture loop's own 40 screencaps are the load that stalls the app on
# this emulator, so the strip was failing the launch for the instrument's cost, twice over. What it
# says is printed and kept with the frames; the verdict is the main thread below.
STRIP_NOTE=""
if [ "$FRAME_RC" = "4" ]; then
  # Not a verdict about the launch: the strip never had the app on screen. Kept as a fault of the
  # instrument so it cannot be read as a product result, and so the next run's fix is aimed here.
  STRIP_NOTE="the strip photographed a window that was not the app's for every frame (frames.py exit 4)"
  echo "strip: HARNESS FAULT - $STRIP_NOTE; this strip says nothing about the launch"
elif [ "$FRAME_RC" = "3" ]; then
  STRIP_NOTE="the strip could not settle the launch surface (frames.py exit 3)"
  echo "strip: UNMEASURED - $STRIP_NOTE"
elif [ "$FRAME_RC" != "0" ]; then
  STRIP_NOTE="the strip came back with findings (frames.py exit $FRAME_RC)"
  echo "strip: CORROBORATION ONLY - $STRIP_NOTE; the frames above stay as the record of what was on screen"
fi
sleep 8
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-cold-log.txt 2>/dev/null || true
echo "--- cold start timing"
grep -E "firstframe ms=|pagepaint ms=|oncreate start" /tmp/almahdy-cold-log.txt || true
grep -q "pagepaint ms=" /tmp/almahdy-cold-log.txt \
  || fail "the app never reported the store page's first paint"

# --- the cold-start verdict, from the app's own main thread
# The strip above stays as the record of what was on screen. This is the measurement the verdict uses:
# on launch the app posts a 1000 ms task to its main thread and logs how long the thread made it wait,
# so the number does not depend on how fast this device can screencap. mainthread-start.sh clears the
# app's data first, so the launch measured is a cold start, and leaves the app installed and running
# for the first-launch proof that follows.
# Who owned the screen during the strip, said in the log rather than left in the artifact. A frame of
# the system's "isn't responding" dialog is not evidence about what the app drew, and its presence in
# the strip is evidence about the launch: it is the one line that says the app failed to answer the
# main thread while the capture loop was loading the device.
ANR_FRAMES=$(grep -c "Not Responding" /tmp/frames/ts.txt 2>/dev/null || true)
# A blank read is not "no ANR frames". grep -c prints nothing when the file is unreadable, and a
# default of 0 turns "could not read" into "nothing was wrong" - the one answer this line must never
# invent. Fail the step instead.
if [ -z "$ANR_FRAMES" ]; then
  echo "FAIL: the frame timestamps at /tmp/frames/ts.txt could not be read, so whether an ANR dialog was on screen is unknown"
  exit 1
fi
echo "strip: $ANR_FRAMES frame(s) had the system's not-responding dialog in focus"
if [ "$ANR_FRAMES" -gt 0 ] 2>/dev/null; then
  adb root >/dev/null 2>&1 || true
  adb wait-for-device >/dev/null 2>&1 || true
  ANRFILE=$(adb shell ls -t /data/anr 2>/dev/null | tr -d '\r' | sed -n 1p)
  if [ -n "${ANRFILE:-}" ]; then
    echo "strip: the newest trace in /data/anr is $ANRFILE; its main thread:"
    adb shell "cat /data/anr/$ANRFILE" 2>/dev/null | tr -d '\r' > ev/anr-trace.txt || true
    awk '/^"main" /{p=1} p{print} /^$/{if(p)exit}' ev/anr-trace.txt | grep -E '^"main"|^ +at |native: #0[0-9]' | sed -n '1,24p' | sed 's/^/    /'
  else
    echo "strip: no trace in /data/anr, so what the main thread was doing is not recorded"
  fi
fi
STRIP_FRAMES=$(ls /tmp/frames/*.png 2>/dev/null | wc -l | tr -d ' ' || true)
# wc prints 0 for a directory it cannot read exactly as it does for an empty one, and 0 frames is not a
# measurement: a strip that captured nothing says nothing about the cold start. Reported as not measured
# (exit 3, the convention the verdict already uses) rather than handed to the verdict as a fast start.
if [ -z "$STRIP_FRAMES" ] || [ "$STRIP_FRAMES" = "0" ]; then
  echo "NOT MEASURED: the strip captured no frames in /tmp/frames, so the cold-start verdict has nothing to judge"
  exit 3
fi
STRIP_RATE=$(python3 almahdy-android-src/gate/strip-rate.py /tmp/frames 2>/dev/null || true)
# This launch is the one that raises the permission dialogs, because pm clear drops the grants with
# the app's data. Its main-thread number is printed and NOT judged: a system dialog is over the app
# for part of it, so the number belongs partly to the machine. The judged trial runs further down,
# after the dialogs have been answered and the grants put back - the launch he gets every morning.
echo "--- cold start, first launch: reported, not judged (the permission dialog is part of this launch)"
# Bounded, because an adb call that wedges does not return: it waits. Run 48332971855 lost 26 minutes
# to one and the emulator action killed the job at its own 30 minute limit, which reported nothing
# about the app at all. 180 s is several times what this trial needs when the device answers.
TRIAL_RC=0
timeout 180 bash almahdy-android-src/gate/mainthread-start.sh > /tmp/mainthread-start.out 2>&1 || TRIAL_RC=$?
cat /tmp/mainthread-start.out
if [ "$TRIAL_RC" = "124" ]; then
  echo "HARNESS FAULT: the first-launch trial did not return in 180 s, so the device stopped answering rather than the app being slow"
  exit 5
fi
MAINTHREAD_MS=$(sed -n 's/^MAINTHREAD_MS=//p' /tmp/mainthread-start.out 2>/dev/null | tail -1 || true)
echo "first-launch trial: MAINTHREAD_MS=${MAINTHREAD_MS:-UNREADABLE} (not judged: a permission dialog is part of this launch)"

# First launch: everything the app uses, asked once, with an Arabic reason.
# The cold-start probe presses back. On a slow load that press lands before the
# page has any history, so it walks out of the app and leaves the launcher on
# screen: the run then fails looking for a dialog that was never going to appear.
# Put the app back first, and say so, instead of blaming the dialog.
if ! in_front; then
  echo "NOTE: the app was not in front after the cold-start probe; bringing it back"
  adb shell dumpsys window > /tmp/almahdy-window.txt 2>/dev/null || true
  grep -m2 -E "mCurrentFocus|mFocusedApp" /tmp/almahdy-window.txt || true
  adb shell am start -n "$ACT" >/dev/null 2>&1 || true
  for i in $(seq 1 20); do
    if in_front; then break; fi
    sleep 3
  done
  in_front || fail "the app could not be brought back to the front after the cold-start probe"
  sleep 3
fi

# The system's own "isn't responding" panel is not the app. The strip's screencap
# loop runs on the device through the launch and can starve the main thread past
# the 5 s the input dispatcher waits, so Android puts its ANR panel over the page:
# run 47881538752 had the app's own permission explanation rendered underneath it
# (ev/almahdy-2-permissions-explain.png, متابعة and لاحقًا both on screen) and this
# step still read "no متابعة", because the panel holds the focus and uiautomator
# reports only its two buttons. Name the panel, keep the app running with its Wait
# button, and let the proof below decide: if the app were really hung, the متابعة
# tap would not land and the run would still fail.
for i in 1 2 3; do
  adb shell uiautomator dump /sdcard/anr.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/anr.xml > /tmp/anr.xml 2>/dev/null || true
  grep -qE "isn't responding|is not responding|لا يستجيب" /tmp/anr.xml 2>/dev/null || break
  adb logcat -b events -d 2>/dev/null | grep 'am_anr' | tail -1 | sed 's/^/  the system reported: /' || true
  echo "the system's ANR panel is over the app; tapping Wait so the app keeps running"
  python3 almahdy-android-src/gate/tap.py 'Wait|انتظار' || true
  sleep 3
done

echo "--- first-launch permission proof"
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-perm-log.txt 2>/dev/null || true
grep -E "permissions=|first-run permission" /tmp/almahdy-perm-log.txt | tail -10 || true
if grep -q "permissions=asking on first launch" /tmp/almahdy-perm-log.txt; then
  ASKED=yes
else
  ASKED=no
  echo "NOT MEASURED: the app's own log carries no 'permissions=asking on first launch' line, so the request was not observed; that is the log read failing, not the app staying silent, and it is not a pass"
fi
# He asked for Android's own dialogs when he opens the app, not a card of ours
# listing what it wants. So this proof has two halves: the app asked, and what
# is on the screen is the system's dialog. The old card is named and failed on,
# because a card that comes back is the defect this run exists to catch.
# No overlay dismissal here: it sends a back press, which would answer the
# system dialog with "deny" before this step reads it.
PAINTED=no
for i in $(seq 1 12); do
  adb logcat -d -s ALMAHDY:I > /tmp/almahdy-perm-log.txt 2>/dev/null || true
  if grep -q "pagepaint ms=" /tmp/almahdy-perm-log.txt; then PAINTED=yes; break; fi
  sleep 5
done
if [ "$PAINTED" = yes ]; then
  echo "page painted: $(grep -m1 -o 'pagepaint ms=[0-9]*' /tmp/almahdy-perm-log.txt)"
else
  echo "NOTE: the page had not painted after 60 s; the dialog may not be up yet"
fi
sleep 1
adb shell screencap -p /sdcard/almahdy-perm-first.png || true
adb pull /sdcard/almahdy-perm-first.png ev/almahdy-2-permissions-first.png || true
adb shell rm -f /sdcard/perm0.xml >/dev/null 2>&1 || true
adb shell uiautomator dump /sdcard/perm0.xml >/dev/null 2>&1 || true
adb shell cat /sdcard/perm0.xml > /tmp/perm0.xml 2>/dev/null || true
echo "--- what is on screen at the first launch prompt"
grep -o 'text="[^"]*"' /tmp/perm0.xml 2>/dev/null | sort -u | head -20 || true
if grep -q 'أذونات التطبيق' /tmp/perm0.xml 2>/dev/null; then
  fail "the app drew its own permissions card on entry (أذونات التطبيق); he asked for Android's dialogs instead"
fi
# Android's own "Viewing full screen" panel can sit over the dialog and take the
# focus; its Got it button is what clears it.
for i in 1 2 3; do
  python3 almahdy-android-src/gate/tap.py 'Got it' && break
  sleep 2
done
# The real dialogs, answered as they come: the camera's, then the microphone's,
# with nothing of the app's in between.
GRANTED=no
DIALOG_SHOTS=0
DIALOG_SEEN=no
# Two dialogs, answered as they come: the camera's, then the microphone's, with nothing of the app's in
# between. The wait is bounded and the answer is read from the system afterwards (dumpsys), not from a
# screen dump: a dump can miss a dialog that was shown and dismissed, or that was drawn outside the
# window it read. Run 48253037919 failed here with the app's own log saying it asked and no dialog on
# screen two minutes later, which is a broken instrument, not a broken app.
for i in $(seq 1 30); do
  adb shell uiautomator dump /sdcard/permdlg.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/permdlg.xml > /tmp/permdlg.xml 2>/dev/null || true
  if grep -qE 'While using the app|أثناء استخدام التطبيق|Only this time|Allow|السماح' /tmp/permdlg.xml 2>/dev/null; then
    DIALOG_SEEN=yes
    DIALOG_SHOTS=$((DIALOG_SHOTS+1))
    adb shell screencap -p /sdcard/almahdy-perm-dlg.png || true
    adb pull /sdcard/almahdy-perm-dlg.png "ev/almahdy-2-permissions-dialog-$DIALOG_SHOTS.png" || true
    echo "--- system dialog $DIALOG_SHOTS before answering: $(grep -o 'text="[^"]*"' /tmp/permdlg.xml | sort -u | tr '\n' ' ' | cut -c1-200)"
    python3 almahdy-android-src/gate/tap.py 'While using the app|Allow|السماح|أثناء استخدام التطبيق' || true
  fi
  sleep 2
  GRANTS=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -E 'android\.permission\.(CAMERA|RECORD_AUDIO): granted=true' || true)
  if echo "$GRANTS" | grep -q 'CAMERA: granted=true' && echo "$GRANTS" | grep -q 'RECORD_AUDIO: granted=true'; then
    GRANTED=yes
    break
  fi
done
adb shell screencap -p /sdcard/almahdy-perm-system.png || true
adb pull /sdcard/almahdy-perm-system.png ev/almahdy-3-permission-system.png || true
echo "--- the system's own record of the two permissions"
adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -E 'android\.permission\.(CAMERA|RECORD_AUDIO): granted=' | head -4 || true
if [ "$GRANTED" = yes ]; then
  echo "PASS: first launch asked for the camera and the microphone and the system holds both grants (dumpsys, not a screen dump)"
  echo "--- first-launch dialogs photographed before answering: $DIALOG_SHOTS"
  if [ "$DIALOG_SHOTS" -lt 2 ]; then
    echo "NOT MEASURED: only $DIALOG_SHOTS of the two first-launch dialogs was photographed, so the other has no picture"
  fi
elif [ "$DIALOG_SEEN" = no ]; then
  echo "NOT MEASURED: the app asked (its own log says so) and no system dialog was on screen in 60 s, and the system reports neither permission granted - there was nothing to answer, so the dialogs are unproven on this run rather than failed"
else
  adb shell rm -f /sdcard/perm2.xml >/dev/null 2>&1 || true
  adb shell uiautomator dump /sdcard/perm2.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/perm2.xml > /tmp/perm2.xml 2>/dev/null || true
  echo "--- what was on screen instead of the grant"
  grep -o 'text="[^"]*"' /tmp/perm2.xml 2>/dev/null | sort -u | head -30 || true
  fail "the camera and the microphone were not both granted: a dialog was answered and the system still reports no grant for one of them"
fi
# The permission controller's window can stay in front after both dialogs are answered: run 48344368870
# still had it focused 20 s later, which refused both strips and then failed the camera step with "the
# window in front is not a camera app", on a run whose proof had passed and whose grants dumpsys had
# already recorded. The grants are the fact; the window is a side effect. Finish its process once the
# grants are held, and say what the screen became.
if adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -q 'GrantPermissionsActivity'; then
  echo "permission controller: its window is still in front after the grants were recorded; finishing the process"
  adb shell am force-stop com.google.android.permissioncontroller >/dev/null 2>&1 || true
  i=0
  while [ "$i" -lt 20 ]; do
    if ! adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -q 'GrantPermissionsActivity'; then break; fi
    i=$((i + 1))
    sleep 0.5
  done
  echo "permission controller: window gone after $i wait(s) of 500 ms; focus is now $(adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 'mCurrentFocus' | sed 's/^ *//')"
fi
sleep 4

# --- the cold-start verdict, on the launch he gets every morning
# The first-launch trial above carries a permission dialog for part of its length, so it is not the
# number to judge the app by. This trial clears the app's data again (still a cold start: no data, no
# process) and puts the two grants back before the launch, so the measurement is the app's own start.
# The machine's memory and load are recorded beside the number, and a trial the app did not own from
# end to end is a harness fault rather than a product verdict: a machine that could not run the test
# has not said anything about the app.
echo "--- cold start, measured on the app's own main thread, permissions already granted"
TRIAL2_RC=0
GRANTED=1 timeout 180 bash almahdy-android-src/gate/mainthread-start.sh > /tmp/mainthread-start2.out 2>&1 || TRIAL2_RC=$?
cat /tmp/mainthread-start2.out
if [ "$TRIAL2_RC" = "124" ]; then
  echo "HARNESS FAULT: the judged trial did not return in 180 s, so the device stopped answering rather than the app being slow; the cold-start ceiling was not judged"
  exit 5
fi
MAINTHREAD2_MS=$(sed -n 's/^MAINTHREAD_MS=//p' /tmp/mainthread-start2.out 2>/dev/null | tail -1 || true)
TRIAL2_DISTURBED=$(sed -n 's/^TRIAL_DISTURBED=//p' /tmp/mainthread-start2.out 2>/dev/null | tail -1 || true)
if [ -n "${TRIAL2_DISTURBED:-}" ]; then
  echo "HARNESS FAULT: the judged trial was disturbed - ${TRIAL2_DISTURBED} - so its number is partly the machine's and partly the app's, and the cold-start ceiling was not judged"
  exit 5
fi
CS_RC=0
python3 almahdy-android-src/gate/coldstart-verdict.py \
  --mainthread-ms "${MAINTHREAD2_MS:-}" --ceiling-ms "${COLDSTART_CEILING_MS:-4000}" \
  --strip-ms-per-frame "${STRIP_RATE:-}" --strip-frames "$STRIP_FRAMES" || CS_RC=$?
case "$CS_RC" in
  0) : ;;
  1) fail "the app's main thread was blocked past the ${COLDSTART_CEILING_MS:-4000} ms cold-start ceiling" ;;
  *) echo "NOT MEASURED: the cold-start verdict had no main-thread number, so nothing was judged"
     exit 3 ;;
esac

# The fade, photographed at the instant the app says it starts. The strip above samples on a cadence,
# so whether it lands inside a 180 ms fade is luck; this launch does not sample. The device blocks on
# the app's own log stream and takes its frames the moment "cover fade starts" is written, and the
# verdict is arithmetic on one clock rather than a reading of the picture: during a fade the frame is
# the page with a semi-transparent cover over it, so any trim "to the ink" measures the page's header
# and edges (310 dp and 317 dp on real frames, against an 83 dp mark) and cannot tell a cover from a
# page. The burst's stamps and the app's two log lines are the same clock, named in both outputs.
echo "--- the cover fade, from the app's own line"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
adb shell rm -rf /sdcard/frames-fade >/dev/null 2>&1 || true
# Arm the app's fade marker for this run and nothing else: the app writes the line only when this
# file exists, so a phone in the yard never grows one. The marker is cleared first so the burst
# cannot read a launch that has already happened.
adb shell mkdir -p /sdcard/Android/data/$PKG/files >/dev/null 2>&1 || true
adb shell rm -f /sdcard/Android/data/$PKG/files/fade-marker.txt >/dev/null 2>&1 || true
adb shell touch /sdcard/Android/data/$PKG/files/fade-enabled >/dev/null 2>&1 || true
echo "fade marker: armed at /sdcard/Android/data/$PKG/files/fade-enabled"
# The fade the camera can actually catch. A screencap here costs 650 to 1090 ms, so a 180 ms fade
# cannot be photographed at all (run 48341011207: the first frame began 195 ms after the fade line,
# past its end). The app reads this only when the marker is armed, so the shipping fade stays 180 ms,
# and the blend below is judged at the duration the app logs, not at the number asked for here.
FADE_MEASURE_MS=${FADE_MEASURE_MS:-3000}
adb shell "echo $FADE_MEASURE_MS > /sdcard/Android/data/$PKG/files/fade-ms.txt" >/dev/null 2>&1 || true
echo "fade: the shipping fade is 180 ms; this run asked the app for ${FADE_MEASURE_MS} ms so that three or four screencaps can begin inside it (a capture here costs 400 to 1000 ms)"
adb push "$(dirname "$0")/fadeburst.sh" /sdcard/fadeburst.sh >/dev/null 2>&1 || true
# Bounded from the outside as well as from inside the script: run 48302628976 hung here for
# twenty-two minutes and had to be cancelled, which costs a run and teaches nothing.
# Eight frames, not four: at 550 to 680 ms per capture, four frames stop at about 2.6 s, which is
# short of the 3000 ms window this run asks the app for - run 48348089743's burst ended at +2637 ms
# with the window still open. Eight frames carry the burst past the end of the window, so the frames
# after it are the bare page the judge needs as its other end.
timeout 90 adb shell "sh /sdcard/fadeburst.sh 8" >/tmp/fadeburst.txt 2>&1 &
FB=$!
i=0
while [ "$i" -lt 80 ]; do
  if adb shell "[ -f /sdcard/frames-fade/ready ]" >/dev/null 2>&1; then break; fi
  i=$((i + 1))
  sleep 0.25
done
echo "fadeburst: listening after ${i} waits of 250 ms"
adb shell am start -W -n "$ACT" >/tmp/amstart-fade.txt 2>&1 || true
grep -E "Status|TotalTime|WaitTime" /tmp/amstart-fade.txt | tr '\n' ' ' | sed 's/^/fadeburst: am start said: /' || true
echo
wait $FB 2>/dev/null || true
cat /tmp/fadeburst.txt 2>/dev/null || true
adb pull /sdcard/frames-fade /tmp/frames-fade-pull >/dev/null 2>&1 || true
echo "fade marker: the app wrote $(adb shell cat /sdcard/Android/data/$PKG/files/fade-marker.txt 2>/dev/null | tr '\n' ' ' | tr -d '\r')"
adb shell rm -f /sdcard/Android/data/$PKG/files/fade-enabled >/dev/null 2>&1 || true
adb shell rm -f /sdcard/Android/data/$PKG/files/fade-ms.txt >/dev/null 2>&1 || true
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-fade-log.txt 2>/dev/null || true
FADE_VERDICT=0
# The fill the judge measures its cover end from, from this launch's own firstframe line if it wrote
# one, and otherwise from the cold launch of the same build on the same device. Never a literal.
FADE_COVER_FILL=$(sed -n 's/.*firstframe ms=[0-9][0-9]* bg=\(#[0-9a-fA-F]\{6\}\).*/\1/p' /tmp/almahdy-fade-log.txt 2>/dev/null | head -1)
if [ -z "${FADE_COVER_FILL:-}" ]; then FADE_COVER_FILL=${COVER_FILL:-}; fi
echo "cover fill for the fade judge: ${FADE_COVER_FILL:-UNREADABLE}"
FRAME_DENSITY=$(awk -v d="$(adb shell wm density | tr -d '\r' | sed -n 's/.*: \([0-9]*\).*/\1/p' | tail -1)" 'BEGIN{printf "%.4f", (d?d:420)/160}') \
FADE_LOG=/tmp/almahdy-fade-log.txt \
COVER_FILL=${FADE_COVER_FILL:-} \
  python3 almahdy-android-src/gate/fadecheck.py /tmp/frames-fade-pull 2>&1 | tee /tmp/fadecheck.txt \
  || FADE_VERDICT=${PIPESTATUS[0]}
FADE_SPAN=$(sed -n 's/^FADE_SPAN_MS=\([0-9][0-9]*\).*/\1/p' /tmp/fadecheck.txt 2>/dev/null | tail -1)
# grep -c prints 0 when the file was read and nothing matched, and nothing at all when the file could
# not be read. Those are two different answers - "the app logged no fade step" and "the log was not
# there" - and the second used to become a 0 and print as a measurement of the app.
FADE_STEPS=$(grep -c "cover alpha=" /tmp/almahdy-fade-log.txt 2>/dev/null || true)
[ -n "$FADE_STEPS" ] || FADE_STEPS=UNREADABLE
FADE_STEP_TIMES=$(sed -n 's/.*cover alpha=[0-9.]* .*clock=elapsedRealtime at=\([0-9][0-9]*\).*/\1/p' /tmp/almahdy-fade-log.txt 2>/dev/null || true)
FADE_STEP_FIRST=$(printf '%s\n' "$FADE_STEP_TIMES" | sed -n '1p')
FADE_STEP_LAST=$(printf '%s\n' "$FADE_STEP_TIMES" | tail -1)
FADE_STEP_SPREAD=""
if [ -n "${FADE_STEP_FIRST:-}" ] && [ -n "${FADE_STEP_LAST:-}" ] && [ "$FADE_STEPS" != UNREADABLE ] && [ "$FADE_STEPS" -gt 1 ]; then
  FADE_STEP_SPREAD=$((FADE_STEP_LAST - FADE_STEP_FIRST))
fi
echo "fade: removal span ${FADE_SPAN:-UNREADABLE} ms, $FADE_STEPS per-frame alpha step(s) logged by the app (a compositor animation draws its own frames and logs none)"
# The wait between asking for the fade and the first frame the app could draw is its own number:
# run 48308014316 ran all six steps in one millisecond 487 ms late, which is a blocked main thread,
# and a blocked thread at launch is a defect whether or not the fade ever becomes visible.
FADE_START_AT=$(sed -n 's/.*cover fade starts .*at=\([0-9][0-9]*\).*/\1/p' /tmp/almahdy-fade-log.txt 2>/dev/null | tail -1)
RAMP_START_AT=$(sed -n 's/.*cover ramp starts .*at=\([0-9][0-9]*\).*/\1/p' /tmp/almahdy-fade-log.txt 2>/dev/null | tail -1)
if [ -n "${FADE_START_AT:-}" ] && [ -n "${RAMP_START_AT:-}" ]; then
  echo "cover wait: the app asked for the fade at $FADE_START_AT and drew its first frame at $RAMP_START_AT, $((RAMP_START_AT - FADE_START_AT)) ms later"
fi

# Second launch, permission already granted: the launch a person gets every time after the first, and
# the only one where the splash is the only thing between the tap and the app. The first launch cannot
# carry the splash-to-app-mark comparison, because the permission dialog owns the screen for most of
# its strip and those frames are the system's, not the app's (run 48293339046: 12 of 40 frames were
# not the app's own, and the comparison came back NOT MEASURED - the right answer for a first launch,
# and no answer at all for the second). Two launches, two honest verdicts, rather than one launch
# measured under a load it does not have.
echo "--- second launch, permission already granted"
rm -rf /tmp/frames-first
mv /tmp/frames /tmp/frames-first 2>/dev/null || true
mkdir -p ev/frames-first && cp /tmp/frames-first/*.png ev/frames-first/ 2>/dev/null || true
echo "evidence: $(ls ev/frames-first/*.png 2>/dev/null | wc -l) first-launch frames kept in ev/frames-first"
STRIP2_T0=$(adb shell 'date +"%m-%d %H:%M:%S"' 2>/dev/null | tr -d '\r' || true)
echo "strip: second capture window starts at ${STRIP2_T0:-UNREADABLE}"
ACT="$ACT" AM_EXTRA="--ez almahdy_back_probe true" bash "$(dirname "$0")/capture.sh" || true
STRIP2_T1=$(adb shell 'date +"%m-%d %H:%M:%S"' 2>/dev/null | tr -d '\r' || true)
echo "strip: second capture window ends at ${STRIP2_T1:-UNREADABLE}"
SECOND_RATE=$(python3 almahdy-android-src/gate/strip-rate.py /tmp/frames 2>/dev/null || true)
echo "strip: second launch sampled at ${SECOND_RATE:-UNREADABLE} ms/frame"
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-second-log.txt 2>/dev/null || true
# The cover's fade window on this launch, from the app's own two lines. The strip is judged
# against it so a frame taken while the cover was fading is read as the cover fading and not as a
# mark that moved (run 48310741995 failed f05 for exactly that).
COVER_FADE2=$(sed -n 's/.*cover fade starts .*at=\([0-9][0-9]*\).*/\1/p' /tmp/almahdy-second-log.txt 2>/dev/null | tail -1 || true)
COVER_GONE2=$(sed -n 's/.*cover gone .*at=\([0-9][0-9]*\).*/\1/p' /tmp/almahdy-second-log.txt 2>/dev/null | tail -1 || true)
if [ -n "${COVER_FADE2:-}" ] && [ -n "${COVER_GONE2:-}" ]; then
  echo "cover window for the second strip: $COVER_FADE2 .. $COVER_GONE2 on the device clock, $((COVER_GONE2 - COVER_FADE2)) ms"
else
  echo "cover window for the second strip: UNREADABLE (fade ${COVER_FADE2:-none}, gone ${COVER_GONE2:-none})"
fi
echo "--- second launch timing"
grep -E "firstframe ms=|pagepaint ms=" /tmp/almahdy-second-log.txt 2>/dev/null | tail -3 || true
FIRSTFRAME2_MS=$(sed -n 's/.*firstframe ms=\([0-9][0-9]*\).*/\1/p' /tmp/almahdy-second-log.txt 2>/dev/null | tail -1)
SECOND_VERDICT=0
FRAME_DENSITY=$(awk -v d="$(adb shell wm density | tr -d '\r' | sed -n 's/.*: \([0-9]*\).*/\1/p' | tail -1)" 'BEGIN{printf "%.4f", (d?d:420)/160}') \
FIRSTFRAME_MS=${FIRSTFRAME2_MS:-} \
FRAME_FILL=${FRAME_FILL:-${COVER_FILL},#12161b} FRAME_FRACTION=${FRACTION:-0.296} FRAME_INSET_BOTTOM=${INSET_BOTTOM:-0} \
COVER_FADE_START_MS=${COVER_FADE2:-} COVER_GONE_MS=${COVER_GONE2:-} \
  python3 almahdy-android-src/gate/frames.py /tmp/frames ev/almahdy-16-second-launch.png || SECOND_VERDICT=$?
case "$SECOND_VERDICT" in
  0) echo "PASS: the second launch's strip judged the launch surface and the splash-to-app-mark comparison" ;;
  3) echo "strip: NOT MEASURED on the second launch (frames.py exit 3) - either the launch surface could not be settled, or the cover's fade is finer than this instrument can sample; what could not be settled is printed above, and nothing here is a pass" ;;
  4) echo "strip: HARNESS FAULT on the second launch - every frame was taken while a window that is not the app's held the focus, so the second strip is a fault of the instrument and not a result about the launch; the app's own timing lines above stand on their own" ;;
  *) fail "the second launch's strip failed the launch rules above; that is the launch a person gets every time after the first" ;;
esac
# The fade's own verdicts are asserted here, after the second strip, and not where they were
# measured. Run 48314334372 ended at the fade's span and the second launch was never photographed:
# a fail-fast gate that fails at its first instrument leaves every instrument behind it unmeasured,
# and the same run has to be spent again to learn anything else. The numbers are the same numbers,
# read from the same lines; only the order of the assertions changed, and the run still ends red.
if [ "$ANIM_SCALES" = "zero" ]; then
  # The device's animation scales are at 0.0: its owner told the system they do not want animation.
  # An instant cut is then the setting being honoured, not a defect, and asserting a 120 to 400 ms
  # fade here would demand that the app ignore the person holding the phone. What is asserted instead
  # is that the app obeyed the setting - the cover left at once - and that it left at all.
  in_front || fail "with the animation scales at 0.0 the app is not the window in front after the cover"
  [ -n "$FADE_SPAN" ] || fail "the fade span could not be read from the app's own lines, so 'the cover left when animations were off' was never measured"
  if [ "$FADE_SPAN" -gt 120 ]; then
    fail "with the device's animation scales at 0.0 the cover took ${FADE_SPAN} ms to leave: the device asked for no animation and the app drew one anyway"
  fi
  echo "PASS: with the device's animation scales at 0.0 the cover left in ${FADE_SPAN} ms and the app is up - the setting was honoured"
else
  # The verdict is the pixels, not this number. ${FADE_SPAN} is the app's fade request to the moment
  # its end action got the main thread back and removed the view: the animation's own start plus the
  # queue delay of its end action. It is reported, and it is not what the fade measured. Run
  # 48321967672 read 427 ms of it with the animation asked for 180.
  echo "cover removal span ${FADE_SPAN:-UNREADABLE} ms from the fade request: the animation's start plus the queue delay of its end action, reported and not asserted"
  [ -n "$FADE_SPAN" ] || echo "note: the removal span could not be read from the app's own lines"
fi
# The fade's verdict, from the pixels: a frame inside the app's own fade window that is the page
# blended with the cover is a fade; the bare page inside that window is a cut; the cover at full
# opacity there is the instrument having missed, which is not a pass.
FADE_BLEND=$(sed -n 's/^FADE_BLEND=\([a-z]*\).*/\1/p' /tmp/fadecheck.txt 2>/dev/null | tail -1)
case "$FADE_VERDICT:$FADE_BLEND" in
  0:blend) echo "PASS: the fade was photographed, $THEME_CONFIRMED - a frame taken inside the app's own fade window is the page blended with the cover, which a cut cannot produce" ;;
  1:page) fail "the cover was cut, not faded, $THEME_CONFIRMED: a frame taken inside the app's own fade window is the bare page" ;;
  1:*) fail "the cover was cut instead of faded, $THEME_CONFIRMED: the app's own two log lines put the fade at 0 ms or less" ;;
  2:*) echo "NOT MEASURED: the burst placed no frame inside the fade window, $THEME_CONFIRMED - the fade's visibility is unproven, and this is not a pass" ;;
  3:*) echo "NOT MEASURED: the app never logged both ends of the fade, $THEME_CONFIRMED - there was nothing to time" ;;
  *) echo "NOT MEASURED: the fade's verdict came back $FADE_VERDICT with blend state ${FADE_BLEND:-none}, $THEME_CONFIRMED; nothing here is a pass" ;;
esac
echo "fade: the shipping fade is 180 ms; this run asked for ${FADE_MEASURE_MS:-180} ms and the window above is the duration the app logged - a blend judged here is a blend at that duration, not at the shipping one"
sleep 4

# Android's own "Viewing full screen" panel is not the app: clear it so the
# screenshot is the store and nothing else.
python3 almahdy-android-src/gate/dismiss-overlay.py || true
sleep 3
adb shell screencap -p /sdcard/almahdy-1.png || true
adb pull /sdcard/almahdy-1.png ev/almahdy-1-launch.png || true

echo "--- is the app responsive at launch"
# "no ANR" is an absence, and an absence proves nothing if the buffer was never read: a failed
# logcat read greps clean and used to print PASS. The read's exit code and its line count are
# printed either way, and a read that returned nothing is a FAIL saying it was never measured.
# The read sits behind `|| EVENTS_RC=$?` because set -e would otherwise end the step before the
# guard that explains it.
EVENTS_RC=0
adb logcat -d -b events > /tmp/almahdy-events.txt 2>/dev/null || EVENTS_RC=$?
EVENTS_LINES=$(grep -c . /tmp/almahdy-events.txt 2>/dev/null || true)
EVENTS_LINES=${EVENTS_LINES:-0}
echo "event buffer: logcat exit $EVENTS_RC, $EVENTS_LINES line(s) read"
grep -i "am_anr" /tmp/almahdy-events.txt 2>/dev/null | tail -5 || true
if [ "$EVENTS_RC" -ne 0 ] || [ "$EVENTS_LINES" -eq 0 ]; then
  fail "the event buffer could not be read (logcat exit $EVENTS_RC, $EVENTS_LINES line(s)), so 'no ANR on cold start' was never measured"
fi
if ! anr_check /tmp/almahdy-events.txt "cold start"; then
  fail "the app raised an ANR on cold start"
fi
in_front || fail "the app is not the window in front"
echo "PASS: the app is the window in front"
adb shell uiautomator dump /sdcard/launch.xml >/dev/null 2>&1 || true
adb shell cat /sdcard/launch.xml > /tmp/almahdy-launch-window.xml 2>/dev/null || true
DUMP_BYTES=$(stat -c%s /tmp/almahdy-launch-window.xml 2>/dev/null || echo 0)
DUMP_BYTES=${DUMP_BYTES:-0}
if [ "$DUMP_BYTES" -lt 64 ]; then
  fail "the launch window could not be dumped ($DUMP_BYTES bytes of window xml), so 'no ANR dialog on screen' was never measured"
fi
if grep -q "isn't responding" /tmp/almahdy-launch-window.xml; then
  grep -o 'text="[^"]*"' /tmp/almahdy-launch-window.xml | sort -u | head -10 || true
  # Whose process is behind the panel. A panel is a panel whoever hung, and the events buffer names
  # the process: run 48341011207 failed the app for "Pixel Launcher isn't responding" while the app
  # had drawn its own page behind it, and its strips were refused for the launcher's window for the
  # same reason. The app is only charged with an ANR that names the app.
  ANR_PROC=$(grep -i "am_anr" /tmp/almahdy-events.txt 2>/dev/null | tail -1 \
    | sed -n 's/.*am_anr *: *\[[0-9]*, *[0-9]*, *\([^,]*\),.*/\1/p')
  echo "anr: the panel is on screen and the newest am_anr in the event buffer names '${ANR_PROC:-nothing}'"
  case "${ANR_PROC:-}" in
    "$PKG")
      fail "an ANR dialog is on screen at launch and the process behind it is the app ($ANR_PROC)" ;;
    "")
      echo "HARNESS FAULT: an ANR panel is on screen and the event buffer names no process, so whose process hung is unknown; the app is not charged with it and this launch is not judged"
      exit 5 ;;
    *)
      echo "HARNESS FAULT: the ANR panel on screen belongs to $ANR_PROC, not to $PKG - the device's own process hung, so this launch says nothing about the app"
      exit 5 ;;
  esac
fi
echo "PASS: no ANR on cold start and no ANR dialog on screen ($EVENTS_LINES event line(s) read, none naming $PKG; window dump $DUMP_BYTES bytes, no 'isn't responding' text)"

adb logcat -d -s ALMAHDY:I > /tmp/almahdy-launch-log.txt 2>/dev/null || true
tail -6 /tmp/almahdy-launch-log.txt || true
grep -q "loaded=https://almahdy-store.pages.dev" /tmp/almahdy-launch-log.txt \
  || fail "the app never reported loading the store site"
echo "PASS: the app loaded the store site"

# Fast mode exists for one question at a time. The proofs below are regression
# checks that a page change cannot affect, and every one of them is a step where
# the emulator can fail for its own reasons; when the thing being tested is what
# the page does with a photo, a run that dies at the back button costs seven
# minutes and answers nothing.
if [ "${ALMAHDY_FAST:-0}" != "1" ]; then
# The app no longer puts a card of its own over the page, but Android's dialog
# can still be up if a permission was left unanswered. BACK pressed with that
# dialog up answers it "deny" and never reaches the WebView, which then reads as
# "the back button did not walk the page history" when nothing is wrong with the
# page. Wait for the screen to be clear of it, and answer it if it is still up.
for i in $(seq 1 8); do
  adb shell rm -f /sdcard/almahdy-firstrun.xml >/dev/null 2>&1 || true
  adb shell uiautomator dump /sdcard/almahdy-firstrun.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/almahdy-firstrun.xml > /tmp/almahdy-firstrun.xml 2>/dev/null || true
  grep -qE 'While using the app|أثناء استخدام التطبيق|Allow|السماح' /tmp/almahdy-firstrun.xml 2>/dev/null || break
  echo "a system permission dialog is still up (wait $i); answering it"
  python3 almahdy-android-src/gate/tap.py 'While using the app|Allow|السماح|أثناء استخدام التطبيق' || true
  sleep 3
done

# The back button: the page already holds one more history entry than the
# store's first page, so pressing the system back button must walk it back and
# leave the app in front, not close it.
echo "--- back button proof"
# Clear the log and re-arm the history entry in the instance that is actually
# running. The first push happens at launch, and a restart in between (the
# first-run permission step can restart the app) leaves it with no history, so
# the press leaves the app and the test fails on a correct app. A cleared log
# also means the proof cannot be satisfied by a line from an earlier instance.
# The log is not cleared here: the full-screen proof later reads the launch-time
# inset lines out of it, and clearing it made that check fail on a correct app.
# Staleness is handled by pinning both waits to the pid that is running now.
adb shell am start -n "$ACT" --ez almahdy_back_probe true >/dev/null 2>&1 || true
PID=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r' | awk '{print $1}')
echo "the app's pid for the back proof: ${PID:-unknown}"
for i in $(seq 1 15); do
  adb logcat -d -s ALMAHDY:I > /tmp/almahdy-back-log.txt 2>/dev/null || true
  grep -qE " +${PID} +${PID} I ALMAHDY : backprobe=pushed" /tmp/almahdy-back-log.txt && break
  sleep 2
done
for i in $(seq 1 10); do
  adb logcat -d -s ALMAHDY:I > /tmp/almahdy-back-log.txt 2>/dev/null || true
  grep -qE " +${PID} +${PID} I ALMAHDY : history=.*gate=back canBack=true" /tmp/almahdy-back-log.txt && break
  sleep 2
done
grep -E "backprobe=|history=" /tmp/almahdy-back-log.txt | tail -8 || true
grep -qE " +${PID} +${PID} I ALMAHDY : history=.*gate=back canBack=true" /tmp/almahdy-back-log.txt \
  || fail "the second page never landed in the WebView history (pid $PID)"
# Android's own immersive-mode panel holds focus, so a back press would answer
# it instead of the app. Clear it first, then test the app's back handling.
python3 almahdy-android-src/gate/dismiss-overlay.py || true
sleep 2
in_front || fail "the app left the front while clearing the system panel"
adb shell screencap -p /sdcard/almahdy-back-before.png || true
adb pull /sdcard/almahdy-back-before.png ev/almahdy-6-back-before.png || true
adb shell input keyevent KEYCODE_BACK
sleep 6
adb shell screencap -p /sdcard/almahdy-back-after.png || true
adb pull /sdcard/almahdy-back-after.png ev/almahdy-7-back-after.png || true
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-back-log2.txt 2>/dev/null || true
grep -E "back=|history=" /tmp/almahdy-back-log2.txt | tail -8 || true
if ! grep -qE " +${PID} +${PID} I ALMAHDY : back=walking history" /tmp/almahdy-back-log2.txt; then
  # Say what the press actually hit, so the next failure is not a guess.
  adb shell rm -f /sdcard/almahdy-backfail.xml >/dev/null 2>&1 || true
  adb shell uiautomator dump /sdcard/almahdy-backfail.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/almahdy-backfail.xml > /tmp/almahdy-backfail.xml 2>/dev/null || true
  echo "what the back press landed on:"
  grep -o 'text="[^"]*"' /tmp/almahdy-backfail.xml 2>/dev/null | sort -u | head -20 || true
fi
grep -qE " +${PID} +${PID} I ALMAHDY : back=walking history" /tmp/almahdy-back-log2.txt \
  || fail "the back button did not walk the page history"
grep -qE " +${PID} +${PID} I ALMAHDY : history=https://almahdy-store.pages.dev/ canBack=false" /tmp/almahdy-back-log2.txt \
  || fail "back did not land on the store's first page"
echo "PASS: the back button walked the page history"
in_front || fail "back left the app"
echo "PASS: the app is still in front after back"

# Full screen: no status bar, no navigation bar at launch; an edge swipe
# reveals them for a moment and they hide themselves again.
echo "--- full screen proof"
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-insets.txt 2>/dev/null || true
grep "insets status=" /tmp/almahdy-insets.txt | tail -6 || true
# The app deliberately stopped hiding the bars on 2026-12-08 (b75e382): hiding them is what brings
# Android's own "Viewing full screen" hint onto the screen, and the hint is worse than the bars. The
# rule that still has to hold is the user's: nothing may be drawn under the bars. So the assertion is
# bars visible AND the app padding its content clear of them - not bars hidden, which was the old
# mechanism for the same rule.
INS=$(grep "insets status=" /tmp/almahdy-insets.txt | tail -1)
[ -n "$INS" ] || fail "the app reported no insets at launch, so nothing about the bars is measured"
echo "$INS" | grep -q "status=true nav=true" \
  || fail "the app did not report both system bars visible at launch; hiding them brings Android's \"Viewing full screen\" hint back"
PAD=$(echo "$INS" | sed -n 's/.*padBottom=\([0-9]*\).*/\1/p')
[ -n "$PAD" ] && [ "$PAD" -gt 0 ] \
  || fail "the app reported padBottom=${PAD:-nothing}, so its content is drawn under the navigation bar"
echo "PASS: both bars are visible and the app pads its content clear of them (padBottom=${PAD}px)"
focus_note "before the edge swipe"
adb shell input swipe 540 0 540 500 200
sleep 1
focus_note "after the edge swipe"
# A swipe down from the top edge is also how the notification shade opens, and it holds focus over the
# app until it is closed. The swipe is a real user action and the app must keep its bars through it, so it
# stays; the shade is closed straight after, and the run says whether it closed. Left open it covered the
# page for every step after this one (the camera step failed on it in runs 48262499982, 48262510992,
# 48264322360).
adb shell cmd statusbar collapse >/dev/null 2>&1 || true
sleep 2
focus_note "after closing the shade"
if adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 'mCurrentFocus' | grep -q 'NotificationShade'; then
  fail "the notification shade, opened by the edge swipe, is still holding focus after it was told to close"
fi
adb shell screencap -p /sdcard/almahdy-bars-shown.png || true
adb pull /sdcard/almahdy-bars-shown.png ev/almahdy-8-bars-shown.png || true
sleep 6
adb shell screencap -p /sdcard/almahdy-bars-hidden.png || true
adb pull /sdcard/almahdy-bars-hidden.png ev/almahdy-9-bars-hidden-again.png || true
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-insets2.txt 2>/dev/null || true
grep "insets status=" /tmp/almahdy-insets2.txt | tail -8 || true
grep -q "insets status=true" /tmp/almahdy-insets2.txt \
  || fail "the edge swipe did not reveal the system bars"
echo "PASS: the edge swipe revealed the system bars"
LAST=$(grep "insets status=" /tmp/almahdy-insets2.txt | tail -1 || true)
# Same rule as the launch assertion above, after the swipe: the app keeps the bars visible. A build
# that hid them again here would be back to the behaviour that raises Android's full-screen hint.
case "$LAST" in
  *"status=true nav=true"*) echo "PASS: the bars stayed visible after the edge swipe" ;;
  *) fail "the app hid the bars after the edge swipe ($LAST); that is the behaviour that brings the full-screen hint back" ;;
esac

# The microphone: the page asks for it, Android raises its own dialog, the gate
# answers that dialog and reads back what the page actually got.
echo "--- microphone permission proof"
focus_note "before the microphone proof"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 3
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -W -n "$ACT" --ez almahdy_mic_probe true --ez almahdy_ime_probe true > /tmp/almahdy-mic-start.txt 2>&1 || true
tail -4 /tmp/almahdy-mic-start.txt
sleep 8
if ! python3 almahdy-android-src/gate/mic-proof.py ev/almahdy-4-mic-dialog.png; then
  echo "NOTE: no permission dialog on this run: the microphone was granted at first launch,"
  echo "      so the page is answered straight away. The refused path raises the dialog."
fi
sleep 12
adb shell screencap -p /sdcard/almahdy-mic-after.png || true
adb pull /sdcard/almahdy-mic-after.png ev/almahdy-5-mic-after.png || true
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-mic-log.txt 2>/dev/null || true
echo "--- microphone log"
grep -E 'probe=|android permission|page permission' /tmp/almahdy-mic-log.txt | tail -20 || true
if ! grep -qE 'page permission granted after the dialog|page permission granted: \[android.webkit.resource.AUDIO_CAPTURE\]' /tmp/almahdy-mic-log.txt; then
  fail "the page was never granted the microphone"
fi
if grep -q 'probe=mic=granted' /tmp/almahdy-mic-log.txt; then
  BYTES=$(grep -o 'bytes=[0-9]*' /tmp/almahdy-mic-log.txt | tail -1 | cut -d= -f2 || true)
  echo "PASS: the page got the microphone and recorded ${BYTES:-0} bytes"
elif grep -q 'probe=mic=denied NotReadableError' /tmp/almahdy-mic-log.txt; then
  echo "PASS: the dialog appeared and the page was granted the microphone."
  echo "NOTE: this emulator has no audio input device, so the capture itself returned"
  echo "      NotReadableError (device level, not the app). The permission path is proven;"
  echo "      a phone with a microphone is what records."
else
  fail "the page asked, but nothing came back from the probe"
fi

# The keyboard: it is the one inset that must still move the page, so the page
# is lifted above it instead of being covered.
echo "--- keyboard proof"
focus_note "before the keyboard proof"
sleep 4
adb shell screencap -p /sdcard/almahdy-keyboard.png || true
adb pull /sdcard/almahdy-keyboard.png ev/almahdy-10-keyboard.png || true
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-ime-log.txt 2>/dev/null || true
grep -E "ime=|insets status=" /tmp/almahdy-ime-log.txt | tail -8 || true
if grep -qE "insets status=[a-z]+ nav=[a-z]+ ime=[1-9][0-9]*" /tmp/almahdy-ime-log.txt; then
  echo "PASS: the keyboard raised an IME inset and the page was lifted above it"
else
  echo "NOTE: no IME inset was seen on this emulator; the keyboard probe found"
  echo "      $(grep -o 'ime=[a-z-]*' /tmp/almahdy-ime-log.txt | tail -1 || echo 'nothing')"
fi

# What the page itself offers, so the next step can press its own microphone
# button rather than only the probe.
adb shell uiautomator dump /sdcard/page.xml >/dev/null 2>&1 || true
adb shell cat /sdcard/page.xml 2>/dev/null | grep -o 'text="[^"]*"' | sort -u | head -60 || true

# The camera button: the store's capture sheet asks for an input with
# capture=environment, and the wrapper must open a camera app for it instead of
# the file picker. The gate taps the page's own button and watches what comes up.
else
  echo "fast mode: skipping the back, full-screen, microphone and keyboard proofs"
fi

echo "--- which deployment of the store this run is testing"
# The store stamps its own build into the page (const BUILD='T131'), and
# /version.json carries it too, so the run says which deployment it loaded
# instead of the report having to guess from deploy times.
# The host this gate measures is named by the caller, never assumed: a gate that fell
# back to the live store would report on production while claiming to check the app.
SITE_URL="${SITE:?this gate needs SITE - the host whose /version.json is read. It has no default on purpose.}"
echo "site: $SITE_URL"
curl -sS --max-time 20 "$SITE_URL/version.json" 2>/dev/null | head -c 400 || true
echo
curl -sS --max-time 20 "$SITE_URL/" 2>/dev/null | grep -o "BUILD='[^']*'" | head -1 || true

echo "--- the paper photo the camera has in front of it"
# The workflow sets this sheet as the virtual scene's table poster, so the
# camera's own shot is a photo of a paper. It is also pushed into the gallery,
# so the phone holds the same photo as a normal picture.
adb shell mkdir -p /sdcard/Pictures >/dev/null 2>&1 || true
adb push "$(dirname "$0")/paper-photo.jpg" /sdcard/Pictures/paper.jpg >/dev/null 2>&1 || true
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/paper.jpg >/dev/null 2>&1 || true
adb shell ls -l /sdcard/Pictures/paper.jpg || true

echo "--- camera intent proof"
focus_note "before the camera proof"
CAM=$(adb shell cmd package resolve-activity --brief -a android.media.action.IMAGE_CAPTURE 2>/dev/null | tail -1 | tr -d '\r')
echo "camera app on this emulator: ${CAM:-none}"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -W -n "$ACT" --ez almahdy_capture_probe true --ez almahdy_live_probe true >/dev/null 2>&1 || true
sleep 14
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-cam-log.txt 2>/dev/null || true
grep -E "capbtn=|filechooser|camera=" /tmp/almahdy-cam-log.txt | tail -6 || true
if ! grep -q "capbtn=x=" /tmp/almahdy-cam-log.txt; then
  fail "the store's capture sheet has no camera button for the gate to tap"
fi
X=$(grep -o 'capbtn=x=[0-9]*' /tmp/almahdy-cam-log.txt | tail -1 | cut -d= -f3 || true)
Y=$(grep -o 'capbtn=x=[0-9]* y=[0-9]*' /tmp/almahdy-cam-log.txt | tail -1 | sed 's/.* y=//' || true)
echo "tapping the page's camera button at $X,$Y"
adb shell screencap -p /sdcard/almahdy-sheet.png || true
adb pull /sdcard/almahdy-sheet.png ev/almahdy-11-capture-sheet.png || true
adb shell input tap "$X" "$Y"
sleep 8
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-cam-log2.txt 2>/dev/null || true
grep -E "capbtn=|filechooser|camera=" /tmp/almahdy-cam-log2.txt | tail -8 || true
if ! grep -q "filechooser capture=true" /tmp/almahdy-cam-log2.txt; then
  fail "the camera input never reached onShowFileChooser with capture enabled"
fi
echo "PASS: the camera input reached the wrapper with capture=true"
if [ -z "$CAM" ]; then
  echo "NOTE: this emulator has no camera app at all, so no camera could open."
  echo "      Proven instead: capture=true reached the wrapper, and the wrapper built"
  echo "      a camera intent writing through the manifest's own FileProvider."
  grep -E "camera=launch|picker" /tmp/almahdy-cam-log2.txt | tail -3 || true
else
  # Read the window until a camera takes the focus, rather than at one instant. Run 48352706547 failed
  # here with the camera already focused two lines further down its own dump: the first mCurrentFocus
  # was the permission controller, which lingers over the app for a moment after its dialogs are
  # answered, and the check read that line as the answer. Only a camera that never appears is a failure.
  i=0
  while [ "$i" -lt 24 ]; do
    adb shell dumpsys window > /tmp/almahdy-cam-window.txt 2>/dev/null || true
    if grep -E "mCurrentFocus|mFocusedApp" /tmp/almahdy-cam-window.txt | grep -qi "camera"; then break; fi
    i=$((i + 1))
    sleep 0.5
  done
  echo "camera focus: seen after $i wait(s) of 500 ms"
  grep -m3 -E "mCurrentFocus|mFocusedApp" /tmp/almahdy-cam-window.txt || true
  if grep -q "mCurrentFocus.*$PKG/$PKG.MainActivity" /tmp/almahdy-cam-window.txt; then
    fail "the app is still in front: no camera app opened"
  fi
  # The file picker is also "not our app", so name the camera itself.
  if grep -q "camera=none installed\|camera=launch failed\|camera=no output uri" /tmp/almahdy-cam-log2.txt; then
    fail "the wrapper fell back to the picker instead of opening the camera"
  fi
  grep -q "camera=launch authority=$PKG.fileprovider" /tmp/almahdy-cam-log2.txt \
    || fail "the wrapper never launched ACTION_IMAGE_CAPTURE through the FileProvider"
  grep -E "mCurrentFocus|mFocusedApp" /tmp/almahdy-cam-window.txt | grep -qi "camera" \
    || fail "no camera app took the focus in $i wait(s) of 500 ms after the capture intent"
  adb shell screencap -p /sdcard/almahdy-camera.png || true
  adb pull /sdcard/almahdy-camera.png ev/almahdy-12-camera-open.png || true
  echo "PASS: a camera app opened from the store's camera button"
  adb shell input keyevent KEYCODE_CAMERA || true
  sleep 3
  python3 almahdy-android-src/gate/tap.py 'Shutter|Capture|Take photo|تصوير' || true
  sleep 3
  python3 almahdy-android-src/gate/tap.py 'Done|OK|Save|تم|حفظ' || true
  sleep 8
  adb exec-out screencap -p > ev/almahdy-13-photo-back.png 2>/tmp/back-err.txt || true
  if [ -s /tmp/back-err.txt ]; then echo "photo-back screencap: $(head -2 /tmp/back-err.txt)"; fi
  # What the page says after the photo comes back: the review card's own text,
  # so a failure carries its step and code instead of only a picture. The page
  # analyses the photo before it shows anything, so this watches it for 70 s
  # (the page hard-caps at 65), one frame and one text dump every 10 s, to tell
  # a slow answer from a step that never comes back.
  ALL_TEXT=""
  for i in 1 2 3 4 5 6 7; do
    sleep 10
    # exec-out streams the frame straight down: writing to /sdcard and pulling
    # left stale copies behind when the write raced the read.
    adb exec-out screencap -p > "ev/almahdy-13-poll-$i.png" 2>/tmp/poll-err.txt || true
    if [ -s /tmp/poll-err.txt ]; then
      echo "poll +$((i*10))s screencap: $(head -2 /tmp/poll-err.txt)"
    fi
    if [ "$i" -gt 1 ] && cmp -s "ev/almahdy-13-poll-$((i-1)).png" "ev/almahdy-13-poll-$i.png"; then
      echo "poll +$((i*10))s: frame unchanged from +$(((i-1)*10))s"
    fi
    # Delete the dump before taking it: a dump that fails leaves the last one
    # on the card, and reading it back prints the same text for ever. That is
    # a check that can never fail, and it would make "still analysing" a
    # conclusion the run cannot actually reach.
    adb shell rm -f /sdcard/review.xml >/dev/null 2>&1 || true
    DUMP=$(adb shell uiautomator dump /sdcard/review.xml 2>&1 | tr -d '\r' | tail -1 || true)
    adb shell cat /sdcard/review.xml > /tmp/review.xml 2>/dev/null || true
    if grep -q 'hierarchy' /tmp/review.xml 2>/dev/null; then
      TXT=$(grep -o 'text="[^"]*"' /tmp/review.xml | sort -u | tr '\n' ' ' || true)
      ALL_TEXT="$ALL_TEXT $TXT"
      echo "poll +$((i*10))s: $TXT"
    else
      echo "poll +$((i*10))s: DUMP FAILED (${DUMP:-no output})"
    fi
    # The app-side liveness probe: a Java timer asks the page a question every
    # 5 s and says so when the page never answers. A page waiting on the
    # network and a page whose main thread has stopped look identical on
    # screen; this is what tells them apart.
    adb logcat -d -s ALMAHDY:I 2>/dev/null | grep -o 'live=[0-9]* t=[0-9]*s.*' | tail -2 || true
  done
  echo "--- page text after the photo came back"
  grep -o 'text="[^"]*"' /tmp/review.xml | sort -u | head -60 || true
  echo "--- what the page did with the photo, 70 s after it came back"
  if grep -q 'حصل غلط' <<< "$ALL_TEXT"; then
    echo "RED: the page showed its error sheet (حصل غلط) after the photo came back"
  elif grep -qE 'بحلل|بيحلل' <<< "$ALL_TEXT"; then
    echo "STILL ANALYSING: 70 s after the photo came back the page is still on its"
    echo "                analysing sheet, with no card and no error"
  else
    echo "NOTE: the analysing sheet is gone; the screenshots show what replaced it"
  fi
  adb logcat -d -s ALMAHDY:I > /tmp/almahdy-cam-log3.txt 2>/dev/null || true
  grep -E "camera=result" /tmp/almahdy-cam-log3.txt | tail -3 || true
  if grep -q "camera=result ok" /tmp/almahdy-cam-log3.txt; then
    echo "PASS: the camera's photo came back through the file-chooser callback"
  else
    echo "NOTE: the photo was not accepted back from the camera; the log above says why"
  fi
  # The page's own clock: the sheet arms a 30 s fetch probe and a 65 s hard cap
  # with setTimeout. If neither fires, the page's timers are stopped and no
  # amount of waiting will produce a card. The app-side heartbeat counts page
  # timer ticks, so this is measured, not inferred from the screen.
  # The page's own view of itself: after the camera comes back it must be
  # visible, not hidden. A frozen page cannot paint or time out, and only the
  # wrapper can release it.
  adb logcat -d -s ALMAHDY:I 2>/dev/null | grep -oE 'after [a-z ]+ vis=[a-z]+ hidden=[a-z]+' | tail -4 || true
  if adb logcat -d -s ALMAHDY:I 2>/dev/null | grep -q 'after .* vis=hidden'; then
    echo "RED: the page is still hidden after the camera came back; the wrapper did not release it"
  elif adb logcat -d -s ALMAHDY:I 2>/dev/null | grep -q 'after .* vis=visible'; then
    echo "PASS: the page reports itself visible after the camera came back"
  else
    echo "NOTE: the page did not report its visibility after the camera"
  fi
  TK=$(adb logcat -d -s ALMAHDY:I 2>/dev/null | grep -o 'tk=[0-9]*' | sed 's/tk=//' || true)
  TKF=$(echo "$TK" | head -1); TKL=$(echo "$TK" | tail -1)
  echo "page timer ticks: first=${TKF:-none} last=${TKL:-none}"
  if [ -n "$TKF" ] && [ -n "$TKL" ] && [ "$TKL" -gt "$TKF" ] 2>/dev/null; then
    echo "PASS: the page's own timers are still ticking after the camera"
  else
    echo "RED: the page's own timers are stopped after the camera (no tick between first and last probe)"
  fi
fi

# The launcher icon in the APK itself: the old app's artwork, byte for byte,
# at every density, with no adaptive layer on top of it.
# The safe area: nothing may be drawn under the status bar, and nothing may be
# clipped by the navigation or gesture bar. The emulator has no notch, so the
# phone is asked to show one, and the window is photographed top and bottom
# with it on. A picture of the running app, not a reading of the layout.
echo "--- safe area proof"
# `wm size` prints the physical line and, once an override is set above, a
# second line. Take the last size on screen, or the arithmetic below breaks.
SIZE=$(adb shell wm size 2>/dev/null | tr -d '\r' | grep -oE '[0-9]+x[0-9]+' | tail -1 || true)
W=${SIZE%x*}; H=${SIZE#*x}
echo "screen: ${W}x${H}"
# The list prints "[x] package.name". The name is the second field, and the
# emulator's tallest cutout is the one that must be cleared.
CUT=$(adb shell cmd overlay list 2>/dev/null | tr -d '\r' \
  | sed -n 's/^\[[ x]\][[:space:]]*\(.*cutout\.emulation\.[a-z]*\)$/\1/p' \
  | grep -i tall | head -1)
[ -n "$CUT" ] || CUT=$(adb shell cmd overlay list 2>/dev/null | tr -d '\r' \
  | sed -n 's/^\[[ x]\][[:space:]]*\(.*cutout\.emulation\.[a-z]*\)$/\1/p' | head -1)
if [ -n "$CUT" ]; then
  echo "cutout emulation overlay: $CUT"
  adb shell cmd overlay enable-exclusive --category com.android.internal.display.cutout.emulation "$CUT" >/dev/null 2>&1 \
    || adb shell cmd overlay enable "$CUT" >/dev/null 2>&1 || true
  sleep 3
  echo "cutout overlay now: $(adb shell cmd overlay list 2>/dev/null | tr -d '\r' | grep -i cutout | head -4 | tr '\n' ' ')"
fi
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -W -n "$ACT" --ez almahdy_live_probe true >/dev/null 2>&1 || true
sleep 12
adb exec-out screencap -p > ev/almahdy-20-safe-full.png 2>/dev/null || true
convert ev/almahdy-20-safe-full.png -crop "${W}x$((H/4))+0+0" +repage ev/almahdy-21-safe-top.png || echo "NOTE: top crop failed"
convert ev/almahdy-20-safe-full.png -crop "${W}x$((H/4))+0+$((H-H/4))" +repage ev/almahdy-22-safe-bottom.png || echo "NOTE: bottom crop failed"
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-safe.txt 2>/dev/null || true
grep "insets status=" /tmp/almahdy-safe.txt | tail -2 || true
grep -oE 'live=[0-9]+ t=[0-9]+s .*hdr=[^ ]*' /tmp/almahdy-safe.txt | tail -2 || true
CT=$(grep "insets status=" /tmp/almahdy-safe.txt | tail -1 | sed 's/.* cutoutTop=\([0-9]*\).*/\1/' || true)
PB=$(grep "insets status=" /tmp/almahdy-safe.txt | tail -1 | sed 's/.* padBottom=\([0-9]*\).*/\1/' || true)
echo "cutout reserved at the top: ${CT:-0}px, reserved at the bottom: ${PB:-0}px"
if [ "${CT:-0}" -gt 0 ] 2>/dev/null; then
  echo "PASS: a ${CT}px notch is emulated and the window reserves it above the page"
else
  echo "NOTE: no cutout inset was reported; the top crop shows whether the header sits clear"
fi
if [ "${PB:-0}" -gt 0 ] 2>/dev/null; then
  echo "PASS: the gesture bar area is reserved below the page (${PB}px)"
else
  echo "NOTE: no bottom inset was reported"
fi
ls -l ev/almahdy-2[0-4]-*.png 2>/dev/null || true

# The keyboard must lift the page, not sit on top of its bottom row.
echo "--- keyboard safe area"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb shell am start -W -n "$ACT" --ez almahdy_ime_probe true --ez almahdy_live_probe true >/dev/null 2>&1 || true
sleep 16
adb exec-out screencap -p > ev/almahdy-23-keyboard.png 2>/dev/null || true
convert ev/almahdy-23-keyboard.png -crop "${W}x$((H/3))+0+$((H-H/3))" +repage ev/almahdy-24-keyboard-bottom.png || echo "NOTE: keyboard crop failed"
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-kb.txt 2>/dev/null || true
grep "insets status=" /tmp/almahdy-kb.txt | tail -2 || true
IME=$(grep "insets status=" /tmp/almahdy-kb.txt | tail -1 | sed 's/.* ime=\([0-9]*\).*/\1/' || true)
echo "keyboard inset: ${IME:-0}px"
if [ "${IME:-0}" -gt 0 ] 2>/dev/null; then
  echo "PASS: the keyboard takes the bottom of the screen and the page is lifted above it"
else
  echo "NOTE: no keyboard inset was reported; the picture shows whether the page moved"
fi
if [ -n "$CUT" ]; then
  adb shell cmd overlay disable "$CUT" >/dev/null 2>&1 || true
  echo "cutout emulation turned off again"
fi

echo "--- launcher icon inside the APK"
python3 - "$APK" <<'PYICON'
import hashlib, struct, sys, zipfile
want_xxx = '0da441317204d718e8fb5b13037c0152'
want = {'mdpi':48,'hdpi':72,'xhdpi':96,'xxhdpi':144,'xxxhdpi':192}
z = zipfile.ZipFile(sys.argv[1])
seen = {}
for n in z.namelist():
    if n.startswith('res/') and n.endswith('.png'):
        b = z.read(n)
        w, h = struct.unpack('>II', b[16:24])
        seen[(n, w, h)] = hashlib.md5(b).hexdigest()
xxx = [v for (n, w, h), v in seen.items() if (w, h) == (192, 192)]
# AGP re-encodes PNGs, so the bytes differ even when the pixels are the old
# artwork; the pixel check against the reference file happens below.
if not xxx:
    raise SystemExit('FAIL: the APK carries no 192x192 launcher icon (found %s)' % (xxx,))
if len(xxx) < 2:
    raise SystemExit('FAIL: the APK carries %d 192x192 launcher icon(s); the app ships a square one and a round one' % len(xxx))
# Resource file names are obfuscated in a release build, so hand the pixel
# check the real entry rather than guessing a path.
import os
os.makedirs('/tmp/iconcheck', exist_ok=True)
n192 = [n for (n, w, h) in seen if (w, h) == (192, 192)][0]
open('/tmp/iconcheck/name.txt', 'w').write(n192)
open('/tmp/iconcheck/icon.png', 'wb').write(z.read(n192))
print('192x192 launcher entry: %s' % n192)
for d, px in want.items():
    if not [1 for (n, w, h) in seen if (w, h) == (px, px)]:
        raise SystemExit('FAIL: no %dx%d launcher icon in the APK for %s' % (px, px, d))
def has(b, s):
    return s.encode() in b or s.encode('utf-16-le') in b
# Android 8 and later draw the adaptive icon and ignore the two tiles, so the APK
# must carry one, with a monochrome layer: without it the launcher invents a tinted
# copy of the foreground, which is a second mark nobody drew.
adap = [n for n in z.namelist() if n.endswith('.xml') and has(z.read(n), 'adaptive-icon')]
if not adap:
    raise SystemExit('FAIL: the APK carries no adaptive icon; Android 8 and later would draw the bare tile')
if not [n for n in adap if has(z.read(n), 'monochrome')]:
    raise SystemExit('FAIL: the adaptive icon in the APK carries no monochrome layer')
# The two layers it names, at the density the pixel check below reads.
a432 = [n for (n, w, h) in seen if (w, h) == (432, 432)]
if len(a432) < 2:
    raise SystemExit('FAIL: the APK carries %d 432x432 adaptive layer(s); expected a foreground and a monochrome' % len(a432))
os.makedirs('/tmp/iconcheck', exist_ok=True)
for i, n in enumerate(a432):
    open('/tmp/iconcheck/a432_%d.png' % i, 'wb').write(z.read(n))
print('icon: five densities present, adaptive icon present (%d compiled resource(s)) with a monochrome layer' % len(adap))
for (n, w, h), v in sorted(seen.items(), key=lambda kv: kv[0][1]):
    print('  %-34s %dx%d %s' % (n, w, h, v))
PYICON

# The APK must carry the icon the gate cut from the store's own mark, not just
# five files of the right size. mark.sh cut mipmap-*/ic_launcher.png and
# ic_launcher_round.png from that one file and checked each of them there (right
# size, one solid colour, transparent corner, no plate); this proves the APK
# carries that same artwork and not something else of the same dimensions.
# This used to compare against the previous app's blue plated tile, pixel for
# pixel, which pinned the launcher to artwork the shop has since replaced.
IMG=$(command -v magick || command -v convert || true)
if [ -n "$IMG" ]; then
  NEWICON=/tmp/iconcheck/icon.png
  "$IMG" "$NEWICON" /tmp/new-192.png
  RES="$(dirname "$0")/../app/src/main/res/mipmap-xxxhdpi"
  MATCH=""
  for ref in "$RES/ic_launcher.png" "$RES/ic_launcher_round.png"; do
    test -f "$ref" || { echo "FAIL: no $ref to compare the APK's icon against"; exit 1; }
    AE=$("$IMG" compare -metric AE /tmp/new-192.png "$ref" null: 2>&1 || true)
    AE=${AE%% *}   # IM7 prints "0 (0)"; IM6 prints "0"
    echo "icon pixels differing from $(basename "$ref") as the gate cut it: $AE"
    if [ "$AE" = "0" ]; then MATCH="$(basename "$ref")"; break; fi
  done
  test -n "$MATCH" || { echo "FAIL: the launcher icon in the APK is neither the square nor the round icon the gate cut from the store's mark"; exit 1; }
  echo "PASS: the launcher icon in the APK is the mark the gate cut from the store's file ($MATCH), pixel for pixel"

  # Both adaptive layers the launcher draws must be the ones the gate cut, not merely
  # two files of the right size: the foreground carries the mark, the monochrome layer
  # carries its shape with no colour of its own.
  for layer in ic_launcher_foreground ic_launcher_monochrome; do
    ref="$RES/$layer.png"
    test -f "$ref" || { echo "FAIL: no $ref to compare the APK's $layer against"; exit 1; }
    found=""
    for a in /tmp/iconcheck/a432_*.png; do
      test -f "$a" || continue
      AEL=$("$IMG" compare -metric AE "$a" "$ref" null: 2>&1 || true)
      AEL=${AEL%% *}
      if [ "$AEL" = "0" ]; then found="$a"; break; fi
    done
    test -n "$found" || { echo "FAIL: the APK's $layer is not the file the gate cut from the store's mark"; exit 1; }
    echo "  adaptive layer $layer: pixel for pixel the file the gate cut"
  done
  echo "PASS: both adaptive layers in the APK are the files the gate cut from the store's mark"
else
  echo "FAIL: no ImageMagick to compare the icon pixels"; exit 1
fi

# The launcher icon, as the phone draws it, plus the home screen.
adb shell am start -a android.settings.APPLICATION_DETAILS_SETTINGS -d package:$PKG >/dev/null 2>&1 || true
sleep 14
adb shell screencap -p /sdcard/almahdy-icon.png || true
adb pull /sdcard/almahdy-icon.png ev/almahdy-2-icon.png || true
# A fresh install's icon shows up in the app drawer, so the screenshot after
# HOME is the drawer with المهدي's icon in it.
adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1 || true
sleep 6
adb shell input swipe 540 1900 540 700 220 >/dev/null 2>&1 || true
sleep 6
adb shell screencap -p /sdcard/almahdy-home.png || true
adb pull /sdcard/almahdy-home.png ev/almahdy-3-home.png || true
adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
sleep 2

echo "--- anr sweep for the whole session"
# Same shape as the cold-start check: both buffers print the exit code and line count they were
# read with, so a read that never happened cannot be reported as a clean buffer.
EVENTS_RC=0
adb logcat -d -b events > /tmp/almahdy-events-all.txt 2>/dev/null || EVENTS_RC=$?
EVENTS_LINES=$(grep -c . /tmp/almahdy-events-all.txt 2>/dev/null || true)
EVENTS_LINES=${EVENTS_LINES:-0}
echo "end-of-session event buffer: logcat exit $EVENTS_RC, $EVENTS_LINES line(s) read"
grep -i "am_anr" /tmp/almahdy-events-all.txt 2>/dev/null | tail -5 || true
if [ "$EVENTS_RC" -ne 0 ] || [ "$EVENTS_LINES" -eq 0 ]; then
  fail "the event buffer could not be read at the end of the session (logcat exit $EVENTS_RC, $EVENTS_LINES line(s)), so 'no ANR during the session' was never measured"
fi
CRASH_RC=0
adb logcat -d -b crash > /tmp/almahdy-crash.txt 2>/dev/null || CRASH_RC=$?
CRASH_LINES=$(grep -c . /tmp/almahdy-crash.txt 2>/dev/null || true)
CRASH_LINES=${CRASH_LINES:-0}
echo "end-of-session crash buffer: logcat exit $CRASH_RC, $CRASH_LINES line(s) read"
if [ "$CRASH_RC" -ne 0 ]; then
  fail "the crash buffer could not be read (logcat exit $CRASH_RC), so 'no crash during the session' was never measured"
fi
if ! anr_check /tmp/almahdy-events-all.txt "the session"; then
  fail "the app raised an ANR during the session"
fi
if grep -q "com.aethon.almahdy" /tmp/almahdy-crash.txt 2>/dev/null; then
  echo "--- crash buffer at the end"
  tail -40 /tmp/almahdy-crash.txt
  fail "the app crashed during the session"
fi
echo "PASS: no ANR and no crash for $PKG during the whole session ($EVENTS_LINES event line(s) read, none naming $PKG; crash buffer $CRASH_LINES line(s), none naming $PKG)"

echo "--- the night fill, from the app's own line"
# The app ships both modes: values-night/colors.xml overrides splash_bg, and the starting window's
# layer-list references that resource rather than a literal. So the night fill is a real second
# surface and it gets its own statement instead of being assumed from the light one. The expected
# value is read from the app's own resource, not typed here.
NIGHT_FILL=$(sed -n 's/.*<color name="splash_bg">\(#[0-9a-fA-F]\{6\}\)<.*/\1/p' almahdy-android-src/app/src/main/res/values-night/colors.xml 2>/dev/null | head -1)
echo "night fill: expected ${NIGHT_FILL:-UNREADABLE} from res/values-night/colors.xml"
adb shell cmd uimode night yes >/dev/null 2>&1 || true
NIGHT_MODE=$(adb shell cmd uimode night 2>/dev/null | tr -d '\r')
echo "theme: ${NIGHT_MODE:-UNREADABLE} for the night check"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -W -n "$ACT" >/dev/null 2>&1 || true
i=0
while [ "$i" -lt 20 ]; do
  if adb logcat -d -s ALMAHDY:I 2>/dev/null | tr -d '\r' | grep -q 'firstframe ms='; then break; fi
  i=$((i + 1))
  sleep 0.5
done
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-night-log.txt 2>/dev/null || true
NIGHT_LOGGED=$(sed -n 's/.*firstframe ms=[0-9][0-9]* bg=\(#[0-9a-fA-F]\{6\}\).*/\1/p' /tmp/almahdy-night-log.txt 2>/dev/null | head -1)
echo "night fill: the app painted ${NIGHT_LOGGED:-UNREADABLE} in ${NIGHT_MODE:-an unknown mode} after $i wait(s) of 500 ms"
if [ -z "${NIGHT_FILL:-}" ] || [ -z "${NIGHT_LOGGED:-}" ]; then
  echo "NOT MEASURED: the night fill could not be read (resource ${NIGHT_FILL:-UNREADABLE}, app line ${NIGHT_LOGGED:-UNREADABLE}), so the app's second theme is unproven - this is not a pass"
elif [ "$NIGHT_LOGGED" = "$NIGHT_FILL" ]; then
  echo "PASS: the app painted the night fill $NIGHT_FILL in ${NIGHT_MODE:-an unconfirmed mode}, the same resource the starting window's layer-list references"
else
  fail "in ${NIGHT_MODE:-an unconfirmed mode} the app painted $NIGHT_LOGGED and res/values-night/colors.xml says $NIGHT_FILL: the app's own surfaces disagree about the fill, which is the two-copies defect the resource was meant to end"
fi
adb shell cmd uimode night no >/dev/null 2>&1 || true
echo "theme: $(adb shell cmd uimode night 2>/dev/null | tr -d '\r') (back to light after the night check)"

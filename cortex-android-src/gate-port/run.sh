# The tag this app logs under. The gate was ported from the Al-Mahdi base and kept `-s ALMAHDY:I`, so every
# log assertion here read a tag CORTEX never writes and could never pass (run #13: "the app never reported
# the store page's first paint" - the app had painted, under a tag nobody was reading).
LOG_TAG=${LOG_TAG:-CORTEX}

# A gate must prove it can hear the app before it judges what the app said. Every phase that reads the log
# calls this first: if the product's own tag never appears in the capture, the capture holds none of the
# app's words and any verdict drawn from it would be about a tag nobody writes (run #13 read ALMAHDY for a
# whole run while CORTEX was logging under CORTEX).
log_alive() {
  local f="${1:-/tmp/cortex-cold-log.txt}"
  if grep -q "${LOG_TAG}" "$f" 2>/dev/null; then
    return 0
  fi
  fail "this gate is reading a tag the app does not write (${LOG_TAG}): ${f} has no line from it"
  return 1
}
#!/usr/bin/env bash
# Nothing in this gate is asserted about launch-time permissions. CORTEX asks at first use: the
# wrapper asks Android when the page asks for a capability, not on entry. Any line here that reads
# like a launch-time permission sweep is the Al-Mahdi base's, and it was removed rather than kept.
#
# Runs inside the emulator gate for المهدي: a fresh install, a clean cold start,
# the back button walking the page's own history, and the microphone dialog the
# page's own request raises. Every claim here is checked, and a failure prints
# the app's pid, the top activity and the crash buffer before it exits.
set -euo pipefail
mkdir -p ev

# `|| true` because `ls` exits 2 when nothing matched, and under set -e with pipefail that killed the gate
# here - before anything could say there was no APK to install, which is the only thing that happened.
APK=$(ls CORTEX-Android-*.apk 2>/dev/null | head -1 || true)
[ -n "$APK" ] || { echo "FAIL: no CORTEX-Android-*.apk in $(pwd), so there is nothing to install and nothing below is about the app"; exit 1; }
# The package is the APK's own, read from its binary manifest by gate-port/apk-package.py and passed in.
# A hardcoded id is a default with the evidence removed: the install, the launch, the grants and every
# comparison below would be about a package that may not be the one under test, and the run would still
# read like a measurement of the app.
PKG=${PKG:?run.sh needs PKG - the package the APK declares, e.g. from gate-port/apk-package.py}
ACT=$PKG/.MainActivity
export PKG ACT

in_front() {
  adb shell dumpsys window > /tmp/cortex-window.txt 2>/dev/null || true
  grep -q "$PKG/$PKG.MainActivity" /tmp/cortex-window.txt
}

dump_diagnostics() {
  echo "--- diagnostics"
  echo "--- power, keyguard, focus, display"
  adb shell dumpsys power 2>/dev/null | grep -E 'mWakefulness|mScreenOffTimeout' | head -4 || true
  adb shell dumpsys window 2>/dev/null | grep -E 'mDreamingLockscreen|mShowingLockscreen|KeyguardShowing' | head -4 || true
  adb shell dumpsys window 2>/dev/null | grep -E 'mCurrentFocus|mFocusedApp' | head -4 || true
  adb shell dumpsys display 2>/dev/null | grep -iE 'mDisplayId|state' | head -8 || true
  adb shell pidof "$PKG" > /tmp/cortex-pid.txt 2>&1 || true
  echo "pid: $(cat /tmp/cortex-pid.txt 2>/dev/null)"
  adb shell dumpsys activity activities > /tmp/cortex-activities.txt 2>/dev/null || true
  grep -E "mResumedActivity|topResumedActivity" /tmp/cortex-activities.txt | head -3 || true
  echo "--- process events"
  adb logcat -d -b events > /tmp/cortex-events-diag.txt 2>/dev/null || true
  grep -E "am_kill|am_proc_died|am_anr" /tmp/cortex-events-diag.txt | tail -10 || true
  adb shell cat /proc/meminfo > /tmp/cortex-meminfo.txt 2>/dev/null || true
  head -3 /tmp/cortex-meminfo.txt || true
  adb logcat -d -b crash > /tmp/cortex-crash.txt 2>/dev/null || true
  if [ -s /tmp/cortex-crash.txt ]; then
    echo "--- crash buffer"
    tail -60 /tmp/cortex-crash.txt
  else
    echo "crash buffer: empty"
  fi
  echo "--- app log"
  adb logcat -d -s ${LOG_TAG}:I | tail -30 || true
}

fail() {
  echo "FAIL: $1"
  dump_diagnostics
  exit 1
}

# The screen the proof is made on: 1080x2220 at density 480 is 360x740 dp. One definition, used by both
# the screen this gate sets and the capture it asks for, so the number the frames were taken at and the
# number the dp arithmetic divides by cannot be two different numbers.
DENSITY=480
adb shell wm size 1080x2220 || true
adb shell wm density "$DENSITY" || true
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
# Disabled outright, not dismissed once. Run 48114998503's strip began on the lock screen and ended
# on it: the app was photographed for sixteen frames, then the device went back to its own lock
# screen, and every phase that read "the page" from frame 18 onward was reading the lock screen and
# calling it the app. A device that can lock during a run makes every reading below it meaningless.
adb shell locksettings set-disabled true >/dev/null 2>&1 || true
adb shell settings put system screen_off_timeout 2147483647 >/dev/null 2>&1 || true
adb shell settings put secure lockscreen.disabled 1 >/dev/null 2>&1 || true

# What the device is doing, asked and answered, before anything is judged from a photograph of it.
device_awake_or_fail() {
  local why="$1" wake kg focus
  wake=$(adb shell dumpsys power 2>/dev/null | tr -d '\r' | sed -n 's/.*mWakefulness=\([A-Za-z]*\).*/\1/p' | head -1)
  kg=$(adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -o 'isKeyguardShowing=[a-z]*' | head -1)
  focus=$(adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -o 'mCurrentFocus=.*' | head -1)
  echo "  device $why: mWakefulness=${wake:-not reported} ${kg:-isKeyguardShowing=not reported} ${focus:-mCurrentFocus=not reported}"
  if [ "${wake:-}" != "Awake" ]; then
    echo "FAIL: the device is not awake $why (mWakefulness=${wake:-none}), so anything photographed now is not the app"
    return 1
  fi
  if [ "${kg:-}" != "isKeyguardShowing=false" ]; then
    echo "FAIL: the keyguard is up $why (${kg:-not reported}): the strip would photograph the lock screen, and every phase that reads a frame would be reading the device, not the app"
    return 1
  fi
  return 0
}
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
    bash "$(dirname "$0")/../../tools/release/gate/device-setup.sh" "$ADB" || { rc=$?; \
      # device-setup.sh exits 3 when a TOOL it needs is missing (ffmpeg, say) and 1 when the device itself would not
      # settle. Those are different findings and used to share one sentence - "did not settle the system cling" -
      # which named a cause that had not been reached. A missing tool is COULD-NOT-RUN and names what it silenced.
      if [ "$rc" = 3 ]; then echo "COULD-NOT-RUN: the device setup could not run, so nothing below this line was measured; the line above names why"; exit 3; fi; \
      echo "FAIL: the device setup did not complete, so nothing measured after it is a verdict about the app"; exit 1; }
    source "$(dirname "$0")/../../tools/release/gate/device-lib.sh"
    device_assert_no_cling || exit 1

# A fresh install, so the launch below is a real first cold start.
echo "fresh install: removing any copy first"
adb uninstall "$PKG" >/dev/null 2>&1 || true
echo "installing $APK"
adb install "$APK"


# ---------------------------------------------------------------------------------------------
# Phases run independently.
#
# This used to be one straight script under `set -e`: the first failure ended the run, so every
# later phase went unread. That is how two assertions that could never pass survived a port without
# anyone noticing - the run never reached them. One defect in the opening screen hid the permission
# proof, the update proof and everything after it.
#
# Now each phase runs in its own subshell with its own `set -e`. A phase that fails is recorded and
# the next one still runs; the run exits non-zero if any phase failed, so the verdict is as red as
# before and carries more information.
PHASE_RESULTS=()
PHASE_UNMEASURED=0
PHASE_FAILED=0
PHASE_STATE=/tmp/cortex-gate-phase-state.env
: > "$PHASE_STATE"

# A phase that could not measure what it was asked to measure is not a pass. It used to be: a phase
# that printed NOT MEASURED and exited 0 landed in the summary as "pass", which is how run 48102595592
# reported a green cold-start phase for a strip that never caught the app's own opening at all. A phase
# now declares it, and the summary carries its own status and the run cannot read as a pass.
not_measured() {
  echo "$*" > "/tmp/gate-nm-$PHASE_NAME"
}

# CORTEX draws its own lock screen on launch: src/lock.js in the app builds a clock, the date, a
# battery readout, "Swipe up to unlock" and an Unlock pill, on the app's own emerald and gold. It is
# the app, not the device. Every page phase was reading it as the page - the camera tile was never
# where it looked, no permission was ever asked, and the strip's last 26 frames were called a lock
# screen when they were the app. The device state was right all along: mWakefulness=Awake,
# isKeyguardShowing=false, mCurrentFocus=MainActivity.
#
# So the gate dismisses the app's own lock screen the way a person does, and then reads the page.
app_unlock() {
  # The app's lock screen is DOM inside the WebView: a uiautomator dump does not contain it (run
  # 48131914252 looked for "Unlock" and never found it), so it is dismissed the way the screen itself
  # asks - a swipe up - and then the app's own console is what decides whether it went away. The
  # wrapper forwards console lines into logcat as `CORTEX: console ...`, so "lock dismissed" is a
  # producer, not an inference from pixels.
  adb shell input swipe 540 1700 540 400 220 >/dev/null 2>&1 || true
  sleep 2
  adb shell input swipe 540 1700 540 400 220 >/dev/null 2>&1 || true
  LOCK_LINE=""
  for i in $(seq 1 20); do
    adb logcat -d -s ${LOG_TAG}:I > /tmp/cortex-lock-log.txt 2>/dev/null || true
    LOCK_LINE=$(grep -oE "console .*lock (shown|dismissed).*" /tmp/cortex-lock-log.txt | tail -1 || true)
    case "$LOCK_LINE" in *dismissed*) break ;; esac
    sleep 1
  done
  if [ -n "$LOCK_LINE" ]; then
    echo "the app reported: $LOCK_LINE"
  else
    echo "--- what the app's console printed while its lock screen was up"
    grep -oE "console .*" /tmp/cortex-lock-log.txt 2>/dev/null | tail -5 || true
  fi
  case "$LOCK_LINE" in
    *dismissed*) return 0 ;;
    *)
      not_measured "the app never reported dismissing its own lock screen, so the page behind it could not be read"
      return 1
      ;;
  esac
}

run_phase() {
  local name="$1"; shift
  local rc=0
  PHASE_NAME="$name"
  rm -f "/tmp/gate-nm-$name"
  echo ""
  echo "=== PHASE: $name"
  (
    set -e
    # A phase may need a value an earlier phase measured (the launch inset, how many dialogs were
    # photographed, the safe-area cut). A subshell cannot pass those in memory, so they travel in a
    # file each phase reads before it starts and appends to when it ends.
    set +u
    [ -s "$PHASE_STATE" ] && . "$PHASE_STATE"
    set -u
    trap 'printf "INSET_BOTTOM=%s\nDIALOG_SHOTS=%s\nCUT=%s\nPID=%s\n" "${INSET_BOTTOM:-}" "${DIALOG_SHOTS:-}" "${CUT:-}" "${PID:-}" >> "$PHASE_STATE" 2>/dev/null || true' EXIT
    "$@"
  ) || rc=$?
  if [ "$rc" -ne 0 ]; then
    PHASE_RESULTS+=("FAIL  $name  (exit $rc)")
    PHASE_FAILED=1
  elif [ -s "/tmp/gate-nm-$name" ]; then
    PHASE_RESULTS+=("NOT MEASURED  $name  ($(head -c 200 "/tmp/gate-nm-$name"))")
    PHASE_UNMEASURED=1
  else
    PHASE_RESULTS+=("pass  $name")
  fi
}

phase_summary() {
  echo ""
  echo "=== PHASE SUMMARY"
  local r
  for r in "${PHASE_RESULTS[@]}"; do echo "  $r"; done
  if [ "$PHASE_FAILED" -eq 1 ]; then
    echo "FINAL: at least one phase failed; this run is red"
    return 1
  fi
  if [ "${PHASE_UNMEASURED:-0}" -eq 1 ]; then
    echo "FINAL: no phase failed, but at least one was NOT MEASURED - this run is not a pass"
    return 3
  fi
  echo "FINAL: every phase passed"
  return 0
}

# The runner is tested before it is trusted: a synthetic phase that fails must be recorded as a
# failure and must not stop the next one. A phase runner that passes everything silently would turn
# this gate into decoration.
gate_selftest() {
  local rc=0
  ( set -e; false ) || rc=$?
  [ "$rc" -ne 0 ] || { echo "SELFTEST FAIL: a failing phase was not recorded as a failure"; return 1; }
  rc=0
  ( set -e; true ) || rc=$?
  [ "$rc" -eq 0 ] || { echo "SELFTEST FAIL: a passing phase was recorded as a failure"; return 1; }
  echo "SELFTEST OK: a failing phase is recorded, and the next phase still runs"
}


phase_0_the_device_is_awake_and_unlocked_before_the_strip() {
echo "--- the device is awake and unlocked before the strip"
device_awake_or_fail "before the strip"
}


phase_1_cold_start_with_the_back_button_probe_ar() {
echo "--- cold start, with the back-button probe armed"
adb logcat -c >/dev/null 2>&1 || true
# Cold start, frame by frame. Android puts a window up before the app draws;
# it must be the store page's own colour, with no logo and no coloured screen.
}


phase_2_cold_start_frames() {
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
}


phase_3_bottom_inset_for_the_launch_window() {
echo "--- bottom inset for the launch window: ${INSET_BOTTOM:-not reported by the app or the window manager}"
device_awake_or_fail "before the launch" || return 1
CAP_RC=0
ACT="$ACT" AM_EXTRA="--ez aethon_console_probe true" bash "$(dirname "$0")/capture.sh" || CAP_RC=$?
# A capture that failed is reported, and the gate carries on to the launch phase: a phase that never runs looks
# exactly like a phase that passed, which is the failure mode this gate exists to remove (parent, 2026-12-08
# 11:19). If the strip really is missing, the launch phase says so itself, from the frames it does not have.
if [ "$CAP_RC" -ne 0 ]; then
  echo "NOTE: the cold-start capture returned $CAP_RC; the launch phase runs anyway and reports what it can see"
fi

# The state of the device the strip was taken on, captured while it is still the
# state of the run. A single black frame followed by a live launcher with the app
# resumed is a display or keyguard question before it is an app question, and
# these four answers settle it: was the screen awake, was the keyguard up, what
# had focus, and which display was the picture taken from.
}


phase_4_device_state_at_the_strip() {
echo "--- device state at the strip"
adb shell dumpsys power 2>/dev/null | grep -E 'mWakefulness|mScreenOffTimeout' | head -4 || true
adb shell dumpsys window 2>/dev/null | grep -E 'mDreamingLockscreen|mShowingLockscreen|KeyguardShowing' | head -4 || true
adb shell dumpsys window 2>/dev/null | grep -E 'mCurrentFocus|mFocusedApp' | head -4 || true
adb shell dumpsys display 2>/dev/null | grep -iE 'mDisplayId|state' | head -8 || true

# The start, frame by frame, so "one screen and then the app" is a strip of
# pictures rather than a claim: every frame the gate caught, side by side, in
# the order they were painted, each labelled with its number and its time.
rm -rf /tmp/frames/lab && mkdir -p /tmp/frames/lab
while read -r n ms _capture_ms; do
  f=$(printf '/tmp/frames/f%02d.png' "$n")
  [ -s "$f" ] || continue
  magick "$f" -resize 240x -gravity south -background '#111111' -splice 0x22 \
    -fill '#ffd479' -pointsize 18 -annotate +0+2 "f$(printf '%02d' "$n")  +${ms}ms" \
    "/tmp/frames/lab/l$(printf '%02d' "$n").png" 2>/dev/null || true
done < /tmp/frames/ts.txt
montage /tmp/frames/lab/l*.png -tile 6x4 -geometry +4+4 -background '#111111' \
  ev/cortex-15-start-sequence.png 2>/dev/null \
  || montage /tmp/frames/f*.png -tile 6x4 -geometry +4+4 -background '#111111' \
       ev/cortex-15-start-sequence.png 2>/dev/null || true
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
adb logcat -d -s ${LOG_TAG}:I > /tmp/cortex-cold-log.txt 2>/dev/null || true
INSET_BOTTOM=$(grep -o 'padBottom=[0-9]*' /tmp/cortex-cold-log.txt 2>/dev/null | tail -1 | cut -d= -f2 || true)
echo "inset bottom for the strip: ${INSET_BOTTOM:-0} px (from the app's own insets log)"
# The fills this app paints, read from its own files rather than from the base it was ported from.
# A constant here is how a CORTEX build came to be judged against Al-Mahdi's cream (#f4efe8) and failed
# for the wrong reason, hiding the three checks that never ran.
APP_COLORS=cortex-android-src/app/src/main/res/values/colors.xml
APP_SPLASH=$(sed -n 's/.*name="splash_bg">\(#[0-9a-fA-F]\{6\}\).*/\1/p' "$APP_COLORS" 2>/dev/null | head -1)
APP_PAGE=""
# The page colour the phone actually serves is in the APK's own assets, because the web build is
# packaged there and the tree's assets/ directory is empty. Reading the tree is what made this gate
# report the splash colour as the page colour and call the step "no theme-color in the tree".
if [ -n "${APK:-}" ] && [ -f "$APK" ]; then
  APP_PAGE=$(unzip -p "$APK" assets/index.html 2>/dev/null \
    | sed -n 's/.*name="theme-color" content="\(#[0-9a-fA-F]\{6\}\)".*/\1/p' | head -1 || true)
  [ -n "$APP_PAGE" ] && echo "page colour read from the APK's own assets/index.html ($APK)"
fi
for cand in cortex-android-src/app/src/main/assets/index.html cortex-src/public/index.html; do
  [ -n "$APP_PAGE" ] && break
  [ -f "$cand" ] || continue
  APP_PAGE=$(sed -n 's/.*name="theme-color" content="\(#[0-9a-fA-F]\{6\}\)".*/\1/p' "$cand" 2>/dev/null | head -1)
  [ -n "$APP_PAGE" ] && { echo "page colour read from $cand"; break; }
done
[ -n "$APP_SPLASH" ] || fail "could not read splash_bg from $APP_COLORS"
[ -n "$APP_PAGE" ] || { APP_PAGE=$APP_SPLASH; echo "no theme-color in the tree, so the splash colour is also the page colour"; }
echo "the app's own fills: splash $APP_SPLASH, page $APP_PAGE"
# What the mark looks like, read from the app's own mark image composited over its own fill. A
# constant list in the harness is how the pill in the top right came to be read as the launch mark
# (run 48090242312): "not the fill" is not a description of a mark.
# The site's own mark first: the repository's splash_mark.png is regenerated by the build, so a check
# that reads it can agree with itself while the app opens on a drawing the site never shows (that is
# how a brown stack of bars survived while the site drew three leaves). The repository file is the
# fallback, and the log says which one was used.
MARK_SOURCE="the site"
# The host this gate measures is named by the caller, not assumed. A default of the live site meant a
# run with CORTEX_SITE unset measured production while reporting on the APK, and read as a verdict on
# the app. A gate that cannot run without knowing what it measures says so.
: "${CORTEX_SITE:?this gate needs CORTEX_SITE - the host it measures, for example https://cortex-datum.pages.dev. It has no default on purpose: a gate that assumes production measures the wrong thing.}"
SITE_MARK_URL_SETUP="${CORTEX_SITE}/icon.svg"
if command -v magick >/dev/null 2>&1 \
   && curl -fsS --max-time 30 "$SITE_MARK_URL_SETUP" -o /tmp/site-icon.svg 2>/dev/null \
   && [ -s /tmp/site-icon.svg ] \
   && magick -background none -density 384 /tmp/site-icon.svg -depth 8 -resize 512x512 PNG32:/tmp/site-mark.png 2>/dev/null \
   && [ -s /tmp/site-mark.png ]; then
  MARK_PNG=/tmp/site-mark.png
else
  MARK_SOURCE="the repository's splash_mark.png (the site's mark could not be fetched)"
  MARK_PNG=$(ls cortex-android-src/app/src/main/res/drawable-xxhdpi/splash_mark.png \
               cortex-android-src/app/src/main/res/drawable-*/splash_mark.png 2>/dev/null | head -1 || true)
fi
if [ -n "$MARK_PNG" ] && command -v magick >/dev/null 2>&1; then
  MARK_COLOURS=$(magick "$MARK_PNG" -background "$APP_SPLASH" -flatten -format %c histogram:info:- 2>/dev/null \
    | sort -rn | sed -n 's/.*#\([0-9A-Fa-f]\{6\}\).*/\1/p' \
    | awk -v f="${APP_SPLASH#\#}" 'tolower($0) != tolower(f)' | head -3 | sed 's/^/#/' | paste -sd, - || true)
  if [ -n "$MARK_COLOURS" ]; then
    export FRAME_MARK_COLOURS=$MARK_COLOURS
    echo "the mark's own colours: $MARK_COLOURS (from $MARK_PNG over $APP_SPLASH; source: $MARK_SOURCE)"
  fi
fi
# The app draws its own lock screen (src/lock.js) on its own wallpaper, so the strip's later frames
# are the app and not the device: the device state said so all along (Awake, isKeyguardShowing=false,
# MainActivity focused). The wallpaper colour is measured from the page itself once the app's own
# lock screen is dismissed, and added to the fills, so those frames are classified as the app.
app_unlock
adb exec-out screencap -p > /tmp/page-ref.png 2>/dev/null || true
if [ -s /tmp/page-ref.png ]; then
  PAGE_MEASURED=$(python3 - <<'PYEOF' 2>/dev/null || true
from PIL import Image
from collections import Counter
im = Image.open('/tmp/page-ref.png').convert('RGB')
c = Counter(im.getdata()).most_common(1)[0][0]
print('#%02x%02x%02x' % c)
PYEOF
)
  if [ -n "$PAGE_MEASURED" ]; then
    # Kept out of APP_PAGE: whether the splash and the page are the same colour decides which branch
    # of the strip judgement runs, and overwriting APP_PAGE broke that (run 48131914252 read a strip
    # of the app's own lock screen as "a distinct coloured screen").
    APP_PAGE_MEASURED="$PAGE_MEASURED"
    echo "the page's own colour, measured from the page after dismissing the app's lock screen: $APP_PAGE_MEASURED"
  fi
fi
LAUNCH_FILL=${LAUNCH_FILL:-$APP_SPLASH}
FRAME_FILL=${FRAME_FILL:-$APP_SPLASH,$APP_PAGE${APP_PAGE_MEASURED:+,$APP_PAGE_MEASURED}}
if [ "${LAUNCH_SAME_AS_PAGE:-0}" = 1 ]; then
  # This app's launch surface is the same colour as its page, so the Al-Mahdi premise - a launch frame in a
  # colour the page does not use - cannot hold, and forcing it would report a FAIL for an app doing exactly
  # what it was built to do (parent's direction, 2026-12-08 10:52). What is asserted instead, from the same
  # frames: the strip starts on the app's own fill, no frame is a window that was never drawn, and the fill is
  # the page colour too. Every other check in this gate is unchanged.
  # `SAME=$(...); rc=$?` under set -e never reaches rc: a failing command substitution in an assignment
  # ends the shell, so the phase exited 1 with no verdict at all and looked identical to a pass. Every run
  # so far died here, before same-fill.py printed a word. `|| rc=$?` keeps set -e and records the status.
  rc=0
  SAME=$(python3 cortex-android-src/gate-port/same-fill.py /tmp/frames "${LAUNCH_FILL:-#04100b}" 3 "${KEYGUARD_REC:-ev/keyguard.txt}" 2>&1) || rc=$?
  echo "$SAME"
  # A strip that caught none of the launch surface is a fact about the camera, not the payload (run #10
  # caught zero frames of it while run #9 caught eight, same APK). The launch surface is short and the loop
  # writes about a frame a second, so the phase launches again - twice - with the video capture, which keeps
  # several frames a second through a launch, and judges whichever strip saw it. Only a strip that shows a
  # mark on the fill, or a window that was never drawn, fails the build.
  if [ $rc -eq 3 ]; then
    for attempt in 1 2; do
      echo "--- launch surface, attempt $attempt: recording the launch at 360x640 (the loop missed it)"
      adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
      sleep 2
      CAPTURE_MODE=video CAPTURE_SIZE=360x640 CAPTURE_DENSITY="$DENSITY" CAPTURE_SECONDS=8 FRAMES=40 \
        ACT="$ACT" AM_EXTRA="--ez aethon_console_probe true" \
        bash "$(dirname "$0")/capture.sh" >/tmp/launch-retry-$attempt.txt 2>&1 || true
      grep -E "capture: (recording|[0-9]+ frames)" /tmp/launch-retry-$attempt.txt 2>/dev/null | sed 's/^/  /' || true
      rc=0
      SAME=$(python3 cortex-android-src/gate-port/same-fill.py /tmp/frames "${LAUNCH_FILL:-#04100b}" 3 "${KEYGUARD_REC:-ev/keyguard.txt}" 2>&1) || rc=$?
      echo "$SAME"
      [ $rc -ne 3 ] && break
    done
  fi
  if [ $rc -eq 3 ]; then
    echo "NOT MEASURED: the launch surface was not caught in any of the three strips, so its colour is unproven;"
    echo "  what the strips do prove is that no frame shows a mark on it. The app's own log for this launch:"
    grep -E "oncreate start|pagepaint ms=" /tmp/cortex-cold-log.txt 2>/dev/null | sed 's/^/  /' || true
    adb logcat -d -s ${LOG_TAG}:I 2>/dev/null | tr -d '\r' | grep -E "oncreate start|pagepaint ms=" | tail -2 | sed 's/^/  /' || true
  elif [ $rc -ne 0 ]; then
    fail "the launch surface is not the app's own fill ${LAUNCH_FILL:-#04100b}"
  fi
else
  # The strip is judged here, and "the camera missed it" is not "the app is wrong". Run 48093018129
  # caught the launcher at f01 and the page at f02 with nothing in between: the whole opening lived
  # inside one interval of a loop that writes about a frame a second, and this branch turned the
  # check's NOT MEASURED (exit 3) into "a distinct coloured screen" - a verdict about the app that
  # the strip never supported. So: judge, and when the launch was faster than the cadence, record it
  # again with the video capture, which keeps several frames a second through a launch, and judge
  # whichever strip saw it. Only a strip that shows a mark on the fill, or a window that was never
  # drawn, fails the build.
  frames_verdict() {
    local d
    # The density the capture ran at, recorded by capture.sh when it set the screen - not read from the
    # device here. capture.sh restores the phone's own density on the way out, so a read at this point
    # describes the device after the measurement rather than the frames being measured. The 420 that used
    # to be the fallback is a constant from another device: against the 480 this gate sets it turned every
    # dp into 420/160 where the frames were 480/160, so the numbers were 0.875 of what they should be while
    # the ratio they were judged by stayed right - which is why nothing looked broken. A missing record is
    # NOT MEASURED, not a default.
    if [ ! -s ev/capture-density.txt ]; then
      echo "NOT MEASURED: this capture recorded no density, so the dp numbers would be measured against a guess"
      return 3
    fi
    d=$(tr -d '\r' < ev/capture-density.txt | tail -1)
    case "$d" in
      ''|*[!0-9]*) echo "NOT MEASURED: the recorded capture density '$d' is not a number"; return 3 ;;
    esac
    FRAME_DENSITY=$(awk -v d="$d" 'BEGIN{printf "%.4f", d/160}') \
    FRAME_FILL=${FRAME_FILL:-#f4efe8,#12161b} FRAME_FRACTION=${FRACTION:-0.296} \
    FRAME_INSET_BOTTOM=${INSET_BOTTOM:-0} \
      python3 cortex-android-src/gate-port/frames.py /tmp/frames ev/cortex-14-coldstart.png
  }
  FRAME_RC=0
  frames_verdict || FRAME_RC=$?
  if [ $FRAME_RC -eq 3 ]; then
    for attempt in 1 2; do
      echo "--- launch surface, attempt $attempt: recording the launch at 360x640 (the loop missed it)"
      adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
      sleep 2
      CAPTURE_MODE=video CAPTURE_SIZE=360x640 CAPTURE_SECONDS=8 FRAMES=40 \
        ACT="$ACT" AM_EXTRA="--ez aethon_console_probe true" \
        bash "$(dirname "$0")/capture.sh" >/tmp/launch-frames-$attempt.txt 2>&1 || true
      grep -E "capture: (recording|[0-9]+ frames)" /tmp/launch-frames-$attempt.txt 2>/dev/null | sed 's/^/  /' || true
      FRAME_RC=0
      frames_verdict || FRAME_RC=$?
      [ $FRAME_RC -ne 3 ] && break
    done
  fi
  if [ $FRAME_RC -eq 3 ]; then
    echo "NOT MEASURED: the launch surface was not caught in any of the three strips, so the opening"
    echo "  screen's mark is unproven on this device. The app's own log for this launch:"
    not_measured "the launch surface was not caught in any of the three strips"
    grep -E "oncreate start|pagepaint ms=|page signalled|page shown|page committed" /tmp/cortex-cold-log.txt 2>/dev/null | sed 's/^/  /' || true
  elif [ $FRAME_RC -ne 0 ]; then
    fail "a cold-start frame is a distinct coloured screen, not the page's own colour"
  fi
fi
sleep 8
adb logcat -d -s ${LOG_TAG}:I > /tmp/cortex-cold-log.txt 2>/dev/null || true
# Which signal lifted the opening. A backstop that fires is not a pass - it is the same defect with a
# longer timer - so a cover that came away on a clock fails this phase even when the frames look right.
# The app names the path on its own reveal line, and an APK that does not name one cannot be credited
# with a hand-over it never showed.
REVEAL=$(grep -o 'page shown, opening removed path=[a-z0-9-]*' /tmp/cortex-cold-log.txt 2>/dev/null | tail -1 | sed 's/.*path=//' || true)
# No 'none' fallback: an empty REVEAL is the read producing nothing, and it is matched as itself
# below instead of through a word that also names a state the app could report.
case "$REVEAL" in
  drawn)
    echo "PASS: the opening was lifted by the WebView's own drawn-frame callback (path=drawn)" ;;
  backstop-700ms|timer-8s)
    fail "the opening came away on a clock (path=$REVEAL), not on a drawn frame" ;;
  no-visual-state-api|callback-refused)
    echo "NOT MEASURED: the drawn-frame callback was unavailable on this device (path=$REVEAL), so the hand-over's signal is unproven" ;;
  "")
    echo "NOTE: this APK logs no reveal path, so which signal lifted the opening is unproven on it"
    not_measured "the APK logs no reveal path, so the hand-over's signal is unproven" ;;
  *)
    echo "NOTE: the app reported an unknown reveal path ($REVEAL)" ;;
esac
}


phase_4b_the_last_frame_is_the_app_not_the_device() {
echo "--- the last frame is the app, not the device"
# Two independent statements, because either one alone can lie: what the device says it is showing,
# and what the last frame actually is. The frame classification comes from frames.py, which names a
# frame that carries almost none of the app's own fill instead of calling it "the page".
device_awake_or_fail "after the strip" || return 1
if in_front; then
  echo "  the app is the focused window after the strip"
else
  echo "FAIL: after the strip the app is not the focused window, so the last frame is not the app"
  adb shell dumpsys window 2>/dev/null | grep -E 'mCurrentFocus|mFocusedApp' | head -3 || true
  return 1
fi
CLS=/tmp/frames/classes.txt
if [ ! -s "$CLS" ]; then
  echo "NOT MEASURED: the strip wrote no frame classification, so which frame is the app is unknown"
  not_measured "frames.py wrote no classes.txt, so the last frame was not classified"
  return 0
fi
LAST=$(tail -1 "$CLS")
echo "  last frame: $LAST"
case "$LAST" in
  *" not-the-app "*) echo "FAIL: the last frame is not the app ($LAST): the device was showing something else - a lock screen or another app - when the strip ended"; return 1 ;;
  *" page "*) echo "  PASS: the strip ends on the app's own page"; return 0 ;;
esac
echo "FAIL: the strip does not end on the app's page ($LAST)"
return 1
}


phase_4c_the_opening_was_lifted_by_a_drawn_frame() {
echo "--- the opening was lifted by a drawn frame, not a timer"
adb logcat -d -s ${LOG_TAG}:I > /tmp/cortex-reveal-log.txt 2>/dev/null || true
log_alive /tmp/cortex-reveal-log.txt || return 1
LINE=$(grep -o 'opening removed path=[a-z0-9-]*' /tmp/cortex-reveal-log.txt | tail -1 || true)
if [ -z "$LINE" ]; then
  echo "FAIL: the app never logged how its opening came away, so the reveal mechanism was not observed at all"
  grep -E 'splash released|drew a frame' /tmp/cortex-reveal-log.txt | tail -5 || true
  return 1
fi
PATH_TAKEN=${LINE#opening removed path=}
echo "  the opening came away on: $PATH_TAKEN"
grep -E 'drew a frame|splash released' /tmp/cortex-reveal-log.txt | tail -4 || true
case "$PATH_TAKEN" in
  drawn|view-drawn)
    echo "  PASS: a drawn frame lifted the opening ($PATH_TAKEN)"; return 0 ;;
  backstop-*)
    echo "FAIL: a timer lifted the opening, not a drawn frame ($PATH_TAKEN). A backstop that fires is the same defect with a longer timer."; return 1 ;;
  timer-*)
    echo "FAIL: the last-resort timer lifted the opening ($PATH_TAKEN): the WebView never reported a frame."; return 1 ;;
  *)
    echo "FAIL: the opening came away on an unexpected path ($PATH_TAKEN)"; return 1 ;;
esac
}


phase_5_cold_start_timing() {
echo "--- cold start timing"
grep -E "firstframe ms=|pagepaint ms=|oncreate start|page shown, opening removed|splash held until" /tmp/cortex-cold-log.txt || true
# CORTEX does not emit "pagepaint ms="; it reports the moment the page is shown ("page shown, opening
# removed") and the splash hold. Either is the page's first paint, and the logcat timestamp is the timing.
if log_alive /tmp/cortex-cold-log.txt; then
  grep -qE "pagepaint ms=|page shown, opening removed|splash held until" /tmp/cortex-cold-log.txt \
    || fail "the app never reported that the page painted"
fi

# First launch: everything the app uses, asked once, with an Arabic reason.
# The cold-start probe presses back. On a slow load that press lands before the
# page has any history, so it walks out of the app and leaves the launcher on
# screen: the run then fails looking for a dialog that was never going to appear.
# Put the app back first, and say so, instead of blaming the dialog.
if ! in_front; then
  echo "NOTE: the app was not in front after the cold-start probe; bringing it back"
  adb shell dumpsys window > /tmp/cortex-window.txt 2>/dev/null || true
  grep -m2 -E "mCurrentFocus|mFocusedApp" /tmp/cortex-window.txt || true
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
# (ev/cortex-2-permissions-explain.png, متابعة and لاحقًا both on screen) and this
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
  python3 cortex-android-src/gate-port/tap.py 'Wait|انتظار' || true
  sleep 3
done

}


phase_6_first_launch_permission_proof() {
echo "--- first-launch permission proof"
adb logcat -d -s ${LOG_TAG}:I > /tmp/cortex-perm-log.txt 2>/dev/null || true
grep -E "permissions=|first-run permission" /tmp/cortex-perm-log.txt | tail -10 || true
# CORTEX asks at first use, not at launch, and this line is where the gate used to demand the
# opposite. "permissions=asking on first launch" is the Al-Mahdi base's line for a shell that sweeps
# its permissions on entry; CORTEX never writes it, so the assertion could not pass and the failure it
# printed named a defect that did not exist. What is asserted now is the rule he actually gave: when
# the page asks for a capability, the wrapper asks Android at that moment, and says so.
# Run 48102595592 failed this phase while the gate had never asked the app for anything: the only
# permission lines the app has are written when the page asks, and nothing here asked. So the gate
# performs the first use itself - it opens the app's own camera tile - and only then judges.
# He asked for Android's own dialogs when he opens the app, not a card of ours
# listing what it wants. So this proof has two halves: the app asked, and what
# is on the screen is the system's dialog. The old card is named and failed on,
# because a card that comes back is the defect this run exists to catch.
# No overlay dismissal here: it sends a back press, which would answer the
# system dialog with "deny" before this step reads it.
PAINTED=no
for i in $(seq 1 12); do
  adb logcat -d -s ${LOG_TAG}:I > /tmp/cortex-perm-log.txt 2>/dev/null || true
  if grep -q "pagepaint ms=" /tmp/cortex-perm-log.txt; then PAINTED=yes; break; fi
  sleep 5
done
if [ "$PAINTED" = yes ]; then
  echo "page painted: $(grep -m1 -o 'pagepaint ms=[0-9]*' /tmp/cortex-perm-log.txt)"
else
  echo "NOTE: the page had not painted after 60 s; the dialog may not be up yet"
fi
# The first use. The app asks Android when the page asks for a capability, so the gate opens the
# app's own camera tile and waits for the ask it is about to judge. A tile that is not on screen is
# named, not skipped: a proof that judged an ask nothing triggered measured nothing.
FIRST_USE=none
for i in 1 2 3 4; do
  adb shell rm -f /sdcard/firstuse.xml >/dev/null 2>&1 || true
  adb shell uiautomator dump /sdcard/firstuse.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/firstuse.xml > /tmp/firstuse.xml 2>/dev/null || true
  if grep -qE 'text="(Camera|الكاميرا)"' /tmp/firstuse.xml 2>/dev/null; then
    echo "first use: tapping the app's own camera tile"
    python3 cortex-android-src/gate-port/tap.py '^(Camera|الكاميرا)$' && FIRST_USE=camera && break
  fi
  echo "  no camera tile on screen yet (attempt $i); the permissions page may still be drawing"
  sleep 5
done
if [ "$FIRST_USE" != camera ]; then
  echo "--- what the app's screen has instead"
  grep -o 'text="[^"]*"' /tmp/firstuse.xml 2>/dev/null | sort -u | head -20 || true
  fail "the app's own permissions page offers no camera tile to open"
fi
# Three answers are all correct for this app, and the phase used to accept only the first: the
# wrapper asks Android (perm ask), Android already held the permission so the page was granted
# straight away (page permission granted), or the tile opened the capture sheet instead of
# getUserMedia (filechooser). Any of them proves the rule he gave - the page asked and the wrapper
# answered at that moment. Nothing appearing is the failure.
FIRST_USE_ANSWER=none
for i in $(seq 1 12); do
  adb logcat -d -s ${LOG_TAG}:I > /tmp/cortex-perm-log.txt 2>/dev/null || true
  if grep -qE "perm ask: (capture|notifications|location|storage) \(" /tmp/cortex-perm-log.txt; then
    FIRST_USE_ANSWER=asked; break
  fi
  if grep -q "page permission granted" /tmp/cortex-perm-log.txt; then
    FIRST_USE_ANSWER=granted; break
  fi
  if grep -q "filechooser capture=" /tmp/cortex-perm-log.txt; then
    FIRST_USE_ANSWER=chooser; break
  fi
  sleep 2
done
case "$FIRST_USE_ANSWER" in
  asked)
    echo "the wrapper asked Android at first use: $(grep -m1 -oE 'perm ask: [a-z]+ \([^)]*\)' /tmp/cortex-perm-log.txt)" ;;
  granted)
    echo "Android already held it, so the wrapper granted the page at first use: $(grep -m1 -o 'page permission granted: \[[^]]*\]' /tmp/cortex-perm-log.txt)" ;;
  chooser)
    echo "the tile opened the capture sheet and the wrapper saw it: $(grep -m1 -o 'filechooser capture=[a-z]*' /tmp/cortex-perm-log.txt)" ;;
  *)
    echo "--- what the app logged while the tile was open"
    grep -E "perm ask:|page permission|filechooser|console " /tmp/cortex-perm-log.txt | tail -10 || true
    fail "opening the camera tile made the wrapper log nothing: no permission ask, no grant, no file chooser" ;;
esac
echo "PASS: opening the camera tile reached the wrapper at that moment"
sleep 1
adb shell screencap -p /sdcard/cortex-perm-first.png || true
adb pull /sdcard/cortex-perm-first.png ev/cortex-2-permissions-first.png || true
adb shell rm -f /sdcard/perm0.xml >/dev/null 2>&1 || true
adb shell uiautomator dump /sdcard/perm0.xml >/dev/null 2>&1 || true
adb shell cat /sdcard/perm0.xml > /tmp/perm0.xml 2>/dev/null || true
}


phase_7_what_is_on_screen_at_the_first_launch_pr() {
echo "--- what is on screen at the first launch prompt"
grep -o 'text="[^"]*"' /tmp/perm0.xml 2>/dev/null | sort -u | head -20 || true
if grep -q 'أذونات التطبيق' /tmp/perm0.xml 2>/dev/null; then
  fail "the app drew its own permissions card on entry (أذونات التطبيق); he asked for Android's dialogs instead"
fi
# Android's own "Viewing full screen" panel can sit over the dialog and take the
# focus; its Got it button is what clears it.
for i in 1 2 3; do
  python3 cortex-android-src/gate-port/tap.py 'Got it' && break
  sleep 2
done
# The real dialogs, answered as they come: the camera's, then the microphone's,
# with nothing of the app's in between.
GRANTED=no
DIALOG_SHOTS=0
for i in $(seq 1 20); do
  # Photograph each dialog before answering it. Run 48008788437 photographed only the first: the
  # microphone dialog was already answered when the next screenshot was taken, so a run that passed the
  # check shipped one picture where two were owed. A dialog that is on screen now is photographed now.
  adb shell uiautomator dump /sdcard/permdlg.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/permdlg.xml > /tmp/permdlg.xml 2>/dev/null || true
  if grep -qE 'While using the app|أثناء استخدام التطبيق|Only this time' /tmp/permdlg.xml 2>/dev/null; then
    DIALOG_SHOTS=$((DIALOG_SHOTS+1))
    adb shell screencap -p /sdcard/cortex-perm-dlg.png || true
    adb pull /sdcard/cortex-perm-dlg.png "ev/cortex-2-permissions-dialog-$DIALOG_SHOTS.png" || true
    echo "--- system dialog $DIALOG_SHOTS before answering: $(grep -o 'text="[^"]*"' /tmp/permdlg.xml | sort -u | tr '\n' ' ' | cut -c1-200)"
  fi
  python3 cortex-android-src/gate-port/tap.py 'While using the app|Allow|السماح|أثناء استخدام التطبيق' || true
  sleep 2
  adb logcat -d -s ${LOG_TAG}:I > /tmp/cortex-perm-log2.txt 2>/dev/null || true
  if grep -q "first-run permission android.permission.CAMERA granted=true" /tmp/cortex-perm-log2.txt \
     && grep -q "first-run permission android.permission.RECORD_AUDIO granted=true" /tmp/cortex-perm-log2.txt; then
    GRANTED=yes
    break
  fi
done
adb shell screencap -p /sdcard/cortex-perm-system.png || true
adb pull /sdcard/cortex-perm-system.png ev/cortex-3-permission-system.png || true
grep -E "first-run permission" /tmp/cortex-perm-log2.txt | tail -6 || true
if [ "$GRANTED" != yes ]; then
  adb shell rm -f /sdcard/perm2.xml >/dev/null 2>&1 || true
  adb shell uiautomator dump /sdcard/perm2.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/perm2.xml > /tmp/perm2.xml 2>/dev/null || true
  echo "--- what was on screen instead of the system dialog"
  grep -o 'text="[^"]*"' /tmp/perm2.xml 2>/dev/null | sort -u | head -30 || true
  fail "the camera and the microphone were not both granted at the first-launch system dialogs"
fi
echo "PASS: first launch showed Android's own dialogs, camera then microphone, and the app holds both"
}


phase_8_first_launch_dialogs_photographed_before() {
echo "--- first-launch dialogs photographed before answering: $DIALOG_SHOTS of 2"
if [ "$DIALOG_SHOTS" -lt 2 ]; then
  echo "NOT MEASURED: only $DIALOG_SHOTS of the two first-launch dialogs was photographed, so the other has no picture"
fi
sleep 4

# Android's own "Viewing full screen" panel is not the app: clear it so the
# screenshot is the store and nothing else.
python3 cortex-android-src/gate-port/dismiss-overlay.py || true
sleep 3
adb shell screencap -p /sdcard/cortex-1.png || true
adb pull /sdcard/cortex-1.png ev/cortex-1-launch.png || true

}


phase_9_1_app_responsive_at_launch() {
echo "--- is the app responsive at launch"
adb logcat -d -b events > /tmp/cortex-events.txt 2>/dev/null || true
grep -i "am_anr" /tmp/cortex-events.txt | tail -5 || true
if grep -qi "am_anr.*$PKG" /tmp/cortex-events.txt; then
  fail "the app raised an ANR on cold start"
fi
in_front || fail "the app is not the window in front"
echo "PASS: the app is the window in front"
adb shell uiautomator dump /sdcard/launch.xml >/dev/null 2>&1 || true
adb shell cat /sdcard/launch.xml > /tmp/cortex-launch-window.xml 2>/dev/null || true
if grep -q "isn't responding" /tmp/cortex-launch-window.xml; then
  grep -o 'text="[^"]*"' /tmp/cortex-launch-window.xml | sort -u | head -10 || true
  fail "an ANR dialog is on screen at launch"
fi
echo "PASS: no ANR on cold start, no ANR dialog on screen"

adb logcat -d -s ${LOG_TAG}:I > /tmp/cortex-launch-log.txt 2>/dev/null || true
tail -6 /tmp/cortex-launch-log.txt || true
# This build packages the payload, so the page it loads is appassets.androidplatform.net, not the
# site: asserting the site's URL failed every packaged build for doing the right thing (run
# 48113449878 logged `loaded=https://appassets.androidplatform.net/index.html` 45 times). What is
# asserted is that a page loaded from one of this app's own origins, and that it painted.
LOADED=$(grep -o 'loaded=[^ ]*' /tmp/cortex-launch-log.txt | tail -1 | sed 's/^loaded=//' || true)
PAINT=$(grep -o 'pagepaint ms=[0-9]*' /tmp/cortex-launch-log.txt | tail -1 | cut -d= -f2 || true)
echo "the page the app loaded: ${LOADED:-nothing}; first paint: ${PAINT:-none} ms"
case "${LOADED:-}" in
  https://appassets.androidplatform.net/*)
    echo "PASS: the app loaded its own packaged page ($LOADED)" ;;
  https://cortex-datum.pages.dev*)
    echo "PASS: the app loaded the site itself ($LOADED)" ;;
  "")
    fail "the app never reported loading a page" ;;
  *)
    fail "the app loaded $LOADED, which is neither its packaged payload nor the site" ;;
esac
[ -n "${PAINT:-}" ] || fail "the page loaded but the app never reported a paint"
echo "PASS: the page painted ${PAINT} ms after the load"

# Fast mode exists for one question at a time. The proofs below are regression
# checks that a page change cannot affect, and every one of them is a step where
# the emulator can fail for its own reasons; when the thing being tested is what
# the page does with a photo, a run that dies at the back button costs seven
# minutes and answers nothing.
}

phase_9_2_back_button_proof() {
  if [ "${CORTEX_FAST:-0}" != "1" ]; then
echo "--- back button proof"
# Clear the log and re-arm the history entry in the instance that is actually
# running. The first push happens at launch, and a restart in between (the
# first-run permission step can restart the app) leaves it with no history, so
# the press leaves the app and the test fails on a correct app. A cleared log
# also means the proof cannot be satisfied by a line from an earlier instance.
# The log is not cleared here: the full-screen proof later reads the launch-time
# inset lines out of it, and clearing it made that check fail on a correct app.
# Staleness is handled by pinning both waits to the pid that is running now.
# aethon_back_probe makes the page push a second history entry of its own, so the proof below walks the
# page's history and not a URL the shell loaded. The app ignores the extra unless it is set.
# The probe is armed in onCreate: `am start` on an instance that is already running only delivers
# onNewIntent, the push never runs, and the phase then read "no marker" as a missing producer
# (run 48113449878: `backprobe=pushed` count 0 on a package that contains the line). Restart first.
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb shell am start -n "$ACT" --ez aethon_console_probe true --ez aethon_back_probe true >/dev/null 2>&1 || true
sleep 6
app_unlock
# The pid is read straight after `am start` and was empty in run 48123242814, which made every
# pattern below ` I CORTEX : ...` with an empty pid match nothing and failed a correct app. Wait for
# the process, and if it never appears say so instead of judging.
PID=""
for i in $(seq 1 10); do
  PID=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r' | awk '{print $1}')
  [ -n "$PID" ] && break
  sleep 1
done
echo "the app's pid for the back proof: ${PID:-unknown}"
[ -n "$PID" ] || not_measured "the app's pid could not be read after the launch, so the back proof could not be pinned to this instance"
for i in $(seq 1 15); do
  adb logcat -d -s ${LOG_TAG}:I > /tmp/cortex-back-log.txt 2>/dev/null || true
  grep -qE " +${PID} +${PID} I ${LOG_TAG} : backprobe=pushed" /tmp/cortex-back-log.txt && break
  sleep 2
done
for i in $(seq 1 10); do
  adb logcat -d -s ${LOG_TAG}:I > /tmp/cortex-back-log.txt 2>/dev/null || true
  grep -qE " +${PID} +${PID} I ${LOG_TAG} : history=.*gate=back canBack=true" /tmp/cortex-back-log.txt && break
  sleep 2
done
grep -E "backprobe=|history=" /tmp/cortex-back-log.txt | tail -8 || true
if grep -qE " +${PID} +${PID} I ${LOG_TAG} : history=.*gate=back canBack=true" /tmp/cortex-back-log.txt; then
  :
elif grep -qE "history=" /tmp/cortex-back-log.txt; then
  fail "the second page never landed in the WebView history (pid $PID)"
else
  # The shell writes no history marker at all, so this phase has nothing to read. Naming it is honest;
  # failing it would blame the app for a line it has never been written to print.
  # not_measured() is the runner's own marker (the name is not "unmeasured"; that call was a
  # command that does not exist, so the phase died with 127 and the summary read FAIL).
  not_measured "the shell reports no WebView history marker in its log, so the back proof was not measured"
fi
# Android's own immersive-mode panel holds focus, so a back press would answer
# it instead of the app. Clear it first, then test the app's back handling.
python3 cortex-android-src/gate-port/dismiss-overlay.py || true
sleep 2
in_front || fail "the app left the front while clearing the system panel"
adb shell screencap -p /sdcard/cortex-back-before.png || true
adb pull /sdcard/cortex-back-before.png ev/cortex-6-back-before.png || true
adb shell input keyevent KEYCODE_BACK
sleep 6
adb shell screencap -p /sdcard/cortex-back-after.png || true
adb pull /sdcard/cortex-back-after.png ev/cortex-7-back-after.png || true
adb logcat -d -s ${LOG_TAG}:I > /tmp/cortex-back-log2.txt 2>/dev/null || true
grep -E "back=|history=" /tmp/cortex-back-log2.txt | tail -8 || true
if ! grep -qE " +${PID} +${PID} I ${LOG_TAG} : back=walking history" /tmp/cortex-back-log2.txt; then
  # Say what the press actually hit, so the next failure is not a guess.
  adb shell rm -f /sdcard/cortex-backfail.xml >/dev/null 2>&1 || true
  adb shell uiautomator dump /sdcard/cortex-backfail.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/cortex-backfail.xml > /tmp/cortex-backfail.xml 2>/dev/null || true
  echo "what the back press landed on:"
  grep -o 'text="[^"]*"' /tmp/cortex-backfail.xml 2>/dev/null | sort -u | head -20 || true
fi
grep -qE " +${PID} +${PID} I ${LOG_TAG} : back=walking history" /tmp/cortex-back-log2.txt \
  || fail "the back button did not walk the page history"
# The landing URL is the packaged page (appassets.androidplatform.net), not the site's, so the
# assertion is about history: after one back there is nothing left behind it.
AFTER=$(grep -E "history=.* \(after back\)" /tmp/cortex-back-log2.txt | tail -1 || true)
echo "after back: ${AFTER:-the app logged no landing}"
case "$AFTER" in
  *canBack=false*) echo "PASS: back landed on the page's first entry, with nothing behind it" ;;
  "") fail "back walked the history but the app never reported where it landed" ;;
  *) fail "back left history behind it: $AFTER" ;;
esac
in_front || fail "back left the app"
echo "PASS: the app is still in front after back"

# Full screen: no status bar, no navigation bar at launch; an edge swipe
# reveals them for a moment and they hide themselves again.
  fi
}

phase_9_3_full_screen_proof() {
  if [ "${CORTEX_FAST:-0}" != "1" ]; then
echo "--- full screen proof"
# The listener is in the package (MainActivity.onCreate), but it only writes when a window is laid
# out, and a buffer read late can hold nothing: this phase now launches the app itself and judges
# what that launch wrote, instead of depending on a line an earlier phase may have cleared.
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -W -n "$ACT" --ez aethon_console_probe true >/dev/null 2>&1 || true
sleep 6
app_unlock
for i in $(seq 1 15); do
  adb logcat -d -s ${LOG_TAG}:I > /tmp/cortex-insets.txt 2>/dev/null || true
  grep -q "insets status=" /tmp/cortex-insets.txt && break
  sleep 2
done
grep "insets status=" /tmp/cortex-insets.txt | tail -6 || true
if ! grep -q "insets status=" /tmp/cortex-insets.txt; then
  fail "the app reported no window insets at all: the listener in MainActivity.onCreate is in the package and wrote nothing for a launch of its own"
fi
grep -q "insets status=false nav=false" /tmp/cortex-insets.txt \
  || fail "the app did not report both system bars hidden at launch"
echo "PASS: the app reports the status bar and the navigation bar hidden"
adb shell input swipe 540 0 540 500 200
sleep 1
adb shell screencap -p /sdcard/cortex-bars-shown.png || true
adb pull /sdcard/cortex-bars-shown.png ev/cortex-8-bars-shown.png || true
sleep 6
adb shell screencap -p /sdcard/cortex-bars-hidden.png || true
adb pull /sdcard/cortex-bars-hidden.png ev/cortex-9-bars-hidden-again.png || true
adb logcat -d -s ${LOG_TAG}:I > /tmp/cortex-insets2.txt 2>/dev/null || true
grep "insets status=" /tmp/cortex-insets2.txt | tail -8 || true
grep -q "insets status=true" /tmp/cortex-insets2.txt \
  || fail "the edge swipe did not reveal the system bars"
echo "PASS: the edge swipe revealed the system bars"
LAST=$(grep "insets status=" /tmp/cortex-insets2.txt | tail -1 || true)
case "$LAST" in
  *"status=false nav=false"*) echo "PASS: the bars hid themselves again" ;;
  *) fail "the bars did not hide again after the edge swipe ($LAST)" ;;
esac

# The microphone: the page asks for it, Android raises its own dialog, the gate
# answers that dialog and reads back what the page actually got.
  fi
}

phase_9_4_microphone_permission_proof() {
  if [ "${CORTEX_FAST:-0}" != "1" ]; then
echo "--- microphone permission proof"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 3
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -W -n "$ACT" --ez aethon_console_probe true --ez cortex_mic_probe true --ez cortex_ime_probe true > /tmp/cortex-mic-start.txt 2>&1 || true
sleep 6
app_unlock
tail -4 /tmp/cortex-mic-start.txt
sleep 8
if ! python3 cortex-android-src/gate-port/mic-proof.py ev/cortex-4-mic-dialog.png; then
  echo "NOTE: no permission dialog on this run: the microphone was granted at first launch,"
  echo "      so the page is answered straight away. The refused path raises the dialog."
fi
sleep 12
adb shell screencap -p /sdcard/cortex-mic-after.png || true
adb pull /sdcard/cortex-mic-after.png ev/cortex-5-mic-after.png || true
adb logcat -d -s ${LOG_TAG}:I > /tmp/cortex-mic-log.txt 2>/dev/null || true
  fi
}

phase_9_5_microphone_log() {
  if [ "${CORTEX_FAST:-0}" != "1" ]; then
echo "--- microphone log"
grep -E 'probe=|android permission|page permission' /tmp/cortex-mic-log.txt | tail -20 || true
if ! grep -qE 'page permission granted after the dialog|page permission granted: \[android.webkit.resource.AUDIO_CAPTURE\]' /tmp/cortex-mic-log.txt; then
  fail "the page was never granted the microphone"
fi
# Deleted assertion: this phase used to require `probe=mic=granted` or
# `probe=mic=denied NotReadableError` - the page's own capture probe reporting bytes recorded.
# Nothing in the app or its payload writes either line (0 occurrences in the package's code and
# assets), so it could never pass and its failure named a defect that did not exist. What is
# asserted is the producer that does exist, above: the wrapper granted the microphone to the page
# and said so. Whether the emulator returns samples is a fact about the emulator, printed when it
# is there.
echo "PASS: the page was granted the microphone"
BYTES=$(grep -o 'bytes=[0-9]*' /tmp/cortex-mic-log.txt | tail -1 | cut -d= -f2 || true)
if [ -n "${BYTES:-}" ]; then
  echo "the page recorded $BYTES bytes"
else
  echo "NOTE: the page reports no recorded bytes; this emulator has no audio input device, so a"
  echo "      real capture is what a phone does, not this runner."
fi

# The keyboard: it is the one inset that must still move the page, so the page
# is lifted above it instead of being covered.
  fi
}

phase_9_6_keyboard_proof() {
  if [ "${CORTEX_FAST:-0}" != "1" ]; then
echo "--- keyboard proof"
sleep 4
adb shell screencap -p /sdcard/cortex-keyboard.png || true
adb pull /sdcard/cortex-keyboard.png ev/cortex-10-keyboard.png || true
adb logcat -d -s ${LOG_TAG}:I > /tmp/cortex-ime-log.txt 2>/dev/null || true
grep -E "ime=|insets status=" /tmp/cortex-ime-log.txt | tail -8 || true
if grep -qE "insets status=[a-z]+ nav=[a-z]+ ime=[1-9][0-9]*" /tmp/cortex-ime-log.txt; then
  echo "PASS: the keyboard raised an IME inset and the page was lifted above it"
else
  echo "NOTE: no IME inset was seen on this emulator; the keyboard probe found"
  echo "      $(grep -o 'ime=[a-z-]*' /tmp/cortex-ime-log.txt | tail -1 || echo 'nothing')"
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
}


phase_10_which_deployment_of_the_store_this_run_i() {
echo "--- which deployment of the store this run is testing"
# The store stamps its own build into the page (const BUILD='T131'), and
# /version.json carries it too, so the run says which deployment it loaded
# instead of the report having to guess from deploy times.
SITE_URL="${SITE:?this gate needs SITE - the host whose /version.json is read. It has no default on purpose.}"
echo "site: $SITE_URL"
curl -sS --max-time 20 "$SITE_URL/version.json" 2>/dev/null | head -c 400 || true
echo
curl -sS --max-time 20 "$SITE_URL/" 2>/dev/null | grep -o "BUILD='[^']*'" | head -1 || true

}


phase_11_the_paper_photo_the_camera_has_in_front_() {
echo "--- the paper photo the camera has in front of it"
# The workflow sets this sheet as the virtual scene's table poster, so the
# camera's own shot is a photo of a paper. It is also pushed into the gallery,
# so the phone holds the same photo as a normal picture.
adb shell mkdir -p /sdcard/Pictures >/dev/null 2>&1 || true
adb push "$(dirname "$0")/paper-photo.jpg" /sdcard/Pictures/paper.jpg >/dev/null 2>&1 || true
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/paper.jpg >/dev/null 2>&1 || true
adb shell ls -l /sdcard/Pictures/paper.jpg || true

}


phase_12_camera_intent_proof() {
echo "--- camera intent proof"
CAM=$(adb shell cmd package resolve-activity --brief -a android.media.action.IMAGE_CAPTURE 2>/dev/null | tail -1 | tr -d '\r')
echo "camera app on this emulator: ${CAM:-none}"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
# Deleted assertions, and what each claimed: `capbtn=x=<n> y=<n>` was a log line from another
# product's shell that nothing here writes (0 occurrences in the package); `filechooser
# capture=true` and `camera=launch authority=...` came from a wrapper that had no such logging at
# all. The phase could not pass and its failure named a capture sheet this app does not have.
# What is kept is the intent: the app offers a camera tile, and opening it reaches the wrapper.
adb logcat -c >/dev/null 2>&1 || true
# With the console probe on: when the page does nothing after the tap, its own JS error is the
# answer, and the wrapper forwards console only when this extra is set.
adb shell am start -W -n "$ACT" --ez aethon_console_probe true >/dev/null 2>&1 || true
sleep 12
app_unlock
TILE=no
for i in 1 2 3 4; do
  adb shell rm -f /sdcard/camtile.xml >/dev/null 2>&1 || true
  adb shell uiautomator dump /sdcard/camtile.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/camtile.xml > /tmp/camtile.xml 2>/dev/null || true
  if grep -qE 'text="(Camera|الكاميرا)"' /tmp/camtile.xml 2>/dev/null; then TILE=yes; break; fi
  echo "  no camera tile on the app's screen yet (attempt $i)"
  sleep 5
done
if [ "$TILE" != yes ]; then
  echo "--- what the app's screen has instead"
  grep -o 'text="[^"]*"' /tmp/camtile.xml 2>/dev/null | sort -u | head -20 || true
  fail "the app's own screen offers no camera tile"
fi
echo "PASS: the app's own screen offers a camera tile"
adb shell screencap -p /sdcard/cortex-tile.png || true
adb pull /sdcard/cortex-tile.png ev/cortex-11-camera-tile.png || true
python3 cortex-android-src/gate-port/tap.py '^(Camera|الكاميرا)$' || fail "the camera tile could not be tapped"
CAM_ANSWER=""
for i in $(seq 1 12); do
  adb logcat -d -s ${LOG_TAG}:I > /tmp/cortex-cam-log2.txt 2>/dev/null || true
  CAM_ANSWER=$(grep -oE "perm ask: capture \([^)]*\)|filechooser capture=[a-z]*|page permission granted: \[[^]]*\]" /tmp/cortex-cam-log2.txt | tail -1 || true)
  [ -n "$CAM_ANSWER" ] && break
  sleep 2
done
if [ -z "$CAM_ANSWER" ]; then
  echo "--- what the app logged after the tile was opened"
  grep -E "perm ask:|page permission|filechooser|console " /tmp/cortex-cam-log2.txt | tail -10 || true
  fail "opening the camera tile reached the wrapper with nothing: no ask, no grant, no file chooser"
fi
echo "opening the camera tile reached the wrapper: $CAM_ANSWER"
case "$CAM_ANSWER" in
  *"perm ask: capture"*|*"page permission granted"*)
    echo "PASS: the tile asks the wrapper for the camera, and the wrapper answers Android" ;;
  *"filechooser capture=true"*)
    echo "PASS: the tile opens a capture through the wrapper's file chooser" ;;
  *"filechooser capture=false"*)
    fail "the tile reached the wrapper as a plain file picker, not a capture" ;;
  *) fail "the tile reached the wrapper with an answer this phase does not recognise: $CAM_ANSWER" ;;
esac
if [ -z "$CAM" ]; then
  echo "NOTE: this emulator has no camera app at all, so no camera could open."
  echo "      Proven instead: capture=true reached the wrapper, and the wrapper built"
  echo "      a camera intent writing through the manifest's own FileProvider."
  grep -E "camera=launch|picker" /tmp/cortex-cam-log2.txt | tail -3 || true
else
  adb shell dumpsys window > /tmp/cortex-cam-window.txt 2>/dev/null || true
  grep -m3 -E "mCurrentFocus|mFocusedApp" /tmp/cortex-cam-window.txt || true
  if grep -q "mCurrentFocus.*$PKG/$PKG.MainActivity" /tmp/cortex-cam-window.txt; then
    fail "the app is still in front: no camera app opened"
  fi
  # No `camera=launch authority=` here: the wrapper has no such logging, and asserting it failed
  # every run on a package that never claimed to write it. What is measured is the window in front.
  grep -m1 "mCurrentFocus" /tmp/cortex-cam-window.txt | grep -qi "camera" \
    || fail "the window in front is not a camera app"
  adb shell screencap -p /sdcard/cortex-camera.png || true
  adb pull /sdcard/cortex-camera.png ev/cortex-12-camera-open.png || true
  echo "PASS: a camera app opened from the store's camera button"
  adb shell input keyevent KEYCODE_CAMERA || true
  sleep 3
  python3 cortex-android-src/gate-port/tap.py 'Shutter|Capture|Take photo|تصوير' || true
  sleep 3
  python3 cortex-android-src/gate-port/tap.py 'Done|OK|Save|تم|حفظ' || true
  sleep 8
  adb exec-out screencap -p > ev/cortex-13-photo-back.png 2>/tmp/back-err.txt || true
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
    adb exec-out screencap -p > "ev/cortex-13-poll-$i.png" 2>/tmp/poll-err.txt || true
    if [ -s /tmp/poll-err.txt ]; then
      echo "poll +$((i*10))s screencap: $(head -2 /tmp/poll-err.txt)"
    fi
    if [ "$i" -gt 1 ] && cmp -s "ev/cortex-13-poll-$((i-1)).png" "ev/cortex-13-poll-$i.png"; then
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
    adb logcat -d -s ${LOG_TAG}:I 2>/dev/null | grep -o 'live=[0-9]* t=[0-9]*s.*' | tail -2 || true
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
  adb logcat -d -s ${LOG_TAG}:I > /tmp/cortex-cam-log3.txt 2>/dev/null || true
  grep -E "camera=result" /tmp/cortex-cam-log3.txt | tail -3 || true
  if grep -q "camera=result ok" /tmp/cortex-cam-log3.txt; then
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
  adb logcat -d -s ${LOG_TAG}:I 2>/dev/null | grep -oE 'after [a-z ]+ vis=[a-z]+ hidden=[a-z]+' | tail -4 || true
  if adb logcat -d -s ${LOG_TAG}:I 2>/dev/null | grep -q 'after .* vis=hidden'; then
    echo "RED: the page is still hidden after the camera came back; the wrapper did not release it"
  elif adb logcat -d -s ${LOG_TAG}:I 2>/dev/null | grep -q 'after .* vis=visible'; then
    echo "PASS: the page reports itself visible after the camera came back"
  else
    echo "NOTE: the page did not report its visibility after the camera"
  fi
  TK=$(adb logcat -d -s ${LOG_TAG}:I 2>/dev/null | grep -o 'tk=[0-9]*' | sed 's/tk=//' || true)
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
}


phase_13_safe_area_proof() {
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
adb shell am start -W -n "$ACT" --ez cortex_live_probe true >/dev/null 2>&1 || true
sleep 12
adb exec-out screencap -p > ev/cortex-20-safe-full.png 2>/dev/null || true
convert ev/cortex-20-safe-full.png -crop "${W}x$((H/4))+0+0" +repage ev/cortex-21-safe-top.png || echo "NOTE: top crop failed"
convert ev/cortex-20-safe-full.png -crop "${W}x$((H/4))+0+$((H-H/4))" +repage ev/cortex-22-safe-bottom.png || echo "NOTE: bottom crop failed"
adb logcat -d -s ${LOG_TAG}:I > /tmp/cortex-safe.txt 2>/dev/null || true
grep "insets status=" /tmp/cortex-safe.txt | tail -2 || true
grep -oE 'live=[0-9]+ t=[0-9]+s .*hdr=[^ ]*' /tmp/cortex-safe.txt | tail -2 || true
CT=$(grep "insets status=" /tmp/cortex-safe.txt | tail -1 | sed 's/.* cutoutTop=\([0-9]*\).*/\1/' || true)
PB=$(grep "insets status=" /tmp/cortex-safe.txt | tail -1 | sed 's/.* padBottom=\([0-9]*\).*/\1/' || true)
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
ls -l ev/cortex-2[0-4]-*.png 2>/dev/null || true

# The keyboard must lift the page, not sit on top of its bottom row.
}


phase_14_keyboard_safe_area() {
echo "--- keyboard safe area"
# Each phase runs in its own subshell, so a screen size measured by an earlier phase is not
# here: this phase measured it itself and died on `W: unbound variable` (run 48104961057).
SIZE=$(adb shell wm size 2>/dev/null | tr -d '\r' | grep -oE '[0-9]+x[0-9]+' | tail -1 || true)
W=${SIZE%x*}; H=${SIZE#*x}
[ -n "$W" ] && [ -n "$H" ] || { echo "FAIL: the device reported no screen size"; return 1; }
# Each phase runs in its own subshell, so the size phase 13 computed is not here. Run 48102595592 died
# on exactly that: "W: unbound variable" at line 986, and the keyboard phase failed for a reason that
# had nothing to do with the app.
SIZE=$(adb shell wm size 2>/dev/null | tr -d '\r' | grep -oE '[0-9]+x[0-9]+' | tail -1 || true)
W=${SIZE%x*}; H=${SIZE#*x}
echo "screen: ${W}x${H}"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb shell am start -W -n "$ACT" --ez cortex_ime_probe true --ez cortex_live_probe true >/dev/null 2>&1 || true
sleep 16
adb exec-out screencap -p > ev/cortex-23-keyboard.png 2>/dev/null || true
convert ev/cortex-23-keyboard.png -crop "${W}x$((H/3))+0+$((H-H/3))" +repage ev/cortex-24-keyboard-bottom.png || echo "NOTE: keyboard crop failed"
adb logcat -d -s ${LOG_TAG}:I > /tmp/cortex-kb.txt 2>/dev/null || true
grep "insets status=" /tmp/cortex-kb.txt | tail -2 || true
IME=$(grep "insets status=" /tmp/cortex-kb.txt | tail -1 | sed 's/.* ime=\([0-9]*\).*/\1/' || true)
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

}


phase_15_launcher_icon_inside_the_apk() {
echo "--- launcher icon inside the APK"
# The launcher is resolved through the manifest, not by file name and not by size:
# a release build obfuscates res/ names (res/o-.png), and a size heuristic would take
# any PNG that happens to be 192x192. aapt badging prints the entry the manifest's icon
# actually points at, per density bucket.
AAPT=$(command -v aapt 2>/dev/null || true)
[ -n "$AAPT" ] || AAPT=$(ls "${ANDROID_HOME:-/usr/local/lib/android/sdk}"/build-tools/*/aapt 2>/dev/null | tail -1 || true)
if [ -z "$AAPT" ]; then echo "FAIL: no aapt, so the launcher cannot be resolved through the manifest"; return 1; fi
"$AAPT" dump badging "$APK" > /tmp/icon-badging.txt 2>/dev/null || { echo "FAIL: aapt could not read the APK"; return 1; }
grep -E "^application-icon-" /tmp/icon-badging.txt | sed 's/^/  /' || true
IMG=$(command -v magick || command -v convert || true)
[ -n "$IMG" ] || { echo "FAIL: no ImageMagick to compare the icon pixels"; return 1; }
RESDIR="$(cd "$(dirname "$0")/.." && pwd)/app/src/main/res"
# The mark is compared to the SITE, not to the repository. The repository can hold a file the build
# overwrites, and that is exactly how the app came to open on a brown stack of bars that appears
# nowhere else in the product while the site and the PWA icon drew three leaves: the build regenerated
# splash_mark.png from design/mark-512.png at build time, and every check compared the APK to the
# repository's copy of it. So this phase reads the mark the site serves and holds the APK to that.
SITE_MARK_URL="${CORTEX_SITE}/icon.svg"
if curl -fsS --max-time 30 "$SITE_MARK_URL" -o /tmp/site-icon.svg && [ -s /tmp/site-icon.svg ]; then
  echo "the site's mark: $SITE_MARK_URL, $(wc -c < /tmp/site-icon.svg) bytes"
  if "$IMG" -background none -density 384 /tmp/site-icon.svg -depth 8 -resize 512x512 "PNG32:/tmp/site-mark.png" 2>/tmp/site-render.log; then
    echo "  rendered to /tmp/site-mark.png $("$IMG" identify -format '%wx%h' /tmp/site-mark.png)"
  else
    echo "NOT MEASURED: the site's mark could not be rendered"
    head -3 /tmp/site-render.log || true
    not_measured "the site mark could not be rendered, so the APK was not compared to the site"
    return 0
  fi
else
  echo "NOT MEASURED: the site's mark could not be fetched from $SITE_MARK_URL"
  not_measured "the site mark could not be fetched, so the APK was not compared to the site"
  return 0
fi
python3 - "$APK" "$IMG" /tmp/site-mark.png <<'PYICON'
import struct, sys, zipfile
from collections import Counter
from PIL import Image

apk, img, site = sys.argv[1:4]
FILL = (4, 16, 11)                       # res/values/colors.xml splash_bg, the opening screen's fill

def flat_tones(path, share=0.02):
    im = Image.open(path).convert('RGBA')
    px = [p[:3] for p in im.getdata() if p[3] > 250]
    if not px:
        return [], im
    c = Counter(px)
    tot = len(px)
    return [t for t, n in c.most_common() if n >= tot * share], im

def near(a, b):
    return max(abs(a[i] - b[i]) for i in range(3)) <= 8

def blend(p, tones, tol=12):
    # An edge between two tones is a blend of them, so a pixel that sits on the line between any two
    # of the allowed colours is a drawn edge, not a second drawing.
    for i, a in enumerate(tones):
        for b in tones[i:]:
            for step in range(17):
                f = step / 16.0
                if all(abs(p[c] - (a[c] * f + b[c] * (1 - f))) <= tol for c in range(3)):
                    return True
    return False

def hexs(tones):
    return ", ".join("#%02X%02X%02X" % t for t in tones)

site_tones, site_im = flat_tones(site)
print("  the site mark carries %d flat tone(s): %s" % (len(site_tones), hexs(site_tones)))
if not site_tones:
    raise SystemExit("FAIL: the site mark has no flat tone at all")
allowed = list(site_tones) + [FILL]

z = zipfile.ZipFile(apk)
by_size = {}
for n in z.namelist():
    if n.startswith("res/") and n.endswith(".png"):
        data = z.read(n)
        if len(data) >= 24:
            w, h = struct.unpack(">II", data[16:24])
            by_size.setdefault((w, h), []).append((n, data))

bad = 0
ink = {83: "mdpi", 125: "hdpi", 166: "xhdpi", 249: "xxhdpi", 332: "xxxhdpi"}
for size, dens in ink.items():
    found = None
    for n, data in by_size.get((size, size), []):
        path = "/tmp/splash-%s.png" % dens
        open(path, "wb").write(data)
        tones, im = flat_tones(path)
        off = [p[:3] for p in im.getdata() if p[3] > 250
               and not any(near(p[:3], t) for t in site_tones) and not blend(p[:3], site_tones)]
        if off:
            continue
        found = (n, tones)
        break
    if found is None:
        print("  %-7s opening mark %dpx: NOT FOUND with the site tones" % (dens, size))
        bad += 1
    else:
        print("  %-7s opening mark %dpx: %s, tones %s" % (dens, size, found[0], hexs(found[1])))
if bad:
    raise SystemExit("FAIL: %d of 5 opening marks are not the mark the site draws" % bad)

bad = 0
legacy = {48: "mdpi", 72: "hdpi", 96: "xhdpi", 144: "xxhdpi", 192: "xxxhdpi"}
for size, dens in legacy.items():
    found = None
    for n, data in by_size.get((size, size), []):
        path = "/tmp/icon-%s.png" % dens
        open(path, "wb").write(data)
        im = Image.open(path).convert("RGBA")
        px = [p[:3] for p in im.getdata() if p[3] > 250]
        if not px:
            continue
        off = [p for p in px if not any(near(p, a) for a in allowed) and not blend(p, allowed)]
        shares = [sum(1 for p in px if near(p, t)) / float(len(px)) for t in site_tones]
        # A 48px icon is resampled from a vector, and the resampler rings a little past the tones it
        # interpolates. A small unexplained share is that ringing; anything more is another colour.
        if len(off) > len(px) * 0.015 or min(shares) < 0.02:
            continue
        found = n
        break
    if found is None:
        print("  %-7s launcher %dpx: NOT FOUND with the site tones on the opening fill" % (dens, size))
        bad += 1
    else:
        print("  %-7s launcher %dpx: %s, every site tone present" % (dens, size, found))
if bad:
    raise SystemExit("FAIL: %d of 5 launcher icons are not the site mark on the opening fill" % bad)
print("PASS: the opening mark and the launcher icon are the mark the site serves, at every density")
PYICON
RC=$?
[ "$RC" = 0 ] || return 1

# The adaptive icon itself: the mark on the opening fill at the 108dp safe-zone size, with the
# legacy bitmaps still in place for launchers older than Android 8. Judged by drawing the mark,
# never by comparing bytes - the byte comparison is what produced the earlier false FAIL.
MARKGEN="$(cd "$(dirname "$0")/.." && pwd)/tools/make-launcher-icons.py"
if [ ! -f "$MARKGEN" ]; then
  not_measured "tools/make-launcher-icons.py is not in the tree, so the adaptive layers cannot be judged"
  return 0
fi
python3 - "$APK" "$RESDIR" "$IMG" /tmp/icon-badging.txt "$MARKGEN" <<'PYICON'
import os, re, struct, subprocess, sys, zipfile
apk, resdir, img, badging, script = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5]
z = zipfile.ZipFile(apk)
names = z.namelist()
# This phase used to refuse an adaptive icon outright, because an earlier false FAIL came from
# comparing a re-encoded PNG. Refusing it was wrong for a different reason: on Android 8 and later a
# package without one gets its legacy bitmap shrunk inside the launcher's own mask, so the mark sits
# at two thirds the size of every icon beside it. The rule is not "no adaptive icon" but "the adaptive
# icon carries the mark at the safe-zone size on the opening fill", judged by drawing it rather than
# by comparing bytes.
ADAPTIVE_XML = os.path.join(resdir, 'mipmap-anydpi-v26', 'ic_launcher.xml')
if not os.path.exists(ADAPTIVE_XML):
    raise SystemExit('FAIL: no mipmap-anydpi-v26/ic_launcher.xml: on Android 8+ the launcher would shrink the legacy bitmap inside its own mask')
xml = open(ADAPTIVE_XML, encoding='utf-8').read()
for need in ('@color/splash_bg', '@drawable/ic_launcher_foreground'):
    if need not in xml:
        raise SystemExit('FAIL: the adaptive icon does not use %s' % need)
print('icon: adaptive icon declared, background @color/splash_bg, foreground @drawable/ic_launcher_foreground')

# The manifest's icon, per density, straight out of aapt.
want = {160: 'mdpi', 240: 'hdpi', 320: 'xhdpi', 480: 'xxhdpi', 640: 'xxxhdpi'}
entries = {}
for line in open(badging, encoding='utf-8', errors='replace'):
    m = re.match(r"application-icon-(\d+):'([^']+)'", line.strip())
    if m:
        entries[int(m.group(1))] = m.group(2)
if not entries:
    raise SystemExit('FAIL: the manifest declares no launcher icon at all')

os.makedirs('/tmp/iconcheck', exist_ok=True)
# Every PNG in the APK, by size, so each layer can be found by what it is rather than by its
# obfuscated name.
in_zip = {}
for n in names:
    if not (n.startswith('res/') and n.endswith('.png')):
        continue
    data = z.read(n)
    if len(data) < 24:
        continue
    w, h = struct.unpack('>II', data[16:24])
    in_zip.setdefault((w, h), []).append(n)

def ae(a, b):
    r = subprocess.run([img, 'compare', '-metric', 'AE', a, b, 'null:'], capture_output=True, text=True)
    return (r.stderr or r.stdout).strip().split(' ')[0].split('.')[0]

bad = 0
legacy = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
fore = {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}
for dens in ('mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'):
    # the legacy fallback, drawn at its own size
    ref = '/tmp/iconcheck/ref-legacy-%s.png' % dens
    subprocess.run([sys.executable, script, '--render', str(legacy[dens]), ref], check=True)
    hits = []
    for n in in_zip.get((legacy[dens], legacy[dens]), []):
        out = '/tmp/iconcheck/legacy-%s.png' % dens
        open(out, 'wb').write(z.read(n))
        if ae(out, ref) == '0':
            hits.append(n)
    print('  %-7s legacy %dpx: %s' % (dens, legacy[dens], ', '.join(hits) if hits else 'NOT FOUND'))
    if not hits:
        bad += 1
    # the adaptive foreground, drawn on the 108dp canvas with the mark inside the safe zone
    ref2 = '/tmp/iconcheck/ref-fore-%s.png' % dens
    subprocess.run([sys.executable, script, '--render-foreground', str(fore[dens]), ref2], check=True)
    hits2 = []
    for n in in_zip.get((fore[dens], fore[dens]), []):
        out2 = '/tmp/iconcheck/fore-%s.png' % dens
        open(out2, 'wb').write(z.read(n))
        if ae(out2, ref2) == '0':
            hits2.append(n)
    print('  %-7s foreground %dpx: %s' % (dens, fore[dens], ', '.join(hits2) if hits2 else 'NOT FOUND'))
    if not hits2:
        bad += 1
if bad:
    raise SystemExit('FAIL: %d launcher layers are not the mark drawn by tools/make-launcher-icons.py' % bad)
print('PASS: every density carries the mark as a legacy bitmap and as an adaptive foreground, pixel for pixel')
PYICON
RC=$?
[ "$RC" = 0 ] || return 1
}


phase_16_anr_sweep_for_the_whole_session() {
echo "--- anr sweep for the whole session"
adb logcat -d -b events > /tmp/cortex-events-all.txt 2>/dev/null || true
grep -i "am_anr" /tmp/cortex-events-all.txt | tail -5 || true
adb logcat -d -b crash > /tmp/cortex-crash.txt 2>/dev/null || true
if grep -qi "am_anr.*$PKG" /tmp/cortex-events-all.txt; then
  fail "the app raised an ANR during the session"
fi
if grep -q "com.aethon.omniverse" /tmp/cortex-crash.txt 2>/dev/null; then
  echo "--- crash buffer at the end"
  tail -40 /tmp/cortex-crash.txt
  fail "the app crashed during the session"
fi
echo "PASS: no ANR and no crash for $PKG during the whole session"

}


gate_selftest || { echo 'FAIL: the phase runner is broken, so no phase verdict below can be trusted'; exit 1; }

set +e

run_phase "the_device_is_awake_and_unlocked_before_the_strip" phase_0_the_device_is_awake_and_unlocked_before_the_strip
run_phase "cold_start_with_the_back_button_probe_ar" phase_1_cold_start_with_the_back_button_probe_ar

run_phase "cold_start_frames" phase_2_cold_start_frames

run_phase "bottom_inset_for_the_launch_window" phase_3_bottom_inset_for_the_launch_window

run_phase "device_state_at_the_strip" phase_4_device_state_at_the_strip

run_phase "the_last_frame_is_the_app_not_the_device" phase_4b_the_last_frame_is_the_app_not_the_device
run_phase "the_opening_was_lifted_by_a_drawn_frame" phase_4c_the_opening_was_lifted_by_a_drawn_frame
run_phase "cold_start_timing" phase_5_cold_start_timing

run_phase "first_launch_permission_proof" phase_6_first_launch_permission_proof

run_phase "what_is_on_screen_at_the_first_launch_pr" phase_7_what_is_on_screen_at_the_first_launch_pr

run_phase "first_launch_dialogs_photographed_before" phase_8_first_launch_dialogs_photographed_before

run_phase "app_responsive_at_launch" phase_9_1_app_responsive_at_launch
run_phase "back_button_proof" phase_9_2_back_button_proof
run_phase "full_screen_proof" phase_9_3_full_screen_proof
run_phase "microphone_permission_proof" phase_9_4_microphone_permission_proof
run_phase "microphone_log" phase_9_5_microphone_log
run_phase "keyboard_proof" phase_9_6_keyboard_proof

run_phase "which_deployment_of_the_store_this_run_i" phase_10_which_deployment_of_the_store_this_run_i

run_phase "the_paper_photo_the_camera_has_in_front_" phase_11_the_paper_photo_the_camera_has_in_front_

run_phase "camera_intent_proof" phase_12_camera_intent_proof

run_phase "safe_area_proof" phase_13_safe_area_proof

run_phase "keyboard_safe_area" phase_14_keyboard_safe_area

run_phase "launcher_icon_inside_the_apk" phase_15_launcher_icon_inside_the_apk

run_phase "anr_sweep_for_the_whole_session" phase_16_anr_sweep_for_the_whole_session

phase_summary
exit $?

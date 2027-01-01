#!/usr/bin/env bash
# The three things the person does with the APK, measured on an emulator: install it and open it,
# open it again with no network at all, and play a recitation and hear the clock move.
#
# Every verdict is read from a line the app prints or from the device's own state, and every one
# says what it read. A check that cannot run says NOT MEASURED and the run fails, so a green run is
# a run that answered all three.
#
# What this cannot say: "installs and opens on the emulator" is not "works on his phone". An
# emulator has no vendor skin, no battery saver, no low-memory killer and no OEM WebView, and this
# script does not claim any of them.
set -uo pipefail
PKG=com.aethon.nur
ACT=$PKG/.MainActivity
TAG=NUR
LOG=/tmp/nur-device.log
mkdir -p ev
FAILS=0; UNMEASURED=0
fail() { echo "FAIL: $1"; FAILS=$((FAILS+1)); }
unmeasured() { echo "NOT MEASURED: $1"; UNMEASURED=$((UNMEASURED+1)); }
note() { echo "  $*"; }
shot() { adb exec-out screencap -p > "ev/$1.png" 2>/dev/null; note "shot ev/$1.png ($(stat -c%s "ev/$1.png" 2>/dev/null || echo 0) bytes)"; }

# The theme row lives in its own file so the row and its self-test cannot drift apart. A guard is
# proved by the cases it refuses, so the planted disagreements run before any device work: a row
# that cannot go red stops the run here rather than passing it later.
GATE_DIR=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=theme-row.sh
. "$GATE_DIR/theme-row.sh"
echo "=== the safe-area row's own self-test, on planted lines"
# The rule lives in tools/release/android_insets_assert.py and is shared with every other wrapper, so
# its planted cases run here too: the row that judges the app must be able to go red on the line Nur
# and Al-Mahdy actually shipped (statusTop=63, padTop=0) before any device work starts.
if python3 tools/release/android_insets_assert.py --self-test > /tmp/nur-insets-selftest.log 2>&1; then
  note "PASS: the safe-area rule reads the planted lines as it must, including the statusTop=63 padTop=0 line"
else
  fail "the safe-area rule's self-test did not hold (log /tmp/nur-insets-selftest.log), so its verdict on this device would not be trustworthy"
  sed 's/^/    /' /tmp/nur-insets-selftest.log | tail -20
fi

echo "=== the theme row's own self-test, on planted disagreements"
if bash "$GATE_DIR/theme-row-selftest.sh" > /tmp/nur-theme-selftest.log 2>&1; then
  note "PASS: the theme row refuses the planted disagreements and passes the agreeing cases, both directions"
else
  fail "the theme row's self-test did not hold (log /tmp/nur-theme-selftest.log), so its verdict on this device would not be trustworthy"
  sed 's/^/    /' /tmp/nur-theme-selftest.log | tail -20
fi

# A screenshot taken the instant the page reports itself shown is the splash, not the app: the
# wrapper keeps a cover over the WebView until the page commits and the page keeps its own mark up
# for another 780 ms, and on a cold start the content itself takes longer than either. This waits
# for a frame that is not the splash and that holds still, and says how long that took.
# The test is a byte comparison against the frame taken at the commit, not a judgement about what
# the screen looks like: two consecutive identical frames that differ from the splash frame.
# A FRAME IS THE APP'S ONLY WHEN THE APP IS THE WINDOW IN FRONT. Run 53181094214's settle row called the
# launcher's wallpaper "the home screen on the glass" because a stable frame four times the splash's size was
# the whole of its test, and the app was not on the display at that moment. Frame size is evidence of how much
# ink is on the glass, never of whose ink it is.
frame_is_app() {  # $1 = the focused-window line the device printed
  # the package as a whole component: com.aethon.nurbeta is another app, and a substring match says it is ours
  case "${1:-}" in
    *"$PKG/"*|*"$PKG "*) return 0 ;;
    *) return 1 ;;
  esac
}

settle_shot() { # $1 name, $2 timeout seconds -> writes elapsed ms since the call to /tmp/$name.ms
  # A byte difference is not content. Two frames of the same splash differ in the status bar's
  # clock and its anti-aliasing, which is enough to satisfy "the picture changed" and not nearly
  # enough to say the app is on screen: the first version of this row settled on the splash at
  # 9.4 s and called it the home screen. The splash is a flat field with one mark and comes to
  # about 20-28 KB; the home screen in this app measures about 379 KB. So the rule is a stable
  # frame whose size is at least four times the splash frame's, and both numbers are printed.
  local name="$1" limit="${2:-60}" base="" base_sz=0 prev="" cur="" cur_sz=0 t0 t1 waited=0 stable=0
  adb exec-out screencap -p > /tmp/splash-frame.png 2>/dev/null || true
  base=$(sha256sum /tmp/splash-frame.png 2>/dev/null | cut -d' ' -f1)
  base_sz=$(stat -c%s /tmp/splash-frame.png 2>/dev/null || echo 0)
  note "frame at the commit: ${base_sz} bytes, sha256 ${base:0:12}; a frame counts as the app only when it is stable and at least $(( base_sz * 4 )) bytes"
  # The duration this row prints comes from a monotonic clock; the loop is bounded by its own counter, so
  # a clock step cannot extend it, only corrupt the number it reports.
  t0=$(cut -d' ' -f1 /proc/uptime 2>/dev/null || echo "")
  while [ "$waited" -lt $(( limit * 1000 )) ]; do
    sleep 0.5; waited=$((waited+500))
    adb exec-out screencap -p > /tmp/frame.png 2>/dev/null || true
    cur=$(sha256sum /tmp/frame.png 2>/dev/null | cut -d' ' -f1)
    cur_sz=$(stat -c%s /tmp/frame.png 2>/dev/null || echo 0)
    if [ -n "$prev" ] && [ "$cur" = "$prev" ] && [ "$cur_sz" -ge $(( base_sz * 4 )) ]; then stable=1; break; fi
    prev="$cur"
  done
  t1=$(cut -d' ' -f1 /proc/uptime 2>/dev/null || echo "")
  local dur_ms
  dur_ms=$(awk -v a="${t0:-0}" -v b="${t1:-0}" 'BEGIN{printf "%d", (b-a)*1000}')
  FRONTNOW=$(adb shell dumpsys window 2>/dev/null | grep -m1 -E 'mCurrentFocus|mFocusedApp' | sed 's/^ *//')
  if [ "$stable" -eq 1 ] && ! frame_is_app "$FRONTNOW"; then
    # The frame is stable and large, and it is somebody else's screen.
    cp /tmp/frame.png "ev/$name.png" 2>/dev/null || true
    echo "none" > "/tmp/$name.ms"
    fail "a stable ${cur_sz}-byte frame was on the glass ${dur_ms}ms after the commit, but the window in front is '${FRONTNOW:-the device did not name it}' and not $PKG, so that frame is another screen and the home screen was not measured"
  elif [ "$stable" -eq 1 ]; then
    cp /tmp/frame.png "ev/$name.png" 2>/dev/null || true
    echo "$dur_ms" > "/tmp/$name.ms"
    note "PASS: the home screen is on the glass ${dur_ms}ms after the commit (${cur_sz} bytes against the splash's ${base_sz}, sha256 ${cur:0:12}; the window in front is ${FRONTNOW})"
  else
    cp /tmp/frame.png "ev/$name.png" 2>/dev/null || true
    echo "none" > "/tmp/$name.ms"
    fail "the screen was still the splash ${limit}s after the commit: the largest stable frame was ${cur_sz} bytes against the splash's ${base_sz}, so the home screen never appeared"
  fi
}

# The directory is an input, not a guess: falling back to the current directory would install
# whichever APK happened to be lying beside the script.
[ -n "${GITHUB_WORKSPACE:-}" ] || { echo "FAIL: GITHUB_WORKSPACE is not set, so there is no directory to look for the APK in"; exit 1; }
APK=$(find "$GITHUB_WORKSPACE" -maxdepth 1 -name '*.apk' | head -1)
[ -n "$APK" ] || { echo "FAIL: no APK to install in $GITHUB_WORKSPACE"; exit 1; }
note "apk: $(basename "$APK"), $(stat -c%s "$APK") bytes, sha256 $(sha256sum "$APK" | cut -d' ' -f1)"
adb wait-for-device
adb shell settings put global window_animation_scale 0 >/dev/null 2>&1 || true
# The theme is an input, not an assumption: a light-mode image is what the emulator boots, and the
# question "does the launch surface follow a dark phone" cannot be answered on a light one.
if [ -n "${NIGHT:-}" ]; then
  adb shell cmd uimode night "$NIGHT" >/dev/null 2>&1 || true
  sleep 2
  echo "=== night mode asked for: $NIGHT, device now says: $(adb shell cmd uimode night 2>/dev/null | tr -d '\r')"
fi

# ---- 1. cold install on a wiped image, then open -------------------------------------------
echo "=== 1. install and open on a fresh image"
adb uninstall "$PKG" >/dev/null 2>&1 || true
# An unreadable package list is not an empty one: adb failing used to make this read 0, and 0 is
# exactly the wiped state the check needs, so a device that could not answer would have looked
# freshly wiped. The read is asserted first and the count comes from what it returned.
PKGS=$(adb shell pm list packages 2>/dev/null | tr -d '\r')
[ -n "$PKGS" ] || { echo "FAIL: the device returned no package list, so whether the package was already installed is unknown and this check cannot run"; exit 1; }
BEFORE=$(printf '%s\n' "$PKGS" | grep -c "package:$PKG$")
note "the package is present before the install: $BEFORE (0 is the wiped state this check needs), read from $(printf '%s\n' "$PKGS" | grep -c .) package line(s) the device returned"
OUT=$(adb install -r -t "$APK" 2>&1 | tail -2)
echo "$OUT" | sed 's/^/  /'
case "$OUT" in
  *Success*) note "PASS: the APK installed on the first attempt" ;;
  *) fail "the APK did not install: $(printf '%s' "$OUT" | tr '\n' ' ')" ;;
esac
adb logcat -c >/dev/null 2>&1 || true
TAP=$(cut -d' ' -f1 /proc/uptime 2>/dev/null || echo "")
adb shell am start -n "$ACT" --ez aethon_console_probe true --ez nur_audio_probe true >/dev/null 2>&1 || true
# The frame at the commit is already the page: the cover is removed inside onPageCommitVisible, in
# the same callback that logs the line. So the native launch surface has to be photographed before
# that, and this is the only moment it is on the glass.
sleep 0.4
shot 00-cover-before-commit
# A mark that is drawn in its own background's colour, or not drawn at all, passes every check that
# only asks whether the element exists. This asks the pixels, and says which of the two happened.
mark_row() { # $1 shot name, $2 what it is
  if [ ! -s "ev/$1.png" ]; then
    unmeasured "no screenshot to read for $2, so whether its mark is visible was not measured"
    return
  fi
  OUT=$(python3 nur-android-gate/pxmark.py "ev/$1.png" 2>&1); RC=$?
  FRAME="ev/$1.png"
  note "$2: $(printf '%s' "$OUT" | head -1)"
  # ONE FRAME AT ONE INSTANT IS NOT A VERDICT ABOUT A SPLASH STILL BEING PAINTED. This row failed once on
  # run 53169526067 ("nothing is drawn in the middle at all") and passed on the run's own retry, which told
  # a reader nothing about which frame the verdict came from. The row now takes its own second frame, prints
  # both, and says which one it judged.
  if [ "$RC" = 3 ]; then
    note "$2: the first frame showed nothing in the middle, so a second frame was taken after 400ms"
    sleep 0.4
    shot "$1-b" >/dev/null 2>&1 || true
    if [ -s "ev/$1-b.png" ]; then
      OUT2=$(python3 nur-android-gate/pxmark.py "ev/$1-b.png" 2>&1); RC2=$?
      note "$2 (second frame): $(printf '%s' "$OUT2" | head -1)"
      OUT="$OUT2"; RC=$RC2; FRAME="ev/$1-b.png"
    else
      note "$2: the second frame could not be taken, so the verdict is the first frame's"
    fi
  fi
  case "$RC" in
    0) note "PASS: $2 shows a mark that is not its own field colour (judged on $FRAME)" ;;
    3) fail "$2 has nothing drawn in the middle (judged on $FRAME): $(printf '%s' "$OUT" | tail -1)" ;;
    1) fail "$2 draws its mark in the field's own colour (judged on $FRAME): $(printf '%s' "$OUT" | tail -1)" ;;
    *) unmeasured "$2 could not be read from the screenshot (judged on $FRAME): $(printf '%s' "$OUT" | tail -1)" ;;
  esac
}
mark_row 00-cover-before-commit "the launch cover"
SHOWN=''
for i in $(seq 1 80); do
  adb logcat -d -s ${TAG}:I > "$LOG" 2>/dev/null || true
  if grep -q 'page shown' "$LOG"; then SHOWN=1; break; fi
  sleep 0.5
done
COMMIT=$(cut -d' ' -f1 /proc/uptime 2>/dev/null || echo "")
grep -E 'loaded=|page shown|pagepaint' "$LOG" | tail -3 | sed 's/^/  /' || true
if [ -n "$SHOWN" ]; then
  note "PASS: the app opened and its page reported itself shown"
else
  fail "the app was started and its page never reported itself shown in 80 s"
fi
[ -s "$LOG" ] || { echo "FAIL: the app printed no log lines at all, so the origin check has nothing to read"; exit 1; }
OWN=$(grep -cE 'loaded=https://appassets\.androidplatform\.net/assets/www/index\.html|pagepaint ms=[0-9]+ url=https://appassets\.androidplatform\.net/assets/www/index\.html' "$LOG")
# no-fail: the count is printed beside the origin line and the row decides on OWN, the app-origin line count
REMOTE=$(grep -oE '(loaded|url)=https?://[^ ]+' "$LOG" | grep -v 'appassets\.androidplatform\.net' | sort -u || true)
REMOTE_N=$(printf '%s\n' "$REMOTE" | grep -c .)
note "origin check: $OWN app-origin line(s), $REMOTE_N other-origin load line(s)"
if [ "$OWN" -ge 1 ]; then
  note "PASS: the page came from the APK's own origin (appassets://assets/www/index.html), not from the network"
else
  fail "the page did not load from the APK's own origin: none of the app's load lines name appassets://assets/www/index.html"
fi
[ "$REMOTE_N" -gt 0 ] && { note "load lines naming another origin, printed and not failed by this check:"; printf '%s\n' "$REMOTE" | sed 's/^/    /'; }

# What the package says it is, read out of the bundle inside the APK and printed by the app at
# startup. The expected value comes from the build's pinned manifest, passed in - never from the
# package being judged.
STAMP=$(grep -oE 'apk build stamp=[^ ]+' "$LOG" 2>/dev/null | head -1 | sed 's/.*stamp=//')
note "the app says it is running: ${STAMP:-nothing}"
if [ -z "${WANT_STAMP:-}" ]; then
  unmeasured "no expected stamp was passed to this gate, so the app's own build stamp is unverified"
elif [ "$STAMP" = "$WANT_STAMP" ]; then
  note "PASS: the app reports build stamp $STAMP, the stamp this build pinned"
else
  fail "the app reports build stamp '${STAMP:-nothing}', this build pinned '$WANT_STAMP'"
fi
FRONT=$(adb shell dumpsys activity activities 2>/dev/null | grep -m1 -E 'mResumedActivity|topResumedActivity' | sed 's/^ *//')
if [ -z "$FRONT" ]; then
  fail "the device did not name the activity in front after launch, so whether the app is in front is unknown"
else
  note "in front: $FRONT"
  case "$FRONT" in
    *"$PKG"*) note "PASS: the app is the activity in front after launch" ;;
    *) fail "the app is not the resumed activity after launch: $FRONT" ;;
  esac
fi
shot 01-at-commit
mark_row 01-at-commit "the page's own splash"
settle_shot 01b-home-settled 60
SETTLE=$(cat /tmp/01b-home-settled.ms 2>/dev/null || echo none)
# The phone's own answer about its theme, read before the page's claim is judged, so the page is
# held to the phone and not to itself. The page printing system=dark is the page's view of the
# system, not the system: a page that reads the media query wrong agrees with itself every time.
DEVNIGHT=$(adb shell cmd uimode night 2>/dev/null | tr -d '\r')
UISET=$(adb shell settings get secure ui_night_mode 2>/dev/null | tr -d '\r')
# THE HOME IS NOT ALWAYS A LIST OF STORIES, SO "DID IT PAINT" IS NOT "HOW MANY CARDS". The ten
# directions each draw their own home and the default one draws six spheres and no story card at all, so
# this row failed 1.0.23 (run 53155802127) with "the page reported cards='0', so the home screen was
# empty when it painted" about a home that had painted. The page now reports both numbers - the story
# cards, which is what the hero's count is about, and the tiles it actually drew - and this row passes on
# either, saying which one it read. It still fails when both are zero, which is the case it exists for:
# a page that painted nothing. paint-row-test.sh plants all three.
# CLOSING FROM RECENTS IS A MEASUREMENT OR IT IS A FORMALITY. This row used to answer "unmeasured" whenever
# the swipe could not be proved, so it could never say the app failed to close - and on 53169526067 it said
# unmeasured about a device that plainly held the task. Two readers name the task now, and the verdict is
# one of three: closed (the task is named by neither dump after the swipes), not closed (it is still named,
# and that is a red), or no reader could name it at all (unmeasured). recents-row-test.sh plants all three.
recents_verdict() {  # <taskid> <still_total> <attempts> <reader>
  local taskid="${1:-}" still="${2:-}" tries="${3:-0}" from="${4:-}"
  if [ -z "$taskid" ]; then
    unmeasured "the device did not name the task in recents by either reader, so closing the app from recents could not be measured; nothing was put in its place"
    return 3
  fi
  if [ "${still:-unread}" = "unread" ]; then
    unmeasured "task $taskid was named by $from, but the dumps taken after the swipes could not be read, so whether it closed was not measured"
    return 3
  fi
  if [ "${still:-unread}" = "0" ]; then
    note "PASS: the app was closed from recents - task $taskid ($from) is named by neither dump after $tries attempt(s)"
    return 0
  fi
  fail "the app was not closed from recents: after $tries attempt(s) the device still names task $taskid ($still line(s), read from $from)"
  return 1
}

paint_verdict() {
  local line="$1" cards tiles
  cards=$(printf '%s' "$line" | grep -oE 'cards=[0-9]+' | cut -d= -f2)
  tiles=$(printf '%s' "$line" | grep -oE 'tiles=[0-9]+' | cut -d= -f2)
  if [ -n "${tiles:-}" ] && [ "$tiles" -gt 0 ] 2>/dev/null; then
    note "PASS: the page painted $tiles tile(s) on this home${cards:+, and $cards story card(s) beside them}"
    return 0
  fi
  if [ -n "${cards:-}" ] && [ "$cards" -gt 0 ] 2>/dev/null; then
    note "PASS: the page painted $cards story card(s) on the home screen (this build reports no tile count, or none was drawn)"
    return 0
  fi
  fail "the page reported cards='${cards:-nothing}' and tiles='${tiles:-nothing}', so the home screen was empty when it painted"
}

# The page's own account, which is stronger than any picture: how many cards it painted, and
# whether the theme it chose is the theme the system reports. A screenshot can show a dark screen;
# only this line says the page and the phone agree about why.
# The probe line arrives after the page paints, which is after the snapshot taken at launch, so a
# read of that snapshot reports the line absent while it sits in the log. Three runs on 10 Dec
# printed NOT MEASURED for a line that was already in the file they had saved: the instrument lost
# the value and then reported on its absence. Take a fresh capture, read the saved pid log too, and
# say which file the line came from.
adb logcat -d -s ${TAG}:I > /tmp/nur-probe-now.log 2>/dev/null || true
PAINTED=""; PAINTED_FROM=""
for f in "$LOG" /tmp/nur-pid.log /tmp/nur-probe-now.log; do
  L=$(grep -o 'probe home-painted .*' "$f" 2>/dev/null | tail -1)
  if [ -n "$L" ]; then PAINTED="$L"; PAINTED_FROM="$f"; fi
done
[ -n "$PAINTED_FROM" ] && note "the page's probe line was read from $PAINTED_FROM"
note "the page's own report: ${PAINTED:-nothing printed}"
if [ -z "$PAINTED" ]; then
  unmeasured "the page printed no home-painted line, so how many cards it painted and whether its theme matched the system was not measured"
else
  paint_verdict "$PAINTED"
  # The row itself: the media query the WebView answers, held to the phone. Not theme, which is a
  # consequence of two inputs, and never the page's own system= field, which is the page agreeing
  # with the page. theme-row.sh carries the logic and theme-row-selftest.sh proves it can go red.
  theme_row "$PAINTED" "$DEVNIGHT" "$UISET"
fi
PAINT=$(grep -oE 'pagepaint ms=[0-9]+' "$LOG" | tail -1 | sed 's/.*ms=//')
if [ -n "$SETTLE" ] && [ "$SETTLE" != "none" ]; then
  note "PASS: tap to the page's first frame $(awk -v a="${TAP:-0}" -v b="${COMMIT:-0}" 'BEGIN{printf "%d", (b-a)*1000}')ms (the app's own count from activity create: ${PAINT:-unread}ms), that frame is the page's splash, then $(( SETTLE ))ms more to the home screen, so the tap to a usable home screen was $(awk -v a="${TAP:-0}" -v b="${COMMIT:-0}" -v c="${SETTLE:-0}" 'BEGIN{printf "%d", (b-a)*1000 + c}')ms"
else
  note "tap to the page's first frame $(awk -v a="${TAP:-0}" -v b="${COMMIT:-0}" 'BEGIN{printf "%d", (b-a)*1000}')ms (the app's own count: ${PAINT:-unread}ms); the home screen time is the failure above"
fi

# ---- the page's own accessibility tree, taken while the page is on the glass -----------------
# Step 8 of the device workflow judges this dump and has answered COULD-NOT-RUN on every run so far,
# because no step ever wrote the file it asks for: an instrument pointed at a file nobody produces. It
# is written here, from the page as it stands after the home screen painted, and its size and node count
# are printed so a dump that came back empty is visible in the row and not only in the verdict.
# A WebView builds its page's nodes after the page paints, and only once the accessibility layer is on, so
# one dump taken at the instant the home screen lands can be empty for a reason that is not the app's. The
# accessibility layer is switched on, the dump is taken up to four times, and the fullest look is the one
# kept and judged - each look is printed, so a page that never exposes anything says so four times.
adb shell settings put secure accessibility_enabled 1 >/dev/null 2>&1 || true
adb shell settings put secure touch_exploration_enabled 1 >/dev/null 2>&1 || true
BEST_N=0; BEST_T=0; LOOKS=0
for _look in 1 2 3 4; do
  LOOKS=$_look
  # the dump's own error and the window in front, kept beside it: an empty tree has to be attributable
  adb shell uiautomator dump /sdcard/00-launch.xml > /tmp/00-launch.err 2>&1 || true
  adb pull /sdcard/00-launch.xml /tmp/00-launch.xml >/dev/null 2>&1 || true
  N=$(grep -o '<node' /tmp/00-launch.xml 2>/dev/null | wc -l)
  T=$(grep -o 'text="[^"]\+"' /tmp/00-launch.xml 2>/dev/null | wc -l)
  if [ "$N" -eq 0 ]; then
    note "look $_look: no node at all; uiautomator said: $(head -1 /tmp/00-launch.err 2>/dev/null | cut -c1-140); the window in front was: $(adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | sed 's/^ *//' | cut -c1-120)"
  else
    note "look $_look at the page's accessibility tree: $N node(s), $T carrying text"
  fi
  if [ "$N" -gt "$BEST_N" ]; then BEST_N=$N; BEST_T=$T; cp /tmp/00-launch.xml ev/00-launch.xml 2>/dev/null || true; fi
  [ "$N" -gt 5 ] && break
  sleep 2
done
note "the page's accessibility dump: ev/00-launch.xml, $(stat -c%s ev/00-launch.xml 2>/dev/null || echo missing) byte(s), the fullest of $LOOKS look(s): $BEST_N node(s), $BEST_T carrying text"

# ---- 1a. what the device says the theme is, before anything is blamed on a surface ----------
echo "=== 1a. the theme the device reports"
NIGHT=${DEVNIGHT:-$(adb shell cmd uimode night 2>/dev/null | tr -d '\r')}
UISET=${UISET:-$(adb shell settings get secure ui_night_mode 2>/dev/null | tr -d '\r')}
note "cmd uimode night: ${NIGHT:-the device did not answer}"
note "secure ui_night_mode: ${UISET:-the device did not answer}"
COVER_BG=$(grep -oE 'bg=#[0-9a-fA-F]+' "$LOG" 2>/dev/null | tail -1 | sed 's/bg=//')
note "the wrapper's own first frame painted on $COVER_BG (from the app's firstframe line)"
if [ -z "$NIGHT" ]; then
  unmeasured "the device did not report its night mode, so which colour the cover should have been is not established"
fi

# ---- 1b. no error or fatal line from our own process, from start to first screen -----------
echo "=== 1b. logcat from process start to the first screen, read for red"
# The buffer was cleared immediately before the launch, so everything in it is this process's life
# so far. The pid decides what "our own" means; a tag name can be copied by any library.
# THE PID IS ASKED FOR MORE THAN ONCE, AND BY MORE THAN ONE READER. Run 53170980446 failed this row on a
# device whose app was plainly running - the log above names its own pid - because one adb shell call came
# back empty and the row read that as "no process". A reader that answers is named in the row, so a green
# here says which one spoke.
PID=""; PID_FROM=""
for _p in 1 2 3; do
  PID=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r' | tr ' ' '\n' | grep -m1 -E '^[0-9]+$' || true)
  [ -n "$PID" ] && { PID_FROM="pidof, attempt $_p"; break; }
  sleep 1
done
if [ -z "$PID" ]; then
  PID=$(adb shell ps -A 2>/dev/null | tr -d '\r' | awk -v p="$PKG" '$NF==p{print $2; exit}')
  [ -n "$PID" ] && PID_FROM="ps -A"
fi
if [ -z "$PID" ]; then
  # The app's own log line carries the pid in logcat's pid column; $LOG holds only this app's tag.
  PID=$(grep -oE '^[0-9]{2}-[0-9]{2} [0-9:.]+ +[0-9]+' "$LOG" 2>/dev/null | tail -1 | awk '{print $3}')
  [ -n "$PID" ] && PID_FROM="the pid column of the app's own log line"
fi
if [ -z "$PID" ]; then
  fail "none of pidof (three tries), ps -A or the app's own log line named a pid for $PKG, so nothing could be attributed to our process and the red-line check did not run"
else
  note "our process: pid $PID (named by $PID_FROM)"
  adb logcat -d --pid="$PID" > /tmp/nur-pid.log 2>/dev/null || true
  LINES=$(grep -c . /tmp/nur-pid.log 2>/dev/null || echo 0)
  note "log lines from that pid since the launch: $LINES"
# no-fail: printed for the record; the row decides on LINES and refuses when the buffer was empty
  RED=$(grep -E '^[0-9]{2}-[0-9]{2} [0-9:.]+ +[0-9]+ +[0-9]+ [EF] ' /tmp/nur-pid.log 2>/dev/null || true)
# no-fail: printed as part of the red-line evidence; the row decides on LINES
  OWN_RED=$(printf '%s\n' "$RED" | grep -E ' [EF] (NUR|AndroidRuntime|ActivityManager) *:' | grep -v '^$' || true)
# no-fail: printed as part of the red-line evidence; the row decides on LINES
  OTHER_RED=$(printf '%s\n' "$RED" | grep -vE ' [EF] (NUR|AndroidRuntime|ActivityManager) *:' | grep -v '^$' || true)
  if [ "$LINES" -eq 0 ]; then
    unmeasured "the process printed nothing that logcat kept, so the absence of red is not a measurement"
  elif [ -n "$OWN_RED" ]; then
    fail "our own process logged error or fatal lines before the first screen:"
    printf '%s\n' "$OWN_RED" | head -20 | sed 's/^/    /'
  else
    note "PASS: no error or fatal line from our own tags (NUR, AndroidRuntime, ActivityManager) in $LINES line(s) of our process's log"
  fi
  if [ -n "$OTHER_RED" ]; then
    note "error or fatal lines from our process under other tags, printed and not failed by this check ($(printf '%s\n' "$OTHER_RED" | grep -c .) line(s)):"
    printf '%s\n' "$OTHER_RED" | head -15 | sed 's/^/    /'
  fi
  CRASH=$(adb logcat -d -b crash 2>/dev/null | grep -c "$PKG" || true)
  note "lines naming $PKG in the crash buffer: ${CRASH:-unread}"
  if [ -z "$CRASH" ]; then
    unmeasured "the crash buffer could not be read, so a native crash during startup was not ruled out"
  elif [ "$CRASH" -gt 0 ]; then
    fail "the crash buffer names $PKG $CRASH time(s) after the launch:"
    adb logcat -d -b crash 2>/dev/null | grep "$PKG" | head -10 | sed 's/^/    /'
  else
    note "PASS: the crash buffer does not name $PKG"
  fi
fi

# ---- 1c. the safe-area line: does the page clear the status bar and the nav strip --------------
echo "=== 1c. the safe-area line from one clean launch"
# The wrapper logs a safe-area line on every insets callback, so one launch can print several. The row
# judges the last one - the state the app settled in - and prints how many it saw, because a wrapper
# that logs two different paddings is a finding even when the last one is right. The rule itself is
# tools/release/android_insets_assert.py, shared with the other wrappers; Nur is dense (a mushaf page,
# 42 adhkar counters), and a page drawn under the status bar cuts the first line of a surah.
adb logcat -c >/dev/null 2>&1 || true
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb shell am start -n "$ACT" >/dev/null 2>&1 || true
sleep 9
adb logcat -d -s "$TAG" > ev/insets-raw.txt 2>/dev/null || true
NINS=$(grep -c "insets status=" ev/insets-raw.txt 2>/dev/null); NINS=${NINS:-0}
note "safe-area lines in one clean launch: $NINS"
grep "insets status=" ev/insets-raw.txt 2>/dev/null | tail -1 > ev/insets.txt || true
if [ ! -s ev/insets.txt ]; then
  unmeasured "the app logged no safe-area line in a clean launch, so whether the page clears the bars was not measured"
else
  adb shell wm density > ev/density.txt 2>&1 || true
  DPI=$(sed -n 's/.*[Pp]hysical density: *\([0-9]*\).*/\1/p' ev/density.txt | head -1)
  if [ -n "$DPI" ]; then
    python3 tools/release/android_insets_assert.py ev/insets.txt "$DPI" > /tmp/nur-insets.log 2>&1; IRC=$?
  else
    note "the device did not report a physical density, so the insets are read in px only"
    python3 tools/release/android_insets_assert.py ev/insets.txt > /tmp/nur-insets.log 2>&1; IRC=$?
  fi
  sed 's/^/    /' /tmp/nur-insets.log
  if [ "$IRC" -eq 0 ]; then
    note "PASS: the app pads the page clear of the bars it logs, and says which numbers it used"
  elif [ "$IRC" -eq 2 ]; then
    unmeasured "the safe-area row could not be judged (assert exit 2): the line was missing a field, or the launch printed none"
  else
    fail "the page does not clear the system bars (assert exit $IRC): the numbers are above"
  fi
fi

# ---- 2. airplane mode, then a cold start ---------------------------------------------------
echo "=== 2. no network at all, then a cold start"
adb shell svc wifi disable >/dev/null 2>&1 || true
adb shell svc data disable >/dev/null 2>&1 || true
adb shell settings put global airplane_mode_on 1 >/dev/null 2>&1 || true
adb shell am broadcast -a android.intent.action.AIRPLANE_MODE --ez state true >/dev/null 2>&1 || true
sleep 3
AIR=$(adb shell settings get global airplane_mode_on 2>/dev/null | tr -d '\r')
# no-fail: printed with a default that names itself; the row decides on AIR and refuses when the device did not report it
WIFI=$(adb shell dumpsys wifi 2>/dev/null | grep -m1 -oE 'Wi-Fi is [a-z]+' || true)
note "airplane_mode_on=${AIR:-the device did not say}; ${WIFI:-the device did not report the wifi state}"
if [ -z "$AIR" ]; then
  unmeasured "the device did not report airplane_mode_on at all, so whether the network was off is unknown and the offline cold start was not measured"
elif [ "$AIR" != "1" ]; then
  unmeasured "airplane mode did not take (airplane_mode_on=$AIR), so the offline cold start was not measured"
else
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  sleep 2
  adb logcat -c >/dev/null 2>&1 || true
  adb shell am start -n "$ACT" --ez aethon_console_probe true --ez nur_audio_probe true >/dev/null 2>&1 || true
  SHOWN2=''
  for i in $(seq 1 40); do
    adb logcat -d -s ${TAG}:I > "$LOG" 2>/dev/null || true
    if grep -q 'page shown' "$LOG"; then SHOWN2=1; break; fi
    sleep 2
  done
  grep -E 'loaded=|page shown|pagepaint|page build' "$LOG" | tail -4 | sed 's/^/  /' || true
  if [ -n "$SHOWN2" ]; then
    note "PASS: with no network the app cold-started and its page reported itself shown"
  else
    fail "with airplane mode on the app cold-started and its page never reported itself shown in 80 s"
  fi
  OWN2=$(grep -cE 'loaded=https://appassets\.androidplatform\.net/assets/www/index\.html|pagepaint ms=[0-9]+ url=https://appassets\.androidplatform\.net/assets/www/index\.html' "$LOG")
  if [ "$OWN2" -ge 1 ]; then
    note "PASS: offline, the page still came from the APK's own origin ($OWN2 line(s))"
  else
    fail "offline, no load line named the APK's own origin, so what served the page is not known"
  fi
  # The app prints what the page believes about its own cache. In the APK the page is served from
  # appassets://, so this line is the evidence for what a service worker does or does not do here.
# no-fail: printed as ${SW:-none printed}; the row that reads the cache is the page's own line, not this one
  SW=$(grep -o 'page build "[^"]*"' "$LOG" | tail -1 || true)
  note "the app's own line about the page's cache: ${SW:-none printed}"
  shot 02-airplane-cold-start
fi

# ---- 3. the recitation's clock against the wall clock --------------------------------------
echo "=== 3. the recitation plays and its position advances"
adb shell settings put global airplane_mode_on 0 >/dev/null 2>&1 || true
adb shell am broadcast -a android.intent.action.AIRPLANE_MODE --ez state false >/dev/null 2>&1 || true
adb shell svc wifi enable >/dev/null 2>&1 || true
# The probe reports four seconds after the page finishes loading, so the log has to be read after
# that and not once: this section used to grep a log written about two seconds after the page
# appeared, found no probe lines, and called the audio NOT MEASURED while the probe was still due to
# run. It waits for the t1 line now, and says so if it never comes.
for _i in $(seq 1 20); do
  adb logcat -d -s ${TAG}:I > "$LOG" 2>/dev/null || true
  if grep -q 'probe=audio t1=' "$LOG" 2>/dev/null; then break; fi
  sleep 2
done
# no-fail: printed as none when absent; the audio row refuses when either end of the window is missing
POS=$(grep -E 'probe=audio t0=|probe=audio t1=' "$LOG" 2>/dev/null | tail -2 || true)
T0L=$(printf '%s\n' "$POS" | grep 't0=' | tail -1)
T1L=$(printf '%s\n' "$POS" | grep 't1=' | tail -1)
note "t0 line: ${T0L:-none}"
note "t1 line: ${T1L:-none}"
if [ -z "$T0L" ] || [ -z "$T1L" ]; then
  unmeasured "the page reported no t0/t1 pair, so the position of the audio was not measured"
else
  T0=$(printf '%s' "$T0L" | sed -n 's/.*t0=\([0-9.]*\).*/\1/p')
  T1=$(printf '%s' "$T1L" | sed -n 's/.*t1=\([0-9.]*\).*/\1/p')
  TS0=$(printf '%s' "$T0L" | awk '{print $2}')
  TS1=$(printf '%s' "$T1L" | awk '{print $2}')
  MOVE=$(awk -v a="$T0" -v b="$T1" 'BEGIN{printf "%.0f", (b-a)*1000}')
  WALL=$(awk -v a="$TS0" -v b="$TS1" 'BEGIN{
      split(a,x,":"); split(b,y,":");
      a0=(x[1]*3600+x[2]*60+x[3])*1000; b0=(y[1]*3600+y[2]*60+y[3])*1000;
      printf "%.0f", b0-a0 }')
  MOVED=$(printf '%s' "$T1L" | grep -o 'moved=[a-z]*' | head -1)
  note "position moved ${MOVE}ms ($(printf '%s' "$T0")s at $TS0 to $(printf '%s' "$T1")s at $TS1) while ${WALL}ms of wall time passed; ${MOVED:-no moved= flag}"
  if [ "$WALL" -gt 0 ] && [ "$MOVE" -ge $(( (WALL + 1) / 2 )) ]; then
    note "PASS: the recitation's clock advanced with the wall clock (${MOVE}ms of position in ${WALL}ms of time)"
  else
    fail "the recitation's clock did not keep up with the wall clock: ${MOVE}ms of position in ${WALL}ms of time - a flat jump, not playback"
  fi
  grep -q 'probe=audio src=https://appassets\.androidplatform\.net/assets/www/audio/' "$LOG" \
    && note "PASS: the audio it played came from the APK's own origin" \
    || unmeasured "no probe line named the audio's source, so where it played from was not measured"
fi
shot 03-audio

# ---- 4. closed from recents, then opened again ---------------------------------------------
# The failure this replaces: he closed 1.0.2 from recents and it never came back. A force-stop is
# not that test - it kills the process and leaves the task - so this removes the task the way the
# recents screen does and then opens the app the way the launcher does.
echo "=== 4. closed from recents, then opened again"
SIZE=$(adb shell wm size 2>/dev/null | tr -d '\r' | sed -n 's/.*: *\([0-9]*\)x\([0-9]*\)/\1 \2/p')
W=$(printf '%s' "$SIZE" | cut -d' ' -f1); H=$(printf '%s' "$SIZE" | cut -d' ' -f2)
if [ -z "$W" ] || [ -z "$H" ]; then
  unmeasured "the device did not report its screen size ($SIZE), so the recents card could not be swiped and the reopen was not measured"
else
  # set -u: these were only ever set on the no-task-id path, which is the only path earlier runs took.
  GONE=""; WEAKER=""; TOTAL="unread"
  CX=$(( W / 2 ))
  # THE IDENTITY IS READ WHILE THE APP IS IN FRONT, AND BY BOTH DUMPS. Run 53170980446 read it after
  # KEYCODE_APP_SWITCH had put the overview on the glass, so the resumed record named the launcher; its
  # pattern also wanted five fields inside ActivityRecord{...} where this image prints three
  # (13cef10 u0 com.aethon.nur/.MainActivity). Both dumps are written into ev/ so a verdict can be re-read.
  adb shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
  sleep 2
  adb shell dumpsys activity recents > ev/recents-before.txt 2>/dev/null || true
  adb shell dumpsys activity activities > ev/activities-before.txt 2>/dev/null || true
  IDLINE=$(bash nur-android-gate/recents-id.sh id ev/recents-before.txt ev/activities-before.txt 2>/dev/null || true)
  TASKID=$(printf '%s' "$IDLINE" | cut -f1)
  TASKID_FROM=$(printf '%s' "$IDLINE" | cut -f2)
  ID_EVIDENCE=$(printf '%s' "$IDLINE" | cut -f3)
  [ -n "$ID_EVIDENCE" ] && note "the line the identity came from: $ID_EVIDENCE"
  note "the task in recents: ${TASKID:-the device did not name one}${TASKID:+ (named by $TASKID_FROM)}"
  # The same predicate that decides the close has to see the task before the swipe, or it is not an
  # instrument. This number is printed both ways round: it must be at least 1 before, and 0 after.
  BEFORE=""
  if [ -n "$TASKID" ]; then
    BEFORE=$(bash nur-android-gate/recents-id.sh hits "$TASKID" ev/recents-before.txt ev/activities-before.txt 2>/dev/null || echo unread)
    note "before the swipe the dumps name task $TASKID on ${BEFORE:-unread} line(s)"
  fi
  if [ -z "$TASKID" ]; then
    recents_verdict "" "" 0 ""
    WEAKER=1; GONE=1
    adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
    sleep 2
  elif [ "${BEFORE:-unread}" = "unread" ] || [ "${BEFORE:-unread}" = "0" ]; then
    unmeasured "the device named task $TASKID ($TASKID_FROM), but the count this row decides on found it on ${BEFORE:-unread} line(s) before any swipe, so the row cannot see the task it is judging and the close was not measured"
    WEAKER=1; GONE=1
    adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
    sleep 2
  fi
  FROM=$(( H * 55 / 100 )); TO=$(( H * 8 / 100 ))
  # THE OVERVIEW IS RE-OPENED BEFORE EVERY SWIPE, AND ITS OWN DUMP SAYS WHETHER IT IS THERE.
  # Run 53174515339 pressed the key once and swiped four times: the first swipe missed the card and went
  # home, so the next three were swipes on the launcher's home screen and the row read four failures where
  # one dismissal had been attempted. The overview is detected from its own accessibility dump - the
  # "Clear all" control is on it and on nothing else - and not from the resumed record, which stays the
  # app while the overview is drawn over it (run 53174515339 printed "the overview did not come up" about
  # a screenshot that plainly showed it).
  overview_up() {  # $1 = dump path; 0 when the overview is on the glass
    [ -s "${1:-}" ] || return 1
    grep -q 'Clear all' "$1" 2>/dev/null && return 0
    return 1
  }
  open_overview() {  # $1 = attempt number; prints what it saw, 0 when the overview answered
    # one assignment per line: under set -u, "local n=... d=...$n" reads n before it is set
    local n="${1:-1}"
    local d="ev/recents-ui-$n.xml"
    adb shell uiautomator dump /sdcard/recents.xml >/dev/null 2>&1 || true
    adb pull /sdcard/recents.xml "$d" >/dev/null 2>&1 || true
    if ! overview_up "$d"; then
      adb shell input keyevent KEYCODE_APP_SWITCH >/dev/null 2>&1 || true
      sleep 3
      adb shell uiautomator dump /sdcard/recents.xml >/dev/null 2>&1 || true
      adb pull /sdcard/recents.xml "$d" >/dev/null 2>&1 || true
    fi
    if ! overview_up "$d"; then
      # the gesture the launcher itself answers: up from the bottom edge and hold
      adb shell input swipe "$CX" "$(( H - 40 ))" "$CX" "$(( H / 2 ))" 600 >/dev/null 2>&1 || true
      sleep 3
      adb shell uiautomator dump /sdcard/recents.xml >/dev/null 2>&1 || true
      adb pull /sdcard/recents.xml "$d" >/dev/null 2>&1 || true
    fi
    note "overview look $n: $(grep -o '<node' "$d" 2>/dev/null | wc -l) node(s), $(grep -c 'Clear all' "$d" 2>/dev/null || echo 0) 'Clear all' control(s) in $d"
    overview_up "$d" && return 0
    return 1
  }
  OPENED=0
  if [ -z "$GONE" ]; then
    note "screen ${W}x${H}, swiping the card upward to y=$TO"
    for _try in 1 2 3 4; do
      [ -n "$GONE" ] && break
      if ! open_overview "$_try"; then
        note "swipe $_try: the overview was not on the glass, so nothing was swiped"
        continue
      fi
      OPENED=1
      [ "$_try" = "1" ] && shot 04-recents
      # WHERE THE CARD IS, FROM THE OVERVIEW'S OWN DUMP. A fixed fraction missed it on run 53176599302 and
      # the swipe went home, which closed the overview and made every later swipe a swipe on the launcher.
      CARD=$(python3 nur-android-gate/recents-card.py "ev/recents-ui-$_try.xml" "$W" "$H" 2>/dev/null || true)
      if [ -n "$CARD" ]; then
        X=$(printf '%s' "$CARD" | cut -d' ' -f1)
        CY=$(printf '%s' "$CARD" | cut -d' ' -f2)
        note "swipe $_try: the card's box in the overview dump is $(printf '%s' "$CARD" | cut -d' ' -f3-) wide/high, so the swipe starts at x=$X, y=$CY"
      else
        X=$(( W * 72 / 100 )); CY=$FROM
        note "swipe $_try: no card box in the overview dump, so the swipe starts at the fixed point x=$X, y=$CY"
      fi
      adb shell input swipe "$X" "$CY" "$X" "$TO" 250 >/dev/null 2>&1 || true
      sleep 2
      adb shell dumpsys activity recents > "ev/recents-after-$_try.txt" 2>/dev/null || true
      adb shell dumpsys activity activities > "ev/activities-after-$_try.txt" 2>/dev/null || true
      STILL=$(bash nur-android-gate/recents-id.sh hits "$TASKID" "ev/recents-after-$_try.txt" "ev/activities-after-$_try.txt" 2>/dev/null || echo unread)
      TOTAL="${STILL:-unread}"
      note "after swipe $_try: task $TASKID is named on $TOTAL line(s) across both dumps"
      if [ "$TOTAL" = "0" ]; then GONE=1; break; fi
    done
    if [ -z "$GONE" ] && [ "$OPENED" = "0" ]; then
      unmeasured "the overview could not be opened on this image (the key, then the launcher's own up-from-the-bottom gesture, and no 'Clear all' control in any dump), so closing the app from recents was not measured; what follows is a reopen after a force-stop"
      WEAKER=1; GONE=1
      adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
      sleep 2
    fi
  fi
  if [ -z "$GONE" ]; then
    # The swipe could not be proved, so the faithful test is not available. Killing the process is
    # the weaker thing and it is labelled as such rather than passed off as closing from recents.
    adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
    sleep 2
    if [ -n "$TASKID" ]; then
      adb shell dumpsys activity recents > ev/recents-after-forcestop.txt 2>/dev/null || true
      adb shell dumpsys activity activities > ev/activities-after-forcestop.txt 2>/dev/null || true
      AFTERSTOP=$(bash nur-android-gate/recents-id.sh hits "$TASKID" ev/recents-after-forcestop.txt ev/activities-after-forcestop.txt 2>/dev/null || echo unread)
      note "the recents swipe did not remove the task; the process was force-stopped instead, and after that the dumps name task $TASKID on ${AFTERSTOP:-unread} line(s)"
    else
      note "the recents swipe could not be measured (no task id); the process was force-stopped instead, and there is no task line count to report"
    fi
    WEAKER=1
  fi
  if [ -z "$GONE" ]; then
    recents_verdict "$TASKID" "${TOTAL:-unread}" "$_try" "$TASKID_FROM"
    # The process is killed so the rows after this one still run, and the record says the close was not the
    # one a person does.
    adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
    sleep 2
    WEAKER=1
    GONE=1
  else
    if [ -n "${WEAKER:-}" ]; then
      note "NOT MEASURED as a recents close: the process was killed with force-stop because the swipe could not be proved, so this row is a reopen after process death and not the thing he did"
    else
      note "PASS: the task is gone from recents, so what follows is a reopen and not a focus change"
    fi
    adb logcat -c >/dev/null 2>&1 || true
    TAP4=$(cut -d' ' -f1 /proc/uptime 2>/dev/null || echo "")
    # The launcher's own intent, the way a tap on the icon arrives, rather than am start -n.
    adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
    SHOWN4=''
    for i in $(seq 1 80); do
      adb logcat -d -s ${TAG}:I > /tmp/nur-reopen.log 2>/dev/null || true
      if grep -q 'page shown' /tmp/nur-reopen.log; then SHOWN4=1; break; fi
      sleep 0.5
    done
    COMMIT4=$(cut -d' ' -f1 /proc/uptime 2>/dev/null || echo "")
    grep -E 'loaded=|page shown|pagepaint|build stamp' /tmp/nur-reopen.log | tail -4 | sed 's/^/  /' || true
    if [ -n "$SHOWN4" ]; then
      note "PASS: after being closed from recents, the app opened again and its page reported itself shown"
    else
      fail "after being closed from recents the app did not come back: its page never reported itself shown in 80 s"
      note "the log from that attempt, printed for the failure:"
      grep -vE '^-----' /tmp/nur-reopen.log | tail -25 | sed 's/^/    /'
    fi
    FRONT4=$(adb shell dumpsys activity activities 2>/dev/null | grep -m1 -E 'mResumedActivity|topResumedActivity' | sed 's/^ *//')
    if [ -z "$FRONT4" ]; then
      fail "after the reopen the device did not name the activity in front, so whether the app came back is unknown"
    else
      note "in front after the reopen: $FRONT4"
      case "$FRONT4" in
        *"$PKG"*) note "PASS: the app is the activity in front after the reopen" ;;
        *) fail "after the reopen the app is not the resumed activity: $FRONT4" ;;
      esac
    fi
    shot 05-at-commit
    settle_shot 05b-reopened 60
    SETTLE4=$(cat /tmp/05b-reopened.ms 2>/dev/null || echo none)
    if [ -n "$SETTLE4" ] && [ "$SETTLE4" != "none" ]; then
      note "PASS: reopen tap to the page's first frame $(awk -v a="${TAP4:-0}" -v b="${COMMIT4:-0}" 'BEGIN{printf "%d", (b-a)*1000}')ms, then $(( SETTLE4 ))ms more to the home screen, so the tap to a usable home screen was $(awk -v a="${TAP4:-0}" -v b="${COMMIT4:-0}" -v c="${SETTLE4:-0}" 'BEGIN{printf "%d", (b-a)*1000 + c}')ms"
    else
      note "reopen tap to the page's first frame $(awk -v a="${TAP4:-0}" -v b="${COMMIT4:-0}" 'BEGIN{printf "%d", (b-a)*1000}')ms; the home screen time is the failure above"
    fi
  fi
fi

# ---- 5. the ten directions, chosen in Settings and drawn on the home -------------------------
# He asked for ten directions he switches between from Settings, in his own numbers. The walk is its own
# script so it can be run against a stub device and proved to pass and to fail without an emulator
# (nur-android-gate/directions-walk-test.sh); this row folds its answer into the gate's own counts.
echo "=== 5. the ten directions, from Settings to the home"
PKG="$PKG" EV=ev bash nur-android-gate/directions-walk.sh
WALK_RC=$?
case "$WALK_RC" in
  0) note "PASS: the directions walk answered every row it asked" ;;
  3) unmeasured "the directions walk could not measure the ten directions; its own rows above say where it stopped" ;;
  *) fail "the directions walk found a row that did not pass; its own rows above name which" ;;
esac

cp /tmp/nur-pid.log ev/startup-logcat.txt 2>/dev/null || true
cp /tmp/nur-reopen.log ev/reopen-logcat.txt 2>/dev/null || true
echo "=== summary: $FAILS failed, $UNMEASURED not measured"
if [ "$FAILS" -eq 0 ] && [ "$UNMEASURED" -eq 0 ]; then
  echo "what this proved: the APK installs and opens, opens with no network, and plays a recitation whose clock advances. What it did not prove: that any of it behaves the same on his phone - this is an emulator with no vendor skin, no battery saver and no OEM WebView."
else
  echo "what this proved: only the checks that printed PASS above. This run ended with $FAILS failed and $UNMEASURED not measured, and a check that did not report is not a pass. What it did not prove: that any of it behaves the same on his phone - this is an emulator with no vendor skin, no battery saver and no OEM WebView."
fi
[ "$FAILS" -eq 0 ] || exit 1
[ "$UNMEASURED" -eq 0 ] || { echo "the run did not answer every question it asked; the NOT MEASURED lines above say which"; exit 1; }
echo "PASS: every row answered on the emulator, including the reopen"

#!/usr/bin/env bash
# CORTEX fullscreen gate: both bars gone, swipe brings them back, and the composer still lifts above the
# keyboard at 360 wide.
#
# The complaint: the navigation bar was taking a strip off the bottom of every screen. Hiding only the status
# bar looks like fullscreen and is not. This gate asks the window manager, not the eye: the app's own window
# must own the whole display, and the status and navigation bars must report themselves invisible. The one
# thing the window manager cannot answer is the keyboard case, so that one is measured from the frame: with
# the keyboard up at 360, the composer has to be lit in the band just above the keyboard's own top edge.
set -uo pipefail
# adb before anything is read. Without it every read below answered an empty string, and the gate reported a
# window list, a frame and two bars it had never seen. tools/ci/require-binaries.sh is this repo's way of
# asserting a binary (it installs it when apt can, and names it when it cannot); the plain check covers a
# checkout where that script is not next to this one.
REQ=$(cd "$(dirname "$0")/../.." 2>/dev/null && pwd)/tools/ci/require-binaries.sh
[ -f "$REQ" ] && { bash "$REQ" adb >/dev/null 2>&1 || true; }
command -v adb >/dev/null 2>&1 || {
  echo "NOT MEASURED: adb is not on PATH, so no window, frame, bar or keyboard edge was read"
  echo "  Install the Android platform tools and run this again: nothing in this gate can be answered without them."
  exit 3
}
mkdir -p ev
APK=$(ls CORTEX-*Android-*.apk 2>/dev/null | head -1)
# Use both identities from the same APK, not a Java class constructed from its application id.
. "$(dirname "$0")/apk-component.sh" || exit 1
AAPT_PKG=$(cortex_find_aapt2) || { echo 'FAIL: aapt2 could not be found to read the APK launch identity'; exit 1; }
ACT=$(cortex_apk_component "$AAPT_PKG" "$APK") || { echo 'FAIL: the APK launch identity could not be read'; exit 1; }
PKG=${ACT%%/*}
printf '  the APK launcher is %s\n' "$ACT" | tee ev/apk-component.txt
FAILS=0
UNMEASURED=0
fail() { echo "FAIL: $1"; FAILS=$((FAILS+1)); }
unmeasured() { echo "NOT MEASURED: $1"; UNMEASURED=$((UNMEASURED+1)); }
note() { echo "  $*"; }
# A build that crashes and a guest that will not bring it forward look the same from the front and are not the
# same fact: the crash is the build's (exit 1), the guest refusing the front measured nothing (exit 78, NOT RUN).
crashed() { adb logcat -d 2>/dev/null | grep -A2 'FATAL EXCEPTION' | grep -q "$PKG"; }
shot() {
  local sz
  adb exec-out screencap -p > "ev/$1.png" 2>/dev/null
  sz=$(stat -c%s "ev/$1.png" 2>/dev/null || echo 0)
  echo "  shot ev/$1.png ($sz bytes)"
  if [ "$sz" -lt 1000 ]; then fail "the screencap for $1 came back empty ($sz bytes)"; fi
}
display_size() { adb shell wm size 2>/dev/null | tr -d '\r' | grep -oE '[0-9]+x[0-9]+' | tail -1; }
# The frame the app's own window occupies, as the window manager reports it.
app_frame() {
  adb shell dumpsys window windows 2>/dev/null | tr -d '\r' | awk -v pkg="$PKG" '
    /^  Window #[0-9]+ Window\{/ { inwin = ($0 ~ pkg) }
    inwin && /mFrame=|frame=\[/ { if (match($0, /\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]/)) { print substr($0, RSTART, RLENGTH); exit } }'
}
# isVisible for a named system bar window: prints true/false, or "absent".
bar_visible() { # $1 = StatusBar|NavigationBar -> true|false|absent|unread
  # Four answers, not two. dumpsys failing, adb dropping the connection, a device that lists no window
  # for the bar, and a bar that is genuinely not there all used to print nothing, and the caller's
  # ${v:-absent} turned every one of them into "no window" - the answer a fullscreen gate wants to hear.
  # A read that produced nothing is now `unread`, which the caller reports as unmeasured, and `absent`
  # means only what it says: dumpsys answered and no window for this bar was in it.
  # The stdout token stays one of the four the caller parses, and the reason goes to stderr: adb exiting
  # non-zero and adb answering with nothing are different faults with different fixes, and until this
  # kept stderr they were one string.
  local dump v rc err
  err=$(mktemp)
  dump=$(adb shell dumpsys window windows 2>"$err" | tr -d '\r')
  rc=${PIPESTATUS[0]}
  if [ "$rc" -ne 0 ]; then
    printf '  adb could not read the window list: exited %s: %s\n' "$rc" "$(head -1 "$err" 2>/dev/null || true)" >&2
    printf 'unread\n'; return 0
  fi
  [ -n "$dump" ] || {
    printf '  adb read the window list and the device returned nothing, so no bar was in it either way\n' >&2
    printf 'unread\n'; return 0
  }
  v=$(printf '%s\n' "$dump" | awk -v want="$1" '
    /^  Window #[0-9]+ Window\{/ { inwin = ($0 ~ want) }
    inwin && /isVisible=/ { for (i = 1; i <= NF; i++) if ($i ~ /^isVisible=/) { sub("isVisible=", "", $i); print $i; exit } }')
  [ -n "$v" ] && printf '%s\n' "$v" || printf 'absent\n'
}
ime_shown() { adb shell dumpsys input_method 2>/dev/null | tr -d '\r' | grep -m1 -o "mInputShown=[a-z]*" | cut -d= -f2; }
ime_top() { # top edge of the keyboard window, in device px, or empty
  # Every InputMethod window, not the first one. Measured 2026-12-15 (run 49486974790): the first match was a
  # window framed [0,0][360,800] - full screen - so this returned 0 and the composer row reported "the keyboard
  # starts at 0" with the composer at 57-105, a red on a frame where the field sits at the top and the keyboard
  # occupies the bottom third (ev/04-360-keyboard-up.png). The keyboard is the topmost InputMethod window that
  # starts below the top of the screen, so the largest such top edge is the one to compare against; when none
  # starts below the top, this prints nothing and the row says NOT MEASURED rather than inventing 0.
  #
  # TWO THINGS WERE STILL WRONG ON 2026-12-15. The header match was case-sensitive, so a window named after the
  # package (com.google.android.inputmethod.latin/...) never matched and only a window literally named
  # "InputMethod" did; and when nothing matched, the row gave up. It gave up twice on the same guest - runs
  # 49523486540 and 49532884432 - while the photograph in ev/04-360-keyboard-up.png showed the composer sitting
  # above the keyboard with nothing covered. The layout was right and the instrument was blind, and it threw its
  # evidence away both times. So: match without regard to case, fall back to the IME inset frame that API 30+
  # reports, and keep the dumps beside the screenshot every time this runs.
  local win
  mkdir -p ev 2>/dev/null
  win=$(adb shell dumpsys window windows 2>/dev/null | tr -d '\r')
  [ -n "$win" ] && printf '%s\n' "$win" > ev/window-windows-ime.txt 2>/dev/null
  TOP_FROM_WINDOWS=$(printf '%s\n' "$win" | awk '
    /^  Window #[0-9]+ Window\{/ { inwin = (tolower($0) ~ /inputmethod/) }
    inwin && /mFrame=|frame=\[/ { if (match($0, /\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]/)) {
      s = substr($0, RSTART + 1, RLENGTH - 2); split(s, a, "\\]\\["); split(a[1], tl, ",");
      if (tl[2] + 0 > best) best = tl[2] + 0 } }
    END { if (best > 0) print best }')
  if [ -n "${TOP_FROM_WINDOWS:-}" ]; then printf '%s\n' "$TOP_FROM_WINDOWS"; return 0; fi
  adb shell dumpsys window 2>/dev/null | tr -d '\r' \
    | awk 'tolower($0) ~ /insetssource/ && tolower($0) ~ /ime/' > ev/window-insets-ime.txt 2>/dev/null
  awk '
    { if (match($0, /\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]/)) {
        s = substr($0, RSTART + 1, RLENGTH - 2); split(s, a, "\\]\\["); split(a[1], tl, ",");
        if (tl[2] + 0 > best) best = tl[2] + 0 } }
    END { if (best > 0) print best }' ev/window-insets-ime.txt 2>/dev/null
}
# How much of a horizontal band of a raw screencap is lit. Raw frames need nothing but python3.
band_lit() { # $1 = raw frame, $2 = y0, $3 = y1
  python3 - "$1" "$2" "$3" <<'PY'
import struct, sys
path, y0, y1 = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
try:
    data = open(path, 'rb').read()
except OSError:
    print(0); raise SystemExit
if len(data) < 64:
    print(0); raise SystemExit
w, h, _ = struct.unpack('<III', data[:12])
body = data[12:]
if len(body) < w * h * 4:
    body = data[16:]
y0, y1 = max(0, y0), min(h, y1)
lit = tot = 0
for y in range(y0, y1, 2):
    row = y * w * 4
    for x in range(0, w, 6):
        i = row + x * 4
        if i + 3 > len(body):
            continue
        tot += 1
        if (body[i] + body[i + 1] + body[i + 2]) / 3 > 60:
            lit += 1
print(f"{100.0 * lit / tot:.1f}" if tot else 0)
PY
}
ui_dump() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml "ev/ui-$1.xml" >/dev/null 2>&1 || true; }
tap_by_text() {
  local f="$1"; shift
  python3 - "$f" "$@" <<'PY'
import re, sys
path, needles = sys.argv[1], [s.lower() for s in sys.argv[2:]]
try:
    xml = open(path, encoding='utf-8', errors='replace').read()
except OSError:
    sys.exit(2)
for node in re.findall(r'<node[^>]*>', xml):
    text = (re.search(r'text="([^"]*)"', node) or [None, ''])[1] or ''
    desc = (re.search(r'content-desc="([^"]*)"', node) or [None, ''])[1] or ''
    cls = (re.search(r'class="([^"]*)"', node) or [None, ''])[1] or ''
    hay = (text + ' ' + desc + ' ' + cls).lower()
    if any(n in hay for n in needles):
        b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
        if not b:
            continue
        x1, y1, x2, y2 = map(int, b.groups())
        if x2 - x1 < 4 or y2 - y1 < 4:
            continue
        print((x1 + x2) // 2, (y1 + y2) // 2, text or desc or cls)
        sys.exit(0)
sys.exit(1)
PY
}
# The device itself has to be awake and out of the way before anything is measured. Run 48012173656
# photographed the lock screen for both frames: the app was launched behind a keyguard that came back, and
# Android's "Viewing full screen" bubble was tapped at rather than prevented. This is the same recipe the
# Al-Mahdi gate has used on every run that worked, including the setting that stops the bubble appearing at
# all, plus an assertion that the keyguard is actually down.
device_ready() {
  adb shell svc power stayon true >/dev/null 2>&1 || true
  adb shell settings put system screen_off_timeout 1800000 >/dev/null 2>&1 || true
  adb shell settings put global stay_on_while_plugged_in 7 >/dev/null 2>&1 || true
    # The system cling ("Viewing full screen") is turned off by the shared setup, which fails if the
    # setting did not take. Inline `|| true` never did: a cling holding focus swallows the taps.
    ADB=adb
    export ADB
    bash "$(dirname "$0")/../../tools/release/gate/device-setup.sh" "$ADB" || { rc=$?; \
      if [ "$rc" = 3 ]; then echo "COULD-NOT-RUN: the device setup could not run, so nothing below this line was measured; the line above names why"; exit 3; fi; \
      echo "FAIL: the device setup did not complete, so nothing measured after it is a verdict about the app"; exit 1; }
    source "$(dirname "$0")/../../tools/release/gate/device-lib.sh"
    device_assert_no_cling || exit 1
  # API 34 does not unlock on the MENU key, and its keyguard reports isKeyguardShowing=false while the
  # display is still drawing the lock screen: runs 48012173656 and 48013268947 photographed "Swipe up to
  # unlock" with the app already focused. So the swipe is issued and the screen itself is asked, not the
  # window manager: a dump that still says "Swipe up to unlock" is a locked phone, whatever the flags say.
  local i swipe
  # Derived from the size the device reports; see kg-swipe.sh. A literal here is a gesture for one screen.
  . "$(dirname "${BASH_SOURCE[0]}")/kg-swipe.sh"
  swipe=$(adb shell wm size 2>/dev/null | tr -d '\r' | kg_swipe_from_size) || swipe=""
  [ -n "$swipe" ] && note "the unlock swipe is derived from the size the device reports: $swipe"
  local lockout
  lockout=$(adb shell locksettings set-disabled true 2>&1 | tr -d '\r' | head -1)
  note "locksettings set-disabled true: ${lockout:-no answer}"
  for i in 1 2 3 4 5; do
    adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
    adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
    adb shell input keyevent 82 >/dev/null 2>&1 || true
    [ -n "$swipe" ] && adb shell input swipe $swipe >/dev/null 2>&1 || true
    sleep 2
    ui_dump ready
    kg_record_state "$i" "${swipe:-none}"
    if grep -qiE 'swipe up to unlock|slide up to unlock' ev/ui-ready.xml 2>/dev/null; then
      note "the lock screen is still up (attempt $i), swiping again"
      continue
    fi
    note "the device is out of its lock screen after $i attempt(s)"
    return 0
  done
  fail "the lock screen was still up after five unlocks, so what this step exists to measure was not measured: the app coming up from an unlocked phone. Steps that run later measure their own subject, and this sentence is not a verdict on them"
}
clear_system_hint() {
  local i out
  for i in 1 2 3; do
    ui_dump hint
    if ! out=$(tap_by_text ev/ui-hint.xml "got it" "فهمت"); then return 0; fi
    set -- $out
    adb shell input tap "$1" "$2" >/dev/null 2>&1 || true
    note "cleared Android's own overlay ('$3')"
    sleep 1
  done
}
field_rect() { # $1 = dump; prints "top bottom" for the FOCUSED EditText, nothing if none is focused
  python3 - "$1" <<'PYINNER'
import re, sys
try:
    xml = open(sys.argv[1], encoding='utf-8', errors='replace').read()
except OSError:
    raise SystemExit
for node in re.findall(r'<node[^>]*>', xml):
    cls = (re.search(r'class="([^"]*)"', node) or [None, ''])[1] or ''
    if 'EditText' not in cls or 'focused="true"' not in node:
        continue
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not b:
        continue
    x1, y1, x2, y2 = map(int, b.groups())
    print(y1, y2)
    raise SystemExit
PYINNER
}

edittext_report() { # $1 = dump; one line per EditText: bounds and whether it is on the glass
  python3 - "$1" <<'PYINNER'
import re, sys
try:
    xml = open(sys.argv[1], encoding='utf-8', errors='replace').read()
except OSError:
    print('%s was not read, so it says nothing' % sys.argv[1])
    raise SystemExit
found = 0
for node in re.findall(r'<node[^>]*>', xml):
    cls = (re.search(r'class="([^"]*)"', node) or [None, ''])[1] or ''
    if 'EditText' not in cls:
        continue
    found += 1
    rid = (re.search(r'resource-id="([^"]*)"', node) or [None, ''])[1] or '(no id)'
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not b:
        print('%s: no bounds attribute' % rid)
        continue
    x1, y1, x2, y2 = map(int, b.groups())
    if x2 - x1 <= 0 or y2 - y1 <= 0:
        print('%s: present but not on the glass, bounds [%d,%d][%d,%d]' % (rid, x1, y1, x2, y2))
    else:
        print('%s: on the glass, bounds [%d,%d][%d,%d]' % (rid, x1, y1, x2, y2))
if not found:
    print('no EditText at all in this dump')
PYINNER
}

edittext_center() { # $1 = dump; prints "x y" for the largest visible EditText, nothing if there is none
  python3 - "$1" <<'PYINNER'
import re, sys
try:
    xml = open(sys.argv[1], encoding='utf-8', errors='replace').read()
except OSError:
    raise SystemExit
best = None
for node in re.findall(r'<node[^>]*>', xml):
    cls = (re.search(r'class="([^"]*)"', node) or [None, ''])[1] or ''
    if 'EditText' not in cls:
        continue
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not b:
        continue
    x1, y1, x2, y2 = map(int, b.groups())
    if x2 - x1 < 20 or y2 - y1 < 10:
        continue
    area = (x2 - x1) * (y2 - y1)
    # The composer sits at the bottom of the screen: run #9 tapped the highest-area EditText and hit a
    # field at y=82 near the top, which is not a composer and has no keyboard. Take the lowest one.
    if best is None or (y1 + y2) // 2 > best[0]:
        best = ((y1 + y2) // 2, (x1 + x2) // 2, (y1 + y2) // 2)
if best:
    print(best[1], best[2])
PYINNER
}
# A locked phone is not the app. Run #9's fullscreen frames are the device lock screen ("Swipe up to
# unlock", 08:20) while the log said the window owned the display and the bars were hidden - so those
# verdicts, and the swipe FAIL after them, were measurements of a phone. The app is asserted in front, and a
# phone that will not stay unlocked fails the run as a lock failure instead of inventing app defects.
app_in_front() {
  local i
  for i in 1 2 3; do
    ui_dump front
    if grep -qiE 'swipe up to unlock|slide up to unlock' ev/ui-front.xml 2>/dev/null; then
      note "the lock screen is up (attempt $i): unlocking and bringing the app back to the front"
      device_ready
      # The home-app chooser first, through the shared helper: CORTEX declares HOME (kiosk) and a fresh emulator
  # with no default home asks "Select a Home app" whenever something presses HOME. A dialog in front is not
  # the app, and the frame measurements below would be measuring Android's chooser.
  GATE_HOME_LIB="$(cd "$(dirname "$0")/../.." && pwd)/tools/android/gate-home.sh"
# A sourced file that is not there is a line that does nothing and a gate that continues without its guard -
# run 50336850578 did exactly that ("No such file or directory", "gate_home_settle: command not found") and then
# measured the chooser again. The path is resolved from this script's own location, and its absence is a FAIL.
[ -f "$GATE_HOME_LIB" ] || { echo "FAIL: the shared gate helper is not at $GATE_HOME_LIB, so the home-app chooser cannot be settled and nothing after this would be measuring the app"; exit 1; }
. "$GATE_HOME_LIB"
  gate_home_settle ev || exit 1
  adb shell am start -W -n "$ACT" >/dev/null 2>&1 || true
      sleep 3
      continue
    fi
    if grep -qi 'CORTEX' ev/ui-front.xml 2>/dev/null; then
      note "the app is in front: its own tree is on screen (ev/ui-front.xml)"
      return 0
    fi
    note "the tree in front is not the app yet (attempt $i)"
    sleep 3
  done
  return 1
}
launch_and_wait() {
  adb logcat -c
  adb shell am start -W -n "$ACT" --ez aethon_console_probe true >/dev/null 2>&1
  local i
  for i in $(seq 1 30); do
    if adb logcat -d 2>/dev/null | grep -q "console-gate probe"; then note "the page ran its own JS after $(( i * 2 ))s"; return 0; fi
    sleep 2
  done
  return 1
}

echo "=== the file"; ls -l "$APK" || { echo "FAIL: no CORTEX APK in the workspace"; exit 1; }; sha256sum "$APK"
adb uninstall "$PKG" >/dev/null 2>&1 || true
adb install -r "$APK" | tail -1
device_ready
DISP=$(display_size); echo "  display: $DISP"

echo "=== the app's window owns the display"
if ! launch_and_wait; then fail "the page never ran its own JS, so nothing here was measured against a live app"; fi
device_ready
clear_system_hint
if ! app_in_front; then
  if crashed; then
    fail "the app never held the front with the phone unlocked, and the log carries its crash, so this is the build"
  else
    # Contract 16 in words, gate-exit.sh's contract in code. The message is one of the three the gate answers
    # with; the exit stays 78 because that is this repository's sanctioned "the machine would not run the
    # measurement" code, and gate-exit.sh turns it into a FAILED step with a NOT RUN title (it was green until
    # run 51074039680 proved that a harness failure must not pass). Collapsing it to 1 would make a guest that
    # would not bring the app forward read as a product defect, which is the one thing this gate exists to
    # keep apart.
    unmeasured "the guest would not bring CORTEX to the front with the phone unlocked (three attempts), and no crash of $PKG is in the log, so nothing in the fullscreen phase is a measurement - the check did not run. Run it again."
    exit 78
  fi
fi
sleep 1; shot 01-fullscreen
FRAME=$(app_frame); echo "  app window frame: ${FRAME:-not found}"
# Contract 13's decision lives in fullscreen-verdict.py, beside its own fixture (fullscreen-verdict.test.sh).
# The three kinds of answer are kept apart on purpose: full is a note, a strip or a visible bar is a FAIL, and a
# bar the device could not report is unmeasured - a pass there would be the gate inventing a fullscreen.
FMSG=$(python3 "$(dirname "$0")/fullscreen-verdict.py" "$FRAME" "$DISP" "$(bar_visible StatusBar)" "$(bar_visible NavigationBar)"); FRC=$?
case "$FRC" in
  0) note "$FMSG" ;;
  1) fail "$FMSG" ;;
  *) unmeasured "$FMSG" ;;
esac

echo "=== a swipe from the bottom edge brings them back, and they go again"
adb exec-out screencap > ev/_before-swipe.raw 2>/dev/null
# Two gestures, because a person has two: a swipe up from the bottom edge (which should reveal the navigation
# bar) and a swipe down from the top edge (which should reveal the status bar). Each is polled for 2.5 s,
# because the bar is transient and a single late read can call a working gesture a failure. Run #9 saw the
# polled read stay false on the bottom gesture, and the frame change 17.6% - so both are measured and both are
# printed, and only then is a verdict taken.
W=$(display_size | cut -dx -f1); HH=$(display_size | cut -dx -f2)
SWIPE_BOTTOM=false; SWIPE_TOP=false
adb shell input swipe $(( W / 2 )) $(( HH - 4 )) $(( W / 2 )) $(( HH / 2 )) 400
shot 02-bars-transient
v=""
for i in $(seq 1 12); do
  one=$(bar_visible NavigationBar)
  # An empty read is its own arm: bar_visible prints 'unread' when it could not look, so printing
  # nothing at all is the function failing, and calling that 'absent' named the app's bar missing on
  # the strength of a read that never happened.
  case "$one" in
    true) v=true; break ;;
    false) [ -z "$v" ] && v=false ;;
    absent|unread) [ -z "$v" ] && v=absent ;;
    "") [ -z "$v" ] && v=unread ;;
  esac
  sleep 0.2
done
note "after a swipe up from the bottom edge the navigation bar's isVisible over 2.5 s: ${v:-not reported}"
[ "${v:-}" = true ] && SWIPE_BOTTOM=true
sleep 3
adb shell input swipe $(( W / 2 )) 4 $(( W / 2 )) $(( HH / 2 )) 400
sleep 1
v2=""
for i in $(seq 1 12); do
  one=$(bar_visible StatusBar)
  case "$one" in
    true) v2=true; break ;;
    false) [ -z "$v2" ] && v2=false ;;
    absent|unread) [ -z "$v2" ] && v2=absent ;;
    "") [ -z "$v2" ] && v2=unread ;;
  esac
  sleep 0.2
done
note "after a swipe down from the top edge the status bar's isVisible over 2.5 s: ${v2:-not reported}"
[ "${v2:-}" = true ] && SWIPE_TOP=true
[ "$SWIPE_BOTTOM" = true ] && v=true || v=false
# An empty v is the loop never producing a reading, which is the same verdict as 'absent' and says
# so without borrowing a word the device could have reported.
# Contract 14's decision lives in bar-swipe-verdict.py, beside its own fixture (bar-swipe-verdict.test.sh):
# came back, never came back, and never reported a window are three different answers and only the middle one
# is a defect.
BSMSG=$(python3 "$(dirname "$0")/bar-swipe-verdict.py" NavigationBar "$v"); BSRC=$?
case "$BSRC" in
  0) note "$BSMSG" ;;
  1) fail "$BSMSG" ;;
  *) unmeasured "$BSMSG" ;;
esac
sleep 4; shot 03-bars-gone-again
adb exec-out screencap > ev/_after-swipe.raw 2>/dev/null
D=$(python3 - <<'PY'
import sys
try:
    a = open('ev/_before-swipe.raw', 'rb').read()[12:]
    b = open('ev/_after-swipe.raw', 'rb').read()[12:]
except OSError:
    print(0); raise SystemExit
if not a or len(a) != len(b):
    print(0); raise SystemExit
step = 4 * 97
diff = tot = 0
for i in range(0, len(a) - 4, step):
    tot += 1
    if abs(a[i] - b[i]) > 8 or abs(a[i+1] - b[i+1]) > 8 or abs(a[i+2] - b[i+2]) > 8:
        diff += 1
print(f"{100.0 * diff / tot:.1f}" if tot else 0)
PY
)
note "the screen differs from the pre-swipe frame by ${D}% (a transient bar that came and went should leave it near zero)"

echo "=== 360 wide, keyboard up, composer above it"
# THE LOG WINDOW THAT COVERS THE RESIZE, kept whether or not anything goes wrong. Run 50453977806 had
# an ANR dialog at 360 and no log from this pass at all, so the row could say "not responding" and
# nothing about where: the perms pass's logcat ends before this line. The marker is written first so
# the window starts at the change itself, and the buffer is cleared so the window is this pass's.
adb logcat -c >/dev/null 2>&1 || true
adb shell log -t CORTEX360 "gate: the app is running; resizing to 360x800 at 160dpi now" >/dev/null 2>&1
adb shell wm size 360x800; adb shell wm density 160; sleep 3
DISP=$(display_size); echo "  display now $DISP at 160dpi"
adb shell am force-stop "$PKG"
device_ready
if launch_and_wait; then
  device_ready
  clear_system_hint
  if ! app_in_front; then
    fail "at 360 the phone would not stay unlocked with the app in front, so the keyboard case is not a measurement of CORTEX"
  fi
  ui_dump 360
  # THE DUMP AND THE PICTURE AT THE SAME INSTANT. 4b59484 taught this gate to print every EditText with its
  # bounds, and on run 51815388372 that printed "hs-input: present but not on the glass, bounds [0,0][0,0]" - the
  # right words, and still not enough to say why: the dump cannot tell a field the layout gave no room from a
  # whole home screen that is not on the glass at that moment. The pair can. If the search row's own buttons and
  # text are in the picture where the dump says nothing is, the tree is not the screen; if the picture shows no
  # search row either, the screen is in a state nobody has described yet. Both travel in the artifact from here.
  shot 03-360-dump
  # An ANR dialog is not an empty screen, and it is not the composer's absence either. Measured 2026-12-19
  # (run 50453977806): the dump at 360 held twelve nodes, every one of them package android, and their texts
  # were "CORTEX Full isn't responding", "Close app" and "Wait". The composer row then reported "no EditText
  # composer was in the accessibility tree at 360", which sends the next person to look at the composer while
  # the system was saying the app had stopped responding. That is a finding about the app at this size, and it
  # is reported as one.
  ANR360=no
  python3 cortex-android-src/gate/screen-state.py anr ev/ui-360.xml; ANRRC=$?
  # WHOSE ANR IS IT? The dump that produced this verdict held "CORTEX Full isn't responding", which is our
  # own app - but the same branch reads any "isn't responding" window, and on 2027-01-02 the LUCID control
  # gate read "Pixel Launcher isn't responding" as its own app failing 35 checks. Ask the shared owner check
  # before a foreign process becomes a finding about this build; a foreign dialog makes this pass unmeasured
  # rather than red, which is the honest reading and still not a pass.
  if [ "$ANRRC" = 0 ]; then
    ANR_TEXT=$(grep -o 'text="[^"]*"' ev/ui-360.xml 2>/dev/null | sed 's/^text="//; s/"$//' | tr '\n' '|')
    ANR_OWNER=$(bash gate-common/anr-owner.sh "$ANR_TEXT" "$PKG" "CORTEX")
    case "$ANR_OWNER" in
      foreign:*)
        note "the ANR dialog at 360 named ${ANR_OWNER#foreign:}, not $PKG - the image's own process - so this pass measured nothing and is reported as unmeasured rather than as the app failing"
        ANRRC=3
        ;;
    esac
  fi
  if [ "$ANRRC" = 3 ]; then
    unmeasured "the 360 dump could not be read, so whether the app was answering at this size was not measured"
  elif [ "$ANRRC" = 0 ]; then
    ANR360=yes
    fail "at 360x800 the system reported CORTEX as not responding ($(grep -o 'text="[^"]*"' ev/ui-360.xml | head -3 | tr '\n' ' ')), so the keyboard case is not a measurement of the composer: the app had stopped answering"
  fi
  # When the system says the app is not responding, the three things that name the blocking frame are
  # kept: this pass's logcat from the marker above, the activity manager's own ANR record, and the
  # thread dump from /data/anr. They are evidence for a person, not a verdict: the row above is the
  # verdict and it does not change.
  if [ "$ANR360" = yes ]; then
    adb logcat -d -v threadtime > ev/logcat-360.txt 2>/dev/null
    note "this pass's logcat from the resize marker: ev/logcat-360.txt ($(wc -l < ev/logcat-360.txt 2>/dev/null | tr -d ' ') lines)"
    adb shell dumpsys activity lastanr 2>/dev/null | tr -d '\r' > ev/lastanr-360.txt
    adb root >/dev/null 2>&1; sleep 3; adb wait-for-device 2>/dev/null
    ANRFILES=$(adb shell ls -t /data/anr/ 2>/dev/null | tr -d '\r' | grep -E '^anr_' | head -2)
    if [ -n "$ANRFILES" ]; then
      for f in $ANRFILES; do adb pull "/data/anr/$f" "ev/anr-360-$f" >/dev/null 2>&1 || true; done
      note "thread dump(s) kept from /data/anr: $(printf '%s' "$ANRFILES" | tr '\n' ' ')"
    else
      note "no /data/anr file was readable even as root, so the thread dump is not in this artifact"
    fi
  fi
  # The composer has to be an input, not a control that happens to be called "Messages": the previous
  # needle matched the launcher's Messages tile, tapped it, and failed the keyboard case on a tap that never
  # reached a text field. An EditText is the only thing a keyboard answers.
  xy=""
  # A FIELD SCROLLED OFF THE TOP IS NOT A FIELD THAT IS ABSENT. The dashboard's search field can be pushed out
  # of the viewport by a scroll, and a dump of that state reports it with zero bounds - which an earlier version
  # of this check read as "the app has no composer". So the page is put back at the top first and the dump is
  # taken there, and every EditText it holds is printed with its bounds whatever the outcome.
  if [ "$ANR360" = no ]; then
    adb shell input swipe 540 600 540 1600 300 >/dev/null 2>&1 || true
    sleep 1
    ui_dump 360
  fi
  [ "$ANR360" = no ] && xy=$(edittext_center ev/ui-360.xml)
  if [ "$ANR360" = no ]; then
    while IFS= read -r line; do note "EditText in ev/ui-360.xml: $line"; done < <(edittext_report ev/ui-360.xml)
  fi
  if [ "$ANR360" = no ] && [ -z "${xy:-}" ]; then
    # No input on the dashboard. Open the app that has one (Notes) through the app's own tree and look again.
    if tap_text ev/ui-360.xml "notes" "ملاحظات"; then
      sleep 2; ui_dump 360-notes; xy=$(edittext_center ev/ui-360-notes.xml)
      # THE DUMP THAT WAS WRITTEN IS THE ONE READ. This line used to dump ev/ui-360-notes.xml and then read
      # ev/ui-360.xml - the dashboard's own dump - so a field found here was a field on the dashboard, and the
      # note named a file whose content had never been looked at. Measured 2026-12-25, run 51815388372: the
      # failure sentence named ev/ui-360-notes.xml and no such file was in the run's artifact at all.
      if [ -n "${xy:-}" ]; then
        note "the composer is in the Notes app (ev/ui-360-notes.xml)"
      else
        while IFS= read -r line; do note "EditText in ev/ui-360-notes.xml: $line"; done < <(edittext_report ev/ui-360-notes.xml)
      fi
    fi
  fi
  if [ -n "${xy:-}" ]; then
    set -- $xy; note "tapping the composer EditText at $1,$2"; adb shell input tap "$1" "$2"; sleep 2
    if [ "$(ime_shown)" != "true" ]; then
      # One retry: a tap can land while the page is still settling, and a single missed tap is not a defect.
      note "no keyboard after the first tap, tapping the composer once more"
      adb shell input tap "$1" "$2"; sleep 3
    fi
    if [ "$(ime_shown)" = "true" ]; then
      note "the keyboard is up (mInputShown=true)"
      adb shell input text "gate%scheck"; sleep 3; shot 04-360-keyboard-up
      adb exec-out screencap > ev/_kb.raw 2>/dev/null
      TOP=$(ime_top); echo "  keyboard window top: ${TOP:-not reported}"
      if [ -n "${TOP:-}" ]; then
        # THE COMPOSER IS THE FIELD, NOT THE SPACE ABOVE THE KEYBOARD. This row used to sample a 150px band just
        # above the keyboard and require 3% of it lit, which assumes a bottom-anchored composer. Measured
        # 2026-12-15 on ev/04-360-keyboard-up.png: CORTEX's field is at the TOP of the panel with the text in it
        # and the keyboard is up along the bottom, so the band is the home screen's own lower area and reads 0%
        # lit while nothing is covered at all. A band can be satisfied by an empty area; a field's own rect
        # cannot. So the verdict is the focused EditText's bounds against the keyboard's top edge, and the band
        # stays as a note because it still says something about what is on the glass.
        LIT=$(band_lit ev/_kb.raw $(( TOP - 150 )) "$TOP")
        note "${LIT}% of the band just above the keyboard is lit (context only: an empty band is normal when the composer is not at the bottom)"
        ui_dump 360-kb
        FR=$(field_rect ev/ui-360-kb.xml)
        if [ -z "${FR:-}" ]; then
          unmeasured "no focused text field was found in ev/ui-360-kb.xml while the keyboard was up, so the composer's own rect was never compared with the keyboard"
        else
          set -- $FR
          # Contract 15's decision lives in composer-verdict.py, beside its own fixture
          # (composer-verdict.test.sh): above the keyboard passes, part of the composer under it is the defect,
          # and a keyboard whose top edge was never reported is unmeasured rather than a pass.
          CMSG=$(python3 "$(dirname "$0")/composer-verdict.py" "$1" "$2" "$TOP"); CRC=$?
          case "$CRC" in
            0) note "$CMSG" ;;
            1) fail "$CMSG" ;;
            *) unmeasured "$CMSG" ;;
          esac
        fi
      else
        unmeasured "the keyboard's top edge was not reported, so 'the composer is above the keyboard' was not measured; ev/04-360-keyboard-up.png is the photograph"
      fi
      adb shell input keyevent 4; sleep 1
      shot 05-360-keyboard-down
    else
      fail "tapping the composer did not raise the keyboard (mInputShown=$(ime_shown)), so the keyboard case was not measured"
    fi
  elif [ "$ANR360" = yes ]; then
    note "the composer was not looked for: the app was not responding, which is the finding above"
  else
    # A VERDICT CITES ONLY WHAT IT READ. The sentence below names each dump it actually opened, and says which
    # surface was never reached instead of naming a file that does not exist.
    READ=""
    for f in ev/ui-360.xml ev/ui-360-notes.xml; do [ -f "$f" ] && READ="$READ $f"; done
    unmeasured "no EditText composer that is on the glass was in the accessibility tree at 360 (read:${READ:- none}), and no dialog was on the glass either, so the keyboard case was not measured"
  fi
else
  fail "the page never ran its own JS at 360, so the keyboard case was not measured"
fi
# THE WINDOW THIS PASS ACTUALLY RAN IN, kept on a pass as well as on a failure. "No dialog" is a
# statement about a window of time, and until now a passing 360 row left no log to say which window it
# was: the marker above starts it at the resize, and this line ends it after the keyboard case. A
# failing run has already written its own copy at the dialog; this overwrites it with the longer one.
adb logcat -d -v threadtime > ev/logcat-360.txt 2>/dev/null
# The window's own first and last timestamps, so "it covers the resize" is checkable from the row and
# not only from the script's word: the buffer is cleared at the resize, so the first line is at it.
note "the logcat window from the resize marker to the end of the 360 case: ev/logcat-360.txt ($(wc -l < ev/logcat-360.txt 2>/dev/null | tr -d ' ') lines, $(sed -n '2p' ev/logcat-360.txt 2>/dev/null | cut -c1-18) to $(tail -1 ev/logcat-360.txt 2>/dev/null | cut -c1-18))"
adb shell wm size reset; adb shell wm density reset

echo "=== summary"
echo "  failures: $FAILS, not measured: $UNMEASURED, frames: $(ls ev/*.png 2>/dev/null | wc -l)"
# Contract 16: NOT MEASURED fails the run the same way FAIL does. The block lives in verdict-exit.sh, which
# carries its own fixture - these three lines were copied into each gate script and could not be run without a
# device, which is how a rule with two copies has no proof at all.
. "$(dirname "$0")/verdict-exit.sh"
verdict_exit

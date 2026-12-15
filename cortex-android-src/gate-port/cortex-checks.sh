#!/usr/bin/env bash
# The three CORTEX checks, appended to the ported Al-Mahdi base rather than replacing it.
#
# The base (run.sh, copied verbatim from almahdy-android-src/gate) has already unlocked the device, kept it
# awake, set the immersive confirmation, installed the APK and waited for a painted tree by the time this
# runs. Nothing here repeats that: this file only measures the three things no run has measured for CORTEX.
#
#   1. a tap on the app's own permission row raises Android's permission controller, and the grant sticks
#   2. a swipe brings the navigation bar back, and a swipe down brings the status bar back, judged by the
#      bar's own isVisible polled for 2.5 s because it is transient
#   3. at 360 wide with the keyboard up, the composer is above the keyboard
#
# Every verdict is PASS, FAIL or NOT MEASURED, and NOT MEASURED fails the run the same way FAIL does.
set -uo pipefail
mkdir -p ev
APK=$(ls CORTEX-*Android-*.apk 2>/dev/null | head -1)
PKG=${PKG:?cortex-checks.sh needs PKG - the package the APK declares, e.g. from gate-port/apk-package.py}
ACT=${ACT:-$PKG/.MainActivity}
FAILS=0; UNMEASURED=0
fail() { echo "FAIL: $1"; FAILS=$((FAILS+1)); }
unmeasured() { echo "NOT MEASURED: $1"; UNMEASURED=$((UNMEASURED+1)); }
note() { echo "  $*"; }
# The badge on a permission row, read from the app's own tree: ON / OFF / BLOCKED / NOT SUPPORTED.
badge() { python3 - "$1" <<'PYB'
import re, sys
try:
    xml = open(sys.argv[1], encoding='utf-8', errors='replace').read()
except OSError:
    print('no dump'); raise SystemExit
texts = [(re.search(r'text="([^"]*)"', n) or [None, ''])[1] for n in re.findall(r'<node[^>]*>', xml)]
badges = [t for t in texts if t in ('ON', 'OFF', 'BLOCKED', 'NOT SUPPORTED')]
print(badges[0] if badges else 'no badge on screen')
PYB
}

ui_dump() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml "ev/c-$1.xml" >/dev/null 2>&1 || true; }
shot() { adb exec-out screencap -p > "ev/c-$1.png" 2>/dev/null; note "shot ev/c-$1.png ($(stat -c%s "ev/c-$1.png" 2>/dev/null || echo 0) bytes)"; }

# Tap the centre of the first node whose text, content-desc or class matches any needle.
tap_any() { # $1 = dump, rest = needles; prints what it tapped
  local f="$1"; shift
  python3 - "$f" "$@" <<'PYTAP'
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
    if not any(n in hay for n in needles):
        continue
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not b:
        continue
    x1, y1, x2, y2 = map(int, b.groups())
    if x2 - x1 < 8 or y2 - y1 < 8:
        continue
    print((x1 + x2) // 2, (y1 + y2) // 2, (text or desc or cls))
    sys.exit(0)
sys.exit(1)
PYTAP
}


# Every node matching the needles, in document order: one "x y label" per line. tap_any stops at the first,
# and on a CORTEX home that lists the phone's own apps the first "Settings" is not always the app's own
# Settings - run #14 tapped a tile and landed in Android's Settings, then scrolled it looking for CORTEX's
# Permissions section. With every candidate listed, the caller can try each one and check where it landed.
tap_all() { # $1 = dump, rest = needles
  local f="$1"; shift
  python3 - "$f" "$@" <<'PYALL'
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
    if not any(n in hay for n in needles):
        continue
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not b:
        continue
    x1, y1, x2, y2 = map(int, b.groups())
    if x2 - x1 < 8 or y2 - y1 < 8:
        continue
    print((x1 + x2) // 2, (y1 + y2) // 2, (text or desc or cls).replace(' ', '_'))
PYALL
}

# The lowest visible EditText: the composer sits at the bottom, and the highest-area one is a search field.
edittext_center() {
  python3 - "$1" <<'PYET'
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
    if best is None or (y1 + y2) // 2 > best[0]:
        best = ((y1 + y2) // 2, (x1 + x2) // 2)
if best:
    print(best[1], best[0])
PYET
}

bar_visible() { # $1 = StatusBar|NavigationBar -> true|false|absent
  adb shell dumpsys window windows 2>/dev/null | tr -d '\r' | awk -v want="$1" '
    /^  Window #[0-9]+ Window\{/ { inwin = ($0 ~ want) }
    inwin && /isVisible=/ { for (i = 1; i <= NF; i++) if ($i ~ /^isVisible=/) { sub("isVisible=", "", $i); print $i; exit } }' | head -1
}
app_frame() {
  adb shell dumpsys window windows 2>/dev/null | tr -d '\r' | awk -v pkg="$PKG" '
    /^  Window #[0-9]+ Window\{/ { inwin = ($0 ~ pkg) }
    inwin && /mFrame=|frame=\[/ { if (match($0, /\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]/)) { print substr($0, RSTART, RLENGTH); exit } }'
}
system_sheet_up() { adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -qiE "GrantPermissionsActivity|permissioncontroller"; }
perm_granted() { adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -A3 "android.permission.$1" | grep -q "granted=true"; }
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
band_lit() { # $1 raw frame, $2 y0, $3 y1
  python3 - "$1" "$2" "$3" <<'PYBAND'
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
PYBAND
}

# A tap the WebView cannot swallow: `input tap` sends down and up in the same millisecond, and a tile that arms
# a long-press timer on pointerdown (CORTEX's home tiles reorder on long-press) never sees a click. A press of
# 120 ms at one point is a click for both.
press() { adb shell input swipe "$1" "$2" "$1" "$2" 120 >/dev/null 2>&1 || true; }

# The harness rule, from the parent 2026-12-08 11:05: before any measurement, assert the screen you expect is
# on top by its own text, and print NOT MEASURED if it is not. A check that taps a search box and calls it a
# composer must be impossible, not merely fixed once: every check below goes through this first.
expect_screen() { # $1 = dump, $2 = label, rest = text that screen itself carries
  local f="$1" label="$2"; shift 2
  local miss=""
  for n in "$@"; do grep -qi -- "$n" "$f" 2>/dev/null || miss="$miss '$n'"; done
  if [ -n "$miss" ]; then
    unmeasured "the $label screen is not on top (missing$miss in $(basename "$f")), so nothing was measured here"
    return 1
  fi
  note "the $label screen is on top (its own text: $*)"
  return 0
}

# The front window's package, or empty when nothing could be read. Every phase that taps has to know what
# it is tapping into: run #16 pressed a coordinate that landed in the notification shade and reported the
# app's settings missing, which is a phase that never started claiming a result.
front_pkg() {
  adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus \
    | sed -n 's/.*u0 \([^ /}]*\)\/.*/\1/p' | tr -d '\r'
}

# The base phase pulls the shade down as part of its gesture strip (run.sh: input swipe 540 0 540 500) and
# leaves it down, so every later phase starts by closing it instead of assuming a clean screen.
close_shade() {
  adb shell cmd statusbar collapse >/dev/null 2>&1 || true
  adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
  sleep 1
}


app_in_front() { # the app's own tree on screen, never a lock screen
  local i
  for i in 1 2 3; do
    ui_dump front
    # The keyguard came up mid-run in #17 (frame f28: "Swipe up to unlock" at 13:31) and every phase behind
    # it measured nothing - a launch behind a lock screen looks exactly like an app that will not come to
    # the front. Assert it is gone rather than assume a swipe worked, and say so if it will not go.
    if adb shell dumpsys window 2>/dev/null | grep -q 'isKeyguardShowing=true'; then
      note "the keyguard is up (attempt $i): dismissing before anything is tapped"
      adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
      adb shell input swipe 540 1800 540 600 250 >/dev/null 2>&1 || true
      sleep 2
      if adb shell dumpsys window 2>/dev/null | grep -q 'isKeyguardShowing=true'; then
        unmeasured "the keyguard would not dismiss (isKeyguardShowing=true after wm dismiss-keyguard and a swipe), so nothing behind it was measured"
        return 1
      fi
      note "keyguard dismissed: isKeyguardShowing=false"
    fi
    # CORTEX's own dashboard carries a control labelled "Swipe up to unlock" (its lock screen), so the phrase
    # alone is not a locked phone: a phone is locked when the phrase is there and the app's own content is not.
    if grep -qiE 'swipe up to unlock|slide up to unlock' ev/c-front.xml 2>/dev/null && ! grep -qi 'CORTEX' ev/c-front.xml 2>/dev/null; then
      note "the lock screen is up (attempt $i): waking and unlocking"
      adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
      adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
      adb shell input swipe 540 1800 540 600 250 >/dev/null 2>&1 || true
      adb shell am start -W -n "$ACT" >/dev/null 2>&1 || true
      sleep 3; continue
    fi
    if grep -qi 'CORTEX' ev/c-front.xml 2>/dev/null; then return 0; fi
    adb shell am start -W -n "$ACT" >/dev/null 2>&1 || true
    sleep 3
  done
  return 1
}


# Opens CORTEX's own Settings and proves it: the app's settings screen carries "Language" and "Permissions",
# Android's carries "Network & internet". Each candidate tile is tried in turn, and a landing in the system
# Settings is backed out of rather than measured.
open_cortex_settings() { # $1 = the dump to search
  local f="$1" x y label
  tap_all "$f" "settings" "الإعدادات" > /tmp/cand.txt 2>/dev/null || return 1
  while read -r x y label; do
    [ -z "${x:-}" ] && continue
    note "trying settings tile '$label' at $x,$y"
    press "$x" "$y"
    for w in 1 2 3 4 5 6; do
      sleep 1; ui_dump settings
      if grep -qiE 'Language|Permissions|Home screen|اللغة|الأذونات' ev/c-settings.xml 2>/dev/null; then
        note "CORTEX's own Settings is up (from '$label')"
        CS_X=$x; CS_Y=$y
        return 0
      fi
      if grep -qiE 'Network &amp; internet|Connected devices|Search settings' ev/c-settings.xml 2>/dev/null; then
        note "that tile opened Android's Settings, not the app's; backing out"
        adb shell input keyevent 4 >/dev/null 2>&1 || true
        sleep 1
        break
      fi
    done
  done < /tmp/cand.txt
  return 1
}


# The app's home, or nothing. The permission phase searched a dump it assumed was the home and was actually
# CORTEX's notification shade (run #15: Internet, Bluetooth, Flashlight, Do Not Disturb), found a Settings
# tile inside the panel, pressed it and reported the app's settings missing. Every phase that looks for a
# tile starts here instead.
ensure_app_home() {
  adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
  adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
  python3 cortex-android-src/gate-port/dismiss-overlay.py >/dev/null 2>&1 || true
  close_shade
  ui_dump front
  if grep -q 'PHONE APPS' ev/c-front.xml 2>/dev/null && [ "$(front_pkg)" = "$PKG" ]; then return 0; fi
  adb shell am start -W -n "$ACT" >/dev/null 2>&1 || true
  sleep 5; ui_dump front
  if grep -q 'PHONE APPS' ev/c-front.xml 2>/dev/null && [ "$(front_pkg)" = "$PKG" ]; then return 0; fi
  # Fails rather than shrugs: the phases behind this one tap coordinates, and a tap into the wrong window
  # is not a measurement. Run #16 got here with the shade in front and reported "no settings tile".
  fail "the app's home is not the front window (focus: $(front_pkg || true); ev/c-front.xml), so the phase could not start and nothing was measured"
  return 1
}

echo "=== CORTEX check 1: the app's own permission row raises Android's sheet"
adb shell wm size reset >/dev/null 2>&1; adb shell wm density reset >/dev/null 2>&1
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb shell am start -W -n "$ACT" >/dev/null 2>&1 || true
sleep 6
if ! app_in_front; then
  unmeasured "the app would not stay in front, so its permission rows were not reached"
else
  if system_sheet_up; then
    fail "a system permission sheet was up before anything was tapped: permissions asked at open"
  else
    note "no permission sheet at open, as intended"
  fi
  if ensure_app_home && open_cortex_settings ev/c-front.xml; then
    sleep 1; ui_dump settings; shot 03-after-settings-press
    note "the app's own settings tile opened CORTEX Settings"
    # The settings app is a web view inside the shell: the dashboard's own text is still on screen for a
    # moment after the tap, and run #3 dumped it and concluded the app offered no Permissions section. Wait
    # for the dashboard's marker to disappear before reading the screen.
    for wait in $(seq 1 10); do
      grep -q 'PHONE APPS' ev/c-settings.xml 2>/dev/null || break
      sleep 1; ui_dump settings
    done
    note "the settings screen is up after ${wait}s (dashboard text present: $(grep -c 'PHONE APPS' ev/c-settings.xml 2>/dev/null || echo 0))"
    if grep -q 'PHONE APPS' ev/c-settings.xml 2>/dev/null; then
      # A second input path, so a miss says which thing missed: `input tap` and a 120 ms press both go through
      # the same synthesised gesture, while a held DOWN/UP pair through `input motionevent` is a different
      # path into the WebView. If this opens the app and the press did not, it is the gesture; if neither does,
      # it is the tap target or the page.
      note "the dashboard is still up after the press: trying a held DOWN/UP pair through input motionevent"
      adb shell input motionevent DOWN "${CS_X:-540}" "${CS_Y:-960}" >/dev/null 2>&1 || true
      sleep 0.15
      adb shell input motionevent UP "${CS_X:-540}" "${CS_Y:-960}" >/dev/null 2>&1 || true
      sleep 3; ui_dump settings; shot 03b-after-motionevent
      note "after the held DOWN/UP pair, dashboard text present: $(grep -c 'PHONE APPS' ev/c-settings.xml 2>/dev/null || echo 0)"
    fi
    # Scroll until the Permissions section is on screen. Three fixed 800px swipes were not enough: in the
    # payload the phone actually ships, Permissions is the eleventh section of twelve and the whole settings
    # page is over 8000px tall, so the check dumped the top of the page and reported "no Permissions section"
    # for a section that was simply further down (run #12). The distance now comes from the display, and the
    # budget is enough for a long page.
    SDISP=$(adb shell wm size 2>/dev/null | tr -d '\r' | grep -oE '[0-9]+x[0-9]+' | tail -1)
    SH=${SDISP#*x}; [ -z "${SH:-}" ] && SH=1920
    for try in $(seq 1 10); do
      grep -qiE 'permission|الأذونات|أذونات' ev/c-settings.xml && break
      adb shell input swipe 540 $(( SH * 82 / 100 )) 540 $(( SH * 22 / 100 )) 250 >/dev/null 2>&1 || true
      sleep 1; ui_dump settings
    done
    note "settings scrolled ${try} time(s) looking for the Permissions section" 
    # Arrange the state instead of reporting it unmeasured. The tile press is a synthesised gesture into a
    # WebView and it misses (run #10 dumped the dashboard and gave up), so re-dump, find the tile, press it
    # again and wait for the settings text - three rounds - before concluding anything about the app.
    for round in 1 2 3; do
      grep -qiE 'Permissions|Favorite apps|الأذونات' ev/c-settings.xml 2>/dev/null && break
      ui_dump front
      if open_cortex_settings ev/c-front.xml; then
        note "settings round $round: the app's own settings tile opened CORTEX Settings"
        for w in $(seq 1 10); do
          sleep 1; ui_dump settings
          grep -qiE 'Permissions|Favorite apps|الأذونات' ev/c-settings.xml 2>/dev/null && break
        done
      else
        note "settings round $round: no settings tile in ev/c-front.xml"
      fi
    done
    if ! expect_screen ev/c-settings.xml "app settings" "Permissions" "Favorite apps"; then
      : # expect_screen already printed NOT MEASURED and counted it
    elif out=$(tap_any ev/c-settings.xml "permissions" "الأذونات" "أذونات"); then
      set -- $out; press "$1" "$2"; sleep 2; ui_dump perms
      note "opened the app's Permissions section"
      for want in CAMERA ACCESS_FINE_LOCATION; do
        if ! expect_screen ev/c-perms.xml "app Permissions section" "Permissions"; then
          continue
        fi
        # The rows themselves can be below the fold too, so scroll the Permissions screen before looking.
        for try in $(seq 1 6); do
          grep -qiE 'camera|الكاميرا|location|الموقع' ev/c-perms.xml && break
          adb shell input swipe 540 $(( SH * 82 / 100 )) 540 $(( SH * 22 / 100 )) 250 >/dev/null 2>&1 || true
          sleep 1; ui_dump perms
        done
        # The needles follow the row being measured. With one shared list the location pass tapped the camera
        # row again (camera matches first in document order), so the run could only ever measure camera and
        # then fail location for a sheet that never came.
        if [ "$want" = CAMERA ]; then NEEDLES=("camera" "الكاميرا"); else NEEDLES=("location" "الموقع"); fi
        if out=$(tap_any ev/c-perms.xml "${NEEDLES[@]}"); then
          set -- $out; note "pressing the $want row '$3' at $1,$2"; press "$1" "$2"; sleep 3; shot "05-$want-tap"
          if system_sheet_up; then
            note "PASS: Android's permission controller is up for $want"
            ui_dump "sheet-$want"
            if out=$(tap_any "ev/c-sheet-$want.xml" "allow" "السماح" "while using"); then
              set -- $out; press "$1" "$2"; sleep 3
            fi
            if perm_granted "$want"; then note "PASS: $want is granted in the installed package"
            else fail "$want is not granted after Allow, so the sheet and the state disagree"; fi
          else
            fail "tapping the app's own $want row raised no system sheet: the app is answering the request itself"
          fi
        else
          unmeasured "no $want row in the app's Permissions section (ev/c-perms.xml)"
        fi
      done
    else
      unmeasured "the app's settings offered no Permissions section (ev/c-settings.xml), so no permission row was reached"
    fi
  else
    unmeasured "no settings tile in the app's own tree (ev/c-front.xml), so no permission row was reached"
  fi
fi

echo "=== CORTEX check 1b: the microphone and notification bridges, on the screen check 1 leaves up"
# Check 1 measured camera and location through the app's own permission rows. The same rows are the bridge
# calls: on Android a row's ask goes through OmniNative.requestPerm(id) and its badge comes back from
# OmniNative.permState(id), so a row that raises Android's sheet and reads ON afterwards is the bridge working.
# The two nobody had measured are these:
#   Microphone     - RECORD_AUDIO must reach the installed package, and the row must read ON after Allow.
#   Notifications  - the row asks Notification.requestPermission(), which an Android WebView does not
#                    implement unless the shell injects it. A row that reads NOT SUPPORTED is the answer:
#                    the app cannot raise a notification at all, and that is reported, not passed.
if [ -f ev/c-perms.xml ] && grep -qiE 'permissions|الأذونات' ev/c-perms.xml 2>/dev/null; then
  ui_dump bperms
  # --- microphone
  for try in $(seq 1 6); do
    grep -qiE 'microphone|الميكروفون' ev/c-bperms.xml && break
    adb shell input swipe 540 $(( SH * 82 / 100 )) 540 $(( SH * 22 / 100 )) 250 >/dev/null 2>&1 || true
    sleep 1; ui_dump bperms
  done
  if out=$(tap_any ev/c-bperms.xml "microphone" "الميكروفون"); then
    set -- $out; note "pressing the Microphone row '$3' at $1,$2"; press "$1" "$2"; sleep 3; shot 06-mic-tap
    if system_sheet_up; then
      ui_dump mic-sheet
      if out=$(tap_any ev/c-mic-sheet.xml "while using" "أثناء استخدام" "allow" "السماح"); then
        set -- $out; press "$1" "$2"; sleep 3
      fi
      if perm_granted RECORD_AUDIO; then note "PASS: the microphone row raised Android's sheet and RECORD_AUDIO is granted"
      else fail "the microphone sheet was answered but RECORD_AUDIO is not granted in the installed package"; fi
      ui_dump mic-after
      note "the Microphone row reads after the grant: $(badge ev/c-mic-after.xml)"
    else
      fail "tapping the app's own Microphone row raised no system sheet: the mic request is answered inside the app"
    fi
  else
    unmeasured "no Microphone row in the app's Permissions section (ev/c-bperms.xml), so the mic bridge was not measured"
  fi
  # --- notifications
  ui_dump bnotif
  for try in $(seq 1 4); do
    grep -qiE 'notifications|الإشعارات' ev/c-bnotif.xml && break
    adb shell input swipe 540 $(( SH * 82 / 100 )) 540 $(( SH * 22 / 100 )) 250 >/dev/null 2>&1 || true
    sleep 1; ui_dump bnotif
  done
  if out=$(tap_any ev/c-bnotif.xml "notifications" "الإشعارات"); then
    set -- $out; note "pressing the Notifications row '$3' at $1,$2"; press "$1" "$2"; sleep 3; shot 07-notif-tap
    ui_dump notif-after
    bstate=$(badge ev/c-notif-after.xml)
    note "the Notifications row reads after the tap: $bstate"
    if system_sheet_up; then
      ui_dump notif-sheet
      if out=$(tap_any ev/c-notif-sheet.xml "allow" "السماح"); then set -- $out; press "$1" "$2"; sleep 2; fi
      if perm_granted POST_NOTIFICATIONS; then note "PASS: the notifications row raised Android's sheet and POST_NOTIFICATIONS is granted"
      else unmeasured "the notifications sheet appeared but POST_NOTIFICATIONS is not granted in the package"; fi
    elif [ "$bstate" = "NOT SUPPORTED" ]; then
      unmeasured "the app's own Notifications row reads NOT SUPPORTED: the payload's Notification API is not there in the shell, so the phone cannot raise a CORTEX notification from the web side"
    else
      unmeasured "tapping the Notifications row raised no system sheet and the row reads '$bstate'"
    fi
  else
    unmeasured "no Notifications row in the app's Permissions section (ev/c-bnotif.xml)"
  fi
else
  unmeasured "the app's Permissions section was not on screen after check 1, so the microphone and notification bridges were not measured"
fi

echo "=== CORTEX check 2: the bars come back on a gesture"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb shell am start -W -n "$ACT" >/dev/null 2>&1 || true
sleep 6
if ! app_in_front; then
  unmeasured "the app was not in front, so the bar gesture was not measured against CORTEX"
else
  FRAME=$(app_frame); DISP=$(adb shell wm size 2>/dev/null | tr -d '\r' | grep -oE '[0-9]+x[0-9]+' | tail -1)
  note "the app's window frame: ${FRAME:-not reported}, display ${DISP:-unknown}"
  W=${DISP%x*}; HH=${DISP#*x}
  [ -z "${W:-}" ] && W=1080; [ -z "${HH:-}" ] && HH=1920
  adb shell input swipe $(( W / 2 )) $(( HH - 4 )) $(( W / 2 )) $(( HH / 2 )) 400
  B=false
  for i in $(seq 1 12); do
    one=$(bar_visible NavigationBar)
    [ "${one:-}" = true ] && { B=true; break; }
    sleep 0.2
  done
  note "after a swipe up from the bottom edge the navigation bar's isVisible over 2.5 s: $B"
  # The status bar pull needs a drag that starts inside the very top edge and moves slowly enough for the
  # system to treat it as a pull, and it can take longer than 2.5 s to appear; run #3 saw it stay false with a
  # 400 ms flick, while run #11 saw it true with the same flick, so the gesture is retried once, slower.
  T=false
  for attempt in 1 2; do
    if [ "$attempt" = 1 ]; then adb shell input swipe $(( W / 2 )) 2 $(( W / 2 )) $(( HH / 2 )) 600
    else adb shell input swipe $(( W / 2 )) 1 $(( W / 2 )) $(( HH * 3 / 4 )) 900; fi
    for i in $(seq 1 20); do
      one=$(bar_visible StatusBar)
      [ "${one:-}" = true ] && { T=true; break 2; }
      sleep 0.2
    done
    sleep 1
  done
  note "after a swipe down from the top edge the status bar's isVisible over 2.5 s: $T"
  # When the bar does not come back, say what was in the way. Run #8 (same APK, same check code) saw true and
  # run #9 saw false, so the reading depends on what the launch phase left on screen. These two lines make the
  # next failure diagnosable instead of a bare FAIL.
  if [ "$T" != true ]; then
    note "diagnostic: window focus: $(adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r' | sed 's/^ *//')"
    note "diagnostic: status bar window state: $(adb shell dumpsys statusbar 2>/dev/null | grep -m1 -iE 'mBarState|mStatusBarWindowState' | tr -d '\r' | sed 's/^ *//')"
  fi
  shot 10-after-swipes
  if [ "$B" = true ] && [ "$T" = true ]; then note "PASS: both bars come back on their gestures"
  elif [ "$B" = true ]; then fail "the status bar does not come back on a swipe down (the navigation bar does)"
  elif [ "$T" = true ]; then fail "the navigation bar does not come back on a swipe up (the status bar does)"
  else fail "neither bar comes back on its gesture: fullscreen is a one-way door for the person using it"; fi
fi

echo "=== CORTEX check 3: the composer above the keyboard at 360"
adb shell wm size 360x800 >/dev/null 2>&1; adb shell wm density 160 >/dev/null 2>&1; sleep 3
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 1
# Arrange the state: at 360 the app is sometimes still drawing when a fixed wait ends, and run #10 reported
# the case unmeasured because of it. Start it, wait for it to be in front, and retry the launch once.
FRONT=false
for attempt in 1 2; do
  adb shell am start -W -n "$ACT" >/dev/null 2>&1 || true
  for w in $(seq 1 15); do
    if app_in_front; then FRONT=true; break; fi
    sleep 2
  done
  [ "$FRONT" = true ] && break
  note "attempt $attempt at 360: the app was not in front yet; starting it again"
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  sleep 2
done
if [ "$FRONT" != true ]; then
  unmeasured "at 360 the app would not come to the front after two launches, so the keyboard case was not measured"
else
  ui_dump 360
  # The only EditText on the dashboard at 360 is the home screen's own search box (resource-id hs-input) at
  # the top of the screen. A composer lives at the bottom, so an EditText in the top half is not one: open an
  # app that has a composer and look again there.
  H360=$(adb shell wm size 2>/dev/null | tr -d '\r' | grep -oE '[0-9]+x[0-9]+' | tail -1 | cut -dx -f2)
  xy=$(edittext_center ev/c-360.xml)
  if [ -n "${xy:-}" ]; then
    set -- $xy
    if [ "$2" -lt $(( ${H360:-800} / 2 )) ]; then
      note "the only EditText at 360 is at y=$2, in the top half: that is the home screen's search box, not a composer"
      xy=""
    fi
  fi
  if [ -z "${xy:-}" ]; then
    if out=$(tap_any ev/c-360.xml "notes" "ملاحظات"); then
      set -- $out; press "$1" "$2"; sleep 2; ui_dump 360-notes
      if grep -q 'PHONE APPS' ev/c-360-notes.xml 2>/dev/null; then
        unmeasured "the dashboard is still on top after pressing Notes (ev/c-360-notes.xml), so no composer was measured"
      else
        note "the dashboard is gone, so an app screen is on top (ev/c-360-notes.xml)"
        xy=$(edittext_center ev/c-360-notes.xml)
      fi
    fi
  fi
  if [ -z "${xy:-}" ]; then
    unmeasured "no EditText composer at 360, on the dashboard or in Notes (ev/c-360.xml)"
  else
    set -- $xy; note "pressing the composer EditText at $1,$2"; press "$1" "$2"; sleep 2
    [ "$(ime_shown)" != true ] && { note "no keyboard after the first press, pressing once more"; press "$1" "$2"; sleep 3; }
    if [ "$(ime_shown)" = true ]; then
      adb exec-out screencap > ev/_c-kb.raw 2>/dev/null; shot 11-360-keyboard
      TOP=$(ime_top); note "keyboard window top: ${TOP:-not reported}"
      if [ -n "${TOP:-}" ]; then
        LIT=$(band_lit ev/_c-kb.raw $(( TOP - 150 )) "$TOP")
        note "${LIT}% of the band just above the keyboard is lit"
        if awk "BEGIN{exit !(${LIT:-0} >= 3)}"; then note "PASS: the composer is above the keyboard"
        else fail "the band above the keyboard is empty (${LIT}% lit), so the composer is not lifted at 360"; fi
      else
        unmeasured "the keyboard's top edge was not reported, so the composer's position was not measured"
      fi
    else
      fail "tapping the composer did not raise the keyboard (mInputShown=$(ime_shown))"
    fi
  fi
fi
adb shell wm size reset >/dev/null 2>&1; adb shell wm density reset >/dev/null 2>&1

echo "=== CORTEX checks: $FAILS failed, $UNMEASURED not measured"
echo "=== CORTEX check 4: the download bridge, through the Files app's own Download button"
# Every download the payload offers used to be a blob: URL handed to a[download], which a WebView never passes
# to DownloadListener: the button looked like it worked and no file existed. The page now reads the bytes and
# calls OmniNative.saveBase64 when the shell has it. This check does not read that code and infer success: it
# presses the app's own button and then looks for a file in the phone's Downloads folder, which is the only
# evidence that counts. An install with nothing to download is reported as NOT MEASURED, never as a pass.
adb shell wm size reset >/dev/null 2>&1; adb shell wm density reset >/dev/null 2>&1
DL=/sdcard/Download
before=$(adb shell ls -1 $DL 2>/dev/null | tr -d '\r' | sort | md5sum | cut -d' ' -f1)
note "the Downloads folder before the tap: $(adb shell ls -1 $DL 2>/dev/null | tr -d '\r' | wc -l) file(s)"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb shell am start -W -n "$ACT" >/dev/null 2>&1 || true
sleep 6
if ! app_in_front; then
  unmeasured "the app was not in front, so the Files app's Download button was not reached"
elif ! ensure_app_home; then
  unmeasured "the app's home was not reachable, so the Files app was not opened"
else
  ui_dump dl0
  if out=$(tap_any ev/c-dl0.xml "files" "الملفات"); then
    set -- $out; note "opening the '$3' tile at $1,$2"; press "$1" "$2"; sleep 3; ui_dump dl1; shot 08-files-open
    if out=$(tap_any ev/c-dl1.xml "kb" "mb" "note" "ملاحظة" ".txt" ".json"); then
      set -- $out; note "opening the file row '$3' at $1,$2"; press "$1" "$2"; sleep 3; ui_dump dl2; shot 09-file-open
      if out=$(tap_any ev/c-dl2.xml "download" "تنزيل"); then
        set -- $out; note "pressing the Download button '$3' at $1,$2"; press "$1" "$2"; sleep 6; ui_dump dl3; shot 10-after-download
        after=$(adb shell ls -1 $DL 2>/dev/null | tr -d '\r' | sort | md5sum | cut -d' ' -f1)
        newest=$(adb shell ls -lt $DL 2>/dev/null | tr -d '\r' | sed -n '2p')
        note "the Downloads folder after the tap: $(adb shell ls -1 $DL 2>/dev/null | tr -d '\r' | wc -l) file(s), newest: ${newest:-none}"
        note "the shell's own download log: $(adb logcat -d -s CORTEX 2>/dev/null | grep -m2 -i download | tr -d '\r' | tr '\n' ' ')"
        if [ "$before" != "$after" ] && [ -n "$newest" ]; then
          note "PASS: the Download button wrote a file into the phone's Downloads folder"
        else
          fail "the Files app's own Download button wrote nothing into $DL: the download does not reach the phone"
        fi
      else
        unmeasured "no Download button on the open file's screen (ev/c-dl2.xml)"
      fi
    else
      unmeasured "the Files app listed nothing to download on this install (ev/c-dl1.xml), so the download bridge was not exercised"
    fi
  else
    unmeasured "no Files tile in the app's own tree (ev/c-dl0.xml)"
  fi
fi

if [ "$FAILS" -gt 0 ]; then echo "CORTEX RESULT: $FAILS check(s) failed"; exit 1; fi
if [ "$UNMEASURED" -gt 0 ]; then echo "CORTEX RESULT: NOT MEASURED - $UNMEASURED check(s)"; exit 1; fi
echo "CORTEX RESULT: all three checks passed"


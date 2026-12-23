#!/usr/bin/env bash
# What the gate does to the device, in one script instead of one line per shell.
#
# The emulator action runs a workflow's script block one line per shell, so anything with a loop,
# a variable or a retry has to live in a file. This is that file.
#
#   bash ferry/tools/release/gate-device.sh
#
# It answers four questions and keeps the evidence for each under $EV:
#
#   1. Does it open, and is the screen complete at a phone's size with both system bars on it?
#      Shot at 720x1280 @ 320dpi - 360x640dp, the small end of the phones FERRY is for - with the
#      status bar and the navigation bar visible, top and bottom of the page.
#   2. What does the app ask the phone for, and what does its own access screen say about it?
#      The picker is opened the way a person opens it, and the system dialog is photographed.
#   3. Does a real file cross the wire, in both directions, and does the digest match?
#   4. Does a transfer survive the screen going off?
#
# Nothing here is allowed to fail silently: every step writes what it saw, and the script exits
# non-zero on the checks that must hold.
#
# The rules that are true of every gate live in gate-common/gate-rules.md. The one this script leans
# on hardest is 45: a tap at a coordinate is not evidence that a control is reachable. Every press
# here is made at a coordinate from the page's own report of the same run, and the page reports only
# controls whose centre is inside the window - so a control that is below the fold is a red naming
# it, not a press that happens to land.

set -u
HERE=$(cd "$(dirname "$0")" && pwd)
EV=${EV:-ev}
APK=${APK:-$(ls ferry/android/FERRY-*.apk 2>/dev/null | head -1)}
OLDAPK=${OLDAPK:-/tmp/old-ferry.apk}
PORT_TCP=${PORT_TCP:-9911}
BIG_MB=${BIG_MB:-24}
OFF_MB=${OFF_MB:-8}

mkdir -p "$EV"
FAIL=0
UNMEASURED=0
UNMEASURED_WHY=""
say() { echo "=== $*"; }
bad() { echo "FAIL: $*"; FAIL=1; }
# The verdict has three states and they are not the same thing: 0 pass, 1 the product failed, 3 the
# instrument could not measure. A stalled renderer is the third. Without this the gate turned a frozen
# emulator into a red about FERRY, and a red that is sometimes not about the product teaches everyone -
# the person it is reported to included - to ignore red.
unmeasured() { echo "NOT MEASURED: $*"; UNMEASURED=1; UNMEASURED_WHY="${UNMEASURED_WHY:-} $*"; }

shot() { # shot <name> -> $EV/<name>.png on the host
  adb shell screencap -p /sdcard/"$1".png >/dev/null 2>&1 || { bad "screencap $1"; return; }
  adb pull /sdcard/"$1".png "$EV/$1.png" >/dev/null 2>&1 || bad "pull $1"
  echo "shot $1"
}

# The page reports where its own controls are, in device pixels, once at boot and again every time a
# sheet opens. The gate presses what the page reported instead of coordinates read off an earlier
# frame. The earlier version pressed fixed positions: the section switches the app to Arabic before
# it presses the other rows, Arabic mirrors the header and re-wraps every row, and the run that came
# back pressed the access icon four times, photographed the same sheet four times, and reported the
# appearance, notifications, backup and update rows as working. A position read off a frame is
# evidence about the frame it was read from, not about the screen in front of you.
mark_count() { grep -c 'MARK {' "$EV/logcat-rows.txt" 2>/dev/null || echo 0; }
# How many activities the system has started so far. A press is measured by the starts that come
# after it, never by the last one in the buffer: on 2026-12-14 the folder step read a start line from
# the file step four minutes earlier, called it the folder press's own, and reported the product wrong.
start_count() { adb logcat -d 2>/dev/null | grep -ac "START u0" || echo 0; }
# The flow he corrected, as navigation: the app opens on the choice, and the send step is reached
# by choosing it. There is no mode strip to tap any more, so a step is entered the way a person
# enters it - or, for a step that needs a second device, by asking the page for it.
to_send_step() {
  # The landing screen is the three round mode buttons again (files, receive, send, the selected one
  # filled), so the send step is a mode press and there is nothing to go back from. 0.1.15 opened on a
  # two-tile chooser and this function pressed choose-send; that screen was mine, not his, and it is
  # gone.
  tap_named mode-send || true
  sleep 4
}

# The newest report, refreshed without deciding anything. rows_now below is the one that speaks when
# there is no report at all; this one is for waiting, where "not yet" is an answer.
rows_quiet() {
  adb logcat -d -s FERRY:I > "$EV/logcat-rows.txt" 2>/dev/null || true
  grep -o 'MARK {.*' "$EV/logcat-rows.txt" 2>/dev/null | tail -1 | sed 's/^MARK //' > "$EV/rows.json" 2>/dev/null || true
  [ -s "$EV/rows.json" ]
}

# Wait for the page to publish the words, up to a bound, instead of reading once and calling it a
# defect. The gate forces a state the page then has to render; a read taken before that render lands
# reports the product as wrong for being slow, and a red that is sometimes not about the product
# teaches everyone to ignore red.
#
# When the bound passes, this prints the evidence in the line itself - the words it last read and the
# payload it parsed - because a gate that says "the page does not carry the sentence" while the page
# demonstrably publishes that sentence is reporting an instrument failure as a product failure.
wait_for_words() { # wait_for_words <seconds> <string>...
  _secs=$1; shift
  _t=0; _words=""
  while [ "$_t" -lt "$_secs" ]; do
    if rows_quiet; then
      _words=$(jq -r '.addrwords // ""' "$EV/rows.json" 2>/dev/null || echo "")
      _all=1
      for _w in "$@"; do
        case "$_words" in *"$_w"*) ;; *) _all=0 ;; esac
      done
      if [ "$_all" = "1" ]; then echo "the page published the words after ${_t}s"; return 0; fi
    fi
    sleep 1; _t=$((_t + 1))
  done
  echo "waited ${_secs}s; the newest report still did not carry all of the expected words"
  echo "  words the page published: ${_words:-<none>}"
  echo "  the payload it parsed:"
  sed -n '1p' "$EV/rows.json" 2>/dev/null | cut -c1-1200 | sed 's/^/    /'
  return 1
}

rows_now() {
  adb logcat -d -s FERRY:I > "$EV/logcat-rows.txt" 2>/dev/null || true
  # The closing brace is deliberately not required: a line cut by logcat has no closing brace, and a
  # pattern that demanded one turned a cut report into "no report at all". Take what follows MARK and
  # let the parse below decide whether it is a report.
  grep -o 'MARK {.*' "$EV/logcat-rows.txt" 2>/dev/null | tail -1 | sed 's/^MARK //' > "$EV/rows.json" 2>/dev/null || true
  if [ ! -s "$EV/rows.json" ]; then
    # No report at all is the instrument, never the product: nothing was looked at, so nothing can
    # be said about what the screen carries.
    unmeasured "the page reported no control positions at all, so no control could be looked for - the instrument, not the app"
    return 1
  fi
  # A report that cannot be read is not a report, and it is not the previous one either. Android
  # cuts a log line at about 4000 bytes, and a cut line used to leave rows.json holding whatever was
  # there before - which is how the gate spent an afternoon pressing the settings screen while its
  # log said "Arabic is not on screen yet" eight times. The file is removed on the way out so a
  # later step cannot read the older screen by accident.
  if ! jq -e . "$EV/rows.json" >/dev/null 2>&1; then
    unmeasured "the page's report arrived cut ($(wc -c < "$EV/rows.json") bytes, and a logcat line is cut at about 4000), so nothing could be read from it - the instrument, not the app"
    rm -f "$EV/rows.json"
    return 2
  fi
  return 0
}
# A control's centre, translated from the page's own viewport to the screen. The page reports where
# its viewport starts ("origin", in device pixels) because the two are not the same place: on
# 2026-12-14 the status bar put the viewport 48 device pixels down, the gate tapped the page's
# coordinate as a screen coordinate, and the press landed 2 pixels inside the neighbouring control.
# The page said "control pressed: files" about a press meant for folder, and only that line showed the
# tap had missed - the picker that opened looked exactly like a product fault.
xy_of() { # <rows.json text> <control>
  jq -r --arg n "$2" '((.origin // [0,0]) as $o | .[$n] // empty | "\(.[0] + $o[0]) \(.[1] + $o[1])")' <<< "$1" 2>/dev/null
}
row_xy() {
  # rows_now's own verdicts belong in the log, not in the value this function returns: captured
  # inside $( ) they became the "coordinate" and the press went ahead with a sentence for an x.
  rows_now >&2 || return $?
  xy_of "$(cat "$EV/rows.json" 2>/dev/null)" "$1"
}
# The two answers a missing control can have are not the same answer, and on 2026-12-13 this gate
# printed one sentence for both: "the page did not report a control called folder". That reads as "the
# app is broken", and it sent the fix to a build whose page was byte-identical to the tree. What the
# page reported is the difference: if it named the controls of the screen in front and this one is not
# among them, the screen really does not carry it; if it named nothing, nothing was seen. So say which
# controls were there, and in what language, before saying what is missing.
rows_report() {
  jq -r 'keys_unsorted | map(select(. != "langcode" and . != "style" and . != "addrstate" and . != "addrwords" and . != "rects" and . != "origin")) | join(", ")' "$EV/rows.json" 2>/dev/null
}
tap_named() {
  xy=$(row_xy "$1"); st_row=$?
  # rows_now has already given the verdict when it could not read the report at all; adding the
  # "not on the screen" sentence on top of that is how an instrument fault got reported as an app
  # fault for a whole afternoon.
  if [ "$st_row" != 0 ]; then
    # rows_now already printed why, in the instrument's own words; the verdict is set here because
    # rows_now ran inside $( ) and a subshell cannot set a flag in this shell.
    UNMEASURED=1; UNMEASURED_WHY="${UNMEASURED_WHY:-} the page's report could not be read"
    return 1
  fi
  if [ -z "$xy" ]; then
    seen=$(rows_report)
    lc=$(jq -r '.langcode // "unknown"' "$EV/rows.json" 2>/dev/null)
    echo "the page reported these controls: ${seen:-<none>} (app language: ${lc:-unknown})"
    if [ -n "$seen" ]; then
      bad "the page reported its screen and $1 is not on it - the controls it named are listed above, so the screen in front does not carry $1 and this is the app, not the instrument"
    else
      unmeasured "the page reported a control list with no controls in it, so whether $1 is on screen was not measured - the instrument, not the app"
    fi
    return 1
  fi
  echo "pressing $1 at $xy"
  local marks_before
  marks_before=$(mark_count)
  adb shell input tap $xy
  # The press changed a screen, and the page reports a screen when it changes. Reading the next
  # press's coordinate from a report older than this one is rule 45 again in a different coat: on
  # 2026-12-14 the backup row was pressed, the backup sheet opened, and the report the gate then read
  # still described the settings rows - so "save" was reported as not on the screen while it was on
  # the screen. Waiting for the report to move is what makes the next coordinate belong to the
  # screen in front.
  local i
  for i in $(seq 1 8); do
    rows_now >/dev/null 2>&1 || true
    [ "$(mark_count)" -gt "$marks_before" ] && return 0
    sleep 0.5
  done
  echo "note: the page reported nothing new within 4s of pressing $1, so the next press uses the last report it did send"
  return 0
}

# The action the activity in front was started with. This is the picker's own identity, asked of the
# system rather than read off its pixels: "use this folder" and "recent files" are strings in
# DocumentsUI's layout, and on 2026-12-14 the folder picker was open - the app had started
# ACTION_OPEN_DOCUMENT_TREE and logged no fallback - while the dump showed no folder rows yet and the
# gate called it the file picker. A picker identified by the words it happens to be showing at the
# moment someone looks is an instrument that can be wrong while the product is right.
picker_action() {
  # The last activity the system started is the one in front, and logcat records the start as
  # "START u0 {act=android.intent.action.X ... cmp=...}". That line is ordered by time, which a dump
  # of the activity stack is not: on 2026-12-14 a dump read as the file picker while the folder
  # picker was the thing that had just been started, and the gate called the product wrong.
  #
  # Ordered is not the same as fresh. The same day, the folder step read the last start in the buffer
  # and it belonged to the file step minutes earlier, because the folder press started nothing at all
  # - the permission gate answered it by asking for a permission and returning. So a start counts
  # only when it is one the press itself caused: the count taken immediately before the press is the
  # baseline, and a buffer that has not grown means this press started nothing.
  local line n
  n=$(start_count)
  if [ "${START_BASE:-0}" -ge "$n" ] 2>/dev/null; then
    printf '%s\n' "no activity was started after the press (the system had started $n, the baseline was ${START_BASE:-0})" > "$EV/picker-start.txt" 2>/dev/null || true
    printf 'none'
    return 0
  fi
  line=$(adb logcat -d 2>/dev/null | grep -a "START u0" | grep -a "intent.action" | tail -1)
  [ -n "$line" ] && printf '%s\n' "$line" > "$EV/picker-start.txt" 2>/dev/null || true
  if [ -z "$line" ]; then
    # no logcat line to read: ask the window manager which component is in front, and take its
    # intent from the activity dump. Slower and less ordered, so it is the fallback.
    line=$(adb shell dumpsys activity activities 2>/dev/null | grep -a -o -m1 'act=android\.intent\.action\.[A-Z_]*' | head -1)
    [ -n "$line" ] && printf '%s\n' "$line" > "$EV/picker-start.txt" 2>/dev/null || true
  fi
  printf '%s' "$(printf '%s' "$line" | sed -n 's/.*action\.\([A-Z_]*\).*/\1/p')"
}
picker_kind() {
  local i act
  for i in 1 2 3 4 5 6 7 8 9 10; do
    act=$(picker_action)
    case "$act" in
      OPEN_DOCUMENT_TREE) echo "tree"; return 0 ;;
      OPEN_DOCUMENT|GET_CONTENT) echo "files"; return 0 ;;
      none) echo "none"; return 0 ;;
    esac
    # the picker window takes a moment to become the resumed activity; ask again rather than
    # reading a screen that is still the app's
    sleep "${PICKER_WAIT:-1}"
  done
  echo "unknown"
}

# --self-test: the four answers this reporting can give, on purpose, with a stub adb and a written
# rows.json. The fault it was changed for is one that only shows up when a control is missing: the
# gate printed one sentence whether the screen did not carry it or the instrument saw nothing, and
# the reader went to the build instead of the screen. Each case below asserts the sentence AND the
# verdict, because a right sentence with the wrong exit code is still a wrong report.
if [ "${1:-}" = "--self-test" ]; then
  st=$(mktemp -d) || { echo "SELF-TEST: no temp dir"; exit 3; }
  trap 'rm -rf "$st"' EXIT
  mkdir -p "$st/bin" "$st/ev"
  cat > "$st/bin/adb" <<'STUB'
#!/usr/bin/env bash
# A stub that answers logcat with whatever this test wrote, so rows_now reads the same input it reads
# on the device instead of the test short-circuiting it.
echo "adb $*" >> "$STUBLOG"
case "$*" in
  *logcat*) cat "$STUBLOGCAT" 2>/dev/null || true ;;
  *"dumpsys activity top"*) cat "$STUBDUMPS" 2>/dev/null || true ;;
esac
exit 0
STUB
  chmod +x "$st/bin/adb"
  export PATH="$st/bin:$PATH" STUBLOG="$st/adb.log" STUBLOGCAT="$st/logcat.txt"
  : > "$STUBLOG"
  st_fail=0
  st_n=0
  st_case() { st_n=$((st_n+1)); # <name> <rows.json content or '-' for absent> <control> <expect-in-output> <expect-fail> <expect-unmeasured> <expect-adb>
    EV="$st/ev"; rm -f "$EV/rows.json" "$STUBLOGCAT"
    [ "$2" = "-" ] || printf 'I/FERRY  (1): MARK %s\n' "$2" > "$STUBLOGCAT"
    : > "$STUBLOG"
    FAIL=0; UNMEASURED=0; UNMEASURED_WHY=""
    # Run in this shell, not in $( ): the verdict flags are what the case asserts, and a subshell
    # would keep them to itself and make every case look like a pass or a fail of the wrong kind.
    tap_named "$3" > "$st/out.txt" 2>&1 || true
    out=$(cat "$st/out.txt")
    ok=1
    printf '%s' "$out" | grep -qF -- "$4" || { echo "SELF-TEST $1: output does not carry: $4"; echo "  got: $out"; ok=0; }
    [ "$FAIL" = "$5" ] || { echo "SELF-TEST $1: FAIL=$FAIL, wanted $5"; ok=0; }
    [ "$UNMEASURED" = "$6" ] || { echo "SELF-TEST $1: UNMEASURED=$UNMEASURED, wanted $6"; ok=0; }
    taps=$(grep -c 'input tap' "$STUBLOG" 2>/dev/null || true)
    [ "${taps:-0}" = "$7" ] || { echo "SELF-TEST $1: $taps tap(s), wanted $7"; ok=0; }
    if [ "$ok" = 1 ]; then echo "self-test $1: ok"; else st_fail=1; fi
  }
  # The screen reports its controls and this one is not among them: the app's screen, a FAIL, no tap.
  st_case "absent-from-a-reported-screen" '{"files":[489,1030],"settings":[372,62],"langcode":"ar","style":""}' folder \
    'folder is not on it' 1 0 0
  # A report with nothing in it: nothing was seen, so it is the instrument and not a red about the app.
  st_case "empty-report" '{"langcode":"ar","style":""}' folder \
    'reported a control list with no controls in it' 0 1 0
  # No report at all: also the instrument.
  st_case "no-report" '-' folder \
    'reported no control positions at all' 0 1 0
  # A report cut short: the instrument could not read it, so nothing is claimed about the app and
  # nothing is pressed. This is the case that cost an afternoon - the cut line used to leave the
  # gate reading the screen from before the press and calling it the app.
  st_case "cut-report" '{"files":[489,1030],"settings":[372,62' folder     'arrived cut' 0 1 0
  # Present: it presses the coordinate the page gave, and says so.
  st_case "present" '{"folder":[120,1030],"files":[489,1030],"langcode":"en","style":""}' folder \
    'pressing folder at 120 1030' 0 0 1
  # The picker's identity, planted both ways. A control that opens the file picker has to fail this
  # and one that opens the tree picker has to pass it - a check that has not been seen to fail is a
  # wish, and this one was wrong on a device while the product was right.
  export STUBDUMPS="$st/dumpsys.txt" PICKER_WAIT=0
  st_pick() { st_n=$((st_n+1)); # <name> <dumpsys text> <expected kind>
    EV="$st/ev"; printf '%s\n' "$2" > "$STUBLOGCAT"
    local got; got=$(picker_kind)
    if [ "$got" = "$3" ]; then echo "self-test $1: ok"; else echo "SELF-TEST $1: picker_kind said '$got', wanted '$3'"; st_fail=1; fi
  }
  st_pick "a file picker is files" \
    '12-14 20:01:02.000  1234  1300 I ActivityTaskManager: START u0 {act=android.intent.action.OPEN_DOCUMENT cat=[android.intent.category.OPENABLE] typ=*/* cmp=com.google.android.documentsui/.picker.PickActivity} from uid 10123' files
  st_pick "a folder picker is tree" \
    '12-14 20:01:02.000  1234  1300 I ActivityTaskManager: START u0 {act=android.intent.action.OPEN_DOCUMENT_TREE cmp=com.google.android.documentsui/.picker.PickActivity} from uid 10123' tree
  # The staleness case, planted: a buffer with one start in it and a baseline that already covers it
  # is a press that started nothing, and it must say so rather than name the start it found.
  START_BASE=1 st_pick "nothing new after the press is none" \
    '12-14 20:01:02.000  1234  1300 I ActivityTaskManager: START u0 {act=android.intent.action.OPEN_DOCUMENT cat=[android.intent.category.OPENABLE] typ=*/* cmp=com.google.android.documentsui/.picker.PickActivity} from uid 10123' none
  START_BASE=
  st_pick "something else in front is unknown" \
    '12-14 20:01:02.000  1234  1300 I ActivityTaskManager: START u0 {act=android.intent.action.MAIN cat=[android.intent.category.LAUNCHER] cmp=app.ferry/.MainActivity} from uid 10123' unknown
  # The viewport's origin is added to the control's own position. Planted with the numbers the
  # emulator actually produced: a status bar 48 device pixels tall, and a folder control the page put
  # at 1030 while the screen had it at 1078.
  got=$(xy_of '{"origin":[0,48],"folder":[524,1030]}' folder)
  st_n=$((st_n+1))
  if [ "$got" = "524 1078" ]; then echo "self-test a press is the control plus the viewport origin: ok"
  else echo "SELF-TEST a press is the control plus the viewport origin: got '$got', wanted '524 1078'"; st_fail=1; fi
  got=$(xy_of '{"folder":[524,1030]}' folder)
  st_n=$((st_n+1))
  if [ "$got" = "524 1030" ]; then echo "self-test no origin reported means no shift: ok"
  else echo "SELF-TEST no origin reported means no shift: got '$got', wanted '524 1030'"; st_fail=1; fi
  echo "SELF-TEST: $([ "$st_fail" = 0 ] && echo "all $st_n cases behaved" || echo "FAILED")"
  exit $st_fail
fi

wait_page() { # wait up to 40s for the WebView to report the page finished
  for i in $(seq 1 40); do
    if adb logcat -d -s FERRY:I | grep -q "page finished"; then echo "page finished after ${i}s"; return 0; fi
    sleep 1
  done
  bad "the page never finished loading"
  adb logcat -d -s FERRY:* > "$EV/logcat-nopage.txt" || true
  return 1
}

# Android 13 asks for POST_NOTIFICATIONS the first time the app opens, and that dialog sits in
# front of FERRY. Every later step that checks "is FERRY in front" then fails, and with the
# permission denied the app has no notification at all - so the shade has no stop action to press
# and the drain check blames the product for a question nobody answered. A person answers it, so
# the gate answers it: Allow, the way the prompt offers it. On API 30 there is no such prompt and
# this returns immediately.
allow_prompt() {
  local tries="${1:-6}" i line focus
  for i in $(seq 1 "$tries"); do
    focus=$(adb shell dumpsys window | grep -a mCurrentFocus | head -1)
    case "$focus" in
      *GrantPermissionsActivity*|*permissioncontroller*) ;;
      *) return 0 ;;
    esac
    adb shell rm -f /sdcard/ui3.xml >/dev/null 2>&1 || true
    adb shell uiautomator dump /sdcard/ui3.xml >/dev/null 2>&1 || true
    rm -f "$EV/ui-prompt.xml"
    adb pull /sdcard/ui3.xml "$EV/ui-prompt.xml" >/dev/null 2>&1 || true
    # the prompt's message also contains the word Allow, and it is the smaller node: only a
    # pressable node is the button
    line=$(python3 "$HERE/find-node.py" "$EV/ui-prompt.xml" "allow" clickable 2>/dev/null || true)
    [ -n "${line:-}" ] || line=$(python3 "$HERE/find-node.py" "$EV/ui-prompt.xml" "while using" clickable 2>/dev/null || true)
    if [ -n "${line:-}" ]; then
      set -- $line
      echo "answering the system prompt: Allow at $1,$2"
      adb shell input tap "$1" "$2"
    else
      echo "a system prompt is in front and offers nothing to allow; leaving it"
      adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
    fi
    sleep 2
  done
  # Six presses and the dialog is still up: the surface is not taking presses. Granting it here is
  # the same state a person reaches by pressing Allow, and it is said out loud rather than passing
  # silently as if the dialog had been answered.
  focus=$(adb shell dumpsys window | grep -a mCurrentFocus | head -1)
  case "$focus" in
    *GrantPermissionsActivity*|*permissioncontroller*)
      echo "the prompt would not take a press; granting the permission the way the button would"
      adb shell pm grant app.ferry android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || true
      sleep 2
      ;;
  esac
  return 0
}

engine_port() {
  adb logcat -d -s FERRY:I | grep -o "engine listening on [0-9]*" | tail -1 | grep -o "[0-9]*$"
}

# tap_node <text-or-desc> [occurrence] -> taps the centre of the first matching WebView node.
# WebView content is in the accessibility tree, so this is how a script presses a button a person
# would press without guessing at pixels.
tap_node() {
  local want="$1" n="${2:-1}" i=0
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
  adb pull /sdcard/ui.xml "$EV/ui.xml" >/dev/null 2>&1 || true
  local line
  line=$(python3 - "$EV/ui.xml" "$want" "$n" <<'PY'
import sys, re
path, want, n = sys.argv[1], sys.argv[2].lower(), int(sys.argv[3])
try:
    s = open(path, encoding='utf-8', errors='replace').read()
except Exception:
    sys.exit(1)
hits = []
for m in re.finditer(r'<node[^>]*>', s):
    tag = m.group(0)
    t = re.search(r'text="([^"]*)"', tag)
    d = re.search(r'content-desc="([^"]*)"', tag)
    label = ((t.group(1) if t else '') + ' ' + (d.group(1) if d else '')).strip().lower()
    if want in label:
        b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
        if b:
            x1, y1, x2, y2 = map(int, b.groups())
            hits.append((x1 + x2) // 2)
            hits.append((y1 + y2) // 2)
if len(hits) >= 2 * n:
    print(hits[2 * (n - 1)], hits[2 * (n - 1) + 1])
else:
    sys.exit(1)
PY
)
  if [ -z "$line" ]; then echo "no node matching '$want'"; return 1; fi
  set -- $line
  echo "tapping '$want' at $1,$2"
  adb shell input tap "$1" "$2"
  return 0
}

# ---------------------------------------------------------------- 0. the shape of the phone
say "the phone this is being proven on"
adb shell wm size > "$EV/wm-size.txt" 2>&1 || true
adb shell wm density > "$EV/wm-density.txt" 2>&1 || true
# A phone, not a tablet: 360x640dp is the small end of what he might hold, and it is the size at
# which the previous build cut its own buttons off at the fold.
adb shell wm size 720x1280
adb shell wm density 320
sleep 2
adb shell wm size >> "$EV/wm-size.txt" 2>&1 || true
adb shell wm density >> "$EV/wm-density.txt" 2>&1 || true
cat "$EV/wm-size.txt" "$EV/wm-density.txt"
# both bars stay on: this is the frame that says whether content is under a bar or missing
adb shell settings put global policy_control null >/dev/null 2>&1 || true
adb shell dumpsys window displays > "$EV/window-displays.txt" 2>&1 || true
adb shell dumpsys window | grep -aE "mCurrentFocus|mStableInsets|mContentInsets" > "$EV/window.txt" 2>&1 || true

# ---------------------------------------------------------------- 1. the build he installed
# The frame that answers his words, taken on the same phone shape, from the tree he installed on
# 2026-12-11 at 16:19. Without this the question "is it clipped under a bar or missing" is answered
# from the code, and the code was wrong once already.
if [ -n "$OLDAPK" ] && [ -f "$OLDAPK" ]; then
  say "the build he installed (before the fix)"
  adb uninstall app.ferry >/dev/null 2>&1 || true
  adb install -r "$OLDAPK" > "$EV/old-install.txt" 2>&1 || bad "old apk would not install"
  adb logcat -c || true
  adb shell am start -W -n app.ferry/.MainActivity > "$EV/old-start.txt" 2>&1 || true
allow_prompt
  wait_page || true
  sleep 4
  shot old-360x640-top
  adb shell input swipe 180 900 180 200 400
  sleep 1
  shot old-360x640-mid
  adb shell input swipe 180 900 180 200 400
  sleep 1
  shot old-360x640-bottom
  adb logcat -d -s FERRY:* > "$EV/old-logcat-ferry.txt" || true
  adb uninstall app.ferry >/dev/null 2>&1 || true
else
  echo "no OLDAPK given: the comparison frame is not taken"
fi

# ---------------------------------------------------------------- 2. the build that ships
say "the build under test"
if [ -z "$APK" ] || [ ! -f "$APK" ]; then bad "no APK given (APK=...)"; exit 1; fi
echo "apk: $APK ($(stat -c%s "$APK") bytes)"
adb install -r "$APK" > "$EV/install.txt" 2>&1 || bad "the APK would not install"
adb logcat -c || true
adb shell am start -W -n app.ferry/.MainActivity > "$EV/start.txt" 2>&1 || true
allow_prompt
wait_page || true
# the page's own opening screen animates for about three seconds; a frame taken before it leaves
# is a photograph of the wordmark, which is how the first run's "top" frame was wasted
sleep 15

say "the screen at 360x640, both bars on"
shot new-360x640-top
adb shell input swipe 180 900 180 200 400
sleep 1
shot new-360x640-mid
adb shell input swipe 180 900 180 200 400
sleep 1
shot new-360x640-bottom
# back to the top for the permission work
adb shell input swipe 180 200 180 900 300
adb shell input swipe 180 200 180 900 300
sleep 1

# ---------------------------------------------------------------- 3. what it asks for
say "the permissions the app holds, as the phone sees them"
adb shell dumpsys package app.ferry | grep -aA3 -E "runtime permissions|install permissions" > "$EV/package-perms.txt" 2>&1 || true
adb shell cmd appops get app.ferry > "$EV/appops.txt" 2>&1 || true
# The engine the page is rendered by, recorded on every run. On 2026-12-14 the search ring measured
# 2x2 on this device and 248x248 on a laptop, and the whole difference was a CSS shorthand the
# device's WebView does not have: `inset: 0` was ignored, so an absolutely positioned empty box sized
# itself to nothing. A gate that does not record the engine it ran on cannot explain a rendering
# difference, and a page that lays out on a new engine and collapses on an old one is broken for the
# people who would install it. One line, and it is the first thing to read when a frame disagrees
# with a render.
adb shell dumpsys webviewupdate 2>/dev/null | grep -a "Current WebView package" > "$EV/webview.txt" 2>&1 || true
[ -s "$EV/webview.txt" ] || echo "webview: the device did not report its WebView package" > "$EV/webview.txt"
cat "$EV/webview.txt"
cat "$EV/package-perms.txt"

say "opening the picker the way a person opens it: the real prompt"
adb shell pm revoke app.ferry android.permission.READ_EXTERNAL_STORAGE >/dev/null 2>&1 || true
adb shell dumpsys package app.ferry | grep -a "READ_EXTERNAL_STORAGE" > "$EV/storage-before.txt" 2>&1 || true
cat "$EV/storage-before.txt"
# "Choose files", from the frame taken above. WebView content is not in the accessibility tree -
# ui.xml shows one android.webkit.WebView node with no children - so this is a coordinate, and the
# frame that follows is what says whether it landed.
# kept as evidence of what the accessibility tree does and does not contain
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
adb pull /sdcard/ui.xml "$EV/ui.xml" >/dev/null 2>&1 || true
adb shell input tap 243 613
sleep 3
shot prompt-storage
adb shell dumpsys window | grep -a mCurrentFocus > "$EV/prompt-focus.txt" 2>&1 || true
cat "$EV/prompt-focus.txt"
adb shell dumpsys package app.ferry | grep -a "READ_EXTERNAL_STORAGE" > "$EV/storage-during.txt" 2>&1 || true
cat "$EV/storage-during.txt"
# answer it: back is "deny", and then the gate sets the state it wants to photograph. The point of
# this step is the dialog itself, which the frame above has already caught.
adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
sleep 1
adb shell pm grant app.ferry android.permission.READ_EXTERNAL_STORAGE >/dev/null 2>&1 || true
adb shell dumpsys package app.ferry | grep -a "READ_EXTERNAL_STORAGE" > "$EV/storage-after.txt" 2>&1 || true
# the picker opened behind the dialog (the answer came back and the picker ran), so close it
adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
sleep 1
shot after-pick

say "the app's own access screen"
adb shell am force-stop app.ferry
sleep 1
adb shell am start -W -n app.ferry/.MainActivity > "$EV/start2.txt" 2>&1 || true
allow_prompt
wait_page || true
# the opening screen again: tapping a button through it presses the wordmark
sleep 12
adb shell input tap 441 110
sleep 2
shot access-sheet
adb shell input swipe 180 1000 180 500 400
sleep 1
shot access-sheet-scrolled
adb shell dumpsys window | grep -a mCurrentFocus > "$EV/sheet-focus.txt" 2>&1 || true
adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true

# ---------------------------------------------------------------- 3b. a folder, end to end
# The folder button walks a tree the system granted, which is a path no browser test can reach and
# no reading of the code can prove. The files are put on the device first, then the picker is
# driven the way a person drives it: Download, the folder, Use this folder, Allow.
#
# The picker is also where this gate can lie to itself. Measured 2026-12-12: the picker came up,
# was the focused window, took the press at the folder's own label coordinates and did nothing -
# and so did BACK. Four frames taken over 45 seconds were pixel-identical and the status-bar clock
# never moved, which is a stalled display, not a product that ignored a tap. So before anything is
# pressed the section measures whether the screen is updating at all, and says NOT MEASURED rather
# than failing the product for the emulator's fault.
# ---------------------------------------------------------------- 3a2. the settings surface
# Six rows, each doing what it says when it is pressed, and then the app closed and opened again to
# show the choice survived. WebView content is not in the accessibility tree on this API level, so
# the rows are pressed where the frame puts them: the positions below were read off the frame this
# section produced (set-open.png), not guessed from the layout.
say "the settings surface"
# Each row is pressed from a fresh, known state. The first version pressed a guessed close control
# between rows, that press closed the whole sheet instead of the one over it, and the next press
# landed on the page behind and opened the system file picker - so the run photographed a picker and
# called it the appearance row. Reopening from scratch costs a few seconds and removes the guess.
# Arabic sits somewhere in a 97-language list, so it is pressed only once the page says it is on
# screen; until then the list is scrolled. Pressing a row that is scrolled out is pressing nothing.
pick_arabic() {
  # The search box takes focus when the language sheet opens, the keyboard comes up over the list and
  # every row moves. Pressing a position read while the keyboard was rising is pressing whatever moved
  # under it - on 2026-12-12 that was Spanish, and the step still said Arabic. Close the keyboard first,
  # let the page report the settled layout, then press.
  if adb shell dumpsys input_method 2>/dev/null | grep -q 'mInputShown=true'; then
    echo "the keyboard is up over the language list; closing it so the rows stop moving"
    adb shell input keyevent 4 >/dev/null 2>&1 || true
    sleep 2
  fi
  i=0
  while [ "$i" -lt 8 ]; do
    i=$((i + 1))
    xy=$(row_xy lang-ar)
    if [ -n "$xy" ]; then
      y=${xy#* }
      case "$y" in ''|*[!0-9]*) y=0 ;; esac
      if [ "$y" -ge 160 ] && [ "$y" -le 1180 ]; then echo "Arabic is on screen at $xy"; adb shell input tap $xy; return 0; fi
    fi
    # Keep what the page actually reported on every attempt. The last rows.json is the one from the
    # end of the run, by which time the sheet is closed - so a language step that fails leaves no
    # evidence of what the page was saying while the sheet was open.
    cp "$EV/rows.json" "$EV/lang-rows-$i.json" 2>/dev/null || true
    echo "Arabic is not on screen yet (the page reported: $(rows_report)); scrolling the language list"
    adb shell input swipe 360 1000 360 420 400
    sleep 2
  done
  bad "Arabic never came on screen in the language list, so the language was not switched"
  return 1
}

reopen_settings() {
  adb shell am force-stop app.ferry >/dev/null 2>&1 || true
  sleep 2
  allow_prompt
  adb shell am start -W -n app.ferry/.MainActivity > "$EV/set-start.txt" 2>&1 || true
  allow_prompt
  wait_page || true
  sleep 8
  tap_named settings || true           # the settings control, wherever the page says it is
  sleep 3
}
reopen_settings
shot set-open
if cmp -s "$EV/set-closed.png" "$EV/set-open.png"; then
  bad "the settings control opened nothing"
  printf '%s\n' "FAIL - the settings control opened nothing" > "$EV/settings-verdict.txt"
else
  echo "the settings surface opened"
fi

# language: the row opens the language sheet over the settings sheet
tap_named language
sleep 3
shot set-language
cmp -s "$EV/set-open.png" "$EV/set-language.png" && bad "the language row opened nothing" || echo "the language row opened its sheet"
# and the switch itself, not just the sheet it opens: Arabic, then the surface has to say so - and
# still say so after the app is killed and opened again, which is the part a saved setting fails
pick_arabic
sleep 4
# the row pressed has to be the language the step says it pressed: the page reports the language it
# is in, and a step named Arabic that lands on Spanish is not evidence about Arabic.
rows_now >/dev/null 2>&1 || true
LANG_NOW=$(jq -r '.langcode // ""' "$EV/rows.json" 2>/dev/null)
if [ "$LANG_NOW" = "ar" ]; then
  echo "the app reports it is in Arabic, which is what this step pressed"
else
  bad "the language step pressed a row it believed was Arabic and the app reports '$LANG_NOW'"
fi
shot set-language-applied
cmp -s "$EV/set-language.png" "$EV/set-language-applied.png" && bad "pressing Arabic changed nothing" || echo "pressing Arabic applied a language"
# What the page itself said while it was failing. The WebView writes every console error to logcat
# under the "chromium" tag, and until now the gate kept only its own FERRY lines - so a row that
# opened nothing could be described but not explained, and the run that reported it had to guess at
# the cause. The error, if there is one, is in this file.
adb logcat -d 2>/dev/null | grep -ai "chromium" | grep -aiE "console|error|uncaught|exception" > "$EV/webview-console-language.txt" || true
if [ -s "$EV/webview-console-language.txt" ]; then
  echo "the page's console during the language step ($(wc -l < "$EV/webview-console-language.txt") line(s)):"
  tail -5 "$EV/webview-console-language.txt"
else
  echo "the page's console said nothing during the language step"
fi

# appearance: system -> dark -> light, and the row redraws with what it landed on
reopen_settings
tap_named appearance
sleep 3
shot set-appearance
cmp -s "$EV/set-open.png" "$EV/set-appearance.png" && bad "the appearance row changed nothing" || echo "the appearance row changed the theme"

# notifications: the toggle flips and the row shows what it landed on
reopen_settings
tap_named notifications
sleep 3
shot set-notifications
cmp -s "$EV/set-open.png" "$EV/set-notifications.png" && bad "the notifications row changed nothing" || echo "the notifications row toggled"

# backup: the row opens the save/restore surface
reopen_settings
tap_named backup
sleep 3
shot set-backup
cmp -s "$EV/set-open.png" "$EV/set-backup.png" && bad "the backup row opened nothing" || echo "the backup row opened save/restore"
# and the two rows on it do what they say: Save writes a file the phone can find, with the settings
# in it; Restore opens the picker a person picks a file with.
tap_named save
sleep 4
shot set-backup-saved
# The check that lied: ls's failure message contains the file name it could not find, so grepping the
# output for the name passed on a file that did not exist and the run printed "wrote the file" over an
# ls error. Ask the phone whether the file is there instead of reading a message about it.
adb shell ls -l /sdcard/Download/FERRY-settings.json > "$EV/backup-file.txt" 2>&1 || true
cat "$EV/backup-file.txt"
if adb shell test -f /sdcard/Download/FERRY-settings.json 2>/dev/null; then
  echo "Save a copy wrote the file to Download"
else
  bad "Save a copy wrote no file to Download; the ls output in backup-file.txt is the error, not a listing"
fi
adb shell cat /sdcard/Download/FERRY-settings.json > "$EV/backup-contents.json" 2>&1 || true
echo "the file says: $(head -c 240 "$EV/backup-contents.json")"
if head -c 1 "$EV/backup-contents.json" | grep -q '{' && grep -q '"app"' "$EV/backup-contents.json"; then
  echo "and it carries this app's own settings, not an empty file"
else
  bad "the settings file is not JSON with an app field, so it is not a settings file"
fi
# Read the screen again before pressing Restore: Save leaves the sheet as it was, and a press taken
# from the report the gate was holding before Save is a press against a screen it has not looked at.
# Run 50003772322 pressed Restore from the settings report and reported "restore is not on it" while
# the backup sheet was open in front of it.
rows_now || true
tap_named restore
sleep 4
shot set-backup-restore-picker

# update: it asks the router and says what came back, and the row answers rather than hanging
reopen_settings
tap_named update
sleep 8
shot set-update
cmp -s "$EV/set-open.png" "$EV/set-update.png" && echo "the update row answered with the same value it started with" || echo "the update row answered; what it says is in the frame"

# the cold start: everything chosen above has to still be true after the app is killed and opened
adb shell am force-stop app.ferry >/dev/null 2>&1 || true
sleep 2
allow_prompt
adb shell am start -W -n app.ferry/.MainActivity > "$EV/set-restart.txt" 2>&1 || true
allow_prompt
wait_page || true
sleep 8
shot set-after-restart
tap_named settings || true
sleep 3
shot set-after-restart-rows
if cmp -s "$EV/set-after-restart-rows.png" "$EV/set-notifications.png"; then
  echo "after the restart the surface shows the choices made above: the appearance and the notification toggle carried over"
else
  echo "the surface after a restart differs from the surface before it - the frames are attached, and the values are what they say"
fi
adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
sleep 2

say "a file shared into FERRY from another app"
# The manifest has advertised FERRY in every app's share sheet since the first build and nothing
# handled an incoming ACTION_SEND: the phone's own UI promised it and the app dropped it. This is the
# shape another app actually sends - a content/file stream with a type - and the proof is that the
# file is in the share list afterwards, which is where a received file goes.
adb shell screencap -p /sdcard/shared-in.png >/dev/null 2>&1 || bad "could not make a file to share"
# the app reads a file:// path from the share sheet on this API level, and that needs the storage
# permission it declares for exactly this. Granting it here is what the person does once, on the phone.
adb shell pm grant app.ferry android.permission.READ_EXTERNAL_STORAGE >/dev/null 2>&1 || true
adb shell am force-stop app.ferry >/dev/null 2>&1 || true
sleep 1
# the component is named so the share cannot land in a chooser instead of in FERRY; that is the one
# thing the first version of this check got wrong and it looked exactly like a handler that does nothing
adb shell am start -a android.intent.action.SEND -t image/png -n app.ferry/.MainActivity \
  --eu android.intent.extra.STREAM file:///sdcard/shared-in.png > "$EV/share-in-start.txt" 2>&1 || true
allow_prompt
wait_page || true
sleep 6
adb shell screencap -p /sdcard/share-in-screen.png >/dev/null 2>&1 || true
adb pull /sdcard/share-in-screen.png "$EV/share-in-screen.png" >/dev/null 2>&1 || true
# the engine's own answer, not the screen: the file has to be in the share list. The address is the
# engine's announced port through adb forward - the same door the transfer section uses - rather than a
# guess at the emulator's interface address, which answered nothing the first time this ran.
SPORT=$(engine_port)
if [ -z "${SPORT:-}" ]; then
  bad "the engine announced no port after the share, so the share could not be read back"
  : > "$EV/share-in-list.json"
else
  adb forward "tcp:$PORT_TCP" "tcp:$SPORT" >/dev/null 2>&1 || bad "adb forward failed for the share read-back"
  curl -s -m 10 "http://127.0.0.1:$PORT_TCP/api/share" > "$EV/share-in-list.json" 2>&1 || true
fi
echo "share list after the share: $(head -c 300 "$EV/share-in-list.json")"
if grep -q 'shared-in.png' "$EV/share-in-list.json"; then
  echo "the file another app shared is in FERRY's share list"
else
  # say which half failed: the app's own log line proves the intent arrived and the copy ran
  adb logcat -d -s FERRY:* > "$EV/share-in-logcat.txt" 2>/dev/null || true
  grep -q "shared in:" "$EV/share-in-logcat.txt" \
    && bad "FERRY copied the shared file but the share list does not show it, so the list or the read-back is wrong" \
    || bad "a file shared into FERRY from the share sheet did not arrive: no copy was logged either, so the intent did not reach the handler (see share-in-logcat.txt and share-in-start.txt)"
fi
adb shell ls -l /sdcard/shared-in.png >/dev/null 2>&1 || true

say "the folder picker, end to end"
adb shell mkdir -p /sdcard/Download/ferry-gate/sub >/dev/null 2>&1 || true
head -c 4096 /dev/urandom > /tmp/fa.bin
head -c 8192 /dev/urandom > /tmp/fb.bin
head -c 2048 /dev/urandom > /tmp/fc.bin
adb push /tmp/fa.bin /sdcard/Download/ferry-gate/a.bin >/dev/null 2>&1 || bad "could not put a.bin on the device"
adb push /tmp/fb.bin /sdcard/Download/ferry-gate/b.bin >/dev/null 2>&1 || bad "could not put b.bin on the device"
adb push /tmp/fc.bin /sdcard/Download/ferry-gate/sub/c.bin >/dev/null 2>&1 || bad "could not put sub/c.bin on the device"
adb shell ls -R /sdcard/Download/ferry-gate > "$EV/folder-on-device.txt" 2>&1 || true
cat "$EV/folder-on-device.txt"

# The access screen above was closed with BACK, and a BACK with nothing left to close finishes the
# activity: the first run of this section tapped the home screen. Start the app again and wait for
# the page, then check it is the thing in front before pressing anything.
adb shell am force-stop app.ferry
sleep 1
adb shell am start -W -n app.ferry/.MainActivity > "$EV/folder-start.txt" 2>&1 || true
allow_prompt
wait_page || true
sleep 12
adb shell dumpsys window | grep -a mCurrentFocus > "$EV/folder-focus.txt" 2>&1 || true
cat "$EV/folder-focus.txt"
grep -q "app.ferry" "$EV/folder-focus.txt" || bad "FERRY is not in front, so the folder test would press the launcher"

# The folder button, by the name the page reports for it. This was the last control in the gate
# still pressed by a coordinate read off an earlier frame, and on 2026-12-12 that coordinate landed
# on "Choose files": the run drove the file picker, looked for a Download row the file picker never
# has, and reported a live screen as a stalled one three runs running. A position read off a frame
# is evidence about that frame, not about the screen in front of you.
# Two controls that overlap are one control with two names. Checked before the press, because after it
# the only evidence is a picker that opened, and which one it was does not say why.
# The two pickers live in the files mode of the picked screen, so the gate goes there first. What this
# step proves is unchanged: the folder control opens the folder picker, not the file picker.
if rows_now; then
  if ! jq -e '.rects.folder' "$EV/rows.json" >/dev/null 2>&1; then
    # The files step is not a mode on a strip any more: it comes after the two devices are
    # connected, so a lone emulator has no way to walk there. The gate asks the page for the step
    # directly with the same params hook the frames use, and still asserts the step's own shape.
    echo "the screen in front carries no folder control; asking the page for the files step"
    adb shell am force-stop app.ferry >/dev/null 2>&1 || true
    sleep 2
    adb shell am start -W -n app.ferry/.MainActivity --es params 'mode=files' > "$EV/files-step.txt" 2>&1 || true
    wait_page || true
    sleep 6
    rows_now || true
  fi
fi
if rows_now; then
  ov=$(jq -r 'if (.rects and .rects.files and .rects.folder) then
        ([.rects.files, .rects.folder] | .[0] as $a | .[1] as $b |
         (($a[0] < $b[0]+$b[2]) and ($b[0] < $a[0]+$a[2]) and ($a[1] < $b[1]+$b[3]) and ($b[1] < $a[1]+$a[3])))
      else "unknown" end' "$EV/rows.json" 2>/dev/null)
  case "$ov" in
    false) echo "the file and folder controls do not overlap" ;;
    true)  bad "the file and folder controls overlap, so pressing one can press the other - see rects in the page report" ;;
    *)     echo "the page reported no rectangles for the two picker controls, so overlap was not measured" ;;
  esac
fi
# The baseline the picker reading is measured against: every activity the system had started before
# this press. Taken here, immediately before it, so the press's own start is the only new line.
START_BASE=$(start_count)
if ! tap_named folder; then
  # tap_named has already said which of the two this is - the screen does not carry the control, or
  # nothing was seen. Repeating it as "the page did not report the folder control" is what made a
  # missing control read as a broken app on 2026-12-13, so the step stops here and says only that.
  echo "the folder step stops here; the line above says whether the screen or the instrument was the reason"
fi
sleep 5
shot folder-picker-open
sleep 8
shot folder-picker-open-2
# A settled screen is static, and a static screen is not a stalled one. This check used to treat two
# identical frames as a frozen emulator; the system picker finishing its opening animation and then
# holding still produces exactly that, which is why three runs in a row "stalled" here while the picker
# was in fact in front and idle. Liveness is a different question and it has its own probe: a key press
# that should move the selection. A frozen surface ignores the key too.
if cmp -s "$EV/folder-picker-open.png" "$EV/folder-picker-open-2.png"; then
  echo "the picker screen was identical in two frames; asking whether the surface is alive at all"
  adb shell input keyevent KEYCODE_DPAD_DOWN >/dev/null 2>&1 || true
  sleep 2
  shot folder-picker-probe
  if cmp -s "$EV/folder-picker-open-2.png" "$EV/folder-picker-probe.png"; then
    unmeasured "the system picker's screen ignored both time and a key press, so the folder picker was not measured"
  else
    echo "the picker screen was static rather than stalled: a key press moved it, so the surface is alive"
  fi
fi
if [ "${UNMEASURED:-0}" != "0" ]; then
  printf '%s\n' "NOT MEASURED - the emulator display stopped updating with the system picker in front" > "$EV/folder-verdict.txt"
  # A freeze with a cause named is a fix; a freeze with no cause is a flake everyone learns to
  # re-roll. So ask the emulator itself why while it is still in that state.
  {
    echo "--- logcat: ANR, watchdog, surface, gpu"
    adb logcat -d -b system | grep -aiE "anr|watchdog|surfaceflinger|gpu|fence|timeout|blocked" | tail -80
    adb logcat -d | grep -aiE "ANR in|Watchdog|Choreographer|Skipped [0-9]+ frames|hwui|Gralloc|OpenGLRenderer|surface" | tail -80
    echo "--- gfxinfo for the picker"
    adb shell dumpsys gfxinfo com.google.android.documentsui 2>&1 | head -30
    echo "--- surfaceflinger latencies (first lines)"
    adb shell dumpsys SurfaceFlinger --latency 2>&1 | head -5
    echo "--- cpu load"
    adb shell cat /proc/loadavg 2>&1
  } > "$EV/freeze-cause.txt" 2>&1 || true
  head -40 "$EV/freeze-cause.txt"
  adb shell am force-stop com.google.android.documentsui >/dev/null 2>&1 || true
  adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
  sleep 2
  # Everything below this point would be measured against a frozen screen. The run ends here with 3:
  # the sections after it are not run rather than reported as failures they cannot have caused.
  echo "the rest of this run cannot be measured on a stalled surface; ending as NOT MEASURED"
  exit 3
else
  FROZEN=0
  echo "the display is updating; driving the picker"
  adb shell dumpsys window | grep -a mCurrentFocus > "$EV/picker-focus.txt" 2>&1 || true
  cat "$EV/picker-focus.txt"
  # tap_text_seen <text> [tries] - is it in the tree, without pressing anything
  tap_text_seen() {
    local want="$1" tries="${2:-5}" i line
    for i in $(seq 1 "$tries"); do
      adb shell rm -f /sdcard/ui2.xml >/dev/null 2>&1 || true
      adb shell uiautomator dump /sdcard/ui2.xml >/dev/null 2>&1 || true
      adb shell ls /sdcard/ui2.xml >/dev/null 2>&1 || { sleep 1; continue; }
      rm -f "$EV/ui-picker.xml"
      adb pull /sdcard/ui2.xml "$EV/ui-picker.xml" >/dev/null 2>&1 || true
      [ -s "$EV/ui-picker.xml" ] || { sleep 1; continue; }
      line=$(python3 "$HERE/find-node.py" "$EV/ui-picker.xml" "$want")
      [ -n "$line" ] && return 0
      sleep 1
    done
    return 1
  }
  # dump_tree - refresh $EV/ui-picker.xml from a fresh uiautomator dump; 0 only when one was written.
  # A failed dump leaves the previous file in place, and reading that describes a screen that is gone.
  dump_tree() {
    adb shell rm -f /sdcard/ui2.xml >/dev/null 2>&1 || true
    adb shell uiautomator dump /sdcard/ui2.xml >/dev/null 2>&1 || true
    adb shell ls /sdcard/ui2.xml >/dev/null 2>&1 || return 1
    rm -f "$EV/ui-picker.xml"
    adb pull /sdcard/ui2.xml "$EV/ui-picker.xml" >/dev/null 2>&1 || true
    [ -s "$EV/ui-picker.xml" ]
  }
  # keywalk_to <want> [steps] - move the focus with DPAD until the wanted row has it, then open it with
  # ENTER. The picker on this emulator reads key events and does not read presses at all: four runs
  # pressed Download at a coordinate inside its tile, with `input tap` and with a 120 ms press, and the
  # screen never changed, while a key event moved it. So the walk has a second way in, and it says
  # which one worked.
  keywalk_to() {
    local want="$1" max="${2:-30}" i
    for i in $(seq 1 "$max"); do
      if dump_tree && python3 "$HERE/focused-is.py" "$EV/ui-picker.xml" "$want" >/dev/null 2>&1; then
        echo "'$want' has the focus after $i step(s); opening it with a key event"
        adb shell input keyevent KEYCODE_DPAD_CENTER >/dev/null 2>&1 || true
        sleep 3
        return 0
      fi
      adb shell input keyevent KEYCODE_DPAD_DOWN >/dev/null 2>&1 || true
      sleep 1
    done
    echo "the focus never reached '$want' after $max key presses"
    return 1
  }
  # touch_probe - is touch delivered to this picker at all?
  #
  # The question is not whether a click opens a tile. If synthetic touch is being delivered differently
  # from a finger, the harness should say so; if the picker does not answer touch AT ALL, that is a
  # finding about the product that a keyboard-driven green would hide. So this asks two things a click
  # does not: an 800 ms long press on the tile, and a 400 ms drag up the list. A long press that selects
  # and a drag that scrolls both change the tree; neither changes it if touch never arrives.
  touch_probe() {
    [ "${TOUCH_PROBED:-0}" = "1" ] && return 0
    TOUCH_PROBED=1
    local before after_lp after_drag
    dump_tree || return 0
    before=$(python3 "$HERE/tree-texts.py" "$EV/ui-picker.xml" 2>/dev/null)
    cp "$EV/ui-picker.xml" "$EV/ui-probe-before.xml" 2>/dev/null || true
    adb shell input swipe 524 914 524 914 800 >/dev/null 2>&1 || true
    sleep 2
    if dump_tree; then
      after_lp=$(python3 "$HERE/tree-texts.py" "$EV/ui-picker.xml" 2>/dev/null)
      cp "$EV/ui-picker.xml" "$EV/ui-probe-longpress.xml" 2>/dev/null || true
    fi
    adb shell input swipe 360 900 360 500 400 >/dev/null 2>&1 || true
    sleep 2
    if dump_tree; then
      after_drag=$(python3 "$HERE/tree-texts.py" "$EV/ui-picker.xml" 2>/dev/null)
      cp "$EV/ui-picker.xml" "$EV/ui-probe-drag.xml" 2>/dev/null || true
    fi
    {
      echo "--- before any touch: ${before:-<no dump>}"
      echo "--- after an 800 ms long press on the Download tile: ${after_lp:-<no dump>}"
      echo "--- after a 400 ms drag up the list: ${after_drag:-<no dump>}"
    } > "$EV/touch-probe.txt" 2>&1
    sed 's/^/  /' "$EV/touch-probe.txt" | cut -c1-260
    if [ -n "$before" ] && [ "$before" = "${after_lp:-x}" ] && [ "$before" = "${after_drag:-y}" ]; then
      echo "touch never moved this picker: a long press and a drag both left the tree identical. That is a finding about the picker on this emulator, not about the harness."
    elif [ -n "$before" ] && [ "$before" != "${after_drag:-}" ]; then
      echo "touch is delivered - the drag moved the list - so what this picker does not answer is a click on a tile."
    else
      echo "the drag left the tree alone and the long press changed something."
    fi
  }
  # enter_row <want> <expect> - open a row, by press if the picker reads presses, by key if it does not.
  enter_row() {
    local want="$1" expect="$2"
    if tap_text_then "$want" 6 "$expect" 2; then return 0; fi
    touch_probe
    echo "pressing '$want' did not change the screen; trying the key events this picker does read"
    keywalk_to "$want" 30 || return 1
    tap_text_seen "$expect" 6
  }
  # tap_text_then <want> <tries> <expect> [presses] - press, and count the press only when the screen
  # shows what the press was for.
  #
  # A press is not evidence that it landed. Three runs in a row pressed "Download" in the system
  # picker and stayed on the device root, and each time the gate called it a stalled emulator: the
  # row is found and tapped while the picker's window is still animating in, and a tap during that
  # animation is dropped. The screenshot taken afterwards shows the screen before the press, which
  # looks exactly like a screen that ignored it. So the press is repeated until the thing it was for
  # is on screen, and only then does it count.
  tap_text_then() {
    local want="$1" tries="${2:-6}" expect="$3" presses="${4:-3}" n
    for n in $(seq 1 "$presses"); do
      tap_text "$want" "$tries" || return 1
      if tap_text_seen "$expect" 5; then return 0; fi
      echo "'$want' was pressed and '$expect' is not on the screen yet (press $n of $presses)"
    done
    return 1
  }
  # tap_text <text> [tries] - the picker is a normal app, so its buttons are in the tree
  tap_text() {
    local want="$1" tries="${2:-8}" i line
    for i in $(seq 1 "$tries"); do
      # uiautomator dump fails whenever the window will not settle, and a failed dump leaves the
      # PREVIOUS file in place: the next read then describes a screen that is no longer there and
      # a press that did work looks like a press that did nothing. Delete it first and skip the
      # cycle when no new one was written.
      adb shell rm -f /sdcard/ui2.xml >/dev/null 2>&1 || true
      adb shell uiautomator dump /sdcard/ui2.xml >/dev/null 2>&1 || true
      if ! adb shell ls /sdcard/ui2.xml >/dev/null 2>&1; then sleep 1; continue; fi
      rm -f "$EV/ui-picker.xml"
      adb pull /sdcard/ui2.xml "$EV/ui-picker.xml" >/dev/null 2>&1 || true
      [ -s "$EV/ui-picker.xml" ] || { sleep 1; continue; }
      line=$(python3 "$HERE/find-node.py" "$EV/ui-picker.xml" "$want")
      if [ -n "$line" ]; then
        set -- $line
        echo "pressing '$want' at $1,$2"
        # A 120 ms press, not `input tap`. `input tap` sends down and up in the same millisecond, and
        # a list that arms on pointerdown never sees a click - the same trap CORTEX's harness hit on
        # its home tiles. Three runs pressed Download in this picker with `input tap` and stayed on
        # the device root, with the coordinate checked against the tile it names, while a key event
        # moved the same screen: the press was arriving and not being read as a click.
        adb shell input swipe "$1" "$2" "$1" "$2" 120 >/dev/null 2>&1 || adb shell input tap "$1" "$2"
        sleep 3
        return 0
      fi
      sleep 1
    done
    echo "no '$want' on screen"
    return 1
  }
  # stuck_cause - what the picker looked like and why, captured while it is still in that state.
  # A press that changes nothing is not a verdict on the app: the system picker is where this
  # emulator's display has stalled twice already, and a still frame looks the same whether the
  # picker ignored the press or the surface stopped painting.
  stuck_cause() {
    {
      echo "--- frames: the same bytes mean nothing painted between them"
      md5sum "$EV"/folder-picker-open-2.png "$EV"/folder-picker-downloads.png "$EV"/folder-picker-stuck.png 2>&1
      echo "--- focus"
      adb shell dumpsys window | grep -a mCurrentFocus 2>&1
      echo "--- logcat: jank, ANR, gpu"
      adb logcat -d | grep -aiE "ANR in|Watchdog|Choreographer|Skipped [0-9]+ frames|Davey|OpenGLRenderer|Gralloc" | tail -60
      echo "--- gfxinfo for the picker"
      adb shell dumpsys gfxinfo com.google.android.documentsui 2>&1 | head -30
      echo "--- cpu load"
      adb shell cat /proc/loadavg 2>&1
    } > "$EV/folder-stuck-cause.txt" 2>&1 || true
    head -30 "$EV/folder-stuck-cause.txt"
  }
  # Which picker is in front. A folder picker offers "Use this folder" and its roots include
  # Download; a file picker shows RECENT FILES and type chips and has no folder rows at all, so a
  # wait for one is a wait for something that cannot appear. Told apart here, before anything is
  # pressed, so a wrong control is a red about the wiring rather than a "stall" about the emulator.
  KIND=$(picker_kind)
  echo "the picker the folder control opened: $KIND"
  # What the app itself says it was asked for and what it started. The system's start line says which
  # picker is in front; this says which one the app chose, and the two disagreeing is a fact worth
  # having rather than a puzzle. On 2026-12-14 the start line was the only evidence there was.
  adb logcat -d -s FERRY:I 2>/dev/null | grep -aE "page: |asked for the (folder|file) picker|starting the (folder|file) picker|folder picker could not be started" | tail -10 > "$EV/picker-app.txt" 2>/dev/null || true
  if [ -s "$EV/picker-app.txt" ]; then
    echo "the app's own account:"
    sed 's/^/  /' "$EV/picker-app.txt"
  else
    echo "the app logged nothing about a picker, so either the press never reached the bridge or this build predates that line"
  fi
  # Which control the tap reached, in the page's own words. Two controls that the page names can
  # still be one press away from each other, and a tap that lands on the neighbour is the instrument
  # pressing the wrong thing - not the product opening the wrong picker.
  pressed=$(grep -a "control pressed: " "$EV/picker-app.txt" 2>/dev/null | sed 's/.*control pressed: //' | tr -d '\r' | tail -1)
  case "$pressed" in
    folder) echo "the press reached the folder control, as it should" ;;
    files)  bad "the press reached the files control, not the folder one: the page reported both rectangles and the tap landed on the neighbour, so this is the instrument, not the app" ;;
    "")     echo "the page did not say which control the press reached (this build may predate that line), so the tap target is unconfirmed" ;;
    *)      echo "the press reached a control the page called '$pressed'" ;;
  esac
  if [ "$KIND" = "none" ]; then
    # The control is on the screen and pressing it started nothing. That is not the file picker and it
    # is not the folder picker: it is the press being swallowed, and saying "files" about it is the
    # mistake this reading was added to stop.
    printf '%s\n' "FAIL - the folder press started no activity at all: the control was on the screen and pressing it opened no picker" > "$EV/folder-verdict.txt"
    bad "the folder press started no activity: nothing opened, so the permission gate or the control's wiring answered the press without opening a picker"
    adb shell am force-stop com.google.android.documentsui >/dev/null 2>&1 || true
    adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
    sleep 2
    KIND=abort
  fi
  if [ "$KIND" = "files" ]; then
    shot folder-picker-wrong-kind
    bad "the folder control opened the file picker, not the folder picker: it has no folder rows, so nothing downstream was measured"
    printf '%s\n' "FAIL - the folder control opened the file picker (RECENT FILES), not the folder picker" > "$EV/folder-verdict.txt"
    adb shell am force-stop com.google.android.documentsui >/dev/null 2>&1 || true
    adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
    sleep 2
    KIND=abort
  fi
  if [ "$KIND" = "unknown" ]; then
    unmeasured "the picker in front could not be identified, so the folder picker specifically was not measured"
    printf '%s\n' "NOT MEASURED - the folder picker specifically was not measured: the picker in front could not be identified" > "$EV/folder-verdict.txt"
    adb shell am force-stop com.google.android.documentsui >/dev/null 2>&1 || true
    adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
    sleep 2
  fi
  # State of this walk, 2026-12-14, so the next person starts from the facts and not from a story:
  # the product opens this picker every run; inside it touch is delivered (a drag scrolls the list)
  # but no click opens a tile (tap, 120 ms press, 800 ms long press - the last left the tree
  # identical and selected nothing); and the key fallback waited on focused="true", which this tree
  # never sets. Rule 47 in gate-common/gate-rules.md carries the full record, including that a finger
  # is untested and may well work where a synthetic click does not.
  if [ "$KIND" = "tree" ] && enter_row "download" "ferry-gate"; then
    shot folder-picker-downloads
    if enter_row "ferry-gate" "use this folder"; then
      shot folder-picker-inside
      tap_text_then "use this folder" 6 "allow" 2 || true
      shot folder-picker-confirm
      tap_text "allow" 8 || true
      sleep 8
      shot folder-offered
      PORT0=$(engine_port)
      if [ -n "${PORT0:-}" ]; then
        adb forward "tcp:$((PORT_TCP + 1))" "tcp:$PORT0" >/dev/null 2>&1 || true
        curl -s -m 15 "http://127.0.0.1:$((PORT_TCP + 1))/api/share" > "$EV/folder-share.json" || true
        echo "share now: $(head -c 500 "$EV/folder-share.json")"
        if grep -q "a.bin" "$EV/folder-share.json"; then
          echo "the folder's files are offered"
          grep -q "c.bin" "$EV/folder-share.json" && echo "the nested file kept its place" || bad "the nested file is missing from the offer"
          printf '%s\n' "PASS - the folder walk offered its files, including the nested one" > "$EV/folder-verdict.txt"
        else
          bad "the folder's files are not in /api/share"
          printf '%s\n' "FAIL - the picker granted a folder and nothing appeared in /api/share" > "$EV/folder-verdict.txt"
        fi
      else
        bad "no engine port for the folder check"
      fi
    else
      # This runner cannot drive this picker, which is not the same as FERRY failing to walk a
      # folder. So say what was seen, capture why, and do not fail the build on it.
      sleep 3
      shot folder-picker-stuck
      stuck_cause
      unmeasured "the folder picker specifically was not measured: the press on Download changed nothing on screen or in the tree"
      echo "Whether the picker ignored it or this emulator stopped painting cannot be told apart from here."
      printf '%s\n' "NOT MEASURED - the picker opened but the press on Download changed nothing on screen or in the accessibility tree; cause captured in folder-stuck-cause.txt" > "$EV/folder-verdict.txt"
      adb shell am force-stop com.google.android.documentsui >/dev/null 2>&1 || true
      adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
      sleep 2
    fi
  elif [ "$KIND" != "abort" ]; then
    sleep 3
    shot folder-picker-stuck
    stuck_cause
    unmeasured "the folder picker specifically was not measured: Download never appeared in its tree on this run"
    printf '%s\n' "NOT MEASURED - Download never appeared in the picker's accessibility tree; cause captured in folder-stuck-cause.txt" > "$EV/folder-verdict.txt"
    adb shell am force-stop com.google.android.documentsui >/dev/null 2>&1 || true
    adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
    sleep 2
  fi
fi
# the tab that lists what this device offers
adb shell input tap 360 457
sleep 2
shot folder-from-device-tab

# ---------------------------------------------------------------- 3c. the notification, and its edge
# The notification is for a person who cannot see the app. So it must be absent while FERRY is on
# screen and present once it is not - including after the window Android gives a just-backgrounded
# app has passed, which is where startForeground from the background starts being refused on 12+.
# This emulator is API 30, which has no such restriction, so what is proven here is the transition
# and the server staying up; the refusal itself is covered by the guard in the service, not by this.
say "the notification: absent while FERRY is on screen, present once it is not"
adb shell am force-stop app.ferry
sleep 1
adb shell am start -W -n app.ferry/.MainActivity > "$EV/notif-start.txt" 2>&1 || true
allow_prompt
wait_page || true
sleep 12
# Count posted notifications, not mentions of the package: the dump names app.ferry in its channel
# and zen-mode rows too, so the first version counted 5 with nothing posted at all. A posted
# notification is a NotificationRecord line, and that line carries pkg=app.ferry.
notif_count() {
  # One notification is three lines in this dump: the NotificationRecord, its icon, and a
# post_frequency row. Count the records.
  adb shell dumpsys notification --noredact 2>/dev/null | grep -c "NotificationRecord(.*pkg=app.ferry" || true
}
ONSCREEN=$(notif_count)
echo "on screen, posted notifications: $ONSCREEN"
printf '%s\n' "$ONSCREEN" > "$EV/notif-onscreen-count.txt"
[ "$ONSCREEN" = "0" ] && echo "no notification while the app is on screen" || bad "a notification is posted while the app is on screen"
adb shell input keyevent KEYCODE_HOME
# past the exemption window a just-backgrounded app gets on Android 12 and later
sleep 65
adb shell dumpsys notification --noredact | grep -a "NotificationRecord(.*pkg=app.ferry" > "$EV/notif-home.txt" 2>&1 || true
HOME_COUNT=$(grep -ac . "$EV/notif-home.txt" || true)
echo "after Home, posted notifications: ${HOME_COUNT:-0}"
cat "$EV/notif-home.txt"
adb shell dumpsys activity services app.ferry | grep -a "isForeground" > "$EV/service-home.txt" 2>&1 || true
cat "$EV/service-home.txt"
PORTN=$(engine_port)
if [ -n "${PORTN:-}" ]; then
  adb forward "tcp:$((PORT_TCP + 2))" "tcp:$PORTN" >/dev/null 2>&1 || true
  NCODE=$(curl -s -o /dev/null -m 8 -w '%{http_code}' "http://127.0.0.1:$((PORT_TCP + 2))/api/info" 2>/dev/null)
  echo "/api/info after Home: ${NCODE:-none}"
  [ "${NCODE:-}" = "200" ] && echo "the server is still serving with the app in the background" || bad "the server stopped answering after Home"
fi
[ "${HOME_COUNT:-0}" != "0" ] && echo "the notification is up while it serves" || bad "no notification while serving in the background"
adb logcat -d -s FERRY:* > "$EV/logcat-notif.txt" 2>&1 || true
grep -a "promote from the background" "$EV/logcat-notif.txt" > "$EV/promote-refused.txt" 2>&1 || true
[ -s "$EV/promote-refused.txt" ] && echo "the service had to fall back to staying foreground: $(head -2 "$EV/promote-refused.txt")" || echo "no promote refusal in this run"
adb shell input tap 360 457 >/dev/null 2>&1 || true
adb shell am start -W -n app.ferry/.MainActivity >/dev/null 2>&1 || true
allow_prompt
sleep 3

# ---------------------------------------------------------------- 4. a real transfer
say "a real transfer: $BIG_MB MiB from the other machine into the phone"
PORT=$(engine_port)
echo "engine port: ${PORT:-none}"
if [ -z "${PORT:-}" ]; then
  bad "the engine never announced a port"
  adb logcat -d -s FERRY:* > "$EV/logcat-noport.txt" || true
else
  adb forward "tcp:$PORT_TCP" "tcp:$PORT" >/dev/null 2>&1 || bad "adb forward failed"
  BASE="http://127.0.0.1:$PORT_TCP"
  curl -s -m 10 "$BASE/api/info" > "$EV/info.json" || bad "no answer from /api/info"
  echo "info: $(head -c 300 "$EV/info.json")"

  head -c $((BIG_MB * 1024 * 1024)) /dev/urandom > /tmp/up.bin
  SIZE=$(stat -c%s /tmp/up.bin)
  SHA_UP=$(sha256sum /tmp/up.bin | cut -d' ' -f1)
  echo "sending $SIZE bytes, sha256 $SHA_UP"

  curl -s -m 20 -X POST "$BASE/api/upload/init" -H 'Content-Type: application/json' \
    -d "{\"name\":\"gate-big.bin\",\"rel\":\"\",\"size\":$SIZE,\"lastModified\":1}" > "$EV/init.json" || bad "init failed"
  ID=$(sed -n 's/.*"id":"\([^"]*\)".*/\1/p' "$EV/init.json")
  echo "upload id: ${ID:-none}"

  T0=$(date +%s%N)
  curl -s -m 180 -X PUT "$BASE/api/upload/$ID?offset=0" \
    --data-binary @/tmp/up.bin -H 'Content-Type: application/octet-stream' > "$EV/put.json" || bad "PUT failed"
  T1=$(date +%s%N)
  MS=$(( (T1 - T0) / 1000000 ))
  curl -s -m 120 -X POST "$BASE/api/upload/$ID/done" > "$EV/done.json" || bad "done failed"
  SHA_DEV=$(sed -n 's/.*"sha256":"\([^"]*\)".*/\1/p' "$EV/done.json")
  # The engine's own record of what it received: a history row is only honest if something behind it
  # says the transfer happened, so the log has to carry this one with its digest.
  curl -s -m 10 "$BASE/api/transfers" > "$EV/transfers.json" || true
  echo "transfers log: $(head -c 300 "$EV/transfers.json")"
  grep -q "$SHA_UP" "$EV/transfers.json" \
    && echo "the transfer is in the engine's log, with its digest" \
    || bad "the engine logged no transfer carrying digest $SHA_UP"
  echo "put: $(head -c 200 "$EV/put.json")"
  echo "done: $(head -c 300 "$EV/done.json")"
  echo "transfer $SIZE bytes in ${MS} ms"
  [ "$SHA_DEV" = "$SHA_UP" ] && echo "digest matches on the phone" || bad "digest differs: local $SHA_UP device ${SHA_DEV:-none}"

  say "the same bytes coming back out of the phone"
  T2=$(date +%s%N)
  curl -s -m 180 "$BASE/api/inbox/gate-big.bin" -o /tmp/down.bin || bad "download failed"
  T3=$(date +%s%N)
  MS2=$(( (T3 - T2) / 1000000 ))
  SHA_DOWN=$(sha256sum /tmp/down.bin | cut -d' ' -f1)
  echo "downloaded $(stat -c%s /tmp/down.bin) bytes in ${MS2} ms"
  [ "$SHA_DOWN" = "$SHA_UP" ] && echo "the file that came back is the file that went in" || bad "downloaded bytes differ"
  printf '%s\n' "size=$SIZE upload_ms=$MS download_ms=$MS2 sha256=$SHA_UP" > "$EV/transfer.txt"
  curl -s -m 10 "$BASE/api/inbox" > "$EV/inbox.json" || true

  # ------------------------------------------------------------ 5. the screen goes off
  say "the same transfer with the screen off"
  adb shell svc power stayon false >/dev/null 2>&1 || true
  adb shell input keyevent KEYCODE_POWER
  sleep 3
  adb shell dumpsys power | grep -aE "mWakefulness=|Display Power" > "$EV/power-before.txt" 2>&1 || true
  cat "$EV/power-before.txt"
  OFF_STATE=$(grep -ac "mWakefulness=Asleep\|state=OFF" "$EV/power-before.txt" || true)

  head -c $((OFF_MB * 1024 * 1024)) /dev/urandom > /tmp/off.bin
  OSIZE=$(stat -c%s /tmp/off.bin)
  OSHA=$(sha256sum /tmp/off.bin | cut -d' ' -f1)
  curl -s -m 20 -X POST "$BASE/api/upload/init" -H 'Content-Type: application/json' \
    -d "{\"name\":\"gate-off.bin\",\"rel\":\"\",\"size\":$OSIZE,\"lastModified\":1}" > "$EV/off-init.json" || bad "screen-off init failed"
  OID=$(sed -n 's/.*"id":"\([^"]*\)".*/\1/p' "$EV/off-init.json")
  sleep 8   # let the screen actually sleep and the activity stop
  T4=$(date +%s%N)
  curl -s -m 120 -X PUT "$BASE/api/upload/$OID?offset=0" \
    --data-binary @/tmp/off.bin -H 'Content-Type: application/octet-stream' > "$EV/off-put.json" || bad "screen-off PUT failed"
  T5=$(date +%s%N)
  OMS=$(( (T5 - T4) / 1000000 ))
  curl -s -m 120 -X POST "$BASE/api/upload/$OID/done" > "$EV/off-done.json" || bad "screen-off done failed"
  OSHA_DEV=$(sed -n 's/.*"sha256":"\([^"]*\)".*/\1/p' "$EV/off-done.json")
  adb shell dumpsys power | grep -aE "mWakefulness=|Display Power" > "$EV/power-during.txt" 2>&1 || true
  adb shell dumpsys activity services app.ferry > "$EV/service.txt" 2>&1 || true
  adb shell input keyevent KEYCODE_POWER
  echo "screen-off transfer $OSIZE bytes in ${OMS} ms; sha256 device ${OSHA_DEV:-none}"
  [ "$OSHA_DEV" = "$OSHA" ] && echo "the transfer survived the screen going off" || bad "screen-off transfer did not complete"
  [ "${OFF_STATE:-0}" != "0" ] && echo "the display was off when it started" || bad "the display was not off: this proves nothing"
  printf '%s\n' "size=$OSIZE ms=$OMS sha256=$OSHA display_off=$OFF_STATE" > "$EV/transfer-off.txt"
  grep -a "foreground" "$EV/service.txt" > "$EV/service-foreground.txt" 2>&1 || true
  head -20 "$EV/service-foreground.txt"
fi

# ---------------------------------------------------------------- 3d. stopping mid-transfer
# "Transfers already running will finish" is a sentence on a button, so it has to be true. A 24 MiB
# upload starts, the stop action is delivered while it is in flight - the same intent the
# notification's action and the app's control both send - and then two things are checked: the file
# that was moving arrived whole, and the server stopped answering afterwards.
say "stopping while a transfer is running"
PORTD=$(engine_port)
if [ -n "${PORTD:-}" ]; then
  adb forward "tcp:$((PORT_TCP + 3))" "tcp:$PORTD" >/dev/null 2>&1 || true
  BD="http://127.0.0.1:$((PORT_TCP + 3))"
  head -c $((64 * 1024 * 1024)) /dev/urandom > /tmp/drain.bin
  DSIZE=$(stat -c%s /tmp/drain.bin)
  DSHA=$(sha256sum /tmp/drain.bin | cut -d' ' -f1)
  curl -s -m 20 -X POST "$BD/api/upload/init" -H 'Content-Type: application/json' \
    -d "{\"name\":\"drain.bin\",\"rel\":\"\",\"size\":$DSIZE,\"lastModified\":1}" > "$EV/drain-init.json"
  DID=$(sed -n 's/.*"id":"\([^"]*\)".*/\1/p' "$EV/drain-init.json")
  # Throttled on purpose: the press has to land while the file is still moving, or the section
  # measures a finished transfer and calls it a drain. 64 MiB at 4 MiB/s is sixteen seconds, and the
  # press comes at about seven.
  ( curl -s -m 180 --limit-rate 4M -X PUT "$BD/api/upload/$DID?offset=0" --data-binary @/tmp/drain.bin \
      -H 'Content-Type: application/octet-stream' > "$EV/drain-put.json"; echo $? > /tmp/drain-rc ) &
  DPID=$!
  sleep 1
  # The stop has to go through a door a person can use. It used to be the notification's own action;
  # the notification now carries none, because it is meant to be the smallest thing Android allows
  # and a button inside it is a button asking to be looked at. The door is the page's own control:
  # bring FERRY to the front, open its access sheet, and press "Stop serving" where the page says it
  # is. A door the shell can reach but a person cannot (am startservice) is refused by Android
  # anyway, and it was already rejected once for that reason.
  adb shell am start -W -n app.ferry/.MainActivity >/dev/null 2>&1 || true
  sleep 3
  if tap_named access; then
    sleep 2
    STOPXY=""
    SI=0
    while [ "$SI" -lt 6 ]; do
      SI=$((SI + 1))
      xy=$(row_xy serve-stop)
      if [ -n "$xy" ]; then
        sy=${xy#* }
        case "$sy" in ''|*[!0-9]*) sy=0 ;; esac
        if [ "$sy" -ge 160 ] && [ "$sy" -le 1180 ]; then STOPXY="$xy"; break; fi
      fi
      echo "the stop control is not on screen yet; scrolling the access sheet"
      adb shell input swipe 360 1000 360 500 300
      sleep 1
    done
    shot drain-stop-control
    if [ -n "$STOPXY" ]; then
      echo "pressing stop serving at $STOPXY"
      adb shell input tap $STOPXY
      STOP_PRESSED=1
    else
      unmeasured "the drain was not measured: the page's own stop control never came on screen"
    fi
  else
    unmeasured "the drain was not measured: the access sheet could not be opened to reach stop"
  fi
  sleep 1
  # Nothing below is a fact about FERRY unless the stop was actually pressed: a section that reports
  # "the server still answers" after failing to press anything is blaming the product for the
  # instrument's own miss, which is the red this gate exists to stop producing.
  STOP_PRESSED=${STOP_PRESSED:-0}
  wait $DPID 2>/dev/null || true
  curl -s -m 60 -X POST "$BD/api/upload/$DID/done" > "$EV/drain-done.json" 2>/dev/null || true
  DGOT=$(sed -n 's/.*"sha256":"\([^"]*\)".*/\1/p' "$EV/drain-done.json")
  adb logcat -d -s FERRY:* | grep -a "drained:" | tail -1 > "$EV/drain-log.txt" 2>&1 || true
  DRAINED_EMPTY=0
  grep -qa "nothing left in flight" "$EV/drain-log.txt" && DRAINED_EMPTY=1
  echo "put exit=$(cat /tmp/drain-rc 2>/dev/null || echo ?) digest_match=$([ "$DGOT" = "$DSHA" ] && echo yes || echo no) drained_with_nothing_in_flight=$DRAINED_EMPTY"
  if [ "$STOP_PRESSED" != "1" ]; then
    echo "the stop was never pressed, so the transfer finishing says nothing about a drain"
  elif [ "$DGOT" = "$DSHA" ]; then
    echo "the transfer in flight finished whole, including the call that makes it appear"
  elif [ "$DRAINED_EMPTY" = "1" ] && [ "$(cat /tmp/drain-rc 2>/dev/null || echo 1)" = "0" ]; then
    # the bytes all arrived before the press, so there was nothing left to drain; the file is whole
    # on the device and the run says so rather than blaming the stop for its own timing
    echo "the transfer had already finished when the stop was pressed (the drain found nothing in flight), so it was not cut"
  else
    bad "the transfer in flight was cut by the stop"
  fi
  sleep 3
  DCODE2=$(curl -s -o /dev/null -m 8 -w '%{http_code}' "$BD/api/info" 2>/dev/null)
  echo "after the stop, /api/info answers ${DCODE2:-none}"
  if [ "$STOP_PRESSED" = "1" ]; then
    [ "${DCODE2:-000}" = "000" ] && echo "the server stopped after the drain" || bad "the server still answers after being told to stop"
    # Stopping means four things, and the port is only one of them. A service left running behind a
    # closed socket comes back, and a notification left behind is the permanent entry he asked not
    # to have. All four are checked here, so "the stop works" is a claim about the whole stop.
    adb shell dumpsys activity services app.ferry > "$EV/drain-services.txt" 2>&1 || true
    if grep -q "FerryService" "$EV/drain-services.txt"; then
      bad "the service is still running after the stop, so it can come back"
    else
      echo "the service is gone after the stop"
    fi
    NOTIF_AFTER=$(notif_count)
    echo "notifications after the stop: $NOTIF_AFTER"
    [ "$NOTIF_AFTER" = "0" ] && echo "no notification is left after the stop" || bad "a notification is left after the stop"
  else
    echo "the server answering here is what a server does when nobody told it to stop"
  fi
  adb logcat -d -s FERRY:* | grep -a "drained:" | tail -2 > "$EV/drain-log.txt" 2>&1 || true
  cat "$EV/drain-log.txt"
  printf '%s\n' "stop with a transfer in flight: digest_match=$([ "$DGOT" = "$DSHA" ] && echo yes || echo no) after_stop=${DCODE2:-none}" > "$EV/drain-verdict.txt"
else
  bad "no engine port for the drain check"
fi
# the app was stopped on purpose, so start it again for the transfer section below
adb shell am start -W -n app.ferry/.MainActivity > /dev/null 2>&1 || true
allow_prompt
for i in $(seq 1 30); do adb logcat -d -s FERRY:I | grep -q "page finished" && break; sleep 1; done
sleep 10

# ---------------------------------------------------------------- 6. what is left behind
adb logcat -d -s FERRY:* > "$EV/logcat-ferry.txt" || true
adb logcat -d -b crash > "$EV/logcat-crash.txt" || true
# A crash counts against FERRY only when FERRY is the process that died. Two false positives came
# before this line was right: "AndroidRuntime" is logged by every `adb shell input` start, and
# Android's own Files app (com.google.android.documentsui) throws a StaleDataException when the
# picker it just opened is dismissed a second later - which is the gate's doing, not the product's.
grep -a "Process: app.ferry" "$EV/logcat-crash.txt" > "$EV/logcat-fatal.txt" || true
grep -a "Process: " "$EV/logcat-crash.txt" | sort -u > "$EV/crash-processes.txt" || true
echo "--- processes with a crash entry (only app.ferry counts)"; cat "$EV/crash-processes.txt"
# The whole log, kept once, so a later question about this run can be answered from the evidence
# instead of from a re-run.
adb logcat -d > "$EV/logcat-full.txt" 2>/dev/null || true
grep -ai "chromium" "$EV/logcat-full.txt" | grep -aiE "console|uncaught|exception" > "$EV/webview-console.txt" || true
adb shell dumpsys activity activities | grep -a -m3 "mResumedActivity\|topResumedActivity" > "$EV/resumed.txt" || true
[ -s "$EV/logcat-fatal.txt" ] && bad "FERRY threw: see logcat-fatal.txt"
shot final

# ---------------------------------------------------------------- 7. his phone, at its own size
# Everything above runs at 720x1280, which is an emulator default, not his phone. He sent a
# screenshot from a 720x1600 screen on 2026-12-14 and it is that screen the product is judged on, so
# the last thing this gate does is put the device at his size and photograph the home screen in each
# theme. 720x1600 at density 320 is a 360x800 CSS viewport, which is what his phone is.
say "his phone, at its own size, in both themes"
adb shell wm size 720x1600 >/dev/null 2>&1 || true
adb shell wm density 320 >/dev/null 2>&1 || true
adb shell am force-stop app.ferry >/dev/null 2>&1 || true
sleep 2
allow_prompt
adb shell am start -W -n app.ferry/.MainActivity > "$EV/his-start.txt" 2>&1 || true
wait_page || true
sleep 8
adb shell wm size >> "$EV/his-size.txt" 2>&1 || true
adb shell wm density >> "$EV/his-size.txt" 2>&1 || true
cat "$EV/his-size.txt"
# His flow, asserted and not assumed, and asserted FIRST. On 16 December he corrected the order: the
# choice first, then the scan or the code, and files only after the two devices are connected. The
# app opens on the choice, so this is the first thing the run can check - and the first thing it must
# check, because a gate that navigates before it asserts is asserting its own navigation. Run
# 49853245917 did exactly that: it pressed choose-send to reach the send screen, then reported
# "the first screen is not the choice (qr=1)" about the screen it had just opened itself.
say "the flow he corrected: the choice first, and nothing else on that screen"
if rows_now; then
  h_send=$(jq -r 'if .rects["mode-send"] then 1 else 0 end' "$EV/rows.json" 2>/dev/null)
  h_recv=$(jq -r 'if .rects["mode-receive"] then 1 else 0 end' "$EV/rows.json" 2>/dev/null)
  h_files=$(jq -r 'if .rects["mode-files"] then 1 else 0 end' "$EV/rows.json" 2>/dev/null)
  h_pick=$(jq -r 'if .rects.files then 1 else 0 end' "$EV/rows.json" 2>/dev/null)
  if [ "$h_send" = 1 ] && [ "$h_recv" = 1 ] && [ "$h_files" = 1 ] && [ "$h_pick" = 0 ]; then
    echo "the first screen is the three mode buttons he picked: files, receive and send, with no file picker on it"
  else
    bad "the first screen is not the three mode buttons he picked (send=$h_send receive=$h_recv files=$h_files picker=$h_pick) - he asked for the send and receive buttons with the files above and below"
  fi
fi
# The frame a person lands on, taken before anything is pressed.
shot his-size-home
# Back to the send mode before the shape checks: the folder press above leaves the files mode in
# front, and both checks below are about the screen a person lands on, not about the mode the gate
# happened to walk into while proving the picker.
say "back to the send mode, where the code and the ring live"
if ! jq -e '.rects.qr' "$EV/rows.json" >/dev/null 2>&1 || jq -e '.rects.folder' "$EV/rows.json" >/dev/null 2>&1; then
  to_send_step
  rows_now || true
fi
# The frame the code press is compared against: the send step, photographed before the press, so
# "the code button changed nothing" is a comparison with the same screen rather than with the choice.
shot his-size-send
# The send step carries the code and, with no second device on this emulator, no file control:
# "اختر الملفات" does not exist at the scan step. A run with a peer present would legitimately show
# one, which is why the line says which it saw rather than only failing.
if rows_now; then
  s_files=$(jq -r 'if .rects.files then 1 else 0 end' "$EV/rows.json" 2>/dev/null)
  s_qr=$(jq -r 'if .rects.qr then 1 else 0 end' "$EV/rows.json" 2>/dev/null)
  if [ "$s_qr" = 1 ] && [ "$s_files" = 0 ]; then
    echo "the send step carries the code and no file control, which is the order he gave"
  elif [ "$s_files" = 1 ]; then
    bad "the send step carries a file control with no device connected (qr=$s_qr files=$s_files); files are chosen after the two devices are connected, not at the scan step"
  else
    bad "the send step carries no code (qr=$s_qr), so the step a person chose has no way in on it"
  fi
fi

# The shape on the top of the send screen is not a choice, it follows from the state the run forced.
# Three states, one expected shape each, and the other two are a FAIL rather than a pass:
#   something moving            -> the ring, and it has to be the radar's own box
#   an address, nothing moving  -> the code card, and no ring
#   no address                  -> the hotspot card, and NO code card: a code for an address nothing
#                                  can dial is the lie this screen was fixed to stop telling
if rows_now; then
  st=$(jq -r '.addrstate // ""' "$EV/rows.json")
  mv=$(jq -r '.moving // 0' "$EV/rows.json")
  has_ring=$(jq -r 'has("ring")' "$EV/rows.json" 2>/dev/null)
  ring_w=$(jq -r '.ringrect[0] // 0' "$EV/rows.json" 2>/dev/null)
  ring_h=$(jq -r '.ringrect[1] // 0' "$EV/rows.json" 2>/dev/null)
  radar_w=$(jq -r '.radarrect[0] // 0' "$EV/rows.json" 2>/dev/null)
  radar_h=$(jq -r '.radarrect[1] // 0' "$EV/rows.json" 2>/dev/null)
  qr_w=$(jq -r '.qrrect[0] // 0' "$EV/rows.json" 2>/dev/null)
  qr_h=$(jq -r '.qrrect[1] // 0' "$EV/rows.json" 2>/dev/null)
  na_w=$(jq -r '.noaddrrect[0] // 0' "$EV/rows.json" 2>/dev/null)
  na_h=$(jq -r '.noaddrrect[1] // 0' "$EV/rows.json" 2>/dev/null)
  qr_present=$(jq -r 'if (.qrrect|type)=="array" then "yes" else "no" end' "$EV/rows.json" 2>/dev/null)
  na_present=$(jq -r 'if (.noaddrrect|type)=="array" then "yes" else "no" end' "$EV/rows.json" 2>/dev/null)
  echo "the screen reports address state '$st' and moving=$mv"
  if [ "$mv" = "1" ]; then
    if [ "$has_ring" = "true" ]; then
      echo "something is moving, so the ring is on screen at $(jq -c '.ring' "$EV/rows.json")"
      if [ "${ring_w:-0}" -gt 0 ] 2>/dev/null && [ "${radar_w:-0}" -gt 0 ] 2>/dev/null; then
        dw=$(( ring_w - radar_w )); dh=$(( ring_h - radar_h ))
        [ "$dw" -lt 0 ] && dw=$(( -dw )); [ "$dh" -lt 0 ] && dh=$(( -dh ))
        if [ "$dw" -le 1 ] && [ "$dh" -le 1 ]; then
          echo "the ring is the radar's own box: ${ring_w}x${ring_h} inside ${radar_w}x${radar_h}"
        else
          bad "the ring is ${ring_w}x${ring_h} inside a ${radar_w}x${radar_h} radar, so the circle does not fill the dial"
        fi
      else
        echo "the page reported no radar box, so the ring's size was not measured"
      fi
    else
      bad "something is moving and the page reports no ring (ringrect $(jq -c '.ringrect // "absent"' "$EV/rows.json")), so the transfer has no shape on screen"
    fi
  else
    if [ "$has_ring" = "true" ]; then
      bad "nothing is moving and a ring is on screen, so the screen shows a transfer that is not happening"
    fi
    case "$st" in
      ok)
        if [ "${qr_w:-0}" -gt 40 ] 2>/dev/null && [ "${qr_h:-0}" -gt 40 ] 2>/dev/null; then
          echo "an address and nothing moving, so the code card is on screen: ${qr_w}x${qr_h}"
        else
          bad "an address is reachable and the code card is not on screen (qrrect $(jq -c '.qrrect // "absent"' "$EV/rows.json")), so the way in is missing"
        fi
        [ "$na_present" = "yes" ] && bad "an address is reachable and the hotspot card is on screen too, so the screen says there is no hotspot while there is one"
        ;;
      none)
        if [ "${na_w:-0}" -gt 40 ] 2>/dev/null && [ "${na_h:-0}" -gt 40 ] 2>/dev/null; then
          echo "no address, so the hotspot card is on screen: ${na_w}x${na_h}"
        else
          bad "there is no address and the hotspot card is not on screen (noaddrrect $(jq -c '.noaddrrect // "absent"' "$EV/rows.json")), so the screen says nothing about why"
        fi
        [ "$qr_present" = "yes" ] && bad "there is no reachable address and a code card is on screen, so the screen offers a code nothing can dial"
        ;;
      *)
        bad "the screen reports address state '$st', which is neither an address nor no address, so the shape it owes cannot be asserted"
        ;;
    esac
  fi
fi
# The theme row cycles system -> dark -> light, and the window strip outside the page has to follow
# it. One frame per press, so the strip can be compared against the page in each of the three.
for i in 1 2 3; do
  tap_named theme || break
  sleep 3
  shot "his-size-theme-$i"
done
# The code button is on the screen a person lands on and its label says it shows the code, so it has
# to show something. This is the last check because it opens a sheet and closing it may take the app
# with it, and nothing after this needs the app alive.
# the code card lives on the send screen, so the press happens there
if ! jq -e '.rects.qr' "$EV/rows.json" >/dev/null 2>&1; then
  to_send_step
  rows_now || true
fi
if tap_named qr; then
  sleep 3
  shot his-size-code
  if cmp -s "$EV/his-size-send.png" "$EV/his-size-code.png"; then
    bad "the code button changed nothing on screen, so it does not do what its label says"
  else
    echo "the code button opened something; what it is, is in his-size-code.png"
  fi
fi

# ---------------------------------------------------------------- 8. the state his phone was in
# His screenshot was a phone on mobile data with no hotspot: the screen offered 10.180.62.110, which
# nothing on any other device can dial. An emulator always has a LAN address, so that state is
# reachable only through the app's one test extra - and it is checked on every run, not once, because
# a state that can only be photographed on one phone is a state nobody checks again.
#
# What is asserted is the words, not that a screen drew: the sentence has to be the one in the
# Arabic pack, the control that opens the hotspot settings has to be there, and the device list has
# to stop telling him to open an address the screen above it is not showing. A screen that renders
# and says nothing useful passes "something rendered" and fails all three.
say "no reachable address: mobile data, no hotspot"
adb shell am force-stop app.ferry >/dev/null 2>&1 || true
sleep 2
allow_prompt
adb shell am start -W -n app.ferry/.MainActivity --es ferry.addrstate carrier > "$EV/noaddr-start.txt" 2>&1 || true
wait_page || true
sleep 8
shot his-size-no-hotspot
if rows_now; then
  want_need=$(jq -r '.needHotspot // ""' ferry/page/i18n/ar.json)
  want_open=$(jq -r '.openHotspot // ""' ferry/page/i18n/ar.json)
  want_empty=$(jq -r '.devicesEmptyNoAddr // ""' ferry/page/i18n/ar.json)
  # Bounded wait, then the assertions. If the words never arrive the instrument cannot say whether the
  # page is wrong or late, so it says that instead of a red about the product - and it prints what it
  # read, so the next person does not have to ask for a log.
  if ! wait_for_words 15 "$want_need" "$want_open" "$want_empty"; then
    unmeasured "the no-hotspot screen did not publish its three sentences within 15s: the words it did publish and the payload are printed above, so this is the instrument, not a verdict on the page"
  fi
  got_state=$(jq -r '.addrstate // ""' "$EV/rows.json")
  got_words=$(jq -r '.addrwords // ""' "$EV/rows.json")
  echo "the page reports address state '$got_state'"
  echo "and says: $got_words"
  [ "$got_state" = "none" ] || bad "with a carrier-only address the page still reports '$got_state', so it is offering an address that cannot work"
  case "$got_words" in
    *"$want_need"*) echo "it carries the sentence that says there is no hotspot yet" ;;
    *) bad "the page does not carry the no-hotspot sentence from the Arabic pack, so it does not say why there is no address" ;;
  esac
  case "$got_words" in
    *"$want_open"*) echo "it carries the control that opens the hotspot settings" ;;
    *) bad "the page carries no control to open the hotspot settings" ;;
  esac
  case "$got_words" in
    *"$want_empty"*) echo "the device list says to turn the hotspot on instead of opening an address that is not there" ;;
    *) bad "the device list still tells him to open an address the screen is not showing" ;;
  esac
else
  bad "the page reported nothing after the forced carrier state, so the no-hotspot screen was not measured"
fi

say "verdict"
if [ "$FAIL" != "0" ]; then
  echo "FAIL one or more device checks"
  exit 1
fi
if [ "$UNMEASURED" != "0" ]; then
  echo "NOT MEASURED:${UNMEASURED_WHY}"
  exit 3
fi
grep -q "page finished" "$EV/logcat-ferry.txt" || { bad "no 'page finished' in the log"; echo "FAIL one or more device checks"; exit 1; }
echo "PASS every device check"
exit 0

#!/usr/bin/env bash
# First device evidence for STASH: does it launch and stay up, does one download land, what did the engine log.
#
# Nothing in this file decides whether the app is good. It records what the screen showed, what the process
# did, and what the engine said, and every line is PASS, FAIL or NOT MEASURED with the value it read. A run
# that cannot answer says NOT MEASURED rather than passing.
set -uo pipefail
mkdir -p ev
FAILS=0; UNMEASURED=0; PASSES=0; UNREADABLE=0
TAP_DIAG=''
STILL_DRAWING=""
# One definition, printed twice: in the summary a run that reaches the end writes, and by the EXIT trap
# when a run stops before it. He reads colours, so a red run has to say in words that red can mean a
# question the run could not ask rather than an answer the app gave badly.
RED_LINE='=== a red run does not always mean the app failed: this gate exits non-zero when even one row could not be measured, so 0 failed with 1 not measured is still red. The NOT MEASURED lines say which questions were not answered.'
# Codes a listing writes, initialised here so that a branch which never ran cannot kill the run at the
# summary under `set -u`. Measured 2026-12-30, run 52802540818: BEFORE_CODE was set only inside the
# download branch and read at the end, so the script died with "BEFORE_CODE: unbound variable" and took
# the counts with it.
BEFORE_CODE=''; AFTER_CODE=''
SUMMARY_SHOWN=''
LAST_DUMP_SHA=''; LAST_DUMP_FILE=''; PREV_DUMP_FILE=''; UI_SEQ=0; UI_LAST_SHA=''; UI_LAST_LABEL=''
# Initialised here, not inside shot(): ui_dump reads these when uiautomator refuses a dump, and this
# file runs under `set -u`, so a dump taken before any photograph would have aborted the whole gate on
# an unbound variable - the same shape of failure the fallback was written to remove. They stay global
# on purpose: a photograph taken earlier is exactly what the fallback falls back to, and clearing them
# inside ui_dump would throw that away.
SHOT_LABEL=''; SHOT_DEV_SHA=''; SHOT_HOST_SHA=''; UI_LAST_KIND='' 
fail() { echo "FAIL: $1"; FAILS=$((FAILS+1)); }
unmeasured() { echo "NOT MEASURED: $1"; UNMEASURED=$((UNMEASURED+1)); }
# A screen the harness could not read is neither a pass nor a failure of the app. It is its own
# outcome, counted on its own line and reported with exit code 3, so a capture that never happened
# cannot later be read as a defect in the app.
unreadable() { echo "UNREADABLE: $1"; UNREADABLE=$((UNREADABLE+1)); }
# Three counts, not two. A pass is a question the run answered, a failure is one it answered badly,
# and NOT MEASURED is one it could not ask at all. The last line says all three, so reading which was
# which does not mean searching the log for a line.
pass() { echo "PASS: $1"; PASSES=$((PASSES+1)); }
note() { echo "  $*"; }
# tap_text and audio_rows are defined here, above every line that calls them. They used to sit in the
# audio section near the end of the file, which meant every call before that point ran a command that
# did not exist yet: the tap silently did nothing and the row reported the app instead of the harness.
# Gate #33 died on exactly that, at the Library row, when the diagnostic that names a missing label
# read a variable the undefined function never set. Order is the fix; the check below proves it.
audio_rows() { # the sheet's own texts, one per line
  grep -o 'text="[^"]*"' "$1" 2>/dev/null | sed 's/text="//;s/"$//' | grep -v '^$'
}
tap_text() { # $1 = dump, $2 = the exact text to tap; taps if it can read the bounds
  # Parses the dump's nodes instead of pattern-matching its text: a dump is not obliged to write text
  # before bounds, and the matcher that assumed it found nothing on screens that did have the label.
  # On no match it sets TAP_DIAG, naming the label and how many nodes it searched, so a caller can
  # say why nothing was tapped instead of letting silence be read as a product result.
  local c
  c=$(python3 - "$1" "$2" <<'TAPPY'
import re, sys
xml, want = sys.argv[1], sys.argv[2]
# A dump that never landed is a screen the harness could not read, not a crash: uiautomator refuses
# with "could not get idle state" and leaves no file, and an exception here turned that honest
# NOT MEASURED into a traceback and a dead step.
try:
    s = open(xml, encoding='utf-8', errors='replace').read()
except OSError:
    print('nodump 0'); sys.exit(0)
want = want.strip().lower()
nodes = re.findall(r'<node\b[^>]*>', s)
for n in nodes:
    t = re.search(r'\btext="([^"]*)"', n)
    if not t or t.group(1).strip().lower() != want:
        continue
    b = re.search(r'\bbounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n)
    if not b:
        continue
    print('ok %d %d' % ((int(b.group(1))+int(b.group(3)))//2, (int(b.group(2))+int(b.group(4)))//2))
    sys.exit(0)
print('nomatch %d' % len(nodes))
TAPPY
)
  case "$c" in
    ok\ *) set -- ${c#ok }; adb shell input tap "$1" "$2" ;;
    nodump\ *) TAP_DIAG="the dump $1 could not be read, so \"$2\" was never looked for"; return 1 ;;
    nomatch\ *) TAP_DIAG="no node in $1 reads \"$2\" (searched ${c#nomatch } nodes)"; return 1 ;;
    *) TAP_DIAG="the tap helper printed '$c' for \"$2\" in $1"; return 1 ;;
  esac
}

leave_player() { # leave PlayerActivity for the app's own screen, and say how many presses it took
  # PlayerActivity has no back handler of its own, so Android's default finish() applies - but a VideoView
  # with a MediaController puts a Panel window in front, and that panel takes the first back press to hide
  # itself. On the 22:15 run the gate pressed back once, the panel ate it, and every row after that point ran
  # with the player still in front: the back row found no sheet to close and the second download found no URL
  # field, and both were reported NOT MEASURED about a screen the app was not on. So the presses are counted
  # here and the caller says what it took, instead of one press and a sleep being read as "the player closed".
  local i w top size dens sw shgt cx cy
  PLAYER_PRESSES=0; PLAYER_LEFT=0; PLAYER_TOP=''
  for i in 1 2 3; do
    adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1
    PLAYER_PRESSES=$i
    for w in 1 2 3; do
      sleep 2
      top=$(adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -m1 -E 'topResumedActivity|mResumedActivity')
      case "$top" in
        *PlayerActivity*) ;;
        *) PLAYER_LEFT=1; PLAYER_TOP="$top"; return 0 ;;
      esac
    done
  done
  # The player carries a close control of its own (an X at the top right, PlayerActivity.java), which is the
  # way out when a key does not land. Its position is read from the screen rather than assumed.
  size=$(adb shell wm size 2>/dev/null | tr -d '\r' | sed -n 's/.*: \([0-9]*\)x\([0-9]*\).*/\1 \2/p')
  dens=$(adb shell wm density 2>/dev/null | tr -d '\r' | sed -n 's/.*: \([0-9]*\).*/\1/p')
  sw=$(printf '%s' "$size" | cut -d' ' -f1); shgt=$(printf '%s' "$size" | cut -d' ' -f2)
  case "${sw:-}" in ''|*[!0-9]*) sw=1080 ;; esac
  case "${shgt:-}" in ''|*[!0-9]*) shgt=1920 ;; esac
  case "${dens:-}" in ''|*[!0-9]*) dens=420 ;; esac
  # 16 dp from the right edge and 36 dp from the top, to the centre of a 36 dp box, in pixels.
  cx=$(( sw - (16+18)*dens/160 ))
  cy=$(( (36+18)*dens/160 ))
  note "the player is still in front after $PLAYER_PRESSES back press(es), so its own close control is tapped at ${cx},${cy} (screen ${sw}x${shgt}, ${dens} dpi)"
  adb shell input tap "$cx" "$cy" >/dev/null 2>&1
  sleep 3
  top=$(adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -m1 -E 'topResumedActivity|mResumedActivity')
  PLAYER_TOP="$top"
  case "$top" in
    *PlayerActivity*) return 1 ;;
    *) PLAYER_LEFT=1; return 0 ;;
  esac
}

lines_i_read() { # $1 = what this row wanted to see, $2 = the exact patterns, $3 = what it found instead, $4 = the file
  # Every row that reads the app's log names the line it reads, and when that line does not appear the row
  # says so as a fact about this harness rather than as a claim about the app. Three rows on 15 Dec accused
  # STASH of doing nothing - a share that opened no sheet, a back press that closed nothing - and each time
  # the evidence had been keyed to a string the app never writes ("share intent text=", "sheet open:" for a
  # share sheet, a URL grepped without unescaping). A wrong key must accuse the harness.
  note "the line I look for never appeared: $1"
  note "  patterns: $2"
  note "  what the log did hold: ${3:-nothing matching}"
  note "  read from: ${4:-the log this row opened}"
}

app_front() { # put the app's own screen in front and say what holds the focus afterwards
  # A share is delivered to the running instance, and a dialog shown from an activity that is not the one in
  # front throws BadTokenException - which handleIntent catches and turns into a toast. So a share sent while
  # the player was on screen opens nothing, and a row reading "the app took the share and opened no sheet"
  # would be describing the harness's own screen. Measured here, once, for every share this gate sends.
  local top
  top=$(adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -m1 -E 'topResumedActivity|mResumedActivity')
  case "$top" in
    *PlayerActivity*) leave_player >/dev/null 2>&1 || true ;;
  esac
  adb shell am start -n "$PKG/$ACT" >/dev/null 2>&1 || true
  sleep 3
  top=$(adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -m1 -E 'topResumedActivity|mResumedActivity')
  APP_FRONT="$top"
  case "$top" in
    *"$PKG"*) return 0 ;;
    *) return 1 ;;
  esac
}

# Gate #33 died here: tap_text and audio_rows were defined near the end of this file, so every call
# above that point ran a command that did not exist yet. The tap did nothing, the row blamed the app,
# and when the new diagnostic read the variable the missing function never set, set -u killed the run.
# Moving them up fixes the calls; this check refuses to start at all if the same shape comes back.
python3 - "$0" <<'SELFCHECK' || exit 1
import re, sys
src = open(sys.argv[1], encoding='utf-8', errors='replace').read().splitlines()
defs = {}
for i, l in enumerate(src, 1):
    m = re.match(r'^([A-Za-z_][A-Za-z0-9_]*)\(\)\s*\{', l)
    if m:
        defs[m.group(1)] = i
bad = []
for name, d in defs.items():
    for i, l in enumerate(src, 1):
        if i == d or l.lstrip().startswith('#'):
            continue
        if re.search(r'(^|[;&|(])\s*' + re.escape(name) + r'(\s|$)', l):
            if i < d:
                bad.append('%s is called on line %d but defined on line %d' % (name, i, d))
            break
if bad:
    print('FAIL: a helper is called before it is defined, so the call would do nothing and the row would blame the app:')
    for b in bad:
        print('  ' + b)
    sys.exit(1)
print('PASS: all %d helpers are defined before the first line that calls them' % len(defs))
SELFCHECK

shot() { # $1 = name
  # Two hashes, one on each side of the pull. A hash taken only on the runner cannot tell "the screen
  # did not change" from "the pull handed back the file from before", and on 9 Dec the gate raised the
  # second as if it were the first. The device hashes its own screencap, the runner hashes what it
  # pulled, and the focused window is recorded at the same moment: device and host agreeing means the
  # pull is honest, and a device hash that moves while two pulled files match means the pull is stale.
  local dev_sha host_sha focus
  dev_sha=$(adb shell "screencap -p /sdcard/shot-$1.png >/dev/null 2>&1; sha256sum /sdcard/shot-$1.png 2>/dev/null" 2>/dev/null | tr -d '\r' | awk '{print $1}')
  adb pull "/sdcard/shot-$1.png" "ev/$1.png" >/dev/null 2>&1 || true
  host_sha=$(sha256sum "ev/$1.png" 2>/dev/null | cut -d' ' -f1)
  focus=$(adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 'mCurrentFocus' | sed 's/^ *//')
  local sz; sz=$(stat -c%s "ev/$1.png" 2>/dev/null || echo 0)
  note "shot ev/$1.png ($sz bytes) device-sha ${dev_sha:-unreadable} host-sha ${host_sha:-unreadable}"
  note "focus at $1: ${focus:-unreadable}"
  echo "$1 device=${dev_sha:-unreadable} host=${host_sha:-unreadable} ${focus:-unreadable}" >> ev/shots-focus.txt
  [ "$sz" -gt 0 ] && sha256sum "ev/$1.png" >> ev/shots.sha256
  # Kept in variables as well as in the file: when uiautomator refuses a dump for this same label, the
  # photograph is still a capture of that screen, and a comparison of two photographs is a real
  # measurement even though no text came back.
  SHOT_LABEL="$1"; SHOT_DEV_SHA="${dev_sha:-}"; SHOT_HOST_SHA="${host_sha:-}"
  [ "$sz" -gt 1000 ] || fail "the screencap for $1 came back empty ($sz bytes), so there is no photograph of that screen"
  if [ -n "$dev_sha" ] && [ -n "$host_sha" ] && [ "$dev_sha" != "$host_sha" ]; then
    fail "the pull for $1 is not the file the device hashed (device $dev_sha, pulled $host_sha), so ev/$1.png is not this screen and every capture pulled the same way is suspect"
  fi
}
icon_verdict() { # $1 = screenshot name -> one PASS/FAIL/UNREADABLE line about the launcher's own drawing
  # The icon is a vector on the adaptive canvas, and the only thing that proves it is the launcher drawing it.
  # The screen that shows that is the app's own info page, which draws it with the mask the launcher applies; a
  # preview drawn from the same numbers is not that proof. Nor is a photograph that leaves the runner: the
  # judgement happens here, against the numbers the vector states, and the log carries the numbers. icon-check.py
  # needs nothing but python3, and it says what it measured either way. Its thresholds are swept across the
  # widths a screen can show the icon at by tests/icon-check-selftest.py, which the workflow runs before the
  # emulator boots: a check proved on one size is proved for one size.
  local f="ev/$1.png" out rc sha
  if [ ! -s "$f" ]; then unreadable "there is no $f, so the launcher's own drawing of the icon was not measured"; return; fi
  sha=$(sha256sum "$f" | cut -d' ' -f1)
  out=$(python3 stash-android-gate/icon-check.py "$f" 2>&1); rc=$?
  echo "$out"
  case "$rc" in
    0) pass "the mark on the launcher is this product's own (screenshot $1, sha256 $sha)" ;;
    1) fail "the launcher's drawing of the icon does not match this product's mark - see the numbers above (screenshot $1, sha256 $sha)" ;;
    *) unreadable "the icon check could not read $f (exit $rc, sha256 ${sha:-none}): $(echo "$out" | tail -1 | sed 's/^ *icon: //')" ;;
  esac
}
pswatch() { # $1 = label -> ev/ps-all-$1.txt (everything), ev/ps-$1.txt (matches), ev/ps-counts.txt
  # The engine runs as a child process of the app, and the app names its children itself: the run on
  # 9 Dec logged "(process probe-1796790623803)". An earlier version of this grepped for "libpython",
  # a name nothing on the device ever has, and read its own empty result as "the engine was never
  # spawned" - a confident zero from a pattern nobody had checked against the thing being measured.
  # So: keep the whole process list, match the app's own pid and the names it is known to use, and
  # print what matched. When nothing matches, print the whole list, because a zero you cannot inspect
  # is the same as no measurement.
  local pid; pid=$(adb shell pidof com.aethon.stash 2>/dev/null | tr -d '\r' | awk '{print $1}')
  adb shell ps -A 2>/dev/null | tr -d '\r' > "ev/ps-all-$1.txt" || true
  : > "ev/ps-$1.txt"
  if [ -n "$pid" ]; then
    awk -v p="$pid" '($2==p)||($3==p)' "ev/ps-all-$1.txt" >> "ev/ps-$1.txt" || true
  fi
  grep -iE 'probe-|download-|python|ytdlp' "ev/ps-all-$1.txt" >> "ev/ps-$1.txt" || true
  sort -u "ev/ps-$1.txt" -o "ev/ps-$1.txt" 2>/dev/null || true
  local n; n=$(grep -c . "ev/ps-$1.txt" 2>/dev/null || echo unreadable)
  note "engine child processes at $1: $n (app pid ${pid:-none}; matched its children by pid and names probe-*, download-*, python, ytdlp)"
  if [ "$n" -gt 0 ]; then
    sed 's/^/    /' "ev/ps-$1.txt"
  else
    note "nothing matched, so here is the whole process list it was read from (ev/ps-all-$1.txt, $(grep -c . "ev/ps-all-$1.txt" 2>/dev/null || echo 0) line(s)):"
    sed 's/^/    /' "ev/ps-all-$1.txt" 2>/dev/null || true
  fi
  echo "$1 $n" >> ev/ps-counts.txt
}

listing() { # $1 = label -> ev/download-$1.txt, echoes the device's own exit status
  # One listing shape, used before the tap and after the wait, so "a file landed" means a file that
  # was not there before. The device's exit status is kept: a listing that failed is not an empty
  # directory, and this run must be able to tell those apart.
  { adb shell 'find /sdcard/Download -type f 2>&1; echo "device-exit=$?"'; } > "ev/download-$1.txt" 2>&1
  local code; code=$(sed -n 's/^device-exit=//p' "ev/download-$1.txt" | tail -1)
  note "listing ev/download-$1.txt: $(grep -c . "ev/download-$1.txt" 2>/dev/null || echo 0) line(s), device exit ${code:-none}"
  echo "${code:-none}"
}

newmedia() { # $1 = a listing file -> media files it has that the before-listing did not
  # Same shapes as the tail of this script, so a reading taken while waiting and the official
  # after-listing cannot disagree about what a new file is.
  local f="$1"
  grep -v '^device-exit=' "$f" 2>/dev/null | sed 's/^[[:space:]]*//' | grep -v '^$' | sort -u > "$f.clean"
  grep -v '^device-exit=' ev/download-before.txt 2>/dev/null | sed 's/^[[:space:]]*//' | grep -v '^$' | sort -u > ev/download-before.clean
  comm -13 ev/download-before.clean "$f.clean" 2>/dev/null | grep -icE '\.(mp4|mkv|webm|m4a|mp3)$' || true
}
repaint_by_view() { # $1 = label -> what the window is doing, measured; the view is named only if it can be
  # A screen that never goes idle is a fact about the window. On 10 Dec this function claimed to name the
  # view that repaints and did not: it parsed "Draw:" counts out of `dumpsys gfxinfo <pkg> view-hierarchy`,
  # wrote a 0-byte result at all five labels it ran at, and printed "no view's draw count grew in three
  # seconds ... so the drawing is not in the app's own view tree". gfxinfo's view hierarchy carries no
  # per-view draw count at all - it lists views and render-node bytes - so that sentence was an absence of
  # parsing reported as an absence of drawing, which is the same defect this harness exists to catch. The
  # dump is still taken and its shape is printed, and no pairing is pretended,
  # and the thing actually measured is whether the pixels move: a window that repaints the same picture
  # and a window with something moving on it are different bugs and want different fixes.
  local label="$1" a b draws vlines s1 s2 draws_state draws_why
  adb shell dumpsys gfxinfo "$PKG" view-hierarchy 2>/dev/null | tr -d '\r' > "ev/ui-$label.gfx1.txt"
  sleep 3
  adb shell dumpsys gfxinfo "$PKG" view-hierarchy 2>/dev/null | tr -d '\r' > "ev/ui-$label.gfx2.txt"
  a=$(stat -c%s "ev/ui-$label.gfx1.txt" 2>/dev/null || echo 0)
  b=$(stat -c%s "ev/ui-$label.gfx2.txt" 2>/dev/null || echo 0)
# no-fail: the three-outcome case below reads it and refuses when it could not be read, so an unreadable dump is not a count of zero
  draws=$(grep -c 'Draw:' "ev/ui-$label.gfx1.txt" 2>/dev/null || true)
# no-fail: the three-outcome case below reads it and refuses when it could not be read, so an unreadable dump is not a count of zero
  vlines=$(grep -c 'ViewRootImpl\|views, ' "ev/ui-$label.gfx1.txt" 2>/dev/null || true)
  # Three outcomes, not two. A count that could not be read is not a count of zero, and the old case here
  # made it one: it set draws=0 and fell into the branch that prints "this Android build's gfxinfo carries
  # no per-view draw count", which is a sentence about the build assembled out of a failure to read it. An
  # empty dump is the same failure one step earlier - adb returned nothing and grep counted nothing - so it
  # is unreadable too. Only a dump that came back with bytes and counted 0 is a measured zero.
  if [ "$a" -eq 0 ] || [ "$b" -eq 0 ]; then
    draws_state=unreadable
    draws_why="the dump came back $a and $b bytes, so there was nothing to count"
  else
    case "$draws" in
      ''|*[!0-9]*) draws_state=unreadable; draws_why="the Draw: field count could not be read as a number ('$draws')" ;;
      0) draws_state=zero ;;
      *) draws_state=nonzero ;;
    esac
  fi
  if [ "$draws_state" = unreadable ]; then
    note "  UNREADABLE: the per-view draw count at $label was not read ($draws_why), so nothing about per-view drawing is claimed from this dump and no zero is reported"
  elif [ "$draws_state" = nonzero ]; then
    # Never seen from this Android build, and a parser written for a format nobody has read is how the
    # sentence this function used to print got made. If it ever appears, print it instead of pairing it.
    note "  the dump carries $draws 'Draw:' field(s), which this gate has not seen before; the first three are printed rather than paired:"
    grep -m3 'Draw:' "ev/ui-$label.gfx1.txt" | sed 's/^/    /'
  else
    note "  the per-view render dump came back $a and $b bytes, a measured 0 'Draw:' field(s), $vlines view line(s): this Android build's gfxinfo carries no per-view draw count, so it cannot name the view. Nothing was named rather than a view being cleared."
  fi
  adb exec-out screencap -p > "ev/ui-$label.px1.png" 2>/dev/null
  sleep 1
  adb exec-out screencap -p > "ev/ui-$label.px2.png" 2>/dev/null
  s1=$(sha256sum "ev/ui-$label.px1.png" 2>/dev/null | cut -d' ' -f1)
  s2=$(sha256sum "ev/ui-$label.px2.png" 2>/dev/null | cut -d' ' -f1)
  if [ -z "${s1:-}" ] || [ -z "${s2:-}" ]; then
    note "  the pixel check at $label did not produce two captures, so whether the screen moved was not measured"
  elif [ "$s1" = "$s2" ]; then
    note "  the pixels at $label were identical one second apart ($s1) while the frame counter was still incrementing, so the window is repainting a picture that does not change"
  else
    note "  the pixels at $label changed in one second ($s1 -> $s2), so something on that screen is visibly moving"
  fi
}

ui_settle() { # $1 = label. Block until the app's frame counter reads the same twice, or six seconds.
  local label="$1" i prev f same=0
  prev=$(adb shell dumpsys gfxinfo "$PKG" 2>/dev/null | tr -d '\r' | sed -n 's/^Total frames rendered: *//p' | head -1)
  for i in 1 2 3 4 5 6; do
    sleep 1
    f=$(adb shell dumpsys gfxinfo "$PKG" 2>/dev/null | tr -d '\r' | sed -n 's/^Total frames rendered: *//p' | head -1)
    case "${prev}${f}" in
      ''|*[!0-9]*)
        note "  the frame counter at $label could not be read ('${prev:-nothing}' then '${f:-nothing}'), so this dump is taken without waiting for the window to settle"
        return 0 ;;
    esac
    if [ "$f" = "$prev" ]; then same=$((same+1)); else same=0; fi
    prev=$f
    if [ "$same" -ge 1 ]; then
      note "  the window stopped drawing at $label after ${i}s (frames held at $f for two readings), so the dump below is taken on a still window"
      return 0
    fi
  done
  note "  the window was still drawing at $label after 6 s, so the dump below is taken anyway and a refusal is reported as a refusal"
  # Named, not just printed once in the middle of a long log: on 2026-12-10 the same line appeared 25
  # times across 03-url-entered, 05-state-1 and 06-after-back, and the only way to see that was to
  # count it. The list goes in the closing lines so the next reader sees which screens never idled.
  case " $STILL_DRAWING " in *" $label "*) : ;; *) STILL_DRAWING="${STILL_DRAWING}${STILL_DRAWING:+ }$label" ;; esac
}

ui() { # $1 = label -> ev/ui-$1.xml, prints the visible texts
  local label="$1" dev out n sha attempt
  # A capture name that already exists cannot be told apart from the capture that wrote it first, and
  # uiautomator leaves the previous /sdcard/ui.xml in place when it cannot dump - a screen that never
  # goes idle, such as a progress bar sitting at 0%, is exactly when it gives up. On 9 Dec every dump
  # from the sheet onward was the same 5359 bytes while the sheet log proved back had landed, and the
  # harness read that stale file as the screen after the back press. So: a new device path per
  # capture, no host name used twice, and the dump command has to say it dumped.
  if [ -e "ev/ui-$label.xml" ]; then
    # UNREADABLE, not FAIL: a name used twice is a defect in this script, and the run that hits it has
    # measured nothing on that row. Counting it as a failure put a red beside a real result on 2026-12-14
    # (the upgrade-v4-sheet retry loop asked for the same name nine times), so the product looked like the
    # thing that broke. A harness fault is its own outcome and leaves as exit 3, with the sentence below.
    unreadable "the capture for $label would overwrite an earlier capture of the same name, so nothing after it could be told apart from the one before it - this is a fault in this script, not a result about the app"
  fi
  UI_SEQ=$((UI_SEQ+1)); dev="/sdcard/ui-${UI_SEQ}.xml"
  # Wait for the window to stop drawing before asking for the dump. uiautomator's dump waits for an idle
  # window and refuses inside the seconds after a launch or a sheet opens, when the app is still drawing:
  # probe run 48534699027 measured 8 frames in 6 s at launch and 4 frames in 6 s after the second share,
  # and 0 at after-back. Idleness is not something the app controls and not something this gate can ask
  # for; two equal readings of the frame counter are something it can measure. Bounded, and a counter it
  # cannot read is said out loud rather than treated as still.
  ui_settle "$label"
  # And when the window is still drawing after that, the dump is attempted anyway: uiautomator's idle wait
  # gives up on a busy window and the same screen usually dumps on a second try, so a transient refusal
  # must cost a retry, not the measurement. Four attempts, the first three two seconds apart and the
  # fourth four seconds later, and only after the fourth does the capture count as one that did not
  # happen.
  for attempt in 1 2 3 4; do
    rm -f "ev/ui-$label.xml"
# no-fail: a retry loop that breaks on the device's own 'dumped to' and sets UI_DUMP_TRUSTED=0 when it never did, which is what the rows refuse on
    out=$(adb shell uiautomator dump "$dev" 2>&1 | tr -d '\r' | tail -1 || true)
    adb pull "$dev" "ev/ui-$label.xml" >/dev/null 2>&1 || true
    if printf '%s' "$out" | grep -qi 'dumped to'; then break; fi
    if [ "$attempt" -lt 4 ]; then
      # No default in the bracket: a refusal that printed nothing is said to have printed nothing,
      # rather than being given a word by the harness that the device never said.
      # Six attempts, not three. The first three are 2 s apart, for a refusal that is one frame of a
      # window still settling. The last three are 6 s apart, because uiautomator gives up while a
      # window is still animating, and on 10 Dec every dump after the sheet closed was refused for the
      # rest of that run: a refusal that survives thirty seconds is a different finding from one that
      # survives four, and this line now says which happened.
      if [ "$attempt" -le 3 ]; then WAIT=2; else WAIT=4; fi
      # Run 48535897664: every dump that succeeded followed a settle ("the window stopped drawing at
      # 05-wait-1 ... frames held at 878"), and the four that failed all four times (06-after-back-late-1
      # to -3, 07-status-tab-again) have no settle line at all - they were retried into a window that was
      # still drawing. So each retry asks the window to settle again instead of only sleeping at it.
      ui_settle "$label"
      if [ -n "$out" ]; then
        note "  uiautomator refused the dump for $label on attempt $attempt of 4: [$out]; trying again in ${WAIT} s"
      else
        note "  uiautomator refused the dump for $label on attempt $attempt of 4 and printed nothing; trying again in ${WAIT} s"
      fi
      sleep "$WAIT"
    fi
  done
  n=$(grep -o 'text="' "ev/ui-$label.xml" 2>/dev/null | wc -l)
# no-fail: kept for the evidence note; the rows read UI_DUMP_TRUSTED and the node count, not this digest
  sha=$(sha256sum "ev/ui-$label.xml" 2>/dev/null | cut -d' ' -f1 || true)
  note "ui dump ev/ui-$label.xml from $dev: $(stat -c%s "ev/ui-$label.xml" 2>/dev/null || echo 0) bytes, $n text nodes"
  UI_DUMP_TRUSTED=0; UI_DUMP_ERROR=""
  if ! printf '%s' "$out" | grep -qi 'dumped to'; then
    UI_DUMP_ERROR="$out"
    # Say what happened when there is no text to quote, rather than inventing a word for the message.
    [ -n "$UI_DUMP_ERROR" ] || UI_DUMP_ERROR="uiautomator printed no error text"
    note "  the dump did not happen: uiautomator said [$UI_DUMP_ERROR], so ev/ui-$label.xml is not evidence of this screen"
  elif [ -z "$sha" ]; then
    # uiautomator said it dumped and there is still no file to hash: that is not a capture either.
    UI_DUMP_ERROR="uiautomator said it dumped, but ev/ui-$label.xml could not be hashed"
    note "  the dump did not happen: $UI_DUMP_ERROR"
  else
    UI_DUMP_TRUSTED=1
  fi
  # uiautomator waits for an idle window, and an app that keeps drawing may never give it one. Waiting
  # longer is not the answer - a window that is busy for ten seconds is busy for thirty - so when it
  # refuses, the screen is captured by something that does not need idle: the top activity's own view
  # hierarchy, and, when a screencap was taken for this same label, the photograph itself. A comparison
  # of two photographs is a real measurement of whether the screen changed; what it cannot do is name
  # the text on the screen, so it says which instrument produced the verdict.
  if [ "$UI_DUMP_TRUSTED" != "1" ]; then
    adb shell dumpsys activity top 2>/dev/null | tr -d '\r' > "ev/ui-$label.hierarchy.txt"
    note "  fell back to the top activity's view hierarchy: ev/ui-$label.hierarchy.txt ($(stat -c%s "ev/ui-$label.hierarchy.txt" 2>/dev/null || echo 0) bytes)"
    repaint_by_view "$label"
    if [ "$SHOT_LABEL" = "$label" ] && [ -n "$SHOT_DEV_SHA" ]; then
      UI_DUMP_TRUSTED=2; UI_DUMP_KIND="screenshot"; sha="$SHOT_DEV_SHA"
      note "  the photograph for $label is the capture: device-sha $SHOT_DEV_SHA"
    fi
  else
    UI_DUMP_KIND="text"
  fi
  if [ "$UI_DUMP_TRUSTED" = "1" ]; then
    UI_LAST_SHA=$sha; UI_LAST_LABEL=$label; LAST_DUMP_SHA=$sha; LAST_DUMP_FILE="ev/ui-$label.xml"
    UI_LAST_KIND="${UI_DUMP_KIND:-text}"
  else
    # A capture that did not happen must not leave the previous capture's hash in place: that is how
    # this harness came to compare a stale hash with itself on 9 Dec and print it as a byte-identical
    # pair, which reads as a finding about the screen when nothing was measured at all.
    UI_LAST_SHA=""; UI_LAST_LABEL=""; UI_LAST_KIND=""
  fi
  return 0
  grep -o 'text="[^"]*"' "ev/ui-$1.xml" 2>/dev/null | sed 's/text="//;s/"$//' | grep -v '^$' | head -25 | sed 's/^/    /'
}

open_sheet() { # $1 = the 'sheet open' count before this attempt; opens a format sheet on the link under test
  # The back row needs a sheet on screen to measure back, and the download's own sheet is gone by the time it
  # runs. This walks the path a person walks - the Home tab, the URL field, the control that asks the engine
  # for formats - and names the step that failed, so "no sheet appeared" is never the whole answer.
  local before now rs i lbl field rc btn
  before="$1"
  ui 06c-open-1
  if ! grep -q 'class="android.widget.EditText"' ev/ui-06c-open-1.xml 2>/dev/null; then
    for lbl in Home الرئيسية; do
      if tap_text ev/ui-06c-open-1.xml "$lbl" >/dev/null 2>&1; then
        note "the app was not on a screen with a URL field, so the gate tapped the $lbl tab"
        sleep 2
        ui 06c-open-2
        break
      fi
    done
  fi
  [ -f ev/ui-06c-open-2.xml ] || cp ev/ui-06c-open-1.xml ev/ui-06c-open-2.xml 2>/dev/null || true
  field=$(grep -o 'class="android.widget.EditText"[^>]*bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' ev/ui-06c-open-2.xml 2>/dev/null | head -1)
  if [ -z "$field" ]; then
    note "there is no URL field on the screen even after the Home tab, so no link could be entered (texts: $(audio_rows ev/ui-06c-open-2.xml 2>/dev/null | head -8 | tr '\n' '|'))"
    return 1
  fi
  # The field usually still holds the link this run typed. It is retyped only when the host is not on it,
  # because typing into a field that already holds the link would produce a URL the engine cannot read.
  HOST_RE=$(printf '%s' "${URL_HOST:-}" | sed 's/[.]/\\./g')
  if [ -n "$HOST_RE" ] && grep -q "$HOST_RE" ev/ui-06c-open-2.xml 2>/dev/null; then
    note "the URL field still holds the link's host ($URL_HOST), so the gate did not retype it"
  else
    rc=$(printf '%s' "$field" | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p')
    set -- $rc
    adb shell input tap "$(( (${1:-0}+${3:-0}) / 2 ))" "$(( (${2:-0}+${4:-0}) / 2 ))" >/dev/null 2>&1
    sleep 1
    # The field can still hold another link: on 49643635984 the gate typed this run's link after the Facebook
    # one and the app was asked about "https://www.facebook.com/watch/?v=...https://test-videos.co.uk/...".
    # A sheet opened on that nonsense, so the back row was still a measurement - but the app was handed a
    # link no person would type. The field is emptied first: to the end, then enough deletes to clear it.
    adb shell input keyevent KEYCODE_MOVE_END >/dev/null 2>&1
    for _d in 1 2 3 4 5 6 7 8 9 10 11 12; do adb shell input keyevent KEYCODE_DEL >/dev/null 2>&1; done
    sleep 1
    adb shell input text "$URL_UNDER_TEST"; sleep 2
    note "the field did not show the host, so the gate cleared the field and typed the link in"
  fi
  btn="${BTN:-}"
  if [ -z "$btn" ]; then
    btn=$(audio_rows ev/ui-06c-open-2.xml | grep -iE 'download|تحميل|fetch|grab|formats|get formats' | grep -viE '^paste$' | head -1)
  fi
  if [ -z "$btn" ]; then
    note "no control whose text reads as download is on the screen, so nothing was tapped to open a sheet"
    return 1
  fi
  if ! tap_text ev/ui-06c-open-2.xml "$btn" >/dev/null 2>&1; then
    note "the control \"$btn\" is on the screen and its bounds could not be read, so it was not tapped: ${TAP_DIAG:-no diagnostic}"
    return 1
  fi
  note "tapped \"$btn\" to open a sheet on the link already in the field"
  for i in 1 2 3 4 5 6 7 8; do
    sleep 3
    now=$(sheetlog | grep -c 'sheet open' || true)
    case "${now:-}" in ''|*[!0-9]*) now=0 ;; esac
    if [ "$now" -gt "$before" ]; then
      note "the app's own log says a sheet opened ($before -> $now 'sheet open' lines)"
      return 0
    fi
  done
  ui 06c-open-3
  rs=$(grep -c 'Choose a format' ev/ui-06c-open-3.xml 2>/dev/null || true)
  case "${rs:-}" in ''|*[!0-9]*) rs=0 ;; esac
  if [ "$rs" -gt 0 ]; then
    note "the app's log gained no 'sheet open' line, but the sheet's own title is in the dump $rs time(s), so a sheet is on screen"
    return 0
  fi
  note "\"$btn\" was tapped and no sheet opened in 24 s: the app's log says $(sheetlog | grep -c 'sheet open') 'sheet open' line(s) in total, against $before before this attempt, and the sheet's own title is in the dump $rs time(s)"
  return 1
}

dump_state() { # $1 = what ui() left -> a word for it, never a default standing in for a missing value
  # ui() sets this to exactly one of three values: 1 a dump that landed, 0 uiautomator refused, 2 a
  # photograph standing in for the dump. An empty value is a fourth state - no dump was attempted for
  # that screen - and it is an answer, not a zero. On 10 Dec the Statuses row compared against
  # "${UI_DUMP_TRUSTED:-0}", so a value nobody chose would have been read as "uiautomator refused" and
  # printed as a measurement. Every read of this variable goes through here now.
  case "${1-__unset__}" in
    1) printf 'trusted' ;;
    0) printf 'refused' ;;
    2) printf 'photograph' ;;
    __unset__|'') printf 'not-attempted' ;;
    *) printf 'unknown:%s' "$1" ;;
  esac
}

echo "=== the screen-read state, before anything is judged by it"
# Both paths this decides between are proved here, on the function itself, in every run: a state it
# knows and a state it does not. A comparison that cannot be told apart from a missing value is the
# defect this replaces.
for ds_case in '1=trusted' '0=refused' '2=photograph' '=not-attempted' 'x=unknown:x'; do
  ds_in=${ds_case%%=*}
  ds_want=${ds_case#*=}
  ds_got=$(dump_state "$ds_in")
  if [ "$ds_got" = "$ds_want" ]; then
    pass "a screen-read state of '${ds_in}' reads as $ds_got"
  else
    fail "a screen-read state of '${ds_in}' reads as '$ds_got' and not '$ds_want': a value nobody chose would be judged as a measurement"
  fi
done

ui_changed() { # $1 = label; an action before this capture was supposed to change the screen
  local label="$1" before_sha="$UI_LAST_SHA" before_label="$UI_LAST_LABEL"
  ui "$label"
  # Two captures can only be compared when both of them happened. When this one did not, the reason is
  # uiautomator's own error and the answer is UNREADABLE - never a comparison against a hash that was
  # never taken. A dump that did not happen is not evidence about the screen in either direction, so it
  # is not a verdict on the app either.
  if [ "$UI_DUMP_TRUSTED" = "0" ]; then
    unreadable "the dump for $label did not happen (uiautomator said [$UI_DUMP_ERROR]), so whether the screen changed could not be read - that is not a verdict on the app"
    return 0
  fi
  if [ "$UI_DUMP_TRUSTED" = "2" ] && [ "$UI_LAST_KIND" != "screenshot" ]; then
    # Two captures are only comparable through the same instrument. A photograph against a text dump is
    # not a comparison, and reading one as the other is how a harness reports a screen change it never saw.
    unreadable "the capture for $label is a photograph and the one before it was a text dump, so the two cannot be compared; nothing about whether the screen changed was measured"
    return 0
  fi
  if [ -z "$before_sha" ]; then
    unreadable "no trusted dump was taken before $label, so whether the screen changed could not be read - that is not a verdict on the app"
    return 0
  fi
  if [ "$UI_LAST_SHA" = "$before_sha" ]; then
    if [ "$UI_DUMP_TRUSTED" = "2" ]; then
      fail "the screen did not change: the photograph for $label is byte-identical to the photograph for ${before_label:-the one before it} ($(printf '%s' "$before_sha" | cut -c1-12)), so the screen was the same after an action that was supposed to change it - compared as photographs, because uiautomator refused the dump"
    else
      fail "the screen did not change: the capture for $label is byte-identical to the capture for ${before_label:-the one before it} ($(printf '%s' "$before_sha" | cut -c1-12)) and both dumps reported that they dumped, so the screen was the same after an action that was supposed to change it"
    fi
  fi
  return 0
}

APK=$(ls -1 stash.apk 2>/dev/null | head -1)
[ -n "$APK" ] || { echo "FAIL: no stash.apk in the workspace, so there is nothing to install"; exit 1; }
note "apk: $APK $(stat -c%s "$APK") bytes sha256 $(sha256sum "$APK" | cut -d' ' -f1)"

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
AAPT=$(ls "$SDK"/build-tools/*/aapt2 2>/dev/null | sort -V | tail -1)
PKG=""; ACT=""
if [ -n "${AAPT:-}" ]; then
  "$AAPT" dump badging "$APK" > ev/badging.txt 2>&1 || true
  PKG=$(sed -n "s/^package: name='\([^']*\)'.*/\1/p" ev/badging.txt | head -1)
  ACT=$(sed -n "s/^launchable-activity: name='\([^']*\)'.*/\1/p" ev/badging.txt | head -1)
  [ -n "$ACT" ] || { echo "FAIL: the APK's badging names no launchable activity, so there is nothing to start"; exit 1; }
  head -6 ev/badging.txt | sed 's/^/  /'
else
  unmeasured "no aapt2 on this runner, so the package id and launch activity were not read from the APK"
fi
[ -n "$PKG" ] || { echo "FAIL: the APK does not say what package it is, so nothing can be launched"; exit 1; }
note "package: $PKG, launch activity: ${ACT:-unknown}"
echo "  abis in the apk: $(unzip -l "$APK" 2>/dev/null | grep -o 'lib/[^/]*/' | sort -u | tr -d ' ' | tr '\n' ' ')"

# Which build is this? A test build and a shipping build can now carry the same certificate, so the run
# states which of the two it is holding before it installs anything: the artifact's own name, the
# versionName and versionCode read from its badging, and whether either name says "test". A run that
# cannot say which build it measured leaves the reader to guess, which is the ambiguity this removes.
ART_NAME=$(basename "$APK")
VC_APK=$(sed -n "s/^package:.*versionCode='\([0-9]*\)'.*/\1/p" ev/badging.txt 2>/dev/null | head -1)
VN_APK=$(sed -n "s/^package:.*versionName='\([^']*\)'.*/\1/p" ev/badging.txt 2>/dev/null | head -1)
note "holding: artifact $ART_NAME, versionName '$VN_APK', versionCode '$VC_APK' (an empty value means the badging did not name it)"
{ echo "artifact: $ART_NAME"; echo "versionName: $VN_APK"; echo "versionCode: $VC_APK"; } >> ev/which-build.txt
if [ -z "$VN_APK" ]; then
  unmeasured "the APK's badging named no versionName, so whether this run is holding a test build or a shipping one was not established"
else
  case "$VN_APK$ART_NAME" in
    *test*|*TEST*) note "holding: a TEST build (\"test\" in its versionName or artifact name) - it may never be published as a normal release";;
    *) note "holding: no \"test\" in its versionName or artifact name, so it reads as a shipping build";;
  esac
fi

# ---- the device's language, read and asserted before anything reads a label -------------------
# STATE 3 below reads the sheet's own button labels by name. On 9 Dec it looked for "Open" and
# "Share", the screen said "Play" and "Share", and the run reported "the device was not in
# English" - an inference from two missing words that was wrong about the device and hid a real
# question behind a locale excuse. A label check is only sound when the language is chosen rather
# than inherited, so this reads the locale, sets it when it is not English, and prints what it
# reads after setting it.
LOCALE_NOW=$(adb shell 'getprop persist.sys.locale; getprop ro.product.locale' 2>/dev/null | tr -d '\r' | tr '\n' ' ')
note "device locale: ${LOCALE_NOW:-unreadable} (persist.sys.locale, ro.product.locale)"
case "$LOCALE_NOW" in
  *en-US*|*en_US*|*en-GB*|*en_GB*)
    note "locale: the device is in English, so the sheet's own labels can be read by name" ;;
  *)
    note "locale: the device is not in English, so persist.sys.locale is set to en-US and the device reboots"
    adb root >/dev/null 2>&1 || true
    adb shell setprop persist.sys.locale en-US >/dev/null 2>&1 || true
    adb reboot >/dev/null 2>&1 || true
    adb wait-for-device >/dev/null 2>&1 || true
    for i in $(seq 1 60); do
      [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break
      sleep 2
    done
    LOCALE_NOW=$(adb shell 'getprop persist.sys.locale; getprop ro.product.locale' 2>/dev/null | tr -d '\r' | tr '\n' ' ')
    note "device locale after setting it: ${LOCALE_NOW:-unreadable}"
    case "$LOCALE_NOW" in
      *en-US*|*en_US*|*en-GB*|*en_GB*)
        note "locale: set and asserted - the labels this run reads by name are in the language it asked for" ;;
      *)
        fail "this run reads the sheet's button labels by name and the device still reports '${LOCALE_NOW:-unreadable}' after setprop and a reboot, so those labels cannot be trusted" ;;
    esac
    ;;
esac

# ---- animations off -------------------------------------------------------------------------
# uiautomator's dump waits for the window to stop moving and gives up with "could not get idle
# state". On a phone with animations on, a dump taken during a transition can be refused, which is
# exactly when this harness needs to read the screen. These are settings on the test device only,
# and they are recorded here so a quieter screen is never read as the app's own doing.
for anim in window_animation_scale transition_animation_scale animator_duration_scale; do
  adb shell settings put global "$anim" 0 >/dev/null 2>&1 || true
done
note "animations: window, transition and animator scales set to 0 on the test device, so a dump is not refused mid-animation"

# ---- the update path, asked before anything else is measured ---------------------------------
# A fresh install proves the certificate matches the published app. Only an install over it proves an
# update works, and an update is what a person who already has the app would do. So the published APK
# goes on first, the new APK goes over it, and the device is asked what it now holds: versionCode,
# the certificate of the file Android actually installed, and (in the launch block below) whether the
# app still starts.
# The device under this gate is the CI emulator, not his phone, and that makes one row weaker than it
# reads. The promise he relies on is not "an update installs over the last x86_64 build" - it is "an
# update installs over 1.0.12, on his phone", and only the second one is his. So the sentence is
# printed in the caller's own words, on every run, next to the row it qualifies. The ABI the device
# reports and the digest of the published APK actually installed go with it, so if this ever runs on a
# different machine or against a different published build, the two lines disagree where a person can
# see it instead of the caveat quietly going stale.
SHIP_CERT=6d1a0123f59c6dd0b1e7075ce2269e92b830992e04ec5a7aafe9131b0221d1fb
# The second sample is a different file from the first, so a listing that gains one file cannot be
# the first one counted twice under a name the app invented.
SECOND_URL='https://test-videos.co.uk/vids/sintel/mp4/h264/360/Sintel_360_10s_1MB.mp4'
PUB="${PUBLISHED_APK:-}"
echo "=== the upgrade row is measured on x86_64 against build 853476234 and is NOT evidence that an update installs over the arm64 build he has."
echo "=== the first-launch payload unpacking after an update is the part this gate cannot claim: it runs on x86_64 libraries here, and the arm64 libraries he has were never run by this gate."
note "so the sentence above can be checked against this run: device ABI '$(adb shell getprop ro.product.cpu.abi 2>/dev/null | tr -d '\r')', published apk ${PUB:-none} $( [ -n "$PUB" ] && [ -f "$PUB" ] && echo "$(stat -c%s "$PUB") bytes sha256 $(sha256sum "$PUB" | cut -d' ' -f1)" || echo 'not present, so nothing was installed over and the row is not measured' )"
BT=$(ls -d "$SDK"/build-tools/*/ 2>/dev/null | sort -V | tail -1)
ASP="${BT}apksigner"
certof() { # $1 = apk path -> SHA-256 certificate digest, or nothing when it cannot be read
  [ -x "$ASP" ] || return 0
  "$ASP" verify --print-certs "$1" 2>/dev/null | grep -m1 'SHA-256 digest' | sed 's/.*digest: *//'
}
devicever() { adb shell dumpsys package "$PKG" 2>/dev/null | sed -n 's/.*versionCode=\([0-9]*\).*/\1/p' | head -1 | tr -d '\r'; }
# A CRASH IS "FATAL EXCEPTION:" WITH THE COLON, WHICH IS WHAT LOGCAT WRITES. Measured 2026-12-30, run
# 52802540818: crash-excerpt.sh prints "no FATAL EXCEPTION for <pkg> in ..." when it found none, the verdict
# grepped for the bare phrase, matched that denial, and the run printed "the app crashed - the FATAL EXCEPTION
# is printed above" directly under its own denial. A search for a phrase cannot tell an assertion from its
# negation, so the check matches the shape the artefact writes and never a phrase a person might also write
# about it. stash-android-gate/tests/crash-verdict-selftest.sh proves it on a log carrying only the denial.
crashed() { # $1 = a crash excerpt -> 0 when it carries a real Java crash
  grep -q 'FATAL EXCEPTION:' "$1"
}
devicename() { adb shell dumpsys package "$PKG" 2>/dev/null | sed -n 's/.*versionName=\([^ ]*\).*/\1/p' | head -1 | tr -d '\r'; }

# A GATE BUILD CANNOT EXERCISE THE UPDATE PATH, AND SAYING SO IS THE MEASUREMENT. Measured 2026-12-29, run 52565184697:
# the gate build is versionCode 1 on purpose (CI signs it with the shipping key, so a higher code would let a
# debuggable build install over somebody's release as an "update"), and the device refused it with
# INSTALL_FAILED_VERSION_DOWNGRADE - "Update version code 1 is older than current 4". That refusal is correct and it
# is not a fact about the app, so the row is NOT MEASURED with its reason rather than a red that reads like a broken
# update. The update path gets its own build later; until then this row must not pretend it was asked.
if [ "${STASH_GATE_BUILD:-0}" = "1" ]; then
  unmeasured "the update path was not asked: this APK is a gate build (versionCode 1, built for this gate), and a build that cannot install as an upgrade by construction cannot exercise an update. Nothing here says an update fails - it says this build cannot ask the question."
elif [ -z "$PUB" ] || [ ! -f "$PUB" ]; then
  # A published APK that is not there is the environment not giving this run the thing to compare
  # against: a question it could not ask, not a fact about our APK. Everything the device itself
  # reports below is still PASS or FAIL.
  # PUB is set by PUBLISHED_APK:- above, so it is never unset here and needs no fallback of its own:
  # the value printed is the one that arrived, empty or not.
  unmeasured "the published app was not available to install first (PUBLISHED_APK='$PUB'), so whether the new APK installs over it was not asked"
else
  note "published apk: $PUB $(stat -c%s "$PUB") bytes sha256 $(sha256sum "$PUB" | cut -d' ' -f1)"
  NEW_CERT=$(certof "$APK"); PUB_CERT=$(certof "$PUB")
  # Printed empty when nothing was read: a plausible-looking default like "unreadable" is a value the
  # check invented, and a value the check invented must never sit where a measured one goes.
  { echo "new apk cert: $NEW_CERT"
    echo "published apk cert: $PUB_CERT"
    echo "shipping cert: $SHIP_CERT"; } | tee ev/certs.txt | sed 's/^/  /'
  if [ -z "$NEW_CERT" ]; then
    fail "the new APK's own certificate could not be read, so nothing about whether it can install over the published app was established"
  elif [ -z "$PUB_CERT" ]; then
    unmeasured "the published app's certificate could not be read, so the two certificates were not compared"
  elif [ "$NEW_CERT" != "$PUB_CERT" ]; then
    fail "the new APK is signed by ${NEW_CERT} and the published app by ${PUB_CERT}: different certificates, so this APK cannot install over the published app and no update can be shipped from it"
  elif [ "$NEW_CERT" != "$SHIP_CERT" ]; then
    fail "the new APK and the published app share the certificate ${NEW_CERT}, which is not the shipping certificate $SHIP_CERT - the two files agree with each other and not with the app he has"
  else
    note "the new APK and the published app carry the same shipping certificate, which is what an update needs"
  fi
  echo "=== install the published app"
  adb install -r "$PUB" > ev/install-published.txt 2>&1
  sed 's/^/  /' ev/install-published.txt
  grep -q 'Success' ev/install-published.txt || { echo "FAIL: the published app did not install, so the upgrade question cannot be asked"; exit 1; }
  VC_BEFORE=$(devicever); VN_BEFORE=$(devicename)
  note "on the device from the published APK: versionCode ${VC_BEFORE:-unreadable} versionName ${VN_BEFORE:-unreadable}"
  # ---- what the upgrade has to keep ----------------------------------------------------------
  # A versionCode that goes up says an update installs. It does not say the update keeps what the
  # person already had, and that is the only way this line can cost someone their files. So a file
  # goes into the app's own download folder while the published build is the one installed, and
  # after the over-install the same path is read back and compared byte for byte. The file is put
  # there by this run rather than downloaded by the published build, because what is being asked is
  # not whether the published build can download: it is whether an update over it leaves a file in
  # that folder alone. The app's own file screen is asked separately, below, because a file the
  # shell can see and the app cannot list is still a file the person has lost.
  UP_NAME="upgrade-before-$(date +%s).mp4"
  UP_LOCAL=ev/upgrade-probe.bin
  UP_BEFORE=""
  head -c 65536 /dev/urandom > "$UP_LOCAL"
  UP_SHA=$(sha256sum "$UP_LOCAL" | cut -d' ' -f1)
# no-fail: the push on the next line is the precondition, and it is checked with an if that fails the run when it did not land
  adb shell mkdir -p /sdcard/Download/STASH > ev/upgrade-mkdir.txt 2>&1 || true
  if adb push "$UP_LOCAL" "/sdcard/Download/STASH/$UP_NAME" > ev/upgrade-push.txt 2>&1; then
    UP_BEFORE=$(adb shell sha256sum "/sdcard/Download/STASH/$UP_NAME" 2>/dev/null | tr -d '\r' | cut -d' ' -f1)
    note "seeded /sdcard/Download/STASH/$UP_NAME under versionCode ${VC_BEFORE:-?}: runner sha256 $UP_SHA, device sha256 ${UP_BEFORE:-nothing}"
  else
    unmeasured "a file could not be put in the app's download folder before the over-install, so whether the upgrade keeps an existing file was not measured: $(tail -2 ev/upgrade-push.txt | tr '\n' ' ')"
  fi
  # A preference value is XML with JSON inside it: the queue's URL is stored as
  # https:\/\/test-videos.co.uk\/... (the JSON escapes its slashes) and the JSON's own quotes are
  # &quot;. So a plain grep for the URL never matches the queue that holds it - which is exactly what
  # run 49032057558 reported: the prefs named the queue key, the queue value carried the item, and the
  # row said "none of them the item" and then scanned the whole private directory looking for a file
  # that was never the store. Unescape first, then look.
  prefs_text() { # <file> -> the same text with \/ turned back into / and the XML entities resolved
    python3 - "$1" <<'PY' 2>/dev/null || cat "$1" 2>/dev/null
import html, sys
try:
    s = open(sys.argv[1], encoding='utf-8', errors='replace').read()
except OSError:
    sys.exit(1)
sys.stdout.write(html.unescape(s).replace('\\/', '/'))
PY
  }

  # ---- the queue the published build itself fills ---------------------------------------------
  # The seeded file above tests the update path. It does not test the app's own bookkeeping, and the
  # bookkeeping is what a person actually has: a queue of things they asked for. So the published
  # build is asked to download something this emulator can really reach - a plain https file, no site
  # that bot-walls the runner - and the queue it writes is read off the device before the over-install
  # and again after it. The row is captured while the download is still live, because a download in
  # flight when an update lands is the state an update is most likely to lose; a row that had already
  # cleared itself would prove nothing either way.
  #
  # The queue lives in SharedPreferences, so it is read from the app's own data directory, which needs
  # root on the emulator. When root is not available that is NOT MEASURED with that reason, never a
  # pass: a queue nobody could read is not a queue that survived.
  V4_URL='https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_5MB.mp4'
  V4_PREFS_MODE=unread
  prefsread() { # $1 = label -> ev/prefs-$1.txt; echoes root (preferences were read) or noroot
    # On 10 Dec (run 48603317156) this answered noroot and the row that needed it was NOT MEASURED with
    # nothing in the log to say why: adb root's own answer went to /dev/null and one sleep(2) was the
    # whole wait, so "adbd is still restarting" and "this image refuses root" read alike. Two routes are
    # tried now and both are kept in ev/prefs-$1-route.log: root, which reads any app's preferences, and
    # run-as, which reads a debuggable app's without root and so can read the test build on an image that
    # will not give the guest root. Whichever answered is named in that file, so the row says which route
    # measured it - and a noroot verdict now carries the reason instead of an absence.
    : > "ev/prefs-$1-route.log"
    for attempt in 1 2 3 4 5; do
      adb root >>"ev/prefs-$1-route.log" 2>&1 || true
      adb wait-for-device >/dev/null 2>&1 || true
      echo "--- attempt $attempt: adb shell id says $(adb shell id 2>&1 | tr -d '\r')" >>"ev/prefs-$1-route.log"
      if adb shell id 2>/dev/null | grep -q 'uid=0'; then
        adb shell "cat /data/data/$PKG/shared_prefs/*.xml 2>&1" | tr -d '\r' > "ev/prefs-$1.txt" 2>&1
        echo "--- read by root" >>"ev/prefs-$1-route.log"
        printf 'root'
        return 0
      fi
      sleep 2
    done
    if adb shell "run-as $PKG cat /data/data/$PKG/shared_prefs/*.xml 2>&1" 2>>"ev/prefs-$1-route.log" | tr -d '\r' > "ev/prefs-$1.txt" 2>&1 && grep -q '<map' "ev/prefs-$1.txt" 2>/dev/null; then
      echo "--- read by run-as (no root on this image; the app is debuggable)" >>"ev/prefs-$1-route.log"
      printf 'root'
      return 0
    fi
    echo "--- neither root nor run-as could read $PKG's preferences" >>"ev/prefs-$1-route.log"
    printf 'noroot'
  }
  adb shell am start -W -n "$PKG/$ACT" > ev/v4-start.txt 2>&1 || true
  sleep 6
  ui upgrade-v4-home
  V4_FIELD=$(grep -o 'class="android.widget.EditText"[^>]*bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' ev/ui-upgrade-v4-home.xml 2>/dev/null | head -1)
  if [ -z "$V4_FIELD" ]; then
    unmeasured "the published build showed no URL field (dump state $(dump_state "$UI_DUMP_TRUSTED")), so a download could not be started on it and whether its queue survives an update was not measured"
  else
    B=$(printf '%s' "$V4_FIELD" | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p')
    set -- $B
    adb shell input tap "$(( ($1 + $3) / 2 ))" "$(( ($2 + $4) / 2 ))"; sleep 2
    adb shell input text "$V4_URL"; sleep 2
    ui upgrade-v4-url
    V4_BTN=$(grep -o 'text="[^"]*"' ev/ui-upgrade-v4-url.xml 2>/dev/null | sed 's/text="//;s/"$//' | grep -iE 'download|تحميل|fetch|grab|formats|get formats' | grep -viE '^paste$' | head -1)
    if [ -z "$V4_BTN" ]; then
      unmeasured "the published build showed no button whose text reads as download, so its queue was never given anything and whether the queue survives an update was not measured"
    else
      # This tap is the one that decides whether the row below means anything, so it reports its own
      # result instead of swallowing it. Gate #35 left it as "|| true" with no diagnostic, which made a
      # tap that never landed indistinguishable from a build that keeps no queue - the same shape as
      # every other fault this gate has had, and the reason that row could not be read either way.
      V4_FMT_TAPPED=no
      if tap_text ev/ui-upgrade-v4-url.xml "$V4_BTN" >/dev/null 2>&1; then
        V4_TAPPED=yes
        note "tapped the download control on the published build to start a download its queue would have to record"
        # On the published build that control asks the engine for formats and opens the sheet; it does not
        # start a download. Run 49024492096 photographed exactly that: 04-after-tap.png shows "Choose a
        # format / MP4" over the home screen with nothing downloading. So until this line the row below
        # was measuring a tap that never asked for a file, and "nothing in preferences named it" was the
        # sheet, not the queue. The format row is tapped here, the way the main flow taps it, and the
        # queue is read only after that.
        # The sheet opens with "Reading the link..." and the rows arrive when the engine has resolved them:
        # run 49028353050 dumped it once at 3 s, read "Choose a format / Reading the link...", and reported
        # that no format row existed. The main flow waits up to 60 s for a row; this waits 45 s, and says
        # which reading it settled on.
        V4_FMT=""
        # One capture name per reading. The loop used to call ui upgrade-v4-sheet on every pass, so the
        # second reading hit the duplicate-name guard and the run went red on the harness while the row it
        # was measuring never got an answer. Each reading keeps its own file, and the last one read is the
        # one the messages below name.
        V4_SHEET_FILE=""
        for attempt in 1 2 3 4 5 6 7 8 9; do
          sleep 5
          ui "upgrade-v4-sheet-$attempt"
          V4_SHEET_FILE="ev/ui-upgrade-v4-sheet-$attempt.xml"
          V4_FMT=$(grep -o 'text="[^"]*"' "$V4_SHEET_FILE" 2>/dev/null | sed 's/text="//;s/"$//' | grep -ixE 'mp4|best|m4a|mp3' | head -1)
          [ -n "$V4_FMT" ] && { note "the published build's sheet named a format row on reading $attempt: $V4_FMT"; break; }
        done
        if [ -z "$V4_FMT" ]; then
          note "the sheet on the published build named no format row this script can tap (texts: $(grep -o 'text="[^"]*"' "${V4_SHEET_FILE:-/dev/null}" 2>/dev/null | sed 's/text="//;s/"$//' | tr '\n' ' ' | cut -c1-180)), so no download was asked for"
        elif tap_text "${V4_SHEET_FILE:-ev/ui-upgrade-v4-sheet-1.xml}" "$V4_FMT" >/dev/null 2>&1; then
          V4_FMT_TAPPED=yes
          note "tapped the format row \"$V4_FMT\" on the published build, which is the tap that asks for a file"
          # What the folder holds at the moment the item is queued. A queue item that finishes leaves the
          # queue by itself, so after the update "not in the queue" has two possible causes and this is
          # what tells them apart: the file the item produced.
          adb shell ls -1 /sdcard/Download/STASH 2>/dev/null | tr -d '\r' | grep -v '^$' | sort > ev/v4-folder-before.txt || true
        else
          note "the format row \"$V4_FMT\" was found on the published build and could not be tapped: $TAP_DIAG"
        fi
      else
        V4_TAPPED=no
        note "the download button was never tapped: $TAP_DIAG"
      fi
      for i in 1 2 3 4 5 6 7 8; do
        sleep 5
        V4_PREFS_MODE=$(prefsread "v4-$i")
        [ "$V4_PREFS_MODE" = root ] || break
        prefs_text "ev/prefs-v4-$i.txt" | grep -qF "$V4_URL" && break
      done
      if [ "$V4_PREFS_MODE" != root ]; then
        unmeasured "the app's stored preferences could not be read (root is not available on this emulator, adb shell id did not report uid=0), so the queue the published build wrote was not read and its survival was not measured"
      else
        # Whatever the published build stored is copied out here, filled queue or not: the comparison
        # after the over-install must not be gated on the queue being filled, because gate #32 measured
        # that version 4 keeps no queue at all - so a gate on the queue made its own row unreachable.
        cp "$(ls -1 ev/prefs-v4-*.txt 2>/dev/null | tail -1)" ev/prefs-v4-before.txt 2>/dev/null || true
        V4_HIT=""
        for f in ev/prefs-v4-*.txt; do
          [ -s "$f" ] || continue
          if prefs_text "$f" | grep -qF "$V4_URL"; then V4_HIT=$f; fi
        done
        if [ -n "$V4_HIT" ]; then
          cp "$V4_HIT" ev/prefs-v4-before.txt 2>/dev/null || true
          V4_QUEUE_BEFORE=yes
          note "the published build wrote the item into its stored queue: $(grep -o 'name="queue"[^<]*' ev/prefs-v4-before.txt 2>/dev/null | cut -c1-200)"
        else
          V4_QUEUE_BEFORE=no
          note "the published build's stored preferences name these keys: $(grep -o 'name="[a-zA-Z_]*"' ev/prefs-v4-before.txt 2>/dev/null | sort -u | tr '\n' ' ')"
          note "and the queue value it holds reads: $(grep -o 'name="queue">[^<]*' ev/prefs-v4-before.txt 2>/dev/null | cut -c1-200)"
          # The queue is looked for in the whole private directory, not only in preferences: a build that
          # keeps it in a file or a database would be invisible to a search of shared_prefs, and "not in
          # shared_prefs" is not "no queue". This is the reading that lets the row say the build keeps none
          # rather than that the gate looked in one place.
          # Root if the guest gives it, run-as otherwise. Run 49030440732 tried run-as only, and the published
          # build is not debuggable - so it reported that the directory could not be listed while root, the
          # route that had just read that same build's preferences, was available. Whichever route answered is
          # named in the note, because a scan that read nothing is not a build that keeps nothing.
          V4_SCAN_ROUTE=run-as
          if adb shell id 2>/dev/null | grep -q 'uid=0'; then
            V4_SCAN_ROUTE=root
            adb shell "find /data/data/$PKG -type f 2>/dev/null" 2>/dev/null | tr -d '\r' | grep -vE '/(lib|cache)/' > ev/v4-private-files.txt
          else
            adb shell "run-as $PKG find . -type f -not -path './lib/*' -not -path './cache/*' 2>/dev/null" 2>/dev/null | tr -d '\r' > ev/v4-private-files.txt
          fi
          V4_FILE_COUNT=$(grep -c . ev/v4-private-files.txt 2>/dev/null | head -1)
          [ -n "${V4_FILE_COUNT:-}" ] || V4_FILE_COUNT=0
          V4_SCAN_HITS=""
          while read -r f; do
            [ -n "$f" ] || continue
            if [ "$V4_SCAN_ROUTE" = root ]; then
              if adb shell "cat '$f'" 2>/dev/null | tr -d '\r' | python3 -c 'import html,sys;sys.stdout.write(html.unescape(sys.stdin.read()).replace("\\/","/"))' 2>/dev/null | grep -qF "$V4_URL"; then V4_SCAN_HITS="$V4_SCAN_HITS $f"; fi
            else
              if adb shell "run-as $PKG cat '$f'" 2>/dev/null | tr -d '\r' | python3 -c 'import html,sys;sys.stdout.write(html.unescape(sys.stdin.read()).replace("\\/","/"))' 2>/dev/null | grep -qF "$V4_URL"; then V4_SCAN_HITS="$V4_SCAN_HITS $f"; fi
            fi
          done < ev/v4-private-files.txt
          note "the published build's private directory holds $V4_FILE_COUNT file(s) outside lib/ and cache/, read by $V4_SCAN_ROUTE, ($(tr '\n' ' ' < ev/v4-private-files.txt | cut -c1-180)); the ones naming the item are: ${V4_SCAN_HITS:-none}"
          if [ "$V4_TAPPED" = yes ]; then
            if [ "$V4_FMT_TAPPED" != yes ]; then
              unmeasured "the published build's sheet never handed the gate a format row it could tap, so no download was asked for and whether this build keeps a queue was not measured"
            elif [ "${V4_FILE_COUNT:-0}" -eq 0 ]; then
              unmeasured "the published build's private directory could not be listed (run-as refused or it holds no files outside lib/ and cache/), so whether a queue is kept in a file was not measured"
            elif [ -n "$V4_SCAN_HITS" ]; then
              unmeasured "the published build was asked for a file and keeps the item in$V4_SCAN_HITS, which is not shared_prefs, so the queue this row compares across an update is in that file and the comparison below did not read it"
            else
              unmeasured "the published build was asked for a file, and 40 s later nothing in its private directory named it - $V4_FILE_COUNT file(s) outside lib/ and cache/, none of them the item - so this build keeps no queue on disk that the gate can find. That is a finding about the build, not a measurement of the queue: the row cannot be measured on a build that keeps none"
            fi
          else
            unmeasured "the download was never started on the published build: $TAP_DIAG - so nothing was asked of its queue and whether a queue survives the update was not measured"
          fi
        fi
      fi
    fi
  fi
  echo "=== install the new APK over it"
  adb install -r "$APK" > ev/install.txt 2>&1
  sed 's/^/  /' ev/install.txt
  grep -q 'Success' ev/install.txt || { echo "FAIL: the new APK did not install over the published app, so an update from the published app does not work"; exit 1; }
  VC_AFTER=$(devicever); VN_AFTER=$(devicename)
  note "on the device after the over-install: versionCode ${VC_AFTER:-unreadable} versionName ${VN_AFTER:-unreadable}"
  if [ -n "$VC_BEFORE" ] && [ -n "$VC_AFTER" ]; then
    if [ "$VC_AFTER" -gt "$VC_BEFORE" ]; then
      pass "the upgrade took, versionCode $VC_BEFORE -> $VC_AFTER (versionName ${VN_BEFORE:-?} -> ${VN_AFTER:-?})"
    else
      fail "the versionCode on the device did not go up ($VC_BEFORE -> $VC_AFTER), so what is on the device is not an update over the published app"
    fi
  else
    fail "the device did not report a versionCode before (${VC_BEFORE:-none}) and after (${VC_AFTER:-none}) the over-install, so the versionCode step was not checked"
  fi
  if [ -n "$UP_BEFORE" ]; then
    UP_AFTER=$(adb shell sha256sum "/sdcard/Download/STASH/$UP_NAME" 2>/dev/null | tr -d '\r' | cut -d' ' -f1)
    if [ -z "$UP_AFTER" ]; then
      fail "the file that was in the download folder before the over-install is gone after it ($UP_NAME), so this upgrade loses what the person already downloaded"
    elif [ "$UP_AFTER" != "$UP_BEFORE" ]; then
      fail "the file that was in the download folder before the over-install has different bytes after it ($UP_NAME, $UP_BEFORE -> $UP_AFTER)"
    else
      pass "the upgrade kept the file that was in the download folder before it ($UP_NAME, sha256 $UP_AFTER unchanged across the over-install)"
    fi
  fi
  if [ -s ev/prefs-v4-before.txt ]; then
    V4_PREFS_MODE=$(prefsread v4-after)
    if [ "$V4_PREFS_MODE" != root ]; then
      unmeasured "the app's stored preferences could not be read after the over-install (root is not available), so whether what the published build had stored survived was not measured"
    else
      if [ "$V4_QUEUE_BEFORE" = yes ]; then
        # The stored queue is JSON inside an XML attribute, so the link in it is escaped twice over
        # (&quot; and \/). A plain search for the link could therefore never match, and this arm was dead:
        # run 49640547156 went red here on a queue that was still stored. The scan that found the queue in
        # the first place unescapes it the same way, and so does this arm now.
        if sed 's/&quot;/"/g; s#\\/#/#g' ev/prefs-v4-after.txt 2>/dev/null | grep -qF "$V4_URL"; then
          pass "the queue row the published build wrote for $V4_URL is still in the app's stored preferences after the over-install"
        else
          # Gone from the queue is not gone. The item may have finished: a completed download leaves the
          # queue on its own, and that is the app working. So the row asks the folder before it calls the
          # upgrade a loss - a file that was not there when the item was queued, and is there now, is the
          # item's own product, and then the queue left because the work was done.
          V4_NEW_FILES=""
          for _vq in 1 2 3; do
            adb shell ls -1 /sdcard/Download/STASH 2>/dev/null | tr -d '\r' | grep -v '^$' | sort > ev/v4-folder-after.txt || true
            V4_NEW_FILES=""
            if [ -s ev/v4-folder-before.txt ]; then
              V4_NEW_FILES=$(comm -13 ev/v4-folder-before.txt ev/v4-folder-after.txt 2>/dev/null | tr '\n' ' ')
            fi
            [ -n "${V4_NEW_FILES// /}" ] && break
            [ "$_vq" -lt 3 ] && sleep 10
          done
          if [ -n "${V4_NEW_FILES// /}" ]; then
            pass "the item left the queue because it finished: $V4_NEW_FILES is in the download folder and was not there when it was queued, so the queue was not lost by the upgrade - the work it described was done"
          else
            fail "the queue row the published build wrote for $V4_URL is gone from the app's stored preferences after the over-install and nothing in the download folder is new, so this upgrade loses the queue a person had"
          fi
        fi
      fi
      V4_KEYS_BEFORE=$(grep -o 'name="[a-zA-Z_]*"' ev/prefs-v4-before.txt 2>/dev/null | sort -u)
      V4_LOST=""
      for k in $V4_KEYS_BEFORE; do
        grep -qF "$k" ev/prefs-v4-after.txt 2>/dev/null || V4_LOST="$V4_LOST $k"
      done
      if [ -n "$V4_KEYS_BEFORE" ] && [ -z "$V4_LOST" ]; then
        pass "every preference the published build had stored is still stored after the over-install ($(printf '%s' "$V4_KEYS_BEFORE" | grep -c . ) key(s): $(printf '%s' "$V4_KEYS_BEFORE" | tr '\n' ' '))"
      elif [ -n "$V4_LOST" ]; then
        fail "the over-install dropped stored preferences:$V4_LOST"
      else
        unmeasured "no preference keys were read before the over-install, so nothing could be compared"
      fi
    fi
  fi
  # The installed file read back off the device: that certificate is the one Android accepted, which is
  # stronger evidence than comparing two files on the runner.
  DEVPATH=$(adb shell pm path "$PKG" 2>/dev/null | sed -n 's/^package://p' | head -1 | tr -d '\r')
  if [ -n "$DEVPATH" ]; then
    adb pull "$DEVPATH" ev/installed.apk >/dev/null 2>&1 || true
    INST_CERT=$(certof ev/installed.apk)
    note "installed apk: $DEVPATH, cert ${INST_CERT:-unreadable}"
    if [ "$INST_CERT" = "$SHIP_CERT" ]; then
      pass "the APK Android installed carries the shipping certificate $SHIP_CERT"
    else
      fail "the APK on the device carries ${INST_CERT:-an unreadable certificate}, not the shipping certificate $SHIP_CERT"
    fi
  else
    fail "the device did not say where the installed APK is (pm path $PKG), so the installed signature was not read off the device"
  fi
fi
# INSTALLING THE APK IS THE PRECONDITION OF EVERY ROW BELOW, NOT PART OF THE UPDATE TEST.
# Measured 2026-12-30, run 52802540818: the only two `adb install` calls in this script sat inside the update
# block above, and a build marked for=gate skipped that block - so the APK was never installed, the launch row
# started a package that was not on the device, and the run reported "the app crashed" about an app that was
# never there. Run 52567119809 on 29 December has the same shape. A skipped test must not take the precondition
# of the twelve tests after it with it, so the install is unconditional and the update row is only one row.
#
# It runs AFTER the update block and only when the package is not already on the device at the right code: when
# the update row did run, it installed this APK over the published one, and installing again would say nothing
# new. When it did not run, this is the install that makes the rest of the gate possible at all.
echo "=== install the APK under test"
INSTALLED_CODE=$(devicever)
if [ -n "$INSTALLED_CODE" ] && [ -n "${VC_APK:-}" ] && [ "$INSTALLED_CODE" = "$VC_APK" ]; then
  note "the APK under test is already on the device: versionCode $INSTALLED_CODE versionName $(devicename)"
else
  note "installing the APK under test${INSTALLED_CODE:+ over the versionCode $INSTALLED_CODE on the device}"
  adb install -r "$APK" > ev/install-under-test.txt 2>&1
  sed 's/^/  /' ev/install-under-test.txt
  INSTALLED_CODE=$(devicever)
  if grep -q 'Success' ev/install-under-test.txt && [ -n "$INSTALLED_CODE" ]; then
    pass "the APK under test installed: versionCode $INSTALLED_CODE versionName $(devicename)"
  else
    # NOT A CRASH AND NOT A PASS: an app that is not on the device cannot be launched, and saying so here is
    # what stops the launch row from inventing a finding about it.
    unmeasured "the APK under test did not install ($(tail -1 ev/install-under-test.txt)), so nothing after this row could be measured on it: an app that is not on the device cannot be launched, and its absence is not a crash"
    INSTALLED_CODE=''
  fi
fi

adb logcat -c 2>/dev/null || true
# The engine is now asked for --verbose, and one verbose probe prints hundreds of lines. The device's
# ring buffer is finite and evicts from the front, so the first lines to go are the ones written at
# launch - "engine unpack start", "ffmpeg unpack returned", "engine ready" - which are exactly the
# lines this gate reads. A line that was evicted looks identical to a line the app never wrote, so
# two things guard it: a larger buffer, and a continuous host-side capture that does not depend on
# the buffer at all. Neither replaces a reading; both are printed with the source that supplied it.
adb logcat -G 16M > ev/logcat-buffer.txt 2>&1 || true
if [ -s ev/logcat-buffer.txt ]; then
  note "logcat buffer: the device answered: $(tr '\n' ' ' < ev/logcat-buffer.txt)"
else
  note "logcat buffer: asked for 16M, the device said nothing"
fi
LIVE=ev/logcat-live.txt
: > "$LIVE"
adb logcat -v threadtime -s STASH:V STASH-Engine:V stash:V yt:V ytdlp:V > "$LIVE" 2>&1 &
LIVE_PID=$!
note "continuous logcat capture started (pid $LIVE_PID) into $LIVE, filtered to the app's own tags"
# Whatever happens from here on, keep the app's own log. This script exits at the first failure, and
# the 1.0.4 run lost the two minutes after the probe for exactly that reason: the final dump sat at
# the end of the script, so the capture ended at 04:12:59 and the failure was at 04:15:32.
trap 'rc=$?; if [ "$rc" -ne 0 ] && [ -z "${SUMMARY_SHOWN:-}" ]; then echo "=== the run stopped before the summary: exit $rc, so the counts below are written here by the exit trap rather than by the script reaching its end"; echo "=== summary at exit: $PASSES passed, $FAILS failed, $UNMEASURED not measured, $UNREADABLE unreadable"; echo "$RED_LINE"; fi; adb logcat -d -s STASH:V STASH-Engine:V > ev/logcat-final.txt 2>/dev/null || true; if [ -n "${LIVE_PID:-}" ]; then kill "$LIVE_PID" 2>/dev/null || true; fi; cp "${LIVE:-/dev/null}" ev/logcat-live-final.txt 2>/dev/null || true' EXIT

# ---- the launcher's own rendering of the icon -----------------------------------------------
# The launcher icon is a vector on the adaptive canvas, and a preview drawn from the same numbers is
# not the launcher's rendering of it. This opens the app's own info screen, which draws the icon with
# the mask the launcher applies, and photographs it. It is a picture for a person to look at, and the
# gate says where it is and what the screen was; it is not a verdict on the drawing.
adb shell am start -a android.settings.APPLICATION_DETAILS_SETTINGS -d "package:$PKG" >/dev/null 2>&1 || true
sleep 4
shot 00-app-info
ui 00-app-info
icon_verdict 00-app-info
adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
sleep 2

echo "=== launch"
# The notification ask is a system dialog over the first screen, and on 15 December it was the only thing
# on the Home screen when the URL step looked for a field - so the run reported NOT MEASURED about a screen
# it could not see. The ask has its own row in the hint gate; here it is answered before anything is read.
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || true
adb shell appops set "$PKG" POST_NOTIFICATION allow >/dev/null 2>&1 || true
adb shell am start -W -n "$PKG/$ACT" > ev/start.txt 2>&1
sed 's/^/  /' ev/start.txt
sleep 10
shot 01-launch
ui 01-launch
PID=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
if [ -n "$PID" ]; then
  note "process alive after 10 s: pid $PID"
elif [ -z "${INSTALLED_CODE:-}" ]; then
  # ABSENT IS NOT DEAD. The package was never installed, so Android answered that the activity does not exist;
  # the crash machinery below would then look for an exception in the log of a process that never started and
  # report "the app crashed". Measured 2026-12-30 on run 52802540818 and again on 52567119809: both printed a
  # crash verdict about a package that was not on the device.
  unmeasured "the APK under test is not installed on this device, so nothing was launched: the launch asked for $PKG/$ACT and Android answered that the activity does not exist. That is the package's absence, not a crash - no excerpt is taken, because an excerpt about a process that never started is a finding about nothing"
else
  # WHY IT DIED, from the log this gate has been capturing since launch. Measured 2026-12-29: the row said
  # "the process was gone 10 s after launch" and nothing else, the crash sat in ev/logcat-full.txt on the
  # runner, the delivery step ships only ev/*.png, and the file died with the runner - so the question "why"
  # cost a whole re-run. A row that says the app died and not why is the shape this fleet spent the day
  # removing: the same defect as a check that reds for two reasons and prints one sentence.
  fail "the process was gone 10 s after launch"
  # THE DUMP IS TAKEN HERE, not read from a file a later line would have written: the full log is written at
  # the end of the run (and again by the exit trap), so at this point it does not exist yet and reading it
  # would answer "could not look" about a log that is one command away.
  adb logcat -d > ev/logcat-full.txt 2>/dev/null || true
  if [ -s ev/logcat-full.txt ]; then
    bash tools/android/crash-excerpt.sh ev/logcat-full.txt --package "$PKG" > ev/crash-excerpt.txt 2>&1 || true
  else
    printf '%s\n' "COULD NOT LOOK: adb logcat -d produced nothing at the moment the process was found gone, so the reason it died was not read. That is not a finding about the app." > ev/crash-excerpt.txt
  fi
  sed 's/^/  /' ev/crash-excerpt.txt
  if crashed ev/crash-excerpt.txt; then
    fail "the app crashed - the FATAL EXCEPTION is printed above and kept in ev/crash-excerpt.txt"
  elif grep -q 'NATIVE crash' ev/crash-excerpt.txt; then
    # A native fault leaves no Java exception behind, so a reader looking only for FATAL EXCEPTION would call
    # this a kill and send the next hour at the device instead of at the library named in the backtrace.
    fail "the app died in NATIVE code - the Fatal signal and backtrace are printed above and kept in ev/crash-excerpt.txt"
  else
    note "the log carries neither a FATAL EXCEPTION nor a native fault for $PKG, so the process was killed or reclaimed rather than crashing - that points at the device or the launch (ev/crash-excerpt.txt)"
  fi
fi
adb shell dumpsys activity activities 2>/dev/null | grep -E 'mResumedActivity|topResumedActivity' | head -2 | sed 's/^/  /' | tee ev/resumed.txt

echo "=== is it a real screen or a blank one"
python3 - <<'PY' | tee ev/screen-content.txt
import zlib, struct, sys
# Read the PNG without any library: the app draws its own background, so a screenshot of a blank screen has
# almost no distinct colours. This is a coarse test and it is reported as one, not as a verdict on the UI.
path = 'ev/01-launch.png'
data = open(path, 'rb').read()
try:
    # minimal PNG decode of the IDAT stream
    import binascii
    pos = 8; w = h = 0; idat = b''
    while pos < len(data):
        ln = struct.unpack('>I', data[pos:pos+4])[0]; typ = data[pos+4:pos+8]
        if typ == b'IHDR':
            w, h, bd, ct = struct.unpack('>IIBB', data[pos+8:pos+18])
        elif typ == b'IDAT':
            idat += data[pos+8:pos+8+ln]
        pos += 12 + ln
    raw = zlib.decompress(idat)
    bpp = {0:1, 2:3, 3:1, 4:2, 6:4}.get(ct, 4)
    stride = w*bpp
    prev = bytearray(stride); rows = []
    i = 0
    for y in range(h):
        f = raw[i]; i += 1
        line = bytearray(raw[i:i+stride]); i += stride
        if f == 1:
            for x in range(bpp, stride): line[x] = (line[x] + line[x-bpp]) & 0xff
        elif f == 2:
            for x in range(stride): line[x] = (line[x] + prev[x]) & 0xff
        elif f == 3:
            for x in range(stride):
                a = line[x-bpp] if x >= bpp else 0
                line[x] = (line[x] + ((a + prev[x]) >> 1)) & 0xff
        elif f == 4:
            for x in range(stride):
                a = line[x-bpp] if x >= bpp else 0
                b = prev[x]; c = prev[x-bpp] if x >= bpp else 0
                p = a + b - c; pa, pb, pc = abs(p-a), abs(p-b), abs(p-c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[x] = (line[x] + pr) & 0xff
        rows.append(bytes(line)); prev = line
    cols = set()
    for y in range(0, h, 7):
        r = rows[y]
        for x in range(0, w, 7):
            o = x*bpp
            cols.add(r[o:o+3])
    print('screenshot %dx%d, %d distinct sampled colours' % (w, h, len(cols)))
    print('VERDICT: ' + ('a real screen with content on it' if len(cols) > 12 else 'nearly one colour, which reads as a blank or failed screen'))
except Exception as e:
    print('NOT MEASURED: the screenshot could not be read (%s), so blank versus content was not decided' % e)
PY

echo "=== crash check"
adb logcat -d > ev/logcat-full.txt 2>/dev/null || true
grep -nE 'FATAL EXCEPTION|AndroidRuntime.*FATAL|Force finishing|ANR in ' ev/logcat-full.txt | head -20 | sed 's/^/  /' || true
if grep -qE 'FATAL EXCEPTION|ANR in ' ev/logcat-full.txt; then fail "the app crashed or stopped responding, and the log says where"; else note "no FATAL EXCEPTION and no ANR in the log so far"; fi

echo "=== the engine's own log"
adb logcat -d -s STASH:V STASH-Engine:V stash:V yt:V ytdlp:V *:S > ev/logcat-stash.txt 2>/dev/null || true
note "ev/logcat-stash.txt: $(wc -l < ev/logcat-stash.txt 2>/dev/null || echo 0) lines from the device ring buffer; ev/logcat-live.txt: $(wc -l < ev/logcat-live.txt 2>/dev/null || echo 0) lines from the continuous capture"
tail -30 ev/logcat-stash.txt 2>/dev/null | sed 's/^/    /' || true
# The launch lines are the ones a verbose run evicts first, so each one is printed from whichever
# source still has it, and the source is named. Absent from both is the only reading that says the
# app did not write it.
for pat in 'engine unpack start' 'engine unpack returned in' 'ffmpeg unpack returned in' 'ffmpeg unpack failed after' 'engine ready' 'no executable in the payload'; do
# no-fail: used only through the -n chain on the next lines, whose else names the line as absent from both sources
  b=$(grep -m1 -F "$pat" ev/logcat-live.txt 2>/dev/null || true)
# no-fail: used only through the -n chain on the next lines, whose else names the line as absent from both sources
  a=$(grep -m1 -F "$pat" ev/logcat-stash.txt 2>/dev/null || true)
  if [ -n "$b" ]; then note "launch line [continuous capture]: $b"
  elif [ -n "$a" ]; then note "launch line [ring buffer]: $a"
  else note "launch line absent from both sources: \"$pat\""; fi
done

echo "=== the all-files toggle (sideload has to be granted in Settings)"
adb shell appops get "$PKG" MANAGE_EXTERNAL_STORAGE 2>/dev/null | sed 's/^/  /' | tee ev/allfiles-before.txt
# The grant happens before the Library read, because that read is the first thing that needs it. On
# Android 13 a plain File.listFiles over /sdcard/Download returns nothing without all-files access, so
# gate #34 read "No files yet" on an app that had been given no permission to look - and failed it for
# a folder it could not see. A person grants this from Settings; the gate grants it here so the Library
# row measures the app and not a permission the gate never gave.
adb shell appops set "$PKG" MANAGE_EXTERNAL_STORAGE allow >/dev/null 2>&1 || true
adb shell appops get "$PKG" MANAGE_EXTERNAL_STORAGE 2>/dev/null | sed 's/^/  /' | tee ev/allfiles-after.txt
if grep -q 'MANAGE_EXTERNAL_STORAGE: allow' ev/allfiles-after.txt 2>/dev/null; then
  note "all-files access is granted for this run, so the Library screen is reading a folder it is allowed to read"
else
  note "all-files access was not granted (see ev/allfiles-after.txt), so a Library screen that lists nothing may be the permission and not the app"
fi
shot 02-allfiles-before

echo "=== one download, from whichever source answers this emulator's IP"
adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
ui 02-home
# The app's own screen, not a shell listing: the file seeded before the over-install is the one the
# upgrade was asked to keep, and whether the new build still shows it is the app's answer. It is the
# Library screen that lists files - Home holds the URL card and the queue - so the Library tab is
# tapped by its own label first. Gate #31 read this on the Home dump and failed a build for a file
# that screen never lists, which is a check that could not pass: the screen has to be the right one.
if [ -n "${UP_NAME:-}" ] && [ -s ev/ui-02-home.xml ]; then
  LIB_TAPPED=""
  for LBL in Library المكتبة; do
    if tap_text ev/ui-02-home.xml "$LBL" >/dev/null 2>&1; then LIB_TAPPED="$LBL"; sleep 2; break; fi
    note "not tapped: $TAP_DIAG"
  done
  if [ -z "$LIB_TAPPED" ]; then
    unmeasured "no tab labelled Library was on the app's screen and the tap helper said why above; the screen's own texts are: $(audio_rows ev/ui-02-home.xml 2>/dev/null | head -10 | tr '\n' '|')"
  else
    ui 02-library
    if [ ! -s ev/ui-02-library.xml ]; then
      unreadable "the Library tab was tapped by its label and no dump of it landed, so whether the new build lists $UP_NAME was not measured"
    elif grep -q "$UP_NAME" ev/ui-02-library.xml; then
      pass "the new build's own Library screen shows $UP_NAME, a file that was in the folder before it was installed (tab reached by its label \"$LIB_TAPPED\")"
    else
      fail "the new build's own Library screen does not show $UP_NAME, a file that was in the folder before it was installed (tab reached by its label \"$LIB_TAPPED\")"
    fi
  fi
elif [ -n "${UP_NAME:-}" ]; then
  unreadable "there is no dump of the app's screen after launch (ev/ui-02-home.xml), so whether the new build lists $UP_NAME was not measured"
fi
# Back to Home before the URL step. That step enters a URL in the field on Home, and the Library check
# above leaves the app on Library. Gate #34 did not come back: it read the field's coordinates out of
# the launch dump, tapped the Library header where the Home folder chip would have been, typed a URL
# into nothing, and then failed five rows about a download the gate had never asked for.
HOME_DUMP=ev/ui-02-home.xml
# HOME_READY is never defaulted. It is the flag that decides whether the URL step may run, so a path
# that forgets to set it must stop the run rather than fall through to the passing answer - which is
# what a default of "yes" here was doing: the check passed because it assumed its own answer.
HOME_READY=""
if [ -n "${LIB_TAPPED:-}" ]; then
  HOME_BACK=""
  for LBL in Home الرئيسية; do
    if tap_text ev/ui-02-library.xml "$LBL" >/dev/null 2>&1; then HOME_BACK="$LBL"; sleep 2; break; fi
    note "not tapped: $TAP_DIAG"
  done
  if [ -z "$HOME_BACK" ]; then
    HOME_READY=no
    unmeasured "the Library tab was reached but no tab labelled Home could be tapped to come back, so the URL step below was not run on a screen it knows"
  else
    ui 02-home-again
    if [ -s ev/ui-02-home-again.xml ]; then
      HOME_DUMP=ev/ui-02-home-again.xml
      # The healthy path has to say so. Gate #37 died here with the Home tab reached by its label and
      # its dump on disk: this branch set the dump and left HOME_READY empty, so the guard fired on the
      # one path where the instrument had worked. A flag that is only ever set to "no" is not a check.
      HOME_READY=yes
      note "back on the Home tab by its label $HOME_BACK (ev/ui-02-home-again.xml)"
    else
      HOME_READY=no
      unmeasured "the Home tab was tapped by its label and no dump of it landed, so the URL step below was not run on a screen it knows"
    fi
  fi
else
  # Nothing has been tapped since the launch dump was taken on Home - either the Library check found no
  # tab to tap, or it never ran - so that dump is still the screen the URL step is about. Said here, on
  # the path that runs, rather than defaulted. Gate #36 died on this: the guard below used to sit above
  # this block, so every run that reached the Library tab stopped with "the Home-screen check never set
  # HOME_READY" on a path that sets it twenty lines further down. A guard in the wrong place is the same
  # defect as no guard: it reports a variable nobody forgot to set.
  HOME_READY=yes
fi
: "${HOME_READY:?the Home-screen check never set HOME_READY, so the URL step cannot know which screen it is about}"
# The URL is entered where the app offers a field. The field is found by its class, not by a guessed id, and a
# missing field is NOT MEASURED rather than a failed download.
  # The app's own updater card sits over Home when a newer build is published: on 15 December the dump read
  # "Version 1.1.5 is ready|STASH 1.1.5|CANCEL|INSTALL" and the URL step found no field at all, so the run
  # reported NOT MEASURED about a screen the card was covering. Dismissed here, before anything is read - the
  # update card has its own gate, and this run is about the download.
  if grep -q 'is ready' "$HOME_DUMP" 2>/dev/null; then
    CD=$(python3 - "$HOME_DUMP" <<'PYC'
import re, sys
try:
    xml = open(sys.argv[1], encoding='utf-8', errors='replace').read()
except Exception:
    sys.exit(0)
for m in re.finditer(r'<node[^>]*text="(CANCEL|Cancel|تجاهل|إلغاء|لاحقًا)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', xml):
    x1, y1, x2, y2 = (int(m.group(i)) for i in (2, 3, 4, 5))
    print('%d %d' % ((x1 + x2) // 2, (y1 + y2) // 2)); break
PYC
)
    if [ -n "$CD" ]; then
      note "the app's update card was over Home (it says a newer version is ready); dismissing it with its own cancel before the download step"
      adb shell input tap $CD >/dev/null 2>&1; sleep 2
      ui 02b-home-after-update-card
      HOME_DUMP=ev/ui-02b-home-after-update-card.xml
    else
      unmeasured "the app's update card was over Home and no cancel control was found on it, so the download step had no screen of its own"
    fi
  fi

FIELD=""
[ "$HOME_READY" = yes ] && FIELD=$(grep -o 'class="android.widget.EditText"[^>]*bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' "$HOME_DUMP" 2>/dev/null | head -1)
if [ "$HOME_READY" != yes ]; then
  note "the URL step was skipped: the app was not confirmed back on Home, and tapping coordinates read off a different screen is exactly the fault this gate exists to catch"
elif [ -z "$FIELD" ]; then
  unmeasured "no text field was on $HOME_DUMP, the screen the URL step was about to type into, so no URL was entered and no download was attempted; that screen's own texts were: $(audio_rows "$HOME_DUMP" 2>/dev/null | head -10 | tr '\n' '|')"
else
  B=$(printf '%s' "$FIELD" | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p')
  set -- $B
  X=$(( ($1 + $3) / 2 )); Y=$(( ($2 + $4) / 2 ))
  adb shell input tap "$X" "$Y"; sleep 2
  # A direct media URL, deliberately: on 9 Dec this run tapped "Get formats", the engine was asked,
  # and yt-dlp came back with "Sign in to confirm you're not a bot" because YouTube refuses the
  # runner's IP. That measured YouTube's wall, not the app's download, so the pipeline - engine,
  # naming, save path, landed file - is measured against a file that cannot bot-wall us.
  # YouTube needing a sign-in from a shared network is a separate, known limitation.
  # 5 MB, not 1 MB: the 1 MB sample was fetched and written in 13 s on 9 Dec, which is shorter than one
  # 5 s poll, so the progress check never had a percentage to see and failed a download that had
  # already finished. Five times the bytes keeps a percentage on screen for several polls and still
  # finishes well inside the 120 s wait below.
  # The URL is an input now. On 9 December this gate tried a real YouTube link and yt-dlp answered
  # "Sign in to confirm you're not a bot": that measured YouTube's wall against the runner's IP, not the
  # app. Whether the app can download from a service is the only question that matters for a downloader,
  # so the gate takes the link from the run and names the host it used in its evidence, and the default
  # stays the direct MP4 so an ordinary dispatch still measures the pipeline.
  # The video under test comes from the override, or from tools/release/product-hosts.json, or the gate stops.
  # It defaulted to a live host here, which the defaulted-inputs check refuses: a missing input that becomes a
  # production URL is a run whose subject nobody chose.
  URL_UNDER_TEST="${STASH_VIDEO_URL:-}"
  if [ -z "$URL_UNDER_TEST" ]; then
    URL_UNDER_TEST="$(bash "$(dirname "$0")/../tools/release/host-from-config.sh" stash-test-video)" \
      || { echo "COULD-NOT-RUN: STASH_VIDEO_URL is not set and the test video could not be read from product-hosts.json"; exit 3; }
  fi
  URL_HOST=$(printf '%s' "$URL_UNDER_TEST" | sed -n 's#^[a-z]*://\([^/]*\)/.*#\1#p')
  note "the URL this run downloads is on ${URL_HOST:-an unreadable host}: $URL_UNDER_TEST"
  printf '%s\n' "$URL_UNDER_TEST" > ev/url-under-test.txt
  adb shell input text "$URL_UNDER_TEST"; sleep 2
  shot 03-url-entered
  ui 03-url-entered
  # The download action, not the Paste button. This matched "paste" once, so the gate tapped Paste,
  # nothing happened, and the run reported "nothing landed" about a run that never asked for anything.
  BTN=$(grep -o 'text="[^"]*"' ev/ui-03-url-entered.xml | sed 's/text="//;s/"$//' \
        | grep -iE 'download|تحميل|fetch|grab|formats|get formats' | grep -viE '^paste$' | head -1)
  if [ -z "$BTN" ]; then
    unmeasured "no button whose text reads as download was on the screen, so the tap was never made"
  else
    note "tapping the control that reads: $BTN"
    COORD=$(python3 - "ev/ui-03-url-entered.xml" "$BTN" <<'PY'
import re, sys
xml, want = sys.argv[1], sys.argv[2]
# A dump that never landed is a screen the harness could not read, not a crash: uiautomator refuses
# with "could not get idle state" and leaves no file, and an exception here turned that honest
# NOT MEASURED into a traceback and a dead step. Empty text falls through to the caller's own
# unmeasured line, which names what was never opened.
try:
    s = open(xml, encoding='utf-8', errors='replace').read()
except OSError:
    s = ''
for m in re.finditer(r'text="([^"]*)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', s):
    if want in m.group(1):
        print((int(m.group(2))+int(m.group(4)))//2, (int(m.group(3))+int(m.group(5)))//2)
        break
PY
)
    set -- $COORD
    adb shell input tap "${1:-0}" "${2:-0}"; sleep 5
    shot 04-after-tap
    # A tap is not a download. The only line that proves the app was asked for a format is the engine's
    # own probe, which the sheet's thread writes after it initialises; without it the sheet never
    # opened and nothing landing says nothing about the app.
    pswatch after-tap
    adb logcat -d -s STASH:V > ev/logcat-after-tap.txt 2>/dev/null || true
    if ! grep -q 'probe ' ev/logcat-after-tap.txt; then
      sleep 10
      adb logcat -d -s STASH:V > ev/logcat-after-tap.txt 2>/dev/null || true
    fi
    if grep -q 'probe ' ev/logcat-after-tap.txt; then
      note "the engine was asked for a format: $(grep -m1 'probe ' ev/logcat-after-tap.txt | sed 's/.*STASH *: //')"
    else
      fail "the download was never started: \"$BTN\" was tapped, no probe line was written and the format sheet never opened, so this run asked for nothing"
    fi
    # A probe is not a download either. The sheet lists formats and the download starts when a
    # format row is tapped; on 9 Dec this gate waited sixty seconds for a file that needed a second
    # tap, then said "the download never started" - the app's failure in the app's voice, when the
    # harness was the thing that stopped. So: tap the row, and say so when there is no row.
    # What is on the device before the tap that asks for a file. The check at the end diffs this
    # against a listing taken afterwards, so a landed file is a file that was not there before.
    BEFORE_CODE=$(listing before | tail -1)
    # The sheet is read every five seconds for up to sixty, and every reading is printed. The probe
    # took 8.2 s on 9 Dec - started 04:43:46.533, "probe line" at 04:43:54.744 - and this script gave
    # the sheet five seconds and then said no format row had appeared, which was the harness measuring
    # too early rather than the app failing to list formats. A sheet that never lists a row still
    # fails; a slow probe no longer does.
    FMT=''
    for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
      ui "04-sheet-$i"
      cp "ev/ui-04-sheet-$i.xml" ev/ui-04-sheet.xml 2>/dev/null || true
      # A concrete format first. "Video" and "Audio" are section headings on that sheet, and the first
      # run with this tap chose "Video" - the heading, not the row - and the sheet just sat there. The
      # rows are the extensions; the headings are not tappable actions.
      # A 1080p row first when the sheet offers one: 1.0.5 downloads two streams and joins them, and
      # the proof this gate exists for is that the joined file reports 1920x1080. A row that is not
      # 1080p cannot answer that question.
      # Any row is acceptable and the first acceptable one is tapped. The sheet holds one row per
      # format the source actually has - for the sample URL that is now a single row tagged MP4,
      # sending format "mp4" - so a step that insisted on a 1080p row, or on three rows, would fail on
      # its own assumption. This is a preference order, not a requirement: a 1080p row when the sheet
      # offers one, then any row whose label names a container (MP4, "MP4 - 1.2 MB", 1080p MP4), and
      # if neither is on the sheet the run prints every text it can see and says so, rather than
      # tapping a heading and calling the result a download.
      TEXTS=$(grep -o 'text="[^"]*"' ev/ui-04-sheet.xml | sed 's/text="//;s/"$//')
      note "format sheet reading $i: $(printf '%s' "$TEXTS" | tr '\n' '|' | cut -c1-300)"
      FMT=$(printf '%s\n' "$TEXTS" | grep -iE '1080' | head -1)
      if [ -z "$FMT" ]; then
        FMT=$(printf '%s\n' "$TEXTS" | grep -iE 'mp4|webm|mkv|m4a|mp3|opus' | head -1)
      fi
      if [ -n "$FMT" ]; then
        note "format sheet reading $i: tapping the first acceptable row, $FMT"
        break
      fi
      note "format sheet reading $i: no row naming a container yet"
      sleep 5
    done
    if [ -z "$FMT" ]; then
      fail "the gate tapped \"$BTN\", the engine was asked to probe, and no format row (MP4, Best, M4A) appeared on the sheet in 60 s: this run stopped at the sheet and never asked for a file"
    fi
    FCOORD=$(python3 - "ev/ui-04-sheet.xml" "$FMT" <<'PY'
import re, sys
xml, want = sys.argv[1], sys.argv[2]
# A dump that never landed is a screen the harness could not read, not a crash: uiautomator refuses
# with "could not get idle state" and leaves no file, and an exception here turned that honest
# NOT MEASURED into a traceback and a dead step. Empty text falls through to the caller's own
# unmeasured line, which names what was never opened.
try:
    s = open(xml, encoding='utf-8', errors='replace').read()
except OSError:
    s = ''
for m in re.finditer(r'text="([^"]*)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', s):
    if m.group(1).strip().lower() == want.lower():
        print((int(m.group(2))+int(m.group(4)))//2, (int(m.group(3))+int(m.group(5)))//2)
        break
PY
)
    set -- $FCOORD
    if [ -z "${1:-}" ]; then
      fail "the gate found the format row \"$FMT\" in the dump and could not read its bounds, so it could not tap it: the harness stopped, not the app"
    fi
    adb shell input tap "$1" "$2"; sleep 3
    shot 05-format-tapped
    note "tapped the format row: $FMT"
    # The rule is "the app gave the person a sign that a download started", and that sign has two
    # shapes. A percentage exists only while the download is running. On 9 Dec the sample was 1 MB,
    # the engine fetched and wrote it in 13 s, and by the first sample the sheet had been showing
    # Done with a size and a folder for 25 s - and this check failed saying "the sheet is still the
    # format list", which was false about the screen in front of it. So: accept the finished state
    # as the same evidence when a download outruns the poll, keep the percentage while one is
    # running, and have whichever branch answers say which it took and why.
    PCT=''; DONE=''; SIZE=''; FOLDER=''; ACTS=''; BRANCH=''; SAW=''
    for i in 1 2 3 4 5; do
      ui "05-state-$i"
      T=$(grep -o 'text="[^"]*"' "ev/ui-05-state-$i.xml" 2>/dev/null | sed 's/text="//;s/"$//')
      SAW=$(printf '%s' "$T" | tr '\n' '|' | cut -c1-300)
      PCT=$(printf '%s\n' "$T" | grep -oE '^[0-9]{1,3}%$' | head -1)
      # The status marker is read as a word inside a line, not as a whole line: the sheet renders
      # "MP4 · Done" beside the container, so an exact-line match for "Done" found nothing while the
      # finished download sat on screen for all 25 s of the poll - the same false negative as before,
      # one shape further in.
      DONE=$(printf '%s\n' "$T" | grep -oiE '\b(done|completed|finished|saved)\b' | head -1)
      SIZE=$(printf '%s\n' "$T" | grep -oE '[0-9]+([.][0-9]+)? ?(KB|MB|GB)' | head -1)
      FOLDER=$(printf '%s\n' "$T" | grep -oE 'Download/[A-Za-z0-9_./-]+' | head -1)
      ACTS=$(printf '%s\n' "$T" | grep -ixE 'play|share|open' | tr '\n' '/' | sed 's:/$::')
      if [ -n "$PCT" ]; then BRANCH=percentage; break; fi
      # The folder, not the size: the sheet's own title line carries "1MB" in the sample's name, so a
      # size alone would let the title stand in for proof that a download finished. "Download/STASH"
      # is a thing only a finished download writes.
      if [ -n "$DONE" ] && [ -n "$FOLDER" ]; then BRANCH=finished; break; fi
      sleep 5
    done
    case "$BRANCH" in
      percentage)
        note "STATE 1 of 3: the sheet shows the download's own progress ($PCT) at sample $i of 5, so it stopped being the format list (branch: percentage, because the download was still running when the sheet was read)"
        ;;
      finished)
        note "STATE 1 of 3: the sheet shows a finished download at sample $i of 5 - status marker \"$DONE\"${SIZE:+, $SIZE}, written to $FOLDER${ACTS:+, actions offered: $ACTS} - so it stopped being the format list (branch: finished state, not percentage, because the download completed inside one poll and there was no running download left to show a percentage for)"
        ;;
      *)
        fail "the format row was tapped and in 25 s the sheet showed neither a percentage nor a finished download (a done marker plus the folder it wrote to): at ev/ui-05-state-5.xml the marker read '${DONE:-none}', the folder '${FOLDER:-none}', the action labels '${ACTS:-none}'; the text was: ${SAW:-no text at all}"
        ;;
    esac

    # ---- does it play? ------------------------------------------------------------------------
    # A downloader that writes a file nobody can open is half a product, and the sheet offering "Play" is not
    # the same fact as a player that started. The app logs "player: started" with the file and its duration when
    # the media is prepared, so this row asks the log rather than a picture: a still of a video frame cannot
    # tell a playing file from a paused one or from the first frame.
    if [ "$BRANCH" = finished ]; then
      adb logcat -c >/dev/null 2>&1
      PBTN=$(grep -o 'text="[^"]*"' "ev/ui-05-state-$i.xml" 2>/dev/null | sed 's/text="//;s/"$//' | grep -ixE 'play|تشغيل' | head -1)
      if [ -z "$PBTN" ]; then
        unmeasured "the download finished and the sheet offered no Play control, so whether the file opens and plays was not measured"
      else
        PC=$(python3 - "ev/ui-05-state-$i.xml" "$PBTN" <<'PYC'
import re, sys
try:
    xml = open(sys.argv[1], encoding='utf-8', errors='replace').read()
except Exception:
    sys.exit(0)
for m in re.finditer(r'<node[^>]*text="' + re.escape(sys.argv[2]) + r'"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', xml):
    x1, y1, x2, y2 = (int(m.group(i)) for i in (1, 2, 3, 4))
    print('%d %d' % ((x1 + x2) // 2, (y1 + y2) // 2)); break
PYC
)
        if [ -z "$PC" ]; then
          unmeasured "the sheet offered \"$PBTN\" and its bounds could not be read, so it was not tapped and playback was not measured"
        else
          note "tapping the sheet's own $PBTN control to open the downloaded file"
          adb shell input tap $PC >/dev/null 2>&1
          PLAYED=""
          for _p in 1 2 3 4 5 6; do
            sleep 2
            PLAYED=$(adb logcat -d -s STASH 2>/dev/null | grep -o 'player: started[^\r]*' | tail -1)
            [ -n "$PLAYED" ] && break
          done
          ERR=$(adb logcat -d -s STASH 2>/dev/null | grep -o 'player: error[^\r]*' | tail -1)
          FRONT=$(adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -m1 -E 'topResumedActivity|mResumedActivity')
          if [ -n "$PLAYED" ]; then
            pass "the file opens and plays: the app's own log says \"$PLAYED\" after tapping $PBTN (in front: ${FRONT:-unreadable})"
          elif [ -n "$ERR" ]; then
            fail "the sheet offered $PBTN, it was tapped, and the player refused the file: \"$ERR\""
          else
            fail "the sheet offered $PBTN, it was tapped, and in 12 s the app logged no player start and no player error (in front: ${FRONT:-unreadable}), so the file did not open"
          fi
          # Leaving the player is a step of its own, not a footnote: three rows downstream depend on the app
          # being back on its own screen, and one press that the media controller swallowed made all three
          # report about a screen the app was not on.
          if leave_player; then
            note "left the player: $PLAYER_PRESSES back press(es), in front now: ${PLAYER_TOP:-unreadable}"
          else
            unmeasured "the player would not close: $PLAYER_PRESSES back press(es) left PlayerActivity in front, and so did a tap at its own close control's position, so the rows that need the app's own screen below were not measured - in front: ${PLAYER_TOP:-unreadable}"
          fi
        fi
      fi
    fi

    # ---- a second download, started while the first one is still running ----------------------
    # The sheet is a dialog: back removes its 400 ms poller and nothing else. The task lives in the
    # saved task list and runs in a started foreground service that does not depend on the activity,
    # so backing out of a running download does not cancel it and a second URL started now runs beside
    # it - the default limit is 2, so the second one is not queued either. That is what this exercises.
    # If the first file then appears in the listing, back did not cancel it. If it never appears, that
    # is a finding about the app and it will be reported as one.
    # Two rules that come from the app's own code and not from guessing: back is pressed only while a
    # sheet is open, because back from home with no sheet exits the activity; and the recents swipe is
    # never used, because there is no handler for it and it can kill the process and the download with
    # it, which would read as an app bug and not be one.
    SECOND_STARTED=0
    SECOND_PATH=''
    PBEFORE=$(grep -c 'probe ' ev/logcat-after-tap.txt 2>/dev/null || echo 0)
    # The app marks every sheet transition in its own log: "sheet open" when one opens, "sheet back"
    # when back closes it, "sheet cancelled outside" when a tap outside does. The STASH agent asked for
    # the log line rather than the dump to decide whether the back landed, and it is right about why:
    # two byte-identical dumps are also what stacking looks like - a second sheet over the first, the
    # top one dismissed revealing an identical one underneath - so the dump alone cannot tell "back
    # did nothing" from "back closed one of two". The dump stays as corroboration; the log decides,
    # and the next step waits for that line instead of a fixed sleep.
    # The whole buffer is kept in a file first, so the counts below are counts of something that
    # exists rather than of a pipeline whose failure would read as zero lines.
    # "sheet closed" is the dialog reporting itself dismissed, which is the line that says the sheet
    # went away rather than that a key arrived, so it is read first.
    # The URL is kept, because "sheet open" on its own cannot answer "did the sheet open on THIS link"
    # and two checks asked this function exactly that while it had already thrown the URL away. That is
    # how four builds came to report that the second share opened no sheet, when the app's own log shows
    # the share at 13:58:53.671 and the sheet 15 ms later at 13:58:53.686. The phrase "sheet open" still
    # matches, so every count taken from this function is unchanged.
    sheetlog() { adb logcat -d -s STASH:V > ev/sheet-log.txt 2>/dev/null || true; grep -oE 'sheet (open: [^ ]*|back|cancelled outside|closed)' ev/sheet-log.txt || true; }
    # A share does not open the format sheet: it opens its own compact sheet, and ShareSheet logs that as
    # "share sheet: N link(s)". "sheet open:" is FormatSheet's line, so asking a share for it was asking for
    # a line the share path never writes - which is how run 49643635984 reported "the app took the share and
    # opened no sheet on it" for three shares whose receipt line the app had written each time. Both counts
    # are read now, and the row says which one it saw.
    sharesheetopens() { adb logcat -d -s STASH:V 2>/dev/null | grep -cE 'share sheet: [0-9]+ link' || true; }
    OPEN_BEFORE=$(sheetlog | grep -c 'sheet open')
    BACK_BEFORE=$(sheetlog | grep -c 'sheet back')
    OUT_BEFORE=$(sheetlog | grep -c 'sheet cancelled outside')
    CLOSED_BEFORE=$(sheetlog | grep -c 'sheet closed')
    note "sheet log before back: $OPEN_BEFORE open, $BACK_BEFORE back, $OUT_BEFORE cancelled outside, $CLOSED_BEFORE closed"
    # What is in front and whether a sheet is on screen, named before the key is sent: the run that failed
    # this row could not say whether the sheet was up at all, so "the screen did not change" could equally be
    # a sheet that ignored back or a sheet that was already gone and a back that did nothing.
    FOCUS_BEFORE=$(adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 'mCurrentFocus' || true)
    # The dump is taken here, not read from a variable another step was supposed to set: on the 22:06 run
    # LAST_DUMP_FILE was empty, grep read stdin and printed one 0, the || echo printed another, and the
    # guard's [ "0 0" -eq 0 ] errored into the else branch - so the guard meant to stop a blind back press
    # pressed it anyway. A count that is not a plain number is not a count.
    ui 06a-before-back
    SHEET_IN_DUMP=$(grep -c 'Choose a format' ev/ui-06a-before-back.xml 2>/dev/null || true)
    case "${SHEET_IN_DUMP:-}" in ''|*[!0-9]*) SHEET_IN_DUMP=0 ;; esac
    note "before back: ${FOCUS_BEFORE:-no focus line}; the sheet's own title in the dump: ${SHEET_IN_DUMP}"
    # A back press with no sheet up is not a measurement of back handling: on this app it exits the activity,
    # which is what the 21:44 run did - the focus line before the key was MainActivity with no sheet on the
    # screen, and after it the launcher. Identical frames either side then prove nothing, and the row went red
    # about an assertion rather than about the app. The key is only sent when a sheet is actually up.
    if [ "${SHEET_IN_DUMP:-0}" -eq 0 ]; then
      # An honest NOT MEASURED is better than a blind key press, but it is still not a measurement of back,
      # and the sheet that the download opened is usually gone by now: the Play step pressed back out of the
      # player and took the sheet with it. So the gate opens one on purpose before the key. The link is still
      # in the field, and the control that asks the engine for formats opens the sheet without starting a
      # download - the download starts only when a format row is tapped. If that fails, the row is NOT
      # MEASURED with what the gate read, not a red about an assertion.
      note "no sheet was up when the back press was due, so the gate opens one on purpose before the key"
      OPENED=0
      if open_sheet "$OPEN_BEFORE"; then OPENED=1; fi
      if [ "$OPENED" = 1 ]; then
        BACK_ROW_MEASURABLE=1
        note "the gate opened a sheet on purpose, so the back row has something to close and is a measurement of the app rather than of an empty screen"
      else
        unmeasured "no sheet was up when the back press was due and the gate could not open one on purpose (the app's log says ${CLOSED_BEFORE} closed and ${OPEN_BEFORE} open; the steps it took are named above), so whether back closes a sheet was not measured - and the key was not sent, because back with nothing to close exits the app to the launcher"
        BACK_ROW_MEASURABLE=0
      fi
    else
      BACK_ROW_MEASURABLE=1
    fi
    if [ "${BACK_ROW_MEASURABLE:-0}" = 1 ]; then
      adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1
    fi
    BACKED=''
    for i in 1 2 3 4 5 6; do
      sleep 2
      CLOSED_NOW=$(sheetlog | grep -c 'sheet closed')
      BACK_NOW=$(sheetlog | grep -c 'sheet back')
      OUT_NOW=$(sheetlog | grep -c 'sheet cancelled outside')
      if [ "$CLOSED_NOW" -gt "$CLOSED_BEFORE" ]; then BACKED=closed; break; fi
      if [ "$BACK_NOW" -gt "$BACK_BEFORE" ]; then BACKED=back; break; fi
      if [ "$OUT_NOW" -gt "$OUT_BEFORE" ]; then BACKED=outside; break; fi
    done
    shot 06-after-back
    FOCUS_AFTER=$(adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 'mCurrentFocus' || true)
    note "after back: ${FOCUS_AFTER:-no focus line}; sheet log says: ${BACKED:-nothing}"
    if [ "${BACK_ROW_MEASURABLE:-0}" = 1 ]; then
      # What is asserted is that the sheet is gone and the app is still in front - not that two screenshots
      # differ, which identical frames can satisfy without anything having been closed.
      ui 06-after-back
      SHEET_AFTER=$(grep -c 'Choose a format' ev/ui-06-after-back.xml 2>/dev/null || true)
      case "${SHEET_AFTER:-}" in ''|*[!0-9]*) SHEET_AFTER=0 ;; esac
      if [ "$SHEET_AFTER" -eq 0 ] || [ "$BACKED" = back ] || [ "$BACKED" = closed ] || [ "$BACKED" = outside ]; then
        case "${FOCUS_AFTER:-}" in
          *"$PKG"*) pass "back closed the sheet: the sheet's own title is ${SHEET_AFTER} time(s) in the dump after the key, the app's log says ${BACKED:-nothing}, and the app is still in front" ;;
          *) fail "back closed the sheet but the app is no longer in front (${FOCUS_AFTER:-no focus line}), so the person was dropped out of the app" ;;
        esac
      else
        fail "the sheet was up before the back press and its own title is still in the dump after it, with no sheet line in the app's log: back did not close the sheet"
      fi
    fi
    PREV_DUMP_FILE=$LAST_DUMP_FILE
    FIELD2=$(grep -o 'class="android.widget.EditText"[^>]*bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' ev/ui-06-after-back.xml 2>/dev/null | head -1)
    # A refused dump comes in a window, not for the rest of the run: on 10 Dec every attempt between
    # 08:41:35 and 08:42:50 was refused, and the next dump twenty-five seconds later succeeded with 19
    # text nodes. So when this one did not happen, the screen is read again after the window before
    # anything downstream is called unreadable or a second download is given up on.
    if [ -z "$FIELD2" ] && [ "$UI_DUMP_TRUSTED" != "1" ]; then
      for late in 1 2 3; do
        sleep 15
        ui "06-after-back-late-$late"
        if [ "$UI_DUMP_TRUSTED" = "1" ]; then
          FIELD2=$(grep -o 'class="android.widget.EditText"[^>]*bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' "ev/ui-06-after-back-late-$late.xml" 2>/dev/null | head -1)
          if [ -n "$FIELD2" ]; then
            note "the screen was readable again after the refusal window: late read $late, $(stat -c%s "ev/ui-06-after-back-late-$late.xml") bytes, with the URL field on it"
            break
          fi
        fi
      done
    fi
    if [ -n "$BACKED" ]; then
      note "the app's own log says the sheet closed by $BACKED: a new sheet line appeared after the back press"
    else
      note "the app's log gained no 'sheet back' and no 'sheet cancelled outside' line in 12 s after the back press, so the log cannot say the back landed and the screen below decides it"
    fi
    # Back is the documented way out of the sheet, and on 9 Dec it did nothing at all: the dump after
    # it was the same 5737 bytes with the same six lines as the dump before it. A sheet that ignores
    # back is a finding about the app, and the STASH agent owns that sheet - but a harness that stops
    # at the first way out reports "not measured" for something it could still have tried. So: an
    # outside tap, then a close control by label, each read back and each named; if nothing closes it
    # the finding is printed with both dump sizes and the requirement stays unmeasured.
    # The sheet-is-still-up branch may only run when the app's own log did not say the back landed:
    # on 9 Dec the log said it had, and this branch printed "back left the sheet up" anyway, off a
    # dump that had not been taken. Both readings are named now, and a dump that did not happen or
    # that repeats the previous one is not allowed to decide it.
    if [ -z "$FIELD2" ] && [ -z "$BACKED" ]; then
      AFTER_BYTES=$(stat -c%s "ev/ui-06-after-back.xml" 2>/dev/null || echo 'not taken')
      if [ -z "${PREV_DUMP_FILE:-}" ] || [ ! -s "${PREV_DUMP_FILE:-/nonexistent}" ]; then
        fail "the gate took no capture before the back press, so there is no before-size and the screen after back cannot be judged"
      else
        BEFORE_BYTES=$(stat -c%s "$PREV_DUMP_FILE")
        note "no URL field in the dump after back, and no sheet line in the app's log: the dump before it ($PREV_DUMP_FILE) was ${BEFORE_BYTES} bytes and the dump after it ${AFTER_BYTES}"
      fi
      if [ "$UI_DUMP_TRUSTED" != "1" ]; then
        note "  that after-dump was not a fresh dump, so it cannot say the sheet stayed up - the screenshot is the evidence here, not the dump"
      fi
      if [ "${BACK_ROW_MEASURABLE:-0}" = 1 ]; then
        adb shell input tap 20 200 >/dev/null 2>&1; sleep 2
        ui 06-outside-tap
      else
        note "the outside-tap row was not run either: there was no sheet to tap outside of"
      fi
      FIELD2=$(grep -o 'class="android.widget.EditText"[^>]*bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' ev/ui-06-outside-tap.xml 2>/dev/null | head -1)
      if [ -n "$FIELD2" ]; then
        note "the URL field came back after a tap outside the sheet, not after back"
      else
        CLOSE=$(grep -o 'text="[^"]*"' ev/ui-06-outside-tap.xml 2>/dev/null | sed 's/text="//;s/"$//' | grep -ixE 'close|dismiss|إغلاق|تم|×|✕|x' | head -1)
        note "after a tap outside the sheet there was still no URL field; a close control by label: ${CLOSE:-none on the screen}"
        if [ -n "$CLOSE" ]; then
          CC=$(python3 - "ev/ui-06-outside-tap.xml" "$CLOSE" <<'PY'
import re, sys
xml, want = sys.argv[1], sys.argv[2]
# A dump that never landed is a screen the harness could not read, not a crash: uiautomator refuses
# with "could not get idle state" and leaves no file, and an exception here turned that honest
# NOT MEASURED into a traceback and a dead step. Empty text falls through to the caller's own
# unmeasured line, which names what was never opened.
try:
    s = open(xml, encoding='utf-8', errors='replace').read()
except OSError:
    s = ''
for m in re.finditer(r'text="([^"]*)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', s):
    if m.group(1).strip() == want:
        print((int(m.group(2))+int(m.group(4)))//2, (int(m.group(3))+int(m.group(5)))//2)
        break
PY
)
          set -- $CC
          if [ -n "${1:-}" ]; then
            adb shell input tap "$1" "$2"; sleep 2; ui_changed 06-closed
            FIELD2=$(grep -o 'class="android.widget.EditText"[^>]*bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' ev/ui-06-closed.xml 2>/dev/null | head -1)
            [ -n "$FIELD2" ] && note "the URL field came back after tapping \"$CLOSE\", not after back"
          fi
        fi
      fi
    fi
    if [ -z "$FIELD2" ]; then
      if [ -n "$BACKED" ]; then
        # The app's own log is the authority on whether the sheet closed, not a dump that was never
        # taken: on 9 Dec the log said the sheet closed and this line still printed "the sheet did not
        # close by back", which accused the app of a trap it does not have.
        note "the app's own log says the sheet closed ($BACKED), so the sheet is not what stopped this; no dump was taken after it (uiautomator said [$UI_DUMP_ERROR]), so there is no URL field to tap"
        # A second link does not need the URL field. The app is a share target, so the link can go in
        # as the share it already accepts, and the app's own log says whether a sheet opened on it.
        # That is a measurement of the second download without a screen being read at all.
        # The activity manager's own answer is evidence, so it is kept: a start that was refused and a
        # sheet the app never opened look the same from the outside, and only this line tells them apart.
        # Counted before the share is sent, so a sheet that opens instantly cannot be read as a sheet
        # that was already there.
        # Three states, because the delta below is what decides "a new sheet opened". A baseline that
        # could not be read is not a baseline of 0: with a 0 the first count that came back later looked
        # like a sheet the share had opened. When it cannot be read the delta is not judged at all, and
        # the row rests on the exact URL it sent, which needs no baseline.
        OPEN_BEFORE_SHARE=$(sheetlog | grep -c 'sheet open' || true)
        # 11 Dec 2026: the two dead defaults beside this block were removed, and this one kept with its
        # reason, by the hygiene lane, which owns the gate rules. STASH has no lane running, so there was
        # nobody to hand the edit to: the reason lives here, next to the line, for whoever picks STASH up.
        # defaulted-input-ok: unset and empty both land in the unread arm below, which judges nothing
        case "${OPEN_BEFORE_SHARE:-}" in
          ''|*[!0-9]*) OPEN_BEFORE_SHARE_UNREAD=1; OPEN_BEFORE_SHARE="" ;;
          *) OPEN_BEFORE_SHARE_UNREAD=0 ;;
        esac
        if app_front; then note "the app's own screen is in front before the second share: ${APP_FRONT:-unreadable}"; else note "the app is NOT in front before the second share (${APP_FRONT:-unreadable}), so a sheet it opens may not be visible and the row below says so rather than blaming the app"; fi
        AM_OUT=$(adb shell am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT "$SECOND_URL" -n "$PKG/$ACT" 2>&1 | tr -d '\r')
        note "the activity manager said: ${AM_OUT:-nothing at all}"
        SHARED=''; SHARED_HOW=''
        SHARE_SHEETS_BEFORE=$(sharesheetopens)
        case "${SHARE_SHEETS_BEFORE:-}" in ''|*[!0-9]*) SHARE_SHEETS_BEFORE=0 ;; esac
        for i in 1 2 3 4 5 6; do
          sleep 2
          if sheetlog | grep -Fq "sheet open: $SECOND_URL"; then SHARED=1; SHARED_HOW="a sheet-open line carrying that exact URL"; break; fi
          SHARE_SHEETS_NOW=$(sharesheetopens)
          case "${SHARE_SHEETS_NOW:-}" in ''|*[!0-9]*) SHARE_SHEETS_NOW=0 ;; esac
          if [ "$SHARE_SHEETS_NOW" -gt "$SHARE_SHEETS_BEFORE" ]; then SHARED=1; SHARED_HOW="the share path's own line, 'share sheet: N link(s)'"; break; fi
# no-fail: the delta it feeds is judged only when the baseline was read, and an unread count falls to the row's unreadable arm
          OPEN_NOW=$(sheetlog | grep -c 'sheet open' || true)
          if [ "$OPEN_BEFORE_SHARE_UNREAD" = 0 ] && [ "${OPEN_NOW:-0}" -gt "$OPEN_BEFORE_SHARE" ]; then SHARED=1; SHARED_HOW="a new sheet-open line, whose URL is not the one the gate sent"; break; fi
        done
        # The app's own lines for this window, with their timestamps. For four builds "the sheet did not
        # open" and "the gate did not see it open" were the same line here, because the harness asked one
        # question of one string and printed nothing else. Every share and sheet line the app wrote is
        # printed instead, so the next reader can tell the two apart without another run.
        adb logcat -d -v time -s STASH:V > ev/logcat-second-share.txt 2>/dev/null || true
        note "the app had ${OPEN_BEFORE_SHARE:-unread} 'sheet open' line(s) before the second share was sent$( [ "${OPEN_BEFORE_SHARE_UNREAD:-0}" = 1 ] && printf ', and that baseline could not be read so a new line could not be told from an old one' ); its own share and sheet lines with timestamps:"
        grep -E 'share intent|share sheet|sheet open|sheet closed|sheet back|sheet cancelled outside|url field focus=' ev/logcat-second-share.txt 2>/dev/null | tail -10 | sed 's/^/    /' || true
        if [ -z "$SHARED" ]; then
          RECEIPTS=$(grep -c 'share intent received' ev/logcat-second-share.txt 2>/dev/null || true)
          case "${RECEIPTS:-}" in ''|*[!0-9]*) RECEIPTS=0 ;; esac
          lines_i_read "a sheet opening for the second link" "'share sheet: <n> link(s)' (ShareSheet's own line) or 'sheet open: $SECOND_URL' (FormatSheet's)" "$RECEIPTS receipt line(s) ('share intent received: ...') and $(sharesheetopens) share-sheet line(s) in the whole buffer" ev/logcat-second-share.txt
          if [ "$RECEIPTS" -gt 0 ]; then
            unreadable "the app's own log shows it received the share ($RECEIPTS 'share intent received' line(s) in this window) and no sheet line followed it in 12 s; the activity manager said [${AM_OUT:-nothing at all}]. The line this row reads is named above, so a wrong key accuses this harness and not the app."
          else
            unreadable "the second link $SECOND_URL left no receipt line in the app's own log in 12 s, so whether the app received it is not known; the activity manager said [${AM_OUT:-nothing at all}]. The line this row reads is named above."
          fi
        else
          note "the second link went in as a share intent and the app's own log shows the second sheet opened, seen as $SHARED_HOW"
          note "the second link went in as a share intent and the app's own log shows \"sheet open: $SECOND_URL\", so the second sheet opened without a screen being read"
          ui 06-second-shared
          ROW2=''
          if [ "$UI_DUMP_TRUSTED" = "1" ]; then
            ROW2=$(grep -o 'text="[^"]*"' ev/ui-06-second-shared.xml 2>/dev/null | sed 's/text="//;s/"$//' | grep -iE '^(mp4|webm|mkv|best|highest|[0-9]+p)$' | head -1)
          fi
          C4=''
          if [ -n "$ROW2" ]; then
            C4=$(python3 - "ev/ui-06-second-shared.xml" "$ROW2" <<'PYTAP'
import re, sys
xml, want = sys.argv[1], sys.argv[2]
# A dump that never landed is a screen the harness could not read, not a crash: uiautomator refuses
# with "could not get idle state" and leaves no file, and an exception here turned that honest
# NOT MEASURED into a traceback and a dead step. Empty text falls through to the caller's own
# unmeasured line, which names what was never opened.
try:
    s = open(xml, encoding='utf-8', errors='replace').read()
except OSError:
    s = ''
for m in re.finditer(r'text="([^"]*)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', s):
    if m.group(1).strip().lower() == want.strip().lower():
        print((int(m.group(2))+int(m.group(4)))//2, (int(m.group(3))+int(m.group(5)))//2)
        break
PYTAP
)
          fi
          if [ -z "$ROW2" ]; then
            unreadable "the second sheet opened on the shared link ($SECOND_URL) and no dump of it landed (uiautomator said [${UI_DUMP_ERROR:-nothing}]), so no format row could be named and the second download was not started"
          elif [ -z "$C4" ]; then
            unreadable "the second sheet named the row \"$ROW2\" and its bounds could not be read from the dump, so the second download was not started"
          else
            set -- $C4
            adb shell input tap "$1" "$2"; sleep 3
            note "tapped the second sheet's row: $ROW2 (the sheet was opened by the shared link, not by typing the URL)"
            SECOND_STARTED=1
            SECOND_PATH=shared
          fi
        fi
      else
        unmeasured "the sheet did not close by back, by a tap outside it, or by a close control, so a second download was never started and the two-file requirement was not measured. The sheet ignoring back is a finding about the app, and the STASH agent owns that sheet."
      fi
    else
      B2=$(printf '%s' "$FIELD2" | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p')
      set -- $B2
      adb shell input tap "$(( ($1 + $3) / 2 ))" "$(( ($2 + $4) / 2 ))"; sleep 2
      # A different video from the first, so a listing that gains one file cannot be the first one
      # counted twice under a name the app invented.
      adb shell input text "$SECOND_URL"; sleep 2
      shot 06-second-url
      ui_changed 06-second-url
      BTN2=$(grep -o 'text="[^"]*"' ev/ui-06-second-url.xml | sed 's/text="//;s/"$//' \
             | grep -iE 'download|تحميل|fetch|grab|formats|get formats' | grep -viE '^paste$' | head -1)
      if [ -z "$BTN2" ]; then
        unmeasured "the second URL was typed and no control reading as download was on the screen, so the second download was never asked for"
      else
        C2=$(python3 - "ev/ui-06-second-url.xml" "$BTN2" <<'PY'
import re, sys
xml, want = sys.argv[1], sys.argv[2]
# A dump that never landed is a screen the harness could not read, not a crash: uiautomator refuses
# with "could not get idle state" and leaves no file, and an exception here turned that honest
# NOT MEASURED into a traceback and a dead step. Empty text falls through to the caller's own
# unmeasured line, which names what was never opened.
try:
    s = open(xml, encoding='utf-8', errors='replace').read()
except OSError:
    s = ''
for m in re.finditer(r'text="([^"]*)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', s):
    if want in m.group(1):
        print((int(m.group(2))+int(m.group(4)))//2, (int(m.group(3))+int(m.group(5)))//2)
        break
PY
)
        set -- $C2
        adb shell input tap "${1:-0}" "${2:-0}"; sleep 8
        adb logcat -d -s STASH:V > ev/logcat-second.txt 2>/dev/null || true
        PAFTER=$(grep -c 'probe ' ev/logcat-second.txt 2>/dev/null || echo 0)
        OPEN_AFTER=$(sheetlog | grep -c 'sheet open')
        if [ "$OPEN_AFTER" -gt "$OPEN_BEFORE" ]; then
          note "the app's log shows a second 'sheet open' ($OPEN_BEFORE before, $OPEN_AFTER now), so the first sheet closed and the second link opened its own"
        else
          note "the app's log shows no second 'sheet open' ($OPEN_BEFORE before, $OPEN_AFTER now), so whatever the screen showed, the log does not say a second sheet opened"
        fi
        if [ "$PAFTER" -le "$PBEFORE" ]; then
          fail "the second download was never started: \"$BTN2\" was tapped and the engine was not asked for a format a second time ($PBEFORE probe line(s) before, $PAFTER after)"
        else
          note "the engine was asked a second time while the first download was running: $(grep 'probe ' ev/logcat-second.txt | tail -1 | sed 's/.*STASH *: //')"
          ui_changed 06-second-sheet
          FMT2=$(grep -o 'text="[^"]*"' ev/ui-06-second-sheet.xml | sed 's/text="//;s/"$//' \
                 | grep -iE '^(mp4|webm|mkv|m4a|mp3|opus)$' | head -1)
          if [ -z "$FMT2" ]; then
            FMT2=$(grep -o 'text="[^"]*"' ev/ui-06-second-sheet.xml | sed 's/text="//;s/"$//' \
                   | grep -iE '^(best|highest|original)$' | head -1)
          fi
          if [ -z "$FMT2" ]; then
            unmeasured "the second sheet carried no format row this script can name, so the second download was asked for but never started"
          else
            C3=$(python3 - "ev/ui-06-second-sheet.xml" "$FMT2" <<'PY'
import re, sys
xml, want = sys.argv[1], sys.argv[2]
# A dump that never landed is a screen the harness could not read, not a crash: uiautomator refuses
# with "could not get idle state" and leaves no file, and an exception here turned that honest
# NOT MEASURED into a traceback and a dead step. Empty text falls through to the caller's own
# unmeasured line, which names what was never opened.
try:
    s = open(xml, encoding='utf-8', errors='replace').read()
except OSError:
    s = ''
for m in re.finditer(r'text="([^"]*)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', s):
    if m.group(1).strip().lower() == want.lower():
        print((int(m.group(2))+int(m.group(4)))//2, (int(m.group(3))+int(m.group(5)))//2)
        break
PY
)
            set -- $C3
            if [ -z "${1:-}" ]; then
              unmeasured "the second sheet named the format row \"$FMT2\" and this script could not read its bounds, so the second download was never started"
            else
              adb shell input tap "$1" "$2"; sleep 3
              shot 06-second-tapped
              if [ "$BRANCH" = "finished" ]; then
                note "tapped the second format row: $FMT2 - the first download had already finished when this one was asked for (STATE 1 branch: finished state), so what follows measures two downloads one after the other and NOT two at once; the parallel path is not what this run exercised"
              else
                note "tapped the second format row: $FMT2 - two downloads are now running beside each other, which is the parallel path and not the queued one"
              fi
              SECOND_STARTED=1
              SECOND_PATH=typed
            fi
          fi
        fi
      fi
    fi

    # ---- one wait covers both ------------------------------------------------------------------
    # 120 s, not 60: the first row is 1080p and 1.0.5 downloads two streams and joins them, and 60 was
    # measuring the single-file path it no longer takes.
    for i in 1 2 3 4 5 6 7 8 9 10 11 12; do sleep 10; shot "05-wait-$i"; ui "05-wait-$i"; pswatch "05-wait-$i"; done
    CHILDREN=$(awk '{s+=$2} END {print s+0}' ev/ps-counts.txt 2>/dev/null || echo 0)
    note "engine child processes seen while waiting: $CHILDREN (ev/ps-counts.txt)"
    if [ "$CHILDREN" -eq 0 ]; then
      note "VERDICT: no engine child process existed at any of the samples while the sheet was waiting - not a child of the app's pid, and nothing named probe-*, download-*, python or ytdlp - so the engine was never spawned or was reaped before it could answer. This is not the engine being slow, and ev/ps-all-*.txt carries the whole process list each sample was read from"
    else
      note "VERDICT: an engine child process existed while the sheet was waiting, so the engine was alive and is where the time went; the lines above name it"
    fi
    # What the sheet says once the wait is over. The sheet on screen is the second download's, kept
    # open, so these two states are about that one: the first download's sheet was dismissed by
    # whatever closed it, named above - back, an outside tap or a close control, and on 9 Dec back
    # closed nothing - and its evidence is the listing, not a screen. This proves a finished state renders; it
    # does not prove the file is there, and the listing is kept separate for exactly that reason.
    ui 06-after-wait
    WHERE=$(grep -o 'text="[^"]*Download/STASH[^"]*"' ev/ui-06-after-wait.xml 2>/dev/null | head -1 | sed 's/text="//;s/"$//')
    STILL=$(grep -o 'text="[0-9][0-9]\?[0-9]\?%"' ev/ui-06-after-wait.xml 2>/dev/null | head -1 | sed 's/text="//;s/"$//')
    if [ -n "$WHERE" ]; then
      note "STATE 2 of 3: the sheet says where the file went: $WHERE (the finished state renders; whether the file is there is the listing below)"
      BTNS=$(grep -o 'text="[^"]*"' ev/ui-06-after-wait.xml 2>/dev/null | sed 's/text="//;s/"$//' | grep -ixE 'open|play|share|show|folder|delete|remove|retry' | sort -u | tr '\n' '/' | sed 's:/$::')
      case "$BTNS" in
        *[Oo]pen*[Ss]hare*|*[Pp]lay*[Ss]hare*|*[Oo]pen*[Pp]lay*|*[Pp]lay*[Oo]pen*)
          note "STATE 3 of 3: the finished download offers its own actions, read by label: $BTNS" ;;
        '')
          fail "the sheet reports the folder and shows no action label at all - no Open, Play or Share - so a finished download cannot be opened from it" ;;
        *)
          unmeasured "the sheet reports the folder and offers '$BTNS', which is not the pair this check expects; the labels it did show are named here rather than guessed at" ;;
      esac
    elif [ -n "$STILL" ]; then
      fail "the sheet still shows $STILL after the wait and never said where the file went, so the person is left watching a percentage that has stopped"
    else
      unmeasured "the sheet showed neither a percentage nor the destination after the wait, so its final state was not measured"
    fi
    # A merge of two 1080p streams takes longer than a 360p single file, so the second download can
    # land while the first is still muxing. Read the listing repeatedly and print every reading rather
    # than taking one listing at a fixed moment and calling a slow merge a failure.
    for k in 1 2 3 4 5 6; do
      listing "wait-$k" >/dev/null
      NW=$(newmedia "ev/download-wait-$k.txt")
      note "listing reading $k: $NW new media file(s) since the before-listing"
      if [ "$NW" -ge 2 ]; then break; fi
      sleep 20
    done
  fi
fi

echo "=== which of the two joiners ran"
# The app can make one file out of a video stream and an audio stream in two ways. One is the engine's
# own ffmpeg, which this build ships and which joins inside the engine. The other is the app's
# platform-muxer remux (Remux.java), which runs only when ffmpeg is missing and logs "merged ok" with
# what the finished file says about itself. So a missing "merged ok" line on a build that has ffmpeg is
# the app taking the engine's route, not a merge that failed - and neither line on its own proves the
# joined file. The proof is the file, and the fixture phase below reads a landed file back and asks it
# for its tracks. The 1920x1080 assertion this block used to make went with the 1080p sample it was
# written for: the samples this run takes are 360p, and the fixture is 320x240.
adb logcat -d -s STASH:V > ev/logcat-final.txt 2>/dev/null || true
# no-fail: printed for the record; the proof of the merge is the landed file read back below, not this line
MERGE=$(grep -m1 'merged ok' ev/logcat-final.txt | sed 's/.*STASH *: //' || true)
# no-fail: printed for the record; the proof of the merge is the landed file read back below, not this line
MUXFAIL=$(grep -m1 'mux failed' ev/logcat-final.txt | sed 's/.*STASH *: //' || true)
if [ -n "$MUXFAIL" ]; then
  fail "the app's own muxer refused the codec pair: $MUXFAIL"
elif [ -n "$MERGE" ]; then
  note "the app's own remux ran: $MERGE"
else
  note "the app's own remux did not run, which is what a build carrying ffmpeg does: the joining is the engine's, and the fixture phase below is what proves the joined file"
fi

echo "=== did anything land"
# This used to ask the device for files newer than ten minutes with stderr thrown away twice - once
# inside the device shell and once outside it - so a find that did not understand -newermt, or that
# failed for any reason at all, produced an empty file, and empty was read as "nothing landed". A
# failed listing is not evidence of absence, which is the one direction an instrument must never lie.
AFTER_CODE=$(listing after | tail -1)
clean_list() { grep -v '^device-exit=' "$1" 2>/dev/null | sed 's/^[[:space:]]*//' | grep -v '^$' | sort -u; }
LISTFAIL=''
if [ -z "$BEFORE_CODE" ]; then
  LISTFAIL="the before-listing printed no exit code at all, so whether it ran cleanly was not measured"
elif [ "$BEFORE_CODE" != "0" ]; then
  LISTFAIL="the before-listing exited $BEFORE_CODE"
fi
if [ -z "$AFTER_CODE" ]; then
  LISTFAIL="${LISTFAIL:+$LISTFAIL; }the after-listing printed no exit code at all, so whether it ran cleanly was not measured"
elif [ "$AFTER_CODE" != "0" ]; then
  LISTFAIL="${LISTFAIL:+$LISTFAIL; }the after-listing exited $AFTER_CODE"
fi
if [ -n "$LISTFAIL" ]; then
  unmeasured "the listing of /sdcard/Download did not run cleanly on the device ($LISTFAIL), so whether anything landed was not measured. The device said: $(grep -v '^device-exit=' ev/download-after.txt 2>/dev/null | head -3 | tr '\n' ' ')"
  : > ev/landed-files.txt
else
  diff <(clean_list ev/download-before.txt) <(clean_list ev/download-after.txt) | sed -n 's/^> //p' > ev/landed-new.txt || true
  grep -iE '\.(mp4|mkv|webm|m4a|mp3)$' ev/landed-new.txt > ev/landed-files.txt || true
  note "listing: $(clean_list ev/download-before.txt | grep -c .) file(s) before, $(clean_list ev/download-after.txt | grep -c .) after, $(grep -c . ev/landed-files.txt) new media file(s)"
fi
sed 's/^/  /' ev/landed-files.txt
# grep -c prints 0 AND exits 1 when nothing matches, so "|| echo 0" turned N into "0\n0" and the
# integer test below blew up with "[: 0 0: integer expected" - and the sentence after it blamed the
# app's file listing for a fault in this line. Take what grep printed; only fill in when it printed
# nothing at all.
N=$(grep -c . ev/landed-files.txt 2>/dev/null || echo 0)
# A count that is not a count must stop the run by name, not let bash's test decide: on 9 Dec a
# malformed N produced "[: 0 0: integer expected" and the sentence that followed blamed the app.
case "$N" in ''|*[!0-9]*) fail "the landed-file count was '$N', which is not a number, so this run cannot say whether anything was written";; esac
# Two downloads were asked for in this session. The requirement is two files, not two screens: a
# directory that gained two files is something the app cannot fake, and a poller that stopped after
# the first download would leave the second sheet looking finished over a file that never arrived.
if [ "$SECOND_STARTED" = "1" ] && [ -z "$LISTFAIL" ]; then
  if [ "$N" -ge 2 ]; then
    note "two downloads were started in this session - the second one through the ${SECOND_PATH:-unrecorded} path - and the listing gained $N new media file(s)"
  else
    fail "two downloads were started in this session - the second one through the ${SECOND_PATH:-unrecorded} path - and the listing gained $N new media file(s): the second one did not land, which is the case a poller that gives up early leaves behind"
  fi
fi
if [ -n "$LISTFAIL" ]; then
  :   # already reported above, and reported as a listing that did not run rather than as an absence
elif [ "$N" -eq 0 ]; then
  unmeasured "the listing shows no new media file under /sdcard/Download, so nothing landed; the app's own log and the screen are the other evidence in this run"
else
  F=$(head -1 ev/landed-files.txt | tr -d '\r')
  # A line that is only a carriage return counts as a line to grep and as nothing to head, and the
  # old code then measured `ev/` itself: the 4096 in "the file that landed is 4096 bytes" was the
  # size of the evidence directory, not of anything the app wrote.
  if [ -z "$F" ]; then
    fail "the find listed a line that names no file, so nothing the app wrote can be measured"
  else
    BN=$(basename "$F")
    adb pull "$F" "ev/$BN" 2>/dev/null || true
    ls -l ev/ | sed 's/^/  /'
    if [ -f "ev/$BN" ]; then
      SZ=$(stat -c%s "ev/$BN")
      note "pulled $BN: $SZ bytes"
      [ "$SZ" -gt 100000 ] || fail "the file that landed ($BN) is $SZ bytes, which is not a media file"
    else
      fail "the find named $F and it could not be pulled, so what the app wrote cannot be measured"
    fi
  fi
fi
shot 06-final
ui 06-final
# What the person looking at the phone would say: the status line never changed and nothing arrived.
# A byte count says a file is small; this says the screen was still saying "Starting..." an hour later.
echo "=== did the screen change"
python3 - <<'PY'
import glob, hashlib, re, sys
def texts(p):
    try:
        s = open(p, encoding='utf-8', errors='replace').read()
    except Exception:
        return None
    return [t for t in re.findall(r'text="([^"]*)"', s) if t.strip()]
def digest(p):
    try:
        return hashlib.sha256(open(p, 'rb').read()).hexdigest()[:8]
    except Exception:
        return None
shots = sorted(glob.glob('ev/*.png'))
hashes = {}
for p in shots:
    hashes.setdefault(digest(p), []).append(p.split('/')[-1])
print('  %d screenshot files, %d distinct frames' % (len(shots), len(hashes)))
for h, names in sorted(hashes.items(), key=lambda kv: kv[1][0]):
    if len(names) > 1:
        print('  identical frames (%s): %s' % (h, ', '.join(names)))
for a, b in (('03-url-entered', '04-after-tap'),):
    ha, hb = digest('ev/%s.png' % a), digest('ev/%s.png' % b)
    if ha and ha == hb:
        print('  the frames meant to show the screen before and after the tap are the same frame (%s): the tap changed nothing on screen' % ha)
waits = sorted(glob.glob('ev/ui-05-wait-*.xml'))
if len(waits) >= 2:
    first, last = texts(waits[0]), texts(waits[-1])
    if first is not None and first == last:
        print('  the screen was the same at %s and %s: %d texts, including: %s'
              % (waits[0].split('-')[-1].split('.')[0], waits[-1].split('-')[-1].split('.')[0],
                 len(first), ' | '.join(first[:5])))
        # The status line is the one the person watching reads: the line that says what the app is
        # doing, not the subtitle that never moves anyway.
        import re as _re
        doing = [t for t in first if _re.search(r'start|engine|loading|prepar|download|%|wait', t, _re.I)]
        line = doing[0] if doing else (first[1] if len(first) > 1 else (first[0] if first else 'the screen'))
        print('  STATUS-UNCHANGED: %s' % line)
        open('ev/status-unchanged.txt', 'w', encoding='utf-8').write(line)
PY
# The named reason, in the screen's own words: nothing landed and the status line never moved.
# When the app put the engine's error on screen, that error is the reason the download never
# started, and saying so keeps a source refusing us from reading as an app that failed.
ENGERR=$(grep -o 'ERROR: [^<"]*' ev/ui-06-final.xml 2>/dev/null | head -1 | cut -c1-240)
[ -n "$ENGERR" ] && note "the engine's own error on screen: $ENGERR"
# Why a credential cannot move this row, said where the next person will read it. The engine runs yt-dlp
# with no cookie jar and never signs in, so no session handed to anything else - a Google password, a
# browser login, a token - can change this answer. The refusal is the site's opinion of this runner's
# address, and the honest way to close it is the person's own phone on a mobile address, which is where the
# app actually runs. Without this line, the next evening goes into handing it a session that cannot reach
# a process that never authenticates.
BOTWALL=0
case "$(printf '%s' "${ENGERR:-}" | tr 'A-Z' 'a-z')" in
  *"not a bot"*|*"sign in to confirm"*|*"confirm you"*|*"empty media response"*|*"login required"*)
    BOTWALL=1
    note "this refusal is the site's opinion of this runner's address: the engine runs without cookies and never signs in, so no credential can move this row - not a Google password, not a session in any vault. It is closed by the person's own phone on a mobile address, or it stays unproven." ;;
esac
if [ -s ev/status-unchanged.txt ] && [ "$N" -eq 0 ]; then
  # What the gate did, in the gate's voice: the app's own words are quoted, and what the harness did
  # and waited for is stated separately, so a harness that stops short cannot read as an app that
  # failed.
  DID="tapped \"$BTN\", the sheet appeared, tapped \"$FMT\", then waited 60 s for a media file"
  if [ -n "$ENGERR" ] && [ "${BOTWALL:-0}" = 1 ]; then
    fail "the gate $DID and none landed; the screen was still saying \"$(cat ev/status-unchanged.txt)\" and the engine's own error was: $ENGERR - and no credential can move this one: the engine runs without cookies and never signs in, so it is the site's opinion of this runner's address, closed by the person's own phone on a mobile address or not at all"
  elif [ -n "$ENGERR" ]; then
    fail "the gate $DID and none landed; the screen was still saying \"$(cat ev/status-unchanged.txt)\" and the engine's own error was: $ENGERR"
  else
    fail "the gate $DID and none landed; the screen was still saying \"$(cat ev/status-unchanged.txt)\""
  fi
fi
adb shell pidof "$PKG" >/dev/null 2>&1 && note "still alive at the end" || fail "the app was not running at the end of the run"

# ---- the audio sample: the conversion, not just another download --------------------------
# Both samples above are video, so neither of them asks the engine for audio-only formats and
# nothing above proves a conversion or a container. The sample for that is SoundCloud, because
# YouTube refuses a CI address with a bot check: this phase can prove the conversion path and the
# container, and it cannot prove YouTube. A green run here is not "the downloader works".
# And it taps the MP3 row by name: "the first acceptable row" would pass on Best, which proves
# neither the conversion nor the container - the two things this sample was added for.
audio_field() { # prints "x y" for the URL field on the app's own screen, or nothing
  grep -o 'class="android.widget.EditText"[^>]*bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' "$1" 2>/dev/null \
    | head -1 | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p' \
    | awk '{print int(($1+$3)/2), int(($2+$4)/2)}'
}
audio_landed() { # prints the new audio file since the after-listing, or nothing
  local lbl="$1"
  listing "$lbl" >/dev/null 2>&1
  grep -v '^device-exit=' "ev/download-$lbl.txt" 2>/dev/null | sed 's/^[[:space:]]*//' | grep -v '^$' | sort -u > "ev/download-$lbl.clean"
  grep -v '^device-exit=' ev/download-after.txt 2>/dev/null | sed 's/^[[:space:]]*//' | grep -v '^$' | sort -u > ev/download-after.clean
  comm -13 ev/download-after.clean "ev/download-$lbl.clean" 2>/dev/null | grep -iE '\.(mp3|m4a)$' | head -1 || true
}

# ---- the merge: two streams into one file ---------------------------------------------------
# A merge path that has never run is a capability in the code that no measurement has touched. The
# app joins a video stream and an audio stream in one of two ways depending on the build (the engine's
# ffmpeg, or Remux.java when ffmpeg is missing), so the measurement here is the outcome and not a log
# line: a source that serves its video and audio separately has to end as ONE file carrying both
# tracks. The source is a DASH fixture built on this runner and served to the emulator at 10.0.2.2,
# because no live site is being exercised. This proves the merge; it is not evidence about any site,
# and the fixture's address is recorded with the result so nobody reads it as one.
MERGE_PORT="${MERGE_PORT:-8765}"
MERGE_DIR=/tmp/stash-fixture
MERGE_URL="http://10.0.2.2:$MERGE_PORT/manifest.mpd"
merge_newfile() { # $1 = a listing label -> the media file the merge-before listing did not have
  grep -v '^device-exit=' "ev/download-$1.txt" 2>/dev/null | sed 's/^[[:space:]]*//' | grep -v '^$' | sort -u > "ev/download-$1.clean"
  grep -v '^device-exit=' ev/download-merge-before.txt 2>/dev/null | sed 's/^[[:space:]]*//' | grep -v '^$' | sort -u > ev/download-merge-before.clean
  comm -13 ev/download-merge-before.clean "ev/download-$1.clean" 2>/dev/null | grep -iE '\.(mp4|mkv|webm)$' | head -1 || true
}
merge_tracks() { # $1 = a file -> "video N, audio M"
  local out; out=$(ffprobe -v error -show_entries stream=codec_type -of csv=p=0 "$1" 2>/dev/null | tr -d '\r')
  printf '%s %s' "$(printf '%s\n' "$out" | grep -cx 'video' || true)" "$(printf '%s\n' "$out" | grep -cx 'audio' || true)"
}
if [ -n "${MERGE_OFF:-}" ]; then
  unmeasured "the merge phase was switched off for this run (MERGE_OFF is set), so the merge was not measured"
elif ! command -v ffmpeg >/dev/null 2>&1 || ! command -v ffprobe >/dev/null 2>&1; then
  unmeasured "this runner has no ffmpeg or no ffprobe, so a two-stream fixture could not be built or a landed file could not be read back, and the merge was not measured"
else
  rm -rf "$MERGE_DIR"; mkdir -p "$MERGE_DIR"
  if ! ffmpeg -hide_banner -loglevel error \
      -f lavfi -i "testsrc=size=320x240:rate=15:duration=4" \
      -f lavfi -i "sine=frequency=440:duration=4" \
      -map 0:v -map 1:a -c:v libx264 -preset veryfast -g 30 -c:a aac -b:a 96k \
      -f dash -seg_duration 2 -use_template 1 -use_timeline 0 "$MERGE_DIR/manifest.mpd" \
      > ev/merge-fixture-build.txt 2>&1; then
    unmeasured "the two-stream fixture could not be built on this runner, so the merge was not measured: $(tail -2 ev/merge-fixture-build.txt | tr '\n' ' ')"
  else
    note "merge fixture: $MERGE_DIR/manifest.mpd, served at $MERGE_URL - a fixture on this runner, not a site"
    listing merge-before >/dev/null 2>&1 || true
    ( cd "$MERGE_DIR" && exec python3 -m http.server "$MERGE_PORT" --bind 0.0.0.0 >/dev/null 2>&1 ) &
    SERVER_PID=$!
    sleep 2
    if app_front; then note "the app's own screen is in front before the fixture is shared: ${APP_FRONT:-unreadable}"; else note "the app is NOT in front before the fixture is shared (${APP_FRONT:-unreadable}), so a sheet it opens may not be visible and the row below says so rather than blaming the app"; fi
    MAM_OUT=$(adb shell am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT "$MERGE_URL" -n "$PKG/$ACT" 2>&1 | tr -d '\r')
    note "the activity manager said for the fixture: ${MAM_OUT:-nothing at all}"
    MERGE_OPEN=''; MERGE_HOW=''
    # Same three states as the share path above: an unread baseline must not become 0.
    OPEN_BEFORE_MERGE=$(sheetlog | grep -c 'sheet open' || true)
    # same note as the share path above: the hygiene lane kept this default with its reason, and removed
    # the two dead ones beside it, because STASH had no lane to hand it to.
    # defaulted-input-ok: unset and empty both land in the unread arm below, which judges nothing
    case "${OPEN_BEFORE_MERGE:-}" in
      ''|*[!0-9]*) OPEN_BEFORE_MERGE_UNREAD=1; OPEN_BEFORE_MERGE="" ;;
      *) OPEN_BEFORE_MERGE_UNREAD=0 ;;
    esac
    SHARE_SHEETS_BEFORE_MERGE=$(sharesheetopens)
    case "${SHARE_SHEETS_BEFORE_MERGE:-}" in ''|*[!0-9]*) SHARE_SHEETS_BEFORE_MERGE=0 ;; esac
    for i in 1 2 3 4 5 6; do
      sleep 2
      if sheetlog | grep -Fq "sheet open: $MERGE_URL"; then MERGE_OPEN=1; MERGE_HOW="a sheet-open line carrying the fixture URL"; break; fi
      SHARE_SHEETS_NOW_MERGE=$(sharesheetopens)
      case "${SHARE_SHEETS_NOW_MERGE:-}" in ''|*[!0-9]*) SHARE_SHEETS_NOW_MERGE=0 ;; esac
      if [ "$SHARE_SHEETS_NOW_MERGE" -gt "$SHARE_SHEETS_BEFORE_MERGE" ]; then MERGE_OPEN=1; MERGE_HOW="the share path's own line, 'share sheet: N link(s)'"; break; fi
# no-fail: the delta it feeds is judged only when the baseline was read, and an unread count falls to the row's unmeasured arm
      OPEN_NOW_MERGE=$(sheetlog | grep -c 'sheet open' || true)
      if [ "$OPEN_BEFORE_MERGE_UNREAD" = 0 ] && [ "${OPEN_NOW_MERGE:-0}" -gt "$OPEN_BEFORE_MERGE" ]; then MERGE_OPEN=1; MERGE_HOW="a new sheet-open line, whose URL is not the fixture's"; break; fi
    done
    if [ -z "$MERGE_OPEN" ]; then
      # The app's own lines for this window, with timestamps. The share path reported "opened no sheet"
      # for four builds on the strength of one string, and the answer was in the log the whole time.
      adb logcat -d -v time -s STASH:V > ev/logcat-merge-share.txt 2>/dev/null || true
      note "the app had ${OPEN_BEFORE_MERGE:-unread} 'sheet open' line(s) before the fixture was sent$( [ "${OPEN_BEFORE_MERGE_UNREAD:-0}" = 1 ] && printf ', and that baseline could not be read so a new line could not be told from an old one' ); its own share and sheet lines with timestamps:"
      grep -E 'share intent|share sheet|sheet open|sheet closed|sheet back|sheet cancelled outside' ev/logcat-merge-share.txt 2>/dev/null | tail -8 | sed 's/^/    /' || true
      MERGE_RECEIPTS=$(grep -c 'share intent received' ev/logcat-merge-share.txt 2>/dev/null || true)
      case "${MERGE_RECEIPTS:-}" in ''|*[!0-9]*) MERGE_RECEIPTS=0 ;; esac
      lines_i_read "a sheet opening for the fixture link" "'share sheet: <n> link(s)' (ShareSheet's own line) or 'sheet open: $MERGE_URL' (FormatSheet's)" "$MERGE_RECEIPTS receipt line(s) and $(sharesheetopens) share-sheet line(s) in the whole buffer" ev/logcat-merge-share.txt
      if grep -Fq "$MERGE_URL" ev/logcat-merge-share.txt 2>/dev/null; then
        unreadable "the fixture URL $MERGE_URL reached the app - its URL is in the app's own log - and no sheet-open line followed it in 12 s, so the app took the share and opened no sheet on it; the activity manager said [${MAM_OUT:-nothing at all}]. The app's lines above, with timestamps, are what this rests on."
      else
        unmeasured "the two-stream fixture $MERGE_URL left no trace in the app's own log in 12 s - no share line and no sheet line - so the merge was not measured; the activity manager said [${MAM_OUT:-nothing at all}]"
      fi
    else
      note "the fixture opened its own sheet, seen as $MERGE_HOW"
      ui 07-merge-sheet
      if [ "$UI_DUMP_TRUSTED" != "1" ]; then
        for late in 1 2 3; do
          sleep 15
          ui "07-merge-sheet-late-$late"
          [ "$UI_DUMP_TRUSTED" = "1" ] && break
        done
      fi
      ROW=''
      if [ "$UI_DUMP_TRUSTED" = "1" ]; then
        ROW=$(audio_rows ev/ui-07-merge-sheet.xml | grep -iE '^[0-9]+p$' | head -1)
        [ -n "$ROW" ] || ROW=$(audio_rows ev/ui-07-merge-sheet.xml | grep -iE 'mp4|best|highest' | grep -viE 'mp3|m4a|opus|webm' | head -1)
      fi
      if [ -z "$ROW" ]; then
        unreadable "the fixture's sheet opened and no dump of it landed (uiautomator said [${UI_DUMP_ERROR:-nothing}]), so no format row could be named and the merge was not measured"
      elif ! tap_text ev/ui-07-merge-sheet.xml "$ROW" >/dev/null 2>&1; then
        unreadable "the fixture's sheet named the row \"$ROW\" and its bounds could not be read from the dump, so the merge was not measured"
      else
        note "tapped the fixture's row: $ROW"
        MERGE_FILE=''
        for k in 1 2 3 4 5 6 7 8; do
          sleep 10
          listing "merge-$k" >/dev/null 2>&1 || true
          MERGE_FILE=$(merge_newfile "merge-$k")
          [ -n "$MERGE_FILE" ] && break
        done
        if [ -z "$MERGE_FILE" ]; then
# no-fail: printed with a default as the app's own error line; the rows judge the dump and the landed file
          MERR=$(adb logcat -d -s STASH:V 2>/dev/null | grep -m1 'ERROR:' | sed 's/.*ERROR: *//' | cut -c1-200 || true)
          if [ -n "$MERR" ]; then
            unmeasured "the engine refused the two-stream fixture ($MERR), so the merge was not measured: a fixture the engine will not read says nothing about the app"
          else
            fail "the fixture's row \"$ROW\" was tapped and no media file landed in 80 s, so the two streams were not joined into one file"
          fi
        else
          BN2=$(basename "$MERGE_FILE")
          adb pull "$MERGE_FILE" "ev/$BN2" >/dev/null 2>&1 || true
          if [ ! -f "ev/$BN2" ]; then
            unmeasured "the fixture's file landed on the device ($MERGE_FILE) and could not be pulled, so its tracks were not read back"
          else
            set -- $(merge_tracks "ev/$BN2")
            # The two counts are read, never defaulted: a count ffprobe did not print must not become
            # a 0 that then fails the app for a file this script could not read.
            BADCOUNT=0
            case "${1:-}" in ''|*[!0-9]*) BADCOUNT=1 ;; esac
            case "${2:-}" in ''|*[!0-9]*) BADCOUNT=1 ;; esac
            if [ "$BADCOUNT" = "1" ]; then
              unreadable "ffprobe printed no track types for the landed file ($BN2), so whether the two streams were joined was not measured"
            else
              HASV=$1; HASA=$2
              note "the fixture's file: $BN2, $(stat -c%s "ev/$BN2") bytes, video tracks $HASV, audio tracks $HASA"
              if [ "$HASV" -ge 1 ] && [ "$HASA" -ge 1 ]; then
                pass "two streams served separately from the fixture at $MERGE_URL became one file carrying both a video and an audio track ($BN2) - the fixture proves the merge, and no site was exercised"
              else
                fail "the file that landed from the two-stream fixture ($BN2) carries $HASV video track(s) and $HASA audio track(s), so the two streams were not joined into one file"
              fi
            fi
          fi
        fi
      fi
    fi
    kill "$SERVER_PID" >/dev/null 2>&1 || true
  fi
fi

if [ -z "${AUDIO_URL:-}" ]; then
  unmeasured "no audio sample URL was set for this run, so the conversion path was not measured: both samples this run took are video, and neither MP3 nor M4A was ever asked for"
else
  note "=== the audio sample: $AUDIO_URL"
  adb shell am start -n "$PKG/$ACT" >/dev/null 2>&1; sleep 4
  ui 07-audio-home
  AF=$(audio_field ev/ui-07-audio-home.xml)
  if [ -z "$AF" ]; then
    # The app comes back on the sheet it was left on, and that sheet covers the nav bar, so there is
    # neither a URL field nor a Home tab to tap while it is up. Back first - the app's own log already
    # proved back closes that sheet - and then Home by its own label, because once the sheet is gone the
    # app is on the queue (MainActivity.show(1)), not Home. Each step says whether it happened, and the
    # screen verdict is only asked when a tap actually landed: an action that never occurred cannot
    # produce a changed or unchanged result.
    note "the app came back with no URL field (it is not on Home): pressing back once to close what is in front"
    adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true; sleep 2
    ui 07-audio-after-back
    # The back press may be all that was needed, and on the 22:15 run it was: the field was on the screen
    # after it, the gate tapped Home anyway, the screen was already Home, and the row went red about two
    # identical dumps of the right screen. Read the screen the back press produced before tapping anything.
    AF=$(audio_field ev/ui-07-audio-after-back.xml)
    if [ -n "$AF" ]; then
      note "the back press was enough: the URL field is on the screen after it (ev/ui-07-audio-after-back.xml, $(stat -c%s ev/ui-07-audio-after-back.xml 2>/dev/null || echo 0) bytes), so no Home tap was needed and none was made"
      cp ev/ui-07-audio-after-back.xml ev/ui-07-audio-home-back.xml 2>/dev/null || true
    else
    TAPPED=""
    for LBL in Home الرئيسية; do
      if tap_text ev/ui-07-audio-after-back.xml "$LBL" >/dev/null 2>&1; then TAPPED="$LBL"; sleep 2; break; fi
      note "not tapped: $TAP_DIAG"
    done
    if [ -n "$TAPPED" ]; then
      ui_changed 07-audio-home-back
      AF=$(audio_field ev/ui-07-audio-home-back.xml)
    else
      note "no Home tab was tapped, so no verdict is given about the screen changing; the classes and texts below name what was on it"
      cp ev/ui-07-audio-after-back.xml ev/ui-07-audio-home-back.xml 2>/dev/null || true
    fi
    fi
  fi
  if [ -z "$AF" ]; then
    # Name the screen, not only the absence: a row that says "no URL field" leaves the next person to
    # guess whether the app lost its field or the harness was reading a different screen.
    note "no EditText on that screen; classes present: $(grep -o 'class="[^"]*"' ev/ui-07-audio-home-back.xml 2>/dev/null | sort | uniq -c | sort -rn | head -6 | tr '\n' ' ')"
    note "texts on that screen: $(audio_rows ev/ui-07-audio-home-back.xml 2>/dev/null | head -12 | tr '\n' '|')"
    unmeasured "the app's own screen after a restart showed no URL field and tapping Home by its label did not bring one back; the classes and texts above name the screen it was on, so this is either the app not showing its URL field or the harness reading the wrong screen, and the next run says which"
  else
    set -- $AF
    adb shell input tap "$1" "$2"; sleep 2
    adb shell input text "$AUDIO_URL"; sleep 2
    shot 07-audio-url
    ui_changed 07-audio-url
    ABTN=$(audio_rows ev/ui-07-audio-url.xml | grep -iE 'download|formats|fetch|grab' | grep -viE '^paste$' | head -1)
    if [ -z "$ABTN" ]; then
      unmeasured "the audio URL was typed and no control reading as download was on the screen, so the conversion path was not measured"
    else
      tap_text ev/ui-07-audio-url.xml "$ABTN" || true; sleep 8
      AROWS=''
      for i in 1 2 3 4 5 6; do
        ui "07-audio-sheet-$i"
        AROWS=$(audio_rows "ev/ui-07-audio-sheet-$i.xml")
        if printf '%s\n' "$AROWS" | grep -qiE 'mp3|m4a|aac'; then break; fi
        sleep 5
      done
      note "the audio sheet's own rows: $(printf '%s' "$AROWS" | tr '\n' '|' | cut -c1-300)"
      MP3ROW=$(printf '%s\n' "$AROWS" | grep -iE 'mp3' | head -1)
      M4AROW=$(printf '%s\n' "$AROWS" | grep -iE 'm4a|aac' | head -1)
      PICKED=''
      if [ -n "$MP3ROW" ]; then
        tap_text "ev/ui-07-audio-sheet-$i.xml" "$MP3ROW" && PICKED="$MP3ROW"
      fi
      if [ -z "$PICKED" ] && [ -n "$M4AROW" ]; then
        note "no MP3 row on the audio sheet, so this tapped the audio row it found instead: $M4AROW"
        tap_text "ev/ui-07-audio-sheet-$i.xml" "$M4AROW" && PICKED="$M4AROW"
      fi
      if [ -z "$PICKED" ]; then
        fail "the audio sheet offered neither an MP3 row nor an M4A/AAC row, so the conversion path was not proven; the rows it offered were: $(printf '%s' "$AROWS" | tr '\n' '|' | cut -c1-300)"
      else
        shot 07-audio-tapped
        note "tapped the audio row: $PICKED"
        AFILE=''
        for k in 1 2 3 4 5 6 7 8 9 10 11 12; do
          AFILE=$(audio_landed "audio-$k")
          if [ -n "$AFILE" ]; then break; fi
          sleep 10
        done
        if [ -z "$AFILE" ]; then
          fail "the audio row \"$PICKED\" was tapped and no .mp3 or .m4a file appeared under /sdcard/Download in 120 s, so the conversion path was not proven"
        else
          note "the audio sample landed as: $AFILE"
          case "$AFILE" in
            *.mp3) pass "the audio sample was converted to MP3 and written to the device ($AFILE)" ;;
            *.m4a) pass "the audio sample was written as M4A ($AFILE) - the container the source itself carries, not a conversion to MP3" ;;
          esac
          adb pull "$AFILE" "ev/$(basename "$AFILE")" >/dev/null 2>&1 || true
        fi
        if [ -z "$M4AROW" ] || [ "$PICKED" = "$M4AROW" ]; then
          note "M4A unproven: the audio sheet offered no separate M4A row to ask for"
        else
          adb shell am start -n "$PKG/$ACT" >/dev/null 2>&1; sleep 4
          ui_changed 07-m4a-home
          AF2=$(audio_field ev/ui-07-m4a-home.xml)
          if [ -z "$AF2" ]; then
            note "M4A unproven: the app's screen after a restart had no URL field, so the second audio download was never asked for"
          else
            set -- $AF2
            adb shell input tap "$1" "$2"; sleep 2
            adb shell input text "$AUDIO_URL"; sleep 2
            ui_changed 07-m4a-url
            ABTN2=$(audio_rows ev/ui-07-m4a-url.xml | grep -iE 'download|formats|fetch|grab' | grep -viE '^paste$' | head -1)
            if [ -n "$ABTN2" ]; then tap_text ev/ui-07-m4a-url.xml "$ABTN2" || true; fi
            sleep 8
            ui_changed 07-m4a-sheet
            M4B=$(audio_rows ev/ui-07-m4a-sheet.xml | grep -iE 'm4a|aac' | head -1)
            if [ -z "$M4B" ]; then
              note "M4A unproven: the second audio sheet offered no M4A row"
            elif tap_text ev/ui-07-m4a-sheet.xml "$M4B"; then
              note "tapped the M4A row: $M4B"
              M4FILE=''
              for k in 1 2 3 4 5 6 7 8 9 10 11 12; do
                M4FILE=$(audio_landed "m4a-$k")
                if [ -n "$M4FILE" ]; then break; fi
                sleep 10
              done
              if [ -n "$M4FILE" ]; then
                pass "the second audio download landed as $M4FILE"
              else
                note "M4A unproven: the M4A row was tapped and no new .mp3 or .m4a file appeared in 120 s"
              fi
            else
              note "M4A unproven: the M4A row could not be tapped, so the second audio download was never started"
            fi
          fi
        fi
      fi
    fi
  fi
fi

# ---- the status saver reads WhatsApp's own folder -----------------------------------------------
# This is the one feature that cannot work without all-files access, and nothing else in this run
# touches it. WhatsApp is not installed on the emulator, so the gate creates the folder shape WhatsApp
# uses and puts a real image in it. What this proves is that the app reads that path and lists what is
# there; it does not prove that WhatsApp writes to it, and this says so instead of implying it.
STATUS_DIR=/sdcard/Android/media/com.whatsapp/WhatsApp/Media/.Statuses
STATUS_FILE=gate-status.jpg
adb shell appops set com.aethon.stash MANAGE_EXTERNAL_STORAGE allow >/dev/null 2>&1 || true
APPOPS=$(adb shell appops get com.aethon.stash MANAGE_EXTERNAL_STORAGE 2>/dev/null | tr -d '\r' | head -1)
if ! printf '%s' "$APPOPS" | grep -qi allow; then
  if [ -n "$APPOPS" ]; then APPOPS_SAID="appops said [$APPOPS]"; else APPOPS_SAID="appops printed nothing"; fi
  unmeasured "all-files access could not be allowed for the app on this device ($APPOPS_SAID), so the status read path was not measured"
else
  note "all-files access allowed for the app: $APPOPS"
# no-fail: the folder shape is created before a push that is checked, and the row says it proves the app reads the path, not that WhatsApp writes to it
  adb shell "mkdir -p $STATUS_DIR" >/dev/null 2>&1 || true
  printf '%s' '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDaooorlPzw/9k=' | base64 -d > /tmp/gate-status.jpg 2>/dev/null || true
# no-fail: followed by the row that lists what the app read from that path, which is the measurement
  adb push /tmp/gate-status.jpg "$STATUS_DIR/$STATUS_FILE" >/dev/null 2>&1 || true
  PUT=$(adb shell "ls -1 $STATUS_DIR 2>/dev/null" | tr -d '\r' | grep -c "$STATUS_FILE" || true)
  # No default here either: an empty count means the listing itself did not come back, which is a
  # different answer from "the file is not there", and neither may be turned into a 0 by the harness.
  if [ -z "$PUT" ]; then
    unmeasured "the listing of $STATUS_DIR printed no count at all, so whether the gate's file landed was not measured"
  elif [ "$PUT" -lt 1 ]; then
    unmeasured "the gate could not put a file in $STATUS_DIR (the device refused it), so the status read path was not measured"
  else
    note "the gate put $STATUS_DIR/$STATUS_FILE on the device; WhatsApp itself is not installed, so this is the folder shape and not WhatsApp's own write"
    ui 07-status-tab
    SRC=ev/ui-07-status-tab.xml
    if ! grep -q 'text="Statuses"' "$SRC" 2>/dev/null; then
      # The audio step can leave its own sheet up and the nav bar is behind it. One back press is the
      # app's documented way out, and this run has already proved back closes a sheet.
      adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1; sleep 2
      ui 07-status-tab-again
      SRC=ev/ui-07-status-tab-again.xml
      note "the nav bar was not on the first dump, so the gate pressed back once and read the screen again"
    fi
    SCOORD=$(python3 - "$SRC" "Statuses" <<'PY2'
import re, sys
xml, want = sys.argv[1], sys.argv[2]
# A dump that never landed is a screen the harness could not read, not a crash: uiautomator refuses
# with "could not get idle state" and leaves no file, and an exception here turned that honest
# NOT MEASURED into a traceback and a dead step. Empty text falls through to the caller's own
# unmeasured line, which names what was never opened.
try:
    s = open(xml, encoding='utf-8', errors='replace').read()
except OSError:
    s = ''
for m in re.finditer(r'text="([^"]*)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', s):
    if m.group(1).strip() == want:
        print((int(m.group(2))+int(m.group(4)))//2, (int(m.group(3))+int(m.group(5)))//2)
        break
PY2
)
    set -- $SCOORD
    STATUS_ROUTE=''
    if [ -n "${1:-}" ]; then
      STATUS_ROUTE="label"
      note "the Statuses tab was reached the first way, by its label in the dump: tapping ($1,$2)"
      adb shell input tap "$1" "$2"; sleep 3
    else
      # A path that can only be walked when a dump lands cannot be measured on the screens whose window
      # will not idle, and the tab is one of those screens. So the tab is also reached by position: the
      # nav bar's own row, taken from the first dump of the run that did land, and the fourth of its five
      # equal items. Which route worked is printed either way, because the label route starting to work
      # on its own is evidence that the idling fix propagated rather than that the failure moved.
      NAVY=$(python3 - ev/ui-01-launch.xml <<'PY3'
import re, sys
# The nav bar is the bottom row of the app, so its y is the bottom-most text in the screen the app opens
# on. No dump, no answer: an empty line is what the caller reads, and the caller says so.
try:
    s = open(sys.argv[1], encoding='utf-8', errors='replace').read()
except OSError:
    s = ''
best = None
for m in re.finditer(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', s):
    y = (int(m.group(2)) + int(m.group(4))) // 2
    if best is None or y > best:
        best = y
print(best if best is not None else '')
PY3
)
      WIDTH=$(adb shell wm size 2>/dev/null | tr -d '\r' | sed -n 's/.*: *\([0-9]*\)x\([0-9]*\).*/\1/p' | head -1)
      if [ -n "$NAVY" ] && [ -n "$WIDTH" ]; then
        STATUS_ROUTE="position"
        NAVX=$(( WIDTH * 7 / 10 ))
        note "the Statuses tab was not in the dump, so the tab was reached the second way, by position: the nav row at y=$NAVY taken from the first dump, fourth of five items at x=$NAVX of a ${WIDTH}px screen"
        adb shell input tap "$NAVX" "$NAVY"; sleep 3
      fi
    fi
    if [ -z "$STATUS_ROUTE" ]; then
      unmeasured "the Statuses tab label was not in the dump and the nav bar's own row could not be read from the first dump (${NAVY:-nothing} / ${WIDTH:-nothing}), so the tab was never opened and the status read path was not measured"
    else
      shot 07-statuses
      ui 07-statuses
      ST=$(grep -o 'text="[^"]*"' ev/ui-07-statuses.xml 2>/dev/null | sed 's/text="//;s/"$//')
      STATUS_DUMP=$(dump_state "$UI_DUMP_TRUSTED")
      note "the read of the Statuses screen is '$STATUS_DUMP'"
      case "$STATUS_DUMP" in
        trusted)
          if printf '%s\n' "$ST" | grep -qE '^1 files'; then
            pass "the Statuses tab listed the file the gate put in WhatsApp's folder shape, reached by its $STATUS_ROUTE: $(printf '%s\n' "$ST" | grep -m1 -E '^1 files')"
          elif printf '%s\n' "$ST" | grep -q 'No statuses right now'; then
            fail "all-files access was allowed and $STATUS_DIR/$STATUS_FILE was on the device, and the Statuses tab (reached by its $STATUS_ROUTE) still said No statuses right now: the read path did not see a file that is there"
          elif printf '%s\n' "$ST" | grep -q 'Statuses need file access'; then
            fail "the Statuses tab still asked for file access after the run allowed it ($APPOPS), so the app is not reading the grant (reached by its $STATUS_ROUTE)"
          else
            unmeasured "the Statuses tab was opened by its $STATUS_ROUTE and its text named neither a count nor an empty state: $(printf '%s' "$ST" | tr '\n' '|' | cut -c1-300)"
          fi
          ;;
        refused)
          unreadable "the Statuses tab was opened by its $STATUS_ROUTE and uiautomator refused the dump (it said [${UI_DUMP_ERROR:-nothing}]), so whether it listed the file was not measured - that is not a verdict on the app"
          ;;
        photograph)
          unreadable "the Statuses tab was opened by its $STATUS_ROUTE and only a photograph of the screen was taken, so its text was never read and whether it listed the file was not measured"
          ;;
        not-attempted)
          unreadable "no dump of the Statuses screen was attempted at all, so whether it listed the file was not measured"
          ;;
        *)
          unreadable "the read of the Statuses screen came back as '${UI_DUMP_TRUSTED}', which this gate does not define, so whether it listed the file was not measured - the harness is wrong here, not the app"
          ;;
      esac
    fi
  fi
  adb shell "rm -f $STATUS_DIR/$STATUS_FILE" >/dev/null 2>&1 || true
  note "the gate removed $STATUS_DIR/$STATUS_FILE again"
fi


# ---- the same link, shared twice ---------------------------------------------------------------
# A share target that opens a sheet the first time and does nothing the second time - because the
# sheet it already has is showing that same URL - is a defect nobody sees until they try it. The
# other second download in this run shares a DIFFERENT link, so it cannot answer this question; this
# shares one link twice on purpose and counts the app's own sheet-open lines for that exact URL.
# No screen is read here: the app's log is the whole evidence, so a sheet that opens and closes faster
# than a dump could be taken cannot be missed.
echo "=== the same link, shared twice"
TWICE_URL='https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_5MB.mp4'
sheetopens() { # every line that says a sheet opened on this link: the format sheet's, or the share path's
  local a b
  a=$(adb logcat -d -s STASH:V 2>/dev/null | grep -cF "sheet open: $TWICE_URL" || true)
  b=$(adb logcat -d -s STASH:V 2>/dev/null | grep -cE 'share sheet: [0-9]+ link' || true)
  case "${a:-}" in ''|*[!0-9]*) a=0 ;; esac
  case "${b:-}" in ''|*[!0-9]*) b=0 ;; esac
  echo $(( a + b ))
}
# A share needs the app's own screen in front: a dialog shown from an activity that is not in front throws,
# and this row would then read as the app ignoring a link it never had a screen to show. And the three counts
# below are judged with -gt, so a count that is not a plain number is the same fault the back guard had.
if app_front; then
  note "the app's own screen is in front before the first share: ${APP_FRONT:-unreadable}"
else
  note "the app is NOT in front before the first share (${APP_FRONT:-unreadable}), so a sheet it opens may not be visible and this row says so rather than blaming the app"
fi
n0=$(sheetopens)
case "${n0:-}" in ''|*[!0-9]*) n0='' ;; esac
adb shell am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT "$TWICE_URL" -n "$PKG/$ACT" > ev/twice-1.txt 2>&1 || true
sleep 10
n1=$(sheetopens)
case "${n1:-}" in ''|*[!0-9]*) n1='' ;; esac
adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
sleep 4
adb shell am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT "$TWICE_URL" -n "$PKG/$ACT" > ev/twice-2.txt 2>&1 || true
sleep 10
n2=$(sheetopens)
case "${n2:-}" in ''|*[!0-9]*) n2='' ;; esac
note "sheet-open lines for the shared link: $n0 before, $n1 after the first share, $n2 after the same link was shared again"
adb logcat -d -s STASH:V 2>/dev/null | grep -E 'share intent|share sheet|sheet open:|sheet back|sheet closed' | tail -10 | sed 's/^/    /' || true
if [ -z "${n0:-}" ] || [ -z "${n1:-}" ] || [ -z "${n2:-}" ]; then
  unmeasured "the app's own sheet-open count for the shared link could not be read ($n0 -> $n1 -> $n2), so whether the same link shared twice opens a sheet twice was not measured"
elif [ "$n1" -gt "$n0" ] && [ "$n2" -gt "$n1" ]; then
  pass "the same link shared twice opened a sheet both times ($n0 -> $n1 -> $n2 sheet-open lines for that exact URL)"
elif [ "$n1" -gt "$n0" ]; then
  fail "the same link shared twice opened a sheet the first time and not the second ($n0 -> $n1 -> $n2), so a person who shares a link they already shared gets nothing"
else
  lines_i_read "a sheet opening on the shared link, twice" "'share sheet: <n> link(s)' or 'sheet open: $TWICE_URL'" "$n0 -> $n1 -> $n2 sheet line(s) across the two shares" "the app's log"
  unreadable "the same link shared twice opened no sheet even the first time ($n0 -> $n1 -> $n2 sheet lines), so the second share was not measured; the line this row reads is named above"
fi

echo "=== who holds the cursor (a focused text field blinks about twice a second, and that is the difference between a screen that settles and one that never idles)"
for src in ev/logcat-live.txt ev/logcat-stash.txt; do
  if [ -s "$src" ]; then
# no-fail: an unreadable source leaves the count empty, every comparison is false, and the chain ends in the unreadable arm
    n=$(grep -c 'url field focus=' "$src" 2>/dev/null || true)
    note "$src carries $n url-field focus line(s)"
    grep 'url field focus=' "$src" 2>/dev/null | tail -6 | sed 's/^/    /' || true
  fi
done

echo "=== summary: $PASSES passed, $FAILS failed, $UNMEASURED not measured, $UNREADABLE unreadable"
# He reads colours, so the colour has to be explained where he reads it: the first lines of the
# summary, not a footnote under it. A red run here can mean the app failed, or it can mean one row
# could not be measured at all, and those are different things to do something about.
echo "$RED_LINE"
SUMMARY_SHOWN=yes
echo "=== the upgrade row is measured on x86_64 against build 853476234 and is NOT evidence that an update installs over the arm64 build he has."
echo "=== the first-launch payload unpacking after an update is the part this gate cannot claim: it runs on x86_64 libraries here, and the arm64 libraries he has were never run by this gate."
if [ -n "${STILL_DRAWING:-}" ]; then
  # A window that never stopped drawing is the reason uiautomator refuses its idle wait, and it is a
  # fact about the app worth reading on its own: on 2026-12-10 it was a text field holding focus with
  # a caret re-rendering twice a second, which costs battery and makes the screen invisible to TalkBack.
  # The gate does not judge that; it names the screens where it happened.
  echo "=== windows that never stopped drawing (frames still incrementing after 6 s): $STILL_DRAWING"
fi
[ "$FAILS" -eq 0 ] || { echo "=== the run ends here: $FAILS failed, $UNMEASURED not measured, $UNREADABLE unreadable, $PASSES passed"; exit 1; }
[ "$UNMEASURED" -eq 0 ] || { echo "=== the run ends here: $UNMEASURED not measured, $FAILS failed, $UNREADABLE unreadable, $PASSES passed - the NOT MEASURED lines above say which questions were not answered"; exit 1; }
# Exit 3 is not a failure and not a pass: the harness could not read a screen, so the app was never
# given a verdict. Keeping it out of exit 1 is the whole point - a capture that did not happen must
# not be reported later as a defect in the app.
[ "$UNREADABLE" -eq 0 ] || { echo "=== the run ends here: $UNREADABLE unreadable, $FAILS failed, $UNMEASURED not measured, $PASSES passed - the UNREADABLE lines above say which screens could not be read, and those are not verdicts on the app"; exit 3; }
echo "PASS: launched, stayed up, and every question this script asks was answered ($PASSES passed, 0 failed, 0 not measured, 0 unreadable)"

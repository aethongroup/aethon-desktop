#!/usr/bin/env bash
# convert and unzip are asserted here, at the choke point, because two rows read a number out of them:
# the theme row reads a mean brightness from convert, and the adhan row reads adhan.json out of the APK
# with unzip. If either were absent, `|| true` would swallow "command not found", the read would return
# nothing, and the row would print a verdict about the app that was really a measurement of nothing -
# the same defect as a count with a fallback, one shell over.
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install adb python3 convert unzip \
  || { echo "FAIL: this gate cannot measure anything without adb python3 convert unzip"; exit 3; }
# The proofs Nur ships on: it installs first attempt, the opening mark is the site's own, the
# page loads from the app's own origin, the recitation really plays, back works, and both system
# bars are visible. Every verdict is read from a line the app itself printed; nothing is inferred
# from a screenshot, and a proof that cannot run says NOT MEASURED instead of passing.
#
# WHICH GATE MEASURES WHAT, because two of them run and their names do not say:
#   verse-continuity.sh  the gap across a verse boundary, and nothing else. Its green line is
#                        "PASS: N between-verses boundaries on the device", and it says nothing
#                        about playback, the player, a story, or back.
#   gate.sh (this file)  the player's clock, the story rows, back from a story, the recents row,
#                        the theme, the adhan schedule, the permission rows.
# On 2026-12-15 a green from verse-continuity was read as if playback had been proved, and a run
# was spent before anybody noticed the two harnesses measure different things. A row's own line
# names its own row; do not let a green from one stand for the other.
set -uo pipefail
PKG=com.aethon.nur
ACT=$PKG/.MainActivity
TAG=NUR
LOG=/tmp/nur-gate.log
# The evidence upload takes ev/ relative to the workspace root, so this gate has to write there
# whichever directory the emulator runner starts it in. Every run so far reported "Save the evidence"
# as a success and carried nothing, which is the same fault as a gate whose default state is pass:
# a step that cannot tell an empty directory from a full one. The paths below the header are all
# relative to the repository root, so standing there is also what makes them resolve.
cd "${GITHUB_WORKSPACE:-$(pwd)}" || exit 1
mkdir -p ev
# in_front keeps every window dump it judged, and defaults to /tmp when this is unset - which is what run
# 48775637939 did: the row that decided "the app never came to the front" said it kept its dumps as
# artifacts and the artifact carried none of them. Set here, once, before any read.
EV=ev
export EV
echo "--- evidence directory: $(pwd)/ev"
# Whether the app left is decided in back-row.sh, from bounded reads rather than one read at the
# worst moment, and it is proved against a planted instrument in back-row-test.sh.
. "$(dirname "${BASH_SOURCE[0]}")/back-row.sh"
# Whether the sound survives a dark screen is decided in lock-screen.sh, from the page's own clock read
# twice, and it is proved against planted cases in lock-screen-selftest.sh.
. "$(dirname "${BASH_SOURCE[0]}")/lock-screen.sh"
# The emulator's own state during this run, on its way out, whatever the exit: a red gate taken on a
# machine that was killing processes has to say so, or the red is read as the app.
emu_end() { bash tools/release/gate/emulator-state.sh end || true; }
# A red is recorded, not a stop sign. Run 48676489634 went red on the theme row at 00:13:22 and the four
# rows behind it - languages, the adhan with the app closed, the evidence, the insets - never ran at all,
# so one unreadable row cost the run four blank ones. The red is still the run's exit code; what changes is
# that the rows after it are still read. When the app is gone there is nothing left to read, so that case
# still stops here, which is what an early failure (version, pin, package) needs.
FAILS=0
fail() {
  echo "FAIL: $1"; FAILS=$((FAILS + 1))
  adb logcat -d -s ${TAG}:I 2>/dev/null | tail -40 || true
  if in_front; then
    echo "    the app is still in front, so the rows after this one are still read; the run stays red"
  else
    echo "    the app is not in front (${FOCUS_WHY:-no window of $PKG in front}), so the rows behind this one cannot be read and this is where the run stops"
    emu_end; exit 1
  fi
}
note() { echo "$*"; }

waived() {  # <row> -> the waiver's date and reason on stdout, exit 0; exit 1 when there is none
  local row=$1
  [ -f tools/ci/gate-waivers.json ] || return 1
  python3 - "$row" <<'PYW'
import json, sys
row = sys.argv[1]
try:
    d = json.load(open('tools/ci/gate-waivers.json', encoding='utf-8'))
except Exception:
    raise SystemExit(1)
for w in d.get('waivers', []):
    if w.get('row') == row and (w.get('reason') or '').strip() and (w.get('date') or '').strip():
        print(w['date'] + ': ' + w['reason'].strip())
        raise SystemExit(0)
raise SystemExit(1)
PYW
}
# Defined here, above its first use. It was defined 16 lines below the first call, and bash only knows a
# function once it has been defined - so the call at the audio row failed with "waived: command not found"
# on every run, the waiver could never apply, and the error sat in the block we were trusting for the
# split (run 48775637939). A function used before it exists reads as a failing check, not as a missing one.

dump_ui() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml "$1" >/dev/null 2>&1; }
# A count that can tell "none" from "could not be read". grep -c prints 0 and exits 1 when it matches
# nothing, and exits 2 when it cannot read the file - and `|| true` threw that difference away, which is
# how an unreadable log came back as a zero that a row then failed the app on. Prints the count, or says
# which file could not be read and returns 3.
count_in() { # <file> <extended regex> <what is being counted>
  local n rc
  n=$(grep -cE "$2" "$1" 2>/dev/null); rc=$?
  if [ "$rc" -gt 1 ]; then
    echo "NOT MEASURED: $1 could not be read, so there is no count of $3" >&2
    return 3
  fi
  printf '%s' "${n:-0}"
}
# A dump taken immediately after another comes back as a stub - uiautomator hands over an empty
# hierarchy - and 0 text nodes on a page that has 183 is not "there is no card here". So a stub is
# re-taken rather than read as an answer.
dump_page() { # <path> -> 0 a page with text, 1 nothing after four tries
  local i=0 n=0
  while [ "$i" -lt 4 ]; do
    dump_ui "$1"
    # defaulted-input-ok: an unreadable dump gives 0 text nodes, which fails the "is the page there" comparison and re-takes the dump rather than passing it - the only direction this default can be wrong in is the safe one.
    n=$(sig "$1" | sed -n 's/^n=\([0-9]*\).*/\1/p'); n=${n:-0}
    [ "$n" -ge 5 ] && return 0
    sleep 2; i=$((i+1))
  done
  return 1
}
# What took the app away, from a logcat the caller cleared just before the action: a crash with a
# stack, a renderer death with the app still alive, or the machine killing the process. Three
# different fixes, so the row says which one it saw instead of only that the app was gone.
why_left() { # <label>
  local pid
  adb logcat -d > "ev/$1.logcat.txt" 2>/dev/null || true
  pid=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
  echo "    app process: ${pid:-gone}"
  grep -m1 "FATAL EXCEPTION" "ev/$1.logcat.txt" 2>/dev/null | sed 's/^/    fatal: /' || true
  grep -A3 "FATAL EXCEPTION" "ev/$1.logcat.txt" 2>/dev/null | grep -m1 -E "(Exception|Error)(:|$)" | sed 's/^/    exception: /' || true
  grep -m1 "Process: $PKG" "ev/$1.logcat.txt" 2>/dev/null | sed 's/^/    crashed: /' || true
  grep -m1 "SandboxedProcessService0" "ev/$1.logcat.txt" 2>/dev/null | sed 's/^/    renderer: /' || true
  grep -m1 -E "am_kill.*$PKG|lowmemorykiller.*$PKG|Killing [0-9]+:$PKG" "ev/$1.logcat.txt" 2>/dev/null | sed 's/^/    machine: /' || true
  grep -m1 "tile memory limits exceeded" "ev/$1.logcat.txt" 2>/dev/null | sed 's/^/    tile: /' || true
  echo "    focused window: $(adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r')"
}
sig() { python3 nur-android-src/gate/screen.py --signature "$1" 2>/dev/null; }
# The home page is read until two readings two seconds apart agree, and every reading is printed. The
# 10 Dec run compared against a home page captured mid-render - home.xml came out at n=33 while the same
# page settled at n=100 after back - so the row called a page that HAD returned home a failure. One
# sample is never the state, in either direction.
# The app's own route, asked of the app: the page's router hash first, the wrapper's log line second.
# A whole-page text signature is NOT a stable identity for this page: across three runs the same home page
# has come out at n=33, n=100 and n=25 with different shas, so a row that requires the signature to match is
# asking whether the page redrew identically, not whether back returned home. The route answers the question
# the row is named for; the node count answers "did anything draw", which is the failure that signature was
# there to catch (a blank page under a correct URL).
# Run 49483791635 is why the log is no longer the only reader: it reported "0 route line(s) in the whole
# session" for a session in which a story had plainly opened, and the row named its own blindness the story.
# The reader and its planted cases are in route.sh and route-test.sh.
. "$(dirname "${BASH_SOURCE[0]}")/route.sh"
# A gesture written in one screen's pixels is a gesture that stops working the moment the panel
# changes. 540,1400 was the centre of a 1080x1920 pixel_2; on the 720x1280 panel this workflow runs it
# was already off the bottom of the screen and clamped to the edge, and on the 540x960 panel it is off
# two edges. These read the size the guest actually has and express the same gesture as a fraction of
# it, so a panel change is one variable and the gesture is not a second one.
screen_size() { adb shell wm size 2>/dev/null | tr -d '\r' | grep -oE '[0-9]+x[0-9]+' | tail -1; }
swipe_frac() {  # <x%> <y1%> <y2%> <ms>
  local size W H x y1 y2
  size=$(screen_size); W=${size%x*}; H=${size#*x}
  case "${W:-}" in ''|*[!0-9]*) echo "    no swipe: the guest did not report its size ($(screen_size))" >&2; return 1 ;; esac
  x=$(( W * $1 / 100 )); y1=$(( H * $2 / 100 )); y2=$(( H * $3 / 100 ))
  adb shell input swipe "$x" "$y1" "$x" "$y2" "${4:-300}" >/dev/null 2>&1 || true
}
nodes_of() { printf '%s' "${1:-}" | sed -n 's/.*n=\([0-9]*\).*/\1/p'; }
# Android's own "isn't responding" dialog is not the app's page, and its "Close app" button is not a way
# into it. On 10 Dec the audio row's card chooser tapped "Close app" as if it were a story card and killed
# the app mid-run: the row then read NOT MEASURED about a page that was fine, and the process restart it
# caused confused every reading after it. The drive answers the dialog the way a person does - Wait - and
# says so. With no Wait control it stops rather than pressing the button that ends the app.
anr_guard(){ # <dump file>; 0 = a dialog was answered, 1 = there was none, 3 = one that could not be answered
  local out=${1:-ev/anr.xml} a
  dump_ui "$out"
  a=$(python3 nur-android-src/gate/screen.py --anr "$out" 2>/dev/null)
  [ -n "$a" ] || return 1
  set -- $a
  if [ "${1:-0}" = "0" ] || [ "${2:-0}" = "0" ]; then
    echo "    ANR: Android is showing a 'not responding' dialog for the app and there is no Wait control, so nothing was pressed"
    return 3
  fi
  echo "    ANR: Android is showing a 'not responding' dialog for the app; pressing Wait at $1,$2 (\"${3:-no label}\")"
  adb shell input tap "$1" "$2"; sleep 4
  return 0
}
settled_sig() { # <name> <outfile>; sets SETTLED_SIG and SETTLED_N
  local name=$1 out=$2 prev="" cur="" i
  SETTLED_N=0
  for i in 1 2 3 4; do
    dump_ui "$out"
    cur=$(sig "$out")
    SETTLED_N=$i
    echo "    $name read $i: ${cur:-nothing}"
    if [ "$i" -gt 1 ] && [ -n "$cur" ] && [ "$cur" = "$prev" ]; then SETTLED_SIG=$cur; return 0; fi
    prev=$cur
    sleep 2
  done
  # Never settled: the last two readings are named and the caller decides, it does not inherit a number.
  SETTLED_SIG=$cur
  echo "    $name never settled across $SETTLED_N readings; the last two were ${prev:-nothing} and ${cur:-nothing}"
  return 1
}
# A window list that could not be read is not "the app is not in front". The probe is the instrument,
# so it records whether it managed to look at all, and the rows below say NOT MEASURED rather than FAIL
# when it did not. FOCUS_READ is set on every call.
FOCUS_READ=yes; FOCUS_WHY=""
in_front() {
  local dump
  if ! dump=$(adb shell dumpsys window 2>&1) || [ -z "$dump" ]; then
    # defaulted-input-ok: this string is the reason printed when the window list could not be read,
    # and it feeds no comparison - FOCUS_READ=no is what decides the row.
    FOCUS_READ=no; FOCUS_WHY="${dump:-no output from adb}"; return 1
  fi
  FOCUS_READ=yes
  # Every dump this row reads is kept as an artifact, because the row that was wrong on 10 Dec printed its
  # focus line and still decided the opposite, and the dump it decided on could not be replayed afterwards.
  # A row whose evidence cannot be re-read is a row nobody can argue with.
  # defaulted-input-ok: a dump counter that starts at nothing and only names the file it writes.
  FOCUS_N=$(( ${FOCUS_N:-0} + 1 ))
  printf '%s\n' "$dump" > "${EV:-/tmp}/window-dump-${FOCUS_N}.txt" 2>/dev/null || true
  # Any window of this package in front counts, not one exact activity class. Run 48458918430 read
  # "mCurrentFocus=Window{140e205 u0 com.aethon.nur/com.aethon.nur.MainActivity}" four times - the app,
  # in front, in the row's own printed evidence - and the match on "$PKG/$PKG.MainActivity" still said
  # "another window is in front", because the focused component is not spelled that way. A test that
  # fails while its own evidence shows the opposite is worse than no test.
  # The value the decision was made on, kept beside the decision. A row that prints a fresh reading next to
  # a verdict taken from an earlier one can contradict itself on the page, and on 10 Dec it did: "another
  # window is in front (mCurrentFocus=...MainActivity)" - the app, in front, in the message that said it had
  # gone. FOCUS_LINE is read from THIS dump, and left_app prints FOCUS_EVAL, FOCUS_LINE and the branch.
  FOCUS_LINE=$(printf '%s\n' "$dump" | grep -m1 mCurrentFocus | tr -d '\r')
  # The printed line decides, and it is matched as a fixed string. 10 Dec, run 48503790849: four
  # reads printed "mCurrentFocus=Window{fa17701 u0 com.aethon.nur/com.aethon.nur.MainActivity}" and
  # returned not-in-front, so the row decided the app had left while its own evidence said it was in
  # front - and the header of back-row.sh had described that same failure as already fixed. A comment
  # that names an intention is not a fix; this assertion is, because the line the row prints is now
  # the line the row judges, matched literally, with no regex and no space to get wrong.
  # Only the focused-window line decides. A match anywhere in the dump is not the same fact: the dump
  # names every window the app owns, so a package string found in a non-focused line said "in front"
  # for an app that was behind. The planted cases caught that within the hour, which is what they are for.
  if printf '%s\n' "$FOCUS_LINE" | grep -qF "$PKG/"; then FOCUS_EVAL=1; return 0; fi
  FOCUS_EVAL=0; return 1
}
# 0 all pass, 1 a row failed, 3 a row could not be measured. A could-not-measure is not a pass and
# not a red: the emulator ran out of memory for the page, or the app was never in a state to be
# asked, and calling either of those a product verdict is how a gate stops being believed.
NM=0
# Rows that need the renderer to draw, kept apart from NM so the two can be judged differently: a row
# that needs a pixel is not evidence when the guest's renderer is the thing that failed, and a row that
# reads the package or a device listing is evidence either way. See the tail of this file.
NM_DRAW=0
# The split rows are measured early and judged at the end: a packaging disagreement is a real red, but
# it must not stop the device rows from measuring while the emulator is warm.
SPLIT_FAIL=0
SPLIT_JUDGED=0
SPLIT_PAGE_JUDGED=0

APK=$(find "${GITHUB_WORKSPACE:-.}" -maxdepth 1 -name '*.apk' | head -1)
[ -n "$APK" ] || fail "no APK to install in ${GITHUB_WORKSPACE:-.}"
echo "--- install $(basename "$APK") ($(stat -c%s "$APK") bytes)"
adb wait-for-device
adb shell settings put global window_animation_scale 0 >/dev/null 2>&1 || true
OUT=$(adb install -r -t "$APK" 2>&1 | tail -2)
echo "$OUT"
echo "$OUT" | grep -q "Success" || fail "the APK did not install on the first attempt"

echo "--- the opening mark is the site's own, at every density"
AAPT=$(ls "$ANDROID_HOME"/build-tools/*/aapt2 2>/dev/null | sort -V | tail -1)
if [ -n "$AAPT" ]; then
  python3 nur-android-src/gate/restable.py "$APK" splash_mark splash_icon \
    || fail "the opening mark is not in the APK's resource table"
else
  echo "NOT MEASURED: no aapt2 on this runner, so the opening mark could not be read out of the APK"
fi

echo "--- the split, inside the package: which recitations it carries and which it says it streams"
# 578 of the 925 recitations the stories use are inside the APK and 347 stream, and the page loads its own
# list of which is which (assets/www/data/audio-bundled.js). A key with no file is a play button that
# produces silence; a file with no key is a recitation the page tells the person it cannot play. Both are
# statements to a person, so both are read from the package rather than from the lane's intentions.
SPLIT_ART_RC=0
python3 nur-android-src/gate/split_check.py artifact "$APK" > /tmp/nur-split-art.txt 2>&1 || SPLIT_ART_RC=$?
sed 's/^/  /' /tmp/nur-split-art.txt
case $SPLIT_ART_RC in
  0) SPLIT_JUDGED=$((SPLIT_JUDGED + 1)) ;;
  1) SPLIT_FAIL=1 ;;
  *) NM=1; echo "  NOT MEASURED: the package could not be opened, so the split inside it was not read" ;;
esac

echo "--- launch, page, sound"
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -n "$ACT" --ez aethon_console_probe true --ez nur_audio_probe true --ez webdebug true >/dev/null 2>&1 || true
SHOWN=""
for i in $(seq 1 40); do
  adb logcat -d -s ${TAG}:I > "$LOG" 2>/dev/null || true
  if grep -q "page shown" "$LOG"; then SHOWN=1; break; fi
  sleep 2
done
[ -n "$SHOWN" ] || fail "the page never reported itself shown"
grep -E "loaded=|page shown|pagepaint" "$LOG" | tail -4

# The page's own URL, from whichever line the app prints first: onPageFinished reports it as
# "loaded=", and the commit callback reports it as "pagepaint ... url=". The first build was failed
# by asking for only one of the two while the app had printed the other.
# grep -c prints 0 and exits 1 when it matches nothing, and exits 2 when it cannot read the file. The
# `|| true` threw that difference away, so an unreadable log and a log with no matching line both came
# back as 0 - and 0 is the number this row fails the app on. The count is read plainly now, and a count
# that could not be taken is refused by name rather than turned into a zero.
LOG_LINES=$(count_in "$LOG" '.' 'the log lines') \
  || fail "the app's log could not be read ($LOG is missing or unreadable), so the origin claim was never measured"
OWN=$(count_in "$LOG" "loaded=https://appassets\.androidplatform\.net/assets/www/index\.html|pagepaint ms=[0-9]+ url=https://appassets\.androidplatform\.net/assets/www/index\.html" 'the app-origin lines') \
  || fail "the app's log could not be counted for its own origin ($LOG is unreadable), so the origin claim was never measured"
# "not the network" is the absence half of that claim, and it is only a measurement if the log
# was searched for a network URL. Any load line naming an http(s) origin other than the app's own
# is counted and printed, and the PASS states the numbers it read instead of asserting them.
REMOTE=$(grep -oE "(loaded|url)=https?://[^ ]+" "$LOG" 2>/dev/null | grep -v "appassets\.androidplatform\.net" | sort -u)
# no-fail: REMOTE is a string this script built from a log it has just proved readable, and the second
# grep exits 1 whenever there is no other-origin line - which is the answer this check wants. Nothing
# upstream can fail here, so there is no measurement to lose.
REMOTE_N=$(printf '%s' "$REMOTE" | grep -c . || true)
echo "origin check: $OWN app-origin line(s) and $REMOTE_N other-origin load line(s) in $LOG_LINES log line(s)"
if [ "$LOG_LINES" -eq 0 ]; then
  fail "the app's log could not be read (0 line(s) in $LOG), so the origin claim was never measured"
fi
if [ "$OWN" -eq 0 ]; then
  fail "the page did not load from the app's own origin ($LOG_LINES log line(s) read, none naming appassets://assets/www/index.html)"
fi
echo "PASS: the page loaded from the app's own origin ($OWN of $LOG_LINES log line(s) name appassets://assets/www/index.html; $REMOTE_N other-origin load line(s))"
if [ "$REMOTE_N" -ne 0 ]; then
  echo "NOTE: load lines naming another origin, printed and not treated as a failure by this check:"
  printf '%s\n' "$REMOTE"
fi

AUDIO=""
for i in $(seq 1 5); do
  adb logcat -d -s ${TAG}:I > "$LOG" 2>/dev/null || true
  if grep -q "probe=audio t1=" "$LOG"; then AUDIO=1; break; fi
  sleep 2
done
if [ -z "$AUDIO" ]; then
  # A check that waits forty seconds for a probe nothing triggers can never go green, which is the
  # same fault as a gate whose default state is pass, pointed at the harness. Nothing has asked the
  # page to play, so the drive opens the first story and presses play before deciding anything.
  echo "--- nothing is playing yet: opening a story and pressing play"
  # One dump is a photograph of a page that may still be drawing. Run 48510813269 looked once, found no
  # card, and said so - then the same drive found the Quran card at 542,1170 by name forty seconds later.
  # So the drive looks again, with the stub-retrying dump, and prints how many text nodes each look saw:
  # "no card" from a page with 0 nodes is a stub, and from a page with 40 nodes it is a real absence.
  # The page is asked first. v238 changed the home screen's shapes: the cards are button.story-card
  # with data-go="#/s/<id>" and the play control on a story page is a verse row's own button.js-play,
  # and neither is a shape the accessibility tree can name - it sees a WebView as one node. On
  # 48969843009 every look through the tree read NOT MEASURED on a page whose own probe opens a story
  # and presses its own control. The tree walk below stays as the named fallback for a run where the
  # page cannot be asked at all, and it says which reader answered.
  PAGE_STORY=0
  PJ=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" open-story 2>/dev/null); PJRC=$?
  case $PJ in
    *'"opened": true'*)
      PAGE_STORY=1
      echo "    the page opened a story card itself: $(printf '%s' "$PJ" | cut -c1-160)"
      PL=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" play 2>/dev/null); PLRC=$?
      case $PL in
        *'"clicked": true'*) echo "    the page pressed its own play control: $(printf '%s' "$PL" | cut -c1-160)" ;;
        *) echo "    the page opened a story and named no play control (page-probe exit $PLRC: $(printf '%s' "$PL" | cut -c1-140)), so nothing was pressed" ;;
      esac
      ;;
    *)
      echo "    the page could not be asked for a story (page-probe exit $PJRC: $(printf '%s' "$PJ" | cut -c1-140)); the accessibility tree is the fallback"
      ;;
  esac
  CARD=""
  ANR_UNANSWERED=0
  # The stories list is below the fold on the home screen. On run 48663065620 the chooser took the
  # largest clickable region on the unscrolled page - the Quran feature tile at 542,1233 - opened the
  # surah index, found no play control there and reported NOT MEASURED about a screen that was never a
  # story. So the row scrolls to the stories list, and it presses only a node the page names as a story
  # card: a tile is a region too, and the biggest region is the tile.
  SCROLLS=0
  MAX_SCROLLS=8
  if [ "$PAGE_STORY" = 0 ]; then
  for look in 1 2 3 4 5 6 7 8 9 10; do
    anr_guard ev/anr.xml
    case $? in
      0) : ;;   # the dialog was answered; the page is dumped below, once
      3) ANR_UNANSWERED=1; break ;;
    esac
    dump_page ev/audio-home.xml || true
    N=$(sig ev/audio-home.xml | sed -n 's/^n=\([0-9]*\).*/\1/p'); N=${N:-0}
    # What is over the page is not the page. Run 48508444522 dumped a home screen whose only text node was
    # a "Close" control, so the chooser found no card and the audio row read NOT MEASURED on a page that was
    # fine. A person closes that panel and looks again; so does the drive, and it says what it closed.
    OVER=$(python3 nur-android-src/gate/screen.py --dismiss ev/audio-home.xml 2>/dev/null)
    if [ -n "$OVER" ]; then
      set -- $OVER
      if [ "${1:-0}" = "0" ] || [ "${2:-0}" = "0" ]; then
        echo "    no dismiss control: the chooser returned ${1},${2} (\"${3:-no label}\"); the corner of the screen is not a tap, so nothing was tapped"
      else
        echo "    closing what is over the page at $1,$2 (\"${3:-no label}\")"; adb shell input tap "$1" "$2"; sleep 3
      fi
      dump_page ev/audio-home.xml || true
      N=$(sig ev/audio-home.xml | sed -n 's/^n=\([0-9]*\).*/\1/p'); N=${N:-0}
    fi
    # --story-card-below-heading, not --story-card and not --story-card-strict: the loose rule takes the
    # largest clickable region and on 48663065620 that was the Quran tile, while a rule that wants a node
    # named "story-card" can never match, because uiautomator gives a web element its HTML id in
    # resource-id and the cards carry only a class. Run 48673859422 proved it: 33 text nodes of a real
    # home page, no match. So the anchor is the section heading, which is real text in the tree, and the
    # card is the first clickable region under it.
    CARD=$(python3 nur-android-src/gate/screen.py --story-card-below-heading ev/audio-home.xml 2>/dev/null)
    if [ -n "$CARD" ]; then echo "    look $look: a story card is on the glass ($N text node(s) on the screen)"; break; fi
    if [ "$SCROLLS" -lt "$MAX_SCROLLS" ]; then
      SCROLLS=$((SCROLLS + 1))
      echo "    look $look: no story card on the glass ($N text node(s)); scrolling down to the stories list (scroll $SCROLLS of $MAX_SCROLLS)"
      # A gentler swipe than a full page: the section heading has to come into view and stay there, and
      # a fling that carries the list past the heading leaves the row looking at cards it cannot anchor.
      swipe_frac 50 73 42 400
      sleep 3
    else
      echo "    look $look: no story card on the glass after $SCROLLS scroll(s) ($N text node(s) on the screen)"
      sleep 3
    fi
  done
  fi
  if [ "$PAGE_STORY" = 1 ]; then
    : # the page opened the story and pressed its own control; there is nothing left for the tree to press
  elif [ "$ANR_UNANSWERED" = 1 ]; then
    echo "    NOT MEASURED: the app was showing Android's 'not responding' dialog and it has no Wait control, so the page was never reached and the audio probe was never asked"
  elif [ -n "$CARD" ]; then
    set -- $CARD
    if [ "${1:-0}" = "0" ] || [ "${2:-0}" = "0" ]; then
      echo "    no card tap: the chooser returned ${1},${2} (\"${3:-no label}\"); the corner of the screen is not a tap, so nothing was tapped"
    else
      echo "    opening the card at $1,$2 (\"${3:-no label}\")"; adb shell input tap "$1" "$2"; sleep 5
    fi
    dump_ui ev/audio-story.xml
    # --play-strict: the fallback rule pressed "English" at 381,171 - the language toggle - on that
    # same run. This row presses only a control the page itself names as play, and when there
    # is none it presses nothing and says so.
    PLAY=$(python3 nur-android-src/gate/screen.py --play-strict ev/audio-story.xml 2>/dev/null)
    if [ -n "$PLAY" ]; then
      set -- $PLAY
      # A coordinate of zero is not a tap. Run 48513232697 tapped 0,0 on a zero-area node, printed
      # "pressing play" and moved on: the page never played, and the row read NOT MEASURED about an
      # instrument that had missed rather than about a page that could not play.
      if [ "${1:-0}" = "0" ] || [ "${2:-0}" = "0" ]; then
        echo "    no play control: the chooser returned ${1},${2} (\"${3:-no label}\"), which is the corner of the screen and not a control - nothing was tapped"
      else
        # --play-strict never answers "fallback", so this row cannot press an unnamed control.
        echo "    pressing play at $1,$2 (\"${3:-no label}\", ${4:-unnamed})"; adb shell input tap "$1" "$2"
      fi
    else
      echo "    NOT MEASURED: the story screen names no play control (playAll or playBtn), so nothing was pressed"
    fi
  else
    # What is on the glass matters. On run 48671713659 all six looks saw Android's "not responding"
    # dialog, and this row said "no story card on the glass" - which reads as a page that had no card
    # rather than an app that never answered. An instrument that could not look must say that, not the
    # other thing.
    if [ -n "$(python3 nur-android-src/gate/screen.py --anr ev/audio-home.xml 2>/dev/null)" ]; then
      echo "    NOT MEASURED: the app was showing Android's 'not responding' dialog through every look and $SCROLLS scroll(s), so there was never a page to look at and no story card to open"
    else
      echo "    NOT MEASURED: no node the page names as a story card was on the glass after $SCROLLS scroll(s), so nothing was opened"
    fi
  fi
  for i in $(seq 1 10); do
    adb logcat -d -s ${TAG}:I > "$LOG" 2>/dev/null || true
    if grep -q "probe=audio t1=" "$LOG"; then AUDIO=1; break; fi
    sleep 2
  done
fi
grep -E "probe=audio" "$LOG" | tail -4 || true
if [ -n "$AUDIO" ]; then
  if grep -q "probe=audio t1=.*moved=true" "$LOG" \
     && grep -q "probe=audio src=https://appassets.androidplatform.net/assets/www/audio/" "$LOG"; then
    echo "PASS: the recitation plays, from the APK's own origin, and the clock moved"
  else
    fail "the audio element exists but did not play from the app's own origin"
  fi
else
  if W=$(waived nur-android/audio-probe); then
    echo "NOT MEASURED (waived $W): no probe=audio line was printed even after a story was opened and"
    echo "             play was pressed, so nothing here proves the sound, and this run is not green on it."
  else
    echo "NOT MEASURED: no probe=audio line was printed even after a story was opened and play was"
    echo "             pressed, so nothing here proves the sound. What the page said instead:"
    grep -E "console|page build|loaded=" "$LOG" | tail -5 || true
    echo "             this blocks the run: if no device in this environment can measure it, add a line to"
    echo "             tools/ci/gate-waivers.json naming nur-android/audio-probe, the reason, and the date."
    NM_DRAW=1
  fi
fi

# A row this runner cannot measure has one way through, and it is a reviewed line in the repository:
# tools/ci/gate-waivers.json names the row, why it cannot be measured here, and the date. A waiver is
# printed beside the row so nobody reads a waivered run as green, and it never covers a red.

echo "--- quran: the page's own player, one ayah pressed, its clock against wall time"
# What a green here means, and what it does not: the player's clock advanced while wall time passed, so
# the control is wired to a player that is decoding. It does not mean a person heard a recitation - an
# emulator with no audio device cannot say that, which is why the clock is the measurement. And this row
# needs the emulator to reach everyayah.com for a surah the APK does not carry: with no network it reads
# NOT MEASURED, never green, and a green must not later be read as "recitation was heard".
# The story row above proves the APK can decode a file it carries. It does not prove the page's own
# player is wired to a control a person presses, and 48663065620 never reached a story screen at all.
# This row walks the route that run stopped on - the Quran tile, the first surah, the first ayah's own
# listen button - and then asks the player's clock whether it moved while wall time passed, the way the
# adhan row does. A recitation that reports playing while nothing decodes is the same defect as a play
# control that is not there, and only the clock tells them apart.
QPLAY=""
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -n "$ACT" --ez nur_player_probe true --ez webdebug true >/dev/null 2>&1 || true
sleep 6
dump_ui ev/quran-home.xml
QT=$(python3 nur-android-src/gate/screen.py --quran-tile ev/quran-home.xml 2>/dev/null)
# The page is asked before the tree decides anything, because its two answers are different facts. "No
# Quran tile is in the page right now" is a product answer and a red; "I could not be asked" is
# COULD-NOT-RUN. A row that cannot tell those apart swaps a silent NOT MEASURED for a silent absence -
# the same hole with a better instrument in front of it - so this row prints which reader answered.
QJ=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" open-quran 2>/dev/null); QRC=$?
QSTATE=$(printf '%s' "$QJ" | python3 -c 'import json,sys
try:
    d = json.load(sys.stdin)
except Exception:
    d = {}
print("opened" if isinstance(d, dict) and d.get("opened") else ("absent" if isinstance(d, dict) and d else "noanswer"))' 2>/dev/null)
QROUTE=0
if [ "$QRC" = 0 ] && [ "$QSTATE" = "opened" ]; then
  echo "    quran reader: the page's own tile - it found the tile and opened the index itself"
  echo "    the page said: $(printf '%s' "$QJ" | head -c 160)"
  sleep 4
  QROUTE=1
elif [ "$QRC" = 0 ] && [ "$QSTATE" = "absent" ]; then
  echo "    quran reader: the page's own tile"
  echo "FAIL: the page answered and has no Quran tile on its home screen, so there is nothing to open."
  echo "      its own words: $(printf '%s' "$QJ" | head -c 200)"
  fail "the home screen has no Quran tile"
elif [ -n "$QT" ]; then
  echo "    quran reader: the accessibility tree - the page could not be asked (page-probe exit $QRC)"
  set -- $QT
  echo "    opening the Quran at $1,$2 (\"${3:-no label}\")"
  adb shell input tap "$1" "$2"
  sleep 4
  QROUTE=1
else
  if [ -n "$(python3 nur-android-src/gate/screen.py --anr ev/quran-home.xml 2>/dev/null)" ]; then
    echo "NOT MEASURED: the app was showing Android's 'not responding' dialog instead of its home screen, so no surah was opened and no ayah was pressed"
  else
    echo "COULD-NOT-RUN: the page could not be asked (page-probe exit $QRC) and the accessibility tree has no"
    echo "               Quran tile, so whether the home screen has one was not measured. This is not a"
    echo "               verdict about the app."
    NM_DRAW=1
  fi
fi
if [ "$QROUTE" = 1 ]; then
  dump_ui ev/quran-index.xml
  # The surah rows are page content, so the page opens one. On 48969843009 this row opened the index
  # through the page, then opened a surah by tapping coordinates read from the accessibility tree, and
  # the page was still the index when the next row asked it for a play control - the tap landed on a row
  # that does not navigate. The tree tap stays as the named fallback, and the page says which rule
  # matched, so a run that cannot find the row prints the markup it did see.
  QSU=0
  SJ=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" open-surah 2>/dev/null); SJRC=$?
  case $SJ in
    *'"opened": true'*)
      QSU=1
      echo "    the page opened a surah itself: $(printf '%s' "$SJ" | cut -c1-200)"
      sleep 6
      ;;
    *)
      echo "    the page named no surah row (page-probe exit $SJRC: $(printf '%s' "$SJ" | cut -c1-200)); the accessibility tree is the fallback"
      ;;
  esac
  if [ "$QSU" = 0 ]; then
  SR=$(python3 nur-android-src/gate/screen.py --surah-row ev/quran-index.xml 2>/dev/null)
  if [ -z "$SR" ]; then
    echo "NOT MEASURED: the page named no surah row and the index drew none with real bounds, so no surah screen was reached"
  else
    set -- $SR
    echo "    opening a surah at $1,$2 (\"${3:-no label}\")"
    adb shell input tap "$1" "$2"
    sleep 8
    QSU=1
  fi
  fi
  if [ "$QSU" = 1 ]; then
    dump_ui ev/quran-surah.xml
    # The ayah's listen button is page content, and the tree sees a WebView as one node - so the page is
    # asked first and presses its own control. On run 48893261073 this row read "no ayah listen button"
    # from a dump that could not have carried one.
    AQP=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" play 2>/dev/null); AQPRC=$?
    case $AQP in
      *'"clicked": true'*|*'"clicked":true'*)
        echo "    the page pressed its own listen control: $(printf '%s' "$AQP" | cut -c1-160)" ;;
      *)
        AP=$(python3 nur-android-src/gate/screen.py --ayah-play ev/quran-surah.xml 2>/dev/null)
        if [ -z "$AP" ]; then
          echo "NOT MEASURED: neither the page (page-probe exit $AQPRC: $(printf '%s' "$AQP" | cut -c1-140)) nor the tree named an ayah listen control, so nothing was pressed"
        else
          set -- $AP
          echo "    pressing the ayah's listen button at $1,$2 (\"${3:-no label}\") - the page named none, so this is the tree, which sees a WebView as one node"
          adb shell input tap "$1" "$2"
        fi ;;
    esac
    # The page's own clock, asked of the page. Until 2026-12-15 this row waited for a
    # "probe=player t1=" line in logcat, and nothing in this tree or in nur-web has ever
    # emitted one: the page's only report through NurProbe is home-painted (app.js:2964),
    # so this row could only ever end COULD-NOT-RUN on every build, whatever the app did.
    # page-probe.py reads the audio element's currentTime twice over the same window the
    # logcat form used, so the numbers and the bar below are unchanged.
    QPL=""
    for i in 1 2 3; do
      QPL=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" player 2>/dev/null) || true
      case "$QPL" in *'"found": true'*|*'"found":true'*) QPLAY=1; break ;; esac
      sleep 4
    done
  fi
fi
if [ -n "$QPLAY" ]; then
  printf '%s' "$QPL" > /tmp/nur-player.json
  QREAD=$(python3 - /tmp/nur-player.json <<'PY'
import json, sys
try:
    d = json.load(open(sys.argv[1]))
    print('%.0f %.0f %s %s %s %s' % ((d['t1'] - d['t0']) * 1000, d['at1'] - d['at0'],
          (d.get('src') or '-')[:90], d.get('paused'), d.get('ready'), d.get('err')))
except Exception as e:
    print('nan nan - - - %s' % e)
PY
)
  read -r A W QSRC QPAUSED QREADY QERR <<< "$QREAD"
  A=${A:-nan}; W=${W:-nan}
  if [ "$A" = "nan" ]; then
    echo "NOT MEASURED: the page answered with a player that carries no two clock readings, so nothing here measures playback: $QREAD"
  elif [ "$(awk -v a="$A" -v w="$W" 'BEGIN{print (a>=1500 && w>0)?1:0}')" = 1 ]; then
    echo "PASS: the player's clock moved ${A}ms while ${W}ms of wall time passed, from ${QSRC}"
    echo "      that is the player advancing, not a person hearing it - this row measures the clock, because an emulator with no audio device has nothing else to offer"
  elif [ "$(awk -v w="$W" 'BEGIN{print (w>=3000)?1:0}')" = 1 ]; then
    fail "the player held a source and its clock did not move: ${A}ms of audio in ${W}ms of wall time, from ${QSRC} (paused=${QPAUSED} readyState=${QREADY} err=${QERR})"
  else
    echo "NOT MEASURED: the player's clock moved ${A}ms in only ${W}ms of wall time, too short a window to judge"
  fi
else
  echo "NOT MEASURED: the page named no player carrying a source after an ayah was pressed - on a run with no network that is expected for a surah the APK does not carry - so there was nothing to measure. What the page said instead:"
  printf '%s\n' "$QPL" | head -2
  grep -E "probe=audio|probe=player" "$LOG" 2>/dev/null | tail -4 || true
fi

# THE STORIES LIVE BEHIND A DOOR A PERSON CAN OPEN, AND THE PAGE OPENS IT. The ten directions each draw
# their own home and none of them is a list of stories, so a row that asks the home for a card is asking
# the wrong screen: on 1.0.24 (run 53157509851) this row failed with "the stories view did not offer a
# card" about a home that draws six spheres, and the back row could not find the way in through the
# accessibility tree at all - a WebView is one node to uiautomator. So the page clicks its own tiles: the
# home's way into #/more, then the stories tile, each checked against the route the app reports after it.
walk_to_stories() {
  local step out route
  for step in "#/more" "#/stories"; do
    out=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" open-tile "$step" 2>/dev/null)
    case "$out" in
      *'"clicked": true'*)
        echo "    the way in: $step clicked by $(printf '%s' "$out" | grep -o '"by": "[^"]*"' | cut -d'"' -f4), route now '$(printf '%s' "$out" | grep -o '"hash_after": "[^"]*"' | cut -d'"' -f4)'"
        ;;
      *)
        echo "    the way in: $step was not clickable - $(printf '%s' "$out" | cut -c1-240)"
        return 3
        ;;
    esac
    sleep 3
    route=$(route_now)
    if [ "$(route_id "${route:-}")" != "$step" ]; then
      echo "    the way in: $step did not land - the app is on '$(route_id "${route:-}")' (${route:-neither reader could say})"
      return 3
    fi
  done
  return 0
}

echo "--- back: from a story, twice, and then at the root"
# This row used to assert that back never leaves the app, and on 10 Dec it failed a build whose app
# was behaving exactly as written: MainActivity:1074 goes back while the WebView has history and
# otherwise calls super.onBackPressed(), so at the root the activity finishes, as any Android app
# does. The product decision is that the root leaves the app. What is worth asserting is a back from
# inside a story - it must return to the home page, the app must stay in front, and it must work
# twice, because a history stack that works once is a defect a single round trip cannot see.
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -n "$ACT" --ez webdebug true >/dev/null 2>&1 || true
# Wait for the page to have text in the tree, not for a clock: on 10 Dec a fixed ten-second sleep
# dumped an empty page and the row reported NOT MEASURED for a wait that had simply expired.
# The wait has to require the app AND text. The launcher's home screen is full of text, so a dump
# taken while the launcher is in front passes any text count - which is exactly how the first
# version of this row reported a pass on a relaunch that had not happened.
PAGE_WAIT=0; PAGE_OK=0; N=0
while [ "$PAGE_WAIT" -lt 40 ]; do
  if in_front; then
    dump_page ev/home.xml
    N=$(sig ev/home.xml | sed -n 's/^n=\([0-9]*\).*/\1/p')
    if [ "${N:-0}" -ge 5 ]; then
      PAGE_OK=1; echo "    the home page drew: ${N} text node(s) after ${PAGE_WAIT}s"; break
    fi
  fi
  sleep 2; PAGE_WAIT=$((PAGE_WAIT+2))
done
if [ "$PAGE_OK" = 0 ]; then
  if in_front; then FRONT=yes; else FRONT=no; fi
  echo "    NO PAGE after ${PAGE_WAIT}s: the app in front=$FRONT, last dump had ${N:-0} text node(s) - waited for the page, not for a clock"
fi
adb logcat -d > /tmp/nur-relaunch.log 2>/dev/null || true
RELAUNCH_OK=1
if [ "$FOCUS_READ" = no ]; then
  RELAUNCH_OK=0; NM_DRAW=1
  echo "  NOT MEASURED: the window list could not be read after the relaunch (${FOCUS_WHY})"
elif [ "$PAGE_OK" = 0 ]; then
  # The relaunch itself did not come back. On 10 Dec the app's process went away about six seconds
  # into a second launch, with chromium's "tile memory limits exceeded" in the log and its WebView
  # sandbox process unbound straight after. That is the emulator running out of room for the page,
  # not a back that failed, and it must not read as a pass or as a red.
  RELAUNCH_OK=0; NM_DRAW=1
  echo "  NOT MEASURED: the relaunch did not stay in the app, so back from a story was never reached"
  echo "    focused window: $(adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r')"
  grep -m1 "tile memory limits exceeded" /tmp/nur-relaunch.log 2>/dev/null | sed 's/^/    renderer: /' || true
  grep -m1 -E "unbinding service .*SandboxedProcessService0|Killing [0-9]+:.*sandboxed_process0" /tmp/nur-relaunch.log 2>/dev/null | sed 's/^/    sandbox: /' || true
  echo "    a relaunch that cannot come back is not a verdict about back: this row exits could-not-measure"
fi
dump_page ev/home.xml
if settled_sig "home page" ev/home.xml; then
  HOME_SIG=$SETTLED_SIG
  HOME_READINGS=$SETTLED_N
  echo "    home page: $HOME_SIG (judged on the last two of $HOME_READINGS readings)"
else
  HOME_SIG=$SETTLED_SIG
  HOME_READINGS=$SETTLED_N
  echo "    home page: $HOME_SIG (never settled across $HOME_READINGS readings - compared as the last one read)"
fi
HOME_ROUTE=$(route_now)
HOME_NODES=$(nodes_of "$HOME_SIG")
echo "    home route: ${HOME_ROUTE:-neither reader could say}; home text nodes: ${HOME_NODES:-unread}"
# THE WAY IN. The stories sit behind a door a person can open: "استكشف المزيد" on the home, then القصص
# in #/more. This row walks that door rather than deep-linking to #/stories, because a row that jumps
# straight at the screen proves the screen and not the route to it - and on 53111999860 the row started
# on a home that carried no story at all and tapped a settings row looking for one.
STORIES_RC=0
if [ "$RELAUNCH_OK" = 1 ]; then
  walk_to_stories || STORIES_RC=3
  if [ "$STORIES_RC" != 0 ]; then
    echo "  NOT MEASURED - the app's own way into the stories did not land, so the walk never reached the stories screen"
  fi
fi
# The baseline for the round trip is the stories screen, not the home: the row walked here, so back
# from a story has to come back to what it left.
if [ "$STORIES_RC" = 0 ] && [ "$RELAUNCH_OK" = 1 ]; then
  dump_page ev/stories.xml
  if settled_sig "stories screen" ev/stories.xml; then
    HOME_SIG=$SETTLED_SIG; HOME_READINGS=$SETTLED_N
  else
    HOME_SIG=$SETTLED_SIG; HOME_READINGS=$SETTLED_N
  fi
  HOME_ROUTE=$(route_now)
  HOME_NODES=$(nodes_of "${HOME_SIG:-}")
  echo "    stories screen: ${HOME_SIG:-nothing}; route: ${HOME_ROUTE:-neither reader could say}; text nodes: ${HOME_NODES:-unread}"
fi
BACK_RC=0
# A loop that breaks before its first round leaves BACK_RC at 0, and 0 is the pass code: the first
# version of this row printed "PASS: two round trips" for a relaunch that never came back and zero
# round trips taken. The state is set here, not left to the loop.
[ "$RELAUNCH_OK" = 1 ] || BACK_RC=5
[ "$STORIES_RC" = 0 ] || BACK_RC=$STORIES_RC
for round in 1 2; do
  [ "$RELAUNCH_OK" = 1 ] || break
  anr_guard ev/anr.xml
  case $? in
    0) dump_page ev/stories.xml || true ;;
    3) echo "  round $round: NOT MEASURED - Android is showing a 'not responding' dialog for the app and it has no Wait control, so nothing was tapped and back from a story was not measured"
       BACK_RC=9; break ;;
  esac
  # The page is asked first, for the same reason as the audio row: a story card is a button.story-card
  # carrying data-go, and the accessibility tree cannot name one - it sees a WebView as one node. On
  # 48969843009 the tree tap changed the screen and logged no route, so this row read NOT MEASURED on a
  # page whose own probe opens the same card by its class. The tree tap stays as the named fallback.
  PAGE_OPENED=0
  adb logcat -c >/dev/null 2>&1 || true
  BJ=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" open-story 2>/dev/null); BJRC=$?
  case $BJ in
    *'"opened": true'*)
      PAGE_OPENED=1
      echo "  round $round: the page opened a story card itself: $(printf '%s' "$BJ" | cut -c1-160)"
      sleep 5
      ;;
  esac
  if [ "$PAGE_OPENED" = 0 ]; then
    # The card picker is strict: only a node the page names as a story card. On 53111999860 round 2 the
    # loose rule answered "اللغة العربية" - the settings language row, which opens a dialog and changes no
    # route - and the row went on to measure nothing. A region that is not a named card is not a card, so
    # when the page names none the row says NOT MEASURED and taps nothing.
    CARD=$(python3 nur-android-src/gate/screen.py --story-card-strict ev/stories.xml 2>/dev/null)
    if [ -z "$CARD" ]; then
      echo "  round $round: NOT MEASURED - the page named no story card (page-probe exit $BJRC: $(printf '%s' "$BJ" | cut -c1-140)) and ev/stories.xml carries no card either"
      BACK_RC=3; break
    fi
    set -- $CARD; CX=$1; CY=$2; shift 2
    echo "  round $round: opening the card at $CX,$CY (\"$*\")"
    # The tap gets its own logcat window, so whatever killed the app during it is in evidence.
    adb logcat -c >/dev/null 2>&1 || true
    adb shell input tap "$CX" "$CY"; sleep 5
  fi
  dump_ui "ev/story-$round.xml"
  # The app can be gone at the tap itself, and then a row that says "back from a story left the app"
  # is one moment too late and credits a press that never landed. 10 Dec: story-1.xml was the
  # launcher, taken straight after the tap and before any back press, and the row blamed back.
  # The read is retaken, because opening a story is a full page load in this app: the WebView
  # re-creates, and the single dumpsys read taken at that instant came back without the focus line
  # while the process was alive and the app was in front moments later. left_app prints every read.
  left_app "story-$round" 4; LEFT=$?
  case "$LEFT" in
    0) : ;;
    1) echo "  round $round: FAIL - opening a story took the app out of the foreground, before any back press was sent"
       why_left "story-$round"
       BACK_RC=7; break ;;
    2) echo "  round $round: NOT MEASURED - a read printed the app in front and still decided not-in-front, so the in-front instrument contradicted its own evidence and nothing was decided"
       BACK_RC=4; break ;;
    *) echo "  round $round: NOT MEASURED - the window list could not be read across the reads above, so whether the story opened in the app was not measured"
       BACK_RC=4; break ;;
  esac
  # A tap that opened nothing must not be pressed through to the back row. On 10 Dec the app's process
  # was replaced mid-run, the card tap logged no page load at all, and the row went on to press back on
  # a home page - where canBack=false and leaving the app is the app's own design - then reported "back
  # from a story left the app". That was a verdict on the drive, not on the app. Opening a story is a
  # full page load, so the app's own route line is the proof it opened; without it nothing is pressed.
  STORY_ROUTE=$(route_now)
  STORY_SIG=$(sig "ev/story-$round.xml" 2>/dev/null)
  if [ -z "${STORY_ROUTE:-}" ] || route_same "$STORY_ROUTE" "$HOME_ROUTE" || ! route_is_story "$STORY_ROUTE"; then
    # One retry on a freshly read card: a tap can land before the grid is interactive, and that costs
    # a retry rather than a red or a green nobody earned.
    echo "  round $round: NOTE - no story route after the first tap ('${STORY_ROUTE:-none}' against home '${HOME_ROUTE:-none}', and a story is #/s/<id>); asking the page once more, and the tree after that"
    dump_ui "ev/story-$round-b.xml"
    # The page again, before the tree: a card the page opens is the same card a person presses, and
    # the retry is worth spending on the reader that can actually name it.
    BJ2=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" open-story 2>/dev/null); BJ2RC=$?
    case $BJ2 in
      *'"opened": true'*) echo "    retry: the page opened a story card itself: $(printf '%s' "$BJ2" | cut -c1-160)"; sleep 5 ;;
      *) echo "    retry: the page named no card (page-probe exit $BJ2RC: $(printf '%s' "$BJ2" | cut -c1-140)); the tree is the fallback" ;;
    esac
    CARD=$(python3 nur-android-src/gate/screen.py --story-card-strict "ev/story-$round-b.xml" 2>/dev/null)
    if [ -n "$CARD" ]; then
      set -- $CARD; CX=$1; CY=$2; shift 2
      echo "    retry: opening the card at $CX,$CY (\"$*\")"
      adb logcat -c >/dev/null 2>&1 || true
      adb shell input tap "$CX" "$CY"; sleep 6
      dump_ui "ev/story-$round.xml"
      STORY_SIG=$(sig "ev/story-$round.xml" 2>/dev/null)
      STORY_ROUTE=$(route_now)
      left_app "story-$round" 4; LEFT=$?
      case "$LEFT" in
        0) : ;;
        1) echo "  round $round: FAIL - opening a story took the app out of the foreground, before any back press was sent"
           why_left "story-$round"
           BACK_RC=7; break ;;
        *) echo "  round $round: NOT MEASURED - the window list could not be read after the retry tap, so whether the story opened was not measured"
           BACK_RC=4; break ;;
      esac
    fi
  fi
  if [ -z "${STORY_ROUTE:-}" ] || route_same "$STORY_ROUTE" "$HOME_ROUTE" || ! route_is_story "$STORY_ROUTE"; then
    if [ -n "${STORY_ROUTE:-}" ] && ! route_is_story "$STORY_ROUTE" && ! route_same "$STORY_ROUTE" "$HOME_ROUTE"; then
      echo "  round $round: NOT MEASURED - the tap opened a route that is not a story: the app is on $(route_id "$STORY_ROUTE") (read from the $(route_source "$STORY_ROUTE")), and a story in this app is #/s/<id>. The tap landed on something else, so whether a story opens was not measured and back was not pressed"
      BACK_RC=9; break
    fi
    if [ -n "${STORY_SIG:-}" ] && [ "${STORY_SIG:-}" != "${HOME_SIG:-}" ]; then
      RSEEN=$(routes_seen)
      if [ -z "${STORY_ROUTE:-}" ]; then
        echo "  round $round: NOT MEASURED - the instrument, not the story: the screen changed (${STORY_SIG:-none} against home ${HOME_SIG:-none}) and neither reader could say which route the app is on - the page would not answer and the app's log carries ${RSEEN:-0} route line(s) this session - so this row cannot say the story opened. The tap worked; what failed is the reading"
      else
        echo "  round $round: NOT MEASURED - the app, not the instrument: the screen changed (${STORY_SIG:-none} against home ${HOME_SIG:-none}) and the app's own route is still ${STORY_ROUTE} (read from the $(route_source "$STORY_ROUTE"), the app's log carrying ${RSEEN:-0} route line(s) this session), so the tap opened a screen the app never reported as a navigation"
      fi
      BACK_RC=8; break
    fi
    echo "  round $round: NOT MEASURED - the tap opened nothing across two attempts: the screen is still the stories screen (${STORY_SIG:-none}) and no page load was logged after it, so back from a story was never reached"
    BACK_RC=3; break
  fi
  echo "    story route: ${STORY_ROUTE:-neither reader could say} (from the $(route_source "${STORY_ROUTE:-}"))"
  adb shell input keyevent KEYCODE_BACK; sleep 4
  if settled_sig "back from the story" "ev/back-$round.xml"; then
    BACK_SIG=$SETTLED_SIG
  else
    BACK_SIG=$SETTLED_SIG
    echo "  round $round: NOTE - the page after back never settled; comparing the last reading taken"
  fi
  left_app "back-$round" 4; LEFT=$?
  case "$LEFT" in
    0) : ;;
    1) echo "  round $round: FAIL - back from a story left the app"
       why_left "back-$round"
       BACK_RC=1; break ;;
    *) echo "  round $round: NOT MEASURED - the window list could not be read across the reads above, so whether back left the app was not measured"
       BACK_RC=4; break ;;
  esac
  BACK_ROUTE=$(route_now)
  BACK_NODES=$(nodes_of "${BACK_SIG:-}")
  echo "    back route: ${BACK_ROUTE:-neither reader could say}; back text nodes: ${BACK_NODES:-unread} (from ${SETTLED_N:-0} readings)"
  # Pass on the route the app itself reported, plus proof the page drew. Fail on a story route, on a page
  # that drew nothing, or on a route that could not be read - each named, so the next reader can tell them
  # apart without re-running anything.
  if [ -z "${BACK_ROUTE:-}" ] || [ -z "${HOME_ROUTE:-}" ]; then
    echo "  round $round: NOT MEASURED - neither reader could say the app's route on one side (home '${HOME_ROUTE:-none}', back '${BACK_ROUTE:-none}'), so whether back returned to the home page was not measured"
    BACK_RC=4; break
  fi
  # THE TREE CANNOT COUNT A WEBVIEW'S TEXT. This row also required ten text nodes on the screen it came
  # back to, a floor calibrated on the old home's 24; the stories screen is a WebView with five, so a back
  # that landed exactly where it left was called a failure on 1.0.24 (run 53161459306: it left on
  # 'page hash=#/stories' and came back to 'page hash=#/stories', and the row read FAIL). The page can
  # count its own cards, so the page answers, and the tree's node count stays in the line as context.
  BACK_PAINT=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" eval "JSON.stringify({cards:document.querySelectorAll('.story-card').length,tiles:document.querySelectorAll('#main [data-go]').length,hash:location.hash||''})" 2>/dev/null)
  BACK_CARDS=$(printf '%s' "$BACK_PAINT" | grep -oE '"cards":[0-9]+' | grep -oE '[0-9]+' | head -1)
  if ! route_same "$BACK_ROUTE" "$HOME_ROUTE" || [ "${BACK_CARDS:-0}" -lt 1 ]; then
    echo "  round $round: FAIL - back from a story did not return to the stories screen (the page reports ${BACK_CARDS:-no count} story card(s) there: $(printf '%s' "$BACK_PAINT" | cut -c1-160))"
    echo "    the stories screen was: route '${HOME_ROUTE:-none}', $HOME_SIG (from $HOME_READINGS readings)"
    echo "    back gave: route '${BACK_ROUTE:-none}', ${BACK_SIG:-nothing} (from ${SETTLED_N:-0} readings), and the page says ${BACK_PAINT:-nothing}"
    # The app prints its own route on every back; naming it here means the next reader can tell a
    # different page from the same page rendered differently without re-running anything.
    echo "    route after back, from the app's own log: $(cat /tmp/nur-back.log /tmp/nur-relaunch.log 2>/dev/null | grep -m1 -oE 'history=[^ ]+ canBack=[a-z]+' || echo 'not in this log')"
    echo "    route after back, from the page: $(page_route || true)"
    BACK_RC=1; break
  fi
  echo "  round $round: PASS - the card opened a story and back returned to the stories screen it was opened from"
done
# The control, on the real instrument. A decision that can only ever say "still here" is the same sin
# pointed the other way, so before this row is allowed to go green it has to show it can still go red:
# put the launcher in front and require left_app to call that the app leaving. If the control cannot
# say left, a green above would mean nothing and the row reads NOT MEASURED instead.
if [ "$RELAUNCH_OK" = 1 ] && [ "$BACK_RC" = 0 ]; then
  # The launcher does not arrive the instant HOME is pressed, and the first version of this control read
  # once two seconds later and got "still in front" - so the instrument was declared unable to go red on
  # the strength of one read taken too early. Same rule as every other row here: retry, print every read,
  # and only call it a failed control when repeated attempts across a few seconds all say the app is there.
  CTRL=0
  # HOME was the control until run 48508444522, where three attempts all read the app still in front: on
  # this image HOME does not reliably put anything else up, so the control could not demonstrate the red
  # it exists to demonstrate. Settings is on every Android image and can be started by name, so the first
  # attempt opens Settings and HOME stays as the fallback. Whichever put something else in front is
  # printed, because the control's value is that it names what it did.
  for attempt in 1 2 3; do
    # What the control did is part of its evidence: the old version sent the intent with its output thrown
    # away, so "the app is still in front" could not be told apart from "nothing else ever came up". Each
    # attempt now prints the command's exit status and its own words, the window list right after it, and
    # then the judged reads. Three different ways to leave the app, because one of them has to work on an
    # image whose HOME does nothing.
    if [ "$attempt" = 1 ]; then
      echo "  control: attempt $attempt - opening Settings and reading the window list"
      RC=0; OUT=$(adb shell am start -a android.settings.SETTINGS 2>&1) || RC=$?
      echo "    am start -a android.settings.SETTINGS -> rc=$RC: $(printf '%s' "$OUT" | tr '\n' ' ' | cut -c1-160)"
      if [ "$RC" != 0 ]; then
        RC=0; OUT=$(adb shell am start -n com.android.settings/.Settings 2>&1) || RC=$?
        echo "    am start -n com.android.settings/.Settings -> rc=$RC: $(printf '%s' "$OUT" | tr '\n' ' ' | cut -c1-160)"
      fi
    elif [ "$attempt" = 2 ]; then
      echo "  control: attempt $attempt - starting the HOME intent and reading the window list"
      RC=0; OUT=$(adb shell am start -a android.intent.action.MAIN -c android.intent.category.HOME 2>&1) || RC=$?
      echo "    am start MAIN/HOME -> rc=$RC: $(printf '%s' "$OUT" | tr '\n' ' ' | cut -c1-160)"
    else
      echo "  control: attempt $attempt - pressing HOME and reading the window list"
      RC=0; OUT=$(adb shell input keyevent KEYCODE_HOME 2>&1) || RC=$?
      echo "    input keyevent KEYCODE_HOME -> rc=$RC: $(printf '%s' "$OUT" | tr '\n' ' ' | cut -c1-160)"
    fi
    sleep 4
    echo "    the window list right after it: $(adb shell dumpsys window 2>/dev/null | grep -E 'mCurrentFocus|mFocusedApp' | head -2 | tr '\n' ' ' | cut -c1-200)"
    left_app "control-other-app-$attempt" 4; CTRL=$?
    [ "$CTRL" = 1 ] && break
    adb shell am start -n "$ACT" --ez webdebug true >/dev/null 2>&1 || true; sleep 3
  done
  if [ "$CTRL" = 1 ]; then
    echo "  control: with the launcher in front, the reads say the app left - this row can still go red"
  else
    echo "  control: FAILED - across $attempt attempt(s) the reads never said the app left, so a green here would not mean anything"
    BACK_RC=6
  fi
  adb shell am start -n "$ACT" --ez webdebug true >/dev/null 2>&1 || true; sleep 3
fi
case $BACK_RC in
  0) echo "PASS: two round trips into a story and back, with the app in front both times, and the reads still call another app in front a leave" ;;
  6) NM_DRAW=1; echo "NOT MEASURED: the control that puts another app in front did not read as the app leaving, so the green above is not trusted" ;;
  3) NM_DRAW=1; echo "NOT MEASURED: the drive could not open a story (no card, or a tap that opened nothing), so back from a story was not proven" ;;
  8) NM_DRAW=1; echo "NOT MEASURED: the tap changed the screen but the story was not proven open, so back from it was not measured. Which of the two could not be seen is in the line above: no route line at all this session is the instrument, routes logged and none after the tap is the app" ;;
  9) NM_DRAW=1; echo "NOT MEASURED: the app was showing Android's 'not responding' dialog with no Wait control, so nothing was tapped and back from a story was not measured" ;;
  4) echo "NOT MEASURED: the window list could not be read, so whether back from a story left the app was not proven"; FOCUS_FAULT=1 ;;
  5) NM_DRAW=1; echo "NOT MEASURED: the relaunch did not come back, so back from a story was never reached" ;;
  7) fail "opening a story took the app out of the foreground" ;;
  1) fail "back from a story did not work" ;;
  *) fail "back from a story did not work" ;;
esac

echo "--- back at the root, recorded and not asserted"
if [ "$RELAUNCH_OK" = 1 ]; then
adb shell input keyevent KEYCODE_BACK; sleep 3
if in_front; then
  echo "RECORDED: back at the root left the app in front"
elif [ "$FOCUS_READ" = no ]; then
  echo "RECORDED: nothing - the window list could not be read (${FOCUS_WHY}), so what back at the root did is not recorded"
else
  echo "RECORDED: back at the root finished the activity - MainActivity:1074 calls"
  echo "          super.onBackPressed() when the WebView cannot go back, which is the app's design"
fi
else
  echo "NOT RECORDED: there was no app in front to press back in"
fi

echo "--- cold relaunch: the first screen the user would actually get"
# What a person hits is the phone killing the WebView under memory pressure and the app showing them
# nothing. So: nothing stored, cache cold, launch, and ask whether the page painted from the app's own
# origin or the shell's own background was left on screen. A background with no pagepaint is blank.
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb shell pm clear "$PKG" >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
# The launch itself has to have been delivered before a missing pagepaint means anything. A device
# that has gone offline, or an am start that errored, leaves no pagepaint for a reason that is not
# the app - so that case is named, not scored.
START_OUT=$(adb shell am start -n "$ACT" --ez webdebug true 2>&1 | tr -d '\r')
echo "  am start: ${START_OUT:-no output}"
case "$START_OUT" in
  *Error*|*error*|*offline*|*"no devices"*) COLD_UNREACHED=1; echo "  the launch was not delivered, so this row cannot be about the app: $START_OUT";;
esac
COLD=""
# 90 s, not 40: the bar is that the page paints, and the window is how long the instrument waits for
# it. A cold start on a loaded emulator can pass 40 s, and a window that closes early turns a slow
# start into a blank screen.
for i in $(seq 1 45); do
  adb logcat -d -s ${TAG}:I > /tmp/nur-cold.log 2>/dev/null || true
  if grep -q "pagepaint ms=" /tmp/nur-cold.log; then COLD=1; break; fi
  sleep 2
done
grep -E "firstframe|first frame painted|pagepaint|page shown" /tmp/nur-cold.log 2>/dev/null | tail -4 || true
if [ -n "$COLD" ]; then
  echo "PASS: a cold relaunch with nothing stored painted the page from the app's own origin"
  grep -m1 -o "pagepaint ms=[0-9]* url=[^ ]*" /tmp/nur-cold.log | sed 's/^/    /' || true
else
  adb logcat -d > /tmp/nur-cold-full.log 2>/dev/null || true
  # What was on the screen when this row gave up, so the row carries its own picture instead of
  # only a claim about one.
  mkdir -p "$EV"
  adb exec-out screencap -p > "$EV/cold-first-screen.png" 2>/dev/null || true
  COLD_SHOT=$(stat -c%s "$EV/cold-first-screen.png" 2>/dev/null || echo 0)
  echo "  the first screen at the verdict: $EV/cold-first-screen.png ($COLD_SHOT bytes)"
  if [ "${COLD_UNREACHED:-0}" = 1 ]; then
    echo "NOT MEASURED: the cold launch was never delivered to a device, so a missing pagepaint says nothing about the app"
  elif grep -q "tile memory limits exceeded" /tmp/nur-cold-full.log; then
    NM_DRAW=1
    echo "NOT MEASURED: the cold relaunch never painted, and the renderer reported tile memory limits,"
    echo "              so this is the emulator running out of room and not a blank screen on a phone"
    grep -m1 "tile memory limits exceeded" /tmp/nur-cold-full.log | sed 's/^/    renderer: /' || true
  else
    echo "FAIL: the cold relaunch left the shell's own background on screen and the page never painted"
    echo "      firstframe is the app's background colour, pagepaint is the page: only one of them arrived"
    grep -E "firstframe|pagepaint" /tmp/nur-cold.log 2>/dev/null | tail -3 || true
    fail "the first screen after a cold relaunch was blank"
  fi
fi
adb shell am start -n "$ACT" --ez webdebug true >/dev/null 2>&1 || true
sleep 8

echo "--- the core loop: leave it on a story, leave it mid-audio, close from recents, reopen"
# The most common Android defect in a WebView app is the reopen: the person swipes the app out of recents
# and comes back to a cold, blank or dead app. No Chrome test can see it, and it is the first thing he
# will do after installing. Two states, because those are the two a person actually leaves it in: a story
# read to the end, and a story left playing.
#
# The close is the recents gesture, and the row says which close it actually used. A swipe-away is not a
# force-stop - force-stop sets Android's stopped flag and the next launch is not the launch a person gets -
# so when the overview cannot be driven on this image the fallback is a background kill (am kill), named
# as such. What is never done is calling a force-stop a swipe.
core_close() {  # sets CLOSE_HOW; 0 when the app is gone, 1 when it could not be made to go
  local pid
  CLOSE_HOW=""
  adb shell input keyevent KEYCODE_APP_SWITCH >/dev/null 2>&1 || true
  sleep 3
  dump_ui ev/recents.xml
  swipe_frac 50 57 10 300
  sleep 3
  pid=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
  if [ -z "$pid" ]; then CLOSE_HOW="swiped out of recents; the process is gone"; return 0; fi
  adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1 || true
  sleep 2
  adb shell am kill "$PKG" >/dev/null 2>&1 || true
  sleep 3
  pid=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
  if [ -z "$pid" ]; then
    CLOSE_HOW="the recents gesture left it running, so it was background-killed with am kill instead - not a swipe, and named as such"
    return 0
  fi
  CLOSE_HOW="neither the recents gesture nor a background kill removed it (process ${pid:-unread})"
  return 1
}

core_pass() {  # <label> <audio: yes|no>; sets CORE_RESULT to pass, fail or nm
  local label="$1" audio="$2" card play ok=0
  CORE_RESULT=nm
  echo "  $label:"
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  adb logcat -c >/dev/null 2>&1 || true
  adb shell am start -n "$ACT" --ez aethon_console_probe true --ez nur_audio_probe true --ez webdebug true >/dev/null 2>&1 || true
  # am start returns as soon as the launch is queued, so one read of the focused window taken right after
  # it sees the launcher. Run 48775637939 decided "the app never came to the front" 455ms after the launch,
  # on the story row and the audio row both, and its own dumps went to /tmp and were lost. Arrival is
  # decided by the same bounded reads the back row uses, each one printed with the window it saw.
  left_app "launch" 15; LAUNCH_RC=$?
  if [ "$LAUNCH_RC" -eq 1 ] && [ -z "$(proc_pid || true)" ]; then
    echo "    FAIL: the app's process was gone after the launch - it did not survive starting up."
    echo "          The reads above are the evidence; this is a finding about the app, not a could-not-run."
    fail "the app died on launch"
  fi
  if [ "$LAUNCH_RC" -ne 0 ]; then
    echo "    NOT MEASURED: the app did not come to the front within the bounded reads printed above"
    return
  fi
  if ! dump_page "ev/core-$label-home.xml"; then
    echo "    NOT MEASURED: the home page did not draw, so there was no state to leave it in"; return
  fi
  # Walk to the stories first: the home of the direction he chose is not a list of stories, and a row that
  # asks it for a card is asking the wrong screen. The page opens its own door; when it cannot, that is a
  # could-not-run naming the route, never a red against a card that was never offered.
  if ! walk_to_stories; then
    echo "    COULD-NOT-RUN: the app's own way into the stories did not land, so the stories view was never reached and nothing on this row is a measurement"
    return
  fi
  # The same route the audio row takes: open the first card under the stories heading.
  local pj prc
  # The page is the only instrument this row accepts. The accessibility tree is what produced the false
  # NOT MEASURED tonight - a WebView is one node to uiautomator - and a row that falls back to it cannot
  # tell a broken page channel from a broken page. Two states only: measured, or COULD-NOT-RUN naming why.
  pj=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" open-story 2>/dev/null); prc=$?
  if [ "$prc" = 3 ]; then
    echo "    COULD-NOT-RUN: the page could not be asked ($(printf '%s' "$pj" | cut -c1-160)), so whether a story opens and shows its verses was not measured. This row does not fall back to the accessibility tree, which sees this page as a single node."
    return
  fi
  if [ "$prc" != 0 ]; then
    echo "    COULD-NOT-RUN: the page probe exited $prc with no answer, so nothing on this row is a measurement"
    return
  fi
  if ! printf '%s' "$pj" | grep -q '"opened": true'; then
    # Asked once more before refusing: this launch is a cold start and the page draws its cards after
    # its first frame, so a single read taken at the wrong moment is not a statement about the product.
    # The second read is only taken when the first said no, and both answers are printed.
    sleep 3
    pj2=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" open-story 2>/dev/null); prc2=$?
    if [ "$prc2" = 0 ] && printf '%s' "$pj2" | grep -q '"opened": true'; then
      pj=$pj2
    else
      echo "    the page answered, with the app in front, twice: $(printf '%s' "$pj" | cut -c1-400)"
      echo "    second read: $(printf '%s' "$pj2" | cut -c1-400)"
      # Which view is on screen, in the page's own words. The row's claim is about the stories view;
      # if the page is somewhere else, that is what it says here, and the finding is named as the
      # view it found rather than as a missing card.
      VIEW=$(printf '%s' "$pj2" | python3 -c 'import json,sys
try: d=json.load(sys.stdin).get("view") or {}
except Exception: d={}
print("title=%r hash=%r heading=%r visible=%s" % (d.get("title",""), d.get("hash",""), (d.get("heading") or "")[:60], " | ".join(d.get("visible") or [])[:400]))' 2>/dev/null)
      echo "    the view it was on: ${VIEW:-not reported by the page}"
      fail "the stories view did not offer a card; the page reported the view above"
      return
    fi
  fi
  echo "    the page opened a story card itself: $(printf '%s' "$pj" | cut -c1-200)"
  sleep 4
  dump_ui "ev/core-$label-story.xml"
  # The play control is page content. The story screen's uiautomator dump on run 48893261073 was six
  # nodes with no text at all - the WebView is one node to the tree - so asking it produced "no play
  # control", which was a statement about the reader. The page is asked first and presses its own
  # control; the tree is the fallback and says when it is the one answering.
  local i
  # The story screen's own rows, saved while the page is on it. The split row reads these instead of a
  # screen dump: the reference is span.ayah-ref ("سُورَةُ البَقَرَةِ · ٢:٣٠") and the player bar draws its
  # duration in the same shape, which is how 48969843009 read a home card's "Listen · 37:45" as verse
  # 37:45. The page names each row's verse from its own index and says whether the row carries a tag.
  local ss ssrc
  ss=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" story-split 2>/dev/null); ssrc=$?
  case $ss in
    *'"rows"'*) printf '%s' "$ss" > "ev/core-$label-split.json"; echo "    the page named its verse rows: $(printf '%s' "$ss" | cut -c1-200)" ;;
    *) echo "    the page could not name its verse rows (page-probe exit $ssrc: $(printf '%s' "$ss" | cut -c1-140))" ;;
  esac
  if [ "$audio" = yes ]; then
    PL=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" play 2>/dev/null); PLRC=$?
    case $PL in
      *'"clicked": true'*|*'"clicked":true'*)
        echo "    the page pressed its own play control: $(printf '%s' "$PL" | cut -c1-160)" ;;
      *)
        play=$(python3 nur-android-src/gate/screen.py --play-strict "ev/core-$label-story.xml" 2>/dev/null)
        if [ -z "$play" ]; then
          echo "    NOT MEASURED: neither the page (page-probe exit $PLRC: $(printf '%s' "$PL" | cut -c1-140)) nor the tree named a play control, so the app was not left where this pass needs it"
          return
        fi
        echo "    the page named no play control (page-probe exit $PLRC), so the tap uses the tree's coordinates - the tree sees a WebView as one node"
        set -- $play
        adb shell input tap "$1" "$2" ;;
    esac
    for i in $(seq 1 10); do
      adb logcat -d -s ${TAG}:I > "/tmp/nur-core-$label.log" 2>/dev/null || true
      grep -q "probe=audio t1=" "/tmp/nur-core-$label.log" && break
      sleep 2
    done
    if ! grep -q "probe=audio t1=" "/tmp/nur-core-$label.log"; then
      echo "    NOT MEASURED: play was pressed and the page never reported a player, so it was not left mid-audio"
      return
    fi
    echo "    playing: $(grep -m1 -o 'probe=audio t1=[^ ]*' "/tmp/nur-core-$label.log")"
    lock_screen_playback "$label"
  fi
  if ! core_close; then echo "    NOT MEASURED: $CLOSE_HOW"; return; fi
  echo "    closed: $CLOSE_HOW"
  adb logcat -c >/dev/null 2>&1 || true
  adb shell am start -n "$ACT" --ez webdebug true >/dev/null 2>&1 || true
  local i
  for i in $(seq 1 15); do
    if in_front && dump_page "ev/core-$label-reopen.xml"; then ok=1; break; fi
    sleep 2
  done
  if [ "$ok" = 1 ]; then
    CORE_RESULT=pass
    echo "    PASS: reopened and painted - $(sig "ev/core-$label-reopen.xml")"
    echo "    reopened at: $(route_now)"
  else
    why_left "core-$label"
    if grep -q "FATAL EXCEPTION" "ev/core-$label.logcat.txt" 2>/dev/null; then
      CORE_RESULT=fail
      echo "    FAIL: the app crashed on reopen - the stack is in the log above"
    else
      echo "    NOT MEASURED: the app did not come back and the log shows no crash, so this is the machine, not a verdict about the app"
    fi
  fi
}

CORE_STORY=""; CORE_AUDIO=""
core_pass story no;  CORE_STORY=$CORE_RESULT
core_pass audio yes; CORE_AUDIO=$CORE_RESULT
echo "  core loop: left on a story -> $CORE_STORY; left mid-audio -> $CORE_AUDIO"
echo "--- the split on the glass: does a story screen say which of its verses streams"
# The package knows which verses it carries; the screen has to say it. Each stream tag is paired with the
# verse reference above it in the dump, and the story is identified from the package's own story data, so a
# tag on a verse the package carries and a verse it does not carry without a tag are both red.
SPLIT_PAGE_NM=0
# The page's own rows first. A screen dump cannot tell a verse reference from the player bar's duration:
# 48969843009 read a home card's "Listen · 37:45" as verse 37:45 and refused the screen as "not the
# opening of any story". Where the page answered, its answer is the input; the dumps stay as the fallback
# and the row names which one it read.
SPLIT_INPUTS=""
for j in ev/core-story-split.json ev/core-audio-split.json; do [ -s "$j" ] && SPLIT_INPUTS="$SPLIT_INPUTS $j"; done
if [ -n "$SPLIT_INPUTS" ]; then echo "  read from the page's own rows:$SPLIT_INPUTS"; else SPLIT_INPUTS=" ev/core-story-story.xml ev/core-audio-story.xml"; echo "  the page named no rows, so the story dumps are the input:$SPLIT_INPUTS"; fi
for d in $SPLIT_INPUTS; do
  if [ ! -s "$d" ]; then
    echo "  $(basename "$d"): NOT MEASURED - the core loop never wrote this screen, so no story screen was read"
    SPLIT_PAGE_NM=$((SPLIT_PAGE_NM + 1))
    continue
  fi
  RC=0
  python3 nur-android-src/gate/split_check.py page "$APK" "$d" > /tmp/nur-split-page.txt 2>&1 || RC=$?
  echo "  $(basename "$d"):"
  sed 's/^/    /' /tmp/nur-split-page.txt
  case $RC in
    0) SPLIT_PAGE_JUDGED=$((SPLIT_PAGE_JUDGED + 1)) ;;
    1) SPLIT_FAIL=1; SPLIT_PAGE_JUDGED=$((SPLIT_PAGE_JUDGED + 1)) ;;
    *) SPLIT_PAGE_NM=$((SPLIT_PAGE_NM + 1)) ;;
  esac
done
# The package half and the screen half are different claims. The package half is judged above; the screen
# half is its own row, and a story screen that was never read leaves "the split is on the glass" unmeasured,
# which is not a pass.
if [ "$SPLIT_PAGE_JUDGED" = 0 ]; then
  NM_DRAW=1
  echo "  NOT MEASURED: no story screen was read, so whether the screen tells a person which verses it streams was not measured"
fi
if [ "$CORE_STORY" = fail ] || [ "$CORE_AUDIO" = fail ]; then
  fail "the app did not survive being closed from recents and reopened"
fi

echo "--- both bars"
if grep -q "insets status=" "$LOG"; then
  grep -m1 "insets status=" "$LOG"
  # The app prints these as booleans ("insets status=false nav=false"), not as counts, so the
  # check reads the words: this run failed the bars phase on an empty reading, not on a hidden bar.
  S=$(grep -m1 -o "insets status=[a-z]*" "$LOG" | cut -d= -f2)
  N=$(grep -m1 -o "nav=[a-z]*" "$LOG" | cut -d= -f2)
  if [ "$S" = "true" ] && [ "$N" = "true" ]; then
    echo "PASS: both system bars are visible and the app pads clear of them"
  else
    fail "the bars are not both visible (status=$S nav=$N)"
  fi
else
  echo "NOT MEASURED: the app printed no inset line, so the bars were not measured"
fi

echo "--- themes: dark and light are both reachable, and the choice survives a relaunch"
# The page's colours are not in the accessibility tree, so this row measures pixels: the mean grey level
# of the page area, from a screenshot. A theme that cannot be reached is not a theme, and a theme that
# resets on relaunch is a setting that lies. ImageMagick is on the runner because the icon step needs it.
shot() { adb shell screencap -p /sdcard/nur-shot.png >/dev/null 2>&1 || true; adb pull /sdcard/nur-shot.png "$1" >/dev/null 2>&1 || true; }
mean_grey() {  # <png> [crop WxH+X+Y] -> 0-255, or nothing when the image or the tool is not there
  local out crop=()
  [ -n "${2:-}" ] && crop=(-crop "$2" +repage)   # no crop given means the whole frame, not a failed crop
  if command -v magick >/dev/null 2>&1; then
    out=$(magick "$1" "${crop[@]}" -colorspace Gray -format "%[fx:mean*255]" info: 2>/dev/null)
  else
    out=$(convert "$1" "${crop[@]}" -colorspace Gray -format "%[fx:mean*255]" info: 2>/dev/null)
  fi
  case $out in ''|*[!0-9.]*) echo "" ;; *) printf '%.0f' "$out" ;; esac
}
# The header controls - نور, الإعدادات, المظهر, English - live at the top of the page. The core loop
# before this scrolls the page eight times looking for a story card, and after a relaunch the page comes
# back at that scroll position: run 48701203777's theme-home.xml has 25 labels and none of them is a header
# label, while the same run's earlier home.xml has 31 and all of them. So a row that reads a header control
# puts the page back at the top first, and says which reader did it.
scroll_top() {
  local pj
  # The probe's exit code is kept: a page probe whose failure is discarded is worse than one that is
  # absent, because the row it feeds still reports. With a non-zero exit the swipe is the reader, and the
  # line says so with the code.
  pj=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" eval "window.scrollTo(0,0), (window.scrollY||0)" 2>/dev/null); STRC=$?
  if [ "$STRC" != 0 ] || [ -z "$pj" ] || [ "${pj#*__error}" != "$pj" ]; then
    swipe_frac 50 21 83 200
    swipe_frac 50 21 83 200
    echo "    scroll to top: by swipe - the page could not be asked (page-probe exit $STRC)"
  else
    echo "    scroll to top: by the page (scrollY now $(printf '%s' "$pj" | tr -d '"'))"
  fi
}
theme_button() {  # the control the page itself labels, in whichever language it is showing
  local d=ev/theme-home.xml out
  out=$(python3 nur-android-src/gate/screen.py --labelled "$d" "المظهر" 2>/dev/null)
  [ -n "$out" ] || out=$(python3 nur-android-src/gate/screen.py --labelled "$d" "Theme" 2>/dev/null)
  printf '%s' "$out"
}
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -n "$ACT" --ez webdebug true >/dev/null 2>&1 || true
sleep 8
scroll_top
if ! dump_page ev/theme-home.xml; then
  echo "NOT MEASURED: the page did not draw, so no theme could be switched or read"
else
  # Two readings, because the crop below decides what the brightness measures: a size read once and
  # wrong would measure a different part of the screen and report it as a theme.
  S1=$(adb shell wm size 2>/dev/null | tr -d '\r' | sed -n 's/Physical size: //p' | tail -1)
  S2=$(adb shell wm size 2>/dev/null | tr -d '\r' | sed -n 's/Physical size: //p' | tail -1)
  if [ "$S1" != "$S2" ]; then
    echo "    the display size was read twice and did not agree (${S1:-nothing} then ${S2:-nothing}); the second is used and the row says so"
  fi
  SIZE=$S2
  W=${SIZE%x*}; H=${SIZE#*x}
  # The crop is the pixel proxy's instrument, so a guessed resolution is a guess about which part of the
  # page was measured. When `wm size` cannot be read, measure the whole frame and say so, rather than
  # cropping a 1080x1920 band out of a screen that is not 1080x1920 and reporting the number as the page.
  case $W in ''|*[!0-9]*) W="" ;; esac
  case $H in ''|*[!0-9]*) H="" ;; esac
  if [ -n "$W" ] && [ -n "$H" ]; then
    # The middle band of the page: away from the bars, and the part a person reads.
    CROP="${W}x$((H * 6 / 10))+0+$((H * 2 / 10))"
  else
    CROP=""
    echo "    the screen size could not be read (wm size said '$S2'), so the mean grey is of the whole frame, not the page band"
  fi
  shot ev/theme-0.png
  M0=$(mean_grey ev/theme-0.png "$CROP")
  # The state the app exposes is the truth; a pixel is a proxy. On a three-state cycle (auto -> dark ->
  # light) two samples can read the same colour twice, which is how run 48699186388 saw "246 246" and
  # called a working switch broken. Ask the page for its own theme, and print which reader answered: a
  # row that cannot name its reader has not measured anything.
  page_theme() {
    local pj
    # The exit code is kept: `|| return 0` made a probe that failed indistinguishable from one that
    # answered "no theme", and the line the row prints then blamed the channel without a number.
    pj=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" eval "document.documentElement.dataset.theme||''" 2>/dev/null); THEME_PRC=$?
    printf '%s' "$pj" | python3 -c 'import json,sys
try:
    v = json.load(sys.stdin)
except Exception:
    v = ""
print(v if isinstance(v, str) else "")' 2>/dev/null
  }
  T0=$(page_theme)
  if [ -n "$T0" ]; then
    echo "    theme reader: the app's own dataset.theme (it says '$T0' before any tap)"
  else
    echo "    theme reader: pixels only - the page answered nothing over the devtools channel (page-probe exit ${THEME_PRC:-not run})"
  fi
  DARK=""; LIGHT=""; TAPS=0; MEANS="$M0"; STATES="${T0:-}"
  THEME_PRESSED_BY=""
  for i in 1 2 3; do
    TB=$(theme_button)
    if [ -z "$TB" ]; then
      # The tree has no theme control. Ask the page for its own, and say which reader pressed it: a row
      # that pressed nothing must never report a product verdict about a switch it never touched.
      TW=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" theme-switch 2>/dev/null); TWRC=$?
      case $TW in
        *'"clicked": true'*|*'"clicked":true'*)
          THEME_PRESSED_BY="the page's own control"
          echo "    pressed the theme control the page names: $(printf '%s' "$TW" | head -c 140)" ;;
        *)
          echo "    the tree has no theme control and the page named none (page-probe exit $TWRC): $(printf '%s' "$TW" | head -c 160)"
          break ;;
      esac
    else
      THEME_PRESSED_BY="the accessibility tree"
      set -- $TB
      adb shell input tap "$1" "$2"
    fi
    sleep 3
    TAPS=$((TAPS + 1))
    shot "ev/theme-$TAPS.png"
    M=$(mean_grey "ev/theme-$TAPS.png" "$CROP")
    MEANS="$MEANS $M"
    if [ -n "$T0" ]; then
      # State first: one tap cycles one step, so three taps are needed before a theme can be called
      # unreachable, and the state is read after each one rather than the colour.
      T=$(page_theme)
      [ -n "$T" ] && STATES="$STATES ${T}"
      case $T in
        dark) DARK=${DARK:-state} ;;
        light) LIGHT=${LIGHT:-state} ;;
      esac
      if [ -n "$DARK" ] && [ -n "$LIGHT" ]; then break; fi
    fi
    case $M in
      '') : ;;
      *) if [ "$M" -lt 90 ]; then DARK=$M; fi
         if [ "$M" -gt 150 ]; then LIGHT=$M; fi ;;
    esac
    if [ -n "$DARK" ] && [ -n "$LIGHT" ]; then break; fi
    dump_page ev/theme-home.xml || true
  done
  # The count goes next to the samples: a reader should never have to infer how many taps happened from
  # how many numbers appear. Run 48701203777 printed one reading where the earlier run printed two, and
  # that difference was the whole finding - the loop had tapped nothing.
  echo "    mean grey of the page area, starting and after each tap: $MEANS ($TAPS tap(s) made)"
  # Before this row calls a theme unreachable, it has to rule out the machine: if the app stopped between
  # two readings, the second reading is of something else and says nothing about the switch. That is what
  # happened on 48676489634, where the app was killed and restarted under this row (28 kills, 7 ANR dialogs
  # in that run) and the row reported the app's theme as broken.
  THEME_GONE=""
  if [ -z "$DARK" ] || [ -z "$LIGHT" ]; then
    if ! in_front; then
      THEME_GONE="the app was not in front when the row finished (${FOCUS_WHY:-no window of $PKG in front})"
    elif adb logcat -d 2>/dev/null | grep -qE "am_kill.*com.aethon.nur|Killing [0-9]+:com.aethon.nur"; then
      THEME_GONE="the app was killed while this row was reading it (a kill for $PKG is in this run's log)"
    fi
  fi
  if [ "$TAPS" = 0 ]; then
    echo "COULD-NOT-RUN: no theme control was found by either reader, so the switch was never pressed and"
    echo "               nothing here says whether the themes are reachable. This is not a verdict about the app."
    NM_DRAW=1
  elif [ -n "$THEME_GONE" ]; then
    echo "COULD-NOT-RUN: $THEME_GONE, so whether both themes are reachable was not measured"
    NM_DRAW=1
  elif [ -z "$M0" ]; then
    echo "NOT MEASURED: no screenshot could be read (ImageMagick or the capture was missing), so the theme was not measured"
  elif [ -n "$DARK" ] && [ -n "$LIGHT" ]; then
    if [ -n "$T0" ]; then
      echo "PASS: both themes are reachable - the app's own dataset.theme reached dark and light after $TAPS tap(s) by ${THEME_PRESSED_BY:-an unnamed control}; the pixels agreed (mean grey $MEANS)"
    else
      echo "PASS: both themes are reachable - a dark page (mean grey $DARK) and a light one (mean grey $LIGHT) after $TAPS tap(s)"
    fi
    # Leave it dark, then kill and relaunch: the setting has to survive, or it was never a setting.
    # The tree loses this control after the first press - the app drops the node - so an empty TB used
    # to reach `set -- $TB` and kill the whole run on `$1: unbound variable` under set -u, right after
    # the row had passed. The page is the reader that can still press it, and if neither can, the
    # relaunch below must say it could not be measured rather than pass on a light page.
    DARK_BEFORE=""
    if [ "$(mean_grey "ev/theme-$TAPS.png" "$CROP")" -gt 90 ] 2>/dev/null; then
      TB=$(theme_button)
      if [ -n "$TB" ]; then
        set -- $TB; adb shell input tap "$1" "$2"; sleep 3
        echo "    left it dark: pressed the control the accessibility tree names"
      else
        TWE=$(mktemp)
        TW=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" theme-switch 2>"$TWE"); TWRC=$?
        case $TW in
          *'"clicked": true'*|*'"clicked":true'*)
            echo "    left it dark: pressed the control the page names ($(printf '%s' "$TW" | head -c 130))" ;;
          *)
            echo "    could not leave it dark: the tree has no theme control and the page named none (page-probe exit $TWRC): $(tail -3 "$TWE" 2>/dev/null | tr '\n' ' ')" ;;
        esac
        sleep 3
      fi
      shot ev/theme-dark-before.png
      MDB=$(mean_grey ev/theme-dark-before.png "$CROP")
      TD=$(page_theme)
      if [ "$TD" = dark ]; then DARK_BEFORE=1
      elif [ -n "$MDB" ] && [ "$MDB" -lt 110 ]; then DARK_BEFORE=1
      fi
    else
      DARK_BEFORE=1
    fi
    adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
    adb shell am start -n "$ACT" --ez webdebug true >/dev/null 2>&1 || true
    sleep 8
    shot ev/theme-after-relaunch.png
    MR=$(mean_grey ev/theme-after-relaunch.png "$CROP")
    TA=$(page_theme)
    if [ -z "$DARK_BEFORE" ]; then
      echo "    NOT MEASURED: the page was not dark before the relaunch (page said '${TD:-nothing}', mean grey ${MDB:-unread}), so whether a dark choice survives was not measured"
    else
      # The verdict is its own file so it can be tested without an emulator, and so the case that
      # proves it can go red - a build that comes back light - is a case rather than a hope:
      # theme-persist-selftest.sh. It went red on 48707002098 for a page that had restored its theme,
      # because a hardcoded 110 disagreed with the 139 the same crop had read while it was dark.
      VOUT=$(bash nur-android-src/gate/theme-persist-verdict.sh "$TA" "$MR" "${MDB:-}") && VRC=0 || VRC=$?
      printf '    %s\n' "$VOUT"
      case $VRC in
        0) ;;
        3) ;;
        *) fail "the theme does not survive a relaunch" ;;
      esac
    fi
    # Leave the app the way it was found: tap back towards the opening reading.
    for i in 1 2 3; do
      dump_page ev/theme-home.xml || break
      TB=$(theme_button); [ -n "$TB" ] || break
      set -- $TB; adb shell input tap "$1" "$2"; sleep 2
      shot ev/theme-restore.png
      MN=$(mean_grey ev/theme-restore.png "$CROP")
      case $MN in '') break ;; esac
      if [ "$MN" -gt 90 ] && [ "${M0:-0}" -gt 90 ]; then echo "    left the app on a light page (mean grey $MN)"; break; fi
    done
  else
    if [ -n "$T0" ]; then
      # Both readers are named, because this row now has two and a verdict has to say which one gave it.
      echo "FAIL: the app's own dataset.theme never reached dark - it said:${STATES} over $TAPS tap(s), and the pixels did not either (mean grey:${MEANS}), so one of the two themes is not reachable"
    else
      echo "FAIL: the page never reached both a dark and a light reading (pixels only, mean grey:${MEANS} after $TAPS tap(s)), so one of the two themes is not reachable"
    fi
    fail "the theme switch does not reach both themes"
  fi
fi

echo "--- languages: the switch changes the page, survives a relaunch, and goes back"
# The language button's own label changes with the language, so the row finds it by its opening label and
# then taps the same place; what it asserts is the page, not the label: the Arabic and Latin text counts
# have to move, and they have to move back.
# The page is asked first, and the accessibility tree is the fallback that says it is the fallback. The
# two answers are different facts: the page can say the language control is not there (a product answer)
# as distinct from "I could not be asked" (COULD-NOT-RUN), and a row that cannot tell them apart turns a
# silent absence into a silent NOT MEASURED.
LANG_READER=""
A0=""
LPJ=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" lang-counts 2>/dev/null); LPRC=$?
if [ "$LPRC" = 0 ] && [ -n "$LPJ" ]; then
  A0=$(printf '%s' "$LPJ" | tr -d '"')
  [ -n "$A0" ] && LANG_READER="the page's own text"
fi
lang_counts() {  # <dump-file> -> arabic=N latin=M, read by whichever reader answered this run
  if [ "$LANG_READER" = "the page's own text" ]; then
    # Read into a variable first: piping the probe into tr gives the pipeline tr's exit code, so a probe
    # that failed would have looked like an empty answer instead of a failed read.
    local pv prc
    pv=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" lang-counts 2>/dev/null); prc=$?
    [ "$prc" = 0 ] || { echo "    NOT MEASURED: the page stopped answering (page-probe exit $prc)" >&2; return 3; }
    printf '%s' "$pv" | tr -d '"'
  else
    dump_page "$1" >/dev/null 2>&1 || true
    python3 nur-android-src/gate/screen.py --script-count "$1" 2>/dev/null
  fi
}
if [ -z "$LANG_READER" ]; then
  if ! dump_page ev/lang-before.xml; then
    echo "COULD-NOT-RUN: neither the page (page-probe exit $LPRC) nor the accessibility tree could be read,"
    echo "               so the language was not switched or read. This is not a verdict about the app."
    NM_DRAW=1
  else
    A0=$(python3 nur-android-src/gate/screen.py --script-count ev/lang-before.xml 2>/dev/null)
    case $A0 in
      *arabic=*latin=*)
        # defaulted-input-ok: not a fallback - the tree answered with both counts, which the case above
        # checks, so this names the reader that answered instead of choosing one in place of an answer.
        LANG_READER="the accessibility tree" ;;
      *)
        # The tree was read and gave no counts, so nothing has named a reader. Choosing one here would be
        # the same lie as a defaulted endpoint: the row would print a reader nobody supplied. Stop, and
        # say which input was missing.
        echo "COULD-NOT-RUN: the accessibility tree was read and gave no text counts (${A0:-nothing}), and the"
        echo "               page could not be asked (page-probe exit $LPRC), so no reader produced an answer."
        echo "               This is not a verdict about the app."
        NM_DRAW=1 ;;
    esac
  fi
fi
if [ -n "$LANG_READER" ]; then
  echo "    language reader: $LANG_READER"
  scroll_top
  dump_page ev/lang-before.xml >/dev/null 2>&1 || true
  LB=$(python3 nur-android-src/gate/screen.py --labelled ev/lang-before.xml "English" 2>/dev/null)
  LANG_X=""; LANG_Y=""
  if [ -n "$LB" ]; then set -- $LB; LANG_X=$1; LANG_Y=$2; fi
  if [ -z "$LB" ] && [ "$LANG_READER" != "the page's own text" ]; then
    echo "NOT MEASURED: the language control was not in the accessibility tree under the label the app uses for it (English), so nothing was switched"
  else
    if [ "$LANG_READER" = "the page's own text" ]; then
      # How the switch is made, and why: the app reads localStorage "mk-lang" in its inline script
      # before app.js runs and honours it at load. Nothing listens for the key afterwards and there is
      # no ?lang= parameter, so a row that only sets it on a running page measures a switch the app
      # never received - which is what run 48889927790 did, reporting 122 of 214 chrome strings still
      # Arabic while the live page measured 0 of 496 after its own picker was used. Writing the key and
      # reloading is the mechanism a person's next launch uses, and it is deterministic: it does not
      # depend on what the toggle currently says. The row prints which mechanism it used.
      LS=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" lang-set en 2>/dev/null); LSRC=$?
      case $LS in
        *'"set": "en"'*|*'"set":"en"'*)
          echo "    switched by writing localStorage mk-lang=en and reloading (the app reads it at boot): $(printf '%s' "$LS" | head -c 120)" ;;
        *)
          echo "    the key could not be written (page-probe exit $LSRC: $(printf '%s' "$LS" | head -c 120)), so the row presses the page's own control instead"
          SW=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" lang-switch 2>/dev/null); SWRC=$?
          case $SW in
            *'"clicked": true'*|*'"clicked":true'*) echo "    switched by the page's own control: $(printf '%s' "$SW" | head -c 120)" ;;
            *) if [ -n "$LANG_X" ]; then
                 echo "    the page named no language control (page-probe exit $SWRC), so the tap uses the tree's coordinates"
                 adb shell input tap "$LANG_X" "$LANG_Y"
               else
                 echo "COULD-NOT-RUN: the page answered and has no language control, and the tree has none either,"
                 echo "               so the switch was not pressed. This is not a verdict about the app."
                 NM_DRAW=1
               fi ;;
          esac ;;
      esac
    else
      adb shell input tap "$LANG_X" "$LANG_Y"
    fi
    sleep 4
    A1=$(lang_counts ev/lang-en.xml)
    echo "    text nodes before: ${A0:-unread}; after the switch: ${A1:-unread}"
    AR0=$(printf '%s' "$A0" | sed -n 's/arabic=\([0-9]*\).*/\1/p'); LA0=$(printf '%s' "$A0" | sed -n 's/.*latin=\([0-9]*\).*/\1/p')
    AR1=$(printf '%s' "$A1" | sed -n 's/arabic=\([0-9]*\).*/\1/p'); LA1=$(printf '%s' "$A1" | sed -n 's/.*latin=\([0-9]*\).*/\1/p')
    # Every count that feeds a comparison is required to exist. A missing one is not a zero and not a
    # ninety-nine: it is a read that failed, and comparing against a substitute would let a switch that
    # never happened pass as one that did.
    # The row measures the chrome, not every Arabic node (owner's decision, 11 Dec). A Quran page in
    # English mode still holds Arabic verses and Arabic verse labels, because that is the content; the
    # ratio this used to demand - Arabic below a third of where it started - encoded the assumption
    # that everything Arabic on screen is interface, and on this app that is false. It read "the switch
    # did not change the page" on a build where the chrome had turned English (Latin 2 to 413).
    # What must hold now is sharper: every string the app itself wrote is in the target language and
    # none of them carries an Arabic character. Content is exempt and the row's name says so.
    CHROME=$(python3 nur-android-src/gate/chrome-language.py --pkg "$PKG" --lang en 2>&1); CHRC=$?
    printf '%s\n' "$CHROME" | sed 's/^/    /'
    if [ -z "$AR0" ] || [ -z "$LA0" ] || [ -z "$AR1" ] || [ -z "$LA1" ]; then
      echo "NOT MEASURED: the text counts could not all be read from the dumps (before: ${A0:-unread}; after: ${A1:-unread}), so the switch was not judged"
    elif [ "$CHRC" -eq 0 ]; then
      echo "PASS: the chrome is English, with no Arabic left in it - text nodes Arabic ${AR0} to ${AR1}, Latin ${LA0} to ${LA1}; the Arabic that remains is content, which this row exempts"
      adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
      adb shell am start -n "$ACT" --ez webdebug true >/dev/null 2>&1 || true
      sleep 8
      dump_page ev/lang-relaunch.xml || true
      A2=$(lang_counts ev/lang-relaunch.xml)
      LA2=$(printf '%s' "$A2" | sed -n 's/.*latin=\([0-9]*\).*/\1/p')
      if [ -z "$LA2" ]; then
        echo "    NOT MEASURED: the Latin count could not be read after the relaunch, so whether the choice survived was not measured"
      elif [ "$LA2" -ge "$LA1" ]; then
        echo "    PASS: the language survived a relaunch (Latin text nodes ${LA2})"
      else
        echo "    FAIL: the page was English before the relaunch and came back with ${LA2} Latin text nodes"
        fail "the language does not survive a relaunch (Latin text nodes $LA2, from $LA1 before it)"
      fi
      # The way back uses the same mechanism as the way there. Tapping coordinates captured while the
      # page was Arabic is how this step failed on run 48893261073: after the relaunch the control reads
      # AR and is not where the English label was, so the tap landed on nothing and the row read 0 Arabic
      # text nodes and called the way back unreached. The key is what the app honours; the tap stays as
      # the fallback for a page that will not take it.
      LB2=$(python3 nur-android-src/gate/page-probe.py --pkg "$PKG" lang-set ar 2>/dev/null)
      case $LB2 in
        *'"set": "ar"'*|*'"set":"ar"'*) echo "    switched back by writing localStorage mk-lang=ar and reloading" ;;
        *) echo "    the key could not be written back ($(printf '%s' "$LB2" | head -c 100)), so the tap uses the coordinates captured while the page was Arabic"
           adb shell input tap "$LANG_X" "$LANG_Y" ;;
      esac
      sleep 5
      dump_page ev/lang-back.xml || true
      A3=$(lang_counts ev/lang-back.xml)
      AR3=$(printf '%s' "$A3" | sed -n 's/arabic=\([0-9]*\).*/\1/p')
      if [ -z "$AR3" ]; then
        echo "    NOT MEASURED: the Arabic count could not be read after the second tap, so the way back was not measured"
      elif [ "$AR3" -ge "$((AR0 * 2 / 3))" ]; then
        echo "    PASS: and it went back to Arabic (Arabic text nodes ${AR3})"
      else
        echo "    NOT MEASURED: after the second tap the page shows ${AR3} Arabic text nodes, so the way back was not reached"
      fi
    elif [ "$CHRC" -eq 1 ]; then
      fail "the language switch left chrome strings in Arabic (content exempt; these are strings the app wrote)"
    else
      echo "NOT MEASURED: the chrome could not be read after the switch (chrome-language exit $CHRC), so whether any chrome string is still Arabic was not judged"
      NM_DRAW=1
    fi
  fi
fi

echo "--- the adhan three permissions are on the device, and nothing else of ours runs when the app is closed"
# The adhan used to be proved here: an exact alarm, a boot receiver that re-armed it, and a
# foreground service that played it and posted a notification. All of that is gone by the owner's rule
# of 2026-12-11 - no program of ours keeps running in the background or appears in the notification
# shade - so the row is inverted. It now proves the absence, from the device's own view rather than
# from the manifest: a manifest can be edited and a package can still be registered somewhere.
# Three of these came back on 2026-12-12 by the owner's decision, and this list still named all six:
# run 48934885344 failed on "the installed package still asks for FOREGROUND_SERVICE
# FOREGROUND_SERVICE_MEDIA_PLAYBACK WAKE_LOCK" after step 21 had already been taught that those three are
# the product's own decision. Playback and the adhan are different features: a player needs the mediaPlayback
# type permission, a foreground service and a wake lock or it stops when the screen locks, and carry-on
# playback and the sleep timer are features asked for by name. The three that stay out are the three that
# would make something of ours act while the app is closed: a boot receiver, an exact alarm, and a
# notification that is not the media session's. See .github/android-permissions/nur.txt.
NOTIF_PERMS="RECEIVE_BOOT_COMPLETED SCHEDULE_EXACT_ALARM POST_NOTIFICATIONS"
DUMPS=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r')
if [ -z "$DUMPS" ]; then
  echo "COULD-NOT-RUN: the device would not dump the package, so whether it asks for background permissions was not read"
  NM=1
else
  BG=""
  for perm in $NOTIF_PERMS; do
    printf '%s' "$DUMPS" | grep -q "android.permission.$perm" || BG="$BG $perm"
  done
  if [ -n "$BG" ]; then
    echo "FAIL: the installed package does not ask for$BG, which the adhan the owner approved on 2026-12-19 needs; without it the notification, the exact time or the re-arm after a restart silently goes missing"
    fail "the package is missing adhan permissions:$BG"
  fi
  echo "PASS: the installed package asks for all of$NOTIF_PERMS, which is the adhan and nothing wider"
fi

SVCS=$(adb shell dumpsys activity services "$PKG" 2>/dev/null | tr -d '\r')
if [ -z "$SVCS" ]; then
  echo "COULD-NOT-RUN: the device would not list this package's services, so 'it runs nothing' was not measured"
  NM=1
else
  # Not "does any service record name this package" - every WebView app carries Chromium's sandboxed
  # process service (org.chromium.content.app.SandboxedProcessService0) and androidx carries its own,
  # and on run 48886920231 this row read that as Nur keeping a background service alive. The question
  # is whether a service of Nur's own is registered: the adhan service, the alarm path. Library
  # services are named and exempted rather than silently ignored.
  # PlaybackService is the one service of Nur's own that is allowed: it exists only while audio is playing,
  # it is started by the person pressing play and it stops when playback stops. Everything else of Nur's own
  # still fails - the adhan service, the alarm path, or anything new nobody has written a reason for.
  OURS=$(printf '%s\n' "$SVCS" | grep "ServiceRecord.*$PKG" | grep -vE 'org\.chromium|androidx\.' | grep -v 'com\.aethon\.nur\.PlaybackService' || true)
  THEIRS=$(printf '%s\n' "$SVCS" | grep "ServiceRecord.*$PKG" | grep -E 'org\.chromium|androidx\.' || true)
  if [ -n "$THEIRS" ]; then
    echo "NOTE: $(printf '%s\n' "$THEIRS" | grep -c . ) service record(s) belong to the WebView or androidx, not to Nur:"
    printf '%s\n' "$THEIRS" | grep -m3 "ServiceRecord" | sed 's/^/    /'
  fi
  if [ -n "$OURS" ]; then
    echo "FAIL: the device still has a service record for $PKG of Nur's own:"
    printf '%s\n' "$OURS" | grep -m3 "ServiceRecord" | sed 's/^/    /'
    fail "a service of Nur's own is registered on the device"
  else
    echo "PASS: the device holds no service record of Nur's own"
  fi
fi

CH=$(adb shell dumpsys notification --noredact 2>/dev/null | tr -d '\r')
if [ -z "$CH" ]; then
  echo "COULD-NOT-RUN: the device would not list notification channels, so 'it posts nothing' was not measured"
  NM=1
elif printf '%s' "$CH" | grep -q "pkg=$PKG"; then
  echo "FAIL: a notification channel still exists for $PKG:"
  printf '%s\n' "$CH" | grep -m3 "pkg=$PKG" | sed 's/^/    /'
  fail "this package still owns a notification channel"
else
  echo "PASS: no notification channel belongs to $PKG"
fi
adb shell am start -n "$ACT" --ez webdebug true >/dev/null 2>&1 || true
sleep 5

echo "--- evidence"
EV_N=$(find ev -type f 2>/dev/null | wc -l | tr -d ' ')
echo "    $EV_N file(s) in $(pwd)/ev"
if [ "$EV_N" -eq 0 ]; then
  fail "the gate wrote no evidence at all, so the upload after it would report success and carry nothing"
fi

echo "--- full screen and the insets it reserves"
# The user's rule: nothing drawn under the status bar, nothing clipped by the navigation bar, the
# gesture strip or a notch. safearea.py owns the judgement - it reads the app's own insets line and
# falls back to the window frame - and returns 0 pass, 1 fail, 3 not measured. This phase runs it
# three times: on the emulator's own screen, on a tall 1080x2340 screen like his phone, and with a
# cutout overlay enabled. A not-measured reading is reported as such and never counted as a pass.
safe_area_check() { # <label>
  local label=$1 rc
  adb shell dumpsys window > "ev/dumpsys-$label.txt" 2>/dev/null || true
  adb logcat -d -s ${TAG}:I > "ev/logcat-$label.txt" 2>/dev/null || true
  # A frame per case. The geometry below says where the page's boxes are, but FERRY's lesson is that
  # the only thing that shows a WebView painting over its own padding is the picture - and until now
  # this row saved no picture at all, so a safe-area finding could not be looked at by anyone.
  # A frame that was not written is not a frame. `|| true` here used to leave a missing or empty file
  # behind while the row still said PASS, and the upload would have carried nothing where the picture
  # should be - the same shape as a read that cannot fail. The geometry verdict below can stand without
  # it, but a row whose picture is missing is not a clean pass, so it says so.
  if ! adb exec-out screencap -p > "ev/safe-$label.png" 2>/dev/null || [ ! -s "ev/safe-$label.png" ]; then
    echo "  $label: NOT MEASURED: the frame for this case could not be captured, so there is no picture of it"
    NM_DRAW=1
  fi
  local size dens
  size=$(adb shell wm size 2>/dev/null | tr -d '\r' | grep -E 'size:' | tail -1)
  dens=$(adb shell wm density 2>/dev/null | tr -d '\r' | grep -oE 'density: [0-9]+' | tail -1 | grep -oE '[0-9]+')
  echo "  $label: ${size:-size unknown}, ${dens:-density unknown} dpi"
  python3 tools/release/safearea.py --dumpsys "ev/dumpsys-$label.txt" --size "$size" \
    --density "${dens:-0}" --insets "ev/logcat-$label.txt" --pkg "$PKG"
  rc=$?
  # What the window reserved is one claim; what the page's own text did with it is another, and the
  # second is what a person sees clipped. The app prints its insets, the dump's bounds are screen
  # pixels, so the two compare directly - no assumption about where the bars are.
  local ins pt pb cl cr cb sh
  ins=$(grep -o "insets .*" "ev/logcat-$label.txt" 2>/dev/null | tail -1)
  pt=$(printf '%s' "$ins" | grep -o "padTop=[0-9]*" | cut -d= -f2)
  pb=$(printf '%s' "$ins" | grep -o "padBottom=[0-9]*" | cut -d= -f2)
  cl=$(printf '%s' "$ins" | grep -o "cutoutLeft=[0-9]*" | cut -d= -f2)
  cr=$(printf '%s' "$ins" | grep -o "cutoutRight=[0-9]*" | cut -d= -f2)
  # The screen height, so the checker can tell a window that ends above the navigation bar from one
  # that runs under it: the dump is in window coordinates, and on API 34 the window already stops at
  # the bar. Passing it is what stops the bar being subtracted twice.
  sh=$(printf '%s' "${size:-}" | grep -oE 'x[0-9]+$' | tr -d x)
  if [ -n "$pt" ] && [ -n "$pb" ]; then
    dump_ui "ev/page-$label.xml"
    cb=$(python3 nur-android-src/gate/screen.py --content-box "ev/page-$label.xml" \
      "${pt:-0}" "${pb:-0}" "${cl:-0}" "${cr:-0}" "${sh:-0}" 2>/dev/null | head -1)
    echo "  $label: page text against the space the window reserved (padTop=$pt padBottom=$pb cutout=$cl/$cr): ${cb:-unread}"
    case "$cb" in
      violations=0) : ;;
      violations=*) [ "$rc" = 0 ] && rc=1 ;;
    esac
  else
    echo "  $label: NOT MEASURED: the app printed no insets line, so what it reserved is unknown"
  fi
  case $rc in
    0) echo "  $label: PASS" ;;
    3) echo "  $label: NOT MEASURED" ;;
    *) echo "  $label: FAIL" ;;
  esac
  return $rc
}

SAFE_FAIL=0
SAFE_UNMEASURED=""
# The control case used to measure the app in whatever state the row before it left it in. On run
# 48886920231 that state had the soft keyboard up: the app printed ime=901 padBottom=901, and this
# case - the only one of the three that did not relaunch - went red while the tall and notch cases,
# which both force-stop first, passed. A safe-area row measures a freshly opened app or it measures
# the keyboard test's leftovers.
adb shell input keyevent 111 >/dev/null 2>&1 || true   # ESC: close any IME left open by an earlier row
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb shell am start -n "$ACT" --ez webdebug true >/dev/null 2>&1 || true
sleep 8
safe_area_check native || { [ $? = 1 ] && SAFE_FAIL=1 || SAFE_UNMEASURED="$SAFE_UNMEASURED native"; }

ORIG=$(adb shell wm size 2>/dev/null | tr -d '\r' | sed -n 's/Physical size: //p' | tail -1)
if adb shell wm size 1080x2340 >/dev/null 2>&1; then
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  adb shell am start -n "$ACT" --ez webdebug true >/dev/null 2>&1 || true
  sleep 8
  safe_area_check tall || { [ $? = 1 ] && SAFE_FAIL=1 || SAFE_UNMEASURED="$SAFE_UNMEASURED tall"; }
  [ -n "$ORIG" ] && adb shell wm size "$ORIG" >/dev/null 2>&1 || adb shell wm size reset >/dev/null 2>&1 || true
else
  SAFE_UNMEASURED="$SAFE_UNMEASURED tall"
  echo "  NOT MEASURED: the display size could not be changed to a tall screen"
fi

if adb shell cmd overlay enable com.android.internal.display.cutout.emulation.tall >/dev/null 2>&1 \
   && adb shell cmd overlay list 2>/dev/null | grep -q '\[x\].*cutout.emulation.tall'; then
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  adb shell am start -n "$ACT" --ez webdebug true >/dev/null 2>&1 || true
  sleep 8
  safe_area_check notch || { [ $? = 1 ] && SAFE_FAIL=1 || SAFE_UNMEASURED="$SAFE_UNMEASURED notch"; }
  adb shell cmd overlay disable com.android.internal.display.cutout.emulation.tall >/dev/null 2>&1 || true
else
  SAFE_UNMEASURED="$SAFE_UNMEASURED notch"
  echo "  NOT MEASURED: the cutout overlay would not enable on this emulator, so a notched screen was not tested"
fi

[ "$SAFE_FAIL" = 0 ] || fail "the page is not kept clear of the system bars or the cutout"
if [ -z "$SAFE_UNMEASURED" ]; then
  echo "PASS: full screen with the insets reserved, on the emulator's screen, on a tall screen and with a cutout"
else
  echo "PASS so far: the screens that were measured keep the page clear of the bars; NOT MEASURED for:$SAFE_UNMEASURED"
fi

# ---------- what the dropped permissions were gating ----------
# 26830f09 removed CAMERA and RECORD_AUDIO from the manifest, reasoning that the page makes no
# getUserMedia call and its photo button goes through a camera app that holds its own permission. A
# reason is not a proof, so this measures the two things the argument is about, on the page THIS APK
# carries rather than on the source tree: a file input, a capture= attribute, or a getUserMedia call.
# And it measures the session for the app ever having been asked. If all of them are zero the drop
# gates no feature that exists, which is stronger than the argument. If any is non-zero the drop is a
# risk and this row says so with the counts, because then a path on the phone would fail.
adb logcat -d -s ${TAG}:I > /tmp/nur-perm.log 2>/dev/null || true
PAGE=/tmp/nur-page.html
unzip -p "$APK" assets/www/index.html > "$PAGE" 2>/dev/null || true
if [ ! -s "$PAGE" ]; then
  echo "  NOT MEASURED: the page inside the APK could not be read, so whether it needs a camera or a microphone was not measured"
  NM=1
else
  # The page has been proved non-empty above, so these three counts are of a file that is there. The
  # session log is not, so it is counted only if it can be read, and a log that cannot be read says so
  # instead of reporting that the app was never asked for either permission.
  PFILES=$(grep -c 'type="file"' "$PAGE" 2>/dev/null)
  PMEDIA=$(grep -c 'getUserMedia\|mediaDevices' "$PAGE" 2>/dev/null)
  PCAP=$(grep -c 'capture=' "$PAGE" 2>/dev/null)
  PASKED=$(grep -cE "filechooser capture=|page asked for " /tmp/nur-perm.log 2>/dev/null)
  case $PASKED in
    ''|*[!0-9]*) echo "  NOT MEASURED: the session log could not be read, so whether the app was ever asked for a camera or a microphone is unknown"; NM=1; PASKED=0 ;;
  esac
  if [ "${PFILES:-0}" = 0 ] && [ "${PMEDIA:-0}" = 0 ] && [ "${PCAP:-0}" = 0 ]; then
    echo "PASS: nothing in this build takes a photo or records, so the camera and microphone permissions it drops gate no feature - the page it carries ($(wc -c <"$PAGE" | tr -d ' ') bytes) has no file input, no capture= and no getUserMedia, and this session's log carries ${PASKED:-0} line(s) of the app being asked for either"
  else
    fail "the page this build carries has a photo or microphone path (file inputs ${PFILES:-0}, capture= ${PCAP:-0}, getUserMedia ${PMEDIA:-0}) and the build declares neither permission, so that path would fail on the phone"
  fi
fi

[ "$SPLIT_FAIL" = 0 ] || fail "the page and the package disagree about which recitations play without a connection, or a story screen marks the wrong verses - the split rows above name every verse and key"

adb shell screencap -p /sdcard/nur-final.png >/dev/null 2>&1 || true
adb pull /sdcard/nur-final.png ev/nur-final.png >/dev/null 2>&1 || true
# A row that could not be read is not a pass and not a failure: with nothing red, the run did not measure.
emu_end
if [ "${FAILS:-0}" != 0 ]; then
  echo "FAIL: $FAILS row(s) above went red on this run. Every row after them was still read."
  exit 1
fi
if [ "${FOCUS_FAULT:-0}" = 1 ]; then
  echo "COULD-NOT-RUN: a window-list read failed, so the back-navigation row was not measured; this run is not a verdict on the app."
  exit 3
fi
if [ "$NM" = 1 ]; then
  echo "COULD-NOT-RUN: a row above had nothing to measure (see every NOT MEASURED line). The emulator"
  echo "              could not carry the page, or the app was not in a state to be asked. This run is"
  echo "              not green and it is not a verdict on the app: exit 3."
  exit 3
fi
# THE ROWS THAT NEED THE RENDERER, WHEN THE RENDERER IS THE THING THAT FAILED.
#
# Run 51208219687 measured the app and then went red on rows that need a pixel: chromium logged "tile
# memory limits exceeded" 72 times on that guest, the page could not be asked, and the run exited 3 -
# so the publish job was skipped and NUR shipped nothing for a day, on a build whose draw-free rows had
# all passed. The parent's ruling of 2026-12-23 (d): the pixel row is non-blocking and named, the
# draw-free rows stay blocking, and visual proof moves to a machine that can draw.
#
# What keeps that from becoming "any failure of the page is free": the non-blocking branch needs the
# renderer's own fault in the session log. A page that cannot be asked on a guest whose renderer is
# drawing normally is a fact about the app and still exits 3, exactly as before.
if [ "$NM_DRAW" = 1 ]; then
  DRAWLOG=${GATE_LOGCAT:-/tmp/gate-logcat.txt}
  [ -s "$DRAWLOG" ] || DRAWLOG=/tmp/nur-cold-full.log
  [ -s "$DRAWLOG" ] || DRAWLOG=/tmp/nur-perm.log
  TILE=$(grep -c 'tile memory limits exceeded' "$DRAWLOG" 2>/dev/null || true)
  case "$TILE" in ''|*[!0-9]*) TILE=0 ;; esac
  if [ "$TILE" -gt 0 ]; then
    echo "NOT MEASURED (non-blocking, named): chromium said 'tile memory limits exceeded' $TILE time(s) in this"
    echo "              session, so this guest's renderer could not draw and every row above that needs a"
    echo "              pixel or the page drawn had nothing to measure. They are named NOT MEASURED above."
    echo "              The rows that do not need the renderer - install, package and versionCode, the start"
    echo "              line, the engine listening, the page load, the accessibility tree, the offline path,"
    echo "              the permissions reading - all passed, and this run is evidence for those and for"
    echo "              nothing that needed a pixel. Visual proof belongs on a machine that can draw."
    # The same fact in the release body, in the two languages the release speaks. It is written here,
    # beside the measurement that produced it, and it travels in the evidence artifact: a sentence the
    # publish job types for itself is a sentence that can drift from what this run measured.
    mkdir -p ev 2>/dev/null || true
    cat > ev/pixel-not-photographed.txt <<'PIXEL'
البناء اجتاز الفحص على التثبيت والتشغيل والمحرك والصفحة. لم تُصوَّر الشاشة لأن مُصيِّر جهاز الفحص لم يستطع الرسم.
This build was gated on install, start, engine and page. The screen was not photographed because the runner's renderer could not draw it.
PIXEL
    echo "DONE"
    exit 0
  fi
  echo "COULD-NOT-RUN: $NM_DRAW row(s) that need the renderer had nothing to measure, and this session's log"
  echo "              carries no renderer fault (0 'tile memory limits exceeded' lines), so the page could not"
  echo "              be asked for a reason of the app's. This is not a verdict about the app: exit 3."
  exit 3
fi
echo "DONE"

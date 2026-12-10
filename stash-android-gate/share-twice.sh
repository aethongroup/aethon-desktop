#!/usr/bin/env bash
# One process, two shares: does the second share open a sheet, and does the window ever go idle.
#
# Why this exists as its own probe rather than as another gate leg. On 10 Dec the gate (run 48511083908)
# recorded four things in one session: the first share opened a sheet and it closed; the second share's
# intent was delivered ("Starting: Intent { act=android.intent.action.SEND typ=text/plain
# cmp=com.aethon.stash/.MainActivity (has extras) }") and no sheet opened in twelve seconds; the two-stream
# fixture after it opened none either; and every screen dump from the moment the sheet closed was refused
# by uiautomator with "could not get idle state" - thirty seconds at a time, four captures in a row, for
# over two minutes, while the app's own window held the focus. A window that never goes idle and a share
# path that answers once are the same shape of defect, and eighteen minutes of gate per attempt is the
# wrong instrument to tell them apart.
#
# So: launch once, share, close, share again, in the same process, and read the app's own STASH log for
# each "sheet open" line. The second share uses the same file with a different URL string, so a product
# that ignores a repeated URL cannot be mistaken for a share path that broke.
#
# Nothing here publishes anything. Every line is PASS, FAIL, NOT MEASURED or UNREADABLE with the value it
# read, and the last line counts all four.
set -uo pipefail
mkdir -p ev
FAILS=0; UNMEASURED=0; PASSES=0; UNREADABLE=0
fail() { echo "FAIL: $1"; FAILS=$((FAILS+1)); }
unmeasured() { echo "NOT MEASURED: $1"; UNMEASURED=$((UNMEASURED+1)); }
unreadable() { echo "UNREADABLE: $1"; UNREADABLE=$((UNREADABLE+1)); }
pass() { echo "PASS: $1"; PASSES=$((PASSES+1)); }
note() { echo "  $*"; }

# The probe names no target of its own. It used to default PKG, ACT and A_URL to this product's values,
# which meant a run that forgot to say what it was probing silently probed STASH - and A_URL's default
# pointed at a live host, so a forgotten variable became a real download of a real file. What a probe
# measures is the caller's decision, not a value the probe can invent.
: "${PKG:?share-twice.sh needs PKG - the package the share intent must reach}"
: "${ACT:?share-twice.sh needs ACT - the activity a share intent must land on}"
: "${A_URL:?share-twice.sh needs A_URL - the URL the first share sends}"
# The same file, a different URL string: a sheet that opens on this one proves the share path works twice,
# where a repeated identical URL could be refused by the app on purpose and read as a broken share path.
B_URL=${B_URL:-${A_URL}?probe=2}
WINDOW=${WINDOW:-25}   # seconds to wait for a sheet to open

sheets() { adb logcat -d -s STASH:V 2>/dev/null | tr -d '\r' > ev/sheet-log.txt; grep -oE 'sheet (open|back|closed|cancelled outside)' ev/sheet-log.txt || true; }
# grep -c prints its count and exits 1 when nothing matched, so the count is the answer and the exit
# status is not. `n=$(...); echo "${n:-0}"` looked like a guard but could only ever print the count, and
# an empty n would have meant adb printed nothing at all - a different fact, which this would have hidden.
opens() { sheets | grep -c 'sheet open' || true; }
closes() { sheets | grep -cE 'sheet (closed|back)' || true; }
pid_now() { adb shell pidof "$PKG" 2>/dev/null | tr -d '\r' | awk '{print $1}'; }
frames() { adb shell dumpsys gfxinfo "$PKG" 2>/dev/null | tr -d '\r' | sed -n 's/^Total frames rendered: *//p' | head -1; }
focus() { adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 'mCurrentFocus' | sed 's/^ *//'; }

drawing_diagnostic() { # $1 = label. Called after an idle probe failed: say what is drawing, not that it is.
  # "The window kept drawing" is a fact about a counter. The next question is which of the three things
  # that can hold a window busy is doing it: a repeating timer that repaints, an animation that has not
  # finished, or a focused text field whose cursor blinks twice a second. They are told apart by cadence
  # and by removing the candidate, so this prints the cadence and then takes the text field away.
  local label="$1" i prev f d g1 g2 tap_x tap_y drew=0
  prev=$(frames)
  note "frame cadence at $label, one sample a second:"
  for i in 1 2 3 4 5 6; do
    sleep 1; f=$(frames)
    case "${prev}${f}" in
      ''|*[!0-9]*) note "  t=${i}s frames=${f:-unreadable}" ;;
      *) d=$((f - prev)); [ "$d" -gt 0 ] && drew=1
         note "  t=${i}s frames=$f delta=$d" ;;
    esac
    prev=$f
  done
  # A cursor blinks about twice a second; a 500 ms handler repaints twice a second; a running animation
  # repaints every frame. The deltas above separate the first two from the third by their size, and the
  # tap below separates a cursor from a timer.
  note "input method: $(adb shell dumpsys input_method 2>/dev/null | tr -d '\r' | grep -m1 -E 'mServedView|mCurFocusedWindow|mInputShown' | sed 's/^ *//')"
  note "focus at $label: $(focus)"
  adb shell dumpsys activity top 2>/dev/null | tr -d '\r' | grep -iE 'EditText|ScrollView|FrameLayout\{.*focused' | head -8 | sed 's/^ */  view: /'
  # Tap the very corner, inside the window and outside every control: that moves focus off the composer
  # without pressing anything the app reacts to.
  tap_x=6; tap_y=6
  adb shell input tap "$tap_x" "$tap_y" >/dev/null 2>&1
  sleep 1
  g1=$(frames); sleep 6; g2=$(frames)
  case "${g1}${g2}" in
    ''|*[!0-9]*) unreadable "the frame counters after tapping away at $label read '${g1}' and '${g2}', so whether the drawing stopped was not measured" ;;
    *) d=$((g2 - g1))
       note "frames after a tap away from the composer at $label: $g1 then $g2, so $d frames in 6 s"
       # The tap only proves something about focus if the counter was moving before it. On 10 Dec this
       # diagnostic printed "the drawing stopped when the composer lost focus" over six samples that all
       # read delta=0 - the window had already stopped, and the sentence attributed that to the tap. An
       # instrument that names a cause it did not observe is worse than one that says it does not know.
       if [ "$drew" = 0 ]; then
         note "  the counter was already flat for all six samples before the tap, so the tap proves nothing about focus: the drawing had stopped before it"
       elif [ "$d" -le 2 ]; then
         note "  the drawing stopped when the composer lost focus, so the blinking cursor of a focused text field is what was drawing"
       else
         note "  the drawing continued with nothing focused, so it is a timer or an animation, not a cursor"
       fi ;;
  esac
  note "gfxinfo: $(adb shell dumpsys gfxinfo "$PKG" 2>/dev/null | tr -d '\r' | grep -m1 -E 'Total frames rendered' | sed 's/^ *//')"
}

idle_probe() { # $1 = label -> PASS/FAIL about whether the window stops drawing when nothing happens
  # A dump that waits for an idle window never lands on a window that keeps animating, so the question
  # "does it idle" is asked directly. A zero-tolerance count is not that question: the same cold launch
  # measured 1 frame in 6 s on one build and 10 on the next, so a count of frames on its own is a coin.
  # What matters is that the window settles and then stays settled, so the counter is read once a second
  # and the verdict is about the tail: the last three one-second deltas have to be zero. The total is
  # bounded as well, at 30 frames in 6 s - three times the largest launch burst measured across builds
  # (10 frames, 1.0.9-test/11, probe 48550293336) - so a window that only settles after a long burst of
  # drawing still fails. A window that blinks a cursor twice a second never has three quiet seconds in a
  # row, which is the defect this exists to catch, and it caught it at 11 frames in 6 s on 1.0.9-test/10.
  local label="$1" f prev i d total=0 seq='' tail
  prev=$(frames)
  for i in 1 2 3 4 5 6; do
    sleep 1; f=$(frames)
    case "${prev}${f}" in
      ''|*[!0-9]*) unreadable "the frame counters around $label read '${prev}' then '${f}', so whether the window went idle there was not measured"; return ;;
    esac
    d=$((f - prev)); total=$((total + d)); seq="$seq $d"; prev=$f
  done
  tail=$(printf '%s\n' $seq | awk '{a[NR]=$1} END{n=NR; if(n<3){print "short"; exit} print (a[n]==0 && a[n-1]==0 && a[n-2]==0) ? "settled" : "drawing"}')
  # The largest burst this run has produced is carried along and printed in every row, so the ratio
  # between the observed burst and the bound is visible on the row itself: a build that starts launching
  # with 22 frames shows it next to the 30, instead of the bound quietly becoming tight and then failing
  # for a reason that reads like a regression. The bound's own provenance is named in the row as well.
  [ "$total" -gt "${BURST_MAX:-0}" ] && BURST_MAX=$total
  BOUND=30
  PROVENANCE="three times the largest launch burst measured across builds, 10 frames on 1.0.9-test/11"
  note "frames rendered around $label: $prev, so $total frames in 6 s, one-second deltas:$seq ($(focus))"
  if [ "$total" -gt "$BOUND" ]; then
    fail "the window drew $total frames in 6 s at $label, above the $BOUND-frame bound ($PROVENANCE), largest burst this run ${BURST_MAX:-$total}; one-second deltas:$seq"
  elif [ "$tail" = settled ]; then
    pass "the window settled at $label and stayed settled: one-second deltas:$seq, $total frames in 6 s against a $BOUND-frame bound ($PROVENANCE), largest burst this run ${BURST_MAX:-$total}"
  else
    fail "the window kept drawing at $label: one-second deltas:$seq, so the counter never held still for three seconds running, which is why a dump that waits for an idle window never lands; $total frames in 6 s against a $BOUND-frame bound ($PROVENANCE)"
  fi
}

share() { # $1 = url, $2 = label; 0 if a new "sheet open" appeared; leaves the count in SHARE_OPENS
  local url="$1" label="$2" before i
  before=$(opens)
  note "sharing $url ($label); 'sheet open' lines in the app's log before this share: $before"
  adb shell am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT "$url" -n "$PKG/$ACT" 2>&1 | tr -d '\r' > "ev/am-$label.txt"
  note "the activity manager said: $(tr '\n' ' ' < "ev/am-$label.txt")"
  SHARE_OPENS=$before
  i=0
  while [ "$i" -lt "$WINDOW" ]; do
    i=$((i+1)); sleep 1
    if [ "$(opens)" -gt "$before" ]; then SHARE_OPENS=$(opens); note "a sheet opened after ${i} s"; return 0; fi
  done
  SHARE_OPENS=$(opens)
  return 1
}

wait_closed() { # $1 = the close count before the back press; 0 if the app's log says the sheet closed
  local before="$1" i=0
  while [ "$i" -lt 20 ]; do
    i=$((i+1)); sleep 1
    if [ "$(closes)" -gt "$before" ]; then note "the app's log says the sheet closed after ${i} s"; return 0; fi
  done
  return 1
}

echo "== the build under probe"
ls -l stash.apk 2>/dev/null || { unmeasured "there is no stash.apk in the workspace, so nothing was installed or shared"; echo "== summary: $PASSES passed, $FAILS failed, $UNMEASURED not measured, $UNREADABLE unreadable"; exit 2; }
sha256sum stash.apk 2>/dev/null | sed 's/^/  /'
note "install: $(adb install -r stash.apk 2>&1 | tr -d '\r' | tail -1)"

echo "== one process"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb shell am start -W -n "$PKG/$ACT" > ev/start.txt 2>&1
note "launch: $(tr '\n' ' ' < ev/start.txt)"
sleep 4
P1=$(pid_now)
if [ -n "$P1" ]; then pass "the app is running as pid $P1, and every share below goes to that one process"
else unmeasured "no pid for $PKG after the launch, so nothing was shared at a running app"; fi
note "focus after launch: $(focus)"
idle_probe launch
drawing_diagnostic launch

echo "== the first share"
if share "$A_URL" first; then
  pass "the first share opened a sheet in the app's own log ('sheet open' lines: $(opens))"
  FIRST_OK=1
else
  unmeasured "the first share opened no sheet in ${WINDOW} s, so the second share was not asked - a first share that fails is not a finding about the second; the activity manager said [$(tr '\n' ' ' < ev/am-first.txt)]"
  FIRST_OK=0
fi

if [ "$FIRST_OK" = 1 ]; then
  echo "== close it"
  CLOSES_BEFORE=$(closes)
  adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
  if wait_closed "$CLOSES_BEFORE"; then
    pass "the sheet closed and the app's log says so"
  else
    unmeasured "the app's log did not say the sheet closed within 20 s, so whether it closed was not measured"
  fi
  note "focus after the back press: $(focus)"
  idle_probe after-back

  echo "== the second share, in the same process"
  P2=$(pid_now)
  note "pid before the second share: ${P2:-none} (it was ${P1:-none} at launch)"
  if share "$B_URL" second; then
    pass "the second share opened its own sheet in the same process, so the share path answers more than once ('sheet open' lines: $(opens))"
  else
    fail "the second share opened no sheet in ${WINDOW} s in the same process, while the activity manager recorded the intent as started [$(tr '\n' ' ' < ev/am-second.txt)] - the share path answered once and then stopped"
  fi
  P3=$(pid_now)
  if [ -n "${P1}" ] && [ "${P3}" = "${P1}" ]; then
    note "the process is still $P1 after both shares, so both went to one process"
  else
    note "the pid was ${P1:-none} at launch, ${P2:-none} before the second share and ${P3:-none} after it"
    if [ -n "${P1}${P3}" ] && [ "${P1}" != "${P3}" ]; then
      unmeasured "the app's pid changed between the shares (${P1} to ${P3}), so 'once per process' was not the thing measured here"
    fi
  fi
  idle_probe after-second-share
fi

echo "== the app's own sheet log"
grep -E 'sheet ' ev/sheet-log.txt 2>/dev/null | sed 's/^/  /' | tail -20 || note "the app's log carried no sheet lines at all"

echo "== summary: $PASSES passed, $FAILS failed, $UNMEASURED not measured, $UNREADABLE unreadable"
if [ "$UNREADABLE" -gt 0 ]; then exit 3; fi
if [ "$FAILS" -gt 0 ]; then exit 1; fi
if [ "$UNMEASURED" -gt 0 ]; then exit 2; fi
exit 0

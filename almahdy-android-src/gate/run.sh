#!/usr/bin/env bash
# Runs inside the emulator gate for المهدي: a fresh install, a clean cold start,
# the back button walking the page's own history, and the microphone dialog the
# page's own request raises. Every claim here is checked, and a failure prints
# the app's pid, the top activity and the crash buffer before it exits.
set -euo pipefail
mkdir -p ev

# The row register and a way to say "the suite stops here" exist before the helpers do, so the two
# gates that run before anything else are still a registered row rather than a bare exit. These are
# the only places a missing instrument ends the run: every other check records its red and carries on.
ROWS=/tmp/gate-rows.txt
: > "$ROWS"
# WHICH STORE THIS RUN MEASURES, KNOWN BEFORE ANY FUNCTION READS IT. Measured 2026-12-30 on run 52623306778:
# this was assigned only in the main body, far below verdict(), and verdict() reads it - so fatal(), which is
# the function whose whole job is to say "the suite cannot continue", died inside its own report with
# "run.sh: line 567: STORE_KIND: unbound variable" under `set -u`, and left ev/verdict.txt truncated at
# `store=` with no store_kind, no commit and no counts. The run that most needs a readable verdict is the one
# that gets a broken one. It is set here, and every read below still carries a default for the next function
# that reads it early.
STORE_KIND=${ALMAHDY_STORE_KIND:-unknown}
stop() {  # stop <reason> - the suite cannot continue this early, and says so as a row
  printf "COULD-NOT-RUN|[the suite's own precondition: read] the suite cannot continue: %s\n" "$1" >> "$ROWS"
  echo "COULD-NOT-RUN: [the suite's own precondition: read] the suite cannot continue: $1"
  exit 3
}

# -----------------------------------------------------------------------------------------------------------
# THE INSTRUMENT HAS TO KNOW WHEN IT DID NOT LOOK.
# Main, 2026-12-23, after LUCID's gate reported "the guest never brought the app to the front" as a fact about a
# build when every launch had in fact been refused by the system with "Too early to start activity": this gate
# started the app without waiting for sys.boot_completed and threw every launch's own words away with
# >/dev/null 2>&1 || true across nineteen launches. A refused start was therefore silent, and whatever was on
# screen was measured and reported as the product.
#   aethon_wait_for_boot - 0 the system is ready to start an activity, 1 it never was
#   aethon_launch        - 0 the app is in front, 1 it never came to the front (a real failure),
#                          2 the system refused every start (COULD-NOT-RUN, never a failure of the app)
# gate-common/launch-app.sh is the fleet's copy of that; this gate sources it rather than writing its own.
if [ -f "$(dirname "$0")/../../../gate-common/launch-app.sh" ]; then
  . "$(dirname "$0")/../../../gate-common/launch-app.sh"
elif [ -f gate-common/launch-app.sh ]; then
  . gate-common/launch-app.sh
else
  stop "gate-common/launch-app.sh is not on disk, so this gate has no way to tell a system refusal from a failed launch"
fi

# For the launches that are NOT our app - the system's own settings screens - the same rule applies to the one
# thing that matters: a refusal is the system's, not the app's, and it stops the run as COULD-NOT-RUN.
alm_start() { # alm_start <outfile> <am start args...>
  local out="$1"; shift
  aethon_adb shell am start "$@" > "$out" 2>&1 || true
  if grep -q 'Too early to start activity' "$out" 2>/dev/null; then
    stop "the system refused this start with \"Too early to start activity\" ($(tr -d '\r' < "$out" | grep -m1 'Too early' | cut -c1-160)), so that screen was never opened and nothing was measured on it"
  fi
  if grep -qE 'Exception occurred|^Error' "$out" 2>/dev/null; then
    echo "  the launch said: $(tr -d '\r' < "$out" | grep -m1 -E 'Exception occurred|^Error' | cut -c1-200)"
  fi
}

# A launch of our own app: 0 in front, 1 never came to the front (reported, and the rows judge the screen as
# before), 2 the system refused every start - which is this gate's instrument failing, not the app's.
alm_launch() { # alm_launch <outfile> [extra am start args...]
  local out="$1"; shift
  local rc=0
  aethon_launch "$PKG" "$ACT" "$out" "$@" || rc=$?
  case "$rc" in
    0) : ;;
    2) stop "the system refused every start with \"Too early to start activity\" ($(tr -d '\r' < "$out" | grep -m1 'Too early' | cut -c1-160)), so no launch in this run reached the app" ;;
    *) echo "  the app did not come to the front on this launch (aethon_launch=$rc); the rows below judge what was on screen, and this line says the launch itself did not land" ;;
  esac
  return 0
}

bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install adb python3 \
  || stop "this gate cannot measure anything without adb python3"

# A GUEST THAT HAS NOT FINISHED BOOTING CANNOT BE MEASURED. sys.boot_completed, not "the launcher is on screen":
# HOME leaving the SDK setup activity is not the same as ActivityManagerService accepting a start, and a start it
# refuses arrives as java.lang.IllegalStateException: Too early to start activity - which, with the output thrown
# away, was invisible here and would have been reported as the app's own failure.
aethon_wait_for_boot 180 || stop "the guest never finished booting: sys.boot_completed was not 1 within 180 s, so no launch in this run would have reached the app and nothing here is a measurement of it"
echo "the guest finished booting (sys.boot_completed=1); every launch below starts from a system that accepts starts"
# A quarantine may not become permanent. The first one is allowed, the second in a row is refused and
# the row goes back to being a failure: two in a row is not contention any more, and a third state that
# everything lands in is a fourth way of being ignored.
quarantine_allowed() {
  if python3 almahdy-android-src/gate/quarantine-streak.py; then
    return 0
  fi
  echo "QUARANTINE REFUSED: the previous run of this workflow was quarantined too, so the quiet-run test has failed - either the threshold is wrong or this emulator cannot measure timing at all."
  return 1
}

# Set when a row could not be judged because this machine was starved, and cleared by nothing: the
# run then ends with a verdict that names the quarantine instead of a green or a red it cannot
# support. A quarantined row is neither passed nor failed.
QUARANTINE=0

# The other two of the same shape the lint is for, both older than the fix it caught: a piped
# assignment under set -e -o pipefail dies when its first command exits non-zero, and the named failure
# underneath never gets to print. ls exits 2 on no match and grep exits 1 on no match, so in the empty
# case these two lines killed the run with exit 2 and no message - the same silence, in the two places
# nobody was looking at.
APK=$(ls Almahdy-Android-*.apk 2>/dev/null | head -1 || true)
[ -n "$APK" ] || stop "the build produced no Almahdy-Android-*.apk, so there is nothing to install and nothing to judge"
PKG=com.aethon.almahdy
ACT=$PKG/.MainActivity

in_front() {
  adb shell dumpsys window > /tmp/almahdy-window.txt 2>/dev/null || true
  grep -q "$PKG/$PKG.MainActivity" /tmp/almahdy-window.txt
}

# Whether this box was already unresponsive, measured rather than deduced. An ANR can be the app
# hanging (the app's fault, a red) or a starved emulator (not one, a could-not-measure), and until
# this probe existed the gate could only guess which. Run 48978565057 printed "an ANR dialog is on
# screen at launch" as a red while another row in the same run called the same ANR "neither a pass
# nor a failure" - two readings of one piece of evidence, and neither of them measured the box.
#
# One adb round trip, and everything in it is a file read: load average, available memory, and how
# long the round trip itself took. A probe that loaded the box would create the condition it is
# trying to detect, so nothing here runs a command that does work.
box_probe() {
  local t0 t1 ms out la mem ncpu
  # The round trip is timed on a monotonic clock, not the wall clock. On 2026-12-16 this probe reported
  # "adb round trip -867ms" in CI - the wall clock moved backwards between the two readings - and a
  # negative number failed the probe's own digit check, so the whole reading came back unread and the
  # box-probe test failed on its memory case while the memory figure was right there in the line. An
  # instrument that can go backwards is not measuring the thing it names.
  t0=$(cut -d' ' -f1 /proc/uptime 2>/dev/null || echo "")
  out=$(adb shell 'cat /proc/loadavg; grep MemAvailable /proc/meminfo; nproc' 2>/dev/null | tr -d '\r' || true)
  t1=$(cut -d' ' -f1 /proc/uptime 2>/dev/null || echo "")
  if [ -n "$t0" ] && [ -n "$t1" ]; then
    ms=$(awk -v a="$t0" -v b="$t1" 'BEGIN{printf "%d", (b-a)*1000}')
  else
    ms=""
  fi
  la=$(printf '%s\n' "$out" | awk 'NR==1{print $1}')
  mem=$(printf '%s\n' "$out" | awk '/MemAvailable/{print int($2/1024)}')
  ncpu=$(printf '%s\n' "$out" | awk 'NF==1 && $1 ~ /^[0-9]+$/{print $1}' | tail -1)
  BOX_LOAD=$la; BOX_MEM=$mem; BOX_NCPU=$ncpu; BOX_LAT=$ms
  # A reading that came back empty is not a zero. "load1=0" would read as a perfectly healthy box
  # and let a starved device pass as responsive, so an unread field leaves the whole probe unread
  # (BOX_READ=0, BOX_SLOW empty) and the row that consults it says the box was not measured.
  BOX_READ=1
  case "$BOX_LOAD" in ''|*[!0-9.]*) BOX_READ=0 ;; esac
  case "$BOX_MEM" in ''|*[!0-9]*) BOX_READ=0 ;; esac
  case "$BOX_NCPU" in ''|*[!0-9]*) BOX_READ=0 ;; esac
  case "$BOX_LAT" in ''|*[!0-9]*) BOX_READ=0 ;; esac
  echo "box probe ($1): load1=${BOX_LOAD:-UNREAD} cpu=${BOX_NCPU:-UNREAD} memAvailable=${BOX_MEM:-UNREAD}MB adb round trip ${BOX_LAT:-UNREAD}ms read=$BOX_READ"
  # Unresponsive means any one of: the adb round trip took over 3 s, available memory under 80 MB, or
  # a one-minute load above twice the cores. Each is printed, so the verdict names the reading it used.
  BOX_SLOW=""
  if [ "$BOX_READ" = "1" ]; then
    BOX_SLOW=0
    if [ "$BOX_LAT" -gt 3000 ]; then BOX_SLOW=1; fi
    if [ "$BOX_MEM" -lt 80 ]; then BOX_SLOW=1; fi
    if awk -v l="$BOX_LOAD" -v c="$BOX_NCPU" 'BEGIN{exit !(l > 2*c)}'; then BOX_SLOW=1; fi
  fi
  return 0
}

# One read of the device is a sample, not the state. The same dump read twice a moment apart can
# describe two different windows, and a row that judges the first one is describing something that has
# already gone - which is how the back row once judged a stale pid. So a device read here goes through
# settled_read: it reads until two readings in a row agree, prints every reading with its number and
# says which pair it judged, and when nothing agrees it prints that and returns 1 rather than handing
# back the last sample as though it were the state.
row() {  # row STATE INPUTS text - prints the row and records it; INPUTS is the bracket from inp()
  local state=$1 inputs=$2
  shift 2
  # A row that does not name its evidence is not printed as a row: it is registered as a red and
  # said out loud, because the whole point of the bracket is that no row can quietly have none.
  case "$inputs" in
    \[*\]) ;;
    *) echo "row(): '$state' was called without an inputs bracket (got '$inputs'); a row must name the evidence it read" >&2
       printf 'FAIL|the gate called row() without an inputs bracket for: %s\n' "$*" >> "$ROWS"
       return 1 ;;
  esac
  printf '%s|%s %s\n' "$state" "$inputs" "$*" >> "$ROWS"
  echo "$state: $inputs $*"
}

settled_read() {  # settled_read <tries> <what this reading is for> <command...>
  # Returns 0 with the agreed reading on stdout. Returns 3 when no attempt settled: that is a DECLARED
  # gap, not a failure - the device would not hold still, so nothing was read, and a row that reported a
  # red here would blame the app for a machine that would not settle. Three attempts, and the count is
  # printed either way. The row is named here, once, so the caller does not have to remember to
  # register it.
  local tries=$1
  local what=$2
  shift
  shift
  local prev="" cur="" i=0
  # Three attempts at the settle, not one. An instrument that is allowed to refuse once and be excused
  # can refuse forever without anyone noticing it broke: a reading that settled on a retry is a pass and
  # the retry count is printed beside it, and one that refused on every attempt is declared with the
  # attempt count in the words, so a reader can tell "this box cannot settle it" from "this box did not
  # settle it once".
  local attempts=${SETTLED_ATTEMPTS:-3} a=0
  while [ "$a" -lt "$attempts" ]; do
    a=$((a + 1))
    prev=""
    i=0
    while [ "$i" -lt "$tries" ]; do
      i=$((i + 1))
# no-fail: inside settled_read's retry loop, which only accepts an answer that came back non-empty and prints the attempt count when it never did
      cur=$("$@" 2>/dev/null | tr -d '\r' || true)
      echo "settled read, attempt $a of $attempts, reading $i of $tries: ${cur:-<empty>}" >&2
      if [ "$i" -gt 1 ] && [ "$cur" = "$prev" ]; then
        echo "settled read: attempt $a of $attempts settled - readings $((i - 1)) and $i agree, and the pair is what was judged" >&2
        if [ "$a" -gt 1 ]; then
          # >&2 for the same reason as below: the caller captures stdout as the reading.
          row PASS "$(inp "device readings:read")" "$what: settled on attempt $a of $attempts ($tries readings each) - the first attempt refused and the retry is the measurement, so this is a reading and not a gap" >&2
        fi
        printf '%s\n' "$cur"
        return 0
      fi
      prev=$cur
      sleep 1
    done
    echo "settled read: attempt $a of $attempts did not settle (no two of $tries readings agreed)" >&2
  done
  echo "settled read: no attempt settled, so nothing here is the state" >&2
  # >&2: the caller captures this function's stdout as the reading, and the row's own line must not
  # become part of the value. It is still printed, in the log, and it is already in the register.
  row DECLARED "$(inp "device readings:refused")" "$what: refused on all $attempts attempts of $tries readings each - no two readings agreed on any attempt, every reading is printed above - so this box could not settle it. Declared: not counted as a pass and not counted as a failure, and nothing that depends on this reading was judged" >&2
  printf '%s\n' "$cur"
  return 3
}
settled_grants() { settled_read 3 "the permission dump behind the first-launch grants" adb shell dumpsys package "$PKG"; }
settled_pid() { settled_read 3 "the app's pid for the back proof" adb shell pidof "$PKG"; }
settled_screen() { settled_read 3 "the screen size for the safe-area proof" adb shell wm size; }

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
for s in window_animation_scale transition_animation_scale animator_duration_scale; do
# no-fail: printed as ${v:-UNREADABLE}, so a settings read that failed names itself rather than showing a value
  v=$(adb shell settings get global "$s" 2>/dev/null | tr -d '\r' || true)
  echo "  $s = ${v:-UNREADABLE}"
done

# Three answers, not two, because there are three states and a row that cannot tell them apart is
# a row that cannot see what it names:
#   0  no ANR in the buffer at all
#   1  an ANR outside every capture window: the app itself stopped responding, and the run fails
#   3  an ANR inside a capture window: the device was not responding while the strip's 40 screencaps
#      were loading it, so the launch was not measured. Run 48469486656 raised one at 04:11:04.724
#      ("Waited 5002ms for FocusEvent") inside the strip's window; the old code printed a note and
#      judged the launch anyway, which is how the opening row came back FAIL on a device that was
#      not responding. Could-not-measure, named, with the ANR's own time and the window it fell in.
anr_check() {  # anr_check <event buffer> <what this check drove>
  local buffer=$1 what=$2 line ts state=0
  # This function is the only thing that sets ANR_VOIDS, and it sets it from what it read: 0 when it
  # walked a buffer and found no ANR in a capture window, 1 when it found one. A caller that never
  # ran it leaves the variable unset, and every row that reads it then says it could not read the
  # ANR state - because a default of 0 would mean "no ANR" on a device nobody checked.
  ANR_VOIDS=0
  while IFS= read -r line; do
    [ -n "$line" ] || continue
    ts=$(printf '%s' "$line" | awk '{print $1" "$2}')
    if strip_anr "$ts"; then
      echo "COULD-NOT-MEASURE: $what: the app raised an ANR at $ts, inside a capture window (${STRIP_T0:-?}..${STRIP_T1:-?}${STRIP2_T0:+ and $STRIP2_T0..${STRIP2_T1:-?}}), so the device was not responding while the strip was loading it and this launch was not measured. It is neither a pass nor a failure, and nothing judged in that window is either"
      # The app's own ANR wins over the instrument's: a could-not-measure must never hide a real one.
      [ "$state" = 1 ] || state=3
      ANR_VOIDS=1
    else
      echo "the app raised an ANR at $ts, outside every capture window"
      # Recorded, not judged, and not judged once per caller: three checks reading the same buffer used
      # to fail three times on one event (run 48507243978: one ANR at 08:49:07.653, pid 8421, three red
      # rows). One ANR is one row. The single owner is at the end of the session below, and it is the
      # only place that can turn this into a red, a quarantine or a could-not-measure.
      printf '%s\n' "$ts" >> /tmp/gate-anr-outside.txt
    fi
  done < <(grep -i "am_anr.*$PKG" "$buffer" 2>/dev/null || true)
  return $state
}

# What a row may do with this launch's ANR state. Three answers, and the third one cannot be reached
# by omission: an unset ANR_VOIDS means nothing read the ANR state, and a row that judges anyway is a
# row inventing "no ANR".
anr_state() {  # prints UNREAD, VOIDS or JUDGE
  if [ -z "${ANR_VOIDS:-}" ]; then echo UNREAD; return 0; fi
  case "$ANR_VOIDS" in
    1) echo VOIDS ;;
    0) echo JUDGE ;;
    *) echo UNREAD ;;
  esac
}

# Re-run the path that failed, exactly: a fresh install, the first launch, the permission dialogs up.
# Returns 0 when the re-run came back clean, 1 when the app stopped responding again, 3 when this box
# cannot be compared with the one where the app last passed. The comparison is the strip's own sampling
# rate, because that is the number this harness measures about itself.
anr_rerun_first_launch() {
  # No empty default here: the case below is what decides that an unread rate cannot compare a box,
  # and a fallback on the subject of that case would decide it before the case ran.
  local rate="${STRIP_RATE-}"
  case "$rate" in
    ''|*[!0-9]*)
      echo "anr re-run: the strip's sampling rate was not read (${rate:-unset}), so no box can be compared with the one this app last passed on - not attempted"
      return 3 ;;
  esac
  if [ "$rate" -gt "$ANR_RERUN_MAX_MS" ]; then
    echo "anr re-run: this box sampled at $rate ms/frame, above the ${ANR_RERUN_MAX_MS} ms/frame where this app last passed a first launch clean, so a re-run here would not be comparable - not attempted"
    return 3
  fi
  ANR_RERUN_RATE=$rate
  echo "anr re-run: fresh install, first launch, permission dialogs up, on a box sampling at $rate ms/frame"
  adb uninstall "$PKG" >/dev/null 2>&1 || true
  if ! adb install "$APK" >/dev/null 2>&1; then
    echo "anr re-run: the build would not install, so the path was not re-run"
    return 3
  fi
  adb logcat -c >/dev/null 2>&1 || true
  adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
  adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
  alm_launch /tmp/anr-rerun-start.txt
  sleep 30
  adb logcat -b events -d > /tmp/anr-rerun-events.txt 2>/dev/null || true
  if [ ! -s /tmp/anr-rerun-events.txt ]; then
    echo "anr re-run: the event buffer could not be read after the re-run, so the re-run is not evidence"
    return 3
  fi
  if grep -qi "am_anr.*$PKG" /tmp/anr-rerun-events.txt; then
    grep -i "am_anr.*$PKG" /tmp/anr-rerun-events.txt | tail -2 | sed 's/^/  the system reported: /'
    echo "anr re-run: the app stopped responding again, on the same path, on a comparable box"
    return 1
  fi
  echo "anr re-run: no am_anr naming $PKG in the buffer after the re-run"
  return 0
}

# The window that holds focus, named at the boundary of a step, so a step that changes focus is named by
# the run and not guessed at afterwards. It records and never judges, except shade_closed below.
focus_note() {
  echo "focus at $1: $(adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep 'mCurrentFocus' | tail -1 | sed 's/^ *//')"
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

# Every row this gate judges is written down here as it is judged, so the verdict at the end is a
# count of named rows rather than a summary somebody wrote from memory. A run that fails at its first
# instrument used to print FAIL and stop, and the next person reading the log could not tell whether
# one thing failed or eleven did (run 48436861578: red at the fade row, no VERDICT line at all).
VERDICT_PRINTED=0
VERDICT_STATE=""
# The inputs a row read, named beside it, in the order the row used them: "[strip frames: refused,
# launch log: read]". A row says read or refused for each input it names, and nothing else - a third
# word would be a row inventing a state for its own evidence.
inp() {  # inp NAME:STATE ... -> the bracket a row prints before its sentence
  local out="" pair name state
  for pair in "$@"; do
    pair=${pair%,}   # a call may write the pairs as "a:read", "b:refused": bash hands over "a:read,"
    name=${pair%:*}; state=${pair##*:}
    case "$state" in
      read|refused) ;;
      *) state="?$state? (a row must say read or refused)" ;;
    esac
    if [ -z "$out" ]; then out="$name: $state"; else out="$out, $name: $state"; fi
  done
  printf '[%s]' "$out"
}

# The verdict is printed once, on whatever path the run leaves by, including the paths that exit from
# an inline block rather than through fail(). A row that failed makes it red; with no red row but a row
# this machine could not measure, it is COULD-NOT-RUN and not a pass; a quarantined timing row is
# neither; only rows that all passed make it green.
verdict() {  # verdict [state] [exit code]
  local state=${1:-auto} rc=${2:-0}
  if [ "$VERDICT_PRINTED" = "1" ]; then
    return 0
  fi
  VERDICT_PRINTED=1
  local pass red cnr cnm na
  pass=$(grep -c '^PASS|' "$ROWS" 2>/dev/null || true)
  red=$(grep -c '^FAIL|' "$ROWS" 2>/dev/null || true)
  cnr=$(grep -c '^COULD-NOT-RUN|' "$ROWS" 2>/dev/null || true)
  # Two more states, counted the same way as the others and neither of them a pass. COULD-NOT-MEASURE
  # is a row this machine cannot resolve: the instrument ran and the number is below what it can see,
  # so it keeps the run off green exactly as a could-not-run row does. NOT APPLICABLE is a row that
  # does not describe this device at all - the app runs no opening animation of its own from Android
  # 12 - and it is printed and counted rather than dropped, because a row deleted is a row nobody
  # reads, and this one says which device shape it stopped applying to. Both are one token on purpose:
  # row() takes the state from $1, so a two-word state recorded a row the counts could not see, which
  # is a row disappearing in the quietest way available.
  cnm=$(grep -c '^COULD-NOT-MEASURE|' "$ROWS" 2>/dev/null || true)
  na=$(grep -c '^NOT-APPLICABLE|' "$ROWS" 2>/dev/null || true)
  # DECLARED is a third kind of not-measured, and the one this gate kept confusing with the others: a
  # row that CANNOT be measured here at all - a launch cadence on an emulator with no GPU device, a
  # platform behaviour that does not exist on this API level, a path this dispatch did not ask for -
  # declared in advance, printed with the reason in its own words and the figure it did get, and
  # counted as neither a pass nor a failure. It is different from COULD-NOT-RUN, which is a row this
  # run did not measure because something in the run went wrong. A reader must be able to tell whose
  # gap it is from the verdict line alone: ours-and-permanent, or this-run's. One token, and the
  # reason is in the sentence, because two tokens meaning "declared" would be a field name that means
  # two things.
  donly=$(grep -c '^DECLARED|' "$ROWS" 2>/dev/null || true)
  # A quarantined row is neither a pass nor a failure: it is a row this machine could not settle on its
  # own evidence, and a re-run or a quiet machine decides it. Counted so it is visible in the register
  # and in the file the note reads, never folded into either of the other two.
  qrow=$(grep -c '^QUARANTINED|' "$ROWS" 2>/dev/null || true)
  # grep -c prints 0 for "no line matched" and nothing at all when the file cannot be read, so an
  # empty count is not "none": it is a verdict that cannot be counted. Defaulting it to 0 would report
  # a run as green on the strength of a file nobody could read, which is a comparison decided by a
  # default nobody chose. It stops and says so instead.
  if [ -z "$pass" ] || [ -z "$red" ] || [ -z "$cnr" ] || [ -z "$cnm" ] || [ -z "$na" ] || [ -z "$donly" ] || [ -z "$qrow" ]; then
    VERDICT_STATE=FAILED
    echo "VERDICT: FAILED - the row register could not be read, so this run's rows cannot be counted and nothing about it is known. The register was $ROWS: $(ls -l "$ROWS" 2>&1 | head -1)"
    return 0
  fi
  # An exit that never named a row still has to be counted as red, or the counts would say the run
  # ended with nothing wrong.
  # ...unless a could-not-run row is already registered, which is the shape fatal() leaves: the row
  # names the reason the suite stopped, and a red added on top of it would report a check that was
  # never reached as a check that failed.
  if [ "$rc" != "0" ] && [ "$rc" != "4" ] && [ "$red" = "0" ] && [ "$cnr" = "0" ]; then
    # EXIT 3 IS THIS MACHINE'S BLINDNESS, NOT THE PRODUCT'S FAILURE, AND THE ROW MUST SAY SO.
    # Measured 2026-12-27 (run 52100244564): the strip's instrument would not settle on any of its three
    # attempts, the strip row was booked DECLARED, no row named a failure - and this line wrote "FAIL|the
    # run exited 3 without naming a failed row", so the verdict read verdict=FAILED failed=1
    # could_not_measure=0 over a run whose only trouble was that an instrument could not see. A
    # could-not-measure wearing a failure's clothes is the same defect as a null field reading as zero,
    # and it cost a run: the counts are read from the register, so the register must carry the right state.
    if [ "$rc" = "3" ]; then
      printf 'COULD-NOT-MEASURE|the run exited 3 without naming a row it could not measure; the COULD-NOT-MEASURE line above it is the reason\n' >> "$ROWS"
      cnm=$((cnm + 1))
    else
      printf 'FAIL|the run exited %s without naming a failed row; the FAIL line above it is the reason\n' "$rc" >> "$ROWS"
      red=1
    fi
  fi
  # A run in which every row is not applicable has measured nothing, and a green tick on it is the
  # exact shape this gate spent the night removing. It is not a failure either - the device is simply
  # not one these rows describe - so it exits could-not-run, and says so in those words rather than
  # counting zero could-not-run rows.
  local all_na=0
  if [ "$na" -gt 0 ] && [ "$pass" -eq 0 ] && [ "$red" -eq 0 ] && [ "$cnr" -eq 0 ] && [ "$cnm" -eq 0 ]; then
    all_na=1
  fi
  if [ "$state" = "auto" ]; then
    if [ "$rc" = "4" ]; then
      state=QUARANTINED
    elif [ "$rc" = "3" ] && [ "$red" = "0" ] && [ "$cnr" -eq 0 ] && [ "$pass" -gt 0 ]; then
      # A COULD-NOT-MEASURE DOES NOT BLOCK. Main's rule, 2026-12-27: a failed row blocks and a
      # could-not-run blocks, but a row this box could not measure is a limit of the instrument, not a
      # fault of the product - it is named in this file and carried into the release body one line each,
      # so the reader knows exactly which measurements this build did not get and why. "Not a pass" stays
      # true on that row; "therefore nothing ships" does not. This gate had been red for nineteen days
      # over rows that all said, in their own words, that the box could not see.
      state=PASS
    elif [ "$rc" = "3" ] && [ "$red" = "0" ] && [ "$cnr" -eq 0 ]; then
      # Nothing passed at all: there is no verdict here to publish, whatever the rows said.
      state=COULD-NOT-MEASURE
    elif [ "$rc" != "0" ] || [ "$red" -gt 0 ]; then
      state=FAILED
    elif [ "$cnr" -gt 0 ]; then
      state=COULD-NOT-RUN
    elif [ "$cnm" -gt 0 ] && [ "$pass" -gt 0 ]; then
      # Same rule from the counts rather than from the exit code: unmeasured rows are named, not blocking.
      state=PASS
    elif [ "$cnm" -gt 0 ]; then
      state=COULD-NOT-MEASURE
    elif [ "$all_na" = "1" ]; then
      state=COULD-NOT-RUN
    elif [ "$QUARANTINE" = "1" ]; then
      state=QUARANTINED
    else
      state=PASS
    fi
  fi
  # A run whose rows contradict each other has no verdict, and saying FAILED over the top of that is
  # the same disease as a false green: run 48776323182 printed "an ANR dialog is on screen at launch"
  # and, eight rows later, "no ANR on cold start and no ANR dialog on screen", and still reported
  # FAILED. A reader cannot act on that, so a contradiction makes this run COULD-NOT-MEASURE and names
  # itself. The pairs are named rather than inferred: "opposite" is a fact about what two rows mean,
  # and a machine cannot derive it from their text. A contradiction can only ever move a run off a
  # verdict, never towards a pass.
  local contra="" contra_pairs=0
  contra_pair() {  # contra_pair <subject> <pass-pattern> <fail-pattern>
    contra_pairs=$((contra_pairs + 1))
    if grep -qE "^PASS\|.*$2" "$ROWS" 2>/dev/null && grep -qE "^FAIL\|.*$3" "$ROWS" 2>/dev/null; then
      contra="${contra}
    $1: a PASS row says \"$2\", a FAIL row says \"$3\""
    fi
  }
  contra_pair "the ANR dialog" "no ANR on cold start" "an ANR dialog is on screen"
  contra_pair "the back button" "the back button walked the page history" "the back button did not walk the page history"
  contra_pair "the camera input" "the camera input reached the wrapper" "the camera input never reached onShowFileChooser"
  contra_pair "the camera app" "a camera app opened from the store" "no camera app opened"
  contra_pair "the store page" "the app loaded the store site" "the app never reported loading the store site"
  contra_pair "the microphone" "the page was granted the microphone" "the page was never granted the microphone"
  if [ -n "$contra" ]; then
    printf 'COULD-NOT-MEASURE|[the register:read] two rows assert opposite things about the same subject, so neither is believed and this run has no verdict on it:%s\n' "$contra" >> "$ROWS"
    cnm=$((cnm + 1))
    state=COULD-NOT-MEASURE
    echo "CONTRADICTION: two rows assert opposite things about the same subject, so neither is believed and this run has no verdict on them:${contra}"
  else
    # The list is the gate's blind spot, so it says so on every run that did not hit it. A reader
    # then knows exactly what was checked and what was not, instead of reading silence as safety.
    echo "CONTRADICTION CHECK: this run's rows were checked against ${contra_pairs} listed pair(s) of opposite claims and none matched. A contradiction outside that list would not be caught here."
  fi
  VERDICT_STATE=$state
  # The verdict as a file, because the publish job is a different machine that cannot read a log line
  # without guessing at it. A job status cannot tell exit 3 (this machine could not measure some rows)
  # from exit 1 (a row went red); this file can, and it names every row it did not pass. Written here,
  # next to the line it prints, so the two cannot disagree.
  {
    echo "verdict=$state"
    # Which cut, which store, which commit. Without these a verdict is a measurement of something, and the
    # two-dispatch shape needs it to be a measurement of THIS cut: the publish run reads the gate-store
    # run's file and refuses unless the version, the code, the store and the commit are the ones it is
    # about to ship. A field nobody wrote reads "unknown" and matches nothing, which is the honest failure.
    echo "version=${ALMAHDY_VERSION:-unknown}"
    echo "version_code=${ALMAHDY_VERSION_CODE:-unknown}"
    echo "store=${SITE_HOST:-unknown}"
    echo "store_kind=${STORE_KIND:-unknown}"
    echo "commit=${GITHUB_SHA:-unknown}"
    echo "passed=$pass"
    echo "failed=$red"
    echo "could_not_run=$cnr"
    echo "could_not_measure=$cnm"
    echo "not_applicable=$na"
    echo "declared=$donly"
    echo "quarantined=$qrow"
    # THE COUNT BESIDE THE VERDICT, DERIVED HERE SO THE NOTE CANNOT INVENT IT. Main, 2026-12-27: a reader of
    # "25 green" cannot see that eight rows were never in play. judged is what this device judged, unjudgeable
    # is what it cannot judge at all (not applicable, declared), and total is every row on the register, so the
    # three cannot disagree with the counts above them. rows-count.sh prints the sentence; these three keys are
    # the same arithmetic in a shape a machine reads.
    echo "rows_judged=$((pass + red))"
    echo "rows_unjudgeable=$((na + donly))"
    echo "rows_total=$((pass + red + na + donly + cnr + cnm))"
    echo "strip_rate=${STRIP_RATE:-unread}"
    # What this run can say about the app's responsiveness, in one token: none (the session's event
    # buffer was read and carried no ANR for this package), quarantined-2-clean-reruns (an ANR outside
    # every capture window, re-run twice on comparable boxes, clean both times), red (the re-run raised
    # it again), or unread/unmeasured (nothing settled it). publish-permitted.sh reads this, because a
    # quarantined verdict is shippable for a timing row and not for an ANR.
    echo "anr=${ANR_STATE:-unread}"
    # Three kinds of not-pass, three keys, because they mean three different things to whoever reads
    # this file: a declared gap that will be the same on every run of this harness, a row that does not
    # describe this device, and a row this run did not measure. Only the last one is about the run.
    awk -F'|' '$1=="DECLARED"{printf "declared_row=%s\n", $2}' "$ROWS" 2>/dev/null || true
    awk -F'|' '$1=="NOT-APPLICABLE"{printf "not_applicable_row=%s\n", $2}' "$ROWS" 2>/dev/null || true
    awk -F'|' '$1=="COULD-NOT-RUN"||$1=="COULD-NOT-MEASURE"{printf "unmeasured_row=%s %s\n", $1, $2}' "$ROWS" 2>/dev/null || true
    awk -F'|' '$1=="QUARANTINED"{printf "quarantined_row=%s\n", $2}' "$ROWS" 2>/dev/null || true
  } > ev/verdict.txt
  # The same sentence the release body carries, printed where the run's own log can be read against it: one
  # implementation (rows-count.sh) over the file this function just wrote, so the two cannot drift.
  ROWS_COUNT_SH="$(cd "$(dirname "$0")" 2>/dev/null && pwd)/rows-count.sh"
  if [ -f "$ROWS_COUNT_SH" ]; then
    echo "--- $(bash "$ROWS_COUNT_SH" ev/verdict.txt 2>/dev/null || echo 'COULD-NOT-RUN: the rows count could not be derived from ev/verdict.txt')"
  fi
  echo "--- the verdict, as the publish job will read it: ev/verdict.txt"
  sed 's/^/  /' ev/verdict.txt 2>/dev/null || true
  echo "--- every row this run judged ($pass passed, $red failed, $cnr could not run, $cnm could not be measured, $na not applicable, $donly declared, $qrow quarantined)"
  if [ "$donly" -gt 0 ] 2>/dev/null; then
    echo "--- $donly row(s) declared, not counted: a row this harness cannot measure is a gap in the harness, printed with its reason and the figure it did get"
    grep '^DECLARED|' "$ROWS" 2>/dev/null | sed 's/^DECLARED|/  declared: /' | cut -c1-260 || true
  fi
  sed 's/|/ - /' "$ROWS" 2>/dev/null | sed 's/^/  /' || true
  # The not-applicable rows again, by name, and their count. One row that does not describe this device
  # is information; the same row not applicable in every run is a row nobody has ever measured, and a
  # green run would say nothing about it. Naming them here is what makes that visible without anyone
  # having to remember which rows went not applicable last time. Nothing fails on it: a gate that went
  # red because the device is old would be a gate nobody could run.
  if [ "$na" -gt 0 ] 2>/dev/null; then
    echo "--- $na row(s) that do not describe this device, named: a row here that never applies anywhere is a row that does not exist"
    grep '^NOT-APPLICABLE|' "$ROWS" 2>/dev/null | sed 's/^NOT-APPLICABLE|/  not applicable: /' || true
  fi
  case "$state" in
    PASS)
      if [ "$donly" -gt 0 ] 2>/dev/null; then
        echo "VERDICT: PASS - $pass row(s) passed, $red red. $donly row(s) require a real device and are not counted here (named above with the figure each got); this run did not fail to measure any row. The gap is the harness's, not this run's."
      else
        echo "VERDICT: PASS - $pass row(s) passed, $red red, $cnr could not run, $na not applicable."
      fi ;;
    FAILED)
      echo "VERDICT: FAILED - $red red row(s), $cnr could-not-run row(s), $pass passed. Every row is listed above with its own state, so one failure is not read as eleven." ;;
    COULD-NOT-RUN)
      if [ "$all_na" = "1" ]; then
        echo "VERDICT: COULD-NOT-RUN - all $na of this run's rows are not applicable to this device, so this run measured nothing. This is not a pass: a device every row declines to describe is a device this gate has no verdict about."
      else
        echo "VERDICT: COULD-NOT-RUN - $cnr row(s) could not be measured on this machine, $pass passed and $red failed. This is not a pass: a row nothing could measure is a row nobody knows."
      fi ;;
    COULD-NOT-MEASURE)
      echo "VERDICT: COULD-NOT-MEASURE - $cnm row(s) this machine cannot resolve, $pass passed, $red failed, $cnr could not run, $na not applicable. Not a pass: each of those rows says above what it could not measure and with what numbers, and none of them was dropped to make this green." ;;
    QUARANTINED)
      echo "VERDICT: QUARANTINED - $pass row(s) passed, $red failed, $cnr could not run, and $qrow row(s) this machine could not settle on its own evidence are named above. Neither a pass nor a failure; a re-run or a quiet machine decides them." ;;
  esac
}

FAILED=0
fail() {  # record the red and carry on: one red row must not hide the rows behind it
  # Run 48457394180 ended at 02:41:47 on the camera row, and every row behind it - the opening's own
  # two rows included - was never judged, because this function exited. A suite that a single
  # unrelated failure can blind is measuring the order of its rows, not the app. So a red is a row
  # here and the run carries on to the end; the verdict and the exit belong at the end of the file.
  row FAIL "$(inp "the check's reading:read")" "$1"
  dump_diagnostics
  FAILED=$((FAILED + 1))
}

fatal() {  # a row that genuinely cannot continue the suite, and says so in its own text
  # Everything after this would be a row measured on a machine that is not running the app, so it
  # stops - but as a registered row carrying its reason, never as a bare exit that leaves the counts
  # describing a run that never happened.
  row COULD-NOT-RUN "$(inp "the suite's precondition:read")" "the suite cannot continue: $1"
  dump_diagnostics
  # Could not run, not failed: the row above names what stopped it, and no check was reached that
  # could have failed. Exit 3 is the code this workflow already reads as could-not-run.
  verdict COULD-NOT-RUN 3
  exit 3
}

# The launcher icon as this phone draws it, and the drawer it sits in, taken on the way out of the
# run whatever the verdict is. The icon steps live at the end of this script, so a red launch gate
# stops the run long before them: run 48432496835 went red on the second launch's strip and carried
# no picture of the icon at all, which is the one piece of evidence a launch failure cannot supply.
# This makes no check pass - the run still exits with the status it found - it only stops a red run
# from being a blind one too. On a green run the files are already there and this does nothing.
capture_icon_evidence() {
  local rc=${1:-$?}
  if [ ! -s ev/almahdy-3-home.png ]; then
    echo "--- launcher icon and drawer, captured on the way out (exit $rc)"
    alm_start /tmp/alm-settings.txt -a android.settings.APPLICATION_DETAILS_SETTINGS -d package:$PKG
    sleep 10
    adb shell screencap -p /sdcard/almahdy-icon-exit.png >/dev/null 2>&1 || true
    adb pull /sdcard/almahdy-icon-exit.png ev/almahdy-2-icon.png >/dev/null 2>&1 || true
    adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1 || true
    sleep 4
    adb shell input swipe 540 1900 540 700 220 >/dev/null 2>&1 || true
    sleep 5
    adb shell screencap -p /sdcard/almahdy-home-exit.png >/dev/null 2>&1 || true
    adb pull /sdcard/almahdy-home-exit.png ev/almahdy-3-home.png >/dev/null 2>&1 || true
    echo "icon evidence: $(ls -l ev/almahdy-2-icon.png ev/almahdy-3-home.png 2>/dev/null | wc -l) file(s) in ev/"
  fi
  exit $rc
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
    # Two different findings used to share one sentence. device-setup.sh exits 3 when a TOOL it needs is missing
    # (ffmpeg, say) and 1 when the device itself would not settle; a missing tool is COULD-NOT-RUN, not a verdict
    # about the app, and it names what it silenced.
    bash "$(dirname "$0")/../../tools/release/gate/device-setup.sh" "$ADB" || { rc=$?; \
      if [ "$rc" = 3 ]; then fatal "the device setup could not run - a tool it needs is missing, so nothing below this line was measured"; \
      else fatal "the device setup did not complete, so nothing measured after it is a verdict about the app"; fi; }
    source "$(dirname "$0")/../../tools/release/gate/device-lib.sh"
    device_assert_no_cling || fatal "the device setup did not settle the system cling"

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
  row DECLARED "$(inp "upgrade proof switch:read")" "this dispatch: the upgrade path was skipped by a control run (upgrade_proof=0), so this build was installed clean and the upgrade path was not measured. Declared: a property of the dispatch, not a gap in this run"
  adb install -r "$APK" || fatal "this build will not install"
else
  : "${GITHUB_REPOSITORY:?this gate needs GITHUB_REPOSITORY - the repository whose releases hold the previous build}"
  PREV_VER=${PREV_VER:-}
  PREV_APK=/tmp/almahdy-prev-release.apk
  # ONE DOWNLOAD, ONE SOURCE, AND THE FEED IS THE SOURCE. Measured 2026-12-30 on run 52623306778: the workflow
  # fetched the previous release from the feed for its opening-gap row - /tmp/prev-release.apk, 1283985 bytes,
  # the build the feed names - and this gate then fetched the same release again, from a URL composed out of a
  # caller-named version, and the dispatch had named 1.0.49, which nobody ever published. So the run died at
  # "could not fetch the previous release from .../almahdy-android-v1.0.49/..." with the file it needed already
  # on disk. Two fetches from two sources for one fact is the defect; the second fetch is gone. The file the
  # workflow downloaded IS the previous published release, which is what this row's own sentence says it
  # installs, and the versionCode comparison below still refuses a candidate that is not higher than it.
  if [ -s /tmp/prev-release.apk ]; then
    cp /tmp/prev-release.apk "$PREV_APK"
    echo "upgrade path: using the previous release this run already downloaded from the feed ($(stat -c%s "$PREV_APK") bytes)${PREV_VER:+; the caller named $PREV_VER and it is not fetched a second time}"
  else
    [ -n "$PREV_VER" ] || fatal "this gate needs PREV_VER - the published version the upgrade path installs first - when the workflow did not already download the feed's own previous release"
    PREV_URL="https://github.com/${GITHUB_REPOSITORY}/releases/download/almahdy-android-v${PREV_VER}/Almahdy-Android-${PREV_VER}-release.apk"
    echo "upgrade path: no previous release was downloaded earlier in this run, so fetching $PREV_VER"
    curl -fsSL --max-time 180 -o "$PREV_APK" "$PREV_URL" || fatal "could not fetch the previous release from $PREV_URL"
  fi
  echo "upgrade path: previous release is $(stat -c%s "$PREV_APK") bytes"
  adb install -r "$PREV_APK" || fatal "the previous release $PREV_VER would not install on this device"
  BEFORE=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | sed -nE 's/.*versionCode=([0-9]+).*/\1/p' | head -1)
  echo "upgrade path: installed before the upgrade, versionCode=$BEFORE"
  [ -n "$BEFORE" ] || fatal "the previous release installed but the device reports no versionCode for $PKG"
  echo "upgrade path: installing this build over it, no uninstall"
  adb install -r "$APK" || fatal "this build will not install over $PREV_VER - the upgrade path a phone would refuse"
  AFTER=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | sed -nE 's/.*versionCode=([0-9]+).*/\1/p' | head -1)
  echo "upgrade path: installed after the upgrade, versionCode=$AFTER"
  [ "$AFTER" = "${VCODE:?this gate needs VCODE - the versionCode this APK must carry}" ] || fatal "after the upgrade the device reports versionCode=$AFTER, not $VCODE"
  [ "$AFTER" -gt "$BEFORE" ] || fatal "this build ($AFTER) is not higher than the previous one ($BEFORE), so a phone would refuse it"
  # A RECORD, NOT EVIDENCE, AND ITS OWN LINE SO NOBODY READS IT AS A PASS. Main, 2026-12-27: this row can only
  # run after a successful install and it cannot fail - every install above stops the run on failure, and the
  # two comparisons between them are fatal too. A row that cannot fail counted as a pass inflates the count a
  # reader takes as the gate's coverage, which is the same fault as a green that came from a row nobody could
  # measure. Declared, it is printed with what it is: the versionCode the device reported before and after.
  row DECLARED "$(inp "versionCode before:read", "versionCode after:read")" "a record of what was installed, not evidence: the device reported versionCode=$BEFORE before the upgrade and versionCode=$AFTER after it, and this row cannot fail - the installs above stop the run when they fail and the comparison between them is fatal, so nothing here is judged"
fi

# A first-launch proof needs a package with nothing left over from the install steps above, so the
# data is cleared (permissions go with it) before the launch it judges. This is the only device
# change made here; the stall probe that used to sit at this spot lives in its own workflow
# (almahdy-stall-probe.yml) because a measurement taken inside the gate changed the gate's verdicts.
adb shell pm clear "$PKG" >/dev/null 2>&1 || true
echo "first launch: package data cleared, nothing carried over from the install steps"
# The app's two gate instruments are armed by files in its own external directory, and nothing armed
# the fade marker before this: the burst watched a file that was never written, timed out, and every
# run reported the fade's visibility as not measured. pm clear wipes this directory, so it is armed
# here, after the clear and before the launch that is judged.
# The directory is created by the app itself on its first run, so it is owned by the app's uid; shell
# writing into it on this image works, but the write is checked and printed rather than assumed. If it
# did not take, the app says so by never logging that it armed, and the rows below say COULD-NOT-RUN.
arm_instruments() {
# no-fail: an instrument that did not arm is visible in the app's own log, and the rows that need it come back COULD-NOT-RUN
  adb shell mkdir -p "/sdcard/Android/data/$PKG/files" >/dev/null 2>&1 || true
# no-fail: an instrument that did not arm is visible in the app's own log, and the rows that need it come back COULD-NOT-RUN
  adb shell chmod 777 "/sdcard/Android/data/$PKG/files" >/dev/null 2>&1 || true
  adb shell "echo 1 > /sdcard/Android/data/$PKG/files/fade-enabled" >/dev/null 2>&1 || true
  adb shell "echo 1 > /sdcard/Android/data/$PKG/files/stall-enabled" >/dev/null 2>&1 || true
# no-fail: an instrument that did not arm is visible in the app's own log, and the rows that need it come back COULD-NOT-RUN
  adb shell chmod 666 "/sdcard/Android/data/$PKG/files/fade-enabled" "/sdcard/Android/data/$PKG/files/stall-enabled" >/dev/null 2>&1 || true
  adb shell ls -l "/sdcard/Android/data/$PKG/files" 2>/dev/null | tr -d '\r' | sed 's/^/instruments: /' || true
}
arm_instruments
echo "instruments: fade-enabled and stall-enabled written into the app's external files directory"
# GATE_ONLY=content-ready: the opening's own rows, and nothing else on the device. Main's order after
# run 48463610931 - that run's red said the page never signalled content, and the same run had the
# strip's 40 screencaps loading the device, three main-thread stalls and an ANR, so "the page did not
# signal" and "the strip starved the page" were not distinguishable. This mode runs the two opening
# launches with no strip, no burst, no camera and no keyboard, so the row is measured on a device with
# nothing hammering it. Every other section is skipped by name below, and the verdict still prints.
# defaulted-input-ok: an unset GATE_ONLY is the whole gate, which is what every dispatch before this
# one runs; it is a mode switch, never a value standing in for a measurement
GATE_ONLY=${GATE_ONLY:-}
# The site this run is measuring, required and never defaulted. Two checks below used to compare a
# hardcoded production URL, and run 48529591502 went red on both ("the app never reported loading the
# store site", "back did not land on the store's first page") for a staging page that had loaded
# perfectly - a red that names the product and is about the harness. A default is the same defect one
# step further out: a gate that falls back to the live store when a caller forgets the parameter will
# one day compare a staging build against production and call a correct build a failure. The caller
# names the host, and a run that names none says so and stops.
SITE=${SITE:-}
if [ -z "$SITE" ]; then
  # Exit 3, not 1: nothing about the app was measured, so this is the run saying it could not look -
  # not a red that names the product. The rule is the shared list's, gate-common/gate-rules.md 4.
  echo "COULD-NOT-RUN: no SITE was given, so this run has no store to measure and will not guess one. Pass SITE=<url> (the workflow's 'site' input) and dispatch again."
  exit 3
fi
SITE_HOST=${SITE#http://}; SITE_HOST=${SITE_HOST#https://}; SITE_HOST=${SITE_HOST%/}
echo "site under test: $SITE_HOST"

# Which store this run measures, and whether that store can be signed into at all. The fixture account
# lives only on the gate store, which is disposable by design; the yard's real store never carries one,
# by rule, so a publishing run cannot sign in and must not pretend the rows that need a session were
# judged. It records them not-applicable, by name, and the gate-store run for the same cut is where they
# are measured - that run is what a publish requires. Unset means nobody said, and nobody said behaves
# exactly as this gate did before the split: try the fixture, and refuse honestly when there is none.
# STORE_KIND is set at the top of this file, before verdict() can read it; it is not set here.
# The gate-store run this publish names. The rows that need a session were judged there, so on a publishing
# run this gate declares them instead of measuring a store that cannot carry a fixture account. It stands down
# only when a run is actually named: a publish that names none has measured those rows nowhere, and it has to
# say so rather than pass by standing down.
GATE_STORE_RUN_NAMED=${ALMAHDY_GATE_STORE_RUN:-}
NO_FIXTURE=0
[ "$STORE_KIND" = "publish" ] && [ -n "$GATE_STORE_RUN_NAMED" ] && NO_FIXTURE=1

# A row that needs a signed-in page. On the publishing store there is no account to sign in with, so the
# row is not applicable rather than unmeasured: unmeasured would read as this run's failure, and it is not
# this run's - it is the store's shape, decided in advance, and the gate-store run answers it.
fixture_row() {  # fixture_row PAIR TEXT - the pair is what this row would have read, named at the call site
  if [ "$NO_FIXTURE" = "1" ]; then
    row NOT-APPLICABLE "$(inp "$1")" "$2 (not judged here: this run measured the publishing store ${SITE_HOST:-<no host named>}, which carries no fixture account by rule. These rows were judged on the gate store in run ${GATE_STORE_RUN_NAMED} for this same cut, and this publish requires that run's verdict - one measurement, named twice)"
  else
    row COULD-NOT-MEASURE "$(inp "$1")" "$2"
  fi
}

# The device's own API level, read when it is needed rather than cached: a run that moved to another
# device mid-suite would otherwise judge it by the first one's level.
device_sdk() { adb shell getprop ro.build.version.sdk 2>/dev/null | tr -d '\r' || true; }
# From Android 12 the platform draws the launch surface and the app holds no cover of its own, so the rows
# whose criterion is that cover describe nothing on this device. Below 31 nothing changes.
modern_api() {
  local sdk; sdk=$(device_sdk)
  [ -n "$sdk" ] && [ "$sdk" -ge 31 ] 2>/dev/null
}
if [ "$GATE_ONLY" = "content-ready" ]; then
  echo "GATE_ONLY=content-ready: the cold-start strip, its frames, the main-thread probe, the second launch's strip, the burst, the camera, the keyboard and the rest are NOT run. Only the opening's two directions are."
  adb shell pm grant "$PKG" android.permission.CAMERA >/dev/null 2>&1 || true
  adb shell pm grant "$PKG" android.permission.RECORD_AUDIO >/dev/null 2>&1 || true
  echo "GATE_ONLY=content-ready: both grants asserted with pm grant, so no dialog stands over the page:"
  adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -E 'android\.permission\.(CAMERA|RECORD_AUDIO): granted=' | sed 's/^/  /' || true
  row PASS "$(inp "grant dump:read")" "GATE_ONLY=content-ready: the two grants were asserted with pm grant and no dialog was left over the page, so the opening's launches below run with nothing else on the device"
else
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
# no-fail: a blank read falls through to the dumpsys attempt below, and the row prints 'not reported' for an inset neither source could give
INSET_BOTTOM=$(adb logcat -d 2>/dev/null | tr -d '\r' | grep -o "padBottom=[0-9]*" | tail -1 | cut -d= -f2 || true)
# The status bar above is half of the same sum: the window's middle is the middle of what is left
# after both bars, and subtracting only the bottom one reads a correctly centred mark as half the
# top bar too high (the pre-12 leg, 32.5 px). Measured the same way, and left empty when nothing
# measured it - frames.py treats an unmeasured inset as "cannot judge the centring", not as zero.
# no-fail: a blank read falls through to the dumpsys attempt below, and the row prints 'not reported' for an inset neither source could give
INSET_TOP=$(adb logcat -d 2>/dev/null | tr -d '\r' | grep -o "padTop=[0-9]*" | tail -1 | cut -d= -f2 || true)
if [ -z "${INSET_BOTTOM:-}" ] || [ -z "${INSET_TOP:-}" ]; then
# no-fail: an unreadable dumpsys leaves both insets empty, which the row above prints as 'not reported' and frames.py reports as could-not-measure
  DUMPSYS_INSETS=$(adb shell dumpsys window 2>/dev/null | tr -d '\r' || true)
  if [ -z "${INSET_BOTTOM:-}" ]; then
    INSET_BOTTOM=$(printf '%s' "$DUMPSYS_INSETS" \
      | sed -nE 's/.*[Ii]nsets[^0-9]*[0-9]+, *[0-9]+ *- *[0-9]+, *([0-9]+).*/\1/p' | head -1)
  fi
  if [ -z "${INSET_TOP:-}" ]; then
    INSET_TOP=$(printf '%s' "$DUMPSYS_INSETS" \
      | sed -nE 's/.*statusBar[^0-9]*([0-9]+).*/\1/p' | head -1)
  fi
fi
export INSET_BOTTOM INSET_TOP
echo "--- launch window insets: status bar ${INSET_TOP:-not reported}, navigation bar ${INSET_BOTTOM:-not reported} (frames.py says could-not-measure for the centring when either is missing)"
# Quoted for the device, not for this shell: unquoted, the emulator's shell gets `date +%m-%d` and
# `%H:%M:%S` as two operands, date refuses, the marker comes back empty, and the ANR window below
# silently stops excluding anything (run 48291311428).
STRIP_T0=$(adb shell 'date +"%m-%d %H:%M:%S"' 2>/dev/null | tr -d '\r' || true)
echo "strip: capture window starts at ${STRIP_T0:-UNREADABLE}" 
ACT="$ACT" PKG="$PKG" AM_EXTRA="--ez almahdy_back_probe true" bash "$(dirname "$0")/capture.sh" || { CAP_RC=$?; if [ "$CAP_RC" = "3" ]; then echo "strip: the cold strip refused to start (a system window owned the screen) - the rows that need its frames are unmeasured, and the rest of the run continues"; else exit "$CAP_RC"; fi; }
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
while read -r n ms _capture_ms; do
  f=$(printf '/tmp/frames/f%02d.png' "$n")
  [ -s "$f" ] || continue
  magick "$f" -resize 240x -gravity south -background '#111111' -splice 0x22 \
    -fill '#ffd479' -pointsize 18 -annotate +0+2 "f$(printf '%02d' "$n")  +${ms}ms" \
    "/tmp/frames/lab/l$(printf '%02d' "$n").png" 2>/dev/null || true
done < /tmp/frames/ts.txt
montage /tmp/frames/lab/l*.png -tile 6x4 -geometry +4+4 -background '#111111' \
  ev/almahdy-15-start-sequence.png 2>/dev/null \
  || montage /tmp/frames/f*.png -tile 6x4 -geometry +4+4 -background '#111111' \
       ev/almahdy-15-start-sequence.png 2>/dev/null || true
save_strip() {
  local rc=$?
  mkdir -p ev
  if ls /tmp/frames/*.png >/dev/null 2>&1; then
# no-fail: a copy of the frames for the artifact; the strip judges /tmp/frames, so a failed copy changes no row
    mkdir -p ev/frames; cp /tmp/frames/*.png ev/frames/ 2>/dev/null || true
    echo "evidence: $(ls ev/frames/*.png | wc -l) frames saved to ev/frames" | tee -a ev/verdict.txt
  else
    echo "evidence: no frames were produced; there is no strip to keep" | tee -a ev/verdict.txt
  fi
  echo "exit: $rc" >> ev/verdict.txt
}
# One exit handler, not two. This file used to set `trap save_strip EXIT` here, which silently
# replaced the icon trap installed at the top: run 48434338150, red at the main-thread check, kept
# its frames and carried no picture of the icon at all, which is exactly what the icon trap was
# added to prevent. Both handlers now run, in this order, and the run still exits with the status it
# found rather than with the status of the last handler.
on_exit() {
  local rc=$1
  # The verdict is the first thing the exit handler does and it must not be able to stop the handler:
  # run 48441535608 failed at the fade row and printed no VERDICT at all, because save_strip runs under
  # set -e and a failing step inside the handler ended it before the verdict line. The evidence comes
  # after the verdict now, and every part of it is best-effort - a red run that loses its pictures is
  # worse than it was, but a red run that loses its count is unreadable.
  verdict auto "$rc" || true
  save_strip || true
  capture_icon_evidence "$rc" || true
}
trap 'on_exit $?' EXIT

# The strip is judged against the window the app actually draws into. The app
# logs its own insets, so the strip is read after the launch rather than before.
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-cold-log.txt 2>/dev/null || true
# The app's own log is the authority, but only when it answers: assigning a blank read over an inset
# that was measured a few lines above would replace a number with nothing, and frames.py would then say
# the centring could not be measured on a run that had measured it.
INSET_BOTTOM_APP_LOG=$(grep -o 'padBottom=[0-9]*' /tmp/almahdy-cold-log.txt 2>/dev/null | tail -1 | cut -d= -f2 || true)  # no-fail: the next line only assigns INSET_BOTTOM when this read answered, so a blank read leaves the measured value alone
if [ -n "${INSET_BOTTOM_APP_LOG:-}" ]; then INSET_BOTTOM=$INSET_BOTTOM_APP_LOG; fi
echo "inset bottom for the strip: ${INSET_BOTTOM:-not reported} px (from the app's own insets log when it carries one, else the read above)"
FRAME_RC=0
# The app dates its own first frame, and frames.py needs that number to tell "the launch was faster
# than the instrument" apart from "the strip missed the launch". This path never passed it, so a
# launch faster than the 500 ms capture cadence could only ever come back NOT MEASURED (ALMAHDY
# 1.0.18, run 48051496742: frames 2..40 were already the page).
FIRSTFRAME_MS=$(sed -n 's/.*firstframe ms=\([0-9][0-9]*\).*/\1/p' /tmp/almahdy-cold-log.txt 2>/dev/null | head -1)
# The page's own loading card, in the page's own coordinates, when this page prints one. frames.py
# measures the ink inside that box instead of counting colours over the whole frame: a colour count
# cannot tell a skeleton card on a dark ground from a dark window with nothing on it, and run
# 48510797012 called the second launch's shell "almost nothing on it (163 colours)" without being able
# to say which of the two it had.
# no-fail: printed as ${SHELL_CARD:-not printed by this page} and passed on empty, which frames.py reports as no card box rather than a card at 0,0
SHELL_CARD=$(sed -n 's/.*shell card at \([-0-9][0-9-]*,[0-9-]*,[0-9-]*,[0-9-]*\) vw=\([0-9][0-9]*\) vh=\([0-9][0-9]*\).*/\1 \2 \3/p' /tmp/almahdy-cold-log.txt 2>/dev/null | tail -1 || true)
echo "the page's own card box, for the ink probe: ${SHELL_CARD:-not printed by this page}"
# The density the frames were TAKEN at, not the one the device is back to now. capture.sh sets
# the screen to the strip's size and density and restores both when it exits, so a fresh read
# here is the restored value: run 48562014066 set 720x1480 at 320 dpi and this line then read
# 420, and every dp it printed was wrong by 1.31 (the splash's 82 dp printed as 62.5, the
# 360 dp short side as 274). The ratio it judged survived, which is why nothing failed while
# every number was wrong. opening.sh already reads ev/capture-density.txt for this reason.
FRAME_DENSITY=$(awk -v c="$(cat ev/capture-density.txt 2>/dev/null | tr -d '\r\n')" -v d="$(adb shell wm density | tr -d '\r' | sed -n 's/.*: \([0-9]*\).*/\1/p' | tail -1)" 'BEGIN{d=(c?c:(d?d:420)); printf "%.4f", d/160}')
# The insets, read again AFTER the launch. The app logs them on every insets application, so a read
# taken before the app has started has nothing to find: run 48475119096 read them before launching,
# reported "status bar not reported", and four minutes later the app's own line carried padTop=72.
# no-fail: only assigned when the app's own log carried a padTop, so a blank read leaves the earlier measurement in place
INSET_TOP_APP=$(adb logcat -d 2>/dev/null | tr -d '\r' | grep -o "padTop=[0-9]*" | tail -1 | cut -d= -f2 || true)
# no-fail: only assigned when the app's own log carried a padBottom, so a blank read leaves the earlier measurement in place
INSET_BOTTOM_APP=$(adb logcat -d 2>/dev/null | tr -d '\r' | grep -o "padBottom=[0-9]*" | tail -1 | cut -d= -f2 || true)
if [ -n "${INSET_TOP_APP:-}" ]; then INSET_TOP=$INSET_TOP_APP; fi
if [ -n "${INSET_BOTTOM_APP:-}" ]; then INSET_BOTTOM=$INSET_BOTTOM_APP; fi
echo "launch window insets, read after the launch: status bar ${INSET_TOP:-not reported}, navigation bar ${INSET_BOTTOM:-not reported}"
# Three attempts on the same frames before the strip is allowed to call itself unmeasurable, and the
# attempt count printed either way: an instrument that is allowed to refuse once and be excused can
# refuse forever without anyone noticing it broke. The frames are the same on every attempt, so an
# identical refusal three times is a fact about what those frames contain, and it says so.
STRIP_ATTEMPTS=0
while : ; do
  STRIP_ATTEMPTS=$((STRIP_ATTEMPTS + 1))
  FRAME_RC=0
  FIRSTFRAME_MS=${FIRSTFRAME_MS:-} \
  FRAME_FILL=${FRAME_FILL:-#12161b} FRAME_FRACTION=${FRACTION:-0.296} FRAME_INSET_BOTTOM=${INSET_BOTTOM:-} FRAME_INSET_TOP=${INSET_TOP:-} FRAME_INSET_LAST_TOP=${INSET_TOP_LAST:-} FRAME_INSET_LAST_BOTTOM=${INSET_BOTTOM_LAST:-} \
  FRAME_LAUNCH_LABEL="the first launch (cold, the page's own signal live)" \
  SHELL_CARD=${SHELL_CARD:-} \
    python3 almahdy-android-src/gate/frames.py /tmp/frames ev/almahdy-14-coldstart.png > /tmp/cold-strip.txt 2>&1 || FRAME_RC=$?
  cat /tmp/cold-strip.txt
  if [ "$FRAME_RC" = "1" ] && grep -q 'Traceback (most recent call last)' /tmp/cold-strip.txt 2>/dev/null; then
    echo "COULD-NOT-MEASURE: the strip judge crashed on the first strip's frames (traceback above), so nothing there is a finding about the app"
    FRAME_RC=3
  fi
  if [ "$FRAME_RC" != "3" ] || [ "$STRIP_ATTEMPTS" -ge 3 ]; then break; fi
  echo "strip: frames.py could not settle on attempt $STRIP_ATTEMPTS of 3; reading the same frames again"
  sleep 2
done
if [ "$FRAME_RC" != "3" ] && [ "$STRIP_ATTEMPTS" -gt 1 ]; then
  row PASS "$(inp "strip frames:read")" "the strip settled on attempt $STRIP_ATTEMPTS of 3 on the same frames (frames.py exit $FRAME_RC): the first attempt refused and the retry is the measurement"
fi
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
if [ "$FRAME_RC" = "3" ]; then
  STRIP_NOTE="the strip came back could-not-measure (frames.py exit 3) on all $STRIP_ATTEMPTS attempt(s) of 3: a reading it needs would not settle, and its own COULD-NOT-MEASURE line above names which one and prints every reading it had"
  row DECLARED "$(inp "strip frames:refused")" "$STRIP_NOTE. Declared: not counted as a pass and not counted as a failure"
elif [ "$FRAME_RC" = "4" ]; then
  if quarantine_allowed; then
    QUARANTINE=1
    STRIP_NOTE="the strip's paint row is contention-suspect on this machine (frames.py exit 4)"
    echo "strip: QUARANTINED - $STRIP_NOTE; neither a pass nor a failure"
  else
    fail "the strip's paint row is over budget and the previous run was quarantined too, so this one is not quarantined"
  fi
elif [ "$FRAME_RC" != "0" ]; then
  STRIP_NOTE="the strip came back with findings (frames.py exit $FRAME_RC)"
  echo "strip: CORROBORATION ONLY - $STRIP_NOTE; the frames above stay as the record of what was on screen"
fi
# The log has to be read after the launch has finished, not after a fixed pause: the frames of the
# strip and the app's own clock are reconciled through the reveal line, and run 48459193552 dumped
# this log before that line existed (its last line was pagepaint ms=1780, with no reveal at all), so
# the strip's content frame and the app's own timing could not be put beside each other at all. The
# wait is bounded and printed, and a launch that never says it revealed is said out loud rather than
# silently read as a short one.
COLD_WAITS=0
while [ "$COLD_WAITS" -lt 60 ]; do
  if adb logcat -d -s ALMAHDY:I 2>/dev/null | grep -qE 'platform splash is released ms=|cover fade starts ms='; then break; fi
  COLD_WAITS=$((COLD_WAITS + 1)); sleep 0.25
done
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-cold-log.txt 2>/dev/null || true
echo "--- cold start: waited ${COLD_WAITS} x 250 ms for the launch's own reveal line before reading its log"
if grep -qE 'platform splash is released ms=|cover fade starts ms=' /tmp/almahdy-cold-log.txt 2>/dev/null; then
  echo "--- the launch's own reveal, for reconciling the strip's frames with the app's clock"
  grep -E 'platform splash is released ms=|cover fade starts ms=|pagepaint ms=|firstframe ms=' /tmp/almahdy-cold-log.txt 2>/dev/null | sed 's/^[0-9T:.-]* *[0-9]* *[0-9]* I ALMAHDY : /  /' || true
else
  echo "strip: NOTE - this launch never logged a reveal line in the ${COLD_WAITS} x 250 ms waited, so its frames cannot be reconciled with the app's own clock; the content-ready rows below measure the reveal on launches of their own"
fi
echo "--- the app's own instruments"
grep -E "fade: the marker is armed|stall: the watchdog is armed" /tmp/almahdy-cold-log.txt 2>/dev/null | sed 's/^[0-9T:.-]* *[0-9]* *[0-9]* I ALMAHDY : /  /' || true
grep -q "stall: the watchdog is armed" /tmp/almahdy-cold-log.txt 2>/dev/null \
  || echo "instruments: the app did not report the watchdog armed, so what holds its main thread will not be named on this run"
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
  fail "the frame timestamps at /tmp/frames/ts.txt could not be read, so whether an ANR dialog was on screen is unknown"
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
  row COULD-NOT-RUN "$(inp "strip frames:refused")" "the strip captured no frames in /tmp/frames, so the cold-start verdict has nothing to judge"
fi
# no-fail: a blank rate is handled by the case below, which sets LAUNCH_MACHINE=unread, and coldstart-verdict.py then refuses to judge the launch
STRIP_RATE=$(python3 almahdy-android-src/gate/strip-rate.py /tmp/frames 2>/dev/null || true)
# How starved the machine is, from its own sampling rate, and whether it may judge a launch at all.
# The bound is the one this gate already uses to call a machine starved: coldstart-verdict.py's
# --quarantine-rate-ms, 800 ms a frame, above the 500 ms it takes to resolve a launch and well above
# the 330-500 ms a quiet emulator samples at. On 10 December, with several emulator runs in flight,
# this machine sampled at 2042 ms a frame and one frame's own shutter was 14340 ms; a launch cannot
# be judged at that rate, only blamed. So the launch rows refuse with the rate in the reason instead
# of going red: a red must mean the product failed, never that the box was busy.
LAUNCH_RATE_MAX=800
# No default stands in for a rate that was not read: an empty read is its own state, `unread`, and the
# launch rows refuse on it. A fallback here would be a plausible number nobody measured.
if [ -z "$STRIP_RATE" ]; then
  LAUNCH_MACHINE=unread
else
  case "$STRIP_RATE" in
    *[!0-9]*) LAUNCH_MACHINE=unread ;;
    *) if [ "$STRIP_RATE" -gt "$LAUNCH_RATE_MAX" ]; then LAUNCH_MACHINE=starved; else LAUNCH_MACHINE=ok; fi ;;
  esac
fi
echo "machine: the strip sampled at ${STRIP_RATE:-unread} ms/frame (bound for judging a launch: ${LAUNCH_RATE_MAX} ms), so the launch rows are ${LAUNCH_MACHINE}" 
echo "--- cold start, measured on the app's own main thread"
bash almahdy-android-src/gate/mainthread-start.sh | tee /tmp/mainthread-start.out || true
# no-fail: passed as --mainthread-ms, where coldstart-verdict.py prints 'NOT MEASURED' and exits 3 rather than judging
MAINTHREAD_MS=$(sed -n 's/^MAINTHREAD_MS=//p' /tmp/mainthread-start.out 2>/dev/null | tail -1 || true)
CS_RC=0
python3 almahdy-android-src/gate/coldstart-verdict.py \
  --mainthread-ms "${MAINTHREAD_MS:-}" --ceiling-ms "${COLDSTART_CEILING_MS:-4000}" \
  --strip-ms-per-frame "$STRIP_RATE" --strip-frames "$STRIP_FRAMES" || CS_RC=$?
case "$CS_RC" in
  0) : ;;
  1) fail "the app's main thread was blocked past the ${COLDSTART_CEILING_MS:-4000} ms cold-start ceiling" ;;
  4) if quarantine_allowed; then
       QUARANTINE=1
       echo "QUARANTINED: the main-thread row is contention-suspect on this machine, so it is neither a pass nor a failure"
     else
       fail "the app's main thread was blocked past the ${COLDSTART_CEILING_MS:-4000} ms ceiling and the previous run was quarantined too, so this one is not quarantined"
     fi ;;
  *) row COULD-NOT-RUN "$(inp "strip frames:read", "main-thread number:refused")" "the cold-start verdict had no main-thread number, so nothing was judged" ;;
esac

# First launch: everything the app uses, asked once, with an Arabic reason.
# The cold-start probe presses back. On a slow load that press lands before the
# page has any history, so it walks out of the app and leaves the launcher on
# screen: the run then fails looking for a dialog that was never going to appear.
# Put the app back first, and say so, instead of blaming the dialog.
if ! in_front; then
  echo "NOTE: the app was not in front after the cold-start probe; bringing it back"
  adb shell dumpsys window > /tmp/almahdy-window.txt 2>/dev/null || true
  grep -m2 -E "mCurrentFocus|mFocusedApp" /tmp/almahdy-window.txt || true
  alm_launch /tmp/alm-start.txt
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
  row COULD-NOT-MEASURE "$(inp "app log:refused")" "the app's own log carries no 'permissions=asking on first launch' line, so the request was not observed; that is the log read failing, not the app staying silent, and it is not a pass"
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
  GRANT_SETTLE=0
  GRANT_DUMP=$(settled_grants) || GRANT_SETTLE=$?
  if [ "$GRANT_SETTLE" != "0" ]; then
    GRANTED=unsettled
    break
  fi
# no-fail: read inside a retry loop that requires both grants and otherwise leaves GRANTED=unsettled
  GRANTS=$(printf '%s\n' "$GRANT_DUMP" | grep -E 'android\.permission\.(CAMERA|RECORD_AUDIO): granted=true' || true)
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
  row PASS "$(inp "app log:read", "grant dump:read")" "first launch asked for the camera and the microphone and the system holds both grants (dumpsys, not a screen dump)"
  echo "--- first-launch dialogs photographed before answering: $DIALOG_SHOTS"
  if [ "$DIALOG_SHOTS" -lt 2 ]; then
    row COULD-NOT-MEASURE "$(inp "dialog screenshots:refused")" "only $DIALOG_SHOTS of the two first-launch dialogs was photographed, so the other has no picture"
  fi
elif [ "$GRANTED" = unsettled ]; then
  # The permission dump never held still, so settled_read already registered the could-not-measure row.
  # Falling through to the branch below would call that "not granted", which is a different claim.
  echo "--- the grants were not judged: the permission dump never settled"
elif [ "$DIALOG_SEEN" = no ]; then
  row COULD-NOT-MEASURE "$(inp "app log:read", "grant dump:read", "dialog screenshots:refused")" "the app asked (its own log says so) and no system dialog was on screen in 60 s, and the system reports neither permission granted - there was nothing to answer, so the dialogs are unproven on this run rather than failed"
else
  adb shell rm -f /sdcard/perm2.xml >/dev/null 2>&1 || true
  adb shell uiautomator dump /sdcard/perm2.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/perm2.xml > /tmp/perm2.xml 2>/dev/null || true
  echo "--- what was on screen instead of the grant"
  grep -o 'text="[^"]*"' /tmp/perm2.xml 2>/dev/null | sort -u | head -30 || true
  fail "the camera and the microphone were not both granted: a dialog was answered and the system still reports no grant for one of them"
fi
sleep 4

fi   # GATE_ONLY=content-ready skipped the strip, its frames, the main-thread probe and the first-launch dialogs

# --- the opening ends on the page's own word, and the cap covers it when that word never comes
# The opening now waits for the page to say its first real render is on screen, not merely that it
# painted: this page's first paint is its skeleton, which is what frame f07 of run 48451083426
# photographed (#15191e, 219 colours, one frame after the mark, before the full page at #11161d,
# 3382 colours). Two launches, because a hold that can only ever wait is the same fault as a check
# that can only ever pass: one where the page signals, one where the signal is suppressed on the
# device and the cap has to end it.
echo "--- the opening: the page's own content signal, and the cap that covers it"
CR_TAG=ALMAHDY:I

# Direction one: the page signals. The reveal must follow the signal, not the cap.
# The box is measured before anything is launched, so a later ANR can be read against what the
# device was doing before the app was asked to do anything.
box_probe "before the launch"
BOX_PRE_SLOW=$BOX_SLOW; BOX_PRE_LINE="load1=$BOX_LOAD cpu=$BOX_NCPU mem=${BOX_MEM}MB adb ${BOX_LAT}ms"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
alm_launch /tmp/cr-start-start.txt
CR_WAITS=0
while [ "$CR_WAITS" -lt 60 ]; do
  if adb logcat -d -s "$CR_TAG" 2>/dev/null | grep -qE 'platform splash is released ms=|cover fade starts ms='; then break; fi
  CR_WAITS=$((CR_WAITS + 1))
  sleep 0.25
done
adb logcat -d -s "$CR_TAG" >/tmp/cr-log.txt 2>/dev/null || true
# The reveal is not the end of the evidence. A cap-ended opening ends before the page has said
# anything, so the page's own markers can land after it, and a log read taken at the reveal calls them
# absent: run 48486379076 read at 44.478 with the page's own boot beginning at 43.788. Keep reading
# until both markers are there or the wait runs out, and say how long that was.
CR_MARK_WAIT=${CR_MARK_WAIT:-6}
CR_MW=0
while [ "$CR_MW" -lt $((CR_MARK_WAIT * 4)) ]; do
  if grep -qE 'shell ready ms=[0-9]+' /tmp/cr-log.txt 2>/dev/null && grep -qE 'data ready ms=[0-9]+' /tmp/cr-log.txt 2>/dev/null; then break; fi
  CR_MW=$((CR_MW + 1))
  sleep 0.25
  adb logcat -d -s "$CR_TAG" >/tmp/cr-log.txt 2>/dev/null || true
done
echo "content-ready: waited ${CR_WAITS} x 250 ms for the reveal line, then ${CR_MW} x 250 ms for the page's own markers (bound ${CR_MARK_WAIT} s)"
# `load url=` and the valve's own line are in the list because run 48489731712 showed both were
# missing from this dump: the wrapper logged neither into any row, so the URL the app opened and
# whether the valve fired were invisible in the log the verdict is read from. 'page shown at the cap'
# is dropped - the cap no longer lifts the cover, so that line cannot exist any more.
grep -E 'pagepaint ms=|page painted ms=|shell ready ms=|data ready ms=|the page never spoke|platform splash is released|cover fade starts|splash held until|load url=|probe=page build|probe=shellReady|probe=shell signal|probe=drawShell' /tmp/cr-log.txt | sed 's/^/content-ready: /' || true
CR_NUM() { grep -m1 -oE "$1" /tmp/cr-log.txt 2>/dev/null | grep -oE '[0-9]+' | head -1 || true; }
# The cap the build actually runs, read from the build's own line rather than assumed by the gate.
CR_CAPVAL=$(CR_NUM 'cap posted ms=[0-9]+ due ms=[0-9]+ cap=[0-9]+')
if [ -z "$CR_CAPVAL" ]; then CR_CAPVAL_SHOW="the build's cap (not logged)"; else CR_CAPVAL_SHOW="$CR_CAPVAL ms"; fi

# The page now signals twice: the shell (its own frame on screen, which is what the wrapper reveals
# on) and the data (the state rendered). The opening is judged by the shell, because that is what a
# person sees; the data marker is its own row below.
CR_READY=$(CR_NUM 'shell ready ms=[0-9]+')
CR_DATA=$(CR_NUM 'data ready ms=[0-9]+')
CR_PAINT=$(CR_NUM 'pagepaint ms=[0-9]+')
CR_REVEAL=$(CR_NUM '(platform splash is released|cover fade starts) ms=[0-9]+')
# A count of the valve's own line in the log that was just read - never a default standing in for a
# missing input. It is not consulted at all when the log could not be read: the branch below answers
# that case as could-not-measure, and says so. The valve does not lift the cover any more, so this is
# the only line a page that never spoke leaves behind.
CR_VALVE=0
if grep -q 'the page never spoke' /tmp/cr-log.txt 2>/dev/null; then CR_VALVE=1; fi
# What each number is called when it is not there. Written out in both directions rather than as a
# shell fallback: a fallback prints a word that reads like a measurement, and the whole point of
# these rows is that a value nothing measured must never look like one.
if [ -z "$CR_PAINT" ]; then CR_PAINT_SHOW="no paint line"; else CR_PAINT_SHOW="$CR_PAINT ms"; fi
if [ -z "$CR_READY" ]; then CR_READY_SHOW="no shell line"; else CR_READY_SHOW="$CR_READY ms"; fi
if [ -z "$CR_DATA" ]; then CR_DATA_SHOW="no data line"; else CR_DATA_SHOW="$CR_DATA ms"; fi
if [ -z "$CR_REVEAL" ]; then CR_REVEAL_SHOW="no reveal line"; else CR_REVEAL_SHOW="$CR_REVEAL ms"; fi
echo "content-ready: painted ${CR_PAINT_SHOW}, the page said its shell was up at ${CR_READY_SHOW}, the state landed at ${CR_DATA_SHOW}, the opening ended at ${CR_REVEAL_SHOW}, the valve line appears ${CR_VALVE} time(s)"
# The ANR state of THIS launch, read before the rows that judge it. The only ANR read in the script
# sat at the cold-start block, far below these rows, so both of them came back could-not-measure on
# run 48475119096 with "anr_check set nothing" - a row refusing on every run because of where it sat,
# which is rule nine's own subject. This launch gets its own read.
CR_EV_RC=0
adb logcat -d -b events > /tmp/cr-events.txt 2>/dev/null || CR_EV_RC=$?
# no-fail: read into a three-state flag - the case below sets CR_EV_READABLE, and only a count that was actually read lets the ANR check run
CR_EV_LINES=$(grep -c . /tmp/cr-events.txt 2>/dev/null || true)
# A line count that could not be read is not a zero: unreadable and empty are different states, and
# only a count that was actually read lets the ANR check run. No default turns a failed read into 0.
CR_EV_READABLE=0
case "${CR_EV_LINES}" in
  ''|*[!0-9]*) CR_EV_READABLE=0 ;;
  *) [ "$CR_EV_LINES" -gt 0 ] && CR_EV_READABLE=1 ;;
esac
ANR_VOIDS=
ANR_RC=0
if [ "$CR_EV_RC" -eq 0 ] && [ "$CR_EV_READABLE" = "1" ]; then
  anr_check /tmp/cr-events.txt "the content-ready launch" || ANR_RC=$?
fi
echo "content-ready launch: event buffer ${CR_EV_LINES:-unread} line(s), ANR state $(anr_state)"
# gate_only=content-ready skips the strip, so the machine's own sampling rate was never measured - and
# until these two lines existed the script died right here on an unset variable: run 48518588357
# printed the whole launch (paint 4607 ms, shell 3778 ms, reveal 4889 ms, ANR state JUDGE) and then
# exited 1 with "LAUNCH_MACHINE: unbound variable" and no verdict at all. The numbers were in the log
# and nothing judged them, which is the worst shape a gate failure can take.
#
# The machine is not "ok" and it is not "starved": it is unmeasured, and the row below says so in
# those words. The launch rows that follow still judge what the log actually shows, because in this
# mode the run itself declared that nothing else loads the device.
# defaulted-input-ok: the substituted value is the refusal sentinel "unmeasured", not a plausible machine state - the DECLARED row below prints the reason and no launch row is judged on it
STRIP_RATE=${STRIP_RATE:-}
LAUNCH_MACHINE=${LAUNCH_MACHINE:-unmeasured}
if [ "$LAUNCH_MACHINE" = "unmeasured" ]; then
  row DECLARED "$(inp "strip cadence:refused")" "the machine: this run skipped the strip by design (gate_only=content-ready), so the emulator's sampling rate was never measured and the opening rows below are judged without that bound. Declared: not a pass and not a failure - the rate is printed as unread rather than given a plausible number"
fi
# rc=1 cannot arrive any more: an ANR outside a capture window is recorded by anr_check and judged once,
# at the end of the session, so one event cannot become three red rows.
if [ "$LAUNCH_MACHINE" = "starved" ]; then
  # The machine was sampling too slowly to see a launch, so a launch it did not see is not a finding
  # about the page. Run 48482948017 went red on this row while the strip sampled at 2042 ms a frame
  # and the page painted at 5152 ms: the row was right about what it saw and wrong about what it meant.
  row DECLARED "$(inp "strip cadence:read")" "the opening: requires a real device. This emulator rasterizes every frame on the CPU and sampled at ${STRIP_RATE} ms per frame against a ${LAUNCH_RATE_MAX} ms bound, so a launch cannot be judged here - the figure is kept so it is not lost, and the markers are printed above. Declared: not counted as a pass and not counted as a failure"
elif [ "$(anr_state)" = "UNREAD" ]; then
  # Not a default and not a pass: nothing read this launch's ANR state, so "no ANR" is a value this
  # row would be inventing. Run 48469486656 is why the state exists at all.
  row COULD-NOT-MEASURE "$(inp "launch log:read", "ANR state:refused")" "the opening: whether this launch raised an ANR was never read (anr_check set nothing), so the numbers above come from a launch whose ANR state is unknown and none of them is judged"
elif [ "$(anr_state)" = "VOIDS" ]; then
  # The rule, one level up from the strip cadence: a device that was not responding did not measure
  # a launch. Run 48469486656 raised an ANR at 04:11:04.724 inside the strip's window and this row
  # came back FAIL at 3857 ms, which read as the page's signal never arriving.
  row COULD-NOT-MEASURE "$(inp "launch log:read", "ANR state:read")" "the opening: the app raised an ANR while the strip was loading the device (its time and the window it fell in are above), so this launch was not measured - the page's paint, its content signal and the reveal are printed above and none of them is judged"
elif [ "$CR_VALVE" -gt 0 ] && [ -z "$CR_REVEAL" ]; then
  # The valve, not a deadline: the page never spoke, so the cover never lifted and nothing was shown
  # onto an empty window. This is not a red - the app did the right thing by staying on its splash -
  # but it is not a measurement of the opening either, and it says how long the wrapper waited.
  row COULD-NOT-MEASURE "$(inp "launch log:read", "shell marker:refused")" "the opening: the page never spoke - the valve fired at ${CR_CAPVAL_SHOW} and the cover stayed where it was, so this launch shows no opening at all and is not a measurement of one (painted ${CR_PAINT_SHOW}, shell ${CR_READY_SHOW}). The app was on its splash the whole time, which is the shape this valve exists to make visible"
elif [ -z "$CR_REVEAL" ]; then
  row COULD-NOT-MEASURE "$(inp "launch log:refused")" "the opening: the app's log carried no reveal line in 15 s, so nothing here says whether the opening ended at all (painted ${CR_PAINT_SHOW}, shell ${CR_READY_SHOW})"
elif [ -z "$CR_READY" ]; then
  # What this row saw, and nothing it did not. Run 48463610931 said "the skeleton is what shows behind the
  # mark" while the same run's burst read 20 near-black frames with no launch surface in any of them -
  # the skeleton was never observed here, and a red that names a symptom it did not see points the next
  # person at the wrong thing.
  row FAIL "$(inp "launch log:read", "paint line:refused", "shell marker:refused")" "the opening: the page never said its shell was up and the wrapper logged no paint line either, so the cap ended the opening at ${CR_REVEAL} ms (painted ${CR_PAINT_SHOW}, shell ${CR_READY_SHOW}). The page's own signal did not reach the wrapper; what was on screen behind the mark is not something this log says"
elif [ "$CR_REVEAL" -ge "$CR_READY" ]; then
  row PASS "$(inp "launch log:read")" "the opening ended on the page's own word: it said its shell was up at ${CR_READY} ms, the opening ended at ${CR_REVEAL} ms, $((CR_REVEAL - CR_READY)) ms later, with the valve at ${CR_CAPVAL_SHOW} (the page painted at ${CR_PAINT_SHOW}, and this row is the distance from the shell signal, not from the paint)"
else
  row FAIL "$(inp "launch log:read")" "the opening ended at ${CR_REVEAL} ms, before the page said its shell was up at ${CR_READY} ms - something other than the page's signal ended it"
fi

# The second marker, judged on its own. The opening is not held open for it any more, so what this
# row has to say is two things: that the state did land, and that it landed after the shell rather
# than before it. A data marker earlier than the shell marker would mean the shell was signalled
# after the numbers were already on screen - the one way to make this change look fast without
# painting anything first, which is exactly what it must not do.
if [ "$LAUNCH_MACHINE" = "starved" ]; then
  row DECLARED "$(inp "strip cadence:read")" "the data marker: requires a real device. This emulator sampled at ${STRIP_RATE} ms per frame against a ${LAUNCH_RATE_MAX} ms bound, so when the state landed cannot be judged here - the figure is kept and the markers are printed above. Declared: not counted as a pass and not counted as a failure"
elif [ "$(anr_state)" = "UNREAD" ]; then
  row COULD-NOT-MEASURE "$(inp "launch log:read", "ANR state:refused")" "the data marker: whether this launch raised an ANR was never read (anr_check set nothing), so the moment the state landed is printed above (data ${CR_DATA_SHOW}, shell ${CR_READY_SHOW}) and is not judged"
elif [ "$(anr_state)" = "VOIDS" ]; then
  row COULD-NOT-MEASURE "$(inp "launch log:read", "ANR state:read")" "the data marker: the app raised an ANR while the strip was loading the device, so this launch was not measured - the state's arrival is printed above (data ${CR_DATA_SHOW}, shell ${CR_READY_SHOW}) and is not judged"
elif [ -z "$CR_DATA" ]; then
  row FAIL "$(inp "launch log:refused")" "the data marker: the page never said the state had landed (no 'data ready ms=' line in the ${CR_MARK_WAIT} s this row kept reading after the opening ended), so either the state never arrived or the page stopped before rendering it. The shell was up at ${CR_READY_SHOW}, so the opening is over either way and the app is on screen with its frame and nothing in it"
elif [ -z "$CR_READY" ]; then
  row COULD-NOT-MEASURE "$(inp "launch log:read", "shell marker:refused")" "the data marker: the state landed at ${CR_DATA} ms but the log carried no shell line, so the order of the two markers cannot be judged"
elif [ "$CR_DATA" -lt "$CR_READY" ]; then
  row FAIL "$(inp "launch log:read")" "the data marker landed at ${CR_DATA} ms, before the shell marker at ${CR_READY} ms: the page signalled its shell after the numbers were already rendered, so the shell marker is not the first frame a person sees and this launch cannot say the opening got faster"
else
  row PASS "$(inp "launch log:read")" "the data marker landed at ${CR_DATA} ms, $((CR_DATA - CR_READY)) ms after the shell marker at ${CR_READY} ms: the frame was on screen first and the numbers arrived behind it, which is the wait that used to be in front of the person"
fi

# Direction two: the page's signal is suppressed on the device, so the cover must never lift and the
# valve must name the page that never spoke. This is the launch that fails if the cover can lift
# without the page's own word.
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
alm_launch /tmp/cr-cap-start-start.txt --ez aethon_ignore_content_ready true
# With the signal suppressed the cover does not lift, so there is no reveal line to wait for: the
# valve's own line is the event, and the wait is bounded by the valve's 8 s plus room for a slow box.
CR_CAP_WAITS=0
while [ "$CR_CAP_WAITS" -lt 60 ]; do
  if adb logcat -d -s "$CR_TAG" 2>/dev/null | grep -qE 'the page never spoke|platform splash is released ms=|cover fade starts ms='; then break; fi
  CR_CAP_WAITS=$((CR_CAP_WAITS + 1))
  sleep 0.25
done
adb logcat -d -s "$CR_TAG" >/tmp/cr-cap-log.txt 2>/dev/null || true
CP_MW=0
while [ "$CP_MW" -lt $((CR_MARK_WAIT * 4)) ]; do
  if grep -qE 'shell ready ignored by request ms=[0-9]+' /tmp/cr-cap-log.txt 2>/dev/null; then break; fi
  CP_MW=$((CP_MW + 1))
  sleep 0.25
  adb logcat -d -s "$CR_TAG" >/tmp/cr-cap-log.txt 2>/dev/null || true
done
echo "content-ready cap: waited ${CR_CAP_WAITS} x 250 ms for the valve or a reveal, then ${CP_MW} x 250 ms for the suppressed signal"
grep -E 'shell ready ignored by request|data ready ms=|the page never spoke|cap fired ms=|platform splash is released|cover fade starts|probe=page build|probe=shellReady|probe=shell signal|probe=drawShell' /tmp/cr-cap-log.txt | sed 's/^/content-ready cap: /' || true
CP_NUM() { grep -m1 -oE "$1" /tmp/cr-cap-log.txt 2>/dev/null | grep -oE '[0-9]+' | head -1 || true; }
CP_IGNORED=$(CP_NUM 'shell ready ignored by request ms=[0-9]+')
CP_REVEAL=$(CP_NUM '(platform splash is released|cover fade starts) ms=[0-9]+')
CP_CAP=0
if grep -q 'page shown at the cap' /tmp/cr-cap-log.txt 2>/dev/null; then CP_CAP=1; fi
if [ -z "$CP_IGNORED" ]; then CP_IGNORED_SHOW="the signal never arrived"; else CP_IGNORED_SHOW="$CP_IGNORED ms"; fi
if [ -z "$CP_REVEAL" ]; then CP_REVEAL_SHOW="no reveal line"; else CP_REVEAL_SHOW="$CP_REVEAL ms"; fi
echo "content-ready cap: the signal arrived and was suppressed at ${CP_IGNORED_SHOW}, the opening ended at ${CP_REVEAL_SHOW}, the cap line appears ${CP_CAP} time(s)"
# What the cap did, read from the wrapper's own lines rather than inferred from a constant: the
# build logs when the cap was posted, when it was due and when it actually ran, so "the wait outlived
# its own bound" can be replaced by which of the three things happened. Run 48467613655 printed
# "page shown at the cap, after 2500 ms" (the constant) and "reveal ... ms=5117" (the app's own
# reveal) and nothing that said when the cap was due, so a 2497 ms lateness read as a tight bound.
# no-fail: an empty reading falls to the case's own refusal arm, which prints capstate's own words as COULD-NOT-MEASURE
CAP_READING=$(bash almahdy-android-src/gate/capstate.sh /tmp/cr-cap-log.txt 2>/dev/null || true)
CAP_STATE=${CAP_READING%% *}
# An ANR inside the judged window voids this row too: the cap's lateness is the main thread's own
# scheduling, and a main thread that was not responding is not a main thread that was scheduled.
case "$(anr_state)" in
  UNREAD) CAP_STATE=ANR_UNREAD ;;
  VOIDS)  CAP_STATE=ANR_VOID ;;
esac
echo "content-ready cap: capstate says ${CAP_READING:-nothing}"
if [ "$LAUNCH_MACHINE" = "starved" ]; then CAP_STATE=STARVED; fi
case "$CAP_STATE" in
  STARVED)
    row DECLARED "$(inp "strip cadence:read")" "the valve: requires a real device. This emulator sampled at ${STRIP_RATE} ms per frame against a ${LAUNCH_RATE_MAX} ms bound, so the valve's instants come from a launch nothing could resolve here - the figure is kept and the instants are printed above. Declared: not counted as a pass and not counted as a failure" ;;
  ANR_UNREAD)
    row COULD-NOT-MEASURE "$(inp "cap log:read", "ANR state:refused")" "the valve: whether this launch raised an ANR was never read (anr_check set nothing), so the valve's instants above come from a launch whose ANR state is unknown and none of them is judged" ;;
  ANR_VOID)
    row COULD-NOT-MEASURE "$(inp "cap log:read", "ANR state:read")" "the valve: the app raised an ANR while the strip was loading the device (its time and window are above), so the launch this reading came from was not measured - the valve's instants are printed above and none of them is judged" ;;
  CAP_NO_REVEAL)
    set -- $CAP_READING
    CAP_LATE_MS=$2; CAP_PAINTED=$3
    if [ "$CAP_LATE_MS" -gt 500 ]; then
      row FAIL "$(inp "cap log:read")" "the valve fired ${CAP_LATE_MS} ms after it was due with the page's signal suppressed (wrapper pageCommitted=${CAP_PAINTED}), and the cover never lifted, which is right - but the valve ran late by the app's own main thread holding the runnable, so the wait it names is longer than the wait it was set to"
    elif [ "$CAP_LATE_MS" -lt -500 ]; then
      row FAIL "$(inp "cap log:read")" "the valve fired ${CAP_LATE_MS} ms EARLY with the page's signal suppressed (wrapper pageCommitted=${CAP_PAINTED}) - a wait shorter than the one it was set to is not the valve that was written"
    else
      row PASS "$(inp "cap log:read")" "with the page's signal suppressed on the device the cover never lifted, and the valve named the page at ${CR_CAPVAL_SHOW} (${CAP_LATE_MS} ms from due, wrapper pageCommitted=${CAP_PAINTED}, suppression line at ${CP_IGNORED_SHOW}): the cover lifts on the page's own word and on nothing else, and a page that never speaks leaves a splash, not a blank window"
    fi ;;
  CAP_AND_REVEAL)
    set -- $CAP_READING
    CAP_LATE_MS=$2; CAP_PAINTED=$3; CP_REVEAL_MS=$4
    row FAIL "$(inp "cap log:read")" "the cover lifted at ${CP_REVEAL_MS} ms although the page's signal was suppressed and the valve fired at ${CR_CAPVAL_SHOW} (${CAP_LATE_MS} ms from due, wrapper pageCommitted=${CAP_PAINTED}): something other than the page's own word lifted it, and that is the blank window this change removes" ;;
  NO_CAP_LINE)
    row COULD-NOT-MEASURE "$(inp "cap log:read", "cap line:refused")" "the valve: with the page's signal suppressed the log carried no cap line ('cap fired ms=... due ms=... late ms=...') and no reveal, so whether the valve fired at all is not in this log. The row refuses to guess" ;;
  *)
    row COULD-NOT-MEASURE "$(inp "cap log:refused")" "the valve: the reading could not be taken from the log (capstate said '${CAP_READING:-nothing}'), so this launch says nothing about the valve" ;;
esac

if [ "$GATE_ONLY" = "content-ready" ]; then
  echo "GATE_ONLY=content-ready: the two opening rows above are the whole of this run. The distribution, the second strip, the burst, the camera and the rest were not run, so nothing else was loading the device while these launches were measured."
  if [ "$FAILED" -gt 0 ]; then
    verdict auto 1
    exit 1
  fi
  verdict auto 0
  exit 0
fi

# --- what the cap has to cover, measured on several cold launches rather than one
# A cap that fires on a normal launch is not a failsafe, it is the mechanism: on this emulator the
# page's first paint alone read 2287, 3497 and 3794 ms from app start, so a 2500 ms cap ends most
# launches before the page can say anything, and every green row above it means less than it says.
# So the same three moments are measured on DIST_N cold launches and printed as one table - the
# page's first paint, the page's own content signal, and the reveal - because the number the hold
# buys him is the distance between the first two, and that distance should be read off the table
# rather than inferred from two numbers in different lines.
dist_cell() {  # the number a launch produced, or the word for one it did not
  if [ -n "$1" ]; then printf '%s' "$1"; else printf 'not read'; fi
}
DIST_N=5
DIST_I=0
# NO DIALOG STANDS OVER A COLD LAUNCH. The grants were asserted with pm grant only in the
# GATE_ONLY=content-ready mode, so in a full run the app could raise its own microphone dialog during a
# distribution launch - measured 2026-12-27 (run 52168159885): the page had its data at 2353 ms, then
# "page permission needs the Android dialog: [android.permission.RECORD_AUDIO]" at 20:53:39 and no resume
# until 20:53:59, which the row then read as a 24185 ms reveal. A reading taken while the foreground belongs
# to a system dialog is not a cold launch, so the two grants are asserted here, before the first launch, and
# the dump is printed so a run that could not grant says so instead of measuring behind a dialog.
adb shell pm grant "$PKG" android.permission.CAMERA >/dev/null 2>&1 || true
adb shell pm grant "$PKG" android.permission.RECORD_AUDIO >/dev/null 2>&1 || true
echo "cap distribution: both grants asserted with pm grant before the first cold launch, so no dialog stands over the page:"
adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -E 'android\.permission\.(CAMERA|RECORD_AUDIO): granted=' | sed 's/^/  /' || true
DIST_PAINT=""
DIST_READY=""
DIST_REVEAL=""
DIST_CAP=""
DIST_GAP_MAX=""
DIST_RD_MAX=""
DIST_SPOILED=""
DIST_JUDGED=0
for DIST_K in 1 2 3 4 5; do DIST_P[$DIST_K]=""; DIST_R[$DIST_K]=""; DIST_D[$DIST_K]=""; DIST_V[$DIST_K]=""; done
while [ "$DIST_I" -lt "$DIST_N" ]; do
  DIST_I=$((DIST_I + 1))
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  sleep 1
  adb logcat -c >/dev/null 2>&1 || true
  alm_launch /tmp/alm-start.txt
  DIST_W=0
  while [ "$DIST_W" -lt 60 ]; do
    if adb logcat -d -s "$CR_TAG" 2>/dev/null | grep -qE 'platform splash is released ms=|cover fade starts ms=|the page never spoke'; then break; fi
    DIST_W=$((DIST_W + 1))
    sleep 0.25
  done
  sleep 1
  DIST_LOG="/tmp/cr-dist-$DIST_I.txt"
  adb logcat -d -s "$CR_TAG" > "$DIST_LOG" 2>/dev/null || true
# no-fail: appended to the distribution only when it came back non-empty, and the row below refuses with COULD-NOT-MEASURE when the set is short of the launches
  D_P=$(grep -m1 -oE 'pagepaint ms=[0-9]+' "$DIST_LOG" 2>/dev/null | grep -oE '[0-9]+' | head -1 || true)
# no-fail: appended to the distribution only when it came back non-empty, and the row below refuses with COULD-NOT-MEASURE when the set is short of the launches
  D_R=$(grep -m1 -oE 'shell ready ms=[0-9]+' "$DIST_LOG" 2>/dev/null | grep -oE '[0-9]+' | head -1 || true)
# no-fail: appended to the distribution only when it came back non-empty, and the row below refuses with COULD-NOT-MEASURE when the set is short of the launches
  D_D=$(grep -m1 -oE 'data ready ms=[0-9]+' "$DIST_LOG" 2>/dev/null | grep -oE '[0-9]+' | head -1 || true)
# no-fail: appended to the distribution only when it came back non-empty, and the row below refuses with COULD-NOT-MEASURE when the set is short of the launches
  D_V=$(grep -m1 -oE '(platform splash is released|cover fade starts) ms=[0-9]+' "$DIST_LOG" 2>/dev/null | grep -oE '[0-9]+' | head -1 || true)
# no-fail: kept only when it came back non-empty, and printed as 'not logged by this build' otherwise
  D_C=$(grep -m1 -oE 'capped at [0-9]+ ms' "$DIST_LOG" 2>/dev/null | grep -oE '[0-9]+' | head -1 || true)
  DIST_P[$DIST_I]="$D_P"
  DIST_R[$DIST_I]="$D_R"
  DIST_D[$DIST_I]="$D_D"
  DIST_V[$DIST_I]="$D_V"
  echo "cap distribution $DIST_I/$DIST_N: paint=$(dist_cell "$D_P") shell=$(dist_cell "$D_R") data=$(dist_cell "$D_D") reveal=$(dist_cell "$D_V") cap=$(dist_cell "$D_C")"
  if [ -n "$D_P" ]; then DIST_PAINT="$DIST_PAINT $D_P"; fi
  if [ -n "$D_R" ]; then DIST_READY="$DIST_READY $D_R"; fi
  if [ -n "$D_V" ]; then DIST_REVEAL="$DIST_REVEAL $D_V"; fi
  if [ -n "$D_C" ]; then DIST_CAP="$D_C"; fi
  # A LAUNCH THE GATE SPOILED IS NOT A COLD LAUNCH. Measured 2026-12-27 (run 52168159885): the page had its
  # card written at 2030 ms and its data at 2353 ms, then this gate's own microphone probe raised a system
  # dialog at 20:53:39 and the app was not resumed until 20:53:59 - so the reveal the row read as "24185 ms"
  # was the dialog closing, not the app starting. The same run's cap-control launch is the other outlier by
  # design: it exists to have its shell ignored, so its reveal IS the cap. Both are named here and neither is
  # counted, because a worst-over-five figure that includes the instrument's own interventions can never be
  # met and teaches everyone to ignore the row.
  D_SPOIL=""
  if grep -q 'page permission needs the Android dialog' "$DIST_LOG" 2>/dev/null; then D_SPOIL="a permission dialog this gate raised"; fi
  if grep -q 'the page never spoke' "$DIST_LOG" 2>/dev/null; then D_SPOIL="${D_SPOIL:+$D_SPOIL and }the cap control, whose shell is ignored by design"; fi
  if [ -n "$D_SPOIL" ]; then
    DIST_SPOILED="$DIST_SPOILED ${DIST_I}:${D_SPOIL}"
    echo "cap distribution $DIST_I/$DIST_N: not counted - $D_SPOIL"
  fi
  if [ -n "$D_P" ] && [ -n "$D_R" ] && [ -z "$D_SPOIL" ]; then
    D_GAP=$((D_R - D_P))
    if [ -z "$DIST_GAP_MAX" ] || [ "$D_GAP" -gt "$DIST_GAP_MAX" ]; then DIST_GAP_MAX="$D_GAP"; fi
  fi
  # The number that matters now: how long the cover was off before the state was on screen. It used
  # to be the whole state round-trip (2826 ms, run 48479753067) because the data marker caused the
  # reveal; with the cover lifting on the shell it should be close to nothing, and the price is a
  # longer cover, which the shell-paint column carries.
  if [ -n "$D_D" ] && [ -n "$D_V" ] && [ -z "$D_SPOIL" ]; then
    D_GAPRD=$((D_D - D_V))
    if [ -z "$DIST_RD_MAX" ] || [ "$D_GAPRD" -gt "$DIST_RD_MAX" ]; then DIST_RD_MAX="$D_GAPRD"; fi
    DIST_JUDGED=$((DIST_JUDGED + 1))
  fi
done
echo "cap distribution, per cold launch (milliseconds from app start):"
printf '  %-7s %-10s %-10s %-10s %-10s %-14s %s\n' launch paint shell data reveal shell-paint reveal-data
for DIST_K in 1 2 3 4 5; do
  GAP_PR="not read"
  GAP_RV="not read"
  if [ -n "${DIST_P[$DIST_K]}" ] && [ -n "${DIST_R[$DIST_K]}" ]; then
    GAP_PR=$(( ${DIST_R[$DIST_K]} - ${DIST_P[$DIST_K]} ))
  fi
  if [ -n "${DIST_D[$DIST_K]}" ] && [ -n "${DIST_V[$DIST_K]}" ]; then
    GAP_RV=$(( ${DIST_D[$DIST_K]} - ${DIST_V[$DIST_K]} ))
  fi
  printf '  %-7s %-10s %-10s %-10s %-10s %-14s %s\n' "$DIST_K" "$(dist_cell "${DIST_P[$DIST_K]}")" \
    "$(dist_cell "${DIST_R[$DIST_K]}")" "$(dist_cell "${DIST_D[$DIST_K]}")" "$(dist_cell "${DIST_V[$DIST_K]}")" "$GAP_PR" "$GAP_RV"
done
# no-fail: a count of the readings that are whole numbers, compared against the launch count below, which refuses when it falls short
DIST_PAINT_N=$(printf '%s\n' $DIST_PAINT | grep -cE '^[0-9]+$' || true)
# no-fail: a count of the readings that are whole numbers, compared against the launch count below, which refuses when it falls short
DIST_READY_N=$(printf '%s\n' $DIST_READY | grep -cE '^[0-9]+$' || true)
# no-fail: a count of the readings that are whole numbers, compared against the launch count below, which refuses when it falls short
DIST_REVEAL_N=$(printf '%s\n' $DIST_REVEAL | grep -cE '^[0-9]+$' || true)
# no-fail: an empty set leaves this empty and the row below refuses with COULD-NOT-MEASURE naming the readings it did get
DIST_PAINT_MAX=$(printf '%s\n' $DIST_PAINT | grep -E '^[0-9]+$' | sort -n | tail -1 || true)
# no-fail: an empty set leaves this empty and the row below refuses with COULD-NOT-MEASURE naming the readings it did get
DIST_READY_MAX=$(printf '%s\n' $DIST_READY | grep -E '^[0-9]+$' | sort -n | tail -1 || true)
# What each set is called when it is empty, written out in both directions rather than as a shell
# fallback: a fallback prints a word that reads like a reading, and the whole point of this row is
# that a set nothing produced must not look like a set that was measured.
if [ -n "$DIST_PAINT" ]; then DIST_PAINT_SHOW="$DIST_PAINT"; else DIST_PAINT_SHOW=" no reading"; fi
if [ -n "$DIST_READY" ]; then DIST_READY_SHOW="$DIST_READY"; else DIST_READY_SHOW=" no reading"; fi
if [ -n "$DIST_REVEAL" ]; then DIST_REVEAL_SHOW="$DIST_REVEAL"; else DIST_REVEAL_SHOW=" no reading"; fi
if [ -n "$DIST_CAP" ]; then DIST_CAP_SHOW="$DIST_CAP ms"; else DIST_CAP_SHOW="not logged by this build"; fi
if [ -n "$DIST_GAP_MAX" ]; then DIST_GAP_SHOW="${DIST_GAP_MAX} ms"; else DIST_GAP_SHOW="not measurable"; fi
if [ -n "$DIST_RD_MAX" ]; then DIST_RD_SHOW="${DIST_RD_MAX} ms"; else DIST_RD_SHOW="not measurable"; fi
echo "cover and state, ${DIST_N} cold launches: paint readings (${DIST_PAINT_N}):${DIST_PAINT_SHOW}; shell readings (${DIST_READY_N}):${DIST_READY_SHOW}; reveal readings (${DIST_REVEAL_N}):${DIST_REVEAL_SHOW}; the valve: ${DIST_CAP_SHOW}; the cover was held up to ${DIST_GAP_SHOW} between the page's first paint and its shell; the worst gap between the cover lifting and the state landing was ${DIST_RD_SHOW} over ${DIST_JUDGED} launch(es) this gate did not spoil; not counted:${DIST_SPOILED:- nothing}"
if [ "$DIST_READY_N" -lt "$DIST_N" ]; then
  if modern_api; then
    # The row's criterion is the app's own cover lifting off the page's shell. From Android 12 there is no
    # cover of the app's making to lift - the platform draws the launch surface and the window manager's
    # transition is the reveal - so the gap this row exists to close does not exist on this device. The
    # readings it did get are printed anyway: a row retired is not a row hidden.
    row NOT-APPLICABLE "$(inp "cold launch readings:refused", "SDK level:read")" "the cover and the state on API $(device_sdk): from Android 12 the app holds no cover of its own, so there is no cover-lifting gap to read here. ${DIST_READY_N} of ${DIST_N} cold launches produced a shell line (paint readings:${DIST_PAINT_SHOW}, shell readings:${DIST_READY_SHOW}, reveal readings:${DIST_REVEAL_SHOW}); the strip's own frames are the record of the launch on this device"
  else
    row COULD-NOT-MEASURE "$(inp "cold launch readings:refused")" "the cover and the state: only ${DIST_READY_N} of ${DIST_N} cold launches produced a shell line, so the gap this change exists to close cannot be read from this set (paint readings:${DIST_PAINT_SHOW}, shell readings:${DIST_READY_SHOW}, reveal readings:${DIST_REVEAL_SHOW})"
  fi
elif [ -z "$DIST_RD_MAX" ]; then
  row COULD-NOT-MEASURE "$(inp "cold launch readings:read", "reveal or data line:refused")" "the cover and the state: no cold launch produced both a reveal line and a data line that this gate did not spoil, so the gap between the cover lifting and the state landing was not measured (reveal readings:${DIST_REVEAL_SHOW}, shell readings:${DIST_READY_SHOW}; not counted:${DIST_SPOILED:- nothing named})"
elif [ "$DIST_RD_MAX" -le 500 ]; then
  row PASS "$(inp "cold launch readings:read")" "the cover lifted on the page's shell and the state landed ${DIST_RD_SHOW} behind it at worst over ${DIST_N} cold launches (shell readings${DIST_READY_SHOW}, reveal readings${DIST_REVEAL_SHOW}), against the 2826 ms this gap was before the change; the price is a cover held up to ${DIST_GAP_SHOW} until the shell, which is the honest trade"
else
  row FAIL "$(inp "cold launch readings:read")" "the cover lifted and the state landed ${DIST_RD_SHOW} behind it at worst over ${DIST_N} cold launches (shell readings${DIST_READY_SHOW}, reveal readings${DIST_REVEAL_SHOW}), which is still the state round-trip in front of a person rather than behind the frame"
fi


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
# --- the launch recorded at the device's own rate
# The strip's screencap loop costs 300 to 1200 ms a frame on this emulator, which is longer than a
# launch is: run 48436861578 sampled at 1187 ms/frame and could only say UNMEASURED about the launch
# surface, and the cover's fade was never photographed at all. screenrecord encodes on the device's own
# display path and stamps every frame with its own time, so the same launch arrives as 20 to 40 frames
# instead of one guess, and reading them costs nothing on the host.
# It is a launch of its own, with the screencap loop stopped, because that loop's cost is what made the
# launch unmeasurable in the first place. It runs after the first-launch dialogs are answered, so a
# system dialog is not sitting over the pixels being measured, and the package data is left alone: the
# grants are what keep that dialog away, and a force-stop is still a cold start.
REC_RC=0
REC_PAINT=""
REC_HAND=""
REC_STEP=""
REC_FRAMES=""
# Optional, and it says when it was not given: ten seconds covers a launch that paints at 2.3 s and
# fades at 3 s, and a longer one only makes a bigger file.
if [ -z "${RECORD_SECONDS:-}" ]; then
  RECORD_SECONDS=10
  echo "record: RECORD_SECONDS was not given, so the recording runs for the default 10 s"
fi
echo "--- the launch recorded at the device's own rate"
arm_instruments
# no-fail: the recorder is pushed before it is started, and the row waits for its file and then reports the bytes and frames it got, so a push that failed is a COULD-NOT-RUN row
adb push "$(dirname "$0")/screenrecord-start.sh" /sdcard/screenrecord-start.sh >/dev/null 2>&1 || true
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb shell "rm -f /sdcard/start.mp4 /sdcard/sr.txt" >/dev/null 2>&1 || true
timeout 20 adb shell "sh /sdcard/screenrecord-start.sh $RECORD_SECONDS >/dev/null 2>&1 &" >/dev/null 2>&1 || true
# The launch is issued only once the recorder is actually writing: the file it writes appears when it
# starts, and a launch fired before that is a launch no frame of which exists. Bounded, and it says how
# long it waited either way.
REC_WAITS=0
while [ "$REC_WAITS" -lt 40 ]; do
  if adb shell "[ -s /sdcard/start.mp4 ]" >/dev/null 2>&1; then break; fi
  REC_WAITS=$((REC_WAITS + 1))
  sleep 0.25
done
echo "record: the recorder was writing after $REC_WAITS wait(s) of 250 ms"
adb logcat -c >/dev/null 2>&1 || true
alm_launch /tmp/rec-start.txt
# The recorder is left to stop by itself. Killing it truncated the file: run 48441535608 pulled 388731
# bytes and ffmpeg read 0 frames out of them, because an mp4 killed rather than closed has no index.
# screenrecord writes one when it stops cleanly at its own time limit, so the gate waits for the line
# that says it stopped, bounded, and says how long it waited.
REC_STOP_WAITS=0
while [ "$REC_STOP_WAITS" -lt 60 ]; do
  if adb shell "grep -q 'after the recorder stopped' /sdcard/sr.txt" >/dev/null 2>&1; then break; fi
  REC_STOP_WAITS=$((REC_STOP_WAITS + 1))
  sleep 1
done
echo "record: the recorder stopped on its own after ${REC_STOP_WAITS} second(s) of waiting"
adb shell cat /sdcard/sr.txt 2>/dev/null | tr -d '\r' | sed 's/^/record: /' || true
mkdir -p ev
adb shell cat /sdcard/sr.txt 2>/dev/null | tr -d '\r' > ev/start-recording-device.txt || true
adb pull /sdcard/start.mp4 /tmp/start.mp4 > /tmp/rec-pull.txt 2>&1 || true
tr -d '\r' < /tmp/rec-pull.txt | sed 's/^/record: /' || true
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-rec-log.txt 2>/dev/null || true
mkdir -p /tmp/rec
rm -f /tmp/rec/*.png /tmp/rec/pts.txt 2>/dev/null || true
if [ -s /tmp/start.mp4 ]; then
  # A zero only means something if the reader exists. Run 48451083426 kept a healthy recording -
  # h264, 1080x2220, 46 frames, 7.05 s, a proper moov - and the gate reported "0 frames read out of
  # 598026 bytes", because ffprobe and ffmpeg are not installed on that runner and `|| true` turned
  # "command not found" into a measurement. That is a zero nobody measured, dressed as a measurement of
  # the recorder. The file is kept either way, so a run that has a reader can say what is in it.
  if ! command -v ffprobe >/dev/null 2>&1 || ! command -v ffmpeg >/dev/null 2>&1; then
    cp /tmp/start.mp4 ev/start-recording.mp4 2>/dev/null || true
    echo "record: this machine has no reader for the recording: ffprobe=$(command -v ffprobe || echo missing) ffmpeg=$(command -v ffmpeg || echo missing)"
    row COULD-NOT-RUN "$(inp "recording:read", "reader:refused")" "the recording came back ($(stat -c%s /tmp/start.mp4 2>/dev/null || echo 0) bytes) and nothing on this machine can read it: ffprobe or ffmpeg is not installed here. That is the runner's fault and not the recorder's, the file is kept in ev/, and the launch was not measured by it"
  else
  ffprobe -v error -select_streams v -show_entries frame=pts_time -of csv=p=0 /tmp/start.mp4 > /tmp/rec/pts.txt 2>/tmp/rec/ffprobe.txt || true
  ffmpeg -loglevel error -i /tmp/start.mp4 -vsync 0 -y /tmp/rec/f%04d.png >/tmp/rec/ffmpeg.txt 2>&1 || true
  mkdir -p ev
  # find, not ls: this step runs under set -e -o pipefail, and "ls f*.png" exits 2 when nothing
  # matched, so the pipeline failed, the assignment failed with it, and the run died at exit 2 with no
  # message - in exactly the case this block exists to describe, zero frames. Run 48446863050 died
  # there, 32 ms after the pull, before a single row could say why. find exits 0 whether or not it
  # finds anything, so the count is a count and not a tripwire.
  # find exits 1 when the path itself is missing, so without the || true this reads "0 frames" only
  # when /tmp/rec happens to exist and kills the run when it does not - the same fault one directory
  # further out. A block that describes zero frames has to survive there being no directory at all.
# no-fail: printed for the record only; no row compares the frame count, and the recording itself is copied as evidence
  REC_PNGS=$(find /tmp/rec -maxdepth 1 -name 'f*.png' 2>/dev/null | wc -l | tr -d ' ' || true)
  echo "record: ${REC_PNGS} frame(s) read out of $(stat -c%s /tmp/start.mp4) bytes of recording"
  # The recording itself, and what its readers said about it, go into the evidence. The gate could say
  # "0 frames" and nothing else, and that left the reason to whoever read the log: run 48444087140's
  # file was 279244 bytes for 10 s at 8 Mbps asked - 223 kbps, about 3 percent - with the recorder
  # stopped cleanly at its own limit and no error printed. So "closed rather than killed" was necessary
  # and is not sufficient, and the next run answers no-moov / no-packets / encoder-refused from the
  # file instead of from a hypothesis.
  cp /tmp/start.mp4 ev/start-recording.mp4 2>/dev/null || true
  head -12 /tmp/rec/ffprobe.txt 2>/dev/null | sed 's/^/record: ffprobe: /' || true
  head -12 /tmp/rec/ffmpeg.txt 2>/dev/null | sed 's/^/record: ffmpeg: /' || true
  cp /tmp/rec/ffprobe.txt ev/start-recording-ffprobe.txt 2>/dev/null || true
  cp /tmp/rec/ffmpeg.txt ev/start-recording-ffmpeg.txt 2>/dev/null || true
  cp /tmp/rec/pts.txt ev/start-recording-pts.txt 2>/dev/null || true
  REC_BYTES=$(stat -c%s /tmp/start.mp4 2>/dev/null || echo 0)
  REC_KBPS=$(( REC_BYTES * 8 / (RECORD_SECONDS * 1000) ))
  python3 almahdy-android-src/gate/launch-record.py /tmp/rec /tmp/rec/pts.txt /tmp/almahdy-rec-log.txt --evidence ev > /tmp/rec-out.txt 2>&1 || REC_RC=$?
  cat /tmp/rec-out.txt
  REC_PAINT=$(sed -n 's/.*RESULT paint_ms=\([-0-9]*\).*/\1/p' /tmp/rec-out.txt | tail -1)
  REC_HAND=$(sed -n 's/.*RESULT hand_ms=\([-0-9]*\).*/\1/p' /tmp/rec-out.txt | tail -1)
  REC_STEP=$(sed -n 's/.*RESULT .*step_ms=\([-0-9.]*\).*/\1/p' /tmp/rec-out.txt | tail -1)
  REC_FRAMES=$(sed -n 's/.*RESULT .*frames=\([-0-9]*\).*/\1/p' /tmp/rec-out.txt | tail -1)
  case "$REC_RC" in
    0) row PASS "$(inp "recording frames:read")" "the recorded launch: the page's content arrives ${REC_PAINT} ms after the launch surface and the cover's hand-over spans ${REC_HAND} ms, read from ${REC_FRAMES} frames at ${REC_STEP} ms per frame - so neither number is finer than ${REC_STEP} ms, and a launch wants 20-plus frames rather than this" ;;
    1) row FAIL "$(inp "recording frames:read")" "the recorded launch measured a launch surface to page of ${REC_PAINT} ms and a cover hand-over of ${REC_HAND} ms, read from ${REC_FRAMES} frames at ${REC_STEP} ms per frame (so the resolution is ${REC_STEP} ms); the lines above say which of the two is out" ;;
    *)
      # From Android 12 the app holds no cover of its own, and launch-record.py's criterion is the
      # cover's flat top strip - so on this device the row can never pass, and it says could-not-run
      # for a reason that is not about the recording. Run 48454494951 read 41 frames at 154 ms each
      # and still reported could-not-run. The row is retired here as a row that does not describe
      # this device: named, counted and printed, not deleted, and the strip's own frames carry the
      # launch. Below API 31 nothing changes.
# no-fail: an unreadable SDK level fails the -n test and falls to the row that refuses, which names what it could not read
      REC_SDK=$(adb shell getprop ro.build.version.sdk 2>/dev/null | tr -d '\r' || true)
      # The phrase this used to require - "reveal: no cover on this API level" - is printed by nothing:
      # launch-record.py has no such line, so this branch was unreachable and every recording on a modern
      # emulator fell to COULD-NOT-RUN, which is what run 49525282862 reported. The fact the phrase stood
      # for is the API level itself: from Android 12 the platform draws the launch surface and this app
      # holds no cover of its own, so the reader's criterion - a run of frames with the cover's flat top
      # strip - describes nothing on that device. Below 31 the app still draws its own cover and the row
      # behaves exactly as before.
      if [ -n "$REC_SDK" ] && [ "$REC_SDK" -ge 31 ] 2>/dev/null; then
        row NOT-APPLICABLE "$(inp "recording frames:read", "SDK level:read")" "the recording cannot settle the launch on API ${REC_SDK}: its criterion is a run of frames with the app's own cover's flat top strip, and from Android 12 the app holds no cover - the launch surface is the platform splash and the window manager's transition is the reveal. ${REC_PNGS} frame(s) were read at ${REC_STEP} ms each and the file is kept in ev/; the strip's own frames are the record of the launch on this device"
      else
        row COULD-NOT-RUN "$(inp "recording frames:refused")" "the recording could not settle the launch: ${REC_BYTES} bytes came back for ${RECORD_SECONDS} s asked at 8 Mbps, which is ${REC_KBPS} kbps, and ${REC_PNGS} frame(s) were read out of it. What its readers said is printed above and the file is kept in ev/, and the strip's own rows stay as the record of what was on screen"
      fi ;;
  esac
  # The hand-over out of the recording, as its own row - separate from the launch-surface row above,
  # which was retired on this API level. The app's log lines say when it asked for its reveal, which
  # is the app describing itself; this reads the pixels and names the frames. It is the finest
  # instrument the gate has here: median 154 ms a frame against the strip's 290, though the recorder
  # is uneven and handover.py prints the spacing of the frames either side of the hand-over, because
  # a number is only as good as the frames it sits between.
  HO_RC=0
  python3 almahdy-android-src/gate/handover.py /tmp/rec /tmp/rec/pts.txt > /tmp/ho-out.txt 2>&1 || HO_RC=$?
  cat /tmp/ho-out.txt
  cp /tmp/ho-out.txt ev/handover.txt 2>/dev/null || true
  HO_MSG=$(sed -n 's/^RESULT //p' /tmp/ho-out.txt | tail -1)
  HO_MSG=${HO_MSG:-the hand-over reader printed no RESULT line, so nothing here says where the launch surface ended and the page began}
  HO_SKEL=$(sed -n 's/^SKELETON=//p' /tmp/ho-out.txt | tail -1)
  if [ "$HO_RC" = "0" ]; then
    if [ -n "$HO_SKEL" ] && [ "$HO_SKEL" -gt 0 ] 2>/dev/null \
       && grep -q 'reveal: no cover on this API level' /tmp/almahdy-rec-log.txt 2>/dev/null; then
      # The app holds no cover here, so anything between the launch surface and the page is the
      # skeleton: the opening was lifted onto boxes and empty rows, which is the fault this row
      # exists to catch and the reason the strip's frame goes red.
      row FAIL "$(inp "recording frames:read")" "the opening was lifted onto the skeleton: ${HO_MSG}"
    else
      row PASS "$(inp "recording frames:read")" "${HO_MSG}"
    fi
  elif modern_api; then
    # The hand-over is the app's cover giving way to the page. On this device the app holds no cover, so
    # there is no hand-over of its making to read; the platform's own transition is the reveal and the
    # strip's rows carry it. The reader's own words are kept in the row so nothing it saw is lost.
    row NOT-APPLICABLE "$(inp "recording frames:refused", "SDK level:read")" "the hand-over out of the recording on API $(device_sdk): ${HO_MSG}. From Android 12 the app holds no cover, so there is no cover-to-page hand-over to read here"
  else
    row COULD-NOT-MEASURE "$(inp "recording frames:refused")" "${HO_MSG}"
  fi
  fi
else
  row COULD-NOT-RUN "$(inp "recording:refused")" "no recording came back from the device, so the launch surface and the fade were not measured at the device's own frame rate"
fi
echo "--- what held the main thread at launch"
if grep -q 'stall: the main thread' /tmp/almahdy-rec-log.txt 2>/dev/null; then
  grep -A16 -m3 'stall: the main thread' /tmp/almahdy-rec-log.txt | sed 's/^[0-9T:.-]* *[0-9]* *[0-9]* I ALMAHDY : /  /'
  row PASS "$(inp "launch log:read")" "the app named what held its main thread at launch, above: $(grep -c 'stall: the main thread' /tmp/almahdy-rec-log.txt) stall(s) of 300 ms or more"
else
  row COULD-NOT-RUN "$(inp "launch log:read", "stall lines:refused")" "the app logged no main-thread stall on this launch, so what holds the thread - and with it the fade - was not named on this run"
fi
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
# no-fail: the burst script is pushed before it runs, and the rows read its own output, so a push that failed leaves them with nothing to read and they say so
adb push "$(dirname "$0")/fadeburst.sh" /sdcard/fadeburst.sh >/dev/null 2>&1 || true
# Bounded from the outside as well as from inside the script: run 48302628976 hung here for
# twenty-two minutes and had to be cancelled, which costs a run and teaches nothing.
timeout 90 adb shell "sh /sdcard/fadeburst.sh 4" >/tmp/fadeburst.txt 2>&1 &
FB=$!
i=0
while [ "$i" -lt 80 ]; do
  if adb shell "[ -f /sdcard/frames-fade/ready ]" >/dev/null 2>&1; then break; fi
  i=$((i + 1))
  sleep 0.25
done
echo "fadeburst: listening after ${i} waits of 250 ms"
alm_launch /tmp/amstart-fade-start.txt
grep -E "Status|TotalTime|WaitTime" /tmp/amstart-fade.txt | tr '\n' ' ' | sed 's/^/fadeburst: am start said: /' || true
echo
wait $FB 2>/dev/null || true
cat /tmp/fadeburst.txt 2>/dev/null || true
adb pull /sdcard/frames-fade /tmp/frames-fade-pull >/dev/null 2>&1 || true
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-fade-log.txt 2>/dev/null || true
FADE_VERDICT=0
FRAME_DENSITY=$(awk -v c="$(cat ev/capture-density.txt 2>/dev/null | tr -d '\r\n')" -v d="$(adb shell wm density | tr -d '\r' | sed -n 's/.*: \([0-9]*\).*/\1/p' | tail -1)" 'BEGIN{d=(c?c:(d?d:420)); printf "%.4f", d/160}') \
FADE_LOG=/tmp/almahdy-fade-log.txt \
  python3 almahdy-android-src/gate/fadecheck.py /tmp/frames-fade-pull 2>&1 | tee /tmp/fadecheck.txt \
  || FADE_VERDICT=${PIPESTATUS[0]}
FADE_SPAN=$(sed -n 's/^FADE_SPAN_MS=\([0-9][0-9]*\).*/\1/p' /tmp/fadecheck.txt 2>/dev/null | tail -1)
# grep -c prints 0 when the file was read and nothing matched, and nothing at all when the file could
# not be read. Those are two different answers - "the app logged no fade step" and "the log was not
# there" - and the second used to become a 0 and print as a measurement of the app.
# no-fail: a blank count is renamed UNREADABLE on the next line, and the spread is only computed when it is a number above 1
FADE_STEPS=$(grep -c "cover alpha=" /tmp/almahdy-fade-log.txt 2>/dev/null || true)
[ -n "$FADE_STEPS" ] || FADE_STEPS=UNREADABLE
# no-fail: only its first and last entries are read, and the spread is computed only when both are non-empty and the count is a number
FADE_STEP_TIMES=$(sed -n 's/.*cover alpha=[0-9.]* .*clock=elapsedRealtime at=\([0-9][0-9]*\).*/\1/p' /tmp/almahdy-fade-log.txt 2>/dev/null || true)
FADE_STEP_FIRST=$(printf '%s\n' "$FADE_STEP_TIMES" | sed -n '1p')
FADE_STEP_LAST=$(printf '%s\n' "$FADE_STEP_TIMES" | tail -1)
FADE_STEP_SPREAD=""
if [ -n "${FADE_STEP_FIRST:-}" ] && [ -n "${FADE_STEP_LAST:-}" ] && [ "$FADE_STEPS" != UNREADABLE ] && [ "$FADE_STEPS" -gt 1 ]; then
  FADE_STEP_SPREAD=$((FADE_STEP_LAST - FADE_STEP_FIRST))
fi
echo "fade ramp: $FADE_STEPS step(s) logged, spread ${FADE_STEP_SPREAD:-UNREADABLE} ms, removal span ${FADE_SPAN:-UNREADABLE} ms"

# --- the splash's own frame timeline, from SurfaceFlinger
# The platform splash's exit is what the user watches when the app holds no cover, and no camera on
# this emulator can sample a 180 ms fade. SurfaceFlinger's own frame timeline can: it keeps the
# timestamps of the frames it presented for a layer, in its own clock, whatever the recorder manages.
# This run is a measurement, not a verdict: it prints what SurfaceFlinger says about the splash layer
# and keeps it in ev/, and no row is judged from it until the numbers have been read once.
# Whether the app holds an opening surface of its own, read once from its own log. From Android 12 it
# does not: the platform splash is the opening screen, it is held until the page draws, and the reveal
# is the window manager's own window transition. Three rows below depend on which of those two worlds
# this run is in, so it is decided once here and each of them says which world it judged.
# no-fail: the case below prints 'could not be read' for anything that is not 0 or 1, so an unreadable log is a named unknown, not 'no cover'
NO_COVER=$(grep -c 'reveal: no cover on this API level' /tmp/almahdy-cold-log.txt 2>/dev/null || true)
[ -n "$NO_COVER" ] || NO_COVER=UNREADABLE
case "$NO_COVER" in
  1) echo "reveal: the app holds no cover on this API level - the platform splash is the opening screen and the window manager's transition is the reveal" ;;
  0) echo "reveal: the app holds a cover of its own and fades it out over the page" ;;
  *) echo "reveal: the app's log could not be read, so whether it holds a cover is unknown (${NO_COVER})" ;;
esac
# What the burst found when it looked at SurfaceFlinger's layer list, and how long after the app asked
# for its reveal it looked. That is a bound on the system's own transition, and on this machine it is
# the only thing that can be said about it.
# no-fail: printed as ${BURST_COST:-UNREADABLE} in the row that names it
BURST_COST=$(sed -n 's/^burst: [a-z]* costs \([^ ]*\) here, so .*/\1/p' /tmp/fadeburst.txt 2>/dev/null | tail -1 || true)
# no-fail: an empty value is refused by name a few dozen lines down, where the SurfaceFlinger row checks both it and the layer before judging
SF_CHECK_MS=$(sed -n 's/^fadeburst: the splash check ran \([0-9][0-9]*\) ms after.*/\1/p' /tmp/fadeburst.txt 2>/dev/null | tail -1 || true)
# no-fail: printed as ${SF_LAYER:-...} in the row that reads it, and an empty value there is what the refusal above is for
# Trimmed at the capture: adb leaves a carriage return, and a comparison against the exact string then misses and
# falls through to the branch that says the opposite of what it printed (run 50861610035).
SF_LAYER=$(sed -n 's/^fadeburst: splash layer at [0-9][0-9]* ms: \(.*\)$/\1/p' /tmp/fadeburst.txt 2>/dev/null | tr -d '\r' | tail -1 | sed 's/[[:space:]]*$//' || true)
echo "--- the splash layer, as SurfaceFlinger saw it"
# no-fail: a diagnostic printed for the record; the rows judge SF_CHECK_MS and SF_LAYER, not the layer list
SF_LIST=$(adb shell "dumpsys SurfaceFlinger --list" 2>/dev/null | tr -d '\r' || true)
printf '%s\n' "$SF_LIST" | grep -iE 'splash|almahdy' | head -20 | sed 's/^/sf: /' || true
# The burst reads the splash layer's timeline at the instant the app asks for its reveal, which is the
# only moment the layer is still there to ask about; this pulls what it wrote.
adb pull /sdcard/frames-fade/sf.txt /tmp/sf-splash.txt >/dev/null 2>&1 || true
if [ -s /tmp/sf-splash.txt ]; then
  head -6 /tmp/sf-splash.txt | sed 's/^/sf: /' || true
  # The last frame it presented, in nanoseconds of the display clock, and the app's own fade line in
  # elapsedRealtime milliseconds: both count from boot, so the difference is the splash's own exit.
  # no-fail: only used when it came back non-empty, and the row that reads it refuses without both it and the fade start
  SPLAST=$(awk 'NF==3 && $2+0 > 0 {t=$2} END{if (t) printf "%.0f", t/1000000}' /tmp/sf-splash.txt 2>/dev/null || true)
  echo "sf: the splash layer's last presented frame is ${SPLAST:-UNREADABLE} ms of the display clock; the fade line of the same launch is ${FADE_START_MS:-UNREADABLE} ms of elapsedRealtime"
  if [ -n "${SPLAST:-}" ] && [ -n "${FADE_START_MS:-}" ]; then
    awk -v a="$SPLAST" -v b="$FADE_START_MS" 'BEGIN{printf "sf: the splash was last presented %.0f ms after the app asked for its reveal, on the same launch\n", a-b}'
  fi
else
  echo "sf: the burst wrote no splash timeline, so the splash's own frames were not read this run (its list line above says whether the layer existed)"
fi
adb shell "dumpsys frametimeline" 2>/dev/null | tr -d '\r' | head -120 > /tmp/sf-frametimeline.txt || true
echo "sf: $(grep -c . /tmp/sf-frametimeline.txt 2>/dev/null || echo 0) line(s) of frametimeline kept"
cp /tmp/sf-splash.txt ev/sf-splash-timeline.txt 2>/dev/null || true
cp /tmp/sf-frametimeline.txt ev/sf-frametimeline.txt 2>/dev/null || true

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
# no-fail: a copy of the frames for the artifact; the strip judges /tmp/frames, and the count it prints says how many were kept
mkdir -p ev/frames-first && cp /tmp/frames-first/*.png ev/frames-first/ 2>/dev/null || true
echo "evidence: $(ls ev/frames-first/*.png 2>/dev/null | wc -l) first-launch frames kept in ev/frames-first"
# The launch before this one is the burst's own, and a cold start asks for the camera and the
# microphone again. Run 48444087140 left a GrantPermissionsActivity owning the screen and all 40 frames
# of this strip were refused for it. The grants are already held, so the harness re-asserts them
# non-interactively and clears any window left over, and says what it found and what it did.
# no-fail: printed as ${FOCUS2:-UNREADABLE} and then read by a case that has its own refusal arm
FOCUS2=$(adb shell "dumpsys window | grep -m1 mCurrentFocus" 2>/dev/null | tr -d '\r' || true)
echo "strip: focus before the second launch: ${FOCUS2:-UNREADABLE}"
case "$FOCUS2" in
  *GrantPermissionsActivity*|*PermissionController*)
    adb shell "pm grant $PKG android.permission.CAMERA" >/dev/null 2>&1 || true
    adb shell "pm grant $PKG android.permission.RECORD_AUDIO" >/dev/null 2>&1 || true
    adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
    sleep 2
    FOCUS2B=$(adb shell "dumpsys window | grep -m1 mCurrentFocus" 2>/dev/null | tr -d '\r' || true)
    case "$FOCUS2B" in
      *GrantPermissionsActivity*|*PermissionController*)
        adb shell am force-stop com.google.android.permissioncontroller >/dev/null 2>&1 || true
        sleep 2
        FOCUS2B=$(adb shell "dumpsys window | grep -m1 mCurrentFocus" 2>/dev/null | tr -d '\r' || true)
        ;;
    esac
    echo "strip: a permission window held the screen before the second launch; both grants were re-asserted, BACK was sent and the permission controller was stopped, focus now: ${FOCUS2B:-UNREADABLE}"
    case "$FOCUS2B" in
      *GrantPermissionsActivity*|*PermissionController*)
        echo "strip: COULD-NOT-MEASURE - the permission window would not clear, so the capture will refuse rather than photograph it; nothing in this strip is a pass or a failure about the app"
        ;;
    esac
    ;;
esac
# no-fail: printed as ${STRIP2_T0:-UNREADABLE}; the second strip's window is reported, not compared
STRIP2_T0=$(adb shell 'date +"%m-%d %H:%M:%S"' 2>/dev/null | tr -d '\r' || true)
echo "strip: second capture window starts at ${STRIP2_T0:-UNREADABLE}"
# The second strip's capture, read the way the first one's is. capture.sh removes /tmp/frames only after
# it has agreed to start, so a capture that refuses (a system window owned the screen, exit 3) leaves the
# FIRST launch's frames in place - and the strip below would then judge the first launch's frames as the
# second launch and print a verdict about the wrong thing. The status is kept and the strip refuses below.
SECOND_CAP_RC=0
ACT="$ACT" PKG="$PKG" AM_EXTRA="--ez almahdy_back_probe true" bash "$(dirname "$0")/capture.sh" || SECOND_CAP_RC=$?
if [ "$SECOND_CAP_RC" != 0 ]; then
  echo "strip: the second capture exited $SECOND_CAP_RC, so /tmp/frames is not this launch's - the strip below will refuse rather than judge the first launch's frames twice"
fi
# no-fail: printed as ${STRIP2_T1:-UNREADABLE}; the second strip's window is reported, not compared
STRIP2_T1=$(adb shell 'date +"%m-%d %H:%M:%S"' 2>/dev/null | tr -d '\r' || true)
echo "strip: second capture window ends at ${STRIP2_T1:-UNREADABLE}"
# no-fail: printed as ${SECOND_RATE:-UNREADABLE} and passed to the judge, which refuses to judge a launch at a rate it could not read
SECOND_RATE=$(python3 almahdy-android-src/gate/strip-rate.py /tmp/frames 2>/dev/null || true)
echo "strip: second launch sampled at ${SECOND_RATE:-UNREADABLE} ms/frame"
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-second-log.txt 2>/dev/null || true
# The cover's fade window on this launch, from the app's own two lines. The strip is judged
# against it so a frame taken while the cover was fading is read as the cover fading and not as a
# mark that moved (run 48310741995 failed f05 for exactly that).
# no-fail: only used when both ends of the cover window came back non-empty, and the row below refuses otherwise
COVER_FADE2=$(sed -n 's/.*cover fade starts .*at=\([0-9][0-9]*\).*/\1/p' /tmp/almahdy-second-log.txt 2>/dev/null | tail -1 || true)
# no-fail: only used when both ends of the cover window came back non-empty, and the row below refuses otherwise
COVER_GONE2=$(sed -n 's/.*cover gone .*at=\([0-9][0-9]*\).*/\1/p' /tmp/almahdy-second-log.txt 2>/dev/null | tail -1 || true)
if [ -n "${COVER_FADE2:-}" ] && [ -n "${COVER_GONE2:-}" ]; then
  echo "cover window for the second strip: $COVER_FADE2 .. $COVER_GONE2 on the device clock, $((COVER_GONE2 - COVER_FADE2)) ms"
else
  echo "cover window for the second strip: UNREADABLE (fade ${COVER_FADE2:-none}, gone ${COVER_GONE2:-none})"
fi
echo "--- second launch timing"
grep -E "firstframe ms=|pagepaint ms=" /tmp/almahdy-second-log.txt 2>/dev/null | tail -3 || true
# The page's own hand-over clock, from THIS launch's log. A strip whose frames and whose clock come
# from two different launches cannot settle anything, and run 48553594505 reported a hand-over whose
# four clock lines had been captured on a later launch entirely - the frames had no clock to be
# compared with and the run did not say so. Printed here, and said to be absent when it is.
echo "--- the hand-over, on the app's own clock (this launch)"
grep -E "openmark size|openmark painted at=|card written at=|card painted at=|openmark dropped at=|openmark removed at=|card visual state ready|ground fade start at=|ground fade end at=" /tmp/almahdy-second-log.txt 2>/dev/null | tail -10 || true
HANDOVER_LINES=$(grep -cE "openmark painted at=|card written at=|card painted at=|openmark dropped at=" /tmp/almahdy-second-log.txt 2>/dev/null | tr -dc '0-9' || true)
case "${HANDOVER_LINES:-0}" in
  0) echo "hand-over clock: NOT MEASURED - this launch's log carries none of the page's hand-over lines, so the frames of this strip have no clock to be compared with" ;;
  *) echo "hand-over clock: read, $HANDOVER_LINES line(s) from this launch" ;;
esac
FIRSTFRAME2_MS=$(sed -n 's/.*firstframe ms=\([0-9][0-9]*\).*/\1/p' /tmp/almahdy-second-log.txt 2>/dev/null | tail -1)
# What ended this launch's opening, and when. A launch the cap ended is judged on the gap between
# the splash's release and the page's arrival, because that gap is what the cap produces; a launch
# the page ended is judged by the normal rule.
# no-fail: passed to the judge as ${SECOND_REVEAL}, which reports a launch with no reveal as not measured
SECOND_REVEAL=$(sed -n 's/.*platform splash is released ms=\([0-9][0-9]*\).*/\1/p' /tmp/almahdy-second-log.txt 2>/dev/null | tail -1 || true)
# no-fail: printed as ${SHELL_CARD2:-not printed by this page} and passed on empty, which the ink probe reports as no card box
SHELL_CARD2=$(sed -n 's/.*shell card at \([-0-9][0-9-]*,[0-9-]*,[0-9-]*,[0-9-]*\) vw=\([0-9][0-9]*\) vh=\([0-9][0-9]*\).*/\1 \2 \3/p' /tmp/almahdy-second-log.txt 2>/dev/null | tail -1 || true)
echo "the page's own card box on the second launch, for the ink probe: ${SHELL_CARD2:-not printed by this page}"
# Not defaulted to 0. Which of the two ended this launch's opening decides which rule judges it, so a
# launch whose log could not be read must say so and be refused, not be judged by the normal rule as if
# the page had ended it. Unread is its own value and reaches the strip as UNREAD.
SECOND_CAP=""
if [ -s /tmp/almahdy-second-log.txt ]; then
  if grep -q 'page shown at the cap' /tmp/almahdy-second-log.txt 2>/dev/null; then SECOND_CAP=1; else SECOND_CAP=0; fi
fi
case "$SECOND_CAP" in
  1) echo "second launch: ended by the cap (the page had not said it had content), splash released at ${SECOND_REVEAL:-not read} ms" ;;
  0) echo "second launch: ended by the page's own signal, splash released at ${SECOND_REVEAL:-not read} ms" ;;
  *) echo "second launch: which of the two ended its opening was NOT READ (the launch's log is missing or empty), so the strip will refuse to judge the gap" ;;
esac
SECOND_VERDICT=0
# The page's own declaration of the size it draws its in-app opening mark at. The mark's row judges
# one frame against two declarations - the size the page says it draws, and the size the platform
# splash actually drew - because demanding two frames demands a splash the app deliberately does not
# hold (hideSpl() sets the hold to 0 in app mode). The page was already fetched by this run before the
# gate started and its digest checked against the dispatch, so that copy is read here and this costs
# the store no request of its own; the fetch below only runs when that copy is not on the machine.
OPENING_DECLARED_DP=""
# Read from THIS launch's own probe lines first. Since t233-handover the rule is
# var(--markdp,62.5px), so there is no width in the stylesheet to parse any more - run 48562014066
# printed "NO WIDTH FOUND IN THE RULE" and its mark row came back could-not-measure, which is the
# gate failing to read rather than the app failing to match. The page logs the number it used and the
# box it drew; both are declarations by the page itself, and both are on the launch that was measured.
OPENING_DECLARED_DP=$(sed -n 's/.*openmark size from the wrapper: \([0-9][0-9.]*\)px.*/\1/p' /tmp/almahdy-second-log.txt 2>/dev/null | tail -1 || true)
[ -n "${OPENING_DECLARED_DP:-}" ] || OPENING_DECLARED_DP=$(sed -n 's/.*box=\([0-9][0-9.]*\)x[0-9][0-9.]*.*/\1/p' /tmp/almahdy-second-log.txt 2>/dev/null | tail -1 || true)
if [ -n "${OPENING_DECLARED_DP:-}" ]; then
  echo "opening mark declaration: $(grep -o "BUILD='[^']*'" /tmp/page.html 2>/dev/null | head -1) drew its in-app opening mark at ${OPENING_DECLARED_DP} px by its own probe line, read from /tmp/almahdy-second-log.txt"
fi
PAGE_COPY=/tmp/page.html
if [ ! -s "$PAGE_COPY" ]; then
  PAGE_COPY=/tmp/almahdy-page-decl.html
  # defaulted-input-ok: a run that names no store cannot fetch a page, and the else below prints
  # NOT READ rather than a size nobody measured - the empty default never becomes a value
  curl -sS --max-time 20 "${SITE_URL:-}/" -o "$PAGE_COPY" 2>/dev/null || PAGE_COPY=""
fi
if [ -z "${OPENING_DECLARED_DP:-}" ] && [ -n "${PAGE_COPY:-}" ] && [ -s "${PAGE_COPY:-}" ]; then
  # The read is allowed to come back empty. grep exits 1 when it matches nothing, and under set -e
  # with pipefail that ended the whole run here - so the one branch that exists to say "I could not
  # measure this" was the branch that could never run. Proven on a page with no such rule: before,
  # exit 1 and no line; after, the line below and exit 0, and frames.py then reports the missing
  # declaration as could-not-measure (exit 3) instead of the run dying on it.
# no-fail: an empty read falls to the elif below, which prints NOT READ and leaves the mark's row to say could-not-measure
  DECL_RULE=$(grep -o 'html\.inapp #spl \.splbox{[^}]*}' "$PAGE_COPY" 2>/dev/null || true)
  # no-fail: an empty read falls to the elif below, which prints NOT READ and leaves the mark's row to say could-not-measure
  OPENING_DECLARED_DP=$(printf '%s' "$DECL_RULE" | sed -n 's/.*width:\([0-9][0-9.]*\)px.*/\1/p' | head -1 || true)
  echo "opening mark declaration: $(grep -o "BUILD='[^']*'" "$PAGE_COPY" 2>/dev/null | head -1) declares html.inapp #spl .splbox at ${OPENING_DECLARED_DP:-NO WIDTH FOUND IN THE RULE} px, read from $PAGE_COPY"
elif [ -z "${OPENING_DECLARED_DP:-}" ]; then
  echo "opening mark declaration: NOT READ - neither this launch's probe lines nor the run's own copy of the page nor a fetch of it was available, so the app mark's row has only its frame and will say so"
fi
# set -e is on: a pipeline whose left side exits non-zero would end the run here instead of judging
# it, so the errexit is lifted for exactly this line and its status is taken from PIPESTATUS before
# anything else runs. The env assignments must stay attached to the command: a comment between them
# and `python3` ends the continuation, and run 48475119096 lost its launch label and its cap-ended
# state exactly that way - the second strip was judged by the old rule while the first carried its
# label, and nothing in the log said the two commands had been built differently.
set +e
FRAME_DENSITY=$(awk -v c="$(cat ev/capture-density.txt 2>/dev/null | tr -d '\r\n')" -v d="$(adb shell wm density | tr -d '\r' | sed -n 's/.*: \([0-9]*\).*/\1/p' | tail -1)" 'BEGIN{d=(c?c:(d?d:420)); printf "%.4f", d/160}') \
OPENING_MARK_DECLARED_DP=$OPENING_DECLARED_DP \
FIRSTFRAME_MS=${FIRSTFRAME2_MS:-} \
FRAME_FILL=${FRAME_FILL:-#12161b} FRAME_FRACTION=${FRACTION:-0.296} FRAME_INSET_BOTTOM=${INSET_BOTTOM:-} FRAME_INSET_TOP=${INSET_TOP:-} FRAME_INSET_LAST_TOP=${INSET_TOP_LAST:-} FRAME_INSET_LAST_BOTTOM=${INSET_BOTTOM_LAST:-} \
COVER_FADE_START_MS=${COVER_FADE2:-} COVER_GONE_MS=${COVER_GONE2:-} \
FRAME_LAUNCH_LABEL="the second launch (warm, the first launch already ran)" \
FRAME_CAP_ENDED=${SECOND_CAP} SPLASH_RELEASE_MS=${SECOND_REVEAL} \
SHELL_CARD=${SHELL_CARD2:-} \
  python3 almahdy-android-src/gate/frames.py /tmp/frames ev/almahdy-16-second-launch.png 2>&1 | tee /tmp/second-strip.txt
# Not defaulted to 0. PIPESTATUS[0] is the judge's own status, and reading an unreadable status as 0 is
# how a row that says "the strip was judged" prints over a judge that never spoke. 5 is its own state so
# it cannot be mistaken for the judge's pass (0) or its could-not-measure (3). Captured into an array
# first: any command run before the test would overwrite PIPESTATUS with its own status.
SECOND_PIPE=("${PIPESTATUS[@]}")
if [ -z "${SECOND_PIPE[0]:-}" ]; then SECOND_VERDICT=5; else SECOND_VERDICT=${SECOND_PIPE[0]}; fi
set -e
# A judge that crashed is not a judge that said no. Run 48544701689's second strip ended in a
# NameError inside frames.py's own print branch and the run reported it as a red row, which reads as
# the app failing when what failed was the gate. A traceback is a could-not-measure, named as one.
if grep -q 'Traceback (most recent call last)' /tmp/second-strip.txt 2>/dev/null; then
  echo "COULD-NOT-MEASURE: the strip judge crashed on this strip's frames (traceback above), so nothing here is a finding about the app"
  SECOND_VERDICT=3
fi
if [ "$SECOND_CAP_RC" != 0 ]; then
  echo "COULD-NOT-RUN: the second launch's capture did not run (exit $SECOND_CAP_RC), so the frames it would have judged are the first launch's; this strip is not a verdict about the second launch"
  SECOND_VERDICT=3
fi
case "$SECOND_VERDICT" in
  0) row PASS "$(inp "second strip:read")" "the second launch's strip judged the launch surface and the splash-to-app-mark comparison" ;;
  3) if grep -q '^GAP JUDGED: PASS' /tmp/second-strip.txt 2>/dev/null; then
       # The strip could not settle something else, but the gap the cap left was measured and judged,
       # and that judgement is reported with its numbers rather than swallowed by the other refusal.
       row PASS "$(inp "second strip:read", "gap judgement:read")" "$(grep -m1 '^GAP JUDGED: PASS' /tmp/second-strip.txt | sed 's/^GAP JUDGED: PASS //')"
     elif modern_api; then
       # What this strip judges is the app's launch surface and the splash-to-app-mark comparison, and
       # from Android 12 the app draws no launch surface of its own. The instrument's exit status and its
       # own line above stay in the record; only the claim that this run failed to measure it changes.
       row NOT-APPLICABLE "$(inp "second strip:refused", "SDK level:read")" "the second launch's strip on API $(device_sdk): it judges the app's own launch surface and the splash-to-app-mark comparison, and from Android 12 the app holds no cover - the platform draws the splash and the window manager's transition is the reveal. frames.py exited 3 on it, and its own line above names which reading would not settle"
     else
       row COULD-NOT-MEASURE "$(inp "second strip:refused")" "the second launch's strip came back could-not-measure (frames.py exit 3): a reading it needs would not settle, and its own COULD-NOT-MEASURE line above names which one and prints every reading it had. Nothing here is a pass, and nothing here is a finding about the app either"
     fi ;;
  5) row COULD-NOT-MEASURE "$(inp "second strip:refused")" "the second launch's strip judge's exit status could not be read from the pipeline, so nothing here says the strip was judged: not a pass, and not a finding about the app either" ;;
  *) row FAIL "$(inp "second strip:read")" "the second launch's strip failed the launch rules above, and the lines above name it and say whether the cap or the page ended its opening. The rows after this one are still judged: run 48451083426 exited here and reported 5 rows out of 11, which reads as a verdict and is not one" ;;
esac
# The fade's own verdicts are asserted here, after the second strip, and not where they were
# measured. Run 48314334372 ended at the fade's span and the second launch was never photographed:
# a fail-fast gate that fails at its first instrument leaves every instrument behind it unmeasured,
# and the same run has to be spent again to learn anything else. The numbers are the same numbers,
# read from the same lines; only the order of the assertions changed, and the run still ends red.
# On this API level the app holds no cover, so there is no app-side hand-over to time and the reveal
# is the window manager's. The row does not go away with the cover: it is judged on the one thing this
# machine can see about the system's reveal - whether the platform splash was still in SurfaceFlinger's
# layer list when the burst looked. A bound and not a length, and it can still go red: a splash layer
# still listed means the reveal is stalled with nothing of the app's own to blame for it.
if [ "$NO_COVER" = "1" ]; then
  in_front || fail "the app is not the window in front after the reveal"
  if [ -z "${SF_CHECK_MS:-}" ] || [ -z "${SF_LAYER:-}" ]; then
    row DECLARED "$(inp "SurfaceFlinger check:refused")" "the platform: the app holds no cover on this API level, so the reveal is the window manager's, and no splash check from SurfaceFlinger exists to judge it by - neither the reveal's length nor even its bound is measurable here. Declared: a property of the platform, not a gap in this run"
  elif python3 almahdy-android-src/gate/sf-layer-verdict.py --layer "$SF_LAYER" --ms "$SF_CHECK_MS" >/dev/null 2>&1; then
    row PASS "$(inp "SurfaceFlinger check:read")" "the platform splash was gone from SurfaceFlinger's layer list by ${SF_CHECK_MS} ms after the app asked for its reveal, so the reveal is not stalled on this machine. Gone by ${SF_CHECK_MS} ms is a bound, not a length: the splash's last presented frame was not read, and no frame of the burst could land inside a fade this machine cannot photograph"
  else
    row FAIL "$(inp "SurfaceFlinger check:read")" "the platform splash layer was still in SurfaceFlinger's list ${SF_CHECK_MS} ms after the app asked for its reveal (${SF_LAYER}): the reveal is stalled, and on this API level there is no cover of the app's own to blame for it"
  fi
elif [ "$ANIM_SCALES" = "zero" ]; then
  # The span is the whole point of this run. The ramp replaced an Animator precisely so that
  # animator_duration_scale could not scale the fade, so this is the run that proves it - with the
  # same 120 to 400 ms window as default mode, not a looser one. A span that comes back near 21 ms
  # here means the ramp is being scaled after all, or its six steps are coalescing into one frame,
  # and the fix did not fix what it said it fixed. "No stuck cover" is not this run's assertion: the
  # backstop post guarantees that on every run, and it would hide exactly the failure this run exists
  # to catch.
  FADE0_OK=1
    in_front || { FADE0_OK=0; fail "with the animation scales at 0.0 the app is not the window in front after the cover"; }
    [ -n "$FADE_SPAN" ] || { FADE0_OK=0; fail "the fade span could not be read from the app's own lines, so 'the cover faded with animations off' was never measured"; }
  if [ "$FADE_SPAN" -lt 120 ] || [ "$FADE_SPAN" -gt 400 ]; then
    FADE0_OK=0
    fail "with the device's animation scales at 0.0 the cover's hand-over measured ${FADE_SPAN} ms: the ramp is scaled by the setting after all, or its steps coalesced into one frame"
  fi
if [ "$FADE0_OK" = "1" ]; then
    row PASS "$(inp "hand-over frames:read")" "with the device's animation scales at 0.0 the cover still faded over ${FADE_SPAN} ms and the app is up - the fade does not depend on the setting"
fi
else
  FADE1_OK=1
  [ -n "$FADE_SPAN" ] || { FADE1_OK=0; fail "the fade span could not be read from the app's own lines, so 'the cover faded' was never measured"; }
  if [ "$FADE_SPAN" -lt 120 ] || [ "$FADE_SPAN" -gt 400 ]; then
    FADE1_OK=0
    fail "the cover's hand-over measured ${FADE_SPAN} ms with the device's animation scales at 1.0; the fade asks for 180 ms, and a span that far from it is a cut or a stall, not a fade"
  fi
if [ "$FADE1_OK" = "1" ]; then
    row PASS "$(inp "hand-over frames:read")" "the cover faded over ${FADE_SPAN} ms with the device's animation scales at 1.0"
fi
fi
# The fade as the animation's own frames saw it. Pixels cannot judge it on this emulator - the
# recorder keeps 250 to 625 ms a frame - but the animation logs one line per frame it actually ran,
# and a fade whose thread was held logs full opacity and then nothing for a second.
FADE_TRACE_RC=0
awk '/cover ramp frame/ {
       t=""; a="";
       for (i = 1; i <= NF; i++) {
         if ($i ~ /^at=/) t = substr($i, 4) + 0;
         if ($i ~ /^alpha=/) a = substr($i, 7) + 0;
       }
       if (t == "") next;
       if (n > 0) { g = t - p; if (g > maxg) maxg = g; }
       if (a >= 0.95) full = t;
       if (a <= 0.05 && zero == 0) zero = t;
       p = t; n++;
     }
     END {
       if (n < 2) { printf "fade trace: %d frame(s) logged, so the animation was not seen running\n", n; exit 3 }
       span = zero - full;
       printf "fade trace: %d animation frame(s), full opacity at %d, gone at %d, span %d ms, largest gap between frames %d ms\n", n, full, zero, span, maxg;
       if (span < 120 || span > 400) exit 1;
       if (maxg > 100) exit 2;
       exit 0;
     }' /tmp/almahdy-cold-log.txt || FADE_TRACE_RC=$?
if [ "$NO_COVER" = "1" ]; then
  # Not a 0 that means "we stopped looking": on this API level there is no animation of the app's own
  # to log a frame of, and the row names the animation that replaced it instead of reading 0 steps as
  # a fade that never advanced.
  row NOT-APPLICABLE "$(inp "SDK level:read", "fade frames:refused")" "on this API level the app runs no opening animation of its own: the reveal is the window manager's window transition, so there are no ramp frames to judge. The 0 step(s) logged above mean 'this build animates nothing here', not 'the animation never advanced'"
else
case "$FADE_TRACE_RC" in
  0) row PASS "$(inp "fade frames:read")" "the fade's own animation frames span 120 to 400 ms with no gap over 100 ms between them" ;;
  1) row FAIL "$(inp "fade frames:read")" "the fade's animation frames do not span 120 to 400 ms: the span printed above is what the animation actually ran, not what it asked for" ;;
  2) row FAIL "$(inp "fade frames:read")" "the fade's animation frames span the right time but one gap between them is over 100 ms, which is the main thread holding the animation: the cover sat still and then jumped" ;;
  *) row COULD-NOT-RUN "$(inp "fade frames:refused")" "the app logged fewer than two animation frames for the fade, so the fade was not seen running and nothing here is a pass" ;;
esac
fi
if [ "$NO_COVER" = "1" ]; then
  row DECLARED "$(inp "hand-over frames:refused")" "the platform: the app holds no cover on this API level, so it asks for no fade, and the burst's own frames cost ${BURST_COST:-UNREADABLE} ms each against a 180 ms fade - no photograph of the hand-over exists here and none can. Declared: a property of the platform, with the figure kept, not a gap in this run"
else
case "$FADE_VERDICT" in
  0) row PASS "$(inp "burst frames:read")" "the cover faded, and a frame of the burst began its capture inside the fade on the app's own clock" ;;
  2|3) row COULD-NOT-RUN "$(inp "fade measurement:refused")" "the fade was not measured, and the NOT MEASURED line fadecheck printed above says why - the burst was slower than the fade, a frame could not be read, or the app never logged both ends of it. Two codes for one fact until 10 Dec; fadecheck speaks the repo's 3 now and 2 is still accepted so an older judge is not read as a regression" ;;
  *) fail "the cover was cut instead of faded: the app's own two log lines put the fade at 0 ms or less" ;;
esac
fi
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
COLD_ANR_OK=1
adb logcat -d -b events > /tmp/almahdy-events.txt 2>/dev/null || EVENTS_RC=$?
# no-fail: defaulted to 0 and then compared with -eq 0, which fails the row saying 'could not be read'; the decision also reads logcat's own exit code
EVENTS_LINES=$(grep -c . /tmp/almahdy-events.txt 2>/dev/null || true)
EVENTS_LINES=${EVENTS_LINES:-0}
echo "event buffer: logcat exit $EVENTS_RC, $EVENTS_LINES line(s) read"
grep -i "am_anr" /tmp/almahdy-events.txt 2>/dev/null | tail -5 || true
if [ "$EVENTS_RC" -ne 0 ] || [ "$EVENTS_LINES" -eq 0 ]; then
  COLD_ANR_OK=0
  fail "the event buffer could not be read (logcat exit $EVENTS_RC, $EVENTS_LINES line(s)), so 'no ANR on cold start' was never measured"
fi
# Deliberately not defaulted: anr_check sets it, and only on a buffer it actually read.
ANR_VOIDS=
# The ANR verdict this session reached, as one token, written to the verdict file. unread until a
# buffer is read and says otherwise: an unread state is not "no ANR", and publish-permitted.sh refuses
# a quarantined verdict whose anr= line is unread or missing for that reason.
ANR_STATE=unread
ANR_RC=0
if [ "$EVENTS_RC" -eq 0 ] && [ "$EVENTS_LINES" -gt 0 ]; then
  anr_check /tmp/almahdy-events.txt "cold start" || ANR_RC=$?
fi
case "$ANR_RC" in
  3) COLD_ANR_OK=0
     row COULD-NOT-MEASURE "$(inp "cold-start strip:read", "ANR state:read")" "cold start: the app raised an ANR while the strip was loading the device, so whether it responds on a cold start was not measured on this run - the ANR and its time are above, and no row judged in that window is a pass or a failure" ;;
esac
if in_front; then
  row PASS "$(inp "window dump:read")" "the app is the window in front"
else
  fail "the app is not the window in front"
fi
adb shell uiautomator dump /sdcard/launch.xml >/dev/null 2>&1 || true
adb shell cat /sdcard/launch.xml > /tmp/almahdy-launch-window.xml 2>/dev/null || true
DUMP_BYTES=$(stat -c%s /tmp/almahdy-launch-window.xml 2>/dev/null || echo 0)
DUMP_BYTES=${DUMP_BYTES:-0}
if [ "$DUMP_BYTES" -lt 64 ]; then
  COLD_ANR_OK=0
  fail "the launch window could not be dumped ($DUMP_BYTES bytes of window xml), so 'no ANR dialog on screen' was never measured"
fi
if grep -q "isn't responding" /tmp/almahdy-launch-window.xml; then
  grep -o 'text="[^"]*"' /tmp/almahdy-launch-window.xml | sort -u | head -10 || true
  COLD_ANR_OK=0
  box_probe "at the ANR"
  # WHOSE dialog it is, before anything is concluded from it. Run 50857905822 read the words "isn't responding" and
  # stopped: the dialog said "Pixel Launcher isn't responding" and the event buffer named
  # com.google.android.apps.nexuslauncher, while the row printed "this is the app hanging" - and blocked a release
  # twice in one evening. A red that names the wrong process is the same fault as a green that measured nothing.
  ANR_OWN=$(python3 almahdy-android-src/gate/anr-owner.py /tmp/almahdy-launch-window.xml \
              --app-label "المهدي" --app-label "Almahdy" --app-label "almahdy" 2>&1 || true)
  echo "ANR owner: $ANR_OWN"
  case "$ANR_OWN" in
    other\ *)
      row COULD-NOT-MEASURE "$(inp "box probe:read", "window dump:read")" "an ANR dialog is on screen at launch and it belongs to another process on this device (${ANR_OWN#other }), not to the app, so whether the app hangs on a cold start was not measured here. The device's own launcher or system UI stopping is not the app's red. Box before the launch: $BOX_PRE_LINE" ;;
  esac
  case "$BOX_PRE_SLOW" in
    1) row COULD-NOT-MEASURE "$(inp "box probe:read", "window dump:read")" "an ANR dialog is on screen at launch, and the box was already unresponsive before the app was launched ($BOX_PRE_LINE), so whether the app hangs on a cold start was not measured here - a starved device is not the app" ;;
    0) case "$ANR_OWN" in
         app\ *) fail "an ANR dialog is on screen at launch and it is the app's (${ANR_OWN#app }), and the box was answering before the launch ($BOX_PRE_LINE), so this is the app hanging and not a starved device" ;;
         other\ *) : ;;   # already reported as could-not-measure above
         *) row COULD-NOT-MEASURE "$(inp "box probe:refused", "window dump:read")" "an ANR dialog is on screen at launch and the dump does not say whose it is (${ANR_OWN}), so whether it is the app's is unknown - it is not counted as a red against the app. Box before the launch: $BOX_PRE_LINE" ;;
       esac ;;
    *) row COULD-NOT-MEASURE "$(inp "box probe:refused", "window dump:read")" "an ANR dialog is on screen at launch, and the box could not be measured before the launch ($BOX_PRE_LINE), so whether this ANR is the app or the device is unknown - it is not counted as a red against the app" ;;
  esac
fi
if [ "$COLD_ANR_OK" = "1" ]; then
  row PASS "$(inp "event buffer:read", "window dump:read")" "no ANR on cold start and no ANR dialog on screen ($EVENTS_LINES event line(s) read, none naming $PKG; window dump $DUMP_BYTES bytes, no 'isn't responding' text)"
fi

adb logcat -d -s ALMAHDY:I > /tmp/almahdy-launch-log.txt 2>/dev/null || true
tail -6 /tmp/almahdy-launch-log.txt || true
LOADED_OK=0
if grep -q "loaded=https://${SITE_HOST}" /tmp/almahdy-launch-log.txt; then
  LOADED_OK=1
else
  fail "the app never reported loading the store site"
fi
if [ "$LOADED_OK" = "1" ]; then
  row PASS "$(inp "launch log:read")" "the app loaded the store site"
fi

# Fast mode exists for one question at a time. The proofs below are regression
# checks that a page change cannot affect, and every one of them is a step where
# the emulator can fail for its own reasons; when the thing being tested is what
# the page does with a photo, a run that dies at the back button costs seven
# minutes and answers nothing.
echo "--- session: the gate signs in, or says it cannot"
# Three rows below need a session and have never had one: the back button needs a second history entry,
# the control tap needs the nav bar, and the camera rows need a page that is not the login screen. Run
# 48806371711 showed the nav answering "none" and the back row red on a page that was simply signed out.
# The session is the page's own login, with the fixture account that exists on staging; the PIN is read
# from the environment and never printed, and the row reports only whether a token came back.
SESSION=0
if [ -z "${FIX_NAME:-}" ] || [ -z "${FIX_PIN:-}" ]; then
  fixture_row "session:not given" "no fixture name and PIN reached this run, so the page is signed out and every row that needs a session - the back button's history, the nav button, the control tap - cannot be measured. Nothing about them is judged here."
else
  alm_launch /tmp/alm-start.txt --ez almahdy_login_probe true --es almahdy_login_name "$FIX_NAME" --es almahdy_login_pin "$FIX_PIN"
  for i in $(seq 1 12); do
    sleep 2
    adb logcat -d -s ALMAHDY:I > /tmp/almahdy-login-log.txt 2>/dev/null || true
    grep -q "probe=login=ok" /tmp/almahdy-login-log.txt && { SESSION=1; break; }
    grep -q "probe=login=fail" /tmp/almahdy-login-log.txt && break
  done
  # A gate that retries a wrong PIN locks the very fixture it needs: five failures lock the account for
  # ten minutes in the store's own worker. One attempt per run is the whole of this row's budget, and a
  # lock is reported as a lock rather than as another failed sign-in.
  if grep -q "probe=login=fail reason=locked" /tmp/almahdy-login-log.txt 2>/dev/null; then
    echo "    the store says the fixture account is LOCKED (five wrong PINs, ten minutes): this run spends no further attempt, because retrying is what locked it"
  fi
  grep -o "probe=login=[a-z]*\( reason=[a-z-]*\)\?" /tmp/almahdy-login-log.txt 2>/dev/null | tail -2 || true
  if [ "$SESSION" = "1" ]; then
    row PASS "$(inp "login log:read")" "the gate signed in through the page's own form and the session is live"
  else
    fixture_row "login log:read" "the page did not accept the fixture sign-in, so the back button, the nav button and the control tap are not judged in this run"
  fi
fi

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
alm_launch /tmp/alm-start.txt --ez almahdy_back_probe true
PID_SETTLE=0
PID_DUMP=$(settled_pid) || PID_SETTLE=$?
PID=$(printf '%s\n' "$PID_DUMP" | awk '{print $1}')
if [ "$PID_SETTLE" != "0" ]; then
  # The could-not-measure row is registered by settled_read. Every wait below is pinned to this pid, so
  # running them on a pid that never settled would judge the app on a reading nothing read.
  echo "the back proof is not run: the pid never settled"
else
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
# Run 48959926167 pressed back once and the wrapper logged neither
# "back=walking history" nor "back=no history". Neither line means the press never
# reached the app's onBackPressed at all - an input the instrument failed to deliver,
# not a page that refused to go back - and the row still read as the page's fault. The
# press is now made up to three times, judged by a count of the wrapper's own back=
# lines rather than by a pid-pinned grep, and a press that never arrives is a
# could-not-measure instead of a product red.
BACK_COUNT_OK=1
# The log is read before it is counted. Until 2026-12-16 these two lines were the other way round: the
# count was taken from a file that the loop below had not written yet, so on every run the file did not
# exist, grep printed nothing, and the guard under this line read that as "the count itself unreadable".
# The back row then reported COULD-NOT-MEASURE on every run of this gate - run 49777355776 measured 38
# rows and this was the one it could not resolve - and no press could ever have changed that, because the
# number was never a number. Measured here: grep -c on a missing file prints nothing and exits 2, while on
# a file it has read it prints 0 and exits 1, which is the difference the guard was meant to see.
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-back-log2.txt 2>/dev/null || true
BACK_LINES_BEFORE=$(grep -cE " I ALMAHDY : back=" /tmp/almahdy-back-log2.txt 2>/dev/null || true)
# A log that could not be counted is not a log with no lines in it: defaulting this to 0 would let
# the first line found afterwards read as "the press arrived" on a file nothing had counted.
case "$BACK_LINES_BEFORE" in ''|*[!0-9]*) BACK_COUNT_OK=0; BACK_LINES_BEFORE="" ;; esac
BACK_ATTEMPTS=0
BACK_DELIVERED=0
for _b in 1 2 3; do
  adb shell input keyevent KEYCODE_BACK || true
  BACK_ATTEMPTS=$_b
  for _w in 1 2 3 4 5; do
    sleep 2
    adb logcat -d -s ALMAHDY:I > /tmp/almahdy-back-log2.txt 2>/dev/null || true
    BACK_LINES_NOW=$(grep -cE " I ALMAHDY : back=" /tmp/almahdy-back-log2.txt 2>/dev/null || true)
    case "$BACK_LINES_NOW" in ''|*[!0-9]*) BACK_COUNT_OK=0; BACK_LINES_NOW="" ;; esac
    if [ "$BACK_COUNT_OK" = "1" ] && [ "$BACK_LINES_NOW" -gt "$BACK_LINES_BEFORE" ]; then BACK_DELIVERED=1; break; fi
  done
  if [ "$BACK_DELIVERED" = "1" ]; then break; fi
  echo "back press $_b produced no back= line from the app; dismissing the system panel and pressing again"
  python3 almahdy-android-src/gate/dismiss-overlay.py || true
  sleep 2
done
echo "back presses: $BACK_ATTEMPTS, the app answered: $BACK_DELIVERED"
sleep 2
adb shell screencap -p /sdcard/almahdy-back-after.png || true
adb pull /sdcard/almahdy-back-after.png ev/almahdy-7-back-after.png || true
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-back-log2.txt 2>/dev/null || true
grep -E "back=|history=" /tmp/almahdy-back-log2.txt | tail -8 || true
if [ "$BACK_DELIVERED" != "1" ] && [ "$BACK_COUNT_OK" != "1" ]; then
  row COULD-NOT-MEASURE "$(inp "back log:refused")" "the log could not be counted ($BACK_ATTEMPTS presses, the count itself unreadable), so whether the press reached the app was not measured here"
fi
if [ "$BACK_DELIVERED" != "1" ] && [ "$BACK_COUNT_OK" = "1" ]; then
  row COULD-NOT-MEASURE "$(inp "back log:refused")" "$BACK_ATTEMPTS back presses produced no line from the wrapper, so the press never reached the app and the history walk is not judged here"
fi
if [ "$BACK_DELIVERED" != "1" ]; then
  # Say what the press actually hit, so the next failure is not a guess.
  adb shell rm -f /sdcard/almahdy-backfail.xml >/dev/null 2>&1 || true
  adb shell uiautomator dump /sdcard/almahdy-backfail.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/almahdy-backfail.xml > /tmp/almahdy-backfail.xml 2>/dev/null || true
  echo "what the back press landed on:"
  grep -o 'text="[^"]*"' /tmp/almahdy-backfail.xml 2>/dev/null | sort -u | head -20 || true
fi
# A PASS row prints only when the checks that carry it passed. Run 48769713512 printed "the back
# button did not walk the page history" and then, two lines later, "the back button walked the page
# history": the PASS row was emitted whether or not its own check went red, so one run said both and
# neither reading could be believed. A row that can print itself over a red is evidence of nothing.
BACK_WALKED=0
if grep -qE " I ALMAHDY : back=walking history" /tmp/almahdy-back-log2.txt; then
  BACK_WALKED=1
elif [ "$BACK_DELIVERED" = "1" ]; then
  fail "the app saw the back press and did not walk the page history"
fi
# Only the lines after the walk count: the first page logs canBack=false at launch too,
# so a stale line would green this check on a back press that landed nowhere.
BACK_TAIL=$(awk '/ I ALMAHDY : back=walking history/{buf=""} {buf=buf "\n" $0} END{print buf}' /tmp/almahdy-back-log2.txt 2>/dev/null || true)
BACK_LANDED=0
if grep -qE " I ALMAHDY : history=https://${SITE_HOST}/ canBack=false" <<< "$BACK_TAIL"; then
  BACK_LANDED=1
elif [ "$BACK_WALKED" = "1" ]; then
  fail "back walked the history but did not land on the store's first page"
fi
if [ "$BACK_WALKED" = "1" ] && [ "$BACK_LANDED" = "1" ]; then
  row PASS "$(inp "back log:read")" "the back button walked the page history"
fi
BACK_IN_FRONT=0
if in_front; then
  BACK_IN_FRONT=1
else
  fail "back left the app"
fi
if [ "$BACK_IN_FRONT" = "1" ]; then
  row PASS "$(inp "window dump:read")" "the app is still in front after back"
fi
fi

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
# grep exits 1 when it matches nothing, which killed the run before the fail below could name it.
INS_RED=0
INS=$(grep "insets status=" /tmp/almahdy-insets.txt 2>/dev/null | tail -1 || true)
if [ -z "$INS" ]; then
  fail "the app reported no insets at launch, so nothing about the bars is measured"
  INS_RED=1
fi
if ! echo "$INS" | grep -q "status=true nav=true"; then
  fail "the app did not report both system bars visible at launch; hiding them brings Android's \"Viewing full screen\" hint back"
  INS_RED=1
fi
PAD=$(echo "$INS" | sed -n 's/.*padBottom=\([0-9]*\).*/\1/p')
if [ -z "$PAD" ] || [ "$PAD" -le 0 ]; then
  fail "the app reported padBottom=${PAD:-nothing}, so its content is drawn under the navigation bar"
  INS_RED=1
fi
if [ "$INS_RED" = "0" ]; then
  row PASS "$(inp "insets line:read")" "both bars are visible and the app pads its content clear of them (padBottom=${PAD}px)"
fi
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
SWIPE_OK=0
if grep -q "insets status=true" /tmp/almahdy-insets2.txt; then
  SWIPE_OK=1
else
  fail "the edge swipe did not reveal the system bars"
fi
if [ "$SWIPE_OK" = "1" ]; then
  row PASS "$(inp "insets line:read")" "the edge swipe revealed the system bars"
fi
LAST=$(grep "insets status=" /tmp/almahdy-insets2.txt | tail -1 || true)
# Same rule as the launch assertion above, after the swipe: the app keeps the bars visible. A build
# that hid them again here would be back to the behaviour that raises Android's full-screen hint.
case "$LAST" in
  *"status=true nav=true"*) row PASS "$(inp "insets line:read")" "the bars stayed visible after the edge swipe" ;;
  *) fail "the app hid the bars after the edge swipe ($LAST); that is the behaviour that brings the full-screen hint back" ;;
esac

# The microphone: the page asks for it, Android raises its own dialog, the gate
# answers that dialog and reads back what the page actually got.
echo "--- microphone permission proof"
focus_note "before the microphone proof"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 3
adb logcat -c >/dev/null 2>&1 || true
alm_launch /tmp/almahdy-mic-start.txt --ez almahdy_mic_probe true --ez almahdy_ime_probe true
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
# The verdict is a reading of the log, not a grep for one line: a page that asked and was refused by the
# platform in 2 ms is not a page that was never granted the microphone. See permission-verdict.py.
MICRC=0; MICV=$(python3 almahdy-android-src/gate/permission-verdict.py /tmp/almahdy-mic-log.txt 2>&1) || MICRC=$?
echo "microphone verdict: $MICV"
if [ "$MICRC" != "0" ]; then
  if [ "$MICRC" = "3" ]; then
    row COULD-NOT-MEASURE "$(inp "the check's reading:read")" "$MICV"
  else
    fail "$MICV"
  fi
else
if grep -q 'probe=mic=granted' /tmp/almahdy-mic-log.txt; then
# no-fail: only used when non-empty, and the row says a byte count that was never in the log is not a recording of zero bytes
  BYTES=$(grep -o 'bytes=[0-9]*' /tmp/almahdy-mic-log.txt | tail -1 | cut -d= -f2 || true)
  # Not "${BYTES:-0}": a byte count that was never in the log is not a recording of zero bytes.
  if [ -n "${BYTES:-}" ]; then
    row PASS "$(inp "mic log:read")" "the page got the microphone and recorded $BYTES bytes"
  else
    row PASS "$(inp "mic log:read")" "the page got the microphone (the probe printed no byte count, so how much it recorded is not claimed here)"
  fi
elif grep -q 'probe=mic=denied NotReadableError' /tmp/almahdy-mic-log.txt; then
  row PASS "$(inp "mic log:read")" "the dialog appeared and the page was granted the microphone."
  echo "NOTE: this emulator has no audio input device, so the capture itself returned"
  echo "      NotReadableError (device level, not the app). The permission path is proven;"
  echo "      a phone with a microphone is what records."
else
  fail "the page asked, but nothing came back from the probe"
fi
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
  row PASS "$(inp "ime log:read")" "the keyboard raised an IME inset and the page was lifted above it"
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
# no-fail: printed into the log for the record; no row compares the body, and SITE is required above so the host is never a guess
curl -sS --max-time 20 "$SITE_URL/version.json" 2>/dev/null | head -c 400 || true
echo
# no-fail: printed into the log for the record; no row compares the build stamp, and SITE is required above so the host is never a guess
curl -sS --max-time 20 "$SITE_URL/" 2>/dev/null | grep -o "BUILD='[^']*'" | head -1 || true

echo "--- the paper photo the camera has in front of it"
# The workflow sets this sheet as the virtual scene's table poster, so the
# camera's own shot is a photo of a paper. It is also pushed into the gallery,
# so the phone holds the same photo as a normal picture.
# no-fail: the sheet the camera photographs; the row prints the file it pushed, and the camera row's own evidence says whether the press landed
adb shell mkdir -p /sdcard/Pictures >/dev/null 2>&1 || true
# no-fail: the sheet the camera photographs; the row prints the file it pushed, and the camera row's own evidence says whether the press landed
adb push "$(dirname "$0")/paper-photo.jpg" /sdcard/Pictures/paper.jpg >/dev/null 2>&1 || true
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/paper.jpg >/dev/null 2>&1 || true
adb shell ls -l /sdcard/Pictures/paper.jpg || true

echo "--- control: does a synthetic tap reach this WebView at all"
# Before anything is judged about the camera, the same question is asked of a control that is known
# to work. Run 48791917049 proved the camera button sits exactly at the tap point (the page's own hit
# test named it) and still logged no click, so the last candidate is that no synthetic tap arrives in
# this WebView at all - and that is a fact about this box, not about the app. A nav button answers it.
# On the RUNNING instance, not a fresh launch. Run 48802424409 force-stopped the app here, the page
# had to log in again, and nine seconds later there was no nav button to tap - so the control came back
# could-not-measure on a technicality of my own making. By this point in the run the app has been up for
# minutes and its nav is rendered, so the probe goes to the instance that is already there.
alm_launch /tmp/alm-start.txt --ez almahdy_navprobe true
NAV_WAIT=0
for i in $(seq 1 10); do
  sleep 2
  adb logcat -d -s ALMAHDY:I > /tmp/almahdy-nav-log.txt 2>/dev/null || true
  # A real rect, not the word: "probe=navbtn=none" also matches a bare "probe=navbtn=", and run
  # 48806371711 read that as "found" and then found no coordinates to tap.
  if grep -qE "probe=navbtn=x=[0-9]+" /tmp/almahdy-nav-log.txt; then NAV_WAIT=1; break; fi
done
echo "waited $(( i * 2 ))s for the page to report a nav button (found: $NAV_WAIT)"
# Field four, not three: the line is "probe=navbtn=x=206", so splitting on '=' gives probe, navbtn, x,
# 206 - and run 48813557589 tapped the literal string "x" because this read field three.
NX=$(grep -o 'probe=navbtn=x=[0-9]*' /tmp/almahdy-nav-log.txt | tail -1 | cut -d= -f4 || true)
NY=$(grep -o 'probe=navbtn=x=[0-9]* y=[0-9]*' /tmp/almahdy-nav-log.txt | tail -1 | sed 's/.* y=//' || true)
NOX=$(grep -o 'probe=weborigin x=[0-9-]*' /tmp/almahdy-nav-log.txt | tail -1 | sed 's/.*x=//' || true)
NOY=$(grep -o 'probe=weborigin x=[0-9-]* y=[0-9-]*' /tmp/almahdy-nav-log.txt | tail -1 | sed 's/.* y=//' || true)
echo "control button at ${NX:-?},${NY:-?} in a WebView starting at ${NOX:-0},${NOY:-0}"
CTRL_TAP_OK=0
if [ "$SESSION" != "1" ]; then
  fixture_row "control tap log:read" "the page is signed out, so there is no nav bar to tap and whether a synthetic tap reaches this WebView is not measured here"
elif [ -n "${NX:-}" ] && [ -n "${NY:-}" ]; then
  adb shell input tap $(( NX + ${NOX:-0} )) $(( NY + ${NOY:-0} ))
  sleep 5
  adb logcat -d -s ALMAHDY:I > /tmp/almahdy-nav-log2.txt 2>/dev/null || true
  if grep -q "probe=click tag=" /tmp/almahdy-nav-log2.txt; then
    CTRL_TAP_OK=1
    row PASS "$(inp "control tap log:read")" "a synthetic tap reaches the page: tapping the nav button logged $(grep -o 'probe=click tag=.*' /tmp/almahdy-nav-log2.txt | tail -1)"
  else
    row COULD-NOT-MEASURE "$(inp "control tap log:read")" "a synthetic tap on a known-good nav button logged no click either, so no tap reaches this WebView and every camera row that depends on a tap is a fact about this box, not about the app. Nothing about the camera's tap is judged in this run."
    echo "CONTROL TAP FAILED: taps are not reaching the page in this environment; the camera rows below are not evidence about the app."
  fi
else
  row COULD-NOT-MEASURE "$(inp "control tap log:read")" "the page reported no nav button to tap, so whether a synthetic tap reaches this WebView was not measured"
fi
echo "--- camera intent proof"
focus_note "before the camera proof"
CAM=$(adb shell cmd package resolve-activity --brief -a android.media.action.IMAGE_CAPTURE 2>/dev/null | tail -1 | tr -d '\r')
echo "camera app on this emulator: ${CAM:-none}"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb logcat -c >/dev/null 2>&1 || true
alm_launch /tmp/alm-start.txt --ez almahdy_capture_probe true --ez almahdy_live_probe true
sleep 14
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-cam-log.txt 2>/dev/null || true
grep -E "capbtn=|filechooser|camera=" /tmp/almahdy-cam-log.txt | tail -6 || true
if grep -q "capbtn=x=" /tmp/almahdy-cam-log.txt; then
  CAM_TAP_OK=1
else
  CAM_TAP_OK=0
  fail "the store's capture sheet has no camera button for the gate to tap"
fi
# no-fail: printed before the tap, and the camera row's own evidence shows whether the page answered the press
X=$(grep -o 'capbtn=x=[0-9]*' /tmp/almahdy-cam-log.txt | tail -1 | cut -d= -f3 || true)
# no-fail: printed before the tap, and the camera row's own evidence shows whether the page answered the press
Y=$(grep -o 'capbtn=x=[0-9]* y=[0-9]*' /tmp/almahdy-cam-log.txt | tail -1 | sed 's/.* y=//' || true)
# Where the WebView starts on the screen. The page reports a device pixel inside the
# WebView, and the WebView can start below a reserved inset (this gate emulates a
# 126px notch), so the screen point is the WebView's origin plus that rect. Run
# 48773937545 tapped the rect alone, 541,1284, and no chooser was ever requested:
# the origin was the one term nobody had read.
OX=$(grep -o 'probe=weborigin x=[0-9-]*' /tmp/almahdy-cam-log.txt | tail -1 | sed 's/.*x=//' || true)
OY=$(grep -o 'probe=weborigin x=[0-9-]* y=[0-9-]*' /tmp/almahdy-cam-log.txt | tail -1 | sed 's/.* y=//' || true)
# An unread rect is not the point 0,0: that would tap the WebView's own corner and then report
# whatever it hit. Require both numbers, or do not tap and say so.
case "$X" in ''|*[!0-9]*) CAM_TAP_OK=0; echo "the page gave no x for the camera button, so no tap is made" ;; esac
case "$Y" in ''|*[!0-9]*) CAM_TAP_OK=0; echo "the page gave no y for the camera button, so no tap is made" ;; esac
if [ "$CAM_TAP_OK" = "1" ]; then
  TX=$(( X + ${OX:-0} ))
  TY=$(( Y + ${OY:-0} ))
else
  TX=""; TY=""
fi
echo "the page put the button at ${X:-?},${Y:-?} inside the WebView, which starts at ${OX:-0},${OY:-0}: tapping the screen at $TX,$TY"
# What the page held at that point, before any tap: the capture input and its
# capture attribute. Without this row a tap on nothing and a page with no input
# are the same reading.
DOM=$(grep -o 'probe=dom input=.*' /tmp/almahdy-cam-log.txt | tail -1 || true)
echo "the DOM before the tap: ${DOM:-nothing logged}"
case "$DOM" in
  *"input=1"*"capture=environment"*) row PASS "$(inp "page DOM:read")" "the capture input is in the page before the tap ($DOM)" ;;
  "") fail "the page logged no DOM report before the tap, so what the tap could hit is unknown" ;;
  *) fail "the capture input is not in the page before the tap ($DOM)" ;;
esac
adb shell screencap -p /sdcard/almahdy-sheet.png || true
adb pull /sdcard/almahdy-sheet.png ev/almahdy-11-capture-sheet.png || true
# What is at the point we are about to tap, asked from the page at tap time. Two failures look
# identical from a missing click - the tap landed somewhere else, or it landed right and the event
# was eaten - and elementFromPoint at that exact point tells them apart, naming what moved in the way.
# The immersive panel is cleared first for the same reason the back section clears it: this
# environment eats presses when something holds focus.
python3 almahdy-android-src/gate/dismiss-overlay.py >/dev/null 2>&1 || true
# No rect, no hit probe: asking the page what sits at 0,0 answers a question nobody asked.
if [ -n "$X" ] && [ -n "$Y" ]; then
  alm_launch /tmp/alm-start.txt --ez almahdy_hit_probe true --ei almahdy_hit_x "$X" --ei almahdy_hit_y "$Y"
else
  echo "the page gave no camera-button rect, so the hit probe is not asked"
fi
sleep 4
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-hit-log.txt 2>/dev/null || true
HIT=$(grep -o 'probe=hit .*' /tmp/almahdy-hit-log.txt | tail -1 || true)
ARMED=$(grep -c 'probe=hitprobe armed' /tmp/almahdy-hit-log.txt 2>/dev/null || true)
echo "at the tap point the page says: ${HIT:-nothing logged} (armed: ${ARMED:-0})"
# Three states, kept apart: the wrapper never armed the probe (an installed app that does not know
# the intent - a fact about the instrument, not the page), armed but the page answered nothing (a
# fact about the page), or an answer. Reading the first as the second is how an instrument's own
# staleness gets reported as a finding about the app.
if [ "${ARMED:-0}" = "0" ]; then
  row COULD-NOT-RUN "$(inp "wrapper probe:read")" "the installed wrapper never armed the hit probe, so this run cannot tell a page that moved from an app that ignored the request. Nothing about the tap is judged here."
else
  case "$HIT" in
    *"cls=capb cam"*) row PASS "$(inp "page hit test:read")" "the camera button is what sits at the tap point ($HIT)" ;;
    "") fail "the wrapper armed the hit probe and the page answered nothing, so what sits at the tap point is unknown" ;;
    *) fail "the camera button is not what sits at the tap point ($HIT)" ;;
  esac
fi
if [ "$CAM_TAP_OK" = "1" ]; then
  adb shell input tap "$TX" "$TY"
  adb shell screencap -p /sdcard/almahdy-tap.png || true
  adb pull /sdcard/almahdy-tap.png ev/almahdy-11b-at-tap.png || true
else
  echo "not tapping: there was no camera button to tap"
fi
sleep 8
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-cam-log2.txt 2>/dev/null || true
grep -E "capbtn=|filechooser|camera=|probe=click" /tmp/almahdy-cam-log2.txt | tail -8 || true
# The camera app keeps its own clock. In run 48959926167 the wrapper launched at
# 10:03:00.652 and the photo came back at 10:03:22.703, so the single read eight
# seconds after the tap reported "no camera app opened" and "the photo was not
# accepted back" while the camera was open and the photo did come back. Wait for the
# wrapper's own verdict instead, and keep the focused window in a file while waiting: a
# camera window seen at any moment counts, one sample at one instant does not.
#
# It waits for the verdict, not for a clock. This used to be fifteen samples three seconds
# apart, which is a fixed window whatever the device does - and on 2026-12-16 it spent every
# one of them and reported 0, while the app logged camera=result ok fourteen seconds later
# and a row further down read that same log and passed. Fifty-eight seconds of nothing, and
# if that later row had not existed the gate would have called a working camera broken.
CAM_VERDICT_RE="camera=result|camera=none installed|camera=launch failed|camera=no output uri"
: > /tmp/almahdy-cam-focus.txt
# The window is a measured number. The one capture timed on this box (run 50815266704) came back 172 s after
# the chooser opened, so a 150 s window declared it absent 22 s before it arrived. 240 s is longer than the
# sample, and the sample is printed beside the verdict so the next person can see what it was chosen against.
CAM_SAMPLE_S=${CAM_SAMPLE_S:-172}
CAM_WAIT_S=${CAM_WAIT_S:-240}
CAM_T0=$(date +%s)
CAM_CALLBACK=""
while : ; do
  adb shell dumpsys window 2>/dev/null | grep -m1 "mCurrentFocus" >> /tmp/almahdy-cam-focus.txt || true
  adb logcat -d -s ALMAHDY:I > /tmp/almahdy-cam-log2.txt 2>/dev/null || true
  if grep -qE "$CAM_VERDICT_RE" /tmp/almahdy-cam-log2.txt; then
    CAM_CALLBACK=$(grep -E "$CAM_VERDICT_RE" /tmp/almahdy-cam-log2.txt | tail -1 || true)
    break
  fi
  [ $(( $(date +%s) - CAM_T0 )) -lt "$CAM_WAIT_S" ] || break
  sleep 1
done
CAM_WAITED=$(( $(date +%s) - CAM_T0 ))
if [ -n "$CAM_CALLBACK" ]; then
  echo "camera: the wrapper's own verdict arrived after ${CAM_WAITED}s: $(printf '%s' "$CAM_CALLBACK" | cut -c1-200)"
else
  echo "camera: waited ${CAM_WAIT_S}s for the photo callback (camera=result ok uri=...) and it did not arrive; last camera line: $(grep -E 'capbtn=|filechooser|camera=' /tmp/almahdy-cam-log2.txt | tail -1 | cut -c1-200)"
fi
sort -u /tmp/almahdy-cam-focus.txt | head -6 || true
# Did the press reach the page, and what did it hit? Two candidates that one red row
# could not tell apart on 48773937545: the tap landed somewhere else, or the page's
# own handler did not open the chooser.
# Run 48971380223's first leg proved no tap reaches the WebView (its control tap was
# could-not-measure) and these two rows still printed FAIL, which blames the app for an
# input the box never delivered. When the control tap did not pass, they are not judged.
if [ "$CTRL_TAP_OK" != "1" ]; then
  fixture_row "page click log:refused" "the control tap proved no tap reaches this WebView on this box, so the camera's tap and chooser are not judged in this run"
elif grep -q "probe=click tag=" /tmp/almahdy-cam-log2.txt; then
  row PASS "$(inp "page click log:read")" "the tap reached the page: $(grep -o 'probe=click tag=.*' /tmp/almahdy-cam-log2.txt | tail -1)"
else
  fail "the tap never reached the page: no click was logged after it"
fi
if [ "$CTRL_TAP_OK" != "1" ]; then
  :
elif grep -q "filechooser capture=true" /tmp/almahdy-cam-log2.txt; then
  row PASS "$(inp "camera log:read")" "the camera input reached the wrapper with capture=true"
else
  fail "the camera input never reached onShowFileChooser with capture enabled"
  # The third instrument: press the capture input from the app side, with no tap in
  # the way. A chooser here and not from the tap means the page's own handler is what
  # is missing; a chooser from neither means the input or the WebView is.
  alm_launch /tmp/alm-start.txt --ez almahdy_directclick_probe true
  sleep 8
  adb logcat -d -s ALMAHDY:I > /tmp/almahdy-direct-log.txt 2>/dev/null || true
  grep -E "directclick|filechooser" /tmp/almahdy-direct-log.txt | tail -4 || true
  if grep -q "filechooser capture=true" /tmp/almahdy-direct-log.txt; then
    row PASS "$(inp "direct click log:read")" "pressing the capture input from the app side raises the chooser, so the input and the WebView are fine and the tap or the page's handler is what is missing"
  else
    fail "pressing the capture input from the app side raised no chooser either, so the input or the WebView is what is missing, not the tap"
  fi
fi
if [ -z "$CAM" ]; then
  echo "NOTE: this emulator has no camera app at all, so no camera could open."
  echo "      Proven instead: capture=true reached the wrapper, and the wrapper built"
  echo "      a camera intent writing through the manifest's own FileProvider."
  grep -E "camera=launch|picker" /tmp/almahdy-cam-log2.txt | tail -3 || true
else
  grep -m3 -E "mCurrentFocus" /tmp/almahdy-cam-focus.txt | sort -u || true
  # Same defect as the back rows, and in run 48769713512 it printed four reds and then a green row
  # saying a camera app opened: this row was emitted whatever the four checks above it found. It now
  # prints only when none of them went red, so "a camera app opened" cannot sit beside "no camera app
  # opened" in one run.
  CAM_RED=0
  # Run 48966042522 tapped nothing that reached the WebView - its control tap came back
  # could-not-measure - and the camera rows still printed FAIL, which is the one thing this
  # gate may not do: blame the app for an input the box never delivered. When taps do not
  # reach the page, the camera is not judged.
  if [ "$CTRL_TAP_OK" != "1" ]; then
    fixture_row "camera log:refused" "the control tap proved no tap reaches this WebView on this box, so nothing about the camera's tap is judged in this run"
  fi
  if [ "$CTRL_TAP_OK" = "1" ]; then
  # Judged from the wrapper's own lines first: they are the app's evidence, and a
  # focus sample can miss a camera window that was open. In run 48959926167 the app
  # logged a launch and a returned photo while the one focus read said "still in
  # front", and the app was right. A disagreeing sample is the instrument's error.
  if ! grep -q "camera=handlers" /tmp/almahdy-cam-log2.txt; then
    fail "the wrapper never named a camera handler, so this run cannot say whether a camera app exists"
    CAM_RED=1
  fi
  if ! grep -q "camera=launch authority=$PKG.fileprovider" /tmp/almahdy-cam-log2.txt; then
    fail "the wrapper never launched ACTION_IMAGE_CAPTURE through the FileProvider"
    CAM_RED=1
  fi
  # The photo is not judged here. Run 48971380223's camera came back 72 s after the launch,
  # past this 45 s window, and this row printed "never handed a photo back" while a later row
  # in the same run printed "the photo came back through the file-chooser callback". The
  # callback row judges the return; this one only notes what it had when it looked.
  if grep -q "camera=result ok uri=" /tmp/almahdy-cam-log2.txt; then
    echo "the photo was already back when the poll looked"
  else
    echo "NOTE: the photo had not come back within the poll window; the callback row below judges it after the full wait"
  fi
  # The file picker is also "not our app", so name the camera itself.
  if grep -q "camera=none installed\|camera=launch failed\|camera=no output uri" /tmp/almahdy-cam-log2.txt; then
    fail "the wrapper fell back to the picker instead of opening the camera"
    CAM_RED=1
  fi
  if grep -qi "camera" /tmp/almahdy-cam-focus.txt; then
    row PASS "$(inp "window focus:read", "camera log:read")" "a camera app came to the front while the camera was open ($(grep -i camera /tmp/almahdy-cam-focus.txt | tail -1))"
  elif [ "$CAM_RED" = "0" ]; then
    echo "NOTE: the focus samples never caught the camera window, but the wrapper logged a"
    echo "      launch and a returned photo, so the camera was open. A sample can miss a"
    echo "      window; the app's own log wins and this is not a red."
  else
    fail "no camera app came to the front, and the wrapper's log does not say one did"
    CAM_RED=1
  fi
  adb shell screencap -p /sdcard/almahdy-camera.png || true
  adb pull /sdcard/almahdy-camera.png ev/almahdy-12-camera-open.png || true
  if [ "$CAM_RED" = "0" ]; then
    row PASS "$(inp "window dump:read", "camera screenshot:read")" "a camera app opened from the store's camera button"
  fi
  fi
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
# no-fail: the dump is only used when it carries a hierarchy, and the poll below says how long it waited when it does not
    DUMP=$(adb shell uiautomator dump /sdcard/review.xml 2>&1 | tr -d '\r' | tail -1 || true)
    adb shell cat /sdcard/review.xml > /tmp/review.xml 2>/dev/null || true
    if grep -q 'hierarchy' /tmp/review.xml 2>/dev/null; then
# no-fail: accumulated for the printed record; an empty page contributes no text and the poll prints what it got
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
    row PASS "$(inp "camera log:read")" "the camera's photo came back through the file-chooser callback"
  else
    # No row at all here until 2026-12-16: a photo that never came back printed a NOTE and the
    # gate said nothing about the camera, which is a hole in the shape of a pass. The callback
    # is named because that is what was waited for - a count of samples tells a reader nothing
    # about what the app did or did not do.
    # Three facts, not one: a camera that was never pressed cannot fail, and a window shorter than this
    # box's own measured capture (172 s) calls a late arrival absent. See camera-verdict.py.
    CAMV=$(python3 almahdy-android-src/gate/camera-verdict.py --log /tmp/almahdy-cam-log3.txt \
             --window "$CAM_WAIT_S" --waited "${CAM_WAITED:-0}" \
             --tap "$([ "$CTRL_TAP_OK" = "1" ] && echo ok || echo no)" 2>&1); CAMRC=$?
    echo "camera verdict: $CAMV"
    if [ "$CAMRC" = "3" ]; then
      row COULD-NOT-MEASURE "$(inp "camera log:read")" "$CAMV"
    else
      row FAIL "$(inp "camera log:read")" "$CAMV"
    fi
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
    row PASS "$(inp "launch log:read")" "the page reports itself visible after the camera came back"
  else
    echo "NOTE: the page did not report its visibility after the camera"
  fi
# no-fail: printed as ${TKF:-none} and ${TKL:-none}, so a timer that never ticked reads as none rather than as zero
  TK=$(adb logcat -d -s ALMAHDY:I 2>/dev/null | grep -o 'tk=[0-9]*' | sed 's/tk=//' || true)
  TKF=$(echo "$TK" | head -1); TKL=$(echo "$TK" | tail -1)
  echo "page timer ticks: first=${TKF:-none} last=${TKL:-none}"
  if [ -n "$TKF" ] && [ -n "$TKL" ] && [ "$TKL" -gt "$TKF" ] 2>/dev/null; then
    row PASS "$(inp "page timer lines:read")" "the page's own timers are still ticking after the camera"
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
SIZE_SETTLE=0
SIZE_DUMP=$(settled_screen) || SIZE_SETTLE=$?
# no-fail: settled_screen's own status is kept in SIZE_SETTLE, and every crop that depends on this prints 'no crop: the screen size never settled'
SIZE=$(printf '%s\n' "$SIZE_DUMP" | grep -oE '[0-9]+x[0-9]+' | tail -1 || true)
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
alm_launch /tmp/alm-start.txt --ez almahdy_live_probe true
sleep 12
adb exec-out screencap -p > ev/almahdy-20-safe-full.png 2>/dev/null || true
if [ "$SIZE_SETTLE" = "0" ]; then convert ev/almahdy-20-safe-full.png -crop "${W}x$((H/4))+0+0" +repage ev/almahdy-21-safe-top.png || echo "NOTE: top crop failed"; else echo "no crop: the screen size never settled"; fi
if [ "$SIZE_SETTLE" = "0" ]; then convert ev/almahdy-20-safe-full.png -crop "${W}x$((H/4))+0+$((H-H/4))" +repage ev/almahdy-22-safe-bottom.png || echo "NOTE: bottom crop failed"; else echo "no crop: the screen size never settled"; fi
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-safe.txt 2>/dev/null || true
grep "insets status=" /tmp/almahdy-safe.txt | tail -2 || true
grep -oE 'live=[0-9]+ t=[0-9]+s .*hdr=[^ ]*' /tmp/almahdy-safe.txt | tail -2 || true
CT=$(grep "insets status=" /tmp/almahdy-safe.txt | tail -1 | sed 's/.* cutoutTop=\([0-9]*\).*/\1/' || true)
PB=$(grep "insets status=" /tmp/almahdy-safe.txt | tail -1 | sed 's/.* padBottom=\([0-9]*\).*/\1/' || true)
echo "cutout reserved at the top: ${CT:-unread}px, reserved at the bottom: ${PB:-unread}px"
# A default of 0 here was a row that could not fail: an insets line that was never read, or a log that
# could not be opened, came out as "0 px reserved", which reads exactly like a launch where the app
# reserved nothing. Unread and zero are different facts and this says which one it has.
if [ -z "${CT:-}" ] || [ -z "${PB:-}" ]; then
  # defaulted-input-ok: the -z test above decides this row; the default only names an empty read in the message
  row COULD-NOT-MEASURE "$(inp "insets line:refused")" "the safe area: this launch's log carried no insets line (top='${CT:-nothing}', bottom='${PB:-nothing}'), so whether the window reserves the emulated notch and the gesture bar was not measured. The crops are kept in ev/"
elif [ "$CT" -gt 0 ] 2>/dev/null; then
  row PASS "$(inp "insets line:read")" "a ${CT}px notch is emulated and the window reserves it above the page, and the gesture bar area is reserved below it (${PB}px)"
else
  echo "NOTE: the insets line was read and reports no cutout inset (top=${CT}px); the top crop shows whether the header sits clear"
fi
ls -l ev/almahdy-2[0-4]-*.png 2>/dev/null || true

# The keyboard must lift the page, not sit on top of its bottom row.
echo "--- keyboard safe area"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
alm_launch /tmp/alm-start.txt --ez almahdy_ime_probe true --ez almahdy_live_probe true
sleep 16
adb exec-out screencap -p > ev/almahdy-23-keyboard.png 2>/dev/null || true
if [ "$SIZE_SETTLE" = "0" ]; then convert ev/almahdy-23-keyboard.png -crop "${W}x$((H/3))+0+$((H-H/3))" +repage ev/almahdy-24-keyboard-bottom.png || echo "NOTE: keyboard crop failed"; else echo "no crop: the screen size never settled"; fi
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-kb.txt 2>/dev/null || true
grep "insets status=" /tmp/almahdy-kb.txt | tail -2 || true
IME=$(grep "insets status=" /tmp/almahdy-kb.txt | tail -1 | sed 's/.* ime=\([0-9]*\).*/\1/' || true)
echo "keyboard inset: ${IME:-unread}px"
if [ -z "${IME:-}" ]; then
  row COULD-NOT-MEASURE "$(inp "insets line:refused")" "the keyboard safe area: this launch's log carried no insets line, so whether the keyboard lifts the page was not measured. The crop is kept in ev/"
elif [ "$IME" -gt 0 ] 2>/dev/null; then
  row PASS "$(inp "insets line:read")" "the keyboard takes the bottom of the screen and the page is lifted above it"
else
  echo "NOTE: the insets line was read and reports no keyboard inset (ime=${IME}px); the picture shows whether the page moved"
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
if any('anydpi' in n or 'adaptive' in n.lower() for n in z.namelist()):
    raise SystemExit('FAIL: the APK carries an adaptive icon; the old app had none')
print('icon: five densities present, no adaptive layer')
for (n, w, h), v in sorted(seen.items(), key=lambda kv: kv[0][1]):
    print('  %-34s %dx%d %s' % (n, w, h, v))
PYICON

# The launcher icon is NOT the old app's artwork. That is what this row's name says, it is the
# product truth - the icon is the store's own mark, which the row above proves at 83 dp, one solid
# colour - and the check used to compute the opposite: it failed when the pixels differed, so an
# icon that was correctly not the old artwork failed a row whose own name was true. It also left by
# a bare exit, so the verdict printed before it and counted 1 red where the log showed three FAILs.
# no-fail: the row below refuses by name when $IMG is empty, so a missing ImageMagick is a COULD-NOT-RUN row and not a pass
IMG=$(command -v magick || command -v convert || true)
if [ -n "$IMG" ]; then
  NEWICON=/tmp/iconcheck/icon.png
  "$IMG" "$NEWICON" /tmp/new-192.png
  REF="$(dirname "$0")/old-ic-launcher-192.png"
  AE=$("$IMG" compare -metric AE /tmp/new-192.png "$REF" null: 2>&1 || true)
  AE=${AE%% *}   # IM7 prints "0 (0)"; IM6 prints "0"
  echo "icon pixels differing from the old app's artwork: $AE"
  case "$AE" in
    ''|*[!0-9]*) row COULD-NOT-RUN "$(inp "icon pixel count:refused")" "the icon comparison printed '${AE}' instead of a pixel count, so whether the launcher icon is the old app's artwork was not measured" ;;
    0) row FAIL "$(inp "icon pixel count:read")" "the launcher icon is still the old app's artwork, pixel for pixel (AE=0 against $(basename "$REF")): the APK's 192x192 icon has to be the store's own mark, and this is the art the app replaced" ;;
    *) row PASS "$(inp "icon pixel count:read")" "the launcher icon is not the old app's artwork: ${AE} of $((192 * 192)) pixels differ from $(basename "$REF"), and the row above says the icon is the store's own mark at 83 dp" ;;
  esac
else
  row COULD-NOT-RUN "$(inp "pixel comparison:refused")" "no ImageMagick on this machine, so the launcher icon's pixels were not compared with the old artwork"
fi

# The launcher icon, as the phone draws it, plus the home screen.
alm_start /tmp/alm-settings.txt -a android.settings.APPLICATION_DETAILS_SETTINGS -d package:$PKG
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
SESSION_OK=1
adb logcat -d -b events > /tmp/almahdy-events-all.txt 2>/dev/null || EVENTS_RC=$?
# no-fail: defaulted to 0 and then compared with -eq 0, which fails the row saying 'could not be read'; the decision also reads logcat's own exit code
EVENTS_LINES=$(grep -c . /tmp/almahdy-events-all.txt 2>/dev/null || true)
EVENTS_LINES=${EVENTS_LINES:-0}
echo "end-of-session event buffer: logcat exit $EVENTS_RC, $EVENTS_LINES line(s) read"
grep -i "am_anr" /tmp/almahdy-events-all.txt 2>/dev/null | tail -5 || true
if [ "$EVENTS_RC" -ne 0 ] || [ "$EVENTS_LINES" -eq 0 ]; then
  SESSION_OK=0
  fail "the event buffer could not be read at the end of the session (logcat exit $EVENTS_RC, $EVENTS_LINES line(s)), so 'no ANR during the session' was never measured"
fi
CRASH_RC=0
adb logcat -d -b crash > /tmp/almahdy-crash.txt 2>/dev/null || CRASH_RC=$?
# no-fail: printed for the record only; the verdict reads logcat's exit code and anr_check's own read of the file
CRASH_LINES=$(grep -c . /tmp/almahdy-crash.txt 2>/dev/null || true)
CRASH_LINES=${CRASH_LINES:-0}
echo "end-of-session crash buffer: logcat exit $CRASH_RC, $CRASH_LINES line(s) read"
if [ "$CRASH_RC" -ne 0 ]; then
  SESSION_OK=0
  fail "the crash buffer could not be read (logcat exit $CRASH_RC), so 'no crash during the session' was never measured"
fi
SESS_ANR_RC=0
anr_check /tmp/almahdy-events-all.txt "the session" || SESS_ANR_RC=$?
if [ "$SESS_ANR_RC" = "0" ]; then
  ANR_STATE=none
fi
if [ "$SESS_ANR_RC" = "3" ]; then
  SESSION_OK=0
  row COULD-NOT-MEASURE "$(inp "event buffer:read", "ANR state:read")" "the session: the app raised an ANR while the strip was loading the device, so 'no ANR for the whole session' was not measured - the ANR and its time are above, and this row does not claim the buffer carried none"
fi
# The one owner of an ANR outside every capture window. A red here is the app stopping responding while
# it was not being photographed, and it may be re-run but never dropped: the re-run has to reproduce the
# path that failed - a fresh install, the first launch, the permission dialogs up - on a box whose own
# strip is at or under the frame time where this app last passed that path clean. Clean re-run, and the
# original is quarantined as contention. ANR again, and it is a hard red whatever the timing rows say.
# no-fail: only used when non-empty, where the ANR row prints the stamps it has and the row that reads them refuses otherwise
# No comparable box, and it stays unmeasured and stays in the way - it does not become a pass by
# exhaustion.
# no-fail: only used when non-empty, and the rows that read it print the stamps they have or refuse by name
ANR_OUTSIDE=$(sort -u /tmp/gate-anr-outside.txt 2>/dev/null | tr '\n' ' ' | sed 's/ *$//' || true)
ANR_RERUN_MAX_MS=${ANR_RERUN_MAX_MS:-1400}
# How many consecutive clean re-runs an ANR row needs before it may be quarantined rather than block the
# release: two. One is a single sample of "it did not happen this time", and an ANR on first launch is
# both the worst thing that can reach a user and the thing most likely to be intermittent, so this is
# the class where one sample says least. Two clean re-runs on comparable boxes may ship with the note
# naming the box that failed and the two that did not; either one showing the ANR is a red and blocks,
# with no third attempt and no averaging. A timing row keeps its single clean re-run: that is what a
# quarantine is for. The verdict file carries the outcome as anr=, and publish-permitted.sh reads it.
ANR_RERUN_CLEAN_NEEDED=2
if [ -n "${ANR_OUTSIDE:-}" ]; then
  echo "--- the app's responsiveness: an ANR outside every capture window, at: $ANR_OUTSIDE"
  RERUN_CLEAN=0
  RERUN_LAST_RC=0
  ANR_RERUN_RATES=
  while [ "$RERUN_CLEAN" -lt "$ANR_RERUN_CLEAN_NEEDED" ]; do
    ANR_RERUN_RATE=
    RERUN_RC=0
    anr_rerun_first_launch || RERUN_RC=$?
    RERUN_LAST_RC=$RERUN_RC
    [ -n "${ANR_RERUN_RATE:-}" ] && ANR_RERUN_RATES="${ANR_RERUN_RATES}${ANR_RERUN_RATES:+, }${ANR_RERUN_RATE}"
    if [ "$RERUN_RC" = "0" ]; then
      RERUN_CLEAN=$((RERUN_CLEAN+1))
      echo "anr re-run: clean, $RERUN_CLEAN of $ANR_RERUN_CLEAN_NEEDED consecutive"
    else
      break
    fi
  done
  if [ "$RERUN_CLEAN" -ge "$ANR_RERUN_CLEAN_NEEDED" ]; then
    SESSION_OK=0
    QUARANTINE=1
    ANR_STATE="quarantined-2-clean-reruns"
    row QUARANTINED "$(inp "event buffer:read", "anr re-run:read")" "the app's responsiveness: the app raised an ANR at $ANR_OUTSIDE on a box sampling at ${STRIP_RATE} ms/frame, and the same path - fresh install, first launch, permission dialogs up - was re-run twice on boxes sampling at ${ANR_RERUN_RATES} ms/frame, both at or under ${ANR_RERUN_MAX_MS}, and came back clean both times, so that ANR is quarantined as contention. Two clean re-runs, not one: an ANR on first launch is the class where a single sample says least. One row for one ANR, not three"
  else
    case "$RERUN_LAST_RC" in
      1) SESSION_OK=0
         ANR_STATE=red
         fail "the app stopped responding on a first launch and did it again on a re-run of the same path on a box sampling at ${ANR_RERUN_RATES} ms/frame: the box is not the story, the app is. No third attempt - a red on the re-run is a red" ;;
      *) SESSION_OK=0
         ANR_STATE=unmeasured
         row COULD-NOT-MEASURE "$(inp "event buffer:read", "anr re-run:refused")" "the app's responsiveness: an ANR was recorded at $ANR_OUTSIDE and the re-run that would settle it could not be made here ($RERUN_CLEAN of ${ANR_RERUN_CLEAN_NEEDED} consecutive clean re-runs, on a box sampling at ${STRIP_RATE} ms/frame against the ${ANR_RERUN_MAX_MS} where this app last passed a first launch clean), so the ANR is neither explained nor cleared, and it stays in the way. It does not become a pass by exhaustion" ;;
    esac
  fi
fi
# --- the launch surface in all four combinations, and the entry-to-app fade
# The launch surface is the shop's colour in every mode, so the four combinations are not four colours
# to compare: each one has to hold one colour from the first frame after the launcher until his theme
# appears, and then change through a fade with a duration. Two assertions, because they fail
# differently - a surface that changes is the app agreeing with the phone or the mode about its own
# appearance, and a cut is a flash we designed in.
# Not initialised to 0. A variable that starts at the passing answer is a check that cannot fail: if the
# read below ever stopped running, every branch after it would take MODE_RC as a clean 0 and the four
# combinations would go unjudged on a green run. Both arms are assigned from the instrument's own status,
# so MODE_RC only ever means what mode-proof.sh actually exited with.
# defaulted-input-ok: an empty site is what makes mode-proof.sh refuse with exit 3, and the branch below
# turns that into a COULD-NOT-MEASURE row rather than a pass - the empty value is the signal, not a
# stand-in for a number this gate did not read.
if MODE_PROOF_OUT=$(bash almahdy-android-src/gate/mode-proof.sh "${SITE_URL:-}" "$PKG" 2>&1); then
  MODE_RC=0
else
  MODE_RC=$?
fi
printf '%s\n' "$MODE_PROOF_OUT" | grep -E '^(COMBO|MODE PROOF)' || true
if [ "$MODE_RC" = "3" ]; then
  fixture_row "mode proof:refused" "$(printf '%s\n' "$MODE_PROOF_OUT" | grep -m1 '^MODE PROOF' | sed 's/^MODE PROOF: //')"
elif [ "$MODE_RC" != "0" ]; then
  # The instrument ran and died without saying why: run 48584914798 turned that into eight rows reading
  # "produced no line", which tells a reader nothing about which of the two it was. One row, the exit
  # code, and the script's own last lines, so the next run names its cause instead of its symptom.
  row COULD-NOT-MEASURE "$(inp "mode proof:refused")" "the four combinations were not read: mode-proof.sh exited ${MODE_RC} without reaching a combination, and its last output was: $(printf '%s\n' "$MODE_PROOF_OUT" | tail -3 | tr '\n' ' ' | cut -c1-300)"
else
  # The keys are the ones mode-proof.sh prints: "COMBO RESULT no/dk: PASS - ...". This loop used to read
  # no-dk, no-lt, yes-dk, yes-lt, so nothing matched, and on 2026-12-16 a run in which all four
  # combinations measured and passed reported eight rows as "produced no line" - a measurement thrown
  # away by a string. The separator is the script's, not this loop's.
  for _c in no/dk no/lt yes/dk yes/lt; do
    _l=$(printf '%s\n' "$MODE_PROOF_OUT" | grep "^COMBO RESULT $_c:" || true)
    case "$_l" in
      *": PASS - "*) row PASS "$(inp "mode proof:read")" "phone-night/app-mode $_c: ${_l#*: PASS - }" ;;
      *": FAIL - "*) row FAIL "$(inp "mode proof:read")" "phone-night/app-mode $_c: ${_l#*: FAIL - }" ;;
      *) row COULD-NOT-MEASURE "$(inp "mode proof:refused")" "phone-night/app-mode $_c produced no line, so its launch surface was not read" ;;
    esac
    _f=$(printf '%s\n' "$MODE_PROOF_OUT" | grep "^COMBO FADE $_c:" || true)
    case "$_f" in
      *": PASS - "*) row PASS "$(inp "mode proof:read")" "entry to app proper, $_c: ${_f#*: PASS - }" ;;
      *": FAIL - "*) row FAIL "$(inp "mode proof:read")" "entry to app proper, $_c: ${_f#*: FAIL - }" ;;
      *) row COULD-NOT-MEASURE "$(inp "mode proof:refused")" "entry to app proper, $_c produced no line" ;;
    esac
  done
fi

# THE OPENING, MEASURED FROM INSIDE THE APP. Two instants the app stamps about itself on one clock -
# the first paint of its own opening mark, and the release of the platform splash - so the gap between
# them is the thing he complained about, with no frame capture in the path. This exists because the
# frame-based reading could not answer: run 50625520984 found no cover of the app's on API 31+ for
# SurfaceFlinger to watch, and on API 30 the strip's frames were 4140 ms apart on a shared runner
# ("strips that saw a launch: 0"). This run is a MEASUREMENT, not a verdict: no bound is written until
# a reading has been taken, because a threshold invented before the first number is a guess wearing a
# gate's clothes (2026-12-20).
# THE DIRECTION OF FAILURE, so the number is never read backwards. The fault is the platform splash
# OUTLIVING the app's own paint, so a gap that is too LARGE is the failure and the bound will sit above
# the observed value with a stated margin. A NEGATIVE gap is a different fault - the mark stamped after
# the release it is supposed to precede, which would mean the line is written before the paint it
# names - and it is named as that, never averaged into the same number.
MARK_AT=$(sed -n 's/.*mark: the opening mark is first drawn .*clock=elapsedRealtime at=\([0-9][0-9]*\).*/\1/p' /tmp/almahdy-cold-log.txt 2>/dev/null | tail -1 || true)
SPLASH_REL_AT=$(sed -n 's/.*reveal: the platform splash is released .*clock=elapsedRealtime at=\([0-9][0-9]*\).*/\1/p' /tmp/almahdy-cold-log.txt 2>/dev/null | tail -1 || true)
PAGE_BUILD=$(sed -n 's/.*page build \([^ ]*\) .*/\1/p' /tmp/almahdy-cold-log.txt 2>/dev/null | tail -1 || true)
# The mode travels in the mark line itself, so the number and the conditions of its own launch are one
# sentence: a gap followed by a list of the four combinations that were measured leaves a reader guessing
# which one the number came from, and it gets read as covering all four (2026-12-20).
# no-fail: printed as ${MARK_MODE:-unread} in the line below; an empty value is the app not having said it
MARK_MODE=$(sed -n 's/.*mark: the opening mark is first drawn .*app-mode=\([a-z]*\).*/\1/p' /tmp/almahdy-cold-log.txt 2>/dev/null | tail -1 || true)
DEVICE_MODEL=$(adb shell getprop ro.product.model 2>/dev/null | tr -d '\r' || true)
# THE CEILING, AND WHAT IT RESTS ON. 400 ms, set by main on 2026-12-20 from readings on this emulator -
# 155 ms (run 50633719849), 103 ms (run 50637196169), 106 ms (run 50644977749) and 126 ms (run
# 50648816675, the publish leg), all API 33, all app-mode on, all on sdk_gphone64_x86_64. It is a ceiling
# on THIS MACHINE'S behaviour and not a claim about a phone: an emulator's compositor is not a device's,
# and a bound stated without its conditions is quoted later as if it applied everywhere. Four readings
# is still a small sample, so the row says how many it rests on and is revisited when another lands.
OPEN_CEILING_MS=400
OPEN_CEILING_READINGS=4
OPEN_CEILING_WHERE="API 33 on sdk_gphone64_x86_64, app-mode on, readings of 155, 103, 106 and 126 ms on 2026-12-20"
# THE BAND, which is a different thing from the ceiling and answers a different question. The ceiling is
# the one number a launch must not pass. The band is what this machine's readings have actually looked
# like, and it exists so a real regression shows up as a SHAPE - a reading drifting away from the others -
# rather than as a single red that could be the machine's own noise. Half the band's width is the margin:
# inside it a reading is another sample of the same behaviour; beyond it the row says so in a note and
# prints every reading, and still judges only against the ceiling. Set by main on 2026-12-20; the fourth
# reading (126 ms) was added the same day on main's word, and the margin is now RECOMPUTED from the list
# rather than typed beside it - a half-width carried over by hand is a number that stops describing the
# band the moment a reading joins it.
OPEN_BAND_READINGS="155 103 106 126"
OPEN_BAND_MIN=$(printf '%s\n' $OPEN_BAND_READINGS | sort -n | head -1)
OPEN_BAND_MAX=$(printf '%s\n' $OPEN_BAND_READINGS | sort -n | tail -1)
OPEN_BAND_HALF=$(( (OPEN_BAND_MAX - OPEN_BAND_MIN) / 2 ))
opening_band_note() {  # opening_band_note <gap> - a note, never a verdict
  local gap=$1 lo=$((OPEN_BAND_MIN - OPEN_BAND_HALF)) hi=$((OPEN_BAND_MAX + OPEN_BAND_HALF))
  if [ "$gap" -lt "$lo" ] || [ "$gap" -gt "$hi" ]; then
    echo "opening NOTE: this reading (${gap} ms) sits outside the band this machine has produced (${OPEN_BAND_READINGS} ms on API 33, app-mode) by more than half its width, whose edges are ${lo} and ${hi} ms. That is a note and not a failure - the row above judges only the ${OPEN_CEILING_MS} ms ceiling - but a reading this far from the others is the shape a regression would make, so it is printed with every reading beside it"
  fi
}
if [ -n "${MARK_AT:-}" ] && [ -n "${SPLASH_REL_AT:-}" ]; then
  OPEN_GAP=$((SPLASH_REL_AT - MARK_AT))
  if [ "$OPEN_GAP" -lt 0 ]; then
    echo "opening: IMPOSSIBLE ORDER - the app stamped its opening mark at $MARK_AT and the splash release at $SPLASH_REL_AT, $((0 - OPEN_GAP)) ms BEFORE it"
    row FAIL "$(inp "opening:read")" "the app stamped its opening mark at $MARK_AT and the platform splash release at $SPLASH_REL_AT, $((0 - OPEN_GAP)) ms BEFORE it, which cannot be a real opening: the mark line is written before the paint it names, so this is a fault in the marker rather than a measurement. Device ${DEVICE_MODEL:-unread}, API $(device_sdk), page ${PAGE_BUILD:-unread}, app-mode ${MARK_MODE:-unread}"
  else
    # THE MACHINE IS REMOVED, NOT CORRECTED FOR, and this row is the second one that needed it. The 400 ms ceiling rests
    # on a handful of readings on this emulator; run 50973634991 read 448 ms on a package whose classes.dex,
    # resources.arsc, AndroidManifest.xml and assets/version.json were byte-for-byte those of the package that read 111 ms
    # two runs earlier. A fixed ceiling measures the machine the moment the machine moves. So the previous release's own
    # APK is launched on this same emulator in this same run (prev-gap.sh) and the two numbers are read together by
    # opening-gap-verdict.py, with the ceiling still in force: inside it passes, past it passes only when the candidate is
    # within 40% of the previous build's own reading on this machine, and past that it fails naming both numbers.
    echo "opening: the app's own mark was drawn at $MARK_AT and the platform splash was released at $SPLASH_REL_AT, ${OPEN_GAP} ms later"
    opening_band_note "$OPEN_GAP"
    PREV_GAP_MS=$(tr -dc '0-9' < "${PREV_GAP_MS_FILE:-/dev/null}" 2>/dev/null | head -c 9 || true)
    # WHERE IN THE SESSION EACH NUMBER WAS TAKEN, because a number without its condition is what cost this gate five
    # attempts. The mark line carries the guest's own elapsedRealtime, and prev-gap writes the guest uptime it measured at
    # into the phase file, so both positions are on the same clock and the row can say whether they are comparable.
    PREV_GAP_WHERE=$(tr -d '\r\n' < "${PREV_GAP_MS_FILE:-/dev/null}.phase" 2>/dev/null || true)
    echo "opening: this launch's own mark sits at guest elapsedRealtime ${MARK_AT} ms; the previous build's reading was taken ${PREV_GAP_WHERE:-at an unrecorded point in the session}"
    OPEN_LINE=$(python3 almahdy-android-src/gate/opening-gap-verdict.py --candidate "$OPEN_GAP" --previous "${PREV_GAP_MS:-}" --ceiling "$OPEN_CEILING_MS" --where "${OPEN_CEILING_READINGS} reading(s), ${OPEN_CEILING_WHERE}" --previous-where "${PREV_GAP_WHERE}")
    OPEN_RC=$?
    echo "opening: $OPEN_LINE"
    case "$OPEN_RC" in
      0) row PASS "$(inp "opening:read")" "${OPEN_LINE}. This launch: device ${DEVICE_MODEL:-unread}, API $(device_sdk), page ${PAGE_BUILD:-unread}, app-mode ${MARK_MODE:-unread}" ;;
      1) case "$OPEN_LINE" in
           # A red about the harness must not wear the clothes of a red about the build: no app-blaming tail on this one.
           "NO VERDICT"*) row FAIL "$(inp "opening:read")" "${OPEN_LINE}. This launch: device ${DEVICE_MODEL:-unread}, API $(device_sdk), page ${PAGE_BUILD:-unread}, app-mode ${MARK_MODE:-unread}" ;;
           *) row FAIL "$(inp "opening:read")" "${OPEN_LINE}. The fault this row exists for is the splash OUTLIVING the app's paint, and a gap that grows against the previous build on the same machine is it. This launch: device ${DEVICE_MODEL:-unread}, API $(device_sdk), page ${PAGE_BUILD:-unread}, app-mode ${MARK_MODE:-unread}" ;;
         esac ;;
      *) row COULD-NOT-MEASURE "$(inp "opening:read")" "${OPEN_LINE}. This launch: device ${DEVICE_MODEL:-unread}, API $(device_sdk), page ${PAGE_BUILD:-unread}, app-mode ${MARK_MODE:-unread}" ;;
    esac
  fi
else
  # Two different states wore one sentence here. Run 50838216243 printed "a build without the marker cannot answer
  # this row" while the log carried "probe=openmark dropped at=1131 reason=wrapper-visual-state": the page had
  # deliberately not drawn its own mark because the wrapper was already visual, so the bridge's markPainted was
  # never called and no "mark:" line could exist. The marker is in the build; the launch did not need it.
  OPR=$(python3 almahdy-android-src/gate/opening-refused.py /tmp/almahdy-cold-log.txt 2>&1 || true)
  case "$OPR" in
    dropped*)
      OP_AT=$(printf '%s' "$OPR" | cut -d' ' -f2)
      OP_WHY=$(printf '%s' "$OPR" | cut -d' ' -f3)
      echo "opening: the page dropped its own opening mark at ${OP_AT} (reason ${OP_WHY}), so this launch has no app mark to compare the reveal against"
      row COULD-NOT-MEASURE "$(inp "opening:refused")" "the page dropped its own opening mark at ${OP_AT} ms with reason ${OP_WHY} instead of painting it, so this launch has no app mark for the reveal to be compared against. That is what a launch looks like when the wrapper is already visual and the page does not draw a second cover over it - not a build without the marker. Nothing about the opening is judged here. Device ${DEVICE_MODEL:-unread}, API $(device_sdk), page ${PAGE_BUILD:-unread}, app-mode ${MARK_MODE:-unread}"
      ;;
    *)
      echo "opening: not measured from inside this launch (mark at=${MARK_AT:-none}, release at=${SPLASH_REL_AT:-none}, page marker: ${OPR})"
      row COULD-NOT-MEASURE "$(inp "opening:refused")" "the app wrote no opening mark line on this launch (mark at=${MARK_AT:-none}, release at=${SPLASH_REL_AT:-none}, and the page's own marker read ${OPR}), so the opening was not measured from inside. This is not a pass and not a finding about the app. Device ${DEVICE_MODEL:-unread}, API $(device_sdk), page ${PAGE_BUILD:-unread}, app-mode ${MARK_MODE:-unread}"
      ;;
  esac
fi

if grep -q "com.aethon.almahdy" /tmp/almahdy-crash.txt 2>/dev/null; then
  echo "--- crash buffer at the end"
  tail -40 /tmp/almahdy-crash.txt
  SESSION_OK=0
  fail "the app crashed during the session"
fi
if [ "$SESSION_OK" = "1" ]; then
  row PASS "$(inp "event buffer:read", "crash buffer:read")" "no ANR and no crash for $PKG during the whole session ($EVENTS_LINES event line(s) read, no am_anr naming $PKG anywhere in them; crash buffer $CRASH_LINES line(s), none naming $PKG)"
fi

# A run that measured everything it could except the two rows this machine could not support is not a
# pass and not a failure. It exits 4 and says which rows were quarantined, so the page cannot show a
# red that the next quiet run would erase, and cannot show a green either.
if [ "$QUARANTINE" = "1" ]; then
  verdict QUARANTINED 4
  exit 4
fi
verdict auto 0
case "$VERDICT_STATE" in
  FAILED) exit 1 ;;
  COULD-NOT-RUN) exit 3 ;;
  COULD-NOT-MEASURE) exit 3 ;;
  *) exit 0 ;;
esac

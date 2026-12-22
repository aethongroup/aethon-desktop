#!/usr/bin/env bash
# The planted cases for the lock-screen row, run before the emulator so a row that has never been seen
# to fail costs seconds instead of a build.
#
# What this proves, and what it does not: it proves the row's own decisions - that a playing phone comes
# back green, that a stopped one comes back red only when the clock was seen stopped twice with the
# screen confirmed off, that a screen which will not go off and a page that cannot be asked come back
# NOT MEASURED rather than as a verdict on the app, and that a single wavering sample is never a red.
# It does not prove anything about a real WebView, a real media session or a real power manager: the
# device and the page are stubs here, and only a run on the emulator says what the app does.
set -u

DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
. "$DIR/lock-screen.sh"    # the row itself; the stubs below replace its three instruments

PKG=com.aethon.nur
NM=0
FAILS=0
BAD=0
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

fail() { echo "    [fail] $1"; FAILS=$((FAILS + 1)); }
sleep() { :; }             # the row's waits are not what is under test

# The planted device. SCREEN_BEFORE is the screen before the lock; SCREEN_AFTER what it reads after it,
# and SELF_WAKE=yes makes the second read after the wait come back Awake - a screen that lit itself.
T_SEQ=""; SESSION=""; SVC="absent"; KEY_26="ok"; SELF_WAKE="no"; SCREEN_AFTER="Asleep"; WAIVED=""
# gate.sh's waiver reader. A waiver is a reviewed line in tools/ci/gate-waivers.json naming this row and
# why this machine cannot measure it; it is printed beside the row and it never covers a red.
waived() { [ -n "$WAIVED" ] && { echo "$WAIVED"; return 0; }; return 1; }
plant() {  # <T_SEQ> <SESSION> <SVC> [KEY_26] [SELF_WAKE] [WAIVED]
  T_SEQ=$1; SESSION=$2; SVC=$3; KEY_26=${4:-ok}; SELF_WAKE=${5:-no}; WAIVED=${6:-}
  printf '%s\n' $T_SEQ > "$TMP/seq"
  echo 0 > "$TMP/ix"; echo 0 > "$TMP/after"; echo before > "$TMP/screen"
  NM=0; FAILS=0
}
next_t() { local i; i=$(cat "$TMP/ix"); i=$((i + 1)); echo $i > "$TMP/ix"; sed -n "${i}p" "$TMP/seq"; }
player_now() {  # the page: one position per read, and exit 3 when the script of positions runs out
  local t; t=$(next_t)
  [ -n "$t" ] || return 3
  printf '{"t":%s,"paused":false,"src":"https://appassets.androidplatform.net/assets/www/audio/x.mp3"}' "$t"
}
wakefulness() {  # the power manager
  [ "$(cat "$TMP/screen")" = before ] && { echo Awake; return; }
  local i; i=$(cat "$TMP/after"); i=$((i + 1)); echo $i > "$TMP/after"
  if [ "$i" -eq 1 ]; then echo "$SCREEN_AFTER"; return; fi
  [ "$SELF_WAKE" = yes ] && echo Awake || echo "$SCREEN_AFTER"
}
adb() {  # only the calls this row makes
  shift
  case "$*" in
    "input keyevent 26") echo after > "$TMP/screen"
                         if [ "$KEY_26" = ok ]; then SCREEN_AFTER=Asleep; else SCREEN_AFTER=Awake; fi ;;
    "input keyevent 223") [ "$KEY_26" = ok ] || SCREEN_AFTER=Awake ;;
    "input keyevent 224"|"wm dismiss-keyguard") : ;;
    "dumpsys power") echo "  mWakefulness=$(wakefulness)" ;;
    "dumpsys media_session")
      if [ -n "$SESSION" ]; then
        printf 'MediaSessionService, s: MediaSession stack for %s\n  state=PlaybackState {state=%s, position=-1, speed=1.0}\n' "$PKG" "$SESSION"
      else echo "no sessions"; fi ;;
    "dumpsys activity services $PKG")
      [ "$SVC" = present ] && echo "  ServiceRecord{abc u0 $PKG/.PlaybackService}" || echo "  (nothing)" ;;
    *) : ;;
  esac
}

check() {  # <name> <want NM> <want FAILS> <a line the output must carry>
  local name=$1 want_nm=$2 want_fails=$3 want_line=$4 got_nm got_fails
  # In this shell, not a subshell: NM and FAILS are the row's verdict and a subshell would swallow them.
  NM=0; FAILS=0
  lock_screen_playback "$name" > "$TMP/out" 2>&1
  sed 's/^/      /' "$TMP/out"
  got_nm=$NM; got_fails=$FAILS
  if [ "$got_nm" = "$want_nm" ] && [ "$got_fails" = "$want_fails" ] \
     && grep -qF -- "$want_line" "$TMP/out"; then
    echo "  OK   $name: NM=$got_nm FAILS=$got_fails"
  else
    echo "  BAD  $name: wanted NM=$want_nm FAILS=$want_fails and \"$want_line\", got NM=$got_nm FAILS=$got_fails"
    BAD=$((BAD + 1))
  fi
}

echo "--- lock-screen row: the planted cases"
# A phone that plays through the lock: the clock moves with the screen on, moves again with it off, and
# the session is still PLAYING. This is the green, and it must not be reachable without the movement.
plant "10.00 13.00 20.50 23.50" 3 present
check playing-through-the-lock 0 0 "PASS: the sound kept playing with the screen off"

# The defect this row exists for: it was playing, the screen went off, and the clock stopped. Red.
plant "10.00 13.00 13.00 13.00" "" absent
check stopped-at-the-lock 0 1 "the recitation stopped when the screen went off"

# One sample that crept forward but not by a second, and reads that disagree: never a red.
plant "10.00 13.00 13.20 13.90" 3 present
check a-wavering-sample 1 0 "neither clearly moving nor clearly stopped"

# A page that was not playing before the lock: a stopped clock after it proves nothing.
plant "10.00 10.05" 3 present
check not-playing-before-the-lock 1 0 "nothing was playing to carry across the lock"

# The screen would not go off, so nothing about a dark screen was measured.
plant "10.00 13.00 20.00 23.00" 3 present no
check the-screen-would-not-go-off 1 0 "the screen did not go off"

# The page could not be asked with the screen off: could-not-measure, and the phone's own readings are
# printed so the reader can see what the device did say.
plant "10.00 13.00" "" present
check the-page-could-not-be-asked 1 0 "could not be asked with the screen off"

# The sound kept playing but the phone held no PLAYING session: the playing half is green, the
# notification half is not, and that is not a pass.
plant "10.00 13.00 20.00 23.00" "" present
check playing-with-no-session 1 0 "playing half is green"

# A screen that lit itself during the wait: the readings are not a dark-screen reading.
plant "10.00 13.00 20.00 23.00" 3 present ok yes
check the-screen-came-back-on 1 0 "came back on by itself"

# An emulator that will not darken is an instrument this machine does not have, and the repository's
# waiver is how that is said: printed, and not counted against the run - but a red is still a red.
plant "10.00 13.00 20.00 23.00" 3 present no "" "2026-12-12: this emulator has no display to darken"
# The row now prints its id before the waiver, because tools/release/gate-allowance.sh can only carry a row
# it can name: run 51153638455 reds with this row waived and the allowance refusing, "the gate exited 3 and
# named no unmeasured row". The assertion carries both halves - the id, and the date of the waiver.
check a-waived-instrument 0 0 "NOT MEASURED [nur-android/lock-screen] (waived 2026-12-12"
# A waiver must not cover a red: the same waiver, on a phone that stopped playing, is still a failure.
plant "10.00 13.00 13.00 13.00" "" absent ok "" "2026-12-12: this emulator has no display to darken"
check a-waiver-does-not-cover-a-red 0 1 "the recitation stopped when the screen went off"

if [ "$BAD" != 0 ]; then
  echo "FAIL: $BAD planted case(s) came back wrong, so the lock-screen row cannot be trusted on a device"
  exit 1
fi
echo "PASS: the lock-screen row is green on a playing phone, red on a stopped one, and NOT MEASURED on everything it could not see"

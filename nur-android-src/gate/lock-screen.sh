# The lock-screen row: press play, turn the screen off, and read whether the sound is still there.
#
# It lives in its own file for the same reason back-row.sh does: the row's three endings have to be
# provable without a phone, and lock-screen-selftest.sh runs the planted cases - a playing phone, a
# stopped one, a screen that will not go off, a page that cannot be asked, a sample that wavers, a
# screen that comes back on by itself - before the emulator starts. A row that has only ever been seen
# to pass has not been shown to be able to fail.
#
# Sourced by gate.sh, which owns PKG, NM and fail. Every echo of NOT MEASURED sets NM, and the run
# ends at exit 3: not green, and not a verdict about the app.

# The page's own player, asked over the devtools channel rather than grepped out of logcat. The app
# prints one probe=audio line per play, so a second grep of the log hands back the same line the first
# one did and calls a reading taken before the lock a reading taken after it. Exit 3 from page-probe is
# "the page could not be asked at all", which is not a verdict about the app.
# Every NOT MEASURED in this row goes through nm(), so a waiver is applied the way the rest of this gate
# applies one: printed beside the row, and never covering a red. An instrument this machine cannot carry -
# an emulator that will not darken, a page that cannot be asked - is named in tools/ci/gate-waivers.json
# as nur-android/lock-screen with its reason and date, and until it is, the run is not green on this row.
nm() {  # <text> -> one line the allowance can name: the row id is printed, waived or not
  # The id is not decoration. tools/release/gate-allowance.sh can only carry a row it can name by id, and
  # this row printed its text with no id, so run 51153638455 ended exit 3 with the screen-off row already
  # waived in tools/ci/gate-waivers.json and the allowance refusing anyway: "the gate exited 3 and named no
  # unmeasured row, so there is nothing this allowance could name". A waiver that the reader cannot match is
  # a waiver that does not exist. The waived form keeps the date and reason after the id.
  local w
  if w=$(waived nur-android/lock-screen 2>/dev/null); then
    echo "NOT MEASURED [nur-android/lock-screen] (waived $w): $1"
  else
    echo "NOT MEASURED [nur-android/lock-screen]: $1"
    NM=1
  fi
}
player_now() {
  python3 nur-android-src/gate/page-probe.py --pkg "$PKG" eval \
    '(()=>{const a=document.querySelector("audio");return a?JSON.stringify({t:a.currentTime,paused:a.paused,src:a.currentSrc||""}):JSON.stringify({t:null,noaudio:true})})()' 2>/dev/null
}
player_t() { printf '%s' "${1:-}" | python3 -c 'import json,sys
d=json.load(sys.stdin); t=d.get("t")
print("" if t is None else "%.2f" % float(t))' 2>/dev/null || true; }
# "Awake", "Asleep", "Dozing" - the device's own word for the screen, so a row can say whether the
# screen it is reporting on was actually off.
wakefulness() { adb shell dumpsys power 2>/dev/null | tr -d '\r' | sed -n 's/.*mWakefulness=\([A-Za-z]*\).*/\1/p' | head -1; }
# The row the user would actually feel: press play, turn the screen off, and see whether the sound is
# still there 25 seconds later. The service, the type permission and the wake lock are all in service
# of this one thing, and until now nothing measured it - the gate proved the permission was declared and
# the service existed, which is a claim about the manifest, not about a phone in a pocket.
#
# Three endings, and there is no fourth:
#   PASS - the screen was CONFIRMED off, the page's own clock advanced across the lock (read twice, a
#          settle apart, and the second read agrees), and the phone still held a media session of this
#          package in PLAYING. That is "the sound kept going and the shade still shows it".
#   FAIL - the screen was confirmed off at both ends, and every instrument that answered agreed the
#          clock had stopped: two reads a second apart with the same position, no advance between them.
#          One wavering sample never gets here; it is a could-not-measure.
#   NM   - the screen would not go off, the page could not be asked, or the reads disagreed. NOT
#          MEASURED sets NM, and the run ends at exit 3: not green, and not a verdict about the app.
#
# The media session's own position is no help as a clock: PlaybackService sets PLAYBACK_POSITION_UNKNOWN
# and never updates it, so the session says "the service is up", and the page's clock is what says
# "sound is still moving". Both are read, because a green that skipped the session would call a playing
# phone green while the notification a person expects was gone.
lock_screen_playback() {  # <label>
  # The tool this row measures with, asserted before it is used. A missing adb and an adb that answers
  # nothing look identical from inside every read below, and one of them is a defect in the app: the
  # sweep's tool-absence gate named the two dumpsys reads further down for exactly this.
  command -v adb >/dev/null 2>&1 || {
    nm "there is no adb on this machine, so the screen and the sound could not be read at all. Nothing here is a verdict about the app."
    return
  }
  local label=$1 before b1 b2 t0 t1 t2 w0 w1 w2 sess svc pkg_sess svc_fg moved rc0
  w0=$(wakefulness)
  if [ "$w0" != "Awake" ]; then
    nm "the screen was not awake before this row (mWakefulness=${w0:-unreadable}), so there was no lit screen to turn off. Nothing here is a verdict about the app."
    return
  fi
  before=$(player_now); rc0=$?
  t0=$(player_t "$before")
  if [ -z "$t0" ]; then
    nm "the page could not be asked for its player before the lock (page-probe exit $rc0: $(printf '%s' "$before" | cut -c1-140)), so there was nothing to follow across it. Nothing here is a verdict about the app."
    return
  fi
  echo "    lock-screen row: with the screen on the page's player is at ${t0}s"
  # The clock has to be moving before the lock, or a stopped clock after it proves nothing: a page that
  # was never playing would come back "stopped" and this row would call the app broken for it.
  sleep 3
  b0=$(player_now); t0b=$(player_t "$b0")
  if [ -z "$t0b" ]; then
    nm "the page answered once and then could not be asked again with the screen on, so there was no moving clock to follow across the lock. Nothing here is a verdict about the app."
    return
  fi
  if [ "$(python3 -c 'import sys;a,b=(float(x) for x in sys.argv[1:3]);print("yes" if b > a + 1.0 else "no")' "$t0" "$t0b")" != "yes" ]; then
    nm "with the screen on the page's clock did not move (${t0}s, then ${t0b}s three seconds later), so nothing was playing to carry across the lock. Nothing here is a verdict about the app."
    return
  fi
  echo "    lock-screen row: the clock moved with the screen on, ${t0}s -> ${t0b}s; locking now"
  t0=$t0b
  # 26 is KEYCODE_POWER. A row that reads a lit screen and reports what it sees is not a lock-screen
  # row at all, so the screen is confirmed off before anything is measured, and again after the wait.
  adb shell input keyevent 26 >/dev/null 2>&1 || true
  sleep 3
  w1=$(wakefulness)
  if [ "$w1" = "Awake" ]; then
    adb shell input keyevent 223 >/dev/null 2>&1 || true   # 223 is KEYCODE_SLEEP: one more attempt
    sleep 3
    w1=$(wakefulness)
  fi
  if [ -z "$w1" ]; then
    nm "the screen's wakefulness could not be read after two attempts to sleep it, so whether the screen went off - and whether the sound survives a dark screen - was not measured. Nothing here is a verdict about the app."
    adb shell input keyevent 224 >/dev/null 2>&1 || true
    return
  fi
  case "$w1" in
    Asleep|Dozing|Dreaming) ;;
    *)
      nm "the screen did not go off (mWakefulness=$w1 after two attempts), so whether the sound survives a dark screen was not measured. Nothing here is a verdict about the app."
      adb shell input keyevent 224 >/dev/null 2>&1 || true
      return ;;
  esac
  echo "    lock-screen row: screen confirmed off (mWakefulness=$w1); 25 seconds of nothing, then the device is read"
  sleep 25
  sess=$(adb shell dumpsys media_session 2>/dev/null | tr -d '\r')
  svc=$(adb shell dumpsys activity services "$PKG" 2>/dev/null | tr -d '\r')
  b1=$(player_now)
  sleep 3
  b2=$(player_now)
  w2=$(wakefulness)
  # dumpsys media_session prints "state=PlaybackState {state=N, ...}": 3 is PLAYING, 2 PAUSED,
  # 1 STOPPED, 0 NONE.
  pkg_sess=$(printf '%s\n' "$sess" | grep -A12 "$PKG" | grep -m1 -oE 'state=PlaybackState \{state=[0-9]+' | grep -oE '[0-9]+$' || true)
  svc_fg=$(printf '%s' "$svc" | grep -m1 'PlaybackService' || true)
  t1=$(player_t "$b1"); t2=$(player_t "$b2")
  # The media-session state is a read, and a read that produced nothing is not state "none": none is a
  # real PlaybackState (0). So the sentence carries which of the two it is, rather than a default that
  # reads like an answer.
  if [ -n "$pkg_sess" ]; then sess_phrase="state $pkg_sess"; else sess_phrase="not read"; fi
  echo "    lock-screen row: with the screen off the page's player read ${t1:-could not be asked}, then ${t2:-could not be asked} three seconds later; media_session state for $PKG: $sess_phrase; PlaybackService: $([ -n "$svc_fg" ] && echo present || echo absent)"
  adb shell input keyevent 224 >/dev/null 2>&1 || true
  adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
  sleep 2
  case "$w2" in
    Awake)
      nm "the screen came back on by itself while this row was reading (mWakefulness=Awake at the second check), so the readings are not a dark-screen reading. Nothing here is a verdict about the app."
      return ;;
  esac
  if [ -z "$t1" ] || [ -z "$t2" ]; then
    nm "the page could not be asked with the screen off, so whether the sound kept playing was not read. The phone's own readings were session $sess_phrase and PlaybackService $([ -n "$svc_fg" ] && echo present || echo absent). Nothing here is a verdict about the app."
    return
  fi
  moved=$(python3 - "$t0" "$t1" "$t2" <<'PYM'
import sys
t0, t1, t2 = (float(x) for x in sys.argv[1:4])
# Two reads a settle apart decide it. Ahead by more than a second and still ahead on the later read is
# moving; both reads within 50ms of the position before the lock is stopped. Anything else - a sample
# that crept forward but not by a second, reads that disagree - is unsettled and is never a red.
if t2 > t0 + 1.0 and t2 >= t1:
    print('yes')
elif abs(t2 - t0) <= 0.05 and abs(t1 - t0) <= 0.05:
    print('no')
else:
    print('unsettled')
PYM
)
  case "$moved" in
    yes)
      if [ "${pkg_sess:-}" = "3" ]; then
        echo "    PASS: the sound kept playing with the screen off - the page's clock went ${t0}s -> ${t2}s across the lock, and the phone still held this package's media session in PLAYING"
      elif [ -n "$svc_fg" ]; then
        nm "the sound kept playing with the screen off (${t0}s -> ${t2}s) and PlaybackService is up, but the phone reported no PLAYING media session for this package (state $sess_phrase), so the notification a person expects was not measured. The playing half is green; the session half is not."
        return
      else
        nm "the sound kept playing with the screen off (${t0}s -> ${t2}s) but neither a PLAYING media session nor a PlaybackService record is on the device, so the shade a person expects was not measured. The playing half is green; the session half is not."
        return
      fi ;;
    no)
      echo "    the screen was off at both checks (mWakefulness=$w1, then $w2) and the page's clock did not move: ${t0}s before the lock, ${t1}s and ${t2}s after it"
      fail "the recitation stopped when the screen went off - the page's clock held at ${t0}s across 25 seconds with the screen confirmed off, so the app stops playing when the phone goes dark" ;;
    *)
      nm "the position with the screen off was neither clearly moving nor clearly stopped (${t0}s before the lock, ${t1}s and ${t2}s after it), so this run does not call it either way"
      return ;;
  esac
}

#!/usr/bin/env bash
# The page's own answer after a resume, and nothing else.
#
# Three things this check has to tell apart, because on 9 Dec it could tell apart none of them
# (run 48201285507 reported "the page did not report itself visible" when the emulator had killed
# the app and a cold start came back):
#
#   1. A real resume, where the page reports itself visible. PASS.
#   2. A cold start, where the app process is new and no visibilitychange can ever fire. That is
#      the emulator's doing, and the message has to say so instead of blaming the page.
#   3. A live page that simply never answers. That is a real fault in the page.
#
# Two rules make that possible:
#   - Only the page's own line counts: "js-after resume ...", which is eon-open.js answering through
#     mark() - the js- is mark()'s prefix, not part of the words. The wrapper also logs a line at
#     onResume, and its hidden= is derived from whether the app has announced itself, not from
#     visibility, so it can never be evidence about visibility. Since 1.12.9 that line carries its own
#     prefix, "wrapper-after resume up=<0|1> ...", because until then both lines began with the same
#     words and only the prefix told them apart: a wrapper line saying vis=visible would have read as
#     the page answering. It is printed for diagnosis only.
#   - Lines count only if they are stamped at or after the moment the activity came back.
#     `logcat -c` does not reliably clear this image: run 48201285507 kept lines from forty seconds
#     earlier, and a stale passing line is the worst kind of green.
#
# Exit: 0 pass, 1 the page did not answer on a live process, 2 the process changed (cold start).
set -u
# The verdict codes come from tools/gate/codes.json: a resume the emulator destroyed measured nothing,
# and 2 was a number this check invented for it. 3 says "nothing was measured" and moves with the file.
. "$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")/../../tools/gate" 2>/dev/null && pwd)/verdict.sh" \
  || { echo "FAIL: the gate exit-code convention (tools/gate/codes.json) could not be read, so this check does not know what to exit with"; exit 1; }
PKG=${PKG:-com.aethon.eon}
  # defaulted-input-ok: derived from PKG two lines above, and names the activity inside that same package
ACT=${ACT:-$PKG/.MainActivity}
EV=${EV:-ev}
ADB=${ADB:-adb}
WINDOW=${WINDOW:-20}
HOME_WAIT=${HOME_WAIT:-4}
ATTEMPTS=${ATTEMPTS:-2}
RELAUNCH_WAIT=${RELAUNCH_WAIT:-10}
RAW="$EV/eon-resume-raw.txt"
mkdir -p "$EV"

pid_of() { $ADB shell pidof "$PKG" 2>/dev/null | tr -d '\r' | awk '{print $1; exit}'; }

# Lines whose own timestamp is at or after the stamp, that are the page's own answer.
fresh_answer() {
  awk -v s="$1" '
    match($0, /^[0-9][0-9]-[0-9][0-9] [0-9][0-9]:[0-9][0-9]:[0-9][0-9]/) {
      if (substr($0, RSTART, RLENGTH) >= s) print
    }' "$RAW" | grep -q "js-after resume .*vis=visible hidden=false"
}

one_cycle() {
  local before after stamp t0 i
  before=$(pid_of)
  if [ -z "$before" ]; then
    # Run 48202967396 reached this point with no app at all: ActivityManager had killed it eight
    # seconds earlier ("depends on provider com.google.android.gms/.fonts.provider.FontsProvider in
    # dying proc com.google.android.gms.persistent"), the same death that produced run 48201285507's
    # cold start. Nothing had been measured yet, so bring the app back once and measure the thing
    # the check exists for. If it will not come back, that is the emulator's answer, not the page's.
    echo "resume: $PKG was not running when the cycle started - the emulator had killed it; relaunching once"
    $ADB shell am start -W -n "$ACT" >/dev/null 2>&1 || true
    for i in $(seq 1 "$RELAUNCH_WAIT"); do
      sleep 1
      before=$(pid_of)
      [ -n "$before" ] && break
    done
  fi
  if [ -z "$before" ]; then
    echo "resume: $PKG did not come back after a relaunch, so there was nothing to resume and"
    echo "        nothing was measured - the emulator destroyed the app before the check began"
    return 2
  fi
  $ADB shell input keyevent KEYCODE_HOME >/dev/null 2>&1 || true
  sleep "$HOME_WAIT"
  stamp=$($ADB shell date +"%m-%d %H:%M:%S.000" 2>/dev/null | tr -d '\r')
  [ -n "$stamp" ] || stamp="00-00 00:00:00.000"
  t0=$(cut -d' ' -f1 /proc/uptime 2>/dev/null || echo "")
  $ADB shell am start -W -n "$ACT" >/dev/null 2>&1 || true
  for i in $(seq 1 "$WINDOW"); do
    sleep 1
    $ADB logcat -d 2>/dev/null > "$RAW" || true
    if fresh_answer "$stamp"; then
      ANSWER_S=$(awk -v a="${t0:-0}" -v b="$(cut -d' ' -f1 /proc/uptime)" 'BEGIN{printf "%d", b-a}')
      return 0
    fi
  done
  $ADB logcat -d 2>/dev/null > "$RAW" || true
  after=$(pid_of)
  if [ "${after:-gone}" != "$before" ]; then
    echo "resume: the app came back as a different process ($before -> ${after:-gone})"
    echo "resume: the emulator destroyed it during HOME instead of keeping it, so this cycle was a"
    echo "        cold start and no visibilitychange could fire - the page was never asked"
    return 2
  fi
  return 1
}

ANSWER_S=""
RC=1
for attempt in $(seq 1 "$ATTEMPTS"); do
  RC=0
  one_cycle || RC=$?
  [ "$RC" -eq 0 ] && break
  if [ "$attempt" -lt "$ATTEMPTS" ]; then
    echo "resume: attempt $attempt did not pass (rc=$RC), running the cycle again once"
  fi
done
echo "--- the lines this check read, last three:"
grep -E "wrapper-after resume |js-after resume " "$RAW" 2>/dev/null | tail -3 || true
case "$RC" in
  0)
    echo "PASS: the page reports itself visible after resume - first answer ${ANSWER_S}s after the activity came back (window ${WINDOW}s, polled every second)"
    exit "$GATE_PASS" ;;
  2)
    echo "FAIL: the emulator destroyed the app instead of resuming it (the pid changed across HOME), so this run measured the emulator and not the page - nothing here says the app is wrong"
    exit "$GATE_COULD_NOT_RUN" ;;
  *)
    echo "FAIL: no 'js-after resume ... vis=visible hidden=false' within ${WINDOW}s of the activity coming back on the same process, polled every second - the page never reported itself visible after a real resume"
    exit "$GATE_FAIL" ;;
esac

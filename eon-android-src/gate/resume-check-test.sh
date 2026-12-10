#!/usr/bin/env bash
# Proves the resume check on logcats we actually have, without an emulator.
#
# Each fixture is real: good.txt is the resume from run 48191369638 (which passed), cold.txt is the
# three cold-start probes from run 48201285507 (which the old check read as a page fault), and
# stale.txt is the shape that makes a buffer-clearing check dangerous - a passing line from an
# earlier cycle still sitting in the log.
#
# The old check's answer is printed beside each case, computed the way it was written, so the
# difference is visible rather than asserted.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
# The verdict codes are read from tools/gate/codes.json, not typed here: this file proves the
# checker, and a test that hard-codes the contract goes red when the contract moves while the
# checker is right.
. "$HERE/../../tools/gate/verdict.sh" || { echo "COULD-NOT-RUN: tools/gate/codes.json could not be read, so this test does not know the verdict codes"; exit 3; }
CHECK="$HERE/resume-check.sh"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/bin" "$WORK/state"

cat > "$WORK/bin/adb" <<'ADB'
#!/usr/bin/env bash
state=$FAKE_STATE
case "${1:-}" in
  shell)
    shift
    case "$*" in
      pidof*) n=$(cat "$state/n" 2>/dev/null || echo 0); n=$((n+1)); echo "$n" > "$state/n"
              v=$(echo "$FAKE_PIDS" | awk -v n="$n" '{print $n}')
              [ -n "$v" ] || v=$(echo "$FAKE_PIDS" | awk '{print $NF}')
              # EMPTY is an app that is not running: pidof prints nothing at all.
              [ "$v" = EMPTY ] || echo "$v" ;;
      date*)  echo "$FAKE_STAMP" ;;
      *)      true ;;
    esac ;;
  logcat)
    if [ "${2:-}" = "-d" ]; then cat "$FAKE_LOGCAT"; else true; fi ;;
  *) true ;;
esac
ADB
chmod +x "$WORK/bin/adb"

cat > "$WORK/good.txt" <<'LOG'
12-09 00:01:53.813  5860  5944 I EONSTART: wrapper-after resume up=0 vis=visible hidden=true cover=gone painted=0
12-09 00:02:21.134  5860  5944 I EONSTART: wrapper-after resume up=1 vis=hidden hidden=false cover=gone painted=1
12-09 00:02:21.464  5860  5944 I EONSTART: js-after resume vis=visible hidden=false cover=gone painted=1 27985ms
LOG
cat > "$WORK/cold.txt" <<'LOG'
12-09 01:06:08.954  5560  5680 I EONSTART: wrapper-after resume up=0 vis=visible hidden=true cover=gone painted=0
12-09 01:06:09.469  5560  5680 I EONSTART: js-app-first-paint 928ms
12-09 01:06:31.325  6202  6304 I EONSTART: wrapper-after resume up=0 vis=visible hidden=true cover=gone painted=0
12-09 01:06:59.683  7160  7289 I EONSTART: wrapper-after resume up=0 vis=visible hidden=true cover=gone painted=0
12-09 01:07:00.433  7160  7289 I EONSTART: js-app-first-paint 1258ms
LOG
cat > "$WORK/stale.txt" <<'LOG'
12-09 01:06:20.000  7160  7289 I EONSTART: js-after resume vis=visible hidden=false cover=gone painted=1 900ms
12-09 01:06:59.683  7160  7289 I EONSTART: wrapper-after resume up=0 vis=visible hidden=true cover=gone painted=0
LOG
printf '12-09 01:07:00.433  7160  7289 I EONSTART: js-app-first-paint 1258ms\n' > "$WORK/silent.txt"
# 1.12.9's reason for existing: the wrapper's own line, saying exactly what the page is supposed to
# say, with no page line anywhere. Before the prefix split this was a green.
cat > "$WORK/wrapper-only.txt" <<'LOG'
12-09 01:06:59.683  7160  7289 I EONSTART: wrapper-after resume up=1 vis=visible hidden=false cover=gone painted=1
LOG

fail=0
t() { # name expected-rc pids stamp log
  rm -rf "$WORK/state"; mkdir -p "$WORK/state"
  out=$(PATH="$WORK/bin:$PATH" FAKE_STATE="$WORK/state" FAKE_PIDS="$3" FAKE_STAMP="$4" FAKE_LOGCAT="$5" \
        PKG=com.aethon.eon ACT=com.aethon.eon/.MainActivity EV="$WORK/ev" \
        WINDOW=1 HOME_WAIT=0 ATTEMPTS=1 RELAUNCH_WAIT=1 bash "$CHECK" 2>&1); rc=$?
  # the old check, as it was written: whole buffer, no timestamp, no pid
  if grep -q "after resume .*vis=visible hidden=false" "$5"; then old=0; else old=1; fi
  if [ "$rc" = "$2" ]; then printf 'ok   %-34s new rc=%s   old rc=%s\n' "$1" "$rc" "$old"
  else printf 'FAIL %-34s new rc=%s (want %s)   old rc=%s\n' "$1" "$rc" "$2" "$old"; fail=1; fi
}
t "a real resume passes" "$GATE_PASS" "5860 5860" "12-09 00:02:20.000" "$WORK/good.txt"
t "cold start names the emulator" "$GATE_COULD_NOT_RUN" "5560 7160" "12-09 01:06:57.000" "$WORK/cold.txt"
t "stale passing line does not count" "$GATE_FAIL" "7160 7160" "12-09 01:06:57.000" "$WORK/stale.txt"
t "live process that never answers" "$GATE_FAIL" "7160 7160" "12-09 01:07:00.000" "$WORK/silent.txt"
t "the wrapper's own line is not an answer" "$GATE_FAIL" "7160 7160" "12-09 01:06:57.000" "$WORK/wrapper-only.txt"
# run 48202967396: the emulator killed the app before the cycle began (GMS again), so the check has
# to bring it back and measure, not report a page fault for an app that was not there.
t "killed before the cycle, relaunched" "$GATE_PASS" "EMPTY 5860 5860" "12-09 00:02:20.000" "$WORK/good.txt"
t "killed before the cycle, never back" "$GATE_COULD_NOT_RUN" "EMPTY" "12-09 00:02:20.000" "$WORK/good.txt"
[ "$fail" = 0 ] && echo "resume-check: all seven cases behave - the cold start, the stale line, the killed app and the wrapper line are the four the old check could not tell apart"
exit "$fail"

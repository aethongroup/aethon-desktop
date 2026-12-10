#!/usr/bin/env bash
# Drive the LUCID agent's glass bench on a booted emulator.
#
# The emulator action runs each line of its `script` in its own shell, so a for/do/done
# written there dies with "end of file unexpected (expecting done)" - run 47934157888
# failed exactly that way. Everything the bench needs therefore lives in this file.
#
# It does not judge anything: it installs the APK the workflow fetched, puts the app in
# front, waits for the WebView, and runs the bench twice back to back. The bench exits 2
# with NOT MEASURED when it has nothing to measure, and that exit is printed and kept.
set -u

FRAMES="${1:-180}"
PANELS="${2:-4}"

mkdir -p ev

# A run is measured only if it said so and left something behind. Three different answers, kept apart:
# 0 measured, 2 the bench's own NOT MEASURED, anything else a failure of the bench, and an exit 0 with no
# parseable json is not a measurement either.
judge_run() { # n rc jsonfile errfile
  local n="$1" r="$2" f="$3" e="$4"
  if [ "$r" -ne 0 ]; then
    if [ "$r" -eq 2 ]; then
      echo "COULD-NOT-RUN: bench run $n exited 2 - the bench itself says NOT MEASURED, so there is no number to read"
    else
      echo "COULD-NOT-RUN: bench run $n exited $r: $(head -c 300 "$e" 2>/dev/null | tr '\n' ' ')"
    fi
    return 1
  fi
  if [ ! -s "$f" ]; then
    echo "COULD-NOT-RUN: bench run $n exited 0 and wrote no json, so its number was never produced"
    return 1
  fi
  python3 -c 'import json,sys; json.load(open(sys.argv[1]))' "$f" 2>/dev/null \
    || { echo "COULD-NOT-RUN: bench run $n wrote a json that does not parse, so its number was never produced"; return 1; }
  return 0
}


if [ "${1:-}" = "--selftest" ]; then
  rc=0; T=$(mktemp -d)
  printf '{"fps": 58.1}' > "$T/good.json"; : > "$T/empty.json"; printf 'not json' > "$T/bad.json"; printf 'boom\n' > "$T/err.txt"
  judge_run 1 0 "$T/good.json" "$T/err.txt" >/dev/null || { echo "SELFTEST FAIL: a run that exited 0 with a good json was not counted as measured"; rc=1; }
  judge_run 1 2 "$T/good.json" "$T/err.txt" >/dev/null && { echo "SELFTEST FAIL: a bench that said NOT MEASURED was counted as a measurement"; rc=1; }
  judge_run 1 1 "$T/good.json" "$T/err.txt" >/dev/null && { echo "SELFTEST FAIL: a failed run with a json was counted as a measurement"; rc=1; }
  judge_run 1 0 "$T/empty.json" "$T/err.txt" >/dev/null && { echo "SELFTEST FAIL: an exit 0 with an empty json was counted as a measurement"; rc=1; }
  judge_run 1 0 "$T/bad.json" "$T/err.txt" >/dev/null && { echo "SELFTEST FAIL: a json that does not parse was counted as a measurement"; rc=1; }
  rm -rf "$T"
  [ "$rc" -eq 0 ] && echo "SELFTEST PASS: measured, NOT MEASURED, failed and empty-json are four different answers"
  exit "$rc"
fi

# An absent tool is not a red and not a green: it is a bench that could not look. adb and python3 are the
# two this bench reads numbers out of, and lint-tool-absence.py wants that said in the file rather than
# inferred from a swallowed "command not found" - the shape that produced Al-Mahdi's "0 frames read".
need() { # tool
  command -v "$1" >/dev/null 2>&1 || { echo "COULD-NOT-RUN: $1 is not on this machine, so nothing this bench measures could be measured"; exit 3; }
}
need adb
need python3

adb install -r LUCID.apk || { echo "FAIL: LUCID.apk did not install, so nothing was measured"; exit 1; }
adb logcat -c || true
adb shell monkey -p com.aethon.lucid -c android.intent.category.LAUNCHER 1 || true

# Is the app up? One read cannot say: an empty answer from a failed adb looks exactly like an app that is
# not running, and a single non-empty read cannot tell "it is up" from "I looked once and saw what I
# expected". So the process is read twice a second apart, and adb's own status is counted separately from
# "the app is not there" - a bench that cannot look is not a bench that found the app missing.
P=""; READ_FAILS=0; TRIES=0
for i in $(seq 1 30); do
  TRIES=$i
  out=$(adb shell pidof com.aethon.lucid 2>&1); rc=$?
  P=$(printf '%s' "$out" | tr -d '\r')
  if [ "$rc" -ne 0 ]; then READ_FAILS=$((READ_FAILS + 1)); P=""; sleep 2; continue; fi
  if [ -n "$P" ]; then
    sleep 1
    P2=$(adb shell pidof com.aethon.lucid 2>&1); rc2=$?
    P2=$(printf '%s' "$P2" | tr -d '\r')
    if [ "$rc2" -ne 0 ]; then READ_FAILS=$((READ_FAILS + 1)); fi
    if [ "$rc2" -eq 0 ] && [ -n "$P2" ]; then echo "com.aethon.lucid is running as pid $P2 (read twice, one second apart: $P then $P2)"; P=$P2; break; fi
    echo "com.aethon.lucid answered pid $P and then nothing one second later, so it is not up; looking again"
    P=""
  fi
  sleep 2
done
if [ -z "$P" ]; then
  if [ "$READ_FAILS" -gt 0 ]; then
    echo "COULD-NOT-RUN: adb pidof failed on $READ_FAILS of $TRIES reads, so whether LUCID is running was not measured - this is the instrument, not the app"
    exit 3
  fi
  echo "FAIL: LUCID never started ($TRIES reads, none of them failed), so there is no WebView to measure"
  adb logcat -d | tail -40
  exit 1
fi

# The app has to be in front with its WebView alive; the bench itself waits two minutes
# for the process, and this is the part before that wait.
adb shell svc power stayon true || true
adb shell input keyevent KEYCODE_WAKEUP || true
sleep 20
adb exec-out screencap -p > ev/0-in-front.png || true
echo "--- what is in front"
adb shell dumpsys window | grep -m1 mCurrentFocus || true

# Run 47936079278 attached, then waited 180 s twice and got nothing back. Ask the two
# questions that separates a still WebView from the wrong target, before spending six
# minutes on a bench that would time out.
echo "--- the target the bench will attach to, and whether it animates"
python3 "$(dirname "$0")/raf-preflight.py" | tee ev/preflight.txt
if ! grep -q '^PASS' ev/preflight.txt; then
  echo "FAIL: the WebView the bench would attach to is not producing frames, so the bench cannot measure"
  exit 1
fi

run() {  # run <number>
  echo "--- run $1 of 2 ($( [ "$1" = 1 ] && echo 'cold device' || echo 'warm device'))"
  python3 bench.py --frames "$FRAMES" --panels "$PANELS" > "ev/bench-$1.json" 2> "ev/bench-$1.err"
  RC=$?
  echo "run $1 exit $RC"
  echo "--- run $1 stdout"
  cat "ev/bench-$1.json" 2>/dev/null || true
  echo "--- run $1 stderr"
  cat "ev/bench-$1.err" 2>/dev/null || true
  # The run's own exit status is part of its result. This returned 0 unconditionally, so both runs could
  # fail, both json files could be empty, and the script still exited 0 with a green - a measurement that
  # could not fail. The status is handed to the judge below instead of being discarded here.
  return "$RC"
}

run 1
RUN1_RC=$?
sleep 5
run 2
RUN2_RC=$?

adb exec-out screencap -p > ev/3-after.png || true
adb logcat -d > ev/logcat.txt || true

echo "--- the two runs, side by side"
for f in ev/bench-1.json ev/bench-2.json; do
  echo "$f: $(head -c 400 "$f" 2>/dev/null)"
done

unmeasured=0
judge_run 1 "${RUN1_RC:-missing}" ev/bench-1.json ev/bench-1.err || unmeasured=1
judge_run 2 "${RUN2_RC:-missing}" ev/bench-2.json ev/bench-2.err || unmeasured=1
if [ "$unmeasured" -ne 0 ]; then
  echo "NOT MEASURED: at least one bench run did not produce a number, so this run is not evidence about the glass."
  exit 3
fi
echo "MEASURED: both bench runs exited 0 and wrote a parseable json"
exit 0

#!/usr/bin/env bash
# launch-and-watch.sh - launch an installed app, watch it for N seconds, and say what happened to it.
#
# WHY THIS EXISTS. The two arm64 probe jobs launched the app, slept ten seconds, and printed the pid. That
# answers "is it there" and nothing else: on 2026-12-29 the gate build was gone ten seconds after launch
# and the run could not say why, which cost a whole re-run against a build nobody had changed. A probe that
# reports a death without its cause is the same defect as a check that reds for two reasons and prints one
# sentence - so the watch and the cause are one instrument, and it is the same crash reader the gate uses
# (tools/android/crash-excerpt.sh), not a second opinion about what a log means.
#
#   bash tools/android/launch-and-watch.sh --package com.aethon.stash --seconds 60 --out ev-probe
#
# EXIT: 0 the process was still running when the watch ended; 3 the process was gone before it ended;
# 4 the question could not be measured (no adb, or no log to read). Never 0 for "I did not look".
set -uo pipefail

PKG="com.aethon.stash"; ACT=".MainActivity"; SECONDS_TO_WATCH=60; INTERVAL=5; OUT="ev-probe"; SELFTEST=0
while [ $# -gt 0 ]; do
  case "$1" in
    --package) PKG="$2"; shift 2;;
    --activity) ACT="$2"; shift 2;;
    --seconds) SECONDS_TO_WATCH="$2"; shift 2;;
    --interval) INTERVAL="$2"; shift 2;;
    --out) OUT="$2"; shift 2;;
    --self-test) SELFTEST=1; shift;;
    *) echo "unknown argument: $1" >&2; exit 4;;
  esac
done

if [ "$SELFTEST" = "1" ]; then
  T=$(mktemp -d); fails=0
  ok() { echo "PASS $1"; }
  bad() { echo "FAIL $1"; fails=$((fails+1)); }
  mkdir -p "$T/bin"

  # A fake adb: it serves the log it is told to serve, and answers pidof from a counter file so a process
  # can be made to disappear part-way through the watch. It is the machine, not the app, that is faked here.
  cat > "$T/bin/adb" <<'FAKE'
#!/usr/bin/env bash
case "$1 $2" in
  "logcat -c") exit 0;;
  "logcat -v") cat "$FAKE_LOG"; exit 0;;
esac
if [ "$1" = "shell" ] && [ "$2" = "am" ]; then exit 0; fi
if [ "$1" = "shell" ] && [ "$2" = "pidof" ]; then
  n=$(( $(cat "$FAKE_COUNT" 2>/dev/null || echo 0) + 1 )); echo "$n" > "$FAKE_COUNT"
  if [ "$n" -le "${FAKE_ALIVE_POLLS:-999}" ]; then echo 4321; fi
  exit 0
fi
if [ "$1" = "shell" ] && [ "$2" = "dumpsys" ]; then echo "mCurrentFocus=Window{x u0 com.aethon.stash/.MainActivity}"; exit 0; fi
exit 0
FAKE
  chmod +x "$T/bin/adb"

  cat > "$T/clean.txt" <<'LOG'
12-29 16:49:01.100  4321  4321 I STASH   : launch
12-29 16:49:09.100  4321  4321 I STASH   : engine up
LOG
  cat > "$T/java.txt" <<'LOG'
12-29 16:49:01.100  4321  4321 I STASH   : launch
12-29 16:49:02.200  4321  4321 E AndroidRuntime: FATAL EXCEPTION: main
12-29 16:49:02.200  4321  4321 E AndroidRuntime: Process: com.aethon.stash, PID: 4321
12-29 16:49:02.200  4321  4321 E AndroidRuntime: java.lang.UnsatisfiedLinkError: dlopen failed: library "libpython3.11.so" not found
LOG

  run_case() {  # run_case <name> <log> <alive-polls>
    export FAKE_LOG="$2" FAKE_COUNT="$T/count.$1" FAKE_ALIVE_POLLS="$3"
    rm -f "$FAKE_COUNT"
    PATH="$T/bin:$PATH" bash "$0" --package com.aethon.stash --seconds 6 --interval 1 --out "$T/out.$1" 2>&1
    echo "rc=$?"
  }

  out=$(run_case alive "$T/clean.txt" 999)
  case "$out" in *"SURVIVED: com.aethon.stash was still running"*) ok "a process that stays up is called SURVIVED";; *) bad "a process that stays up was not called SURVIVED ($(echo "$out" | tail -1))";; esac
  case "$out" in *"rc=0"*) ok "a survivor exits 0";; *) bad "a survivor did not exit 0";; esac

  out=$(run_case died "$T/java.txt" 2)
  case "$out" in *"DIED: com.aethon.stash was gone"*) ok "a process that disappears is called DIED";; *) bad "a death was not called DIED";; esac
  case "$out" in *"UnsatisfiedLinkError"*) ok "the reason the process died is printed with the verdict";; *) bad "the death was reported without its reason";; esac
  case "$out" in *"rc=3"*) ok "a death exits 3, not 0";; *) bad "a death did not exit 3";; esac

  out=$(PATH="/usr/bin:/bin" bash "$0" --package com.aethon.stash --seconds 6 --interval 1 --out "$T/out.noadb" 2>&1; echo "rc=$?")
  case "$out" in *"COULD-NOT-RUN"*) ok "no adb is COULD-NOT-RUN, not a verdict about the app";; *) bad "a missing adb was not named";; esac
  case "$out" in *"rc=4"*) ok "an unmeasurable watch exits 4";; *) bad "an unmeasurable watch did not exit 4";; esac

  echo "$fails failure(s)"
  [ "$fails" = "0" ] && exit 0 || exit 1
fi

mkdir -p "$OUT"
if ! command -v adb >/dev/null 2>&1; then
  echo "COULD-NOT-RUN: there is no adb on this machine, so whether $PKG survives launch was not measured"
  exit 4
fi

adb logcat -c >/dev/null 2>&1 || true
adb logcat -v time > "$OUT/logcat-full.txt" 2>&1 &
LPID=$!
adb shell am start -W -n "$PKG/$ACT" > "$OUT/launch.txt" 2>&1
echo "launch said: $(tr -d '\r' < "$OUT/launch.txt" | grep -m1 -E 'Status|Error' || echo '<nothing>')"

WAITED=0; PID=""
while [ "$WAITED" -lt "$SECONDS_TO_WATCH" ]; do
  sleep "$INTERVAL"; WAITED=$((WAITED + INTERVAL))
  PID=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
  [ -n "$PID" ] || break
done
sleep 1
kill "$LPID" 2>/dev/null; wait "$LPID" 2>/dev/null
echo "in front: $(adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r')"

if [ -n "$PID" ]; then
  echo "SURVIVED: $PKG was still running ${WAITED}s after launch (pid $PID)"
  exit 0
fi

echo "DIED: $PKG was gone within ${WAITED}s of launch"
bash tools/android/crash-excerpt.sh "$OUT/logcat-full.txt" --package "$PKG" > "$OUT/crash-excerpt.txt" 2>&1
RC=$?
sed 's/^/  /' "$OUT/crash-excerpt.txt"
case "$RC" in
  0) echo "CAUSE: the crash above, read out of $OUT/logcat-full.txt";;
  3) echo "CAUSE: the log carries no crash of $PKG - see the coverage line above before reading that silence as innocence";;
  *) echo "CAUSE: NOT MEASURED - the log at $OUT/logcat-full.txt could not be read (crash-excerpt exit $RC)";;
esac
exit 3

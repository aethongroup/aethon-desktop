#!/usr/bin/env bash
# Contract 19's own fixture: a crash is the app's crash, and the dumper's crash is not the app's.
#
# The rule was bought with run 48014507127, which was failed for "FATAL EXCEPTION: UiAutomation" - the
# accessibility dumper's process, not CORTEX's - while the app itself logged nothing.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
bad=0; cases=0
st_case() { # <want> <description> <log>
  local want=$1 desc=$2 log=$3 got out
  cases=$((cases + 1))
  out=$(python3 "$HERE/crash-verdict.py" "$log" "com.aethon.omniverse" 2>&1); got=$?
  if [ "$got" = "$want" ]; then echo "PASS: $desc ($(printf '%s' "$out" | head -1))"
  else echo "FAIL: $desc answered $got, wanted $want - $(printf '%s' "$out" | head -1)"; bad=$((bad + 1)); fi
}
cat > "$T/dumper.txt" <<'LOG'
12-24 01:00:00.000  1000  1000 I ActivityManager: Start proc uiautomator
12-24 01:00:04.000  2000  2000 E AndroidRuntime: FATAL EXCEPTION: UiAutomation
12-24 01:00:04.001  2000  2000 E AndroidRuntime: Process: com.android.uiautomator, PID: 2000
12-24 01:00:04.002  2000  2000 E AndroidRuntime: java.lang.IllegalStateException: dumps exhausted
LOG
cat > "$T/app.txt" <<'LOG'
12-24 01:00:00.000  3000  3000 I ActivityManager: Start proc com.aethon.omniverse
12-24 01:00:09.000  3000  3000 E AndroidRuntime: FATAL EXCEPTION: main
12-24 01:00:09.001  3000  3000 E AndroidRuntime: Process: com.aethon.omniverse.full, PID: 3000
LOG
cat > "$T/anr.txt" <<'LOG'
12-24 01:00:00.000  1000  1000 E ActivityManager: ANR in com.aethon.omniverse.full
LOG
cat > "$T/clean.txt" <<'LOG'
12-24 01:00:00.000  3000  3000 I CORTEX: dashboard drawn
LOG
st_case 1 "the accessibility dumper's own crash is not the app's crash" "$T/dumper.txt"
st_case 0 "a FATAL EXCEPTION in the app's process is the app's crash" "$T/app.txt"
st_case 0 "an ANR in the app's package is the app's, by its own name" "$T/anr.txt"
st_case 1 "a clean log is not a crash" "$T/clean.txt"
st_case 3 "a log that is not there is could-not-read, not a clean log" "$T/missing.txt"
if [ "$bad" -ne 0 ]; then echo "FAIL: $bad of $cases case(s)"; exit 1; fi
echo "self-test: $cases cases, each one refusing the shape it was bought with"

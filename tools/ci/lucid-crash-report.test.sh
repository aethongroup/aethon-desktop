#!/usr/bin/env bash
# A gate that says "a crash happened" and nothing else costs a manual artifact download every time it fires.
# On 2027-01-02 run 53279505168 the device gate printed exactly one line about a fatal crash -
# "FATAL EXCEPTION: BG Thread #0" - and the exception class and top frame, the two things that say what
# broke, sat in logcat.txt inside a 6 MB artifact behind an authenticated download.
#
# This fixture measures the reporting, not the verdict: a log carrying a stack must come back with the
# stack, an ANR must come back with its Reason line, and a clean log must come back silent. It fails on
# the tree before the fix, which is the point.
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 3
REPORT=tools/release/crash-report.sh
PKG=com.aethon.lucid
bad=0
ok(){ printf '%s %s\n' "$( [ "$1" = 0 ] && echo ok || echo FAIL )" "$2"; [ "$1" = 0 ] || bad=$((bad+1)); }

D=$(mktemp -d); trap 'rm -rf "$D"' EXIT

cat > "$D/crash.txt" <<'LOG'
01-02 09:44:01.001 13342 13374 I ActivityManager: Start proc 13342:com.aethon.lucid/u0a123 for activity
01-02 09:45:47.001 13342 13374 E AndroidRuntime: FATAL EXCEPTION: BG Thread #0
01-02 09:45:47.001 13342 13374 E AndroidRuntime: Process: com.aethon.lucid, PID: 13342
01-02 09:45:47.001 13342 13374 E AndroidRuntime: java.lang.IllegalStateException: no view found for id 0x7f0800aa
01-02 09:45:47.001 13342 13374 E AndroidRuntime: 	at com.aethon.lucid.MainActivity.onCreate(MainActivity.kt:42)
01-02 09:45:47.002 13342 13374 E AndroidRuntime: 	at android.app.Activity.performCreate(Activity.java:8305)
LOG
cat > "$D/anr.txt" <<'LOG'
01-02 09:50:00.001  1200  1300 E ActivityManager: ANR in com.aethon.lucid (com.aethon.lucid/.MainActivity)
01-02 09:50:00.001  1200  1300 E ActivityManager: PID: 13342
01-02 09:50:00.001  1200  1300 E ActivityManager: Reason: Input dispatching timed out (Waiting to send key event)
01-02 09:50:00.001  1200  1300 E ActivityManager: Load: 3.1 / 2.9 / 2.4
LOG
cat > "$D/clean.txt" <<'LOG'
01-02 09:44:01.001 13342 13374 I chromium: [INFO:CONSOLE(1)] "boot"
01-02 09:44:02.001 13342 13374 I Capacitor: app started
LOG

if [ ! -f "$REPORT" ]; then
  ok 1 "the gate has a crash report to call ($REPORT is missing)"
  echo; echo "$bad case(s) failed"; exit 1
fi

# 1. THE CASE THIS WAS WRITTEN FOR, first: a crash arrives with its cause, not just its marker.
OUT=$(bash "$REPORT" "$D/crash.txt" "$PKG" 2>&1); RC=$?
ok $([ "$RC" -eq 0 ] && echo 0 || echo 1) "a crash log is reported without failing the step (exit $RC)"
case "$OUT" in *"FATAL EXCEPTION: BG Thread #0"*) ok 0 "prints the marker";; *) ok 1 "prints the marker: $OUT";; esac
case "$OUT" in *"java.lang.IllegalStateException: no view found"*) ok 0 "prints the exception class and message";; *) ok 1 "prints the exception class and message: $OUT";; esac
case "$OUT" in *"at com.aethon.lucid.MainActivity.onCreate(MainActivity.kt:42)"*) ok 0 "prints the top frame";; *) ok 1 "prints the top frame: $OUT";; esac
case "$OUT" in *"PID: 13342"*) ok 0 "prints the process line";; *) ok 1 "prints the process line: $OUT";; esac

# 2. An ANR arrives with its Reason, and with the block that names what was stuck.
OUT=$(bash "$REPORT" "$D/anr.txt" "$PKG" 2>&1); RC=$?
ok $([ "$RC" -eq 0 ] && echo 0 || echo 1) "an ANR log is reported without failing the step (exit $RC)"
case "$OUT" in *"ANR in com.aethon.lucid"*) ok 0 "prints the ANR marker";; *) ok 1 "prints the ANR marker: $OUT";; esac
case "$OUT" in *"Reason: Input dispatching timed out"*) ok 0 "prints the ANR reason";; *) ok 1 "prints the ANR reason: $OUT";; esac

# 3. A CLEAN LOG STAYS QUIET. A report that always prints is a report nobody can read the presence of a crash in.
OUT=$(bash "$REPORT" "$D/clean.txt" "$PKG" 2>&1); RC=$?
ok $([ "$RC" -eq 0 ] && echo 0 || echo 1) "a clean log exits 0 (exit $RC)"
ok $([ -z "$OUT" ] && echo 0 || echo 1) "a clean log prints nothing (got: ${OUT:-<empty>})"

# 4. THE GATE CALLS IT. A report nothing calls is a file, not a gate.
grep -q 'crash-report.sh' lucid-android-src/gate/device-gate.sh \
  && ok 0 "the device gate calls the crash report" \
  || ok 1 "the device gate calls the crash report"

if [ "$bad" -eq 0 ]; then echo; echo "all cases pass"; else echo; echo "$bad case(s) failed"; fi
exit $([ "$bad" -eq 0 ] && echo 0 || echo 1)

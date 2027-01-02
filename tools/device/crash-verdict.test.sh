#!/usr/bin/env bash
# crash-verdict.sh, proved on the shapes a device gate actually meets.
#
# The first case is the real one, copied from the LUCID 1.10.189 gate run 53279505168: the emulator's Google app
# died with a SecurityException and LUCID, a different PID, logged its own line nine milliseconds later. A gate
# that reads the marker instead of the Process: line fails on that, which is what happened.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
TOOL="$HERE/crash-verdict.sh"
fails=0
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT

mk() { cat > "$T/$1"; }
case_run() { # name expected-exit phrase
  local name="$1" want="$2" phrase="$3"
  out=$(bash "$TOOL" "$T/log.txt" com.aethon.lucid 2>&1); rc=$?
  if [ "$rc" != "$want" ]; then echo "FAIL $name - exit $rc, expected $want"; echo "$out" | sed 's/^/    /'; fails=$((fails+1)); return; fi
  case "$out" in *"$phrase"*) echo "PASS $name" ;; *) echo "FAIL $name - exit right, output did not say '$phrase'"; echo "$out" | sed 's/^/    /'; fails=$((fails+1)) ;; esac
}

# 1. THE REAL LOG: another app crashes, ours is alive.
mk log.txt <<'LOG'
01-02 09:45:46.999 13342 13342 V ClearcutMetricXmitter: Transmission is done.
--------- beginning of crash
01-02 09:45:47.001 13342 13374 E AndroidRuntime: FATAL EXCEPTION: BG Thread #0
01-02 09:45:47.001 13342 13374 E AndroidRuntime: Process: com.google.android.googlequicksearchbox:search, PID: 13342
01-02 09:45:47.001 13342 13374 E AndroidRuntime: java.lang.SecurityException: Permission Denial: writing com.android.providers.downloads.DownloadProvider
01-02 09:45:47.010 12460 12460 I LUCID   : insets via=poll status=false nav=false ime=0
LOG
case_run "another app's crash is recorded and is not our failure" 0 "foreign crash: com.google.android.googlequicksearchbox:search"

# 2. OUR crash, same shape, different package.
mk log.txt <<'LOG'
01-02 10:00:00.001 4242 4242 E AndroidRuntime: FATAL EXCEPTION: main
01-02 10:00:00.001 4242 4242 E AndroidRuntime: Process: com.aethon.lucid, PID: 4242
01-02 10:00:00.001 4242 4242 E AndroidRuntime: java.lang.IllegalStateException: boom
01-02 10:00:00.001 4242 4242 E AndroidRuntime: 	at com.aethon.lucid.Main.onCreate(Main.java:1)
LOG
case_run "our own crash fails" 1 "crash in com.aethon.lucid"

# 3. No crash at all.
printf '01-02 10:00:00.000 1 1 I LUCID: up\n' > "$T/log.txt"
case_run "a clean log says so" 0 "no crash and no ANR"

# 4. A block with no Process: line is neither a pass nor our crash.
mk log.txt <<'LOG'
01-02 10:00:00.001 4242 4242 E AndroidRuntime: FATAL EXCEPTION: main
01-02 10:00:00.001 4242 4242 E AndroidRuntime: java.lang.RuntimeException: truncated block
LOG
case_run "an unattributable block is could-not-run, not a pass" 3 "no Process: line"

# 5. An ANR in our package is ours, and it is named.
mk log.txt <<'LOG'
01-02 10:00:00.000 1 1 E ActivityManager: ANR in com.aethon.lucid (com.aethon.lucid/.Main)
LOG
case_run "an ANR in our package fails" 1 "an ANR or a force-finish names com.aethon.lucid"

# 6. No readable log is could-not-run.
out=$(bash "$TOOL" "$T/absent.txt" com.aethon.lucid 2>&1); rc=$?
if [ "$rc" = 3 ]; then echo "PASS a missing log is could-not-run"; else echo "FAIL a missing log read as exit $rc"; fails=$((fails+1)); fi

# 7. Two crashes, one of each: ours still fails, and the foreign one is still recorded.
mk log.txt <<'LOG'
01-02 10:00:00.001 1 1 E AndroidRuntime: FATAL EXCEPTION: main
01-02 10:00:00.001 1 1 E AndroidRuntime: Process: com.google.android.googlequicksearchbox:search, PID: 1
01-02 10:00:05.001 4242 4242 E AndroidRuntime: FATAL EXCEPTION: main
01-02 10:00:05.001 4242 4242 E AndroidRuntime: Process: com.aethon.lucid, PID: 4242
LOG
case_run "a foreign crash does not hide ours" 1 "crash in com.aethon.lucid"

echo "crash-verdict: $([ "$fails" -eq 0 ] && echo 'all cases as expected' || echo "$fails case(s) did not behave")"
[ "$fails" -eq 0 ]

#!/usr/bin/env bash
# The three call shapes the sweep converts, proved one each rather than one per file.
#
#   1. the WORKFLOW shape: the logcat was already filtered to `grep -E '<pkg>|FATAL EXCEPTION'`, so a foreign
#      block is present by construction and the gate must not fail on it
#   2. the DEVICE-SCRIPT shape: a raw logcat, where every process's crash is present
#   3. the SHARED-TOOL shape: a caller that passes --gate gets 0 on an unattributable block, and a caller that
#      does not gets 3 - so the exit 3 survives to whoever called it and is never silently a pass
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
TOOL="$HERE/crash-verdict.sh"
fails=0
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
check() { if [ "$1" = "$2" ]; then echo "PASS $3"; else echo "FAIL $3 - got '$1', wanted '$2'"; fails=$((fails+1)); fi; }

# A filtered log, exactly what the workflows write: our package's own lines plus any FATAL EXCEPTION in the buffer.
cat > "$T/filtered.txt" <<'LOG'
01-02 09:45:47.010 12460 12460 I LUCID   : insets via=poll status=false
--------- beginning of crash
01-02 09:45:47.001 13342 13374 E AndroidRuntime: FATAL EXCEPTION: BG Thread #0
01-02 09:45:47.001 13342 13374 E AndroidRuntime: Process: com.google.android.googlequicksearchbox:search, PID: 13342
01-02 09:45:47.001 13342 13374 E AndroidRuntime: java.lang.SecurityException: Permission Denial
LOG
out=$(bash "$TOOL" "$T/filtered.txt" com.aethon.lucid --gate 2>&1); rc=$?
check "$rc" 0 "workflow shape: a foreign block in a filtered log passes the gate"
case "$out" in *"foreign crash: com.google.android.googlequicksearchbox:search"*) echo "PASS workflow shape: and the foreign block is still printed";; *) echo "FAIL workflow shape: the foreign block was not printed"; fails=$((fails+1));; esac

# A raw logcat, the device-script shape: the same block, plus our app alive at another pid.
cp "$T/filtered.txt" "$T/raw.txt"
printf '01-02 09:45:47.011 12460 12460 I LUCID   : still here\n' >> "$T/raw.txt"
out=$(bash "$TOOL" "$T/raw.txt" com.aethon.lucid --gate 2>&1); rc=$?
check "$rc" 0 "device-script shape: a raw logcat with another process's crash passes"

# The shared-tool shape: a caller without --gate sees 3, so the exit code survives it.
cat > "$T/caller.sh" <<'CALL'
#!/usr/bin/env bash
bash "$1" "$2" "$3"
CALL
chmod +x "$T/caller.sh"
printf 'x E AndroidRuntime: FATAL EXCEPTION: main\nx E AndroidRuntime: truncated\n' > "$T/unattr.txt"
bash "$T/caller.sh" "$TOOL" "$T/unattr.txt" com.aethon.lucid; rc=$?
check "$rc" 3 "shared-tool shape: a caller without --gate receives the exit 3 rather than a pass"
out=$(bash "$TOOL" "$T/unattr.txt" com.aethon.lucid --gate 2>&1); rc=$?
check "$rc" 0 "shared-tool shape: the same block under --gate is carried as a note, not a red"
case "$out" in *"could not be attributed"*) echo "PASS shared-tool shape: and the note says so on the line";; *) echo "FAIL shared-tool shape: no note"; fails=$((fails+1));; esac

# And ours is still ours, in the gate shape.
printf 'x E AndroidRuntime: FATAL EXCEPTION: main\nx E AndroidRuntime: Process: com.aethon.lucid, PID: 9\n' > "$T/ours.txt"
bash "$TOOL" "$T/ours.txt" com.aethon.lucid --gate >/dev/null 2>&1; rc=$?
check "$rc" 1 "gate shape: our own crash still fails the gate"

echo "crash-verdict shapes: $([ "$fails" -eq 0 ] && echo 'all cases as expected' || echo "$fails case(s) did not behave")"
[ "$fails" -eq 0 ]

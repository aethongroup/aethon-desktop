#!/usr/bin/env bash
# Contract 20's own fixture: a stall with no trace is UNEXPLAINED, and a trace without a main thread is too.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
PKG=com.aethon.omniverse
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
bad=0; cases=0
st_case() { # <want> <description> <dir> [out]
  local want=$1 desc=$2 dir=$3 out=${4:-} got res
  cases=$((cases + 1))
  if [ -n "$out" ]; then res=$(python3 "$HERE/anr-trace-verdict.py" "$dir" "$PKG" "$out" 2>&1); got=$?
  else res=$(python3 "$HERE/anr-trace-verdict.py" "$dir" "$PKG" 2>&1); got=$?; fi
  if [ "$got" = "$want" ]; then echo "PASS: $desc ($(printf '%s' "$res" | head -1))"
  else echo "FAIL: $desc answered $got, wanted $want - $(printf '%s' "$res" | head -1)"; bad=$((bad + 1)); fi
}

# A trace that names the app and carries its main thread, in the shape the 5.162.29 gate produced.
mkdir -p "$T/explained/files"
cat > "$T/explained/files/anr_2026-12-23-22-41-48-023.txt" <<'TRACE'
----- pid 3715 at 2026-12-23 22:41:48 -----
Cmd line: com.aethon.omniverse
"main" prio=5 tid=1 Native
  | group="main" sCount=1 ucsCount=0 flags=1 obj=0x7bf0 schedstat=( 8000000 7000000 12 ) utm=8 stm=7 core=1
  at android.graphics.HardwareRenderer.nSyncAndDrawFrame(Native method)
  at android.view.ThreadedRenderer.draw(ThreadedRenderer.java:739)
  at android.view.ViewRootImpl.performTraversals(ViewRootImpl.java:2678)
TRACE
# A trace for the app with no main-thread block at all.
mkdir -p "$T/nomain/files"
printf 'Cmd line: com.aethon.omniverse\n"RenderThread" prio=5 tid=12 Native\n  at android.os.MessageQueue.nativePollOnce(Native Method)\n' \
  > "$T/nomain/files/anr_x.txt"
# The trace that was never taken: a dropbox entry that does not name the app.
mkdir -p "$T/silent/files"
printf 'Cmd line: com.google.android.apps.nexuslauncher\n' > "$T/silent/files/anr_y.txt"

st_case 0 "a trace that names the app and carries its main thread explains the stall" "$T/explained" "$T/main.txt"
[ -s "$T/main.txt" ] && grep -q "nSyncAndDrawFrame" "$T/main.txt" \
  && echo "PASS: the extracted main-thread block carries the frame the trace recorded" \
  || { echo "FAIL: the extracted block does not carry the main-thread frames"; bad=$((bad+1)); }
st_case 1 "a trace with no main-thread block is unexplained" "$T/nomain"
st_case 1 "no file naming the app is unexplained, not explained" "$T/silent"
st_case 3 "an ANR directory that is not there is could-not-read" "$T/missing"

if [ "$bad" -ne 0 ]; then echo "FAIL: $bad case(s)"; exit 1; fi
echo "self-test: $cases cases, each one refusing the shape it was bought with"

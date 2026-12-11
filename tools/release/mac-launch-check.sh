#!/usr/bin/env bash
# Does the mac app we just built open a window we can look into?
#
# Run from the directory that holds dist/ (the mac workflow's work/). Writes app.log at the repo root,
# which is where mac_diag reads it from.
#
# Why this is a script and not a block inside the workflow: run 48676144305 launched dist/mac (the x64
# bundle) unconditionally on a runner that had also built dist/mac-arm64, and got a process that stayed
# alive 85 seconds, wrote 0 bytes and never opened the debug port. Two shapes produce that - a bundle
# behind a translation layer, or a main process blocked before it creates a window - and a single
# launch cannot tell them apart. So this tries both bundles, native arch first, each with its own log,
# and prints a LAUNCH RESULT line for each carrying the bytes written, the bytes of targets.json and
# the number of listeners on the port. Whichever opens a debuggable window passes, and the line names
# it. If both stay silent with Electron's own logging on, that is a real Mac defect.
set -uo pipefail
PORT="${LUCID_CDP_PORT:-9333}"
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
LOG="$ROOT/app.log"
TARGETS="$ROOT/targets.json"

RUNARCH="$(uname -m)"
if [ "$RUNARCH" = "arm64" ]; then
  ORDER="dist/mac-arm64/LUCID.app dist/mac/LUCID.app"
else
  ORDER="dist/mac/LUCID.app dist/mac-arm64/LUCID.app"
fi
echo "runner arch: $RUNARCH; will try, native first: $ORDER"

opened=""
PROBE_FAILED=0
for BUNDLE in $ORDER; do
  if [ ! -d "$BUNDLE" ]; then echo "LAUNCH RESULT $BUNDLE: no bundle at that path"; continue; fi
  # Look at the bundle before launching it. A native bundle whose Electron Framework is missing, whose
  # main binary is not executable, or whose signature is broken dies in dyld and writes nothing to
  # app.log - which is what run 48679413006 showed (0 bytes, process already gone). Those are facts about
  # the bundle and they are cheaper than another launch.
  echo "BUNDLE INSPECTION $BUNDLE"
  echo "  binary: $(ls -l "$BUNDLE/Contents/MacOS/LUCID" 2>&1 | head -1)"
  if [ -x "$BUNDLE/Contents/MacOS/LUCID" ]; then echo "  executable: yes"; else echo "  executable: NO - the app cannot start"; fi
  echo "  type: $(file -b "$BUNDLE/Contents/MacOS/LUCID" 2>&1 | head -1)"
  echo "  frameworks: $(ls -d "$BUNDLE/Contents/Frameworks/"*.framework 2>/dev/null | wc -l | tr -d ' ') found"
  ls -d "$BUNDLE/Contents/Frameworks/"*.framework 2>/dev/null | head -5
  codesign -dv "$BUNDLE" 2>&1 | head -3
  # The page main.js actually loads: `win.loadFile(path.join(__dirname, 'www', 'index.html'))`, with
  # __dirname inside the asar. A build whose web output sits one directory off, or whose file the packager
  # renamed, opens no window, writes no log line and exits with nothing - the exact signature of the runs
  # so far. So the artifact is asked directly whether the file main.js names is in it.
  _asar="$BUNDLE/Contents/Resources/app.asar"
  if [ -f "$_asar" ]; then
    _list=$(npx --yes @electron/asar@3 list "$_asar" 2>/dev/null)
    printf '%s\n' "$_list" | grep -qx '/www/index.html' && echo "  asar: /www/index.html present" || echo "  asar: /www/index.html MISSING - main.js would loadFile a page that is not in the package"
    echo "  asar top level: $(printf '%s\n' "$_list" | awk -F/ 'NF>1{print $2}' | sort -u | head -12 | tr '\n' ' ')"
  else
    echo "  asar: no app.asar at $_asar"
  fi
  # Run it in the FOREGROUND first, with a timeout, and print the exit code. A background launch that
  # writes nothing leaves two possibilities that look identical from outside - it died at once, or it is
  # sitting there doing nothing - and an exit code separates them in twenty seconds. 124 is the timeout,
  # which means it was alive and silent; anything else is the app's own ending.
  # No `timeout`: macOS does not ship GNU timeout, and the first attempt at this probe answered
  # "timeout: command not found" with exit 127 - which reads exactly like an app that died at load. A
  # background run with a wait loop does the same job with nothing that has to be installed.
  _probe_log="$ROOT/app-probe.log"
  : > "$_probe_log"
  # The app writes this line before it loads anything, so the probe can answer "did main.js run" as a
  # measurement instead of inferring it from a window a headless runner may never draw.
  _marker="$ROOT/main-started-$(printf '%s' "$BUNDLE" | tr '/' '-').log"
  : > "$_marker"
  LUCID_MAIN_MARKER="$_marker" "$BUNDLE/Contents/MacOS/LUCID" --no-sandbox --disable-gpu --enable-logging=stderr > "$_probe_log" 2>&1 &
  _probe_pid=$!
  _probe_rc=124
  for i in $(seq 1 20); do kill -0 "$_probe_pid" 2>/dev/null || { wait "$_probe_pid"; _probe_rc=$?; break; }; sleep 1; done
  if kill -0 "$_probe_pid" 2>/dev/null; then kill -9 "$_probe_pid" 2>/dev/null; fi
  _probe_out=$(cat "$_probe_log" 2>/dev/null)
  # Three outcomes, and the probe is not allowed to confuse them. 124 is alive and silent. Anything the
  # app itself returned is dead, and it carries its code. 126 and 127 mean the SHELL could not run the
  # thing - which is exactly what run 48682233172 reported as "exit=127", because macOS has no GNU
  # timeout - and in that case the probe failed itself rather than reporting on the app.
  case "$_probe_rc" in
    124) echo "  OUTCOME: alive and silent for 20s (no window, no port)";;
    126|127)
      echo "  OUTCOME: THE PROBE DID NOT RUN - the shell returned $_probe_rc, so the app was never asked. This is not a verdict on the app."
      printf '%s\n' "$_probe_out" | head -5
      PROBE_FAILED=1;;
    *)
      echo "  OUTCOME: the app exited by itself with code $_probe_rc after $(wc -c < "$_probe_log" | tr -d ' ') bytes of output"
      printf '%s\n' "$_probe_out" | tail -10;;
  esac
  if [ -s "$_marker" ]; then
    echo "  main.js ran: yes - $(tail -1 "$_marker" | cut -c1-400)"
  else
    echo "  main.js ran: NO - the app wrote no marker line, so its main.js never executed; whatever the process was doing, it was not starting LUCID"
  fi
  _crash=$(ls -t "$HOME/Library/Logs/DiagnosticReports" 2>/dev/null | grep -i lucid | head -1)
  echo "  crash report: ${_crash:-none naming LUCID}"
  echo "FOREGROUND PROBE $BUNDLE: exit=$_probe_rc, $(printf '%s' "$_probe_out" | wc -c | tr -d ' ') bytes of output"
  printf '%s\n' "$_probe_out" | head -20
  # A lock left behind by a previous attempt is one way an app exits instantly and silently: main.js
  # calls app.quit() when requestSingleInstanceLock() fails, before any window or port exists.
  echo "  single-instance lock: $(ls -l "$HOME/Library/Application Support/LUCID/SingletonLock" 2>/dev/null || echo none)"
  pkill -f 'LUCID.app/Contents/MacOS/LUCID' 2>/dev/null || true
  sleep 1
  : > "$LOG"
  : > "$TARGETS"
  : > "$_marker"
  ( ELECTRON_ENABLE_LOGGING=1 LUCID_MAIN_MARKER="$_marker" "$BUNDLE/Contents/MacOS/LUCID" --remote-debugging-port="$PORT" --no-sandbox --disable-gpu --enable-logging=stderr > "$LOG" 2>&1 & )
  for i in $(seq 1 25); do
    curl -s "http://127.0.0.1:$PORT/json" > "$TARGETS" 2>/dev/null && grep -q 'index.html' "$TARGETS" && break
    sleep 2
  done
  if grep -q 'index.html' "$TARGETS" 2>/dev/null; then
    echo "LAUNCH RESULT $BUNDLE: window YES, app.log $(wc -c < "$LOG" | tr -d ' ') bytes"
    opened="$BUNDLE"
    break
  fi
  echo "LAUNCH RESULT $BUNDLE: window NO, app.log $(wc -c < "$LOG" | tr -d ' ') bytes, targets.json $(wc -c < "$TARGETS" 2>/dev/null | tr -d ' ') bytes, listeners on $PORT: $(lsof -nP -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null | tail -n +2 | wc -l | tr -d ' '), main.js ran: $([ -s "$_marker" ] && echo yes || echo NO)"
  pkill -f 'LUCID.app/Contents/MacOS/LUCID' 2>/dev/null || true
  sleep 2
done

if [ -n "$opened" ]; then
  echo "MAC LAUNCH PASS ($opened)"
  exit 0
fi
if [ "${PROBE_FAILED:-0}" = 1 ]; then
  echo "MAC LAUNCH NOT MEASURED: the foreground probe could not run the app, so nothing about the app was measured. This is the harness."
  exit 3
fi
echo "MAC LAUNCH FAIL: neither bundle opened a debuggable window"
# Which half of the failure this is, named rather than implied: an app whose main.js never ran is a
# packaging problem, an app whose main.js ran and drew nothing is the app. The marker files say which.
# The evidence goes with the verdict, from here rather than from the workflow: a caller that forgets
# to run the DIAG must not be able to leave a failure with nothing behind it.
bash "$HERE/mac-diag.sh" || true
exit 1

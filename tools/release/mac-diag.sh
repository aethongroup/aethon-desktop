#!/usr/bin/env bash
# What the mac app said, or did not say, when the launch check failed.
#
# Restored verbatim from the workflow (commit d4c23544) after an edit of mine deleted it: the launch
# check had stopped being able to print a DIAG at all, which is how a failure loses its evidence. It
# now lives here and is called by mac-launch-check.sh itself, so a failing launch cannot be reported
# without one - the failure path does not depend on the workflow remembering to call anything.
#
# Run from the directory that holds dist/ (the mac workflow's work/).
set -uo pipefail
echo "=== DIAG runner: $(uname -m) $(sw_vers -productVersion 2>/dev/null)"
  echo "=== DIAG summary: app.log=$([ -s ../../app.log ] && echo "has $(wc -c < ../../app.log) bytes" || echo EMPTY-or-missing); processes=$(ps aux | grep -i LUCID | grep -vc grep) running; crash_reports=$(ls ~/Library/Logs/DiagnosticReports 2>/dev/null | grep -ci lucid)"
  echo "=== DIAG app.log (stdout+stderr merged):"; tail -60 ../../app.log 2>/dev/null; echo "(end app.log)"
  echo "=== DIAG process state (pid,stat,etime,command):"; ps -Ao pid,stat,etime,command | grep -i 'LUCID' | grep -v grep | cut -c1-220 | head
  echo "=== DIAG bundle exists: $(ls -d dist/mac/LUCID.app 2>/dev/null || echo MISSING)"
  echo "=== DIAG quarantine:"; xattr -l dist/mac/LUCID.app 2>&1 | head -5; xattr -p com.apple.quarantine dist/mac/LUCID.app 2>&1 | head -2
  echo "=== DIAG signature verdict:"; spctl -a -vvv dist/mac/LUCID.app 2>&1 | head -4; codesign -dv dist/mac/LUCID.app 2>&1 | head -3
  echo "=== DIAG targets.json: $(ls -l ../../targets.json 2>/dev/null || echo MISSING)"; head -c 600 ../../targets.json 2>/dev/null; echo
  echo "=== DIAG crash reports (newest, first 40 lines):"; r=$(ls -t ~/Library/Logs/DiagnosticReports 2>/dev/null | grep -i lucid | head -1); if [ -n "$r" ]; then echo "$r"; head -40 ~/Library/Logs/DiagnosticReports/"$r"; else echo "none naming LUCID"; fi
  echo "=== DIAG all recent reports:"; ls -t ~/Library/Logs/DiagnosticReports 2>/dev/null | head -5
# The screenshot and the window list are the only instruments that can show a modal. An Electron main
# process that throws on macOS opens a dialog, which blocks the app before it creates a window and writes
# nothing at all to stdout - and that is exactly the shape run 48677346346 produced: native bundle, 0
# bytes in app.log with ELECTRON_ENABLE_LOGGING on, process alive, port 9333 never opened.
echo "=== DIAG window list:"; osascript -e 'tell application "System Events" to get {name, (count of windows)} of every process whose name contains "LUCID"' 2>&1 | head -5
screencapture -x ../../mac-screen.png 2>/dev/null || true  # the upload step already carries mac-screen.png; a screenshot that cannot be taken must not fail the DIAG
echo "=== DIAG screenshot: $(ls -l ../../mac-screen.png 2>/dev/null || echo none)"

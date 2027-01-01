#!/usr/bin/env bash
# install-apk.sh - hand the APK to the emulator's guest, and say what happened when it does not take it.
#
# WHY THIS EXISTS. Two steps in .github/workflows/stash-android-emu.yml wrote the install check as a
# four-line if/then/fi inside an android-emulator-runner `script:` block:
#
#     if ! adb install -r shipping.apk > /tmp/install.txt 2>&1; then
#       echo "FAIL: ..."
#       exit 1
#     fi
#
# reactivecircus/android-emulator-runner does not run a `script:` block in one shell. It splits the input on
# newlines and runs each remaining line as its own `sh -c`, so the `if` line ran alone and died with
# "sh: 1: Syntax error: end of file unexpected (expecting "fi")", the body line ran as its own shell, and the
# `fi` line died with `"fi" unexpected`. Nothing was installed, nothing was checked, and the step's failure
# said "syntax error" rather than which APK did not install. tools/ci/lint-empty-verdict.py rule 2 flags the
# shape, and it flagged these four lines on 2026-12-31 in a clean clone of main.
#
# The check belongs in one place with one shell, so it is here: one line in the workflow calls this, and both
# steps get the same message, the same exit codes and the same reader for the install log.
#
#   bash tools/android/install-apk.sh --apk shipping.apk --guest arm64-v8a
#
# EXIT: 0 the APK installed; 1 it did not install; 4 the question could not be measured (no APK file, or no
# adb on the runner). Never 0 for "I did not look".
set -uo pipefail

APK=""; GUEST="arm64-v8a"; SELFTEST=0
while [ $# -gt 0 ]; do
  case "$1" in
    --apk) APK="$2"; shift 2;;
    --guest) GUEST="$2"; shift 2;;
    --self-test) SELFTEST=1; shift;;
    *) echo "install-apk.sh: unknown argument: $1" >&2; exit 4;;
  esac
done

# THE SELF-TEST PROVES BOTH ANSWERS, because an installer that can only pass is the same defect one level
# up: it plants a failing adb and a passing one, and requires the two exit codes and the two messages.
if [ "$SELFTEST" = "1" ]; then
  ST="$(mktemp -d)"
  mkdir -p "$ST/bin"
  printf '#!/bin/sh\necho "adb stub: install failed"\necho "Failure [INSTALL_FAILED_INSUFFICIENT_STORAGE]"\nexit 1\n' > "$ST/bin/adb"
  printf '#!/bin/sh\necho "Performing Streamed Install"\necho "Success"\nexit 0\n' > "$ST/bin/adb-ok"
  chmod +x "$ST/bin/adb" "$ST/bin/adb-ok"
  : > "$ST/shipping.apk"
  bad=0
  out=$(PATH="$ST/bin:$PATH" bash "$0" --apk "$ST/shipping.apk" --guest arm64-v8a 2>&1); rc=$?
  [ "$rc" = "1" ] || { echo "SELFTEST FAIL: a failed install exited $rc, not 1"; bad=1; }
  case "$out" in *"FAIL: shipping.apk did not install on an arm64-v8a guest"*) ;; *) echo "SELFTEST FAIL: the failure message did not name the APK and the guest: $out"; bad=1;; esac
  case "$out" in *INSTALL_FAILED_INSUFFICIENT_STORAGE*) ;; *) echo "SELFTEST FAIL: the failure message did not carry the install log: $out"; bad=1;; esac
  mkdir -p "$ST/okbin"; cp "$ST/bin/adb-ok" "$ST/okbin/adb"
  out=$(PATH="$ST/okbin:$PATH" bash "$0" --apk "$ST/shipping.apk" --guest arm64-v8a 2>&1); rc=$?
  [ "$rc" = "0" ] || { echo "SELFTEST FAIL: a good install exited $rc, not 0"; bad=1; }
  case "$out" in *"PASS: shipping.apk installed on an arm64-v8a guest"*) ;; *) echo "SELFTEST FAIL: the pass message was wrong: $out"; bad=1;; esac
  out=$(PATH="$ST/bin:$PATH" bash "$0" --apk "$ST/nothing.apk" 2>&1); rc=$?
  [ "$rc" = "4" ] || { echo "SELFTEST FAIL: a missing APK exited $rc, not 4"; bad=1; }
  out=$(PATH="$ST/empty:$PATH" bash "$0" --apk "$ST/shipping.apk" 2>&1); rc=$?
  [ "$rc" = "4" ] || { echo "SELFTEST FAIL: no adb exited $rc, not 4"; bad=1; }
  rm -rf "$ST"
  [ "$bad" = "0" ] && { echo "SELFTEST PASS: install-apk.sh says 0 when it installed, 1 when it did not, 4 when it could not look"; exit 0; }
  exit 1
fi

[ -n "$APK" ] || { echo "FAIL: install-apk.sh was called without --apk, so nothing was handed to a guest"; exit 4; }
[ -f "$APK" ] || { echo "FAIL: there is no APK at $APK, so nothing was handed to an $GUEST guest"; exit 4; }
command -v adb >/dev/null 2>&1 || { echo "FAIL: no adb on this runner, so the APK was never handed to an $GUEST guest"; exit 4; }

LOG="$(mktemp)"
trap 'rm -f "$LOG"' EXIT
if adb install -r "$APK" > "$LOG" 2>&1; then
  echo "PASS: $(basename "$APK") installed on an $GUEST guest"
  tail -1 "$LOG" | sed 's/^/  /'
  exit 0
fi
# One line, because the runner reads this as one line too: a message that wraps is a message that gets cut.
echo "FAIL: $(basename "$APK") did not install on an $GUEST guest: $(tail -3 "$LOG" | tr '\n' ' ')"
exit 1

#!/usr/bin/env bash
# The publisher's own evidence: the bytes in this workspace are the bytes that install.
#
# Until now ferry-android-release.yml published an APK with nothing behind it. The audit reads the file,
# which is a statement about what is in it, not about whether Android will take it, and no run of that
# workflow had ever opened the package it published. The sweep named the job - "Every APK publish installs
# what it publishes" - and it was right. So the same APK file the next step uploads is installed here
# first, and its versionName and versionCode are read out of the package rather than out of the release.
#
# Both numbers, because FERRY's release is named for one of them and the installer compares the other: a
# release whose versionName reads 0.1.5 while its versionCode never moved is exactly the update that
# installs nothing and then tells the user it is current.
#
# Three endings, kept apart, and they are a function so they can be proved without an emulator:
#   0 the package installed and reads what the release is named for
#   1 it did not install, or reads something else
#   3 it installed but its version could not be read - a fact about this harness, not about the APK
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of adb without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was proved here"; exit 3; }

verdict() {  # <installed: yes|no> <got name> <got code> <want name> <want code>
  local installed="$1" got="$2" got_code="$3" want="$4" want_code="$5"
  if [ "$installed" != "yes" ]; then
    echo "FAIL: the APK this job would publish did not install: ${got:-no reason given}"
    return 1
  fi
  if [ -z "$got" ]; then
    echo "COULD-NOT-RUN: the package installed but its versionName could not be read, so what it carries was not measured"
    return 3
  fi
  if [ -n "$want" ] && [ "$got" != "$want" ]; then
    echo "FAIL: the package reads $got and this release is named $want"
    return 1
  fi
  # Only when the caller named one: an absent input is not a value to compare, and inventing a default
  # here would be this script grading itself on a number nobody asked it to hold.
  if [ -n "$want_code" ] && [ "$got_code" != "$want_code" ]; then
    echo "FAIL: the package reads versionCode ${got_code:-unread} and this release is built as $want_code"
    return 1
  fi
  echo "PASS: the APK this job publishes installed on the emulator and reads versionName $got versionCode ${got_code:-unread}"
  return 0
}

self_test() {
  local ok=0 total=0
  case_run() {  # <name> <want> <installed> <got> <got code> <want name> <want code>
    local name="$1" want="$2" got
    verdict "$3" "$4" "$5" "$6" "$7" >/dev/null 2>&1
    got=$?
    total=$((total+1))
    if [ "$got" = "$want" ]; then ok=$((ok+1)); echo "PASS self-test: $name (exit $got)"
    else echo "FAIL self-test: $name: exit $got, wanted $want"; fi
  }
  case_run "installed and reads what the release is named for"        0 yes 0.1.5 1005 0.1.5 1005
  case_run "installed and reads a different versionName"              1 yes 0.1.4 1005 0.1.5 1005
  case_run "installed and reads a different versionCode"              1 yes 0.1.5 1004 0.1.5 1005
  case_run "installed but the version could not be read"              3 yes "" "" 0.1.5 1005
  case_run "did not install"                                          1 no  "INSTALL_FAILED_TEST_ONLY" "" 0.1.5 1005
  case_run "no version was asked for, so nothing is compared"         0 yes 0.1.5 1005 "" ""
  # The one refusal the verdict function cannot express, because it happens before anything is installed:
  # there is no file. Driven through the real entry point rather than the function, so this case covers the
  # line that actually runs, and it stops before adb is touched.
  local got
  total=$((total+1))
  APK=/nonexistent/FERRY.apk "$0" >/dev/null 2>&1
  got=$?
  if [ "$got" = 3 ]; then ok=$((ok+1)); echo "PASS self-test: no APK in the workspace, so nothing to install (exit 3)"
  else echo "FAIL self-test: no APK in the workspace: exit $got, wanted 3"; fi
  echo "self-test: $ok/$total"
  [ "$ok" = "$total" ]
}

if [ "${1:-}" = "--self-test" ]; then self_test; exit $?; fi

APK=${APK:-ferry-src/ferry/android/FERRY-${VERSION:-}.apk}
WANT=${VERSION:-}
WANT_CODE=${VERSION_CODE:-}
PKG=${PKG:-app.ferry}

[ -f "$APK" ] || { echo "COULD-NOT-RUN: no $APK in this workspace, so there is nothing to install"; exit 3; }
echo "installing $(sha256sum "$APK" | cut -d' ' -f1) $(stat -c%s "$APK") bytes from $APK"

OUT=$(adb install -r "$APK" 2>&1); echo "$OUT" | tail -2
if ! echo "$OUT" | grep -q Success; then
  verdict no "$(echo "$OUT" | tail -1)" "" "$WANT" "$WANT_CODE"
  exit $?
fi

DUMP=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r')
GOT=$(printf '%s\n' "$DUMP" | awk -F= '/versionName=/{print $2; exit}')
GOT_CODE=$(printf '%s\n' "$DUMP" | awk -F= '/versionCode=/{print $2; exit}' | awk '{print $1}')
echo "installed versionName: ${GOT:-unread}, versionCode: ${GOT_CODE:-unread}"
verdict yes "$GOT" "$GOT_CODE" "$WANT" "$WANT_CODE"
RC=$?
[ "$RC" = 0 ] && adb uninstall "$PKG" >/dev/null 2>&1 || true
exit "$RC"

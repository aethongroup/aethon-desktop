#!/usr/bin/env bash
# The publisher's own evidence: the bytes in this workspace are the bytes that install.
#
# Until now redline-android-release.yml published an APK with nothing behind it: the audit reads the file,
# which says what is inside it and nothing about whether Android will take it. So the same file the next step
# uploads is installed here first, and its versionName and versionCode are read out of the package.
#
# The package name is read out of the APK rather than typed here: REDLINE's applicationId lives in a private
# tree this repository does not carry, so a name written in this file would be a guess that keeps working
# right up until somebody changes it.
#
# Three endings, kept apart, and they are a function so they can be proved without a phone:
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
  case_run "installed and reads what the release is named for"        0 yes 1.0.8 10008 1.0.8 10008
  case_run "installed and reads a different version"                  1 yes 1.0.7 10007 1.0.8 10008
  case_run "installed and reads a different versionCode"              1 yes 1.0.8 10007 1.0.8 10008
  case_run "installed but the version could not be read"              3 yes "" "" 1.0.8 10008
  case_run "did not install"                                          1 no  "INSTALL_FAILED_TEST_ONLY" "" 1.0.8 10008
  case_run "no version was asked for, so nothing is compared"         0 yes 1.0.8 10008 "" ""
  echo "self-test: $ok/$total"
  [ "$ok" = "$total" ]
}

if [ "${1:-}" = "--self-test" ]; then self_test; exit $?; fi

APK=${APK:-}
WANT=${VERSION:-}
WANT_CODE=${VERSION_CODE:-}
PKG=${PKG:-}

[ -n "$APK" ] || { echo "COULD-NOT-RUN: no APK path was given, so there is nothing to install"; exit 3; }
[ -f "$APK" ] || { echo "COULD-NOT-RUN: no $APK in this workspace, so there is nothing to install"; exit 3; }
if [ -z "$PKG" ]; then
  BT=$(ls "$ANDROID_HOME"/build-tools/*/aapt2 2>/dev/null | sort -V | tail -1 || true)
  if [ -n "$BT" ]; then
    PKG=$("$BT" dump badging "$APK" 2>/dev/null | sed -n "s/^package: name='\([^']*\)'.*/\1/p" | head -1)
  fi
fi
[ -n "$PKG" ] || { echo "COULD-NOT-RUN: the package name could not be read out of $APK (no aapt2 under \$ANDROID_HOME/build-tools), so nothing could be installed by name"; exit 3; }
echo "installing $(sha256sum "$APK" | cut -d' ' -f1) $(stat -c%s "$APK") bytes from $APK as $PKG"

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

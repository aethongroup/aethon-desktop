#!/usr/bin/env bash
# The publisher's own evidence: the bytes in this workspace are the bytes that install.
#
# Until now redline-android-release.yml published an APK with nothing behind it. The audit reads the file,
# which is a statement about what is inside it, not about whether Android will take it, and the build run
# measures nothing on a device either - so the release page was the only thing anyone could read and it said
# nothing about installation. The sweep named this job, and it was right.
#
# Both numbers, because the release is named for the versionName and the installer compares the versionCode:
# a package whose name reads 0.8.43 while its code never moved is exactly the update that installs nothing
# and looks like it worked.
#
# The package name is read out of the APK rather than hardcoded here: REDLINE's applicationId lives in a
# private tree this repository does not carry, and a name typed into this file would be a guess that keeps
# working right up until somebody changes it.
#
# Three endings, kept apart: 0 installed and reads what the release is named for, 1 did not install or reads
# something else, 3 installed but its version could not be read - a fact about this harness, not about the APK.
set -uo pipefail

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
echo "$OUT" | grep -q Success || { echo "FAIL: the APK this job would publish did not install: $(echo "$OUT" | tail -1)"; exit 1; }

DUMP=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r')
GOT=$(printf '%s\n' "$DUMP" | awk -F= '/versionName=/{print $2; exit}')
GOT_CODE=$(printf '%s\n' "$DUMP" | awk -F= '/versionCode=/{print $2; exit}' | awk '{print $1}')
echo "installed versionName: ${GOT:-unread}, versionCode: ${GOT_CODE:-unread}"
[ -n "$GOT" ] || { echo "COULD-NOT-RUN: the package installed but its versionName could not be read, so what it carries was not measured"; exit 3; }
if [ -n "$WANT" ] && [ "$GOT" != "$WANT" ]; then
  echo "FAIL: the package reads $GOT and this release is named $WANT"
  exit 1
fi
if [ -n "$WANT_CODE" ] && [ "$GOT_CODE" != "$WANT_CODE" ]; then
  echo "FAIL: the package reads versionCode ${GOT_CODE:-unread} and this release is built as $WANT_CODE"
  exit 1
fi
adb uninstall "$PKG" >/dev/null 2>&1 || true
echo "PASS: the APK this job publishes installed on the emulator and reads versionName $GOT versionCode ${GOT_CODE:-unread}"

#!/usr/bin/env bash
# The publisher's own evidence: the bytes in this workspace are the bytes that install.
#
# Until now ferry-android-release.yml published an APK with nothing behind it. The audit reads the file,
# which is a statement about what is in it, not about whether Android will take it; no run of this
# workflow had ever opened the package it published. The sweep named the job - "Every APK publish installs
# what it publishes" - and it was right. So the same APK file the next step uploads is installed here
# first, and its versionName and versionCode are read out of the package rather than out of the release.
#
# Both numbers, because FERRY's release is named for one of them and the installer compares the other:
# a release whose versionName reads 0.1.5 while its versionCode never moved is exactly the update that
# installs nothing and looks like it worked.
#
# Three endings, kept apart: 0 the package installed and reads what the release is named for, 1 it did not
# install or reads something else, 3 it installed but its version could not be read - which is a fact
# about this harness, not about the APK.
set -uo pipefail

APK=${APK:-ferry-src/ferry/android/FERRY-${VERSION:-}.apk}
WANT=${VERSION:-}
WANT_CODE=${VERSION_CODE:-}
PKG=${PKG:-app.ferry}

[ -f "$APK" ] || { echo "COULD-NOT-RUN: no $APK in this workspace, so there is nothing to install"; exit 3; }
echo "installing $(sha256sum "$APK" | cut -d' ' -f1) $(stat -c%s "$APK") bytes from $APK"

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
# Only when the caller named one: an absent input is not a value to compare, and inventing a default here
# would be this script grading itself on a number nobody asked it to hold.
if [ -n "$WANT_CODE" ] && [ "$GOT_CODE" != "$WANT_CODE" ]; then
  echo "FAIL: the package reads versionCode ${GOT_CODE:-unread} and this release is built as $WANT_CODE"
  exit 1
fi
adb uninstall "$PKG" >/dev/null 2>&1 || true
echo "PASS: the APK this job publishes installed on the emulator and reads versionName $GOT versionCode ${GOT_CODE:-unread}"

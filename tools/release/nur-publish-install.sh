#!/usr/bin/env bash
# The publisher's own evidence: the bytes in this workspace are the bytes that install.
#
# Until now this workflow published an APK with nothing behind it. The build run does install it and run
# the gate, and that is where the numbers come from - but "a run measured something earlier" is not the
# same statement as "these bytes install", and the publisher is the only place where the two can be tied
# together. So the same APK file that the next step uploads is installed here first, and its versionName
# is read out of the package rather than out of the release.
#
# Three endings, kept apart: 0 the package installed and reads what the release is named for, 1 it did not
# install or reads something else, 3 it installed but its version could not be read - which is a fact
# about this harness, not about the APK.
set -uo pipefail

APK=${APK:-Nour.apk}
WANT=${VERSION:-}
PKG=${PKG:-com.aethon.nur}

[ -f "$APK" ] || { echo "COULD-NOT-RUN: no $APK in this workspace, so there is nothing to install"; exit 3; }
echo "installing $(sha256sum "$APK" | cut -d' ' -f1) $(stat -c%s "$APK") bytes"

OUT=$(adb install -r "$APK" 2>&1); echo "$OUT" | tail -2
echo "$OUT" | grep -q Success || { echo "FAIL: the APK this job would publish did not install: $(echo "$OUT" | tail -1)"; exit 1; }

GOT=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | awk -F= '/versionName=/{print $2; exit}')
echo "installed versionName: ${GOT:-unread}"
[ -n "$GOT" ] || { echo "COULD-NOT-RUN: the package installed but its versionName could not be read, so what it carries was not measured"; exit 3; }
if [ -n "$WANT" ] && [ "$GOT" != "$WANT" ]; then
  echo "FAIL: the package reads $GOT and this release is named $WANT"
  exit 1
fi
adb uninstall "$PKG" >/dev/null 2>&1 || true
echo "PASS: the APK this job publishes installed on the emulator and reads $GOT"

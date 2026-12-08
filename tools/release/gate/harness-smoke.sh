#!/usr/bin/env bash
# Can this runner install an emulator, boot it, and talk to a device? Nothing about any app.
#
# This is a file rather than an inline script because the emulator action runs each line of its
# `script:` input in its own `/usr/bin/sh -c`. Variables set on one line do not exist on the next,
# and sh here is dash, so `set -o pipefail` is not even available: run 48113595890 failed with
# "adb: " empty and "/usr/bin/sh: 1: : Permission denied" for exactly that reason. One bash file,
# one line in the workflow, the same way the gate calls its own run.sh.
set -uo pipefail

ADB="${ANDROID_HOME:-/usr/local/lib/android/sdk}/platform-tools/adb"
[ -x "$ADB" ] || ADB="${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}/platform-tools/adb"
[ -x "$ADB" ] || ADB=adb
echo "adb: $ADB"
"$ADB" start-server >/dev/null 2>&1 || true

echo "--- one device, and it is a device"
DEVICES=$("$ADB" devices | tr -d '\r' | grep -cE '^\S+\s+device$' || true)
"$ADB" devices
[ "$DEVICES" = "1" ] || { echo "FAIL: expected exactly 1 device, found ${DEVICES:-0}"; exit 1; }

echo "--- it finished booting"
BOOT=""
for _ in $(seq 1 60); do
  BOOT=$("$ADB" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)
  [ "$BOOT" = "1" ] && break
  sleep 2
done
echo "sys.boot_completed=${BOOT:-nothing}"
[ "$BOOT" = "1" ] || { echo "FAIL: the device never reported boot_completed=1"; exit 1; }

echo "--- it answers about itself"
SDK=$("$ADB" shell getprop ro.build.version.sdk 2>/dev/null | tr -d '\r' || true)
REL=$("$ADB" shell getprop ro.build.version.release 2>/dev/null | tr -d '\r' || true)
echo "sdk=${SDK:-nothing} release=${REL:-nothing}"
[ -n "$SDK" ] || { echo "FAIL: the device answered no sdk level"; exit 1; }

echo "--- it can be driven, and its screen can be read back"
"$ADB" shell input keyevent 82 >/dev/null 2>&1 || true
"$ADB" shell screencap -p /sdcard/smoke.png || { echo "FAIL: screencap failed"; exit 1; }
"$ADB" pull /sdcard/smoke.png /tmp/smoke.png >/dev/null 2>&1 || { echo "FAIL: the screenshot could not be pulled"; exit 1; }
BYTES=$(wc -c < /tmp/smoke.png | tr -d ' ' || true)
echo "screenshot bytes: ${BYTES:-0}"
[ "${BYTES:-0}" -gt 1000 ] || { echo "FAIL: the screenshot is ${BYTES:-0} bytes, which is not a frame"; exit 1; }

echo "PASS: this runner installs an emulator, boots it, and talks to the device"

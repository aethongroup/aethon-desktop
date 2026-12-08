#!/usr/bin/env bash
# Everything a device gate needs settled before the app under test is started.
#
# Android puts up its own "Viewing full screen" confirmation the first time an app hides the system
# bars, and that system window holds focus over the top of the screen. A gate that aims a finger at
# the page then hits the cling instead and records a failure that belongs to Android: PRISM's run
# 48054457157 lost the file picker, the More menu and a new-window link to it in the same run, and
# the run before it aimed its first tap at 0 0 for the same reason.
#
# This runs from the shared emulator action, so every product's gate gets it, not one product's.
set -uo pipefail
# A gate that wraps adb (lucid uses adb_t for retries) passes its own command as $1.
ADB="${1:-${ADB:-adb}}"

"$ADB" shell settings put secure immersive_mode_confirmations confirmed >/dev/null 2>&1
V=$("$ADB" shell settings get secure immersive_mode_confirmations 2>/dev/null | tr -d '\r')
echo "device setup: immersive_mode_confirmations=${V:-<unset>}"
if [ "$V" != "confirmed" ]; then
  echo "FAIL: the immersive-mode confirmation could not be turned off, so any tap near the top of the screen can land in the system cling"
  exit 1
fi

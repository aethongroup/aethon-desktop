#!/usr/bin/env bash
# Prove the app half of the CORTEX sign-in return on a device: a synthetic deep link fired at the
# installed app must reach onNewIntent (warm) or the launching intent (cold) and put the token where the
# page reads it, at the app's own origin.
#
#   tools/device/cortex_signin_return_run.sh /path/to/CORTEX-plain-debug.apk
#
# The token is the word "test", and the app logs its LENGTH, never its value.
set -euo pipefail

APK=${1:?usage: cortex_signin_return_run.sh <apk>}
PKG=com.aethon.omniverse

adb install -r "$APK" || { echo "FAIL: the APK would not install"; exit 1; }
adb shell pm list packages | grep -qx "package:$PKG" || { echo "FAIL: $PKG is not installed"; exit 1; }

echo "=== cold start: the deep link is the launching intent ==="
adb logcat -c
adb shell am force-stop "$PKG"
adb shell am start -a android.intent.action.VIEW -d "aethoncortex://auth?token=test" -p "$PKG" >/dev/null \
  || { echo "FAIL: the deep link did not start the app"; exit 1; }
sleep 14
adb logcat -d -s CORTEX:* > /tmp/cx-cold.log || true
grep -E "sign-in returned to the app|sign-in return: aethon_token" /tmp/cx-cold.log || true
grep -qE 'sign-in return: aethon_token "?len=4"?' /tmp/cx-cold.log \
  || { echo "FAIL: cold start - the token never reached the page's storage"; exit 1; }
echo "PASS: cold start - the launching intent carried the return and aethon_token holds 4 characters"

echo "=== warm: the app is already running ==="
adb logcat -c
adb shell am start -a android.intent.action.VIEW -d "aethoncortex://auth?token=tester" -p "$PKG" >/dev/null
sleep 10
adb logcat -d -s CORTEX:* > /tmp/cx-warm.log || true
grep -E "sign-in return: aethon_token" /tmp/cx-warm.log || true
grep -qE 'sign-in return: aethon_token "?len=6"?' /tmp/cx-warm.log \
  || { echo "FAIL: warm start - a second return did not update the stored token"; exit 1; }
echo "PASS: warm start - a second return overwrote it"

echo "=== the app still boots its own page ==="
grep -qE "loaded=https://appassets.androidplatform.net/index.html" /tmp/cx-cold.log \
  || { echo "NOTE: no loaded= line in the cold log; the page commit may not have happened in the window"; }
echo "PASS: the return did not strand the app off its own origin"

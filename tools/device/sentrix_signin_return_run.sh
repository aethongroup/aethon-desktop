#!/usr/bin/env bash
# Prove the app half of the IDENT sign-in return without a console deploy: a synthetic deep link fired at
# the installed app must reach onNewIntent and put the token where the page reads it.
#
#   tools/device/sentrix_signin_return_run.sh /path/to/Sentrix-Android.apk
#
# The token is the word "test", and the app logs its LENGTH, never its value. The length comes back
# from evaluateJavascript as a JSON string, so the log line reads sx-key "len=4" - quotes and all.
set -euo pipefail

APK=${1:?usage: sentrix_signin_return_run.sh <apk>}
PKG=app.sentrix

adb install -r "$APK" || { echo "FAIL: the APK would not install"; exit 1; }
adb shell pm list packages | grep -qx "package:$PKG" || { echo "FAIL: $PKG is not installed"; exit 1; }

echo "=== cold start: the deep link is the launching intent ==="
adb logcat -c
adb shell am force-stop "$PKG"
adb shell am start -a android.intent.action.VIEW -d "aethon-ident://auth?token=test" -p "$PKG" >/dev/null \
  || { echo "FAIL: the deep link did not start the app"; exit 1; }
sleep 10
adb logcat -d -s SENTRIX:* > /tmp/sx-cold.log || true
grep -E "sign-in returned to the app|sign-in return: sx-key" /tmp/sx-cold.log || true
grep -qE 'sign-in return: sx-key "?len=4"?' /tmp/sx-cold.log \
  || { echo "FAIL: cold start - the token never reached the page's storage"; exit 1; }
echo "PASS: cold start - onNewIntent ran and sx-key holds 4 characters"

echo "=== warm: the app is already running ==="
adb logcat -c
adb shell am start -a android.intent.action.VIEW -d "aethon-ident://auth?token=tester" -p "$PKG" >/dev/null
sleep 8
adb logcat -d -s SENTRIX:* > /tmp/sx-warm.log || true
grep -E "sign-in return: sx-key" /tmp/sx-warm.log || true
grep -qE 'sign-in return: sx-key "?len=6"?' /tmp/sx-warm.log \
  || { echo "FAIL: warm start - a second return did not update the stored token"; exit 1; }
echo "PASS: warm start - a second return overwrote it"

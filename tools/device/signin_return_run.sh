#!/usr/bin/env bash
# Drive the harness APK on a booted emulator and decide one thing: did the callback reach the fixture
# handler, with the navigation blocked. Synthetic code and state only; nothing contacts a provider.
#
#   tools/device/signin_return_run.sh /path/to/harness.apk
set -euo pipefail

APK=${1:?usage: signin_return_run.sh <harness.apk>}
PKG=com.aethon.signinprobe
ACT=com.aethon.eon.MainActivity

adb install -r "$APK" || { echo "FAIL: the harness APK would not install"; exit 1; }
adb shell pm list packages | grep -qx "package:$PKG" || { echo "FAIL: $PKG is not installed"; exit 1; }
adb logcat -c
adb shell am start -n "$PKG/$ACT" >/dev/null || { echo "FAIL: the harness activity would not start"; exit 1; }
sleep 12
adb logcat -d -s signin-probe:* > /tmp/signin-probe.log || true
cat /tmp/signin-probe.log

grep -q "SIGNIN-DELIVERED code=SYNTH-CODE-1 state=SYNTH-STATE-1" /tmp/signin-probe.log \
  || { echo "FAIL: the callback never reached the fixture handler - the component did not intercept, or the page has no handler"; exit 1; }
if grep -q "SIGNIN-FAILED" /tmp/signin-probe.log; then
  echo "FAIL: the page reported a refusal: $(grep SIGNIN-FAILED /tmp/signin-probe.log)"; exit 1
fi
echo "PASS: the callback was delivered to the handler in the app, with the navigation blocked"

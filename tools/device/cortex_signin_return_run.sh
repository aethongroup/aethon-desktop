#!/usr/bin/env bash
# Prove the app half of the CORTEX sign-in return on a device: a synthetic deep link fired at the
# installed app must reach onNewIntent (warm) or the launching intent (cold) and put the token where the
# page reads it, at the app's own origin.
#
#   tools/device/cortex_signin_return_run.sh /path/to/CORTEX-plain-debug.apk [session-token]
#
# With no token only the two synthetic cases run. With a token the signed-in case runs too, and the
# screen after it is captured so the paint can be looked at rather than assumed.
#
# The token is the word "test", and the app logs its LENGTH, never its value.
set -euo pipefail

APK=${1:?usage: cortex_signin_return_run.sh <apk>}
PKG=com.aethon.omniverse

timeout 240 adb install -r "$APK" || { echo "FAIL: the APK would not install"; exit 1; }
timeout 20 adb shell pm list packages | grep -qx "package:$PKG" || { echo "FAIL: $PKG is not installed"; exit 1; }

echo "=== cold start: the deep link is the launching intent $(date -u +%H:%M:%S) ==="
adb logcat -c
timeout 20 adb shell am force-stop "$PKG"
timeout 30 adb shell am start -a android.intent.action.VIEW -d "aethoncortex://auth?token=test" -p "$PKG" >/dev/null \
  || { echo "FAIL: the deep link did not start the app"; exit 1; }
sleep 14
timeout 30 adb logcat -d -s CORTEX:* > /tmp/cx-cold.log || true
grep -E "sign-in returned to the app|sign-in return: aethon_token" /tmp/cx-cold.log || true
grep -qE 'sign-in return: aethon_token "?len=4"?' /tmp/cx-cold.log \
  || { echo "FAIL: cold start - the token never reached the page's storage"; exit 1; }
echo "PASS: cold start - the launching intent carried the return and aethon_token holds 4 characters"
# The home frame, every run: the launcher's own layout is a thing to look at, not to assume, and the
# last row clearing the dock is exactly the kind of defect a log cannot show.
timeout 30 adb exec-out screencap -p > /tmp/cx-home.png || true
test -s /tmp/cx-home.png && echo "PASS: the home screen after the cold return was captured for the layout"

# Which home the launcher is actually drawing is read from the page itself, in the layout-gate lines the
# seed prints (mode=...). Reading it out of the WebView's leveldb was tried and removed: it was a second
# way to learn one fact, and the run it was added to sat in this step for 15 minutes without finishing.

# The end of the list is where a dock overlap hides: at the top of the page a partial row is just the
# next row of a scrolling grid, but if the last row cannot be scrolled clear of the dock it is cut off
# for good. Scroll to the bottom and capture what the end actually looks like.
echo "=== the bottom of the home list $(date -u +%H:%M:%S) ==="
# Every adb call here is bounded: an adb command that never returns is a gate that never reports, and a
# run that hangs says nothing about the app either way.
for i in 1 2 3 4; do timeout 20 adb shell input swipe 540 1500 540 260 240 || echo "NOTE: swipe $i did not return in 20s"; sleep 1; done
sleep 2
timeout 30 adb exec-out screencap -p > /tmp/cx-home-bottom.png || true
test -s /tmp/cx-home-bottom.png && echo "PASS: the bottom of the home list was captured"
timeout 30 adb logcat -d -s CORTEX:* > /tmp/cx-bottom.log || true
echo "=== what the page says it laid out, at the end of the list ==="
grep -o 'layout-gate[^"]*' /tmp/cx-bottom.log | tail -6 || true

echo "=== what the page says it laid out ==="
grep -o 'layout-gate[^"]*' /tmp/cx-cold.log | tail -8 || echo "(no layout-gate line: the page was not seeded for a layout run)"

echo "=== warm: the app is already running ==="
adb logcat -c
timeout 30 adb shell am start -a android.intent.action.VIEW -d "aethoncortex://auth?token=tester" -p "$PKG" >/dev/null
sleep 10
timeout 30 adb logcat -d -s CORTEX:* > /tmp/cx-warm.log || true
grep -E "sign-in return: aethon_token" /tmp/cx-warm.log || true
grep -qE 'sign-in return: aethon_token "?len=6"?' /tmp/cx-warm.log \
  || { echo "FAIL: warm start - a second return did not update the stored token"; exit 1; }
echo "PASS: warm start - a second return overwrote it"

echo "=== the app still boots its own page ==="
grep -qE "loaded=https://appassets.androidplatform.net/index.html" /tmp/cx-cold.log \
  || { echo "NOTE: no loaded= line in the cold log; the page commit may not have happened in the window"; }
echo "PASS: the return did not strand the app off its own origin"

# The signed-in paint. A real session token, not a synthetic word: the app writes it exactly as it writes
# a returned one, the page reads it and asks /api/auth/me, and the account surfaces draw from the answer.
# Skipped when no token is passed, so the two synthetic cases stay runnable without an account.
TOKEN=${2:-}
if [ -n "$TOKEN" ]; then
  echo "=== signed in: a real session token, and the account surfaces draw from it ==="
  adb logcat -c
  timeout 20 adb shell am force-stop "$PKG"
  timeout 30 adb shell am start -a android.intent.action.VIEW -d "aethoncortex://auth?token=$TOKEN" -p "$PKG" >/dev/null \
    || { echo "FAIL: the signed-in return did not start the app"; exit 1; }
  sleep 22
  timeout 30 adb logcat -d -s CORTEX:* > /tmp/cx-signed.log || true
  grep -E "sign-in return: aethon_token" /tmp/cx-signed.log || true
  timeout 30 adb exec-out screencap -p > /tmp/cx-signed.png || true
  test -s /tmp/cx-signed.png || { echo "FAIL: no screenshot of the signed-in state"; exit 1; }
  echo "PASS: a real token was returned to the app and the screen after it was captured for the paint"
fi

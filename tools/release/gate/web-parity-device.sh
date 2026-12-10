#!/bin/sh
bash "$(dirname "$0")/../../../tools/ci/require-binaries.sh" --no-install adb \
  || { echo "FAIL: this gate cannot measure anything without adb"; exit 3; }
# Puts the app and the site side by side on one emulator, so "the app is not like the web" is a pair
# of pictures and a text comparison rather than an argument.
#
#   PKG=app.sentrix ACT=app.sentrix.MainActivity APK=IDENT.apk SITE=https://... bash web-parity-device.sh
#
# Writes ev/app.png (the app), ev/site.png (the same site in the device browser when it has one),
# ev/app.txt and ev/site.txt (the visible text of each), and prints the payload build line the APK
# carries next to the build the site serves.
set -e
: "${APK:?no APK}"; : "${PKG:?no package}"; : "${ACT:?no activity}"; : "${SITE:?no site}"
mkdir -p ev
echo "--- the build line inside the APK"
unzip -p "$APK" assets/build.txt > ev/apk-build.txt 2>/dev/null || echo "FAIL: the APK carries no assets/build.txt" | tee ev/apk-build.txt
cat ev/apk-build.txt || true
APK_BUILD=$(sed -n 's/^build=//p' ev/apk-build.txt | head -1)
echo "--- the build the site serves"
curl -fsS --max-time 60 "$SITE/" -o /tmp/site.html
SITE_BUILD=$(tr -d '\n' < /tmp/site.html | grep -oE '<meta name="build" content="[^"]*"' | head -1 | sed 's/.*content="//;s/"$//')
echo "apk build:  ${APK_BUILD:-none}"
echo "site build: ${SITE_BUILD:-none}"
[ -n "$APK_BUILD" ] && [ "$APK_BUILD" = "$SITE_BUILD" ] && echo "PASS: the app carries the build the site serves" || echo "FAIL: the app and the site are different builds"

echo "--- install and open"
# A build that cannot reach a frame must never pass a gate. PRISM shipped four releases that crashed before
# their first frame - WebViewAssetLoader rejects a handler path that does not end in "/" - and every gate
# stayed green because none of them asserted that the app opens. This one does, for every wrapper that uses it.
FF=0; bash "$(dirname "$0")/first-frame.sh" "$APK" "$PKG" "$PKG/$ACT" 60 || FF=$?
if [ "$FF" = 3 ]; then echo "COULD-NOT-RUN: the device parity reading was not measured (first-frame.sh says why above)"; exit 3; fi
[ "$FF" = 0 ] || { echo "FAIL: the app did not reach a drawn frame"; exit 1; }
adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
sleep 12
adb exec-out screencap -p > ev/app.png
adb shell uiautomator dump /sdcard/app.xml >/dev/null 2>&1 && adb pull /sdcard/app.xml /tmp/app.xml >/dev/null 2>&1 && grep -o 'text="[^"]*"' /tmp/app.xml | sed 's/text="//;s/"$//' | grep -v '^$' | sort -u > ev/app.txt || true
echo "app visible strings: $(wc -l < ev/app.txt 2>/dev/null || echo 0)"
head -25 ev/app.txt 2>/dev/null || true

echo "--- the same site in the device's browser"
BROWSER=$(adb shell pm list packages 2>/dev/null | tr -d '\r' | sed 's/package://' | grep -E '^(com\.android\.chrome|com\.chrome\.android|org\.chromium\.chromium|com\.android\.browser)$' | head -1)
if [ -n "$BROWSER" ]; then
  echo "browser: $BROWSER"
  adb shell am start -a android.intent.action.VIEW -d "$SITE/" "$BROWSER" >/dev/null 2>&1 || adb shell am start -a android.intent.action.VIEW -d "$SITE/" >/dev/null 2>&1
  sleep 18
  adb exec-out screencap -p > ev/site.png
  adb shell uiautomator dump /sdcard/site.xml >/dev/null 2>&1 && adb pull /sdcard/site.xml /tmp/site.xml >/dev/null 2>&1 && grep -o 'text="[^"]*"' /tmp/site.xml | sed 's/text="//;s/"$//' | grep -v '^$' | sort -u > ev/site.txt || true
  echo "site visible strings: $(wc -l < ev/site.txt 2>/dev/null || echo 0)"
  echo "--- strings the app shows that the site does not"
  comm -23 ev/app.txt ev/site.txt 2>/dev/null | head -20 || true
  echo "--- strings the site shows that the app does not"
  comm -13 ev/app.txt ev/site.txt 2>/dev/null | head -20 || true
else
  echo "NOT MEASURED: this emulator image has no browser, so the site frame could not be taken on the device"
  echo "no browser on the image" > ev/site.txt
fi
ls -l ev

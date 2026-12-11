#!/usr/bin/env bash
# The sentrix-android-src-gate device run, as a script rather than as a reactivecircus script: block.
#
# A script: block runs one sh -c per line, so the `set -e` at its top set errexit in a process that
# exited immediately, and every line after it ran whether or not the one before it failed. This gate
# carried two of those lines, 87 lines apart, and the second one was the same mistake repeated after a
# `mkdir -p ev` that had already happened. Here errexit and nounset are real and the same code can be run
# by hand against an attached device.
#
#   VN=1.0.113 VC=113 ANDROID_HOME=/opt/android-sdk \
#   SENTRIX_KEYSTORE_BASE64=... SENTRIX_KEYSTORE_PASSWORD=... \
#     bash tools/device/sentrix_src_gate_run.sh
#
# The APK is apk/sentrix.apk, built by the steps above; the four inputs and the two secrets arrive on the
# step's env, and a missing one is a run that could not measure: exit 3 with the reason, not a red row.
set -euo pipefail

# The code that judges, recorded in the log: a payload can be pinned and the gate still be wrong.
git rev-parse HEAD 2>/dev/null | sed 's/^/code: /' || echo 'code: (not a git tree, nothing recorded)'

for v in VN VC ANDROID_HOME SENTRIX_KEYSTORE_BASE64 SENTRIX_KEYSTORE_PASSWORD; do
  eval "val=\${$v:-}"
  [ -n "$val" ] || { echo "NOT MEASURED: $v is not set, so the update path this gate measures cannot be built or checked"; exit 3; }
done

mkdir -p ev
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 0
echo '--- the app this gate built from android/sentrix'
# A fresh image normally has no app.sentrix, but an image that does carry one carries a build this lane did
# not make, and installing over it is either a downgrade or a test of that build. tools/ci/install-apk.sh
# removes whatever is there, names it and its versionCode in the log, and stops if it will not come off.
bash tools/ci/install-apk.sh --apk apk/sentrix.apk --package app.sentrix
# A probe reports; it does not judge. || true keeps a missing version line from killing
# the step at the assignment, before this line can say what it found and what it expected.
V=$(adb shell dumpsys package app.sentrix | grep -m1 -o 'versionName=[^ ]*' | cut -d= -f2 | tr -d '\r' || true); [ -n "$V" ] || { echo "FAIL: nothing was compared: the installed package reports no versionName"; exit 1; }
V=$(adb shell dumpsys package app.sentrix | grep -m1 -o 'versionName=[^ ]*' | cut -d= -f2 | tr -d '\r' || true); echo "installed versionName: '${V}' (expected '$VN')"; test "$V" = "$VN" || { echo "FAIL: the installed versionName is '${V}', expected '$VN'"; exit 1; }
adb shell am start -n app.sentrix/app.sentrix.MainActivity --ez webdebug true >/dev/null
# A launch issued straight after an install can be dropped, and a shot taken while the
# app is not in front measures the home screen instead of the app. Wait for the app to be
# resumed. One command per line: the emulator runner executes this script line by line.
for i in 1 2 3 4 5 6; do adb shell dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity|ResumedActivity' | grep -q 'app\.sentrix' && break; echo "launch attempt $i: the app is not resumed yet"; adb shell am start -n app.sentrix/app.sentrix.MainActivity --ez webdebug true >/dev/null; sleep 5; done
adb shell dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity|ResumedActivity' | head -3 || true
adb shell dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity|ResumedActivity' | grep -q 'app\.sentrix' || { echo 'FAIL: the app never came to the foreground after the install, so nothing after this point would be measuring the app'; exit 1; }
sleep 16
python3 tools/release/android_tap.py 'Got it' || true
sleep 2
adb shell dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity|ResumedActivity' | grep -q 'app\.sentrix' || { echo 'FAIL: the app left the foreground before the portrait shot, so the shot would be of something else'; exit 1; }
adb exec-out screencap -p > ev/after-portrait.png
python3 tools/release/android_cdp.py "JSON.stringify({inner:innerHeight,screenH:screen.height,dpr:devicePixelRatio,bodyPadTop:getComputedStyle(document.body).paddingTop,bodyPadBottom:getComputedStyle(document.body).paddingBottom})" | tee ev/after-metrics.txt || true
adb shell uiautomator dump /sdcard/a.xml >/dev/null 2>&1; adb pull /sdcard/a.xml ev/after-portrait.xml >/dev/null 2>&1 || true
N=0; while [ $N -lt 3 ]; do N=$((N+1)); python3 tools/release/android_cdp.py "(function(){function f(){return document.querySelector('input,textarea')}var i=f();if(!i){var bs=[].slice.call(document.querySelectorAll('button'));for(var k=0;k<bs.length&&!i;k++){try{bs[k].click()}catch(e){}i=f()}}if(!i)return 'no-input';i.scrollIntoView({block:'center'});i.focus();var r=i.getBoundingClientRect();return 'rect:'+Math.round(r.left+r.width/2)+','+Math.round(r.top+r.height/2)+','+devicePixelRatio})()" > ev/keyboard.txt 2>&1 && grep -q "rect:" ev/keyboard.txt && break; echo "attempt $N failed: $(cat ev/keyboard.txt)"; adb shell am force-stop app.sentrix; sleep 2; adb shell am start -n app.sentrix/app.sentrix.MainActivity --ez webdebug true >/dev/null; sleep 10; done; cat ev/keyboard.txt; grep -q "rect:" ev/keyboard.txt || { echo 'FAIL: the app never exposed a devtools socket, so the keyboard could not be driven'; exit 1; }; RECT=$(sed -n "s/.*rect:\([0-9]*\),\([0-9]*\),\([0-9.]*\).*/\1 \2 \3/p" ev/keyboard.txt | head -1); set -- $RECT; X=$(python3 -c "print(int($1*$3))"); Y=$(python3 -c "print(int($2*$3))"); echo "tapping the field at $X,$Y"; adb shell input tap $X $Y; sleep 4; adb shell dumpsys input_method > ev/ime.txt 2>&1 || true; grep -q "mInputShown=true" ev/ime.txt || { echo 'FAIL: the soft keyboard never came up, so the keyboard case was not exercised'; exit 1; }; cp ev/ime.txt ev/keyboard-ime.txt; adb exec-out screencap -p > ev/after-keyboard.png
cp ev/ime.txt ev/keyboard.txt
adb shell input keyevent 4 || true
sleep 3
adb shell dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity|ResumedActivity' | head -3 || true
adb shell dumpsys activity activities | grep -q 'app.sentrix' || { echo 'FAIL: the app left the foreground when the keyboard was dismissed'; exit 1; }
echo '--- landscape'
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1
sleep 8
adb shell dumpsys activity activities | grep -q 'app.sentrix' || { echo 'FAIL: the app is not in the foreground in landscape'; exit 1; }
adb exec-out screencap -p > ev/after-landscape.png
python3 tools/release/android_cdp.py "JSON.stringify({inner:innerHeight,screenH:screen.height,dpr:devicePixelRatio})" > ev/after-landscape-metrics.txt 2>&1 || { cat ev/after-landscape-metrics.txt; exit 1; }
cat ev/after-landscape-metrics.txt
adb shell settings put system user_rotation 0
sleep 5
adb shell dumpsys activity activities | grep -q 'app.sentrix' || { echo 'FAIL: the app is not in the foreground after rotating back'; exit 1; }
echo '--- the opening sequence, recorded (clean launch, hint already dismissed)'
adb shell am force-stop app.sentrix; adb shell input keyevent 3; sleep 3
adb exec-out screencap -p > ev/launcher-ref.png
adb shell rm -f /sdcard/launch.mp4
( adb shell screenrecord --time-limit 8 --bit-rate 8000000 /sdcard/launch.mp4 >/dev/null 2>&1 & )
sleep 2
adb shell am start -n app.sentrix/app.sentrix.MainActivity --ez webdebug true >/dev/null
sleep 9
adb pull /sdcard/launch.mp4 ev/launch.mp4
ls -l ev/launch.mp4
adb logcat -d -s SentrixLocal AndroidRuntime chromium > ev/relevant-logcat.txt || true
echo '--- the opening screen: gone, and the app painted'
# This has to run here, inside the emulator step: the emulator is shut down when this
# step ends, and a check in a later step finds no device at all and reports it as the
# app never answering. One command per line for the same reason as everything above.
python3 tools/release/android_cdp.py "JSON.stringify({open:!!document.getElementById('sentrixopen'),openTiming:window.__sentrixOpen||null,painted:window.__sentrixPaintedAt||null,chrome:(document.body.innerText||'').slice(0,80)})" > ev/after-open.txt 2>&1 || true
for i in 1 2 3 4 5; do grep -q '"openTiming"' ev/after-open.txt && break; sleep 3; python3 tools/release/android_cdp.py "JSON.stringify({open:!!document.getElementById('sentrixopen'),openTiming:window.__sentrixOpen||null,painted:window.__sentrixPaintedAt||null,chrome:(document.body.innerText||'').slice(0,80)})" > ev/after-open.txt 2>&1 || true; done
cat ev/after-open.txt
python3 tools/release/android_open_assert.py ev/after-open.txt
echo '--- frames dead: the opening screen must still go'
# Inside this step on purpose: the emulator is shut down when this step ends, so a
# check in a later step finds no device and reports it as the app never answering.
python3 tools/release/android_cdp.py "(function(){window.requestAnimationFrame=function(){return 0};window.cancelAnimationFrame=function(){};return 'raf-dead'})()" > ev/raf-dead.txt 2>&1 || true
cat ev/raf-dead.txt
python3 tools/release/android_cdp.py "(function(){try{delete window.__sentrixOpen}catch(e){}window.SentrixOpen.play({});return 'playing'})()" > ev/raf-play.txt 2>&1 || true
cat ev/raf-play.txt
sleep 1
python3 tools/release/android_cdp.py "(function(){document.documentElement.setAttribute('data-sentrix-painted','1');return 'painted'})()" > ev/raf-paint.txt 2>&1 || true
sleep 2
python3 tools/release/android_cdp.py "(function(){try{return JSON.stringify(window.__sentrixOpen||null)}catch(e){return 'ERR '+e}})()" > ev/raf-open.txt 2>&1 || true
cat ev/raf-open.txt
python3 tools/release/android_raf_assert.py ev/raf-open.txt
echo "--- the wrapper safe-area line, from one clean launch"
adb logcat -c || true
adb shell am force-stop app.sentrix || true
sleep 2
adb shell am start -n app.sentrix/app.sentrix.MainActivity >/dev/null
sleep 9
adb logcat -d -s SentrixInsets > ev/insets.txt 2>&1 || true
cat ev/insets.txt
adb shell wm density > ev/density.txt 2>&1 || true
cat ev/density.txt
DPI=$(sed -n 's/.*[Pp]hysical density: *\([0-9]*\).*/\1/p' ev/density.txt | head -1); python3 tools/release/android_insets_assert.py ev/insets.txt "$DPI"
adb exec-out screencap -p > ev/insets-shot.png
ls -l ev/insets-shot.png
echo '--- the update path: an older build must reach the system installer'
mkdir -p ev
echo '--- the built APK must declare the install permission'
A2=$(ls -1 "$ANDROID_HOME"/build-tools/*/aapt2 2>/dev/null | tail -1); [ -n "$A2" ] || { echo 'NOT MEASURED: aapt2 was not found on this runner, so the permission check never read the APK'; exit 1; }; echo "aapt2 at $A2"; "$A2" dump permissions apk/sentrix.apk > ev/permissions.txt 2>&1 || { echo 'NOT MEASURED: aapt2 could not read apk/sentrix.apk, so the permission check has no verdict'; cat ev/permissions.txt; exit 1; }
cat ev/permissions.txt
grep -q 'android.permission.REQUEST_INSTALL_PACKAGES' ev/permissions.txt || { echo 'FAIL: the APK does not declare REQUEST_INSTALL_PACKAGES, so the in-app update can never finish the install'; exit 1; }
echo '--- build an older copy of the same source, so the app sees the published release as newer'
# The fixture has to be OLDER than the artifact, or the last step of this gate asks Android for a downgrade.
# Run 48798041942 built the fixture at versionCode 20 (2.2.12) while the artifact under test was 18, so
# "installing the built APK over the older build" was refused with INSTALL_FAILED_VERSION_DOWNGRADE - the
# refusal was right and the fixture was the wrong way round. It is now one versionCode below whatever this
# run built, so the sequence is a real upgrade for any vc this lane is dispatched with.
echo "${SENTRIX_KEYSTORE_BASE64}" | base64 -d > "$HOME/sentrix-release.jks"
printf '%s' "${SENTRIX_KEYSTORE_PASSWORD}" > "$HOME/.sx-ks-pass"
chmod 600 "$HOME/.sx-ks-pass"
case "${VC:-}" in *[!0-9]*|'') echo "NOT MEASURED: vc is '$VC', which is not a whole number, so no lower versionCode exists to build the update fixture at"; exit 3 ;; esac
FIXTURE_VC=$((VC-1))
[ "$FIXTURE_VC" -ge 1 ] || { echo "NOT MEASURED: vc is $VC, so there is no lower versionCode to build the update fixture at"; exit 3; }
FIXTURE_APK=android/sentrix/sentrix-update-fixture.apk
rm -f "$FIXTURE_APK"
( cd android/sentrix && OUT=sentrix-update-fixture.apk VC="$FIXTURE_VC" VN="$VN" ./build.sh 2>&1 | tail -3 )
test -f "$FIXTURE_APK" || { echo "NOT MEASURED: the older copy ($FIXTURE_APK at versionCode $FIXTURE_VC) was not built, so the update card was never exercised"; exit 1; }
echo "update fixture: $FIXTURE_APK at versionCode $FIXTURE_VC versionName $VN, against the artifact at versionCode $VC" 
echo '--- the older build goes on a clean install: the new build is already on the phone, and Android refuses a downgrade'
adb shell am force-stop app.sentrix || true
adb uninstall app.sentrix || true
adb install "$FIXTURE_APK" | tee ev/update-install-old.txt
grep -q 'Success' ev/update-install-old.txt || { echo 'FAIL: the older build would not install, so the update card was never exercised'; cat ev/update-install-old.txt; exit 1; }
adb shell dumpsys package app.sentrix | grep -E 'versionCode|versionName' | tee ev/update-old-version.txt
grep -q "versionCode=${FIXTURE_VC}" ev/update-old-version.txt || { echo "NOT MEASURED: the package on the phone is not the older build (versionCode $FIXTURE_VC), so the card check would prove nothing"; cat ev/update-old-version.txt; exit 1; }
adb shell appops set app.sentrix REQUEST_INSTALL_PACKAGES allow || true
adb shell am force-stop app.sentrix; sleep 2
adb shell am start -n app.sentrix/app.sentrix.MainActivity --ez webdebug true >/dev/null; sleep 16
adb shell dumpsys activity activities | grep -E 'topResumedActivity' | tee ev/update-top-start.txt
grep -q 'app\.sentrix' ev/update-top-start.txt || { echo 'FAIL: the older build never came to the foreground, so the update card was not on screen'; exit 1; }
echo '--- the card must offer the update'
python3 tools/release/android_cdp.py "(function(){var t=document.body.innerText;var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return /Update now|\u062a\u062d\u062f\u064a\u062b \u0627\u0644\u0622\u0646/.test(x.textContent)});return JSON.stringify({card:/Update available|\u062a\u062d\u062f\u064a\u062b \u0645\u062a\u0627\u062d/.test(t),buttons:b.length})})()" | tee ev/update-card.txt
grep -q '"card":true' ev/update-card.txt || { echo 'FAIL: the update card did not appear in the older build, so nothing about the update path was measured'; cat ev/update-card.txt; exit 1; }
echo '--- tapping Update now must reach the system installer'
python3 tools/release/android_cdp.py "(function(){var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return /Update now|\u062a\u062d\u062f\u064a\u062b \u0627\u0644\u0622\u0646/.test(x.textContent)});if(!b.length)return 'no-button';b[0].click();return 'clicked'})()" | tee ev/update-click.txt
grep -q clicked ev/update-click.txt || { echo 'FAIL: the update button was not there to tap'; exit 1; }
echo '--- the installer must come to the front within a minute'
for i in $(seq 1 12); do sleep 5; adb shell dumpsys activity activities | grep -E 'topResumedActivity' > ev/update-top.txt 2>&1 || true; grep -qiE 'packageinstaller|PackageInstaller' ev/update-top.txt && { echo "INSTALLER PASS: the system installer opened"; break; }; done
grep -qiE 'packageinstaller|PackageInstaller' ev/update-top.txt || { echo 'FAIL: the update never reached the system installer within a minute'; cat ev/update-top.txt; exit 1; }
adb exec-out screencap -p > ev/update-installer.png
adb shell uiautomator dump /sdcard/up.xml >/dev/null 2>&1 || true
adb pull /sdcard/up.xml ev/update-installer.xml >/dev/null 2>&1 || true
echo '--- what the system said on the installer screen (Play Protect wording is recorded, not judged, here: this image has no Play Protect)'
grep -io 'play protect\|unsafe\|blocked\|scanned\|install unknown apps' ev/update-installer.xml 2>/dev/null | sort | uniq -c || echo 'no Play Protect or unknown-sources wording on the installer screen'
adb shell input keyevent 4 || true
echo '--- installing the built APK over the older build must land the new version'
adb install -r apk/sentrix.apk | tee ev/update-install-new.txt
grep -q 'Success' ev/update-install-new.txt || { echo 'FAIL: the built APK would not install over the older build'; cat ev/update-install-new.txt; exit 1; }
adb shell dumpsys package app.sentrix | grep -E 'versionCode|versionName' | tee ev/update-new-version.txt
grep -q "versionCode=${VC}" ev/update-new-version.txt || { echo 'FAIL: after installing the built APK the package is not the versionCode this gate built'; cat ev/update-new-version.txt; exit 1; }
grep -q "versionName=${VN}" ev/update-new-version.txt || { echo 'FAIL: after installing the built APK the package is not the versionName this gate built'; cat ev/update-new-version.txt; exit 1; }

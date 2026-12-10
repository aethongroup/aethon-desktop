#!/usr/bin/env bash
# The sentrix-android-229 gate's device run, as a script rather than as a reactivecircus script: block.
# A script: block runs one sh -c per line, so a `set -e` at its top sets errexit in a process that exits
# immediately: a failing line ends its own subshell, the next line runs anyway, and the step's status is
# whatever the last line returned. Under a real shell the first failing line stops the run.
#
#   bash tools/device/sentrix_229_run.sh
set -euo pipefail

# The code that judges, recorded in the log: a payload can be pinned and the gate still be wrong.
git rev-parse HEAD 2>/dev/null | sed 's/^/code: /' || echo 'code: (not a git tree, nothing recorded)'

command -v adb >/dev/null 2>&1 || { echo "NOT MEASURED: adb is not on this runner, so nothing on the device was read"; exit 3; }
[ -f sxa222/Sentrix-Android-2.2.2.apk ] || { echo "NOT MEASURED: sxa222/Sentrix-Android-2.2.2.apk is not in the workspace, so there was nothing to install"; exit 3; }
[ -f sxa229/Sentrix-Android-2.2.9.apk ] || { echo "NOT MEASURED: sxa229/Sentrix-Android-2.2.9.apk is not in the workspace, so there was nothing to install"; exit 3; }

mkdir -p ev
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 0
echo '--- before: the shipped 2.2.2, which draws under the bars'
adb install -r sxa222/Sentrix-Android-2.2.2.apk
adb shell am start -n app.sentrix/app.sentrix.MainActivity >/dev/null
sleep 16
adb exec-out screencap -p > ev/before-portrait.png
python3 tools/release/android_cdp.py "JSON.stringify({inner:innerHeight,screenH:screen.height,dpr:devicePixelRatio})" | tee ev/before-metrics.txt || true
adb shell am force-stop app.sentrix
adb uninstall app.sentrix || true
echo '--- after: 2.2.9'
adb install -r sxa229/Sentrix-Android-2.2.9.apk
# A probe reports; it does not judge. || true keeps a missing version line from killing
# the step at the assignment, before this line can say what it found and what it expected.
V=$(adb shell dumpsys package app.sentrix | grep -m1 -o 'versionName=[^ ]*' | cut -d= -f2 | tr -d '\r' || true); [ -n "$V" ] || { echo "FAIL: nothing was compared: the installed package reports no versionName"; exit 1; }
V=$(adb shell dumpsys package app.sentrix | grep -m1 -o 'versionName=[^ ]*' | cut -d= -f2 | tr -d '\r' || true); echo "installed versionName: '${V}' (expected '2.2.9')"; test "$V" = "2.2.9" || { echo "FAIL: the installed versionName is '${V}', expected '2.2.9'"; exit 1; }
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
DPI=$(sed -n 's/.*[Pp]hysical density: *\([0-9]*\).*/\1/p' ev/density.txt | head -1); [ -n "$DPI" ] || { echo "FAIL: nothing was compared: ev/density.txt reports no physical density, so the insets were measured against nothing"; exit 1; }
DPI=$(sed -n 's/.*[Pp]hysical density: *\([0-9]*\).*/\1/p' ev/density.txt | head -1); python3 tools/release/android_insets_assert.py ev/insets.txt "$DPI"
adb exec-out screencap -p > ev/insets-shot.png
ls -l ev/insets-shot.png

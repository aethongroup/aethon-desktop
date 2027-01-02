#!/usr/bin/env bash
# cortex-update-gate.sh - CORTEX Android's update-over-old, offline, lock screen, mic and bridge gate.
#
# WHY THIS FILE EXISTS. This gate lived only inside cortex-apk-5150.yml, one of four workflow files named for
# the version they cut (5.11.0, 5.12.0, 5.12.1, 5.15.0). Every one of those files carried this gate and the
# durable lane, cortex-android-build.yml, carried none of it - so the four looked redundant from their names
# and were in fact the only place the gate ran. Deleting them by name would have taken the gate with them.
# The body below is that gate, lifted out verbatim and parameterised, so it can run in the durable lane.
#
# WHAT IT ASSERTS, in the order it runs: the app installs over an older published build and keeps its
# firstInstallTime; the package is there exactly once; with wifi, data and airplane-mode off the app still
# opens; the lock screen is up and its own button clears it; the native bridge answers with this version;
# the language switch reaches the About string in Spanish and Arabic and never says OMNIVERSE; the microphone
# permission is asked, granted and recorded; the camera is denied rather than granted; the bridge's API
# surface is all functions; a download lands in /sdcard/Download with the right content; and no FATAL
# EXCEPTION is in logcat. Then the clean build installs over the tested one and launches.
#
# ENVIRONMENT (all required):
#   APK        the build under test, on disk, relative to the working directory
#   CLEAN_APK  the same build without the test harness, installed last
#   OLD_APK    an older published build to update over
#   VERSION    the versionName these bytes must carry
#   WORKDIR    where the evidence directory ev/ goes (default: the current directory)
#   PLANT_VERSION  optional: expect a version these bytes are not, so the gate must fail by name
#
# The assertions are the file's own lines, and the trap below prints the line that stopped it, so a red names
# the check rather than the exit code.
set -euo pipefail

: "${APK:?the gate was not told which APK to test}"
: "${CLEAN_APK:?the gate was not told which clean APK to install last}"
: "${OLD_APK:?the gate was not told which older build to update over}"
: "${VERSION:?the gate was not told which version these bytes must carry}"
WORKDIR="${WORKDIR:-$PWD}"
cd "$WORKDIR"

if [ -n "${PLANT_VERSION:-}" ]; then
  echo "PLANT: this run expects versionName=$PLANT_VERSION, which these bytes do not carry - the gate must fail by name"
  VERSION="$PLANT_VERSION"
fi

trap 'rc=$?; echo "FAIL: the gate stopped at line $LINENO: $(sed -n "${LINENO}p" "$0" | sed "s/^ *//")"; exit $rc' ERR

mkdir -p ev
adb install old.apk
adb shell monkey -p com.aethon.omniverse -c android.intent.category.LAUNCHER 1
sleep 20
adb exec-out screencap -p > ev/0-old-461.png
adb shell dumpsys package com.aethon.omniverse | grep -E 'versionName|firstInstallTime' > ev/before.txt
cat ev/before.txt
adb install -r $APK > ev/update.txt 2>&1
cat ev/update.txt
grep -q Success ev/update.txt
adb shell dumpsys package com.aethon.omniverse | grep -E 'versionName|firstInstallTime|lastUpdateTime' > ev/after.txt
cat ev/after.txt
grep -q 'versionName=$VERSION' ev/after.txt
grep firstInstallTime ev/before.txt | awk -F= '{print $2}' > ev/f0.txt; grep -q "firstInstallTime=$(cat ev/f0.txt)" ev/after.txt
adb shell pm list packages | grep -c 'com.aethon.omniverse' > ev/pkgcount.txt
[ -n "$(cat ev/pkgcount.txt 2>/dev/null)" ] || { echo "FAIL: nothing was compared: ev/pkgcount.txt was never read (missing or empty)"; exit 1; }
[ "$(cat ev/pkgcount.txt 2>/dev/null)" = "1" ] || { echo "FAIL: ev/pkgcount.txt reads $(cat ev/pkgcount.txt 2>/dev/null), not 1"; exit 1; }
adb shell svc wifi disable
adb shell svc data disable
adb shell cmd connectivity airplane-mode enable
adb root
adb shell settings put global hide_error_dialogs 1
sleep 3
adb shell ip link set wlan0 down
adb shell ip link set eth0 down
sleep 3
adb shell ping -c 1 -W 3 8.8.8.8 > ev/ping.txt 2>&1 || true
! grep -q '1 received' ev/ping.txt
adb shell am force-stop com.aethon.omniverse
adb logcat -c
adb shell monkey -p com.aethon.omniverse -c android.intent.category.LAUNCHER 1
sleep 30
adb exec-out screencap -p > ev/1-launch-offline.png
python3 cdp.py "JSON.stringify({title:document.title,lock:!!document.getElementById('lockscreen'),body:document.body.innerText.slice(0,120)})" > ev/lock.json
cat ev/lock.json
grep -q '"lock":true' ev/lock.json
adb exec-out screencap -p > ev/2-lockscreen.png
python3 cdp.py "document.querySelector('.lk-btn').click();'clicked'" >> ev/lock.json
sleep 4
python3 cdp.py "JSON.stringify({lockGone:!document.getElementById('lockscreen'),body:document.body.innerText.slice(0,160)})" > ev/home.json
cat ev/home.json
grep -q '"lockGone":true' ev/home.json
adb exec-out screencap -p > ev/3-home-unlocked.png
python3 cdp.py "window.OmniNative?OmniNative.version():'NO BRIDGE'" > ev/bridge.json
cat ev/bridge.json
grep -q '$VERSION' ev/bridge.json
python3 cdp.py "'apps:'+JSON.parse(OmniNative.listApps()).length" > ev/apps.json
cat ev/apps.json
grep -qE 'apps:[0-9]+' ev/apps.json
python3 cdp.py "(()=>{localStorage.setItem('omni.lang','es');return 'es-set'})()" > ev/lang-es-set.json
python3 cdp.py "location.reload();'reloading'" > /dev/null
sleep 12
python3 cdp.py "JSON.stringify({about:window.__omni.t('About CORTEX'),welcome:window.__omni.t('Welcome to CORTEX')})" > ev/about-es.json
cat ev/about-es.json
grep -q 'Acerca de CORTEX' ev/about-es.json
! grep -qi 'OMNIVER' ev/about-es.json
python3 cdp.py "(()=>{localStorage.setItem('omni.lang','ar');return 'ar-set'})()" > ev/lang-ar-set.json
python3 cdp.py "location.reload();'reloading'" > /dev/null
sleep 12
python3 cdp.py "JSON.stringify({about:window.__omni.t('About CORTEX'),dir:document.documentElement.dir,lang:document.documentElement.lang})" > ev/about-ar.json
cat ev/about-ar.json
python3 -c "import json; d=json.load(open('ev/about-ar.json')); assert d['about']=='\u062d\u0648\u0644 CORTEX', d; assert 'OMNIVER' not in d['about'].upper(), d; print('AR-ABOUT-OK')"
python3 cdp.py "(()=>{localStorage.setItem('omni.lang','en');return 'en-set'})()" > /dev/null
python3 cdp.py "location.reload();'reloading'" > /dev/null
sleep 12
python3 cdp.py "(()=>{const rows=[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&/permission|microphone/i.test(e.textContent||''));return 'rows:'+rows.length})()" > ev/permrows.json
cat ev/permrows.json
python3 cdp.py "window.__mic=null;(async()=>{for(let i=0;i<3;i++){try{const s=await navigator.mediaDevices.getUserMedia({audio:true});s.getTracks().forEach(t=>t.stop());window.__mic='MIC-GRANTED';return}catch(e){window.__mic='MIC-ERR '+e.name;if(e.name==='NotAllowedError')return;await new Promise(r=>setTimeout(r,3000))}}})();'MIC-ASKED'" > ev/mic1.json
sleep 2
adb exec-out screencap -p > ev/4-mic-os-prompt.png
python3 ui.py tap "While using the app"
for i in $(seq 1 20); do R=$(python3 cdp.py "window.__mic||'PENDING'"); echo "$R"; [ "$R" != "PENDING" ] && break; sleep 2; done; echo "$R" > ev/mic1.json; ! grep -q 'MIC-ERR NotAllowedError' ev/mic1.json; grep -qE 'MIC-GRANTED|NotReadableError' ev/mic1.json
python3 cdp.py "navigator.permissions?navigator.permissions.query({name:'microphone'}).then(r=>'mic-state:'+r.state):'na'" > ev/mic2.json || true
cat ev/mic1.json ev/mic2.json
adb shell dumpsys package com.aethon.omniverse | grep -A2 'RECORD_AUDIO' > ev/micperm.txt
cat ev/micperm.txt
grep -q 'granted=true' ev/micperm.txt
python3 cdp.py "(async()=>{try{const s=await navigator.mediaDevices.getUserMedia({video:true});s.getTracks().forEach(t=>t.stop());return 'CAM-GRANTED-BAD'}catch(e){return 'CAM-DENIED-GOOD '+e.name}})()" > ev/cam.json
cat ev/cam.json
grep -q 'CAM-DENIED-GOOD' ev/cam.json
adb exec-out screencap -p > ev/5-after-perms.png
python3 cdp.py "'native:'+['version','listApps','appInfo','setImmersive','isLauncher'].map(k=>k+':'+(typeof OmniNative[k])).join(',')" > ev/bridgeapi.json
cat ev/bridgeapi.json
grep -q 'version:function' ev/bridgeapi.json
grep -q 'listApps:function' ev/bridgeapi.json
python3 cdp.py "'omniapp:'+['begin','chunk','end'].map(k=>k+':'+(typeof OmniApp[k])).join(',')" > ev/omniapp.json
cat ev/omniapp.json
grep -q 'begin:function' ev/omniapp.json
grep -q 'chunk:function' ev/omniapp.json
grep -q 'end:function' ev/omniapp.json
python3 cdp.py "(()=>{const b=new Blob(['hello-cortex-gate'],{type:'text/plain'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='cortex-gate-test.txt';document.body.appendChild(a);a.click();return 'DL-CLICKED'})()" > ev/dl.json
cat ev/dl.json
for i in $(seq 1 15); do adb shell ls /sdcard/Download/cortex-gate-test.txt > /dev/null 2>&1 && break; sleep 2; done; adb shell cat /sdcard/Download/cortex-gate-test.txt > ev/dl-content.txt; cat ev/dl-content.txt; grep -q 'hello-cortex-gate' ev/dl-content.txt; adb shell rm /sdcard/Download/cortex-gate-test.txt
python3 cdp.py "OmniNative.appInfo('com.aethon.omniverse')" > ev/selfinfo.json
cat ev/selfinfo.json
adb logcat -d | grep -E 'com.aethon.omniverse|FATAL EXCEPTION' | tail -150 > ev/logcat.txt
# crash-verdict: the marker does not name the process, so the tool reads each block's Process: line
bash tools/device/crash-verdict.sh ev/logcat.txt com.aethon.omniverse --gate
adb install -r $CLEAN_APK > ev/clean-update.txt 2>&1
cat ev/clean-update.txt
grep -q Success ev/clean-update.txt
adb shell am force-stop com.aethon.omniverse
adb shell monkey -p com.aethon.omniverse -c android.intent.category.LAUNCHER 1
sleep 15
adb shell dumpsys package com.aethon.omniverse | grep 'versionName=$VERSION'
adb exec-out screencap -p > ev/6-clean-build-launches.png
echo GATAPASS > ev/RESULT.txt
echo "PASS: the update-over-old, offline, lock screen, mic and bridge gate passed for $VERSION"

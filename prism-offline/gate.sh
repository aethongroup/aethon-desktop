#!/bin/bash
# PRISM Android offline gate: with ALL radios off, create a project in the real app,
# save it, restart the app, and verify the work is still there. Fails the run on any FAIL.
#
# The APK is named by the caller (APK, and APK_SHA256 to prove it is the file that was published)
# rather than hardcoded here. It used to install prism145/PRISM-Android-1.0.45.apk, a file that only
# ever existed on the branch this script lived on, so the gate could not have run on main at all.
OUT=evidence; mkdir -p $OUT; : > $OUT/table.txt
log(){ echo "$1" | tee -a $OUT/table.txt; }
shot(){ adb shell screencap -p /sdcard/s.png && adb pull -q /sdcard/s.png $OUT/$1; }
APK=${APK:?the caller names the APK to install (APK=<path to the published prism APK>); the path that used to default here only ever existed on a branch}
[ -f "$APK" ] || { log "FAIL | no APK at $APK"; exit 1; }
if [ -n "$APK_SHA256" ]; then
  GOT=$(sha256sum "$APK" | cut -d' ' -f1)
  [ "$GOT" = "$APK_SHA256" ] || { log "FAIL | APK sha256 $GOT is not $APK_SHA256"; exit 1; }
  log "PASS | the APK is the published file ($GOT)"
fi
adb install -r "$APK" >/dev/null || { log "FAIL | install"; exit 1; }
VN=$(adb shell dumpsys package dev.aethongroup.prism | grep -m1 versionName | tr -d '\r' | awk -F= '{print $2}')
log "PASS | install gate APK $(basename "$APK") ${VN:-versionName unread}"
adb shell svc wifi disable; adb shell svc data disable
adb shell cmd connectivity airplane-mode enable
adb root > /dev/null 2>&1
sleep 3
adb shell ip link set wlan0 down 2>/dev/null || true
adb shell ip link set eth0 down 2>/dev/null || true
sleep 3
adb shell dumpsys connectivity > $OUT/connectivity.txt
adb shell ping -c 1 -W 3 8.8.8.8 > $OUT/ping.txt 2>&1 || true
AM=$(adb shell settings get global airplane_mode_on | tr -d '\r')
echo "airplane_mode_on=$AM" > $OUT/airplane.txt
if [ "$AM" = "1" ] && ! grep -q '1 received' $OUT/ping.txt; then
  log "PASS | airplane mode ON (setting=1, ping blocked)"
else
  log "FAIL | airplane mode ON"
fi
adb logcat -c
adb shell monkey -p dev.aethongroup.prism -c android.intent.category.LAUNCHER 1 >/dev/null
sleep 20
export PKG=dev.aethongroup.prism
python3 prism-offline/cdp.py "document.body.innerText.length" > $OUT/bootlen.txt
BOOT=$(cat $OUT/bootlen.txt | tr -dc '0-9')
[ "${BOOT:-0}" -gt 300 ] && log "PASS | app UI renders fully offline (body ${BOOT} chars)" || log "FAIL | app UI renders fully offline (body ${BOOT:-0} chars)"
python3 prism-offline/cdp.py "newProject(); S.name='OFFLINE-KEEP-42'; saveProjectNow(); JSON.stringify({pid:S.pid,names:pmGetIndex().map(e=>e.name)})" > $OUT/create.txt
grep -q 'OFFLINE-KEEP-42' $OUT/create.txt && log "PASS | project created and saved offline (real newProject flow)" || log "FAIL | project created and saved offline"
python3 prism-offline/cdp.py "addText&&addText(); JSON.stringify({tracks:(S.tracks||[]).length})" > $OUT/edit.txt 2>/dev/null || true
sleep 2; shot 01-offline-project.png
adb shell am force-stop dev.aethongroup.prism
sleep 3
adb shell monkey -p dev.aethongroup.prism -c android.intent.category.LAUNCHER 1 >/dev/null
sleep 20
python3 prism-offline/cdp.py "JSON.stringify({name:S.name,pid:S.pid,cur:localStorage.getItem('prism-cur'),body:document.body.innerText.length})" > $OUT/restore.txt
grep -q 'OFFLINE-KEEP-42' $OUT/restore.txt && log "PASS | work kept through offline restart (restore from local storage)" || log "FAIL | work kept through offline restart"
sleep 2; shot 02-offline-restored.png
adb shell pidof dev.aethongroup.prism > /dev/null && log "PASS | process alive after offline relaunch" || log "FAIL | process alive after offline relaunch"
adb logcat -d > $OUT/logcat.txt
grep -c 'FATAL EXCEPTION' $OUT/logcat.txt | grep -q '^0$' && log "PASS | no fatal exceptions offline" || log "FAIL | no fatal exceptions offline"
N=$(grep -c '^FAIL' $OUT/table.txt || true)
cat $OUT/table.txt
[ "$N" = "0" ] || exit 1

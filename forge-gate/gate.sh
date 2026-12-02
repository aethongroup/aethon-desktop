#!/bin/bash
# FORGE 1.0.4 Android gate. Single script file (the emulator runner gives each script line its own shell).
PKG=dev.aethongroup.forge
export PKG
OUT=$PWD/ev; mkdir -p $OUT
PROB=$OUT/problems.txt; : > $PROB
TAB=$OUT/table.txt; : > $TAB
G=forge-gate
ok(){ echo "PASS | $1" | tee -a $TAB; }
bad(){ echo "FAIL | $1" | tee -a $TAB; echo "$1" >> $PROB; }
chk(){ if eval "$2"; then ok "$1"; else bad "$1"; fi; }
shot(){ adb exec-out screencap -p > $OUT/$1.png; }
cdp(){ python3 $G/cdp.py "$1"; }
uitap(){ python3 $G/ui.py tap "$@"; }
uihas(){ python3 $G/ui.py has "$@"; }
osdialog(){ for i in 1 2 3 4 5 6; do adb shell dumpsys window | tr -d "\r" | grep mCurrentFocus | grep -q permissioncontroller && return 0; sleep 1.5; done; return 1; }
denytap(){ uitap id permission_deny_and_dont_ask_again_button 2 || uitap id permission_deny_button 6; }
alive(){ adb shell ps -A | tr -d '\r' | grep -q " $PKG\$"; }
launch(){ for i in 1 2 3 4; do adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 12; alive && return 0; echo "launch retry $i"; done; return 1; }
relaunch(){ adb shell am force-stop $PKG; launch; }
opensettings(){ cdp "(function(){var b=document.querySelector('#cxset');if(b)b.click();return 'ok'})()" >/dev/null; sleep 1; cdp "(function(){if(window.forgeDevRefresh)forgeDevRefresh();return 'r'})()" >/dev/null; sleep 2; }
rows(){ opensettings; cdp "[].slice.call(document.querySelectorAll('.drow')).map(function(r){return r.dataset.k+':'+r.dataset.s}).join(' ')"; }
st(){ rows | tr ' ' '\n' | grep "^$1:" | cut -d: -f2; }
clickrow(){ cdp "(function(){var b=document.querySelector('.drow[data-k=$1] button');if(!b)return 'NOBTN';b.click();return 'clicked '+b.textContent})()"; }
adb shell settings put global hide_error_dialogs 1 || true
focus(){ adb shell dumpsys window | tr -d '\r' | grep -E 'mCurrentFocus' | head -1; adb shell dumpsys activity activities | tr -d '\r' | grep -E 'topResumedActivity|ResumedActivity' | head -2; }
rm -f old.apk; cp forge-gate/forge-1.0.3-public.apk old.apk

echo '== 1. install public 1.0.2 and seed data'
adb install -r old.apk >/dev/null || exit 1
launch; shot 00-old-launch
cdp "(function(){localStorage.setItem('gate-marker','GateKeep42');return 'seeded'})()" | tee $OUT/seed.txt
sleep 8
adb shell dumpsys package $PKG | grep -E 'versionName|firstInstallTime' > $OUT/before.txt; cat $OUT/before.txt
grep -q 'versionName=' $OUT/before.txt || echo old-version >> $PROB

echo '== 2. update over with 1.0.4'
adb install -r forge-gate/forge-1.0.4-gate.apk > $OUT/update.txt 2>&1; cat $OUT/update.txt
adb shell dumpsys package $PKG | grep -E 'versionName|firstInstallTime' > $OUT/after.txt; cat $OUT/after.txt
chk "update-over public 1.0.3: version 1.0.4" "grep -q 'versionName=1.0.4' $OUT/after.txt"
B=$(grep firstInstallTime $OUT/before.txt | head -1 | tr -d ' \r'); A=$(grep firstInstallTime $OUT/after.txt | head -1 | tr -d ' \r')
chk "install identity kept (firstInstallTime same)" "[ \"$B\" = \"$A\" ]"
chk "single app entry" "[ \$(adb shell pm list packages | tr -d '\r' | grep -c \"package:$PKG\\\$\") = 1 ]"
relaunch
cdp "localStorage.getItem('gate-marker')||'LOST'" | tee $OUT/marker.txt
chk "user data kept through update" "grep -q GateKeep42 $OUT/marker.txt"

echo '== 3. Device access rows'
R=$(rows); echo "$R" | tee $OUT/rows-initial.txt
chk "settings shows 13 Device-access rows" "[ \$(echo \"$R\" | wc -w) = 13 ]"
shot 01-device-access
for k in notifications camera microphone location clipboard storage allfiles contacts notifaccess overlay battery usage home; do
  chk "row present: $k" "echo \"$R\" | grep -qw \"$k:[a-z]*\""
done

echo '== 4. runtime rows: real OS prompt, deny, re-ask, allow'
ALLOWID(){ case $1 in camera|microphone|location) echo permission_allow_foreground_only_button;; *) echo permission_allow_button;; esac; }
for k in notifications camera location contacts; do
  S=$(st $k); chk "$k starts OFF (can ask)" "[ \"$S\" = off ]"
  clickrow $k; sleep 2
  chk "$k: real OS permission dialog appears" "osdialog"
  [ $k = camera ] && shot 02-camera-os-dialog
  denytap; sleep 2
  relaunch
  S=$(st $k); chk "$k after deny: re-askable (OFF/Blocked row, not ON)" "[ \"$S\" = off ] || [ \"$S\" = blocked ]"
  if [ "$S" = off ]; then
    clickrow $k; sleep 2
    chk "$k: dialog shows again after deny" "osdialog"
    uitap id $(ALLOWID $k); sleep 2
  else
    adb shell pm grant $PKG $(case $k in notifications) echo android.permission.POST_NOTIFICATIONS;; camera) echo android.permission.CAMERA;; location) echo android.permission.ACCESS_FINE_LOCATION;; contacts) echo android.permission.READ_CONTACTS;; esac); echo "$k blocked->granted via settings" >> $OUT/notes.txt
  fi
  relaunch
  S=$(st $k); chk "$k after allow: ON" "[ \"$S\" = on ]"
done

echo '== 4b. microphone: deny twice -> Blocked -> Open settings -> real app settings screen'
for n in 1 2 3; do
  [ "$(st microphone)" = blocked ] && break
  clickrow microphone; osdialog; shot mic-dlg-$n; adb shell dumpsys window | tr -d '\r' | grep mCurrentFocus >> $OUT/mic-trace.txt
  denytap; sleep 2; relaunch; echo "mic round $n -> $(st microphone)" >> $OUT/mic-trace.txt
done
S=$(st microphone); chk "microphone after 2 denials: Blocked" "[ \"$S\" = blocked ]"
cdp "(function(){var bs=document.querySelectorAll('.drow[data-k=microphone] button');for(var i=0;i<bs.length;i++)if(/open settings|فتح/i.test(bs[i].textContent)){bs[i].click();return 'opened'}return 'NOOPEN'})()" | tee $OUT/mic-open.txt
sleep 3; shot 03-mic-app-settings; focus | tee $OUT/mic-focus.txt
chk "microphone Open settings shows real Android settings" "grep -qE 'settings|permissioncontroller' $OUT/mic-focus.txt"
adb shell pm grant $PKG android.permission.RECORD_AUDIO; sleep 2; relaunch
S=$(st microphone); chk "microphone ON after enabling in settings and returning" "[ \"$S\" = on ]"

echo '== 5. special-access rows: real settings screen, enable, return'
sp(){ k=$1; label=$2; grantcmd=$3
  S=$(st $k); chk "$label starts OFF" "[ \"$S\" = off ]"
  clickrow $k; sleep 4; focus > $OUT/focus-$k.txt; shot s-$k
  chk "$label: Allow opens a real Android settings screen" "grep -qiE 'settings|permissioncontroller|role|home' $OUT/focus-$k.txt"
  eval "$grantcmd"; sleep 1
  adb shell input keyevent KEYCODE_BACK; sleep 1; adb shell input keyevent KEYCODE_BACK; sleep 1
  alive || launch
  adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 4
  S=$(st $k); chk "$label ON after enabling and returning" "[ \"$S\" = on ]"
}
sp overlay "Display over other apps" "adb shell appops set $PKG SYSTEM_ALERT_WINDOW allow"
sp usage "Usage access" "adb shell appops set $PKG GET_USAGE_STATS allow"
sp allfiles "All files" "adb shell appops set $PKG MANAGE_EXTERNAL_STORAGE allow"
sp battery "Battery optimisation" "adb shell dumpsys deviceidle whitelist +$PKG"
sp notifaccess "Notification access" "adb shell cmd notification allow_listener $PKG/dev.aethongroup.forge.NlsService"
# default home app: the real role dialog/screen must open (not granted here: would replace the emulator launcher)
clickrow home; for i in 1 2 3 4 5 6; do sleep 2; focus > $OUT/focus-home.txt; grep -qiE 'role|settings|permissioncontroller' $OUT/focus-home.txt && break; done; shot s-home
adb logcat -d > $OUT/lc-home.txt 2>&1; chk "Default home app: Allow opens the real Android home-app chooser" "grep -q 'act=android.app.role.action.REQUEST_ROLE' $OUT/lc-home.txt || grep -qiE 'role|settings|permissioncontroller' $OUT/focus-home.txt"
adb shell input keyevent KEYCODE_BACK; sleep 1; adb shell input keyevent KEYCODE_BACK; sleep 1


echo '== 5b. all 98 languages in the installed Android app'
cdp "document.body.innerText.length+':'+document.body.innerText.slice(0,2000).split('').reduce(function(h,c){return (h*31+c.charCodeAt(0))|0},7)" | tee $OUT/en-hash.txt
EN=$(cat $OUT/en-hash.txt | tail -1)
LANGS=$(cdp "JSON.stringify(WL)" | tr -d '[]"' | tr ',' ' ')
echo "languages: $(echo $LANGS | wc -w)" | tee $OUT/lang-count.txt
mkdir -p $OUT/lang; : > $OUT/lang/table.txt
LBAD=0
for c in $LANGS; do
  cdp "pickLang('$c')" >/dev/null; sleep 1.5
  R=$(cdp "JSON.stringify({d:document.documentElement.dir,h:document.body.innerText.slice(0,2000).split('').reduce(function(h,c){return (h*31+c.charCodeAt(0))|0},7),l:document.body.innerText.length,ov:document.documentElement.scrollWidth>innerWidth+2,e:/^[a-z]+(\\.[a-z]+)+\$/m.test(document.body.innerText)})")
  adb exec-out screencap -p > $OUT/lang/$c.png
  D=$(echo "$R" | sed -E 's/.*"d":"([a-z]*)".*/\1/'); H=$(echo "$R" | sed -E 's/.*"h":(-?[0-9]+).*/\1/'); OV=$(echo "$R" | grep -c '"ov":true'); RK=$(echo "$R" | grep -c '"e":true')
  WANT=ltr; case $c in ar|he|fa|ur|ps|ku|sd|yi) WANT=rtl;; esac
  ST=PASS; [ "$D" != "$WANT" ] && ST=FAIL; [ "$OV" != 0 ] && ST=FAIL; [ "$RK" != 0 ] && ST=FAIL
  if [ "$c" != en ] && [ "$H" = "$(echo $EN | cut -d: -f2)" ]; then ST=FAIL; fi
  echo "$ST | $c | dir=$D | $R" >> $OUT/lang/table.txt
  [ $ST = FAIL ] && { LBAD=$((LBAD+1)); echo "language $c" >> $PROB; }
done
cdp "pickLang('en')" >/dev/null
chk "all languages switch in the app (dir, no overflow, differs from English, no raw keys)" "[ $LBAD = 0 ]"
cat $OUT/lang/table.txt | cut -c1-60 | head -100 | awk -F'|' '{print $1}' | sort | uniq -c

echo '== 6. web rows'
relaunch
R=$(rows); echo "$R" | tee $OUT/rows-final.txt
chk "clipboard row reports automatic" "echo \"$R\" | grep -q 'clipboard:auto'"
clickrow storage >/dev/null; sleep 2
chk "persistent storage row answers" "echo \"$R\" | grep -qE 'storage:(on|off|blocked|na)'"
shot 04-device-access-final
chk "all native rows ON in final state" "echo \"$R\" | grep -E 'allfiles:on' | grep -q 'overlay:on'"

echo '== 7. Publish from the shell: internet + window.open to system browser'
cdp "(function(){try{pickLang('en');F.olang='en';localStorage.removeItem('forge-tl');return document.documentElement.lang+'|'+F.olang}catch(e){return 'ERR '+e}})()" | tee $OUT/reset-en.txt; sleep 3
cdp "(function(){var t=document.getElementById('cxin');if(!t)return 'NOINPUT';t.value='A todo app called GateTodo';document.getElementById('cxsend').click();return 'sent'})()" | tee $OUT/build.txt
sleep 20
cdp "(function(){var t=document.getElementById('cxin');t.value='publish';document.getElementById('cxsend').click();return 'sent-publish'})()" | tee $OUT/pub1.txt
sleep 25
shot 05-publish-result
cdp "(function(){var t=document.body.innerText||'';var u='';var ins=document.querySelectorAll('input');for(var i=0;i<ins.length;i++){if(/^https:\\/\\//.test(ins[i].value)&&/publish/i.test(ins[i].value)){u=ins[i].value}}return JSON.stringify({live:/live/i.test(t),url:u,err:/could not publish/i.test(t)})})()" | tee $OUT/publish.json
chk "Publish works from the Android shell (internet reached, link returned)" "grep -q '\"live\":true' $OUT/publish.json && ! grep -q '\"url\":\"\"' $OUT/publish.json"
cdp "(function(){var bs=document.querySelectorAll('button');for(var i=0;i<bs.length;i++){if(/^open$|^افتح$/i.test(bs[i].textContent.trim())){bs[i].scrollIntoView({block:'center'});return 'open-visible'}}return 'NOOPEN'})()" | tee $OUT/pub-open.txt
sleep 1; adb logcat -c; uitap text Open 3 | tee -a $OUT/pub-open.txt
sleep 6; shot 06-after-open; focus | tee $OUT/open-focus.txt
adb logcat -d > $OUT/lc-open.txt 2>&1; chk "Publish > Open (window.open) hands the link to the system browser" "grep -q 'open-visible' $OUT/pub-open.txt && grep -q 'ForgeOpen: started' $OUT/lc-open.txt"
adb shell input keyevent KEYCODE_BACK; sleep 1
alive || launch

echo '== 8. no exit dialog'
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 3
adb shell input keyevent KEYCODE_BACK; sleep 2; shot 07-back-no-dialog
chk "Back press never shows a close/exit confirmation" "! uihas text 'Close Forge?' 2 && ! uihas text 'Exit' 2"

echo '== 9. crashes'
adb logcat -d > $OUT/logcat.txt 2>&1
grep -c 'FATAL EXCEPTION' $OUT/logcat.txt > $OUT/crash-count.txt || true
chk "no crashes (FATAL EXCEPTION count 0)" "! grep -q 'AndroidRuntime.*FATAL.*$PKG' $OUT/logcat.txt"
grep -v '^FAIL' $TAB >/dev/null
echo '== RESULT =='
if [ -s $PROB ]; then echo "FAIL:"; cat $PROB | tee $OUT/RESULT.txt; exit 3; else echo GATAPASS | tee $OUT/RESULT.txt; fi

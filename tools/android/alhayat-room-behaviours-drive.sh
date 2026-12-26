#!/usr/bin/env bash
# The Al-Hayat behaviours drive. This lived inside alhayat-room-behaviours.yml as the android-emu step's
# `script:` value until 2026-12-26, when it grew past GitHub's cap on a single expression: a `with:` value
# containing ${{ }} is one expression and may not exceed 21,000 characters. At 27,769 the workflow stopped
# parsing entirely and every dispatch was refused with "Exceeded max expression length 21000" - the door was
# shut and nothing in the log said so. The caller now passes the three inputs as BH_* environment variables
# and runs this file by absolute path, so the cap cannot be reached by editing the drive.
set -e
mkdir -p ev
say() { echo "$*" | tee -a ev/REPORT.txt; }
shot() { adb exec-out screencap -p > "ev/$1.png"; say "picture: ev/$1.png"; }
ui() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true; adb shell cat /sdcard/ui.xml > "ev/$1.xml" 2>/dev/null || true; }
tap() { python3 tools/android/tap-text.py "$1"; }
# WHICH WINDOW IS IN FRONT. Every decision below about pressing back or starting the app again is
# made from this, because the 1.5.248 run pressed back with nothing open, left the app for the
# launcher, and then reported "no control" for five steps that were aimed at the home screen.
focus() { adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | sed 's/.*u0 //; s/}.*//'; }
# THE APP IS THE THING BEING MEASURED, SO IT IS PUT BACK BEFORE EACH BLOCK rather than assumed to
# have survived the last one. Waits for it to actually be in front, and says so either way.
ensure_app() {
  case "$(focus)" in com.alhayat.room/*) return 0 ;; esac
  say "APP: not in front ($(focus)), starting it again"
  adb shell am start -n "$ACT"
  i=0
  while [ "$i" -lt 10 ]; do
    case "$(focus)" in com.alhayat.room/*) say "APP: in front after ${i}s"; return 0 ;; esac
    i=$((i + 1)); sleep 1
  done
  say "APP: still not in front after 10s ($(focus)) - this block cannot run"
  return 0
}
# THE SYSTEM DIALOG IS THE ONE THING ON THAT SCREEN UIAUTOMATOR CAN READ. The 1.5.248 run shot its
# entry frame at 10:55 with "Allow الحياة to record audio?" on top of the page. So the dialogs are
# answered first, by their own words, before anything else is attempted.
handle_perm() {
  n=0
  while [ "$n" -lt 4 ]; do
    n=$((n + 1))
    if tap "WHILE USING THE APP"; then say "PERM: allowed (while using the app)"
    elif tap "أثناء استخدام التطبيق"; then say "PERM: allowed (أثناء استخدام التطبيق)"
    elif tap "ONLY THIS TIME"; then say "PERM: allowed (only this time)"
    elif tap "السماح"; then say "PERM: allowed (السماح)"
    elif tap "Allow"; then say "PERM: allowed (Allow)"
    else say "PERM: no permission dialog on screen (pass $n)"; break
    fi
    sleep 2
  done
}
# BACK ONLY CLOSES SOMETHING THAT IS OPEN. With the app in front and no dialog, back exits the app.
dismiss() {
  case "$(focus)" in
    com.alhayat.room/*) say "DISMISS: the app is in front, so back is not pressed" ;;
    "") say "DISMISS: no window to close" ;;
    *) say "DISMISS: closing $(focus)"; adb shell input keyevent 4; sleep 2 ;;
  esac
}
# WHAT IS ACTUALLY ON THE SCREEN. Every "no control" line below goes through this, because a step
# that reports "no mic control on the room screen" while the room is not on screen has made a claim
# about a screen it never saw. Run 51929977085 printed five of those while the launcher was in front
# and the entry screen's own words were in its dump.
LABELS=""
screen() {
  ui screen
  LABELS=$(grep -o 'text="[^"]\+"' ev/screen.xml 2>/dev/null | sed 's/text="//; s/"$//' | head -14 | tr '\n' '|')
  say "SCREEN: in front $(focus); packages in the dump: $(grep -o 'package="[^"]*"' ev/screen.xml 2>/dev/null | sed 's/package="//; s/"//' | sort -u | tr '\n' ' ')"
  say "SCREEN: it carries: ${LABELS:-nothing readable}"
}
# The entry screen's own words. If they are on the screen, the room was never reached, and a
# behaviour measured here is a behaviour measured on the wrong screen.
on_entry() { case "$LABELS" in *"نسيت الـ PIN"*|*"ادخل بسمك"*) return 0 ;; esac; return 1; }
# A CONTROL THAT IS NOT THERE IS COULD-NOT-RUN, AND IT NAMES THE SCREEN IT LOOKED AT.
no_control() { # $1 = the step, $2 = the label it wanted
  screen
  if on_entry; then
    say "$1: COULD-NOT-RUN - '$2' is not on this screen, and this screen is the ENTRY screen (it carries the entry screen's own words), so the room was never reached and nothing about $1 was measured"
  else
    say "$1: COULD-NOT-RUN - '$2' is not on the screen in front, so nothing about $1 was measured"
  fi
}

adb shell settings put secure user_setup_complete 1 >/dev/null 2>&1 || true
adb shell "su 0 setprop persist.sys.timezone Africa/Cairo" >/dev/null 2>&1 || true
adb shell am broadcast -a android.intent.action.TIMEZONE_CHANGED >/dev/null 2>&1 || true
adb install -r /tmp/apk/*.apk
adb shell pm grant com.alhayat.room android.permission.INTERNET || true
ACT=$(adb shell cmd package resolve-activity --brief com.alhayat.room 2>/dev/null | tail -1 | tr -d '\r')
adb shell am start -n "$ACT"
sleep 12
handle_perm
sleep 2
shot 0-entry
ui 0-entry
# COUNTED AS NODES THAT CARRY SOMETHING, NOT AS ATTRIBUTES THAT EXIST. The v5 line counted every
# text="..." including text="", so "5 text nodes" could be five empty ones - and on run 51929977085
# it was a dump taken before the page had painted. The package line is the other half: a dump of the
# launcher is not a dump of the app, and only saying which package it came from can tell them apart.
say "PROBE: nodes carrying text on the entry screen: $(grep -o 'text="[^"]\+"' ev/0-entry.xml 2>/dev/null | wc -l)"
say "PROBE: nodes carrying a content-desc: $(grep -o 'content-desc="[^"]\+"' ev/0-entry.xml 2>/dev/null | wc -l)"
say "PROBE: packages in that dump: $(grep -o 'package="[^"]*"' ev/0-entry.xml 2>/dev/null | sed 's/package="//; s/"//' | sort -u | tr '\n' ' ')"
adb shell dumpsys webviewupdate 2>/dev/null | head -6 | tee -a ev/REPORT.txt || say "PROBE: no webviewupdate service to ask"
# ---- THE INSTRUMENT PROVES ITSELF BEFORE IT JUDGES THE APP --------------------------------
# A harness that reports a state it did not measure is the defect this whole run is about, so the
# drive is pointed at a screen it cannot reach and has to say so, in the same words it uses on a
# bad day. Four checks, each one a thing this file now depends on. Run with self_check=true, the
# run ends here: nothing below is judged, and the job's exit code is the answer.
if [ "${BH_SELF_CHECK}" = "true" ]; then
  SC_FAILS=0
  # THE PAGE HAS TO BE UP BEFORE ANYTHING IS READ OFF IT, AND HOW LONG THAT TOOK IS ITSELF AN ANSWER.
  # Run 51937566434 read the app's own activity and got "carries: nothing readable" with zero boxes,
  # because it dumped on arrival - while run 51929977085's later dump of the same screen carried 12
  # strings. So the checks wait for the page, bounded, and the samples they took stay in the log
  # either way: one run now yields both the self-test and the arrival series.
  PAGE_T=0; PAGE_TRIES=0; PAGE_OK=0
  while [ "$PAGE_T" -lt 90 ]; do
    ui wait
    WT=$(grep -o 'text="[^"]\+"' ev/wait.xml 2>/dev/null | wc -l)
    WB=$(grep -o 'class="android.widget.EditText"' ev/wait.xml 2>/dev/null | wc -l)
    PAGE_TRIES=$((PAGE_TRIES + 1))
    say "PAGE: t=${PAGE_T}s text=$WT boxes=$WB in front $(focus)"
    if [ "$WT" -gt 0 ]; then PAGE_OK=1; break; fi
    sleep 2
    PAGE_T=$((PAGE_T + 2))
  done
  if [ "$PAGE_OK" = "1" ]; then
    say "SELFTEST: the page became readable after ${PAGE_T}s and $PAGE_TRIES dump(s), so the checks below had something to read"
  else
    say "SELFTEST: COULD-NOT-RUN - the page never became readable in ${PAGE_T}s ($PAGE_TRIES dumps) with the app's activity in front, so there was nothing on screen for the checks to read. This is not a failed check: it is the accessibility question answered the other way, and it needs saying in its own words."
    exit 3
  fi
  check() { # $1 = the text the log must carry, $2 = what it read, $3 = the name of the check
    case "$2" in
      *"$1"*) say "SELFTEST: $3 - PASS" ;;
      *) say "SELFTEST: $3 - FAIL, the log did not say '$1'"; SC_FAILS=$((SC_FAILS + 1)) ;;
    esac
  }
  # 1. A CONTROL THAT IS NOT ON THIS SCREEN IS COULD-NOT-RUN, AND IT NAMES THE SCREEN.
  SC_OUT=$(no_control "MIC" "شغّل المايك")
  check "COULD-NOT-RUN" "$SC_OUT" "a missing control is not a failure of the app"
  # The assertion is that the line names A screen, not one particular screen: with the page up it
  # says "this screen is the ENTRY screen", and with anything else in front it says the window it
  # found. Both are the log telling the reader where it was looking, which is the point.
  case "$SC_OUT" in
    *"this screen is the ENTRY screen"*|*"not on the screen in front"*)
      say "SELFTEST: a missing control names the screen it was on - PASS" ;;
    *)
      say "SELFTEST: a missing control names the screen it was on - FAIL, the line named no screen: $SC_OUT"
      SC_FAILS=$((SC_FAILS + 1)) ;;
  esac
  # 2. A LABEL THAT IS NOT ON SCREEN IS NOT PRESSED BY GUESSWORK.
  if tap "هذا-النص-ليس-على-الشاشة"; then SC_TAP=TAPPED; else SC_TAP=NOTFOUND; fi
  check "NOTFOUND" "$SC_TAP" "an unknown label is refused, not tapped at a coordinate"
  # 3. THE BOX FINDER IS PROVEN ON A FIXTURE, NOT ON WHATEVER THE APP HAPPENS TO BE SHOWING.
  # This check is about the instrument: does edit-field.py find an input by its class? A live screen
  # can carry no boxes for a reason that is not the tool's fault - that is exactly what happened in
  # run 51937566434 - and a check that fails for the app's state is not testing the tool. The live
  # count is printed beside it so the reader sees both numbers and neither is hidden.
  printf '%s' '<hierarchy rotation="0"><node class="android.webkit.WebView" package="com.alhayat.room"><node class="android.widget.EditText" text="" bounds="[80,700][640,780]"/><node class="android.widget.EditText" text="PIN" bounds="[80,820][640,890]"/></node></hierarchy>' > ev/fixture-entry.xml
  SC_XY=$(python3 tools/android/edit-field.py ev/fixture-entry.xml 2 2>>ev/REPORT.txt || echo NONE)
  LIVE_B=$(grep -o 'class="android.widget.EditText"' ev/wait.xml 2>/dev/null | wc -l)
  if [ "$SC_XY" != "NONE" ]; then
    say "SELFTEST: an editable box is found by its class, not by a label - PASS (box 2 of a fixture at $SC_XY; the live screen carried $LIVE_B box(es))"
  else
    say "SELFTEST: an editable box is found by its class, not by a label - FAIL, the finder returned nothing for a fixture that holds two boxes"
    SC_FAILS=$((SC_FAILS + 1))
  fi
  # 4. THE DRIVE POINTED AT A SCREEN IT CANNOT REACH. Home takes the app away, and the harness has
  #    to name the launcher rather than call the app empty. This is the check the rest depend on.
  adb shell input keyevent KEYCODE_HOME
  sleep 3
  SC_HOME=$(no_control "MIC" "شغّل المايك")
  check "not on the screen in front" "$SC_HOME" "a control missing from another app's screen is not blamed on this app"
  case "$SC_HOME" in
    *launcher*|*Launcher*) say "SELFTEST: the screen it was pointed at was named - PASS" ;;
    *) say "SELFTEST: the screen it was pointed at was NOT named - FAIL"; SC_FAILS=$((SC_FAILS + 1)) ;;
  esac
  ensure_app
  if [ "$SC_FAILS" -eq 0 ]; then
    say "SELFTEST: PASS - the drive reports a miss as a miss, names the screen it was on, and does not press what it cannot find. Nothing below was judged."
    exit 0
  fi
  say "SELFTEST: FAIL - $SC_FAILS check(s) did not hold; the six verdicts this file would produce are not trustworthy until they do."
  exit 1
fi
# THE ENTRY. The 1.5.248 drive looked for "field:name", "field:pin" and "ادخل الغرفة" - labels
# this page has never carried - so its first tap failed, the text went wherever the focus already
# was, and every step after it was aimed at an entry screen nobody had entered. Then the 1.5.251
# drive looked for "اكتب اسمك", which that page had stopped saying.
# THE BOXES ARE FOUND BY WHAT THEY ARE, NOT BY WHAT THEY SAY. 1.5.251's entry screen names its PIN
# box only by a placeholder ("ادخل بسمك والـ PIN") and its name box by nothing at all, so a text
# search finds the sentence and a coordinate survives only until the layout moves. uiautomator
# exposes the page's inputs as EditText nodes, so they are taken in order: box 1 the name, box 2
# the PIN.
enter_field() { # $1 = the 1-based editable box on screen, $2 = the text to type
  ui entry
  xy=$(python3 tools/android/edit-field.py ev/entry.xml "$1" 2>>ev/REPORT.txt) || {
    say "ENTRY: no editable box $1 on the entry screen; it carries: $(grep -o 'text="[^"]\+"' ev/entry.xml 2>/dev/null | sed 's/text="//; s/"$//' | head -8 | tr '\n' '|')"
    return 0
  }
  say "ENTRY: box $1 at $xy"
  adb shell input tap ${xy% *} ${xy#* }
  sleep 1
  adb shell input text "$2"
  sleep 1
  adb shell input keyevent 111
  sleep 1
}
enter_field 1 "${BH_ACCOUNT_NAME}"
enter_field 2 "${BH_ACCOUNT_PIN}"
# The button says "ادخل" and the hint above it says "ادخل بسمك والـ PIN"; tap-text tries an exact
# label first, so this presses the button and not the sentence.
if tap "ادخل"; then say "ENTRY: pressed ادخل"
else
  screen
  say "ENTRY: ادخل is not on this screen; it carries: ${LABELS:-nothing readable}"
fi
sleep 12
handle_perm
shot 1-room
ui 1-room
say "PROBE: nodes carrying text after entry: $(grep -o 'text="[^"]\+"' ev/1-room.xml 2>/dev/null | wc -l)"
say "PROBE: packages in that dump: $(grep -o 'package="[^"]*"' ev/1-room.xml 2>/dev/null | sed 's/package="//; s/"//' | sort -u | tr '\n' ' ')"
say "PROBE: what is in front after entry: $(focus)"
ensure_app
# DID THE ENTRY LAND? Read from the screen, not from the tap having returned 0.
ui after-entry
LABELS=$(grep -o 'text="[^"]\+"' ev/after-entry.xml 2>/dev/null | sed 's/text="//; s/"$//' | head -14 | tr '\n' '|')
if on_entry; then
  ENTERED=0
  say "ENTRY: still on the entry screen after pressing ادخل - the room was NOT reached. Every behaviour below is measured on this screen unless a step says otherwise, and each step that cannot find its control answers COULD-NOT-RUN with the screen it was actually on."
else
  ENTERED=1
  say "ENTRY: the entry screen's own words are gone, so the room is what is in front"
fi
# THE MIC. Four questions: does the prompt appear, does it record, does the other side hear it, does it
# survive leaving and rejoining. The first is asked here; "does the other side hear it" needs a second
# client and this lane has one device, so that line is reported NOT MEASURED, never as working.
timeout 30 adb logcat -c || true
tap "شغّل المايك" || tap "Turn on the mic" || no_control "MIC" "شغّل المايك"
sleep 4
shot 2-mic-after-tap
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus|GrantPermissions" | tee -a ev/REPORT.txt
timeout 20 adb logcat -d > ev/mic-logcat.txt || true
grep -iE "getUserMedia|AudioRecord|Permission|WebRTC|MediaStream" ev/mic-logcat.txt | tail -20 | tee -a ev/REPORT.txt || true
tap "السماح" || tap "Allow" || say "MIC: no permission dialog appeared to allow"
sleep 3
shot 3-mic-after-allow
ensure_app
# THE SCREEN. This build records instead of pretending to share: the wrapper has its own
# MediaProjection service, so the control reads "سجّل الشاشة" and Android asks its own consent
# question. The verdict is a playable MP4 of non-zero length in Movies/Al-Hayat, read from the
# device - not from the app's word for it.
timeout 30 adb logcat -c || true
tap "سجّل الشاشة" || tap "Record the screen" || tap "شارك شاشتك" || tap "Share your screen" || no_control "RECORD" "سجّل الشاشة"
sleep 3
shot 4-record-consent
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus|MediaProjection|GrantPermissions" | tee -a ev/REPORT.txt
# Android's own consent sheet. Its button says "Start now" on the AOSP image this lane boots.
tap "Start now" || tap "ابدأ الآن" || tap "Start recording" || tap "بدء التسجيل" || no_control "RECORD consent" "Start now"
sleep 2
# the notification Android requires, and the permission for it on 13 and newer
tap "Allow" || tap "السماح" || say "RECORD: no notification permission dialog (already granted, or not asked)"
sleep 10
shot 5-recording
adb shell dumpsys notification --noredact 2>/dev/null | grep -iE "capture|الحياة|alhayat" | head -6 | tee -a ev/REPORT.txt || true
timeout 20 adb logcat -d > ev/record-logcat.txt || true
grep -iE "MediaProjection|ScreenRecord|MediaRecorder|VirtualDisplay|record" ev/record-logcat.txt | tail -20 | tee -a ev/REPORT.txt || true
tap "وقّف التسجيل" || tap "Stop recording" || no_control "RECORD stop" "وقّف التسجيل"
sleep 8
shot 6-record-stopped
# WHERE IT WENT. A recording he cannot find is the same as no recording.
adb shell ls -l /sdcard/Movies/Al-Hayat 2>/dev/null | tee -a ev/REPORT.txt || say "RECORD: no Movies/Al-Hayat folder on the device"
adb shell "head -c 12 /sdcard/Movies/Al-Hayat/*.mp4 | od -c" 2>/dev/null | tee -a ev/REPORT.txt || say "RECORD: no mp4 in Movies/Al-Hayat to read"
# the plain query, because --projection printed adb's usage text on this image rather than a row
adb shell content query --uri content://media/external/video/media 2>/dev/null | tail -3 | cut -c1-300 | tee -a ev/REPORT.txt || say "RECORD: the media store lists no video"
timeout 20 adb logcat -d > ev/record-stop-logcat.txt || true
grep -iE "ScreenRecord|saved|failed|denied" ev/record-stop-logcat.txt | tail -10 | tee -a ev/REPORT.txt || true
ensure_app
# THE CODE SECTION: files and folders.
tap "الكود" || tap "Code" || no_control "CODE" "الكود"
sleep 12
shot 5-code
ui 5-code
say "FILES: the list before anything is created:"
grep -o 'text="[^"]*"' ev/5-code.xml | sort -u | head -30 | tee -a ev/REPORT.txt || true
tap "+ ملف" || tap "+ File" || no_control "FILES create-file" "+ ملف"
sleep 2
adb shell input text "testfile"
sleep 1
shot 6-file-named
tap "إنشاء" || tap "Create" || no_control "FILES create confirm" "إنشاء"
sleep 3
shot 7-file-created
ui 7-file-created
grep -o 'text="testfile[^"]*"' ev/7-file-created.xml | head -5 | tee -a ev/REPORT.txt || say "FILES: testfile is not in the list after creating it"
tap "+ مجلد" || tap "+ Folder" || no_control "FILES create-folder" "+ مجلد"
sleep 2
adb shell input text "testfolder"
sleep 1
tap "إنشاء" || tap "Create" || no_control "FILES create confirm for the folder" "إنشاء"
sleep 3
shot 8-folder-created
ui 8-folder-created
grep -o 'text="testfolder[^"]*"' ev/8-folder-created.xml | head -5 | tee -a ev/REPORT.txt || say "FILES: testfolder is not in the list after creating it"
tap "testfile" || no_control "FILES open the new file" "testfile"
sleep 3
shot 9-file-opened
# RENAME: workspace.js has create, open and delete and nothing that renames, so this line is the
# measurement, not a failure of the drive.
say "RENAME: no rename control exists in the code section - nothing to press"
tap "×" || no_control "FILES delete" "×"
sleep 3
shot 10-after-delete
ui 10-after-delete
say "FILES: occurrences of testfile after the delete:"
grep -c 'text="testfile' ev/10-after-delete.xml | tee -a ev/REPORT.txt || true
ensure_app
# PHOTOS AND CAMERA: THE PICKER ITSELF IS THE MEASUREMENT. Until 2026-12-25 the wrapper had no
# onShowFileChooser, so every <input type="file"> in the page was dropped without a word: a tap, and
# nothing at all happened. So the verdict here is "did Android's own picker, or the camera, come to
# the front", read from mCurrentFocus - not "did a photograph arrive in a message", because this
# emulator holds no photographs and a lane that asks for one measures its own image, not the app.
tap "الشات" || no_control "CHAT" "الشات"
sleep 6
shot 7-chat
ui 7-chat
timeout 20 adb logcat -c || true
tap "صورة" || no_control "PHOTO" "صورة"
sleep 4
shot 8-photo-after-tap
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | tee -a ev/REPORT.txt
timeout 20 adb logcat -d > ev/photo-logcat.txt || true
grep -iE "onShowFileChooser|ACTION_OPEN_DOCUMENT|DocumentsUI|FileChooser|START u0" ev/photo-logcat.txt | tail -10 | tee -a ev/REPORT.txt || true
dismiss
timeout 20 adb logcat -c || true
tap "كاميرا" || no_control "CAMERA" "كاميرا"
sleep 4
shot 9-camera-after-tap
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus|GrantPermissions" | tee -a ev/REPORT.txt
tap "السماح" || tap "Allow" || say "CAMERA: no permission dialog (already granted, or never asked)"
sleep 5
shot 10-camera-after-allow
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | tee -a ev/REPORT.txt
timeout 20 adb logcat -d > ev/camera-logcat.txt || true
grep -iE "ACTION_IMAGE_CAPTURE|MediaStore|Permission|camera" ev/camera-logcat.txt | tail -10 | tee -a ev/REPORT.txt || true
dismiss
timeout 20 adb logcat -c || true
tap "ملف" || no_control "FILE" "ملف"
sleep 4
shot 11-file-after-tap
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | tee -a ev/REPORT.txt
timeout 20 adb logcat -d > ev/file-logcat.txt || true
grep -iE "onShowFileChooser|ACTION_OPEN_DOCUMENT|DocumentsUI|FileChooser|START u0" ev/file-logcat.txt | tail -10 | tee -a ev/REPORT.txt || true
dismiss
adb shell am force-stop com.alhayat.room
sleep 2
adb shell am start -n "$ACT"
sleep 10
tap "الكود" || tap "Code" || no_control "CODE after the restart" "الكود"
sleep 10
shot 11-after-restart
ui 11-after-restart
say "FILES after a restart - what the list holds:"
grep -o 'text="[^"]*"' ev/11-after-restart.xml | sort -u | head -30 | tee -a ev/REPORT.txt || true
ensure_app
# THE PROFILE PICTURE. His own ask on 2026-12-25 10:54: «يدخلني اختار صورة للملف الشخصي». Its photos
# route is the same <input type="file"> and so the same chooser; its camera route is getUserMedia,
# which is the WebView permission grant and a different mechanism from the camera intent. This block
# relaunches first so it does not depend on where the last one stopped.
adb shell am force-stop com.alhayat.room
sleep 2
adb shell am start -n "$ACT"
sleep 12
tap "صورتك" || no_control "PICTURE" "صورتك"
sleep 4
shot 12-picture-card
ui 12-picture-card
timeout 20 adb logcat -c || true
tap "من صوري" || no_control "PICTURE from-my-photos" "من صوري"
sleep 4
shot 13-picture-photos-after-tap
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | tee -a ev/REPORT.txt
timeout 20 adb logcat -d > ev/picture-photos-logcat.txt || true
grep -iE "onShowFileChooser|ACTION_OPEN_DOCUMENT|DocumentsUI|FileChooser|START u0" ev/picture-photos-logcat.txt | tail -10 | tee -a ev/REPORT.txt || true
dismiss
timeout 20 adb logcat -c || true
tap "الكاميرا" || no_control "PICTURE camera" "الكاميرا"
sleep 4
shot 14-picture-camera-after-tap
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus|GrantPermissions" | tee -a ev/REPORT.txt
tap "السماح" || tap "Allow" || say "PICTURE CAMERA: no permission dialog"
sleep 5
shot 15-picture-camera-after-allow
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | tee -a ev/REPORT.txt
timeout 20 adb logcat -d > ev/picture-camera-logcat.txt || true
grep -iE "getUserMedia|Camera|Permission|MediaStream" ev/picture-camera-logcat.txt | tail -10 | tee -a ev/REPORT.txt || true
dismiss
timeout 60 adb logcat -d > ev/logcat.txt || true
# THE SIX, ON ONE LINE EACH, AT THE END. A log whose verdicts are scattered through it is a log the
# reader has to assemble. ENTERED decides whether any of them is about the room at all, so it comes
# first; each behaviour's own line above names the screen it was measured on.
say "VERDICTS: entered the room: $ENTERED (1 = the entry screen's own words were gone after pressing ادخل)"
say "VERDICTS: files, folders, photos, camera, microphone and screen recording are each answered on the lines above; where a behaviour has no measured line, it is COULD-NOT-RUN with the screen it was on"
ls -l ev

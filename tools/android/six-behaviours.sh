#!/usr/bin/env bash
# The six behaviours this gate asserts, moved out of .github/workflows/alhayat-room-six-behaviours.yml
# on 2026-12-27. The inline form reached 21,941 characters in one expression value, over GitHub's
# 21,000 cap, and it had already cost a red that reached nobody: the hygiene run at 23:24Z failed on the
# cap itself, in a workflow whose red receipt did not wait for that job. A script in a file can be run by
# hand, read in a diff, and tested without a runner - tools/android/six-behaviours-selftest.sh does that.
#
# Run: bash tools/android/six-behaviours.sh          (on a booted emulator, from the job's workspace)
#      bash tools/android/six-behaviours-selftest.sh (anywhere, no device)
set -e
# EVERY TOOL THIS SCRIPT READS A NUMBER OR A VERDICT OUT OF IS PROVED PRESENT FIRST. The repository's own
# tool-absence check named this file five times the moment it moved out of the workflow: each of those reads was
# already swallowing its failure with `|| true` or `2>/dev/null`, so a missing adb looked like an empty list and an
# empty list looks like a behaviour that left nothing behind. That is the same defect as a gate that cannot read.
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: adb is not on this machine, so no behaviour below could be measured"; exit 3; }
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: python3 is not on this machine, so the taps could not be aimed"; exit 3; }
mkdir -p out
# THE NUMBERS, IN ONE PLACE, FROM tools/android/coords.md AT 360x800. Device pixels, dpr 2.
FILES_TOGGLE="138,988"
NEW_FILE="360,474"
NEW_FOLDER="360,550"
FILE_ROW="360,726"
MIC="206,844"
SHARE_SCREEN="516,844"
STOP="516,998"
CAMERA_IN_CARD="504,458"
TAKE_SHOT="510,1130"
CANCEL_SHOT="212,1130"
tap() { adb shell input tap ${1%,*} ${1#*,}; sleep "${2:-2}"; }
shot() { adb exec-out screencap -p > "out/$1.png"; echo "frame: out/$1.png"; }

# WHAT WAS ON THE SCREEN WHEN THE THING WAS NOT. Run 10 (52033610039) refused the first tap with "'اكتب اسمك' is not
# on screen after 20s" and its artifact held four files, none of them a picture of what was on the screen at that
# moment: the only evidence was a list of launcher labels inside a sentence. A refusal about the screen now leaves the
# screen, the window that had focus and the activity that was resumed, in out/, under a name that says which refusal
# wrote it. Nothing here judges the app; it records what the instrument could see.
whats_on_screen() {
  _tag="${1:-unlabelled}"
  adb exec-out screencap -p > "out/9-what-was-on-screen-$_tag.png" 2>/dev/null
  {
    echo "--- what was on the screen when '$2' was not, $(date -u +%Y-%m-%dT%H:%M:%SZ) ---"
    echo "frame: out/9-what-was-on-screen-$_tag.png"
    adb shell dumpsys window 2>/dev/null | grep -E 'mCurrentFocus|mFocusedApp' | head -4
    adb shell dumpsys activity activities 2>/dev/null | grep -E 'ResumedActivity|topResumedActivity' | head -4
    adb shell pidof com.alhayat.room 2>/dev/null | sed 's/^/app pid: /'
    adb shell dumpsys activity processes 2>/dev/null | grep -iE 'ProcessRecord.*alhayat' | head -2
  } > "out/9-what-was-on-screen-$_tag.txt" 2>&1
  cat "out/9-what-was-on-screen-$_tag.txt"
}
# WHAT A BEHAVIOUR LEFT ON DISK, READ WHERE IT LIVES. A screen recording goes to Movies/Al-Hayat/*.mp4,
# which is external and adb can stat it; a camera photo lands in a real directory too. Only the code
# section's workspace is private, and that is localStorage, so there is nothing there to read.
DIRS="/sdcard/Movies/Al-Hayat /sdcard/Movies /sdcard/DCIM/Camera /sdcard/DCIM /sdcard/Pictures /sdcard/Android/data/com.alhayat.room/files"
left_after() {
  {
    echo "--- what is on disk after: $1 ---"
    for d in $DIRS; do
      adb shell "ls -l $d 2>/dev/null" | sed "s|^|$d: |" || true
    done
    NEWEST=$(adb shell "ls -t /sdcard/Movies/Al-Hayat/*.mp4 /sdcard/DCIM/Camera/*.jpg 2>/dev/null | head -1" | tr -d '\r')
    if [ -n "$NEWEST" ]; then
      echo "newest recording or photo: $NEWEST"
      echo "size: $(adb shell "stat -c %s '$NEWEST' 2>/dev/null || wc -c < '$NEWEST'" | tr -d '\r')"
      echo "first 32 bytes: $(adb shell "od -An -tx1 -N32 '$NEWEST' 2>/dev/null" | tr -d '\n')"
    else
      echo "no recording or photo on disk in the directories above"
    fi
  } | tee "out/$1-left.txt"
}

{ echo "wm size: $(adb shell wm size | tr -d '\r')"
  echo "wm density: $(adb shell wm density | tr -d '\r')"
} | tee out/0-device-pixels.txt

adb shell settings put secure user_setup_complete 1 >/dev/null 2>&1 || true
adb shell pm disable-user --user 0 com.google.android.apps.photos >/dev/null 2>&1 || true
adb shell "su 0 setprop persist.sys.timezone Africa/Cairo" >/dev/null 2>&1 \
  || adb shell setprop persist.sys.timezone Africa/Cairo >/dev/null 2>&1 || true
for i in 1 2 3; do
  python3 tools/android/tap-text.py "NEXT" --timeout 6 >/dev/null 2>&1 || true
  sleep 1
done
adb install -r /tmp/apk/*.apk
# A PERMISSION DIALOG HAS NO PAGE BOX, so every permission the app asks for at first launch is granted
# before the first start. Two runs died on exactly this: the microphone dialog, then the camera one.
for perm in RECORD_AUDIO CAMERA READ_EXTERNAL_STORAGE READ_MEDIA_IMAGES POST_NOTIFICATIONS; do
  adb shell pm grant com.alhayat.room "android.permission.$perm" >/dev/null 2>&1 \
    || echo "note: could not grant $perm (not declared, or not grantable on this image)"
done
ACT=$(adb shell cmd package resolve-activity --brief com.alhayat.room 2>/dev/null | tail -1 | tr -d '\r')
[ -n "$ACT" ] || { echo "COULD-NOT-RUN: no launchable activity for com.alhayat.room"; exit 3; }
adb shell am start -n "$ACT"
sleep 8
ensure_app() {
  F=$(adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1)
  case "$F" in
    *com.alhayat.room*) echo "in front: the app" ;;
    *) echo "NOT IN FRONT: ${F:-nothing} - relaunching"; adb shell am start -n "$ACT" >/dev/null 2>&1; sleep 3 ;;
  esac
}
ensure_app
shot 1-entry-form

# SIGN IN WITH A THROWAWAY ACCOUNT. The fields are found by the page's own hooks, which is the one place a
# label is still the right instrument: a text field has no coordinate in the table and its label is fixed.
# THE DOOR IS TAPPED, NOT LOOKED UP. The sign-in is local: a name of two or more characters and a PIN of
# four to eight digits make the account on the device and go straight to the room, with no server call in
# the path. Four runs failed here for one reason - text was typed into a field that had no focus,
# because nothing has focus until the field itself is tapped - so the fields are tapped by their measured
# boxes and the tree is not consulted at all. Device pixels, 360x800, dpr 2.
# NO TAP COORDINATES FOR THE FORM ANY MORE. The boxes this block used were right when they were written
# and went stale when the notice card appeared above the field: on run 52016302130 the tap for the name
# field landed 258 px above it, inside the card, the text went nowhere, and every behaviour after it was
# photographed on the entry screen - which the run called green. A WebView's inputs arrive in the
# accessibility tree as EditText nodes in page order, carrying their value, so field 0 is the name and
# field 1 is the PIN, wherever the layout has moved them.
# THE PAGE DRAWS ITS OWN FIELDS, so uiautomator sees no EditText: run 52023435320 said "the screen
# exposes 0 edit field(s) and field 0 was asked for" on an entry screen that was plainly there. So the
# field is tapped by the placeholder a person reads, and the value is proved by finding the typed text in
# the tree - the two things a person could check by looking.
field_tap() { python3 tools/android/tap-text.py "$1"; }
field_has() { python3 tools/android/tap-text.py --has "$1" --timeout 10; }
# the door's own retry, which only exists when the course did not arrive (measured 360x800, failed state)
RETRY_BOX="522,570"
ime_dialog() {
  for label in "DON'T ALLOW" "ALLOW" "Allow" "OK" "السماح" "WHILE USING THE APP"; do
    if python3 tools/android/tap-text.py "$label" --timeout 3 >/dev/null 2>&1; then
      echo "dismissed a keyboard or system dialog by pressing \"$label\""; sleep 1; return 0
    fi
  done
  return 0
}

# THE DOOR IS READ BEFORE IT IS TOUCHED, AND IT IS GIVEN TIME. Run 6 tapped the name field at its
# ready-state coordinate while the door was in its failed state: the notice card was up, the form sat
# 125 CSS px lower, every tap landed on the card and the typed name went nowhere.
#
# WHAT THIS WAITS FOR AND HOW LONG: the app's own `AlHayatContent: state=ready` line, for up to 120
# seconds, polled every 3 seconds. `slow` means the course has not arrived YET and is not a failure, so it
# keeps waiting. `failed` is the page saying it tried and could not, so the retry the card offers is
# pressed once, and the wait starts again from that point. Nothing is pressed while the door is merely
# slow. The first version of this check read the log once, eight seconds after launch, and stopped - which
# would have failed a working app that took twenty-five seconds, as the content job shows it can.
DOOR_WAIT="${DOOR_WAIT:-120}"

# The file is an argument so the self-test can point this at a planted log without a device. The precedence is
# deliberate and asserted there: the course arriving wins over a stale failed line, because a page that loaded its
# course and then logged a failed fetch for something else is a door that is open.
door_state() {
  local f="${1:-out/logcat-door.txt}"
  if grep -q "AlHayatContent: loaded subjects=" "$f" 2>/dev/null; then echo "ready"; return 0; fi
  if grep -q "AlHayatContent: state=failed" "$f" 2>/dev/null; then echo "failed"; return 0; fi
  if grep -q "AlHayatContent: state=slow" "$f" 2>/dev/null; then echo "slow"; return 0; fi
  echo "unknown"; return 0
}
door_log() { timeout 60 adb logcat -d > out/logcat-door.txt 2>/dev/null || true; }
WAITED=0
RETRIED=0
# THE RETRY IS PRESSED THE MOMENT THE PAGE SAYS FAILED, not on the next poll: a deadline that lands
# between the two would otherwise stop the run on a door it could still have recovered.
door_maybe_retry() {
  if [ "$1" = "failed" ] && [ "$RETRIED" = "0" ]; then
    echo "the door says failed: the course did not arrive. Pressing the retry the card offers, once."
    RETRIED=1
    tap "$RETRY_BOX" 3
    ensure_app
  fi
  return 0
}
door_log
DOOR="$(door_state)"
door_maybe_retry "$DOOR"
while [ "$DOOR" != "ready" ] && [ "$WAITED" -lt "$DOOR_WAIT" ]; do
  sleep 3
  WAITED=$((WAITED + 3))
  door_log
  DOOR="$(door_state)"
  echo "door after ${WAITED}s: $DOOR"
  door_maybe_retry "$DOOR"
done
echo "DOOR: $DOOR after ${WAITED}s, retried=$RETRIED" | tee out/1d-door-state.txt
if [ "$DOOR" != "ready" ]; then
  grep -E "AlHayatContent" out/logcat-door.txt | tail -8 | tee -a out/1d-door-state.txt || true
  echo "COULD-NOT-RUN: the door was still '$DOOR' after ${DOOR_WAIT}s, so no behaviour could be reached. The lines above are what the page said about the course."
  exit 3
fi
# THE ACCOUNT COMES FROM THE ENVIRONMENT, NOT FROM A WORKFLOW EXPRESSION. GitHub expands ${{ }} inside the workflow
# file and nowhere else, so the line that used to read the inputs here was, in a shell script, a bad substitution -
# run 52033085876 died on it at line 168 after the door had already been proved ready. The workflow passes both as env;
# an empty one is a refusal, because a run that signs in as nobody measures nothing.
NAME="${ACCOUNT_NAME:-}"
PIN="${ACCOUNT_PIN:-}"
if [ -z "$NAME" ] || [ -z "$PIN" ]; then
  echo "COULD-NOT-RUN: ACCOUNT_NAME and ACCOUNT_PIN must be passed to this script (the workflow passes them as env); nothing was typed and nothing below is a verdict about the app"
  exit 3
fi
# THE ENTRY IS MEASURED IN PIXELS AND IN THE APP'S OWN LOG, NOT IN THE ACCESSIBILITY TREE.
# Run 52036902317 spent twenty seconds dumping and every dump came from package com.android.launcher3 while the app
# was the focused, resumed activity with its pid alive and the entry form on the screen. A read-back that needs that
# tree cannot run on this panel, so it stops being a dependency: the boxes and taps below are measured off the frame
# itself (720x1600) - name 562..663, PIN 687..788, door 816..896 - and tools/android/coords.md's entry rows, which
# sit 30 px above the fields' top edges here, are not used at all.
NAME_BOX="20,562,700,663"; NAME_TAP="360,612"
PIN_BOX="20,687,700,788";  PIN_TAP="360,737"
DOOR_TAP="360,856"

whats_on_screen before-entry "nothing - this is the state before the first tap"

# entry_field <what> <box> <tap> <value>: tap the box, type, put the layout back with ESCAPE, and require the box's
# own pixels to have changed. A tap that missed leaves the box identical, and that is COULD-NOT-RUN - the harness
# could not do its part - never a verdict about the app.
entry_field() {
  _what="$1"; _box="$2"; _tap="$3"; _val="$4"
  adb exec-out screencap > "out/1b-$_what-before.raw"
  tap "$_tap" 2
  adb shell input text "$_val"
  sleep 2
  adb shell input keyevent 111
  sleep 2
  adb exec-out screencap > "out/1c-$_what-after.raw"
  if python3 tools/android/ink.py diff --box "$_box" --min 100 "out/1b-$_what-before.raw" "out/1c-$_what-after.raw"; then
    echo "the $_what box changed after the tap and the typing: what was typed is in the field"
  else
    echo "COULD-NOT-RUN: the $_what box is unchanged after tapping it and typing, so nothing was typed into the field and nothing below this line is a verdict about the app"
    exit 3
  fi
}

entry_field name "$NAME_BOX" "$NAME_TAP" "$NAME"
entry_field pin  "$PIN_BOX"  "$PIN_TAP"  "$PIN"
ime_dialog
shot 1a-entry-filled

# THE DOOR IS PRESSED AT THE FRAME'S OWN NUMBER, and the proof that it opened is the app's own paint line: the page
# logs "console paint route=<x>" every time it paints, so the room painting is the app saying it is in the room.
ROOM_PAINTS_BEFORE=$(adb logcat -d 2>/dev/null | grep -c 'console paint route=room' || true)
tap "$DOOR_TAP" 8
ensure_app
ime_dialog
ROOM_PAINTS_AFTER=$(adb logcat -d 2>/dev/null | grep -c 'console paint route=room' || true)
{
  echo "--- did the door open? the app's own paint lines ---"
  echo "route=room paints before the press: ${ROOM_PAINTS_BEFORE:-0}"
  echo "route=room paints after the press:  ${ROOM_PAINTS_AFTER:-0}"
} | tee out/1c-entry-fields.txt
if [ "${ROOM_PAINTS_AFTER:-0}" -gt "${ROOM_PAINTS_BEFORE:-0}" ]; then
  echo "the door opened: the app painted route=room after the press"
else
  echo "COULD-NOT-RUN: the app painted route=room ${ROOM_PAINTS_AFTER:-0} time(s) after the door and ${ROOM_PAINTS_BEFORE:-0} before it, so the room was never entered and nothing below this line is a verdict about the app"
  exit 3
fi
shot 1a-after-enter

# ---------------------------------------------------------------- the destination bar, before anything else
# Main's question, 27 Dec 03:46: both frames of the room show the bar's band flat dark, and the bar is seven
# destinations at 64 CSS px pinned to the bottom - so on a 1598-pixel frame at dpr 2 it belongs in roughly
# y 1336..1476. Two facts settle it, and neither needs the accessibility tree: whether anything is DRAWN in that band
# (pixels against the band's own colour), and whether a tap at the band's centre CHANGES THE ROUTE (the app's own
# paint line). If nothing is drawn and nothing answers, the room has no way to reach الكود on this build, and that is
# a fact about the app - every behaviour below would be measured from the room, so nothing below is run.
NAV_BAND="12,1336,708,1476"
NAV_TAP="360,1400"
adb exec-out screencap > out/2a-nav-band.raw
if python3 tools/android/ink.py band --box "$NAV_BAND" --min 200 out/2a-nav-band.raw; then
  echo "the destination bar's band has ink in it: something is drawn where the bar belongs"
else
  echo "the destination bar's band is flat: nothing is drawn where the bar belongs"
fi
ROUTE_BEFORE_NAV=$(adb logcat -d 2>/dev/null | grep -o 'console paint route=[a-z]*' | tail -1)
tap "$NAV_TAP" 4
ensure_app
shot 2b-after-nav-probe
adb exec-out screencap > out/2d-after-nav.raw
ROUTE_AFTER_NAV=$(adb logcat -d 2>/dev/null | grep -o 'console paint route=[a-z]*' | tail -1)
{
  echo "--- the destination bar: drawn? answered? ---"
  echo "the app's last paint before the tap: ${ROUTE_BEFORE_NAV:-<none>}"
  echo "the app's last paint after the tap:  ${ROUTE_AFTER_NAV:-<none>}"
} | tee out/2c-nav-probe.txt
# THE BAR IS AN INFORMATIONAL LINE, NOT A PASS CONDITION. Main's ruling, 27 Dec 04:21: the bar's own defect is tracked
# on its own, and the six behaviours must not wait behind it. A tap that opened a sheet or a modal without changing the
# route would also read as a deaf bar, so the answer is taken from the screen as well as from the paint log: the frame
# before and the frame after are compared over the content area, and a change of more than 5000 pixels is the screen
# answering even when no route line moved.
if [ "${ROUTE_BEFORE_NAV:-none}" = "${ROUTE_AFTER_NAV:-none}" ]; then
  if python3 tools/android/ink.py diff --box 0,120,718,1320 --min 5000 out/2a-nav-band.raw out/2d-after-nav.raw >/dev/null 2>&1; then
    echo "note: the bar's tap changed no route but did change the screen - it opened something without navigating"
  else
    echo "note: the bar did not answer a tap at its own centre (no route change, and the screen did not change either) - this line cannot fail the run"
  fi
else
  echo "note: the bar answered: the app painted ${ROUTE_AFTER_NAV#console paint } after a tap at $NAV_TAP"
fi
# THE ENTRY SCREEN IS GONE WHEN THE APP SAYS IT PAINTED THE ROOM, which is the check above; there is no second
# read of the same fact here, and nothing below depends on the accessibility tree to know where it is.
python3 tools/android/tap-text.py "ادخل الغرفة" || python3 tools/android/tap-text.py "Enter the room" || echo "note: no enter-the-room control"
sleep 8
ensure_app
python3 tools/android/tap-text.py "افتح الغرفة" || python3 tools/android/tap-text.py "Open the room" || echo "note: no open-the-room control"
sleep 6
ensure_app
ime_dialog
shot 2-room

# WHAT THE PHONE HELD BEFORE ANY BEHAVIOUR. A behaviour is proved by a file that was not here before, so
# the list is taken once, here, and compared at the end: a name in the after list and not in this one is a
# file the tap wrote. Nothing below presses BACK - BACK leaves a WebView and the gate then measures the
# launcher - so a keyboard or a system dialog is dismissed by its own word.
FILES_BEFORE="$(adb shell 'ls /sdcard/Movies/Al-Hayat /sdcard/DCIM/Camera 2>/dev/null' | tr -d '\r')"
echo "$FILES_BEFORE" | tee out/0-files-before.txt

# ---------------------------------------------------------------- behaviour 1 and 2: a file, a folder
# The code screen is a nav control, and its box is in the table: الكود at 472,1506.
tap "472,1506" 6
ensure_app
tap "$FILES_TOGGLE" 3
shot 3-code-files
tap "$NEW_FILE" 2
adb shell input text "share-notes.txt"
sleep 1
python3 tools/android/tap-text.py "إنشاء" || python3 tools/android/tap-text.py "Create" || echo "note: no create control"
sleep 3
ensure_app
shot 4-file-created
tap "$NEW_FOLDER" 2
adb shell input text "notes"
sleep 1
python3 tools/android/tap-text.py "إنشاء" || python3 tools/android/tap-text.py "Create" || echo "note: no create control"
sleep 3
ensure_app
shot 5-folder-created
# WHAT IT LEFT BEHIND, AND WHERE IT IS. The code section's workspace is the page's own localStorage, so
# there is no file on disk to stat and this says exactly that rather than implying a look it could not
# take. A release build is not debuggable either, so /data/data is not readable at all - which is not the
# same finding and is not reported as one.
{ echo "the code section's workspace is the page's localStorage: there is no file on disk for a created"
  echo "file or folder to be measured against. The evidence for these two is the frame and the workspace"
  echo "list the page itself draws, not a byte count."
} | tee out/6-where-the-workspace-lives.txt
left_after code-section

# ---------------------------------------------------------------- behaviours 3 and 4: camera preview, a photo
tap "648,1506" 4
ensure_app
# ON A FIRST RUN THE ROOM DRAWS THE PICTURE CARD and pushes the capture card down, so the card is put away
# before any room control is tapped: «بعدين» at 112,614, which is the 360x800 table's own number (the 112,768 it was first written with came from the 640 frame). Without this the mic and the share box are not
# where the table says, and a tap at their numbers lands on the lesson list.
tap "112,614" 3
ensure_app
tap "$MIC" 3
shot 7-room-before-camera
tap "$CAMERA_IN_CARD" 6
ensure_app
shot 8-camera-preview
tap "$TAKE_SHOT" 6
ensure_app
shot 9-photo-taken
left_after photo
tap "$CANCEL_SHOT" 3
ensure_app
shot 10-after-photo

# ---------------------------------------------------------------- behaviour 5: a screen recording with a byte count
tap "$SHARE_SCREEN" 6
ensure_app
shot 11-recording
sleep 4
tap "$STOP" 8
ensure_app
shot 12-recording-stopped
left_after recording

# ---------------------------------------------------------------- behaviour 6: audio with a byte count
tap "$MIC" 6
ensure_app
shot 13-mic
sleep 4
tap "$MIC" 8
ensure_app
shot 14-mic-stopped
left_after audio

# ---------------------------------------------------------------- SIX ASSERTIONS, NOT SIX PICTURES
# A green run has to mean something without a person reading it. Each behaviour is one fact about what the
# phone holds after its tap: a line the app wrote to logcat, or a file that was not in the before list.
# FAIL exits the step non-zero. COULD-NOT-RUN does not fail the run, because a fact that could not be read
# is not a failure - it is a measurement that did not happen, and the line says which one and why.
timeout 60 adb logcat -d > out/logcat.txt || true
{ echo "--- the app's own lines about what it wrote ---"
  grep -E "AlHayatWs|AlHayatCam|AlHayatMic|AlHayatShare|AlHayatRecord" out/logcat.txt | tail -60 || echo "none"
} | tee out/15-app-lines.txt
FILES_AFTER="$(adb shell 'ls /sdcard/Movies/Al-Hayat /sdcard/DCIM/Camera 2>/dev/null' | tr -d '\r')"
echo "$FILES_AFTER" | tee out/16-files-after.txt
NEW_FILES="$(comm -13 <(echo "$FILES_BEFORE" | sort) <(echo "$FILES_AFTER" | sort) | sed '/^$/d')"
FAILED=0
COULD_NOT_RUN=0
: > out/17-verdicts.txt
verdict() {  # verdict <behaviour> <works|fails|could-not-run> <detail>
  echo "VERDICT $1: $2 - $3" | tee -a out/17-verdicts.txt
  if [ "$2" = "fails" ]; then FAILED=$((FAILED + 1)); fi
  # A COULD-NOT-RUN IS COUNTED, NOT SWALLOWED. This function used to count only "fails", and the line below
  # it still says "6 of 6 without a failure" - so a run where logcat carried none of the app's lines, and all
  # six behaviours were therefore never asserted, printed a full set and exited 0. That is the shape this
  # repository kills everywhere else: a check that could not look must not borrow the words of a pass. It is
  # counted here and the tail exits 3 when any behaviour was unmeasured, so a reader can tell "six worked"
  # from "six were not looked at".
  if [ "$2" = "could-not-run" ]; then COULD_NOT_RUN=$((COULD_NOT_RUN + 1)); fi
  return 0
}
if ! grep -q "AlHayat" out/logcat.txt; then
  for b in file folder camera photo recording microphone; do
    verdict "$b" "could-not-run" "the page's own lines did not reach logcat on this build, so nothing could be asserted"
  done
else
  if grep -q "AlHayatWs: file created share-notes.txt" out/logcat.txt; then
    verdict file "works" "AlHayatWs: file created share-notes.txt"
  else
    verdict file "fails" "no AlHayatWs line for share-notes.txt: the create never reached the workspace"
  fi
  if grep -q "AlHayatWs: folder created notes" out/logcat.txt; then
    verdict folder "works" "AlHayatWs: folder created notes"
  else
    verdict folder "fails" "no AlHayatWs line for the folder: the create never reached the workspace"
  fi
  if grep -q "AlHayatCam: preview open tracks=1" out/logcat.txt; then
    verdict camera "works" "AlHayatCam: preview open tracks=1"
  else
    verdict camera "fails" "the camera never reported an open preview"
  fi
  PHOTO="$(echo "$NEW_FILES" | grep -i '\.jpg$' | head -1)"
  if [ -z "$PHOTO" ]; then
    verdict photo "fails" "no new .jpg in /sdcard/DCIM/Camera after the shot"
  else
    SZ="$(adb shell "stat -c %s '$PHOTO' 2>/dev/null || echo 0" | tr -d '\r')"
    MAGIC="$(adb shell "od -An -tx1 -N3 '$PHOTO' 2>/dev/null" | tr -d ' \r\n')"
    if [ "${SZ:-0}" -gt 5000 ] && [ "$MAGIC" = "ffd8ff" ]; then
      verdict photo "works" "$PHOTO, $SZ bytes, header $MAGIC"
    else
      verdict photo "fails" "$PHOTO is ${SZ:-0} bytes with header '$MAGIC', not a JPEG over 5000 bytes"
    fi
  fi
  REC="$(echo "$NEW_FILES" | grep -i '\.mp4$' | head -1)"
  if [ -z "$REC" ]; then
    verdict recording "fails" "no new .mp4 in /sdcard/Movies/Al-Hayat after the stop"
  else
    SZ="$(adb shell "stat -c %s '$REC' 2>/dev/null || echo 0" | tr -d '\r')"
    HEAD="$(adb shell "od -An -tx1 -N16 '$REC' 2>/dev/null" | tr -d ' \r\n')"
    case "$HEAD" in
      *66747970*) OK=1 ;;
      *) OK=0 ;;
    esac
    if [ "${SZ:-0}" -gt 10000 ] && [ "$OK" = "1" ]; then
      verdict recording "works" "$REC, $SZ bytes, ftyp present"
    else
      verdict recording "fails" "$REC is ${SZ:-0} bytes, header $HEAD"
    fi
  fi
  if grep -q "AlHayatMic: on" out/logcat.txt && grep -q "AlHayatMic: off" out/logcat.txt; then
    verdict microphone "works" "AlHayatMic: on, then off"
  else
    verdict microphone "fails" "the mic never reported on and off"
  fi
fi
echo "VERDICTS: $((6 - FAILED - COULD_NOT_RUN)) of 6 worked, $FAILED failed, $COULD_NOT_RUN not measured" | tee -a out/17-verdicts.txt
ls -l out
[ "$FAILED" -eq 0 ] || { echo "FAIL: $FAILED of the six behaviours did not leave the fact they were supposed to leave"; exit 1; }
[ "$COULD_NOT_RUN" -eq 0 ] || { echo "COULD-NOT-RUN: $COULD_NOT_RUN of the six behaviours were never asserted on this build, so this run measured $((6 - COULD_NOT_RUN)) of 6 and the rest are unknown - not a pass"; exit 3; }

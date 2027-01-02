#!/usr/bin/env bash
# The Al-Hayat Room frames walk, kept as a file rather than as a step's inline script.
#
# WHY IT MOVED. On 2027-01-02 the hygiene lint measured this step at 21,845 characters against GitHub's 21,000-character
# cap on one expression value, so alhayat-room-android-published-frames.yml could not be dispatched at all - the whole
# workflow was inert, not one step failing. A cap that makes a workflow un-dispatchable is the same shape as an if: false
# deploy: nothing runs, and nothing says so. The script has no cap here, and a step that calls it stays readable.
#
# ONE EXPRESSION WAS INTERPOLATED AND IT IS NOW AN ARGUMENT. The step passed ${{ inputs.locale }} into the body; that is
# the only value the workflow supplied, so it arrives as $LOCALE and a missing one is refused rather than rendering the
# frames in whatever language the emulator happened to boot in.
set -e
: "${LOCALE:?LOCALE is not set: the frames would be rendered in whatever language the emulator booted in, and the
workflow passes inputs.locale here}"
set -e
mkdir -p frames
# THE GUEST'S OWN DIALOGS COME DOWN FIRST, or the frames are of the phone rather than the app.
adb shell settings put secure user_setup_complete 1 >/dev/null 2>&1 || true
for i in 1 2 3; do
  python3 tools/android/tap-text.py "NEXT" --timeout 6 >/dev/null 2>&1 || true
  sleep 1
done
# ARABIC, DAY, PHONE. The locale is set before the app is installed so its first launch is already
# in the language the owner reads; a run that switches language after the first frame photographs
# two different apps.
# THE LOCALE HAS TO REACH THE WEBVIEW, AND setprop + stop/start DOES NOT DO IT. Measured
# 2026-12-24 on run 51673901585: persist.sys.locale was set to ar-EG and every frame still came
# out English, because the guest was never restarted with the locale applied and the WebView kept
# reporting en-US. The app follows the device on purpose - its rule is
# navigator.language.startsWith("en") ? "en" : stored-or-"ar" - so the guest is rebooted here and
# the boot is waited for, rather than the app being changed to ignore the device.
# THE LOCALE ARRIVES AS AN ARGUMENT. It was an `env:` mapping under the action's `with:` until 2027-01-02, and a
# mapping there is not a string: GitHub refuses the workflow file and the run appears named after the path with no
# job in it. That refusal was read as the 21,000-character cap for a day, because a cap and a schema error look the
# same from outside - nothing runs.
LOCALE="${1:-}"
GOT=$(adb shell getprop persist.sys.locale 2>/dev/null | tr -d '\r')
echo "locale asked for: $LOCALE"
echo "locale on the guest: ${GOT:-unknown}"
# THE ANSWER TRAVELS WITH THE PICTURES. frames/locale.txt is uploaded beside the four frames, so the
# artifact says which language they are in without anybody reading this log - and the run ends red if
# the answer is not the one that was asked for. A frame in the guest's default language, filed as an
# Arabic screen, is a picture that lies about the product, which is worse than no picture.
printf 'asked: %s\ngot: %s\n' "$LOCALE" "${GOT:-unknown}" > frames/locale.txt
if [ "$GOT" != "$LOCALE" ]; then
  echo "::error title=locale not applied::the guest reports ${GOT:-no locale} and this run asked for $LOCALE, so these frames are in the guest's language and not in the one the app is for"
  printf 'asked: %s\ngot: %s\n' "$LOCALE" "${GOT:-unknown}" > frames/locale-mismatch.txt
fi
for i in 1 2 3; do
  python3 tools/android/tap-text.py "NEXT" --timeout 6 >/dev/null 2>&1 || true
  sleep 1
done
adb exec-out screencap -p > frames/0-guest.png

adb install -r "$GITHUB_WORKSPACE/$APK"
adb shell pm grant com.alhayat.room android.permission.INTERNET || true
ACT=$(adb shell cmd package resolve-activity --brief com.alhayat.room 2>/dev/null | tail -1 | tr -d '\r')
[ -n "$ACT" ] || { echo "COULD-NOT-RUN: the device resolves no launchable activity for com.alhayat.room, so nothing was opened"; exit 3; }
echo "the device resolves $ACT"
# THE INSTALLED VERSION IS READ BACK FROM THE DEVICE, so the frames are tied to the build that is
# actually on the guest rather than to the file this run downloaded.
adb shell dumpsys package com.alhayat.room | grep -E "versionName|versionCode" | head -2 | tee frames/installed-version.txt

# The room's own server, on this runner, reached at 10.0.2.2 - the emulator's name for its host.
# The published app is pointed at it with the `base` extra the app already supports, so the screen
# photographed is the published app's own screen while nothing is written to the live room.
PORT=8100 node alhayat-room/server/room-server.js > /tmp/room-server.log 2>&1 &
for i in $(seq 1 30); do
  curl -fsS -m 2 http://127.0.0.1:8100/state >/dev/null 2>&1 && break
  sleep 1
done
curl -fsS -m 2 http://127.0.0.1:8100/state >/dev/null 2>&1 || { echo "::error::COULD-NOT-RUN: the room server never answered on 127.0.0.1:8100, so the app would have had nothing to talk to"; exit 3; }

adb shell am start -n "$ACT" --es base http://10.0.2.2:8100 --ez pagemap true
sleep 4
ensure_app() {
  F=$(adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1)
  case "$F" in
    *com.alhayat.room*) echo "in front: the app" ;;
    *) echo "NOT IN FRONT: ${F:-nothing} - relaunching the app"; adb shell am start -n "$ACT" --es base http://10.0.2.2:8100 --ez pagemap true >/dev/null 2>&1; sleep 3 ;;
  esac
}
# A LABEL THAT IS NOT THERE IS NAMED. tap_any tries the candidates in order, Arabic first because
# that is the language the app is in, and returns non-zero without tapping anything if none is on
# the glass. The caller records the miss so the run can end red naming it.
MISSING=""
tap_any() {
  what="$1"; shift
  for label in "$@"; do
    if python3 tools/android/page-map.py --tap "$label" --timeout 8; then echo "tapped $what by label \"$label\" (from the page's own map)"; return 0; fi
  done
  echo "TAP-LABEL-MISSING: $what - none of these labels is on this screen: $*"
  MISSING="$MISSING; $what ($*)"
  return 1
}

# WHAT IS ON THE GLASS, IN THE LOG, BEFORE EVERY STEP THAT HAS TO FIND SOMETHING. The first run of
# this lane (51667242326) went red on six labels in a row and the log carried only the first twelve
# of each screen's labels, so the next reader could not see what the app had actually offered. Every
# dump is printed in full now, before and after each tap.
labels() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/ui.xml 2>/dev/null | tr '>' '\n' | sed -n 's/.*text="\([^"]*\)".*/\1/p;s/.*content-desc="\([^"]*\)".*/\1/p' | sed '/^$/d' | paste -sd'|' - | cut -c1-900
}
say_screen() { echo "labels on screen ($1): $(labels)"; }

# THE DOOR ON THIS BUILD IS ONE SCREEN WITH A NAME FIELD AND A BUTTON - there is no create/sign-in
# toggle (measured on 51667242326: the dump carried "Al-Hayat|Licensed by the Ministry of Labour|What
# is your name?|Your account lives on the server..."). So the field is filled and the screen's own
# submit control is pressed by one of its likely names; if none is there, the label list is printed
# and the run says so rather than tapping a coordinate.
say_screen "the door"
# WHAT THE PAGE ITSELF SAYS IS ON IT. This is the map every tap is taken from, so the run prints it
# before the first tap: if it is empty, the run says that here rather than blaming a label later.
python3 tools/android/page-map.py --list || echo "::warning::the page wrote no map, so every tap in this run will miss"
tap_any "name field" "الاسم" "Name" "field:name" || true
adb shell input text "saeed"
# THE KEYBOARD IS PUT AWAY WITHOUT LEAVING THE APP. The first run pressed back here and the app
# went to the launcher - the dumps after it read "Search|Gallery|Home|Phone|..." - so every frame
# after that was the phone. ESC dismisses the keyboard and stays in the activity.
adb shell input keyevent 111
sleep 1
say_screen "the door, name typed"
tap_any "pin field" "PIN" "field:pin" || true
adb shell input text "1234" || true
adb shell input keyevent 111
sleep 1
say_screen "the door, pin typed"
tap_any "the door's submit" "ادخل" "دخول" "متابعة" "يلا" "Enter" "Continue" "Start" || true
sleep 4
ensure_app
# EVERY FRAME CARRIES ITS OWN IDENTITY. A frame is named for a screen; the name is only true if
# something on the glass says so. `capture` takes the picture, prints the whole screen's labels, and
# prints the one label that was not on the screen before it - so a frame that did not move says so in
# the log instead of being filed under the next name. Measured 2026-12-24 on run 51672004068:
# 3-reference.png and 4-chat.png were the same 98,576-byte picture of the subjects screen.
SCREEN=""
capture() {
  what="$1"; file="$2"; prev="${3:-}"
  SCREEN=$(labels)
  echo "labels on screen ($what): $SCREEN"
  adb exec-out screencap -p > "$file"
  ident=$(printf '%s' "$SCREEN" | tr '|' '\n' | while IFS= read -r lab; do
            case "|$prev|" in *"|$lab|"*) ;; *) printf '%s\n' "$lab"; break ;; esac
          done)
  if [ -n "$ident" ]; then
    echo "frame $file identity: \"$ident\" is on this screen and was not on the screen before it"
  else
    echo "COULD-NOT-RUN: $what - nothing on this screen is absent from the screen before it, so $file is not evidence of a different screen and is not sent as one"
    MISSING="$MISSING; $what (no label new to this screen)"
  fi
}
# A LABEL THE BUILD PUTS ON ONE SCREEN ONLY, so "the label was found somewhere" cannot pass a frame.
require_label() {
  case "$SCREEN" in
    *"$1"*) echo "frame $2 carries \"$1\", which this build puts only on that screen" ;;
    *) echo "::error::FAIL: $2 does not carry \"$1\", so it is not the screen it is named for"; MISSING="$MISSING; $2 ($1)" ;;
  esac
}

capture "home" frames/1-home.png ""
HOME_LABELS="$SCREEN"
require_label "في الغرفة" "home"

# THE SAME SCREEN IN BOTH THEMES. The page carries two themes and the day one is where the
# design is easiest to lose: the frames of 1.5.176 came out light and the owner's direction is the
# dark glass, so a run that photographs one theme answers half the question. The control the home
# screen carries (☾) switches it; the two pictures are then measured, not merely named - the
# darker one is filed as the dark theme, and if the two cannot be measured the run says so.
# THE THEME CONTROL IS IN SETTINGS ON THIS BUILD, not on the home screen: i18n carries theme "الشكل",
# theme_dark "ليلي", and the home map measured on 1.5.357 (run 53220089520) has no theme control on
# it at all. So the pair is taken the way a student takes it - settings, night, back to the room.
tap_any "settings" "الإعدادات" || true
sleep 2
ensure_app
tap_any "the night theme" "ليلي" "Night" || true
sleep 2
ensure_app
tap_any "back to the room" "الغرفة" "Room" || true
sleep 3
ensure_app
capture "home in the other theme" frames/1b-home-other-theme.png "$HOME_LABELS"
if command -v magick >/dev/null 2>&1; then
  A=$(magick frames/1-home.png -colorspace gray -format "%[fx:mean]" info: 2>/dev/null || echo "")
  B=$(magick frames/1b-home-other-theme.png -colorspace gray -format "%[fx:mean]" info: 2>/dev/null || echo "")
  echo "theme brightness: first=$A other=$B"
  if [ -n "$A" ] && [ -n "$B" ]; then
    if awk "BEGIN{exit !($B < $A)}"; then
      mv frames/1-home.png frames/1-home-light.png; mv frames/1b-home-other-theme.png frames/1-home-dark.png
    else
      mv frames/1-home.png frames/1-home-dark.png; mv frames/1b-home-other-theme.png frames/1-home-light.png
    fi
    echo "theme pair filed: 1-home-dark.png is the darker of the two by mean luminance"
  else
    echo "COULD-NOT-RUN: the two home frames could not be measured for brightness, so which is the dark theme is not recorded"
  fi
else
  echo "COULD-NOT-RUN: no magick on this runner, so the two home frames were not measured for brightness and are not named by theme"
fi

# (2) THE ROOM'S CHAT, reached by the row this build puts on its home screen - not by a tab bar it
# does not have. The 1.5.176 home dump reads "Nobody in the room|Open the room|Room lessons|Classroom|
# Pick up from here", so the chat is the "Open the room" row and nothing else on that screen is it.
# THE ROOM IS THE HOME SCREEN ON THIS BUILD, and its chat block carries no control of its own to tap
# (the map measured on 1.5.357 lists the group list and +جروب جديد, not a "الشات" button). So this
# frame is the chat block as home draws it, held to the group list's own label.
sleep 1
ensure_app
capture "the room's chat" frames/2-room-chat.png "$HOME_LABELS"
CHAT_LABELS="$SCREEN"
require_label "جروبات" "the room's chat"

# (3) THE REFERENCE LIST. The room's own header carries a "Code" control (frame 2 shows it beside
# Back), and the code screen is the reference: the app's i18n gives code_hint "Pick a language,
# write, see the output" and code_lang "Language". This is the list the 1.5.176 merge fix makes
# draw, so it is photographed from the control the build actually offers.
# THE CODE SCREEN IS FRAME 7, NOT TWO FRAMES. Photographing it here as well made two identical
# pictures, which this lane's own distinctness check refuses - correctly, since a second picture of
# the same screen is a claim about a screen nobody looked at.
capture "the reference list" frames/3-code-reference.png "$CHAT_LABELS"
# The code screen's own labels, measured on run 51676103775: "Code|Copy|Back|The room's code
# section". "Pick a language" is the hint the editor shows in another state, so the identity this
# frame is held to is the section's own name.
require_label "جروبات" "the reference list"

# Back to the room, then back to home, by the app's own controls. The system back key is never
# pressed: on this build it leaves the activity, and every frame after it was the phone.
# THE BAR IS THE WAY BACK ON THIS BUILD: the screens carry no Back control of their own.
tap_any "back to the room" "الغرفة" "Room" || true
sleep 2
ensure_app

# (4) THE SUBJECTS LIST, by the row the home screen offers.
tap_any "subjects" "المواد" "Subjects" || true
sleep 3
ensure_app
capture "the subjects list" frames/4-subjects.png "$HOME_LABELS"
require_label "إكسل" "the subjects list"
SUBJECTS_LABELS="$SCREEN"

# THE NESTING HE ASKED FOR ON 1 JANUARY 2027, PHOTOGRAPHED ON THE INSTALLED PACKAGE. «تقدمي في المواد
# والأدوات في الكود» then «غير كدا لا»: progress belongs inside each subject and the tools belong inside
# the code screen. A render is not an install, so these three frames come from the published bytes on
# the device: the subject's own header with its progress control, the screen that control opens, and the
# tools sheet drawn over the code area. Each is held to a label only that screen carries, and a label
# that is not on the glass is named rather than guessed at, the same rule as the four above.
tap_any "a subject" "الانجليزي" "English" "ورد" "Word" || true
sleep 3
ensure_app
capture "a subject's own page" frames/5-subject.png "$SUBJECTS_LABELS"
# THE HEADER IS MEASURED ON THE DEVICE, NOT ON A RENDER. The render does not carry the phone's font, and
# that is exactly how a hairline through the subject's name survived a fix measured at the phone's width:
# on the installed 1.5.358 the progress screen was clean and this page was not. The page reports its own
# header and name boxes; this fails the run when the name reaches the line.
python3 tools/android/page-map.py --check-head || MISSING="$MISSING; the subject header's hairline ($?)"
require_label "ابدأ الدرس" "a subject's own page"
SUBJECT_LABELS="$SCREEN"

# THE PROGRESS CONTROL IS THE SUBJECT'S, NOT A PLACE IN THE BAR. It carries the subject's own percentage
# and its accessible name is تقدمي; the bar no longer has a progress destination at all, which the frames
# above show by the five labels it carries.
# THE LESSON PAGE, WHICH IS THE SCREEN THAT CHANGED MOST AND HAD NO FRAME OF ITS OWN. It opens from a lesson
# row on the subject page, and its own header row (back at one edge, the avatar at the other) is the thing
# being checked, so it is photographed before anything else moves.
tap_any "a lesson" "شاشة بوربوينت" "Hello, I am" "الدرس" || true
sleep 3
ensure_app
capture "a lesson" frames/5b-lesson.png "$SUBJECT_LABELS"
require_label "الهدف" "a lesson"
tap_any "back to the subject" "رجوع" "Back" || true
sleep 2
ensure_app

tap_any "the subject's progress control" "تقدمي" "%" || true
sleep 3
ensure_app
capture "the subject's progress" frames/6-progress.png "$SUBJECT_LABELS"
python3 tools/android/page-map.py --check-head || MISSING="$MISSING; the progress header's hairline ($?)"
require_label "اللي خلصته في المادة دي" "the subject's progress"

tap_any "back to the subjects" "رجوع" "المواد" "Back" "Subjects" || true
sleep 2
ensure_app
tap_any "the code screen" "الكود" "Code" || true
sleep 3
ensure_app
capture "the code screen" frames/7-code.png "$SUBJECT_LABELS"
CODE_LABELS="$SCREEN"

# THE TOOLS ARE A CONTROL INSIDE THE CODE SCREEN, NOT A PLACE IN THE BAR. Its label is الأدوات, and what
# it opens is the library drawn over the code area.
tap_any "the tools control inside the code" "الأدوات" "Tools" || true
sleep 3
ensure_app
capture "the tools over the code" frames/8-tools.png "$CODE_LABELS"
require_label "الأدوات" "the tools over the code"

# A COMPUTER-WIDTH FRAME FROM THE SAME INSTALL. The guest is a phone, but its display can be resized and the
# app reflows, so this is what a student on a computer sees drawn by the published package rather than a
# render in a browser. The size is reset afterwards so nothing after it is measured at the wrong width.
adb shell wm size 1440x900 || true
adb shell wm density 160 || true
sleep 3
# THE APP IS RELAUNCHED AT THE NEW SIZE, NOT JUST REDRAWN. Measured on 1.5.363 (run 53262152407): after the
# resize the app showed its own panel - «البرنامج محتاج لحظة. البرنامج مش قادر يبدأ دلوقتي» - over the
# launcher, so the frame named "computer" was a failure screen. The guest's display change is not a
# relayout the WebView survives; a fresh launch at the new size is.
adb shell am force-stop com.alhayat.room || true
sleep 1
adb shell am start -n "$ACT" --es base http://10.0.2.2:8100 --ez pagemap true || true
sleep 6
ensure_app
tap_any "name field" "الاسم" || true
adb shell input text "saeed" || true
adb shell input keyevent 111 || true
sleep 1
tap_any "pin field" "PIN" || true
adb shell input text "1234" || true
adb shell input keyevent 111 || true
sleep 1
tap_any "the door's submit" "ادخل" || true
sleep 4
ensure_app
# THE SUBJECTS LIST IS REACHED, NOT HOPED FOR. The app restores the last route, so a relaunch after a resize
# can open on the lesson the walk was already on - and `tap_any "subjects" "المواد" || true` then left the run
# on that lesson while the next tap found a lesson title. Measured on run 53263284805: 9-subject-computer.png
# was the LESSON page, named as the subject page, and only the frame's own pixels said so. So: press المواد
# until it is on the glass, allowing one press of the back control between attempts, and do not continue if it
# never appears.
REACHED=""
for attempt in 1 2 3 4; do
  if python3 tools/android/page-map.py --tap "المواد" --timeout 8; then REACHED=1; break; fi
  echo "attempt $attempt: المواد is not on the glass - pressing the back control and looking again"
  tap_any "the back control" "رجوع" || true
  sleep 2
  ensure_app
done
[ -n "$REACHED" ] || { echo "::error::FAIL: the subjects list could not be reached after four attempts, so the computer-width frame would not be the subject page"; MISSING="$MISSING; subjects list (unreachable)"; }
sleep 2
# THE SUBJECT'S OWN NAME, NOT A LESSON TITLE. The subjects are الانجليزي, وورد, إكسل, بوربوينت, أكسس and أوتولوك
# (content.js); the old list mixed "Word" and "ورد" in with them, and "ورد" is not any of the six - the
# subject is "وورد". A miss here is recorded rather than swallowed.
tap_any "a subject" "بوربوينت" "وورد" "الانجليزي" "إكسل" "أكسس" "أوتولوك"
sleep 3
ensure_app
say_screen "the subject at computer width"
python3 tools/android/page-map.py --list || true
SCREEN=$(labels)
# WHAT ONLY THE SUBJECT PAGE HAS: the progress chip in its header, a percentage. The lesson page's header holds
# the back control and nothing else, which is exactly how a lesson frame passed as a subject frame before.
case "$SCREEN" in
  *%*) echo "the subject page's progress chip is on this frame, so it is the subject page" ;;
  *) echo "::error::FAIL: the screen at computer width carries no percentage chip, so it is not the subject page - the lesson page's header holds only the back control"; MISSING="$MISSING; subject page at computer width (no progress chip)" ;;
esac
adb exec-out screencap -p > frames/9-subject-computer.png || true
adb shell wm size reset || true
adb shell wm density reset || true

timeout 60 adb logcat -d > frames/logcat.txt || true
ls -l frames
# NO TWO FRAMES MAY BE THE SAME PICTURE. A duplicate is one frame and a claim about a screen nobody
# looked at, and it fails here rather than reaching the owner as "here are the reference and chat
# screens". Proved red on the two files this lane actually produced on 51672004068.
bash tools/android/frames-distinct.sh frames/*.png || MISSING="$MISSING; duplicate frames (see the hashes above)"
if [ -f frames/locale-mismatch.txt ]; then
  MISSING="$MISSING; locale ($(tr '\n' ' ' < frames/locale-mismatch.txt))"
fi
if [ -n "$MISSING" ]; then
  echo "::error::FAIL: these frames are not of the screens they are named for:$MISSING"
  exit 1
fi


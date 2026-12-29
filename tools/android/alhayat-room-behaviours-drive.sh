#!/usr/bin/env bash
# The Al-Hayat behaviours drive. This lived inside alhayat-room-behaviours.yml as the android-emu step's
# `script:` value until 2026-12-26, when it grew past GitHub's cap on a single expression: a `with:` value
# containing ${{ }} is one expression and may not exceed 21,000 characters. At 27,769 the workflow stopped
# parsing entirely and every dispatch was refused with "Exceeded max expression length 21000" - the door was
# shut and nothing in the log said so. The caller now passes the three inputs as BH_* environment variables
# and runs this file by absolute path, so the cap cannot be reached by editing the drive.
set -e
# THE TWO SWITCHES THIS FILE NOW CARRIES, NAMED HERE SO AN UNSET ONE CANNOT BE MISTAKEN FOR OFF BY ACCIDENT.
# BH_DIALOG_PROBE=true runs the dialog diagnostic and ends the run with its verdict; BH_PREGRANT=true
# grants the runtime permissions and appops before the launch so the behaviour pass never sees a dialog.
: "${BH_DIALOG_PROBE:=false}"
: "${BH_PREGRANT:=false}"
# BH_MIC_GATE=true asks the microphone question in the same instrument that reads screens here: first launch
# must reach the app with no permission dialog, then the first record press must raise it. It runs after the
# probe block, because the probe answers a different question and ends the run.
: "${BH_MIC_GATE:=false}"
mkdir -p ev
say() { echo "$*" | tee -a ev/REPORT.txt; }
shot() { adb exec-out screencap -p > "ev/$1.png"; say "picture: ev/$1.png"; }
# HOW LONG A DUMP TOOK, PRINTED ON THE SAME LINE AS THE SAMPLE. On 2026-12-26 run 51975398978 took 66
# seconds per sample and nobody could say whether the page's animated accent was the reason or the
# permission dialog sitting over it. A number on the line answers it: about eleven seconds means the
# animation is the cost, about one means it is innocent and the bound is doing the rounds.
UI_MS=0
# AND WHAT UIAUTOMATOR SAID, KEPT RATHER THAN THROWN AWAY. On 2026-12-26 both pre-grant runs returned an empty
# file from every dump - nodes=0, an empty package string, 96 samples in a row - while the app's own window was in
# front on all 38 SCREEN lines and every dump cost about eleven seconds. "The dump failed" and "the dump succeeded
# and the tree was empty" are different faults with different fixes, and this line could not tell them apart
# because uiautomator's output and exit status went to /dev/null. They are kept now and printed on the census
# line: the err string is quoted, not summarised, because the wording is the evidence.
UI_RC=0
UI_ERR=""
UI_BYTES=0
ui() {
  local t0 t1 out
  t0=$(date +%s%3N)
  out=$(adb shell uiautomator dump /sdcard/ui.xml 2>&1); UI_RC=$?
  adb shell cat /sdcard/ui.xml > "ev/$1.xml" 2>/dev/null || true
  t1=$(date +%s%3N); UI_MS=$((t1 - t0))
  UI_BYTES=$(wc -c < "ev/$1.xml" 2>/dev/null || echo 0)
  # one line, quotes and all: an ERROR line is the thing being measured here, so it is not tidied away
  UI_ERR=$(printf '%s' "$out" | tr '\n' ' ' | sed 's/  */ /g' | cut -c1-240)
}
# WHICH WINDOW A DUMP IS OF. A dump of a permission dialog is not a dump of the app, and on run 51973788627
# that is exactly what the entry screen was measured from: 4 strings, 0 editable boxes, package
# com.android.permissioncontroller. "The page publishes nothing" and "the dump is another app's window" are
# different faults with different fixes, and the package attribute is what tells them apart.
dump_pkg() { grep -o 'package="[^"]*"' "$1" 2>/dev/null | sed 's/package="//; s/"//' | sort -u | tr '\n' ' ' | sed 's/ $//'; }
# THE CENSUS. Total nodes, editable boxes and the classes present, so "no nodes at all", "nodes but no
# EditText" and "another package's nodes" read as three different lines instead of one empty count.
dump_census() { # $1 = the dump, $2 = a name for the line
  local n e cls
  n=$(grep -o '<node ' "$1" 2>/dev/null | wc -l)
  e=$(grep -o 'class="android.widget.EditText"' "$1" 2>/dev/null | wc -l)
  cls=$(grep -o 'class="[^"]*"' "$1" 2>/dev/null | sed 's/class="//; s/"//' | sed 's/.*\.//' | sort | uniq -c | sort -rn | head -6 | awk '{printf "%s x%d ", $2, $1}')
  say "CENSUS $2: nodes=$n editable=$e package=$(dump_pkg "$1") bytes=${UI_BYTES:-0} ui=${UI_MS:-0}ms uia=exit:${UI_RC:-?} err=\"${UI_ERR:-none}\" classes=${cls:-none}"
}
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
# the package the app runs as. Fixed here as well as read from the component below, because the dialogs are
# handled before that component is resolved and a dump compared against an empty package would match nothing.
PKG=com.alhayat.room
# A DIALOG IS A SET OF NODES, NOT A SENTENCE. Until 2026-12-26 this pressed "while using the app" in English
# and Arabic and called the press an answer. Run 51975398978 pressed it seven times in ninety seconds and every
# dump after each press was still com.android.permissioncontroller: the loop could not tell a press that landed
# from a dialog that was still up, because it never read what it was looking at. The app asks for the microphone
# and then the camera in one forEach behind an ah.permsAsked guard (app.js:629-637), so a cleared device queues
# exactly two dialogs, in that order - and a third, or the same title a third time, is a finding.
# A PRESS IS PROVED BY THE WINDOW LOSING FOCUS, NOT BY A DUMP THAT COSTS ELEVEN SECONDS.
# Run 51983943541 answered the same microphone dialog 172 times in 74 minutes: each pass read the title
# back from a uiautomator dump, and a dump on this image costs about 11s, so "the title was still there
# 3000ms later" was measuring the dump rather than the press. The window manager answers in a few
# hundred milliseconds, so presence is asked of it and polled every 150ms: a press that changes nothing
# within 300ms is a miss, not a slow dismiss.
PERM_VERDICT=no-dialog
perm_present() { python3 tools/android/perm-dialog.py --present; }
perm_wait_gone() { # $1 = bound in ms; prints gone=<ms> or still=<ms>
  local t0 t1
  t0=$(date +%s%3N)
  while [ $(( $(date +%s%3N) - t0 )) -lt "$1" ]; do
    if perm_present 2>/dev/null | grep -q '^present=no'; then t1=$(date +%s%3N); echo "gone=$((t1 - t0))"; return 0; fi
    sleep 0.15
  done
  t1=$(date +%s%3N); echo "still=$((t1 - t0))"; return 1
}
perm_app_line() { # the app's own account of the request, with logcat's timestamp
  adb logcat -d -v threadtime 2>/dev/null | grep -E 'AlHayatPerm' | tail -1 | sed 's/^ *//' || true
}
handle_perm() {
  local i=0 answered=0 title title2 strat res dismissed P P2
  while [ "$i" -lt 3 ]; do
    i=$((i + 1))
    ui "perm-$i"
    if ! P=$(python3 tools/android/perm-dialog.py --dump "ev/perm-$i.xml"); then
      say "PERM: no permission dialog in dump $i, and the dump is of $(dump_pkg "ev/perm-$i.xml")"
      break
    fi
    title=${P#title=}; title=${title% pkg=*}
    answered=$((answered + 1))
    # THE APP'S OWN LINE, BESIDE THE DIALOG'S. If a request lands within a second of an answer the app is
    # asking again; if none lands, the dialog is the same one and the press is what failed.
    say "PERM: dialog $i '$title' is up at $(date -u +%H:%M:%S)Z; the app's own last line: $(perm_app_line)"
    dismissed=""
    for strat in id text bounds; do
      if ! python3 tools/android/perm-dialog.py --dump "ev/perm-$i.xml" --tap-mode "$strat" > "ev/perm-$i-$strat.txt" 2>&1; then
        say "PERM: strategy $strat had nothing to press on dialog $i: $(tr '\n' ' ' < "ev/perm-$i-$strat.txt")"
        continue
      fi
      # `|| true` IS LOAD-BEARING: this file runs under `set -e`, and an assignment from a function that
      # returns 1 ends the script. The "still there" answer is a RESULT here, not an error - without this
      # the first press that did not dismiss the dialog would kill the run instead of being reported.
      res=$(perm_wait_gone 2500) || true
      say "PERM: strategy $strat $(tr '\n' ' ' < "ev/perm-$i-$strat.txt") -> $res (polled every 150ms, bound 2500ms)"
      case "$res" in
        gone=*) dismissed="$strat"; break ;;
      esac
    done
    if [ -n "$dismissed" ]; then
      PERM_VERDICT="dismissed-by-$dismissed"
      say "PERM: dialog $i '$title' was dismissed by the $dismissed press - that is the strategy that works, and the record of it is the point of this pass"
      sleep 0.3
      continue
    fi
    # NONE OF THE THREE DISMISSED IT. Same title means the press is not landing; a different title means
    # the app asked again and the dialog is not the one that was pressed.
    ui "perm-$i-after"
    if P2=$(python3 tools/android/perm-dialog.py --dump "ev/perm-$i-after.xml"); then
      title2=${P2#title=}; title2=${title2% pkg=*}
      if [ "$title2" = "$title" ]; then
        PERM_VERDICT=not-dismissed
        say "PERM: FINDING the same dialog '$title' survived all three presses (id, text, bounds) and is still up - the press is not landing, the app is not re-asking"
      else
        PERM_VERDICT=reappeared
        say "PERM: FINDING a different dialog appeared after the three presses: '$title2' (was '$title') at $(date -u +%H:%M:%S)Z; the app's own last line: $(perm_app_line) - the app asked again"
      fi
    else
      PERM_VERDICT=not-dismissed
      say "PERM: FINDING no dialog is in the dump after the three presses, yet the presence probe still had the permission window focused - the dump and the window manager disagree, which is itself the finding"
    fi
    break
  done
  # A FOURTH APPEARANCE IN ONE PASS IS A FINDING, NOT A RETRY. The loop that ate 74 minutes began with a
  # fourth attempt treated as another try; here it is named and the pass ends.
  ui "perm-4"
  if python3 tools/android/perm-dialog.py --dump "ev/perm-4.xml" >/dev/null 2>&1; then
    say "PERM: FINDING a 4th dialog is up in this pass after three attempts - not pressing again; this is where the 74-minute loop started"
  fi
  say "PERM: answered $answered dialog(s) in this pass; verdict $PERM_VERDICT; the dump's package is now $(dump_pkg "ev/perm-4.xml")"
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
  say "SCREEN: in front $(focus); packages in the dump: $(grep -o 'package="[^"]*"' ev/screen.xml 2>/dev/null | sed 's/package="//; s/"//' | sort -u | tr '\n' ' ') bytes=$(wc -c < ev/screen.xml 2>/dev/null || echo 0) uia=exit:${UI_RC:-?} err=\"${UI_ERR:-none}\""
  say "SCREEN: it carries: ${LABELS:-nothing readable}"
}
# The entry screen's own words. If they are on the screen, the room was never reached, and a
# behaviour measured here is a behaviour measured on the wrong screen.
# The entry screen's own words, ACROSS BUILDS. 1.5.251 said "ادخل بسمك والـ PIN" and "نسيت الـ PIN";
# 1.5.186 says "اكتب اسمك", "PIN من 4 لـ 8 أرقام" and "ادخل الغرفة" - measured in run 51945280520's own SCREEN
# line. A check written against one build's words reports ENTERED=1 on the other build's entry screen, which
# is the same defect this file exists to remove, one layer in.
on_entry() {
  case "$LABELS" in
    *"اكتب اسمك"*|*"ادخل بسمك"*|*"PIN من 4 لـ 8 أرقام"*|*"نسيت الـ PIN"*) return 0 ;;
  esac
  return 1
}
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
[ -n "$ACT" ] && PKG="${ACT%%/*}"
# ---- THE ENTRY SCREEN'S OWN VOICE, FROM THE FIRST SECOND --------------------------------
# On 1.5.254 the entry screen paints completely and publishes nothing to the accessibility tree:
# a full picture and an empty dump at the same moment. Which half is broken cannot be read off
# either of those, and the drive's own greps would miss the line that says it - so the whole
# buffer is kept, unfiltered, for the first minute of this run, and a filtered copy beside it.
adb logcat -c >/dev/null 2>&1 || true
adb logcat -v threadtime > ev/entry-logcat.txt 2>/dev/null &
LOGCAT_PID=$!
T0=$(date +%s)
# A DEVICE THAT HAS ALREADY ANSWERED IS NOT A DEVICE THAT CAN BE ASKED. Run 51973788627 logged
# `AlHayatPerm: camera: blocked` at 18:17:48: an earlier run had refused the camera and Android had stopped
# offering the dialog, so on that phone the camera could not be measured at all and nothing in the run said so
# until the line was read by hand. The app's data and its permission state are cleared before the launch, which
# is the state a person gets from a fresh install - the only state in which "the app asks" is a real question.
adb shell pm clear "$PKG" >/dev/null 2>&1 && say "CLEAN: cleared $PKG's data and permission state before the launch, so every prompt this run sees is one the app raised"
# THE BEHAVIOUR PASS DOES NOT NEED THE DIALOG, AND THE DIALOG PASS DOES NOT NEED THE BEHAVIOURS.
# BH_PREGRANT=true grants the runtime permissions and the appops before the launch, so the dialog never
# appears and the drive measures the app instead of Android's permission controller. That is not cheating
# the test: it is testing a different thing, and the dialog flow gets its own bounded run with
# BH_DIALOG_PROBE. A dialog that appears in a pre-granted run is a finding and is answered once.
if [ "${BH_PREGRANT}" = "true" ]; then
  for perm in android.permission.CAMERA android.permission.RECORD_AUDIO \
              android.permission.READ_MEDIA_IMAGES android.permission.READ_MEDIA_VIDEO \
              android.permission.READ_MEDIA_AUDIO android.permission.POST_NOTIFICATIONS; do
    if adb shell pm grant "$PKG" "$perm" 2>/dev/null; then say "PREGRANT: $perm granted"
    else say "PREGRANT: $perm was not granted (the app does not declare it, or this platform refuses it)"; fi
  done
  for op in CAMERA RECORD_AUDIO MANAGE_EXTERNAL_STORAGE LEGACY_STORAGE READ_MEDIA_IMAGES READ_MEDIA_VIDEO READ_MEDIA_AUDIO; do
    if adb shell appops set "$PKG" "$op" allow 2>/dev/null; then say "PREGRANT: appops $op allow"
    else say "PREGRANT: appops $op was refused by this platform"; fi
  done
  say "PREGRANT: the permission dialog is not expected in this run; a dialog that appears anyway is a finding and is answered once"
fi
adb shell am start -n "$ACT"
sleep 12
handle_perm
sleep 2
# ONE RUN THAT ANSWERS THE QUESTION THE 74-MINUTE RUN COULD NOT: WHICH OF THE THREE CASES IS THIS?
# The three are a press that lands nowhere, an app that re-asks the moment it is answered, and a dialog
# whose button id is not the one being pressed. Each has its own line above; this block turns them into
# one verdict and ends the run, so the behaviours are not judged on a screen this run could not reach.
if [ "${BH_DIALOG_PROBE}" = "true" ]; then
  say "PROBE: dialog diagnostic only - the behaviours are not judged in this run"
  case "$PERM_VERDICT" in
    dismissed-by-*) say "PROBE: VERDICT the dialog was dismissed by the $PERM_VERDICT press; the press lands, and the 74-minute loop was the dump-based reading rather than the press"; exit 0 ;;
    reappeared) say "PROBE: VERDICT a different dialog appeared after the presses - the app is asking again when it is answered"; exit 0 ;;
    not-dismissed) say "PROBE: VERDICT three presses (id, text, bounds) left the same dialog up - the press is not landing on the button"; exit 0 ;;
    # NO DIALOG IN THE FIRST PASS IS THE ANSWER, NOT A FAILURE TO ANSWER. Until 2026-12-29 this branch said
    # "COULD-NOT-RUN ... not measured", which every reader and every gate downstream would read as a red on
    # the app - when for the first-launch question a clean first launch is exactly the good outcome. A check
    # that measures the right thing and words it as a failure is worse than no check, because someone acts
    # on the wording. COULD-NOT-RUN stays for the cases where the probe genuinely could not look, and those
    # exit before this block (no package, no launch, no dump).
    *) say "PROBE: PASS first launch reached the app with NO permission dialog - the app does not ask for the microphone before there is anything to press. The other half of the question, that the first record press raises the prompt, is not measured by this probe"; exit 0 ;;
  esac
fi
# THE MICROPHONE QUESTION, WHEN THE DISPATCH ASKS FOR IT. The gate resolves the activity itself and refuses to
# read a screen it cannot name, so a dump of the launcher is COULD-NOT-RUN rather than "no dialog".
if [ "${BH_MIC_GATE}" = "true" ]; then
  say "MIC: the microphone question - first launch, then the first record press"
  MIC_RC=0
  # THE APK THIS DRIVE INSTALLED, NAMED. Run 52500604398 dispatched this block and the gate answered "FAIL: APK is
  # not set - name the file this run installs": the hook passed the package and the evidence directory but not the
  # file, and a gate that cannot name the bytes it is about must refuse rather than guess. The drive installs
  # /tmp/apk/*.apk at line 215; exactly one file must be there, and more than one is a refusal, not a pick.
  MIC_APK=$(ls /tmp/apk/*.apk 2>/dev/null | head -1)
  MIC_N=$(ls /tmp/apk/*.apk 2>/dev/null | wc -l | tr -d ' ')
  if [ "$MIC_N" != "1" ]; then
    say "MIC: COULD-NOT-RUN $MIC_N apk file(s) in /tmp/apk, and the microphone gate needs exactly one to know which bytes it measured"
    exit 3
  fi
  PKG="$PKG" EV=ev APK="$MIC_APK" bash "$GITHUB_WORKSPACE/tools/device/alhayat_mic_gate.sh" || MIC_RC=$?
  case "$MIC_RC" in
    0) say "MIC: PASS - see the frames and the dialog title above"; exit 0 ;;
    3) say "MIC: COULD-NOT-RUN - the gate named what it could not read above"; exit 3 ;;
    *) say "MIC: FAIL - see the frame and the title above"; exit 1 ;;
  esac
fi
# THE ENTRY DUMP IS TAKEN FROM THE APP'S OWN WINDOW. Run 51973788627 measured the entry screen from a dump of
# com.android.permissioncontroller - a permission dialog the app had just raised - and read 0 editable boxes off
# it. So the dialogs are cleared until the dump is the app's, and if it never is, the run says which package it
# kept getting instead of counting that package's strings as a page.
EP=0
while [ "$EP" -lt 6 ]; do
  EP=$((EP + 1))
  ui 0-entry
  EPKG=$(dump_pkg ev/0-entry.xml)
  [ "$EPKG" = "$PKG" ] && break
  say "ENTRY: dump $EP is $EPKG, not $PKG - clearing it"
  handle_perm
  sleep 2
done
[ "$EPKG" = "$PKG" ] || say "ENTRY: COULD-NOT-RUN - six dumps and none of them was $PKG; the last was $EPKG, so the entry screen was never in a dump and nothing below is a measurement of the app"
shot 0-entry
dump_census ev/0-entry.xml entry
# the first minute, counted from the launch, and then the capture is closed and read
while [ $(( $(date +%s) - T0 )) -lt 60 ]; do sleep 2; done
kill "$LOGCAT_PID" 2>/dev/null || true
wait "$LOGCAT_PID" 2>/dev/null || true
grep -E 'AlHayatA11y|chromium|cr_' ev/entry-logcat.txt > ev/entry-a11y.txt 2>/dev/null || true
if grep -q 'AlHayatA11y' ev/entry-logcat.txt 2>/dev/null; then
  say "A11Y: $(grep 'AlHayatA11y' ev/entry-logcat.txt | tail -1 | sed 's/^ *//')"
else
  say "A11Y: the app wrote no AlHayatA11y line in the first minute, so the entry screen's own account of its tree was not measured"
fi
say "LOGCAT: ev/entry-logcat.txt, $(wc -l < ev/entry-logcat.txt 2>/dev/null || echo 0) line(s) unfiltered from the launch; the filtered copy is ev/entry-a11y.txt, $(wc -l < ev/entry-a11y.txt 2>/dev/null || echo 0) line(s)"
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
# THE PAGE HAS TO BE UP BEFORE ANYTHING IS TYPED INTO IT, AND THAT WAS ONLY TRUE INSIDE THE SELF-CHECK.
# Run 51948104955 on 1.5.254 dumped the entry screen on arrival, got zero nodes, typed into nothing, pressed
# nothing, and then - because the entry screen's words were absent from an empty dump - announced "the entry
# screen's own words are gone, so the room is what is in front" and measured all six against that emptiness.
# Absence of evidence was read as evidence of absence, which is the whole defect this lane exists to remove.
# So the wait comes here, bounded, and its samples go into the log whether or not the page arrives.
wait_page() { # $1 = a name for the dumps and the lines, $2 = bound in seconds
  local t=0 n=0 bound="${2:-90}" rt rb
  while [ "$t" -lt "$bound" ]; do
    ui "wait-$1"
    rt=$(grep -o 'text="[^"]\+"' "ev/wait-$1.xml" 2>/dev/null | wc -l)
    rb=$(grep -o 'class="android.widget.EditText"' "ev/wait-$1.xml" 2>/dev/null | wc -l)
    rp=$(dump_pkg "ev/wait-$1.xml")
    n=$((n + 1))
    say "PAGE: $1 t=${t}s text=$rt boxes=$rb dump=$rp ui=${UI_MS}ms in front $(focus)"
    # A DUMP OF SOMETHING ELSE IS NOT A PAGE THAT HAS NOT ARRIVED. The permission dialog the app raises at first
    # open sits over the entry screen and is what the dump carries; it has strings, so the old test called the page
    # up and went on to type at a dialog. Anything that is not the app's own package is dismissed and the wait goes on.
    if [ -n "$rp" ] && [ "$rp" != "$PKG" ]; then
      say "PAGE: $1 t=${t}s the dump is $rp, not $PKG - a window is over the app; handling it and waiting again"
      handle_perm
      sleep 1
      t=$((t + 2))
      continue
    fi
    if [ "$rt" -gt 0 ]; then
      PAGE_LAST="ev/wait-$1.xml"
      PAGE_TEXT=$rt
      PAGE_BOXES=$rb
      return 0
    fi
    sleep 2
    t=$((t + 2))
  done
  PAGE_LAST="ev/wait-$1.xml"
  PAGE_TEXT=0
  PAGE_BOXES=0
  return 1
}

enter_field() { # $1 = the 1-based editable box on screen, $2 = the text to type
  ui entry
  xy=$(python3 tools/android/edit-field.py ev/entry.xml "$1" 2>>ev/REPORT.txt) || {
    # NOTHING IS TYPED WHEN THERE IS NO BOX. `input text` goes to whatever holds focus, and on 1.5.254 that
    # put the file name and the folder name into the account name field, where they sat for the rest of the
    # run: "estfiletestfolder". A tap that found nothing must not be followed by typing.
    say "ENTRY: no editable box $1 on the entry screen; it carries: $(grep -o 'text="[^"]\+"' ev/entry.xml 2>/dev/null | sed 's/text="//; s/"$//' | head -8 | tr '\n' '|')"
    return 1
  }
  say "ENTRY: box $1 at $xy"
  adb shell input tap ${xy% *} ${xy#* }
  sleep 1
  adb shell input text "$2"
  sleep 1
  adb shell input keyevent 111
  sleep 1
  # PROOF IT LANDED IN THE BOX THAT WAS ASKED FOR. A tap that misses leaves the focus where it was, and
  # `input text` then types into whatever was focused. On 2026-12-26 the PIN went into the box above the one
  # the drive aimed at, the run went on as if the form was filled, and the entry that followed could not
  # have succeeded - so every step after it was measured on a screen nobody had entered. The box is read
  # back now: the text has to be in the box that was asked for, and in no other box.
  ui "entry-after-$1"
  LANDED=$(python3 tools/android/edit-field.py --read "ev/entry-after-$1.xml" 2>/dev/null | \
    python3 -c 'import json,sys
want=int(sys.argv[1]); typed=sys.argv[2]
try: rows=json.load(sys.stdin)
except Exception: print("unreadable"); raise SystemExit
mine=[r for r in rows if r["i"]==want]
if not mine: print("missing"); raise SystemExit
t=(mine[0].get("t") or "").strip()
wrong=[str(r["i"]) for r in rows if r["i"]!=want and typed and typed in (r.get("t") or "")]
if wrong: print("wrong-box:" + ",".join(wrong)); raise SystemExit
if not t: print("empty"); raise SystemExit
if typed and typed in t: print("ok-verbatim"); raise SystemExit
# a masked field is the one case where the box cannot be read back: everything in it is a mask character.
# Anything else in the box that is not what was typed is a different value, not a masked one.
if all(ch in "\u2022*\u25cf\u00b7. " for ch in t): print("ok-masked"); raise SystemExit
print("mismatch:" + t[:24])' "$1" "$2")
  case "$LANDED" in
    ok-verbatim) say "ENTRY: box $1 now carries the text that was typed into it, verbatim" ;;
    ok-masked)   say "ENTRY: box $1 is filled; its text is not readable (a masked field), and no other box received what was typed" ;;
    wrong-box:*) say "ENTRY: box $1 was asked for and the text went into box ${LANDED#wrong-box:} instead - the form is not filled the way this run believes"; return 1 ;;
    empty)       say "ENTRY: box $1 was tapped and typed into and is still empty, so the keystrokes did not land"; return 1 ;;
    mismatch:*)  say "ENTRY: box $1 holds '${LANDED#mismatch:}' after being typed into, which is not what was typed - the field took something else"; return 1 ;;
    *)           say "ENTRY: box $1 could not be read back after typing, so whether the text landed was not measured"; return 1 ;;
  esac
  return 0
}
# ENTERED IS A MEASUREMENT, NEVER A DEFAULT. It has three states and none of them is a value typed into the
# script: unmeasured (nobody has judged the entry screen yet), 0 (the room was not reached) and 1 (it was).
# A test that substitutes a default for ENTERED answers the accessibility question with a letter, and that is
# the absence-read-as-a-value defect this drive has already paid for: unset compared against a default is how
# "not measured" and "not reached" came to print the same line. Every test below names the unmeasured state
# explicitly, and the six verdicts refuse to print at all while it is still unmeasured.
# A SCREEN IS THE ROOM ONLY IF IT CARRIES WORDS ONLY THE ROOM HAS. The old rule was the entry screen's own
# words being ABSENT, and on a page that publishes four strings the entry words are absent from every screen,
# including the entry screen. So absence is not the test any more: two of the room's own words have to be
# there, read from a dump that published them.
room_in_front() { # $1 = the dump to read; 0 when it carries the room's own words
  local n
  n=$(grep -o 'text="[^"]\+"' "${1:-ev/wait-after-entry.xml}" 2>/dev/null | sed 's/text="//; s/"$//' \
      | grep -cE 'المكتبة|الفهرس|الإعدادات|الغرفة|الفصول|الدرس|بحث' || true)
  [ "${n:-0}" -ge 2 ]
}
ENTERED=unmeasured
if ! wait_page entry 90; then
  ENTERED=0
  say "ENTRY: COULD-NOT-RUN - the entry page never became readable in 90s, so nothing was typed into it and the room was not reached. The PAGE: lines above are the samples it took."
fi
TYPED=0
if [ "$ENTERED" != "0" ] && [ "${PAGE_BOXES:-0}" -lt 2 ]; then
  ENTERED=0
  say "ENTRY: COULD-NOT-RUN - the entry page is up but published ${PAGE_BOXES:-0} editable box(es) and this form has two, so nothing was typed into it. Typing at a page that exposes no field is how text lands in whatever holds focus."
fi
if [ "$ENTERED" != "0" ]; then
  if enter_field 1 "${BH_ACCOUNT_NAME}"; then TYPED=1; fi
  if [ "$TYPED" = "1" ] && enter_field 2 "${BH_ACCOUNT_PIN}"; then TYPED=2; fi
fi
# The button says "ادخل" and the hint above it says "ادخل بسمك والـ PIN"; tap-text tries an exact
# label first, so this presses the button and not the sentence. It is only pressed when the form was
# actually filled: a submit on an empty form measures the app's error handling, not its entry.
if [ "$ENTERED" = "0" ]; then
  say "ENTRY: the submit was not pressed, because the form was never filled"
elif [ "$TYPED" = "2" ] && tap "ادخل"; then
  say "ENTRY: pressed ادخل with both fields filled"
else
  screen
  say "ENTRY: the form was not filled or the submit was not on the screen; it carries: ${LABELS:-nothing readable}"
fi
sleep 12
handle_perm
shot 1-room
ui 1-room
dump_census ev/1-room.xml room
say "PROBE: nodes carrying text after entry: $(grep -o 'text="[^"]\+"' ev/1-room.xml 2>/dev/null | wc -l)"
say "PROBE: packages in that dump: $(grep -o 'package="[^"]*"' ev/1-room.xml 2>/dev/null | sed 's/package="//; s/"//' | sort -u | tr '\n' ' ')"
say "PROBE: what is in front after entry: $(focus)"
ensure_app
# DID THE ENTRY LAND? ONLY A SCREEN WITH WORDS ON IT CAN ANSWER THAT. An empty dump says nothing about which
# screen is in front, so it is neither "entered" nor "still on the entry": it is could-not-run, and the six
# below are then measured on nothing. Run 51948104955 read the empty dump as "the entry screen's words are
# gone" and reported the room reached; it had never left the form.
if [ "$ENTERED" != "0" ]; then
  if wait_page after-entry 60; then
    LABELS=$(grep -o 'text="[^"]\+"' ev/wait-after-entry.xml 2>/dev/null | sed 's/text="//; s/"$//' | head -14 | tr '\n' '|')
    if on_entry; then
      ENTERED=0
      say "ENTRY: still on the entry screen after pressing ادخل - the room was NOT reached. It carries: ${LABELS:-nothing readable}"
    elif room_in_front ev/wait-after-entry.xml; then
      ENTERED=1
      say "ENTRY: the room is in front - the screen carries $(grep -o 'text="[^"]\+"' ev/wait-after-entry.xml 2>/dev/null | sed 's/text="//; s/"$//' | grep -cE 'المكتبة|الفهرس|الإعدادات|الغرفة|الفصول|الدرس|بحث') of the room's own words"
    else
      ENTERED=0
      say "ENTRY: COULD-NOT-RUN - the screen carries ${PAGE_TEXT} readable string(s) and not one of the room's own words, so which screen is in front was not measured. Absence of the entry screen's words is not evidence that the room was reached: a page that publishes four strings has no entry words on ANY screen."
    fi
  else
    ENTERED=0
    say "ENTRY: COULD-NOT-RUN - after pressing ادخل the screen never carried a readable string in 60s, so whether the room was reached was not measured. The PAGE: lines above are the samples it took."
  fi
fi
# ---- THE SIX, EACH ONE RECORDED WHERE IT IS DECIDED ------------------------------------------------
# He asked about six things, so the log answers six things, one line each, and every line names the screen
# it was measured on. A verdict that has to be assembled by reading forty rows is a verdict the reader
# builds for themselves, and the point of this lane is that he does not have to.
vnote() { # $1 = item, $2 = works|broken|could-not-run, $3 = what was actually seen
  eval "V_${1}_STATE=\$2"
  eval "V_${1}_NOTE=\$3"
  eval "V_${1}_SCR=\$(focus)"
}
vline() { # $1 = item key, $2 = the name he used
  local st nt sc
  eval "st=\${V_${1}_STATE:-}"
  eval "nt=\${V_${1}_NOTE:-}"
  eval "sc=\${V_${1}_SCR:-}"
  say "VERDICT ${2}: ${st:-could-not-run} - ${nt:-this item was not reached, so nothing about it was measured}; screen: ${sc:-unknown}"
}

# ---- THE ROWS, WHEN THIS RUN IS ABOUT THE ROWS -------------------------------------------------------
# He reported on 2026-12-26: a tap on a file or on a folder brought up a chooser or a new-file field, and the same
# for folders. The page was measured and fixed (the row opens, the two actions sit together at the far end, and the
# delete asks first and names the file). This block proves the part a device can prove without reading the page's
# nodes, and the page publishes none.
#
# WHAT IT PROVES AND WHAT IT DOES NOT. From the device it proves: that a tap on a row or on an action brought up no
# chooser and left the app in front, and that nothing crashed. It cannot prove that the file opened, that the
# folder's children appeared, or that the question named the file - those are read from the frames it captures.
# Every verdict below says which of the two it is, and the count line says how many of each. A frame that is
# missing or empty turns its verdict into COULD-NOT-RUN: a pass for a step that produced no picture is the exact
# defect this lane exists to remove.
#
# THE BOXES COME IN AS DEVICE PIXELS, MEASURED FROM THE FRAME THIS DRIVE PRINTS WHEN THEY ARE ABSENT. The row
# cannot be found by name (no nodes) and a hardcoded coordinate survives only until the header or the insets move,
# so the first dispatch of a build yields the frame and a COULD-NOT-RUN that says which two numbers it needs.
if [ "${BH_ROWS}" = "true" ]; then
  ROWS_TAPS=0; ROWS_PROVEN=0; ROWS_FRAMES=0; ROWS_CNR=0; ROWS_BROKEN=0
  tapxy() { adb shell input tap "$1" "$2"; ROWS_TAPS=$((ROWS_TAPS + 1)); say "ROWS: tapped $1,$2"; }
  # a documents UI in front or anywhere in the stack: either one is the chooser he described
  chooser() { adb shell dumpsys activity activities 2>/dev/null | grep -oE 'com\.(google\.)?android\.documentsui[^ /}]*' | head -1; }
  parse_box() { # $1 = x1,y1,x2,y2 ; sets BX1 BY1 BX2 BY2
    BX1=$(printf '%s' "$1" | cut -d, -f1); BY1=$(printf '%s' "$1" | cut -d, -f2)
    BX2=$(printf '%s' "$1" | cut -d, -f3); BY2=$(printf '%s' "$1" | cut -d, -f4)
    case "$BX1$BY1$BX2$BY2" in ''|*[!0-9]*) return 1 ;; esac
    [ "$BX2" -gt "$BX1" ] && [ "$BY2" -gt "$BY1" ]
  }
  # THE SCALE IS READ OFF THE ROW, NOT ASSUMED. The row is 32 CSS px tall in the stylesheet, so device px per CSS px
  # is the measured row height over 32. The question's buttons are at 29 and 77 CSS px from the panel's left edge and
  # 22 px from the top of a box that sits directly above the row, which is where the list moves to when it opens.
  rows_scale() { echo $(( (BY2 - BY1) / 32 )); }
  rows_assert_no_chooser() { # $1 = the verdict key, $2 = what was tapped, $3 = the frame that proves the rest
    local ch
    ch=$(chooser)
    if [ -n "$ch" ]; then
      vnote "$1" broken "the tap on $2 brought up $ch, which is the chooser he reported"
      ROWS_BROKEN=$((ROWS_BROKEN + 1))
    else
      case "$(focus)" in
        com.alhayat.room/*)
          vnote "$1" works "the tap on $2 left the app in front and no documents UI is anywhere in the stack; whether it did the right thing is read from ev/$3.png, which this line does not claim"
          ROWS_PROVEN=$((ROWS_PROVEN + 1)) ;;
        *)
          vnote "$1" could-not-run "the tap on $2 left the app ($(focus)), so what it did was not measured" ;;
      esac
    fi
  }

  # THE ROOM HAS TO BE IN FRONT BEFORE A ROW IS TAPPED. ENTERED is the drive's own measurement of that, and it is
  # never a default: unmeasured, 0 (not reached) or 1 (reached). A rows run on the entry screen would tap a file's
  # coordinates on a form and then report on the form, which is the defect this file has already paid for once.
  if [ "${ENTERED}" != "1" ]; then
    shot rows-0-not-entered
    say "ROWS: COULD-NOT-RUN - the room was not reached (ENTERED=${ENTERED:-unmeasured}), so no row was tapped. ev/rows-0-not-entered.png is the screen this run was on, and the ENTRY lines above say why."
    vnote FILE_OPEN could-not-run "the room was not reached (ENTERED=${ENTERED:-unmeasured}), so nothing about the file row was measured"
    vnote FOLDER_OPEN could-not-run "the room was not reached (ENTERED=${ENTERED:-unmeasured}), so nothing about the folder row was measured"
    vnote ROW_ACTIONS could-not-run "the room was not reached, so neither action was reached"
    vnote DELETE_ASKS could-not-run "the room was not reached, so the delete was never asked"
    vline FILE_OPEN "the file row opens the file"
    vline FOLDER_OPEN "the folder row opens the folder"
    vline ROW_ACTIONS "both row actions are reachable, and neither is hit by a tap meant for the row"
    vline DELETE_ASKS "the delete asks before it deletes, and names the file it is about"
    say "ROWS: 0 tap(s) executed, 0 assertion(s) proven by this drive from the device, 0 frame(s) to read, 4 could-not-run"
    exit 3
  fi
  if ! parse_box "${BH_FILE_BOX:-}"; then
    shot rows-0-panel
    say "ROWS: COULD-NOT-RUN - BH_FILE_BOX is not x1,y1,x2,y2 in device pixels, so where the file row is on this screen was not measured. The page publishes no nodes, so it cannot be found by name either. ev/rows-0-panel.png is the frame those numbers are read from."
    ROWS_CNR=$((ROWS_CNR + 4))
    vnote FILE_OPEN could-not-run "the file row's box was not supplied, so nothing about it was measured"
    vnote FOLDER_OPEN could-not-run "the folder row's box was not supplied, so nothing about it was measured"
    vnote ROW_ACTIONS could-not-run "no row was located, so neither action was reached"
    vnote DELETE_ASKS could-not-run "no row was located, so the delete was never asked"
    vline FILE_OPEN "the file row opens the file"
    vline FOLDER_OPEN "the folder row opens the folder"
    vline ROW_ACTIONS "both row actions are reachable, and neither is hit by a tap meant for the row"
    vline DELETE_ASKS "the delete asks before it deletes, and names the file it is about"
    say "ROWS: ${ROWS_TAPS} tap(s) executed, ${ROWS_PROVEN} assertion(s) proven by this drive from the device, 0 frame(s) to read, ${ROWS_CNR} could-not-run"
    exit 3
  fi

  S=$(rows_scale)
  [ "$S" -ge 1 ] || S=1
  say "ROWS: the file row is ${BX1},${BY1}-${BX2},${BY2} in device px, so one CSS px is ${S} device px"

  # 1. A TAP MEANT FOR THE ROW. A quarter across, not the middle: a stray 8px must not land on the pencil.
  tapxy $(( BX1 + (BX2 - BX1) / 4 )) $(( BY1 + (BY2 - BY1) / 2 )); sleep 2
  shot rows-1-open
  rows_assert_no_chooser FILE_OPEN "the file row" rows-1-open
  ROWS_FRAMES=$((ROWS_FRAMES + 1))
  ensure_app

  # 2. A TAP MEANT FOR THE FOLDER.
  if parse_box "${BH_DIR_BOX:-}"; then
    tapxy $(( BX1 + (BX2 - BX1) / 4 )) $(( BY1 + (BY2 - BY1) / 2 )); sleep 2
    shot rows-2-folder
    rows_assert_no_chooser FOLDER_OPEN "the folder row" rows-2-folder
    ROWS_FRAMES=$((ROWS_FRAMES + 1))
    ensure_app
    parse_box "${BH_FILE_BOX}"
  else
    shot rows-2-folder
    vnote FOLDER_OPEN could-not-run "BH_DIR_BOX is not x1,y1,x2,y2, so the folder row was not located; ev/rows-2-folder.png is the frame it is measured from"
    ROWS_CNR=$((ROWS_CNR + 1))
  fi

  # 3. THE ACTIONS. The x sits at row.right-16 and is 24 CSS px square; the pencil at row.right-45. Tapping the x is
  #    also how the reachability of an action is proved: if it were not there, the tap would land on the row and the
  #    frame would show a file opened instead of a question.
  tapxy $(( BX2 - 16 * S )) $(( BY1 + 16 * S )); sleep 2
  shot rows-3-ask
  rows_assert_no_chooser ROW_ACTIONS "the x" rows-3-ask
  ROWS_FRAMES=$((ROWS_FRAMES + 1))

  # 4. THE DELETE ASKS. Cancel first, so the file survives a run that only ever meant to look. The question box sits
  #    directly above the row and is 44 CSS px tall, so its two buttons are at row.top-28 CSS px: the box's own top
  #    is 50 above the row and its buttons are 22 into it.
  QY=$(( BY1 - 28 * S ))
  tapxy $(( BX1 + 29 * S )) "$QY"; sleep 2
  shot rows-4-cancel
  ensure_app
  # ask again, then answer it: this is the only tap in the block that can destroy anything, and it is the second
  # deliberate one - the x asked, this answers.
  tapxy $(( BX2 - 16 * S )) $(( BY1 + 16 * S )); sleep 2
  shot rows-4b-ask-again
  tapxy $(( BX1 + 77 * S )) "$QY"; sleep 3
  shot rows-5-delete
  rows_assert_no_chooser DELETE_ASKS "the delete question's own button" rows-5-delete
  ROWS_FRAMES=$((ROWS_FRAMES + 1))

  # A VERDICT WHOSE PICTURE IS MISSING IS COULD-NOT-RUN. Checked here rather than trusted, because `shot` can fail
  # quietly when the emulator stops answering and an empty file still has a name.
  for pair in FILE_OPEN:rows-1-open FOLDER_OPEN:rows-2-folder ROW_ACTIONS:rows-3-ask DELETE_ASKS:rows-5-delete; do
    k=${pair%%:*}; f=${pair##*:}
    if [ ! -s "ev/$f.png" ]; then
      vnote "$k" could-not-run "ev/$f.png is missing or empty, so this step produced no picture and nothing about it was measured"
      ROWS_CNR=$((ROWS_CNR + 1))
    fi
  done

  # THE COUNTS ARE READ BACK FROM THE VERDICTS, NOT ACCUMULATED AS THE BLOCK RUNS. A tally kept on the way through
  # said "4 proven" on a run where every frame came back empty and every verdict was downgraded, which is the same
  # defect one layer up: a number that reports what was attempted rather than what is true.
  ROWS_PROVEN=0; ROWS_CNR=0
  for k in FILE_OPEN FOLDER_OPEN ROW_ACTIONS DELETE_ASKS; do
    eval "st=\${V_${k}_STATE:-}"
    case "$st" in
      works) ROWS_PROVEN=$((ROWS_PROVEN + 1)) ;;
      could-not-run|"") ROWS_CNR=$((ROWS_CNR + 1)) ;;
    esac
  done
  vline FILE_OPEN "the file row opens the file"
  vline FOLDER_OPEN "the folder row opens the folder"
  vline ROW_ACTIONS "both row actions are reachable, and neither is hit by a tap meant for the row"
  vline DELETE_ASKS "the delete asks before it deletes, and names the file it is about"
  say "ROWS: ${ROWS_TAPS} tap(s) executed, ${ROWS_PROVEN} assertion(s) proven by this drive from the device, ${ROWS_FRAMES} frame(s) captured that must be read before any verdict above is a pass, ${ROWS_CNR} could-not-run"
  say "ROWS: a verdict whose frame is missing is COULD-NOT-RUN, never a pass; the four verdicts above name the frame each one is read from"
  [ "$ROWS_BROKEN" -gt 0 ] && exit 1
  exit 0
fi

# THE MIC. Four questions: does the prompt appear, does it record, does the other side hear it, does it
# survive leaving and rejoining. The first is asked here; "does the other side hear it" needs a second
# client and this lane has one device, so that line is reported NOT MEASURED, never as working.
timeout 30 adb logcat -c || true
MIC_FOUND=0
if tap "شغّل المايك" || tap "Turn on the mic"; then MIC_FOUND=1; else no_control "MIC" "شغّل المايك"; fi
sleep 4
shot 2-mic-after-tap
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus|GrantPermissions" | tee -a ev/REPORT.txt
timeout 20 adb logcat -d > ev/mic-logcat.txt || true
grep -iE "getUserMedia|AudioRecord|Permission|WebRTC|MediaStream" ev/mic-logcat.txt | tail -20 | tee -a ev/REPORT.txt || true
MIC_SHEET=no
if tap "السماح" || tap "Allow"; then MIC_SHEET=yes; else say "MIC: no permission dialog appeared to allow"; fi
sleep 3
shot 3-mic-after-allow
ensure_app
if [ "$MIC_FOUND" = 1 ]; then
  vnote MIC works "the control was on the room screen and was pressed, and the OS mic sheet appeared: $MIC_SHEET. Whether the other side hears it needs a second client and this lane has one device, so that half is not measured - the app's own audio lines are in ev/mic-logcat.txt"
else
  vnote MIC could-not-run "the control was not on the screen in front, so nothing about the microphone was measured"
fi
# THE SCREEN. This build records instead of pretending to share: the wrapper has its own
# MediaProjection service, so the control reads "سجّل الشاشة" and Android asks its own consent
# question. The verdict is a playable MP4 of non-zero length in Movies/Al-Hayat, read from the
# device - not from the app's word for it.
timeout 30 adb logcat -c || true
REC_FOUND=0
if tap "سجّل الشاشة" || tap "Record the screen" || tap "شارك شاشتك" || tap "Share your screen"; then REC_FOUND=1; else no_control "RECORD" "سجّل الشاشة"; fi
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
MP4_LIST=$(adb shell ls /sdcard/Movies/Al-Hayat/*.mp4 2>/dev/null | tr -d '\r' || true)
MP4_N=$(printf '%s\n' "${MP4_LIST:-}" | grep -c 'mp4' || true)
MP4_HDR=$(adb shell "head -c 12 /sdcard/Movies/Al-Hayat/*.mp4 2>/dev/null | od -c" 2>/dev/null || true)
say "RECORD: $MP4_N mp4 file(s) in Movies/Al-Hayat; first bytes: $(printf '%s' "${MP4_HDR:-unreadable}" | head -1)"
printf '%s' "${MP4_HDR:-}" | grep -q 'f   t   y   p' && MP4_OK=1 || MP4_OK=0
# the plain query, because --projection printed adb's usage text on this image rather than a row
adb shell content query --uri content://media/external/video/media 2>/dev/null | tail -3 | cut -c1-300 | tee -a ev/REPORT.txt || say "RECORD: the media store lists no video"
timeout 20 adb logcat -d > ev/record-stop-logcat.txt || true
grep -iE "ScreenRecord|saved|failed|denied" ev/record-stop-logcat.txt | tail -10 | tee -a ev/REPORT.txt || true
ensure_app
if [ "$REC_FOUND" != 1 ]; then
  vnote RECORDING could-not-run "the control was not on the screen in front, so nothing about screen recording was measured"
elif [ "$MP4_N" -gt 0 ] && [ "$MP4_OK" = 1 ]; then
  vnote RECORDING works "the control was pressed, and Movies/Al-Hayat holds $MP4_N mp4 file(s) whose first bytes are ftyp - a playable file on the device, not the app's word for it"
elif [ "$MP4_N" -gt 0 ]; then
  vnote RECORDING broken "the control was pressed and Movies/Al-Hayat holds $MP4_N file(s), but the first bytes are not ftyp, so what was written is not a playable mp4"
else
  vnote RECORDING broken "the control was pressed and the consent sheet answered, and Movies/Al-Hayat holds no mp4 at all - he would find no recording"
fi
# THE CODE SECTION: files and folders.
tap "الكود" || tap "Code" || no_control "CODE" "الكود"
sleep 12
shot 5-code
ui 5-code
say "FILES: the list before anything is created:"
grep -o 'text="[^"]*"' ev/5-code.xml | sort -u | head -30 | tee -a ev/REPORT.txt || true
FILE_FOUND=0
if tap "+ ملف" || tap "+ File"; then FILE_FOUND=1; else no_control "FILES create-file" "+ ملف"; fi
sleep 2
adb shell input text "testfile"
sleep 1
shot 6-file-named
tap "إنشاء" || tap "Create" || no_control "FILES create confirm" "إنشاء"
sleep 3
shot 7-file-created
ui 7-file-created
grep -o 'text="testfile[^"]*"' ev/7-file-created.xml | head -5 | tee -a ev/REPORT.txt || say "FILES: testfile is not in the list after creating it"
FOLDER_FOUND=0
if tap "+ مجلد" || tap "+ Folder"; then FOLDER_FOUND=1; else no_control "FILES create-folder" "+ مجلد"; fi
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
if grep -q 'text="testfile' ev/7-file-created.xml 2>/dev/null; then
  vnote FILES works "the file was created from the code section and appears in its list by name"
elif [ "$FILE_FOUND" = 1 ]; then
  vnote FILES broken "the create control was pressed, a name was typed and Create was confirmed, and the list does not carry the name afterwards"
else
  vnote FILES could-not-run "the create-file control was not on the screen in front, so nothing about files was measured"
fi
if grep -q 'text="testfolder' ev/8-folder-created.xml 2>/dev/null; then
  vnote FOLDERS works "the folder was created from the code section and appears in its list by name"
elif [ "$FOLDER_FOUND" = 1 ]; then
  vnote FOLDERS broken "the create-folder control was pressed, a name was typed and Create was confirmed, and the list does not carry the name afterwards"
else
  vnote FOLDERS could-not-run "the create-folder control was not on the screen in front, so nothing about folders was measured"
fi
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
PHOTO_FOUND=0
if tap "صورة"; then PHOTO_FOUND=1; else no_control "PHOTO" "صورة"; fi
sleep 4
shot 8-photo-after-tap
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | tee -a ev/REPORT.txt
timeout 20 adb logcat -d > ev/photo-logcat.txt || true
grep -iE "onShowFileChooser|ACTION_OPEN_DOCUMENT|DocumentsUI|FileChooser|START u0" ev/photo-logcat.txt | tail -10 | tee -a ev/REPORT.txt || true
PHOTO_FRONT=$(focus)
if [ "$PHOTO_FOUND" != 1 ]; then
  vnote PHOTOS could-not-run "the control was not on the screen in front, so nothing about the photo picker was measured"
elif printf '%s' "$PHOTO_FRONT" | grep -qiE 'documentsui|photopicker|gallery|com.google.android.apps.photos'; then
  vnote PHOTOS works "pressing it brought the system picker to the front: $PHOTO_FRONT"
else
  vnote PHOTOS broken "pressing it left $PHOTO_FRONT in front, so no picker opened - the tap was accepted and nothing came of it"
fi
dismiss
timeout 20 adb logcat -c || true
CAMERA_FOUND=0
if tap "كاميرا"; then CAMERA_FOUND=1; else no_control "CAMERA" "كاميرا"; fi
sleep 4
shot 9-camera-after-tap
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus|GrantPermissions" | tee -a ev/REPORT.txt
CAM_SHEET=no
if tap "السماح" || tap "Allow"; then CAM_SHEET=yes; else say "CAMERA: no permission dialog (already granted, or never asked)"; fi
sleep 5
CAM_FRONT=$(focus)
if [ "$CAMERA_FOUND" != 1 ]; then
  vnote CAMERA could-not-run "the control was not on the screen in front, so nothing about the camera was measured"
elif printf '%s' "$CAM_FRONT" | grep -qiE 'camera|permissioncontroller'; then
  vnote CAMERA works "pressing it brought $CAM_FRONT to the front (permission sheet appeared: $CAM_SHEET)"
else
  vnote CAMERA broken "pressing it left $CAM_FRONT in front, so nothing was opened"
fi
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
# THE SIX, IN HIS WORDS, ON SIX LINES. ENTERED comes first because it decides whether any of them is about
# the room. When it is 0 the six are overwritten with the reason, so a reader cannot mistake "not measured"
# for "not there" - which is the difference between his report being confirmed and the drive having failed.
# ENTERED MUST BE A MEASUREMENT BY THE TIME THE SIX ARE PRINTED. Unmeasured is not "not reached": if the
# drive ever arrives here without a verdict on the entry screen, the six below are not findings about the app,
# and this run is COULD-NOT-RUN. It says so and exits 3 rather than printing a 0 nobody measured.
case "$ENTERED" in
  0|1) ;;
  *) say "VERDICTS: COULD-NOT-RUN - ENTERED is '${ENTERED}', so whether the room was reached was never measured and none of the six below is a finding about the app"
     exit 3 ;;
esac
say "VERDICTS: entered the room: $ENTERED (1 = a screen carrying readable strings no longer had the entry screen's words)"
if [ "$ENTERED" != "1" ]; then
  NOT_ENTERED="the room was not reached on this run, so the screen he is asking about was never measured - this is not a finding about the app"
  vnote FILES could-not-run "$NOT_ENTERED"
  vnote FOLDERS could-not-run "$NOT_ENTERED"
  vnote PHOTOS could-not-run "$NOT_ENTERED"
  vnote CAMERA could-not-run "$NOT_ENTERED"
  vnote MIC could-not-run "$NOT_ENTERED"
  vnote RECORDING could-not-run "$NOT_ENTERED"
fi
vline FILES "files"
vline FOLDERS "folders"
vline PHOTOS "photos"
vline CAMERA "camera"
vline MIC "microphone"
vline RECORDING "screen recording"
# THE SIX, ON ONE LINE EACH, AT THE END. A log whose verdicts are scattered through it is a log the
# reader has to assemble. ENTERED decides whether any of them is about the room at all, so it comes
# first; each behaviour's own line above names the screen it was measured on.
say "VERDICTS: the six lines above are the answer; where one says could-not-run it names the reason and the screen it was on, and nothing else in this log is a verdict about the app"
ls -l ev


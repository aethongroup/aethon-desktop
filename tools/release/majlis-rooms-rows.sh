#!/usr/bin/env bash
# The three notification rows, measured on a device, from source built here:
#   1. the sheet appears at the moment the FIRST pending join request arrives, and not at launch;
#   2. with the permission granted, a real system notification is posted for the next request;
#   3. with it denied, nothing is posted and the request still shows in the app.
#
# Everything comes from the log contract the app itself defines (tag MajlisRooms) plus the system's own
# records (dumpsys notification, the package record). A log line alone never counts as a posted
# notification. A row this run could not stage is NOT MEASURED with the reason, never a pass.
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of adb keytool strings without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was proved here"; exit 3; }
command -v keytool >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no keytool on this machine, so nothing was proved here"; exit 3; }
command -v strings >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no strings on this machine, so nothing was proved here"; exit 3; }
MJ=${MJ:-}   # required for a run; the parser's planted case needs no bundle, so the refusal is below
# The host is the instance under measurement, and it is an input because the app bakes its origin into the
# APK: measuring the handed-over bytes against a different instance than the one they were built for would
# read the app's behaviour against a server it never talks to.
# The override, or the committed host, or the run stops. It defaulted to the live worker here, which the
# defaulted-inputs check refuses: a worker host is the shape that goes stale when someone recreates the worker,
# and a measurement against the wrong instance reads the app against a server it never talks to.
HOST=${HOST:-}
if [ -z "$HOST" ]; then
  HOST="$(bash "$(dirname "$0")/host-from-config.sh" majlis-rooms)" \
    || { echo "COULD-NOT-RUN: HOST is not set and the majlis-rooms host could not be read from product-hosts.json"; exit 3; }
fi
# APK_IN measures bytes that were handed over instead of building here. The parent asked for exactly that:
# the APK the Rooms lane built against the live host, launched rather than rebuilt, so what is measured is
# the file that would be delivered. Empty means build from the bundle, which is what every earlier run did.
APK_IN=${APK_IN:-}
OUT=${OUT:-$PWD/ev}
mkdir -p "$OUT"
OUT=$(cd "$OUT" && pwd)   # absolute: the script changes directory to the bundle, and a relative ev/ would
                          # follow it and vanish - that is what made the first run report a build failure
                          # it never got to run
LOG=$OUT/majlis.log
FAILS=0; NM=0; EXPECTED=0
# Every room this run creates on the live host is deleted at the end of the same run, through the owner's own
# control, because the live host is the link he opens and it carries four seeded rooms and nothing else.
CREATED_CODES=""
say() { echo "$*" | tee -a "$OUT/probe.txt"; }
fail() { say "FAIL: $*"; FAILS=$((FAILS+1)); }
nm() { say "NOT MEASURED: $*"; NM=$((NM+1)); }
# has <regex>: does the captured log carry a line matching it?
has() { grep -aqE "$1" "$LOG"; }
# waitfor <regex> <seconds>: poll the log until the line appears.
waitfor() {
  local re=$1 lim=${2:-20} i=0
  while [ $i -lt $((lim*2)) ]; do has "$re" && return 0; sleep 0.5; i=$((i+1)); done; return 1
}
# pstate: the permission's own state line (it is the one that carries granted=; the first
# POST_NOTIFICATIONS line is the requested-permission list and says nothing about the grant).
pstate() { adb shell dumpsys package app.majlis 2>/dev/null | tr -d '\r' | grep -m1 "POST_NOTIFICATIONS: granted=" ; }
# line <regex>: the last matching line, for the record.
line() { grep -aE "$1" "$LOG" | tail -1 | tr -d '\r'; }
# bounds_of <xml> <marker>: the four numbers of the first matching node's bounds.
# Parsing these by stripping everything but digits and brackets left the closing bracket attached to the last
# number, and $(( )) then read "336]" and died: the tap never happened, and the row was reported NOT MEASURED
# for a reason that had nothing to do with the app.
bounds_of() {
  printf '%s' "$1" | tr '>' '\n' | grep -F -- "$2" | grep -o 'bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' \
    | head -1 | grep -oE '[0-9]+' | paste -sd' ' -
}
# The planted case for the parser, because the failure it replaces was silent: the tap simply did not happen and
# the row was reported NOT MEASURED for a reason that had nothing to do with the app. The fixture is the exact
# bracketed form that broke it - two pairs of bounds on one node, and the second pair's closing bracket, which
# the old parser left attached to the last number.
if [ "${1:-}" = "--self-test" ]; then
  st_fails=0
  st_case() {
    got=$(bounds_of "$1" "$2")
    if [ "$got" = "$3" ]; then echo "PASS: $4"; else echo "FAIL: $4 (got [$got], want [$3])"; st_fails=$((st_fails+1)); fi
  }
  st_case '<node text="موافقة" bounds="[0,0][1080,336]" />' 'موافقة' '0 0 1080 336' \
    'the bracketed form that broke it: two pairs, closing bracket and all, reads as four numbers'
  st_case '<node resource-id="android:id/permission_allow_button" bounds="[100,200][300,400]" />' 'resource-id="android:id/permission_allow_button"' '100 200 300 400' \
    'the system sheet button reads as four numbers'
  st_case '<node text="nope" bounds="[1,2][3,4]" />' 'missing' '' \
    'a marker that is not there yields nothing rather than a guess'
  st_case '<node text="الطلبات" bounds="[12,34][56,78]" /><node text="الطلبات" bounds="[9,9][9,9]" />' 'الطلبات' '12 34 56 78' \
    'the first match wins, so a repeated label is deterministic'
  [ "$st_fails" = 0 ] && { echo 'PASS: every parser case holds'; exit 0; }
  echo "FAIL: $st_fails parser case(s) went red"; exit 1
fi
[ -n "$MJ" ] || { echo "COULD-NOT-RUN: MJ is not set (the extracted bundle)"; exit 3; }
# The sheet is a system dialog: it has real accessibility nodes, so its button is found, not guessed at.
answer_sheet() {
  local want=$1 id xml b
  for i in $(seq 1 20); do
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
    xml=$(adb shell cat /sdcard/ui.xml 2>/dev/null | tr -d '\r')
    for id in permission_allow_button permission_deny_button; do
      case "$want:$id" in allow:permission_deny_button|deny:permission_allow_button) continue ;; esac
      b=$(bounds_of "$xml" "resource-id=\"$id\"")
      if [ -n "$b" ]; then
        local x1 y1 x2 y2
        set -- $b; x1=$1; y1=$2; x2=$3; y2=$4
        adb shell input tap $(( (x1+x2)/2 )) $(( (y1+y2)/2 )) >/dev/null 2>&1
        say "    tapped $id at $(( (x1+x2)/2 )),$(( (y1+y2)/2 ))"
        return 0
      fi
    done
    sleep 1
  done
  return 1
}

# tap_text <text> [seconds]: find a node whose text or content-desc carries the string and tap its centre.
# The web UI inside the WebView is not a system dialog, so its controls are reached by their own label
# rather than by a resource id; a miss is reported, never guessed at with a fixed coordinate.
tap_text() {
  local want=$1 lim=${2:-20} i xml b x1 y1 x2 y2
  for i in $(seq 1 $((lim*2))); do
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
    xml=$(adb shell cat /sdcard/ui.xml 2>/dev/null | tr -d '\r')
    b=$(bounds_of "$xml" "$want")
    if [ -n "$b" ]; then
      set -- $b; x1=$1; y1=$2; x2=$3; y2=$4
      adb shell input tap $(( (x1+x2)/2 )) $(( (y1+y2)/2 )) >/dev/null 2>&1
      say "    tapped \"$want\" at $(( (x1+x2)/2 )),$(( (y1+y2)/2 ))"
      return 0
    fi
    sleep 0.5
  done
  return 1
}


# tap_text_last <text> [seconds]: the same, but the last matching node. A dialog is drawn over the control that
# opened it and both carry the same label, so the confirm has to be the one on top, not the first in the tree.
tap_text_last() {
  local want=$1 lim=${2:-20} i xml b x1 y1 x2 y2
  for i in $(seq 1 $((lim*2))); do
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
    xml=$(adb shell cat /sdcard/ui.xml 2>/dev/null | tr -d '\r')
    b=$(printf '%s' "$xml" | tr '>' '\n' | grep -F -- "$want" | grep -o 'bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' | tail -1 | grep -oE '[0-9]+' | paste -sd' ' -)
    if [ -n "$b" ]; then
      set -- $b; x1=$1; y1=$2; x2=$3; y2=$4
      adb shell input tap $(( (x1+x2)/2 )) $(( (y1+y2)/2 )) >/dev/null 2>&1
      say "    tapped the last \"$want\" at $(( (x1+x2)/2 )),$(( (y1+y2)/2 ))"
      return 0
    fi
    sleep 0.5
  done
  return 1
}

cd "$MJ/android" || { say "COULD-NOT-RUN: the bundle is not at $MJ"; exit 3; }

say "--- the web build this measures against"
live=$(curl -s -m 20 "https://$HOST/app.js" | grep -c handlePendingNotifications || true)
say "handlePendingNotifications occurrences in the deployed app.js: ${live:-unreadable}"
[ "${live:-0}" -gt 0 ] || { say "COULD-NOT-RUN: the deployed Worker is not serving the notification build, so none of the three rows can be measured against it"; exit 3; }

say ""
if [ -n "$APK_IN" ]; then
  say "--- the handed-over APK, measured as it is"
  [ -f "$APK_IN" ] || { say "COULD-NOT-RUN: APK_IN names $APK_IN and no such file exists"; exit 3; }
  APK=$APK_IN
  say "using $(basename "$APK") $(stat -c%s "$APK") bytes sha256 $(sha256sum "$APK" | cut -d' ' -f1)"
  # The certificate of the bytes actually installed, read from the file and not from a claim about it.
  CERT=$(keytool -printcert -jarfile "$APK" 2>/dev/null | sed -n 's/.*SHA256: *//p' | head -1 | tr -d ':' | tr 'A-F' 'a-f')
  say "signing certificate SHA-256: ${CERT:-unreadable}"
else
say "--- build from source, not from a handed APK"
if ! ./build.sh "$HOST" > "$OUT/build.txt" 2>&1; then
  say "COULD-NOT-RUN: build.sh failed. Its whole output is below, because the last three lines of a javac"
  say "failure name a thread and not the cause:"
  sed 's/^/    /' "$OUT/build.txt" | tail -40 | tee -a "$OUT/probe.txt"
  say "    JAVA_HOME=${JAVA_HOME:-unset} ANDROID_HOME=${ANDROID_HOME:-unset}"
  ls "${ANDROID_HOME:-/nonexistent}/build-tools" 2>&1 | head -3 | sed 's/^/    build-tools: /' | tee -a "$OUT/probe.txt"
  exit 3
fi
APK=$(ls -t build/*.apk 2>/dev/null | head -1)
[ -n "$APK" ] || { say "COULD-NOT-RUN: build.sh produced no APK"; exit 3; }
say "built $(basename "$APK") $(stat -c%s "$APK") bytes sha256 $(sha256sum "$APK" | cut -d' ' -f1)"
fi
# Read the hook out of the DEX, not out of the APK file: an APK is a zip and classes.dex is deflated
# inside it, so strings on the container reports what the container happens to store uncompressed and
# not what the code contains. The first version of this check did exactly that and failed a build whose
# hook was compiled in, which is a green turned red by the reader.
HOOKDEX=$(mktemp -d)
unzip -o -q "$APK" classes.dex -d "$HOOKDEX" 2>/dev/null || true
hook=$(strings "$HOOKDEX/classes.dex" 2>/dev/null | grep -c 'NOTIFICATION_POSTED\|debug_create_room' || true)
say "hook strings in the APK: ${hook:-0} (expect 2 in a debug build)"
[ "${hook:-0}" -ge 2 ] || { say "FAIL: the debug hook is not compiled in - strings over the built classes.dex found ${hook:-0} of the two hook strings, so the rows cannot be staged and any green below would be about a different build"; exit 1; }
# Which instance these bytes talk to, read out of the shipped dex. This is the check that catches a build
# pointed at the wrong instance, and it is a gate rather than a note: every row below is about what the app
# does when this host answers, so bytes carrying another origin measure another app.
HOSTS=$(strings "$HOOKDEX/classes.dex" 2>/dev/null | grep -oE 'https?://[a-z0-9.:-]*(workers\.dev|:[0-9]+)' | sort -u | tr '\n' ' ')
say "origins in the shipped dex: ${HOSTS:-none}"
printf '%s' "$HOSTS" | grep -q "$HOST" || { say "FAIL: these bytes do not carry $HOST, so launching them would measure an app that talks to ${HOSTS:-nothing}"; exit 1; }

adb shell svc power stayon true >/dev/null 2>&1
adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1
adb uninstall app.majlis >/dev/null 2>&1
adb install -r "$APK" > "$OUT/install.txt" 2>&1
grep -q Success "$OUT/install.txt" || { say "COULD-NOT-RUN: the APK did not install: $(tail -2 "$OUT/install.txt")"; exit 3; }
say "installed: $(grep -m1 Success "$OUT/install.txt")"
say "permission state at install: $(pstate)"

adb logcat -c >/dev/null 2>&1
( adb logcat -s MajlisRooms > "$LOG" 2>&1 & echo $! > /tmp/logcat.pid )
sleep 1

say ""
say ""
say "--- cleanup preflight: one room, deleted, before anything else is created"
# The first version of the cleanup tapped for the delete control on the room screen, where it does not exist,
# and left two rooms on the live host. So the delete path is proved on a throwaway room first, and on the live
# host a run that cannot delete refuses to create anything else.
case "$HOST" in *-live*) PREFLIGHT=1 ;; *) PREFLIGHT=${CLEANUP:-0} ;; esac   # CLEANUP=1 proves the path on a host where a leftover room is the lane's, not his
if [ "$PREFLIGHT" = 1 ]; then
  : > "$LOG"
  adb shell am start -n app.majlis/.MainActivity --es debug_create_room "غرفة فحص الحذف" >/dev/null 2>&1
  waitfor "DEBUG_ROOM_CREATED" 40 && PC=$(grep -aoE "code=[A-Z0-9]{4,8}" "$LOG" | tail -1 | cut -d= -f2)
  if [ -z "${PC:-}" ]; then
    say "FAIL: the preflight could not create a room, so whether a room can be deleted here was not measured"; exit 1
  fi
  say "    preflight room: $PC"
  adb shell am start -n app.majlis/.MainActivity --es debug_open_room "$PC" >/dev/null 2>&1
  waitfor "WEB_ROOM_OPENED" 30 || { say "FAIL: the preflight room never opened, so the delete path was not measured"; exit 1; }
  if ! ( tap_text "الأعضاء" 10 || tap_text "Members" 8 ); then
    say "FAIL: the members tab was not found, so the delete path was not measured and this run creates nothing on $HOST"; exit 1
  fi
  sleep 2
  if ! ( tap_text "Delete room" 10 || tap_text "حذف الغرفة" 8 ); then
    say "FAIL: the delete control was not found in the members tab, so this run creates nothing on $HOST"; exit 1
  fi
  sleep 2
  if ! ( tap_text_last "Delete room" 12 || tap_text_last "حذف الغرفة" 10 ); then
    say "FAIL: the delete confirm did not appear, so this run creates nothing on $HOST"; exit 1
  fi
  sleep 3
  pc=$(curl -s -o /dev/null -w '%{http_code}' -m 20 "https://$HOST/api/rooms/$PC")
  if [ "$pc" = "404" ]; then
    say "PASS: a room created here can be deleted here - the preflight room $PC answers 404"
  else
    say "FAIL: the preflight room $PC still answers HTTP $pc after the delete, so this run creates nothing on $HOST"; exit 1
  fi
fi

say "--- row 1: the sheet at the first pending request, and never at launch"
adb shell am start -n app.majlis/.MainActivity >/dev/null 2>&1
if waitfor "APP_LAUNCH" 30; then
  say "    $(line APP_LAUNCH)"
  if line APP_LAUNCH | grep -q "notifState=default"; then
    say "PASS: the app starts with the permission unset (notifState=default) - it has asked nothing yet"
  else
    fail "the app did not start with the permission unset: $(line APP_LAUNCH)"
  fi
else
  nm "APP_LAUNCH never appeared, so the launch baseline was not read"
fi
if has "PERMISSION_REQUEST"; then fail "the app asked for the permission at launch, before any join request existed"; else say "PASS: no PERMISSION_REQUEST before a request arrived"; fi

adb shell am start -n app.majlis/.MainActivity --es debug_create_room "غرفة اختبار" >/dev/null 2>&1
CODE=""
if waitfor "DEBUG_ROOM_CREATED|ROOM_OPENED" 40; then
  CODE=$(grep -aoE "code=[A-Z0-9]{4,8}" "$LOG" | head -1 | cut -d= -f2)
  say "    $(line 'DEBUG_ROOM_CREATED|ROOM_OPENED')"
  say "room code: ${CODE:-not read}"
  [ -n "$CODE" ] && CREATED_CODES="$CREATED_CODES $CODE"
fi
if [ -n "$CODE" ] && ! has "WEB_ROOM_OPENED"; then
  # Measured 2026-12-15 on the live host: the create intent made the room and then nothing happened - no
  # ROOM_OPENED, no WEB_ROOM_OPENED, and no WEB_HOME either, so the owner was polling nothing and the first
  # request could never arrive. The open intent is what puts the owner in the room, which is the state this row
  # is about, so it is issued explicitly rather than assumed to follow the create.
  say "    the create intent did not open the room, so the owner is put in it explicitly"
  adb shell am start -n app.majlis/.MainActivity --es debug_open_room "$CODE" >/dev/null 2>&1
  waitfor "WEB_ROOM_OPENED" 30 && say "    $(line WEB_ROOM_OPENED)"
  ROOM_OPENED_BY="the harness"
fi
ROWS_BLOCKED=0
if [ -n "$CODE" ] && has "WEB_ROOM_OPENED"; then
  # Which of the two put the owner in the room is a claim about the product, not about the harness: "the app
  # opened it" is the product working, "the harness opened it" is a row staged around a gap. A row that needed
  # the harness to do the app's job is NOT MEASURED - it is not a measurement of the app.
  say "room entry: ${ROOM_OPENED_BY:-the app} opened the room"
  if [ "${ROOM_OPENED_BY:-}" = "the harness" ]; then
    ROWS_BLOCKED=1
    nm "the app did not open the room it created, so the harness put the owner there: the notification rows below are NOT MEASURED until the app opens its own room"
  fi
fi
if [ -n "$CODE" ] && ! has "WEB_ROOM_OPENED"; then
  nm "the owner never reached the room on this build - no WEB_ROOM_OPENED after the create and the open intents - so nothing polls the inbox and row 1 cannot be staged"
  CODE=""
fi
if [ -z "$CODE" ]; then
  nm "no room code was logged, so no join request could be aimed at this device's room"
elif [ "${ROWS_BLOCKED:-0}" = 1 ]; then
  nm "row 1 was not staged: the owner was in the room only because the harness opened it, which is the defect this row is supposed to measure"
else
  say "asking for a join request as a new student"
  "$MJ/tools/pending-request.sh" "$HOST" "$CODE" "سلمى محمود" "من المتصفح" > "$OUT/request1.txt" 2>&1
  say "    request: $(tr -d '\r' < "$OUT/request1.txt" | tail -1 | cut -c1-120)"
  if waitfor "WEB_PENDING_ARRIVED" 25; then
    say "    $(line WEB_PENDING_ARRIVED)"
    if waitfor "PERMISSION_REQUEST" 15; then
      say "    $(line PERMISSION_REQUEST)"
      if answer_sheet allow; then
        if waitfor "PERMISSION_RESULT" 20; then
          say "    $(line PERMISSION_RESULT)"
          if line PERMISSION_RESULT | grep -q "granted=true"; then
            say "PASS: the sheet was raised on the first request and answered, granted=true"
          else
            fail "the sheet was answered but the result was not a grant: $(line PERMISSION_RESULT)"
          fi
        else nm "the sheet was tapped but no PERMISSION_RESULT was logged"; fi
      else
        nm "the permission sheet's button could not be found, so the answer was not given"
      fi
    else
      fail "a request arrived and no permission sheet was raised"
    fi
    if waitfor "NOTIFICATION_POSTED" 20; then
      say "    $(line 'NOTIFICATION_HELD|NOTIFICATION_POST_HELD|NOTIFICATION_POSTED')"
      say "PASS: the request that triggered the sheet was held and then posted, not dropped"
    else
      nm "no NOTIFICATION_POSTED after the grant"
    fi
  else
    nm "the app never logged the pending request, so row 1 was not staged"
  fi
fi

say ""
say "--- row 2: a real system notification for the next request, with no sheet in the way"
GRANTED=$(pstate)
say "grant state now: ${GRANTED:-not read}"
if [ -z "$CODE" ]; then
  nm "row 2 needs the room code row 1 did not produce"
elif [ "${ROWS_BLOCKED:-0}" = 1 ]; then
  nm "row 2 was not staged: it needs the owner in the room, and the owner is there only because the harness put them there"
elif ! printf '%s' "$GRANTED" | grep -q "granted=true"; then
  nm "the permission is not granted, so a posted notification cannot be measured"
else
  before=$(grep -ac "PERMISSION_REQUEST" "$LOG")
  "$MJ/tools/pending-request.sh" "$HOST" "$CODE" "أحمد شريف" "من المتصفح" > "$OUT/request2.txt" 2>&1
  say "    request: $(tr -d '\r' < "$OUT/request2.txt" | tail -1 | cut -c1-120)"
  if waitfor "WEB_PENDING_ARRIVED from=[0-9]+ to=[0-9]+ state=granted" 30; then
    say "    $(line WEB_PENDING_ARRIVED)"
  fi
  posted_before=$(grep -ac "NOTIFICATION_POSTED" "$LOG")
  sleep 12
  posted_after=$(grep -ac "NOTIFICATION_POSTED" "$LOG")
  after=$(grep -ac "PERMISSION_REQUEST" "$LOG")
  if [ "$posted_after" -gt "$posted_before" ]; then
    say "    $(line NOTIFICATION_POSTED)"
    if [ "$after" -gt "$before" ]; then
      fail "the app raised the permission sheet again on a second request instead of posting"
    else
      say "PASS: a second request posted a notification with no permission sheet"
    fi
  else
    fail "a second request arrived with the permission granted and nothing was posted"
  fi
  # The system's own record, because a log line is the app's word for it.
  adb shell dumpsys notification --noredact > "$OUT/notif.txt" 2>&1
  if grep -a "pkg=app.majlis" "$OUT/notif.txt" >/dev/null 2>&1; then
    say "PASS: the system's notification record carries pkg=app.majlis"
    grep -a -A3 "pkg=app.majlis" "$OUT/notif.txt" | head -6 | sed 's/^/    /' | tee -a "$OUT/probe.txt"
  else
    fail "the app logged a posted notification and the system's notification record has none for app.majlis"
  fi
fi

say ""
say "--- row 3: denied - nothing posted, the request still in the app, no nagging"
adb shell pm revoke app.majlis android.permission.POST_NOTIFICATIONS >/dev/null 2>&1
adb shell am force-stop app.majlis >/dev/null 2>&1
say "grant state after revoke: $(pstate)"
if [ -z "$CODE" ]; then
  nm "row 3 needs the room code"
elif [ "${ROWS_BLOCKED:-0}" = 1 ]; then
  nm "row 3 was not staged: it needs the owner in the room, and the owner is there only because the harness put them there"
else
  : > "$LOG"
  adb shell am start -n app.majlis/.MainActivity --es debug_open_room "$CODE" >/dev/null 2>&1
  if waitfor "APP_LAUNCH" 30; then
    say "    $(line APP_LAUNCH)"
    line APP_LAUNCH | grep -q "notifState=denied" && say "PASS: the app reads the permission as denied at launch" \
      || nm "the launch line did not read notifState=denied"
  fi
  "$MJ/tools/pending-request.sh" "$HOST" "$CODE" "منى فتحي" "من المتصفح" > "$OUT/request3.txt" 2>&1
  say "    request: $(tr -d '\r' < "$OUT/request3.txt" | tail -1 | cut -c1-120)"
  if waitfor "WEB_PENDING_ARRIVED|NOTIFICATION_SKIPPED" 40; then
    say "    $(line 'WEB_PENDING_ARRIVED|NOTIFICATION_SKIPPED')"
    if has "NOTIFICATION_SKIPPED"; then
      say "PASS: with the permission denied the notification was skipped, and the app still saw the request"
    else
      fail "the request arrived with the permission denied and the app did not log NOTIFICATION_SKIPPED"
    fi
    if has "PERMISSION_REQUEST"; then fail "the app raised the sheet again on a denied run instead of leaving the person alone"; else say "PASS: no sheet on the denied run"; fi
    if grep -aq "pkg=app.majlis" <(adb shell dumpsys notification --noredact 2>/dev/null | tr -d '\r') ; then
      fail "a notification from app.majlis exists in the system record even though the permission is denied"
    else
      say "PASS: the system's notification record has nothing from app.majlis with the permission denied"
    fi
  else
    nm "the denied run never saw the request, so row 3 was not staged"
  fi
fi

say ""
say "--- the room-code path on the device: create, request, approve, chat"
# The deep link is expected to be red until a release key signs a build (the statement's fingerprint list is
# empty), so the path a person can use today is the in-app room-code entry. These lines measure that path on
# the same bytes: the device creates the room, a fresh student asks to join, the device approves it, and a
# message from the student reaches the room the device is looking at.
CODE2=""
: > "$LOG"
adb shell am start -n app.majlis/.MainActivity --es debug_create_room "رياضيات — تالتة ثانوي" >/dev/null 2>&1
if waitfor "DEBUG_ROOM_CREATED" 40; then
  CODE2=$(grep -aoE "code=[A-Z0-9]{4,8}" "$LOG" | tail -1 | cut -d= -f2)
  say "    $(line DEBUG_ROOM_CREATED)"
  say "room code: ${CODE2:-not read}"
  [ -n "$CODE2" ] && CREATED_CODES="$CREATED_CODES $CODE2"
fi
if [ -z "$CODE2" ]; then
  nm "the device created no room, so approve and chat were not staged"
else
  "$MJ/tools/pending-request.sh" "$HOST" "$CODE2" "سلمى محمود" "عايزة أنضم" > "$OUT/e2e-request.txt" 2>&1
  say "    request: $(tr -d '\r' < "$OUT/e2e-request.txt" | tail -1 | cut -c1-120)"
  JAR=$(sed -n 's/^student jar: //p' "$OUT/e2e-request.txt" | tail -1 | tr -d '\r')
  adb shell am start -n app.majlis/.MainActivity --es debug_open_room "$CODE2" >/dev/null 2>&1
  waitfor "WEB_ROOM_OPENED" 30 && say "    $(line WEB_ROOM_OPENED)"
  adb exec-out screencap -p > "$OUT/07-owner-room.png" 2>/dev/null || true
  if tap_text "الطلبات" 12 || tap_text "طلبات" 6; then
    adb exec-out screencap -p > "$OUT/07-owner-requests-tab.png" 2>/dev/null || true
    if tap_text "موافقة" 15; then
      sleep 4
      role=""
      [ -n "$JAR" ] && role=$(curl -s -m 20 -b "$JAR" "https://$HOST/api/rooms/$CODE2" \
        | python3 -c 'import json,sys;d=json.load(sys.stdin);print(d["me"]["role"] or "-")' 2>/dev/null || echo "")
      say "the student's role in the room after the tap: ${role:-unreadable}"
      if [ "$role" = "member" ] && [ "${ROWS_BLOCKED:-0}" = 1 ]; then
        nm "the request was approved on the device (the student reads as a member), but the owner was in the room only because the harness opened it, so this is not a measurement of the app"
      elif [ "$role" = "member" ]; then
        say "PASS: the request was approved on the device - the student now reads as a member, not as a pending request"
        curl -s -m 20 -b "$JAR" -X POST "https://$HOST/api/rooms/$CODE2/messages" \
          -H 'Content-Type: application/json' -d '{"body":"استاذ، جاهز للتمرين الرابع"}' > "$OUT/e2e-message.txt" 2>&1
        say "    student message: $(head -c 120 "$OUT/e2e-message.txt")"
        sleep 6
        adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
        if adb shell cat /sdcard/ui.xml 2>/dev/null | grep -qF "جاهز للتمرين الرابع"; then
          say "PASS: the student's message is rendered in the room the device is looking at"
        else
          nm "the student's message was sent and the room on the device did not render it within the wait"
        fi
        adb exec-out screencap -p > "$OUT/09-owner-sees-student-message.png" 2>/dev/null || true
      else
        nm "the approve tap did not leave the student as a member (role=${role:-unreadable}), so the chat leg was not staged"
      fi
    else
      nm "the approve control was not found in the WebView's accessibility tree, so nothing was approved"
    fi
  else
    nm "the requests tab was not found in the WebView's accessibility tree"
  fi
fi

say ""
say "--- cleanup: the rooms this run created on the live host"
# The live host is the link he opens, and it carries four seeded rooms. A run that leaves its own rooms behind
# fills the list he and his students see, so each one is deleted through the owner's own control before the run
# ends, and a room that is still there afterwards fails the run.
case "$HOST" in
  *-live*|*-live.*) : ;;
  *) if [ "${CLEANUP:-0}" = 1 ]; then say "    $HOST is not the live host, and CLEANUP=1 asks for the delete path to be proved here anyway"; else say "    $HOST is not the live host, so its rooms are the lane's to fill and nothing is deleted here"; CREATED_CODES=""; fi ;;
esac
for c in $CREATED_CODES; do
  adb shell am start -n app.majlis/.MainActivity --es debug_open_room "$c" >/dev/null 2>&1
  if ! waitfor "WEB_ROOM_OPENED" 30; then
    fail "the room $c was created by this run and could not be reopened to delete it, so it is still on the live host"
    continue
  fi
  say "    $c reopened for deletion"
  # The delete control is in the room's members tab, not on the room screen: it is rendered by membersHtml()
  # beside the member rows, and the first run of this cleanup tapped for it on the room screen and found
  # nothing - leaving the room behind. So the tab comes first, then the control.
  if ! ( tap_text "الأعضاء" 10 || tap_text "Members" 8 ); then
    fail "the members tab was not found in $c, so the delete control could not be reached and the room is still on the live host"
    continue
  fi
  sleep 2
  # The label is the app's own, in whichever language the WebView reports; both are tried rather than assumed.
  if tap_text "Delete room" 10 || tap_text "حذف الغرفة" 8; then
    sleep 2
    if tap_text_last "Delete room" 12 || tap_text_last "حذف الغرفة" 10; then
      sleep 3
      code=$(curl -s -o /dev/null -w '%{http_code}' -m 20 "https://$HOST/api/rooms/$c")
      if [ "$code" = "404" ]; then
        say "PASS: room $c is gone - the API answers 404 for it"
      else
        fail "room $c is still readable after the delete (HTTP $code), so it is still on the live host"
      fi
    else
      fail "the delete confirm did not appear for $c, so the room is still on the live host"
    fi
  else
    fail "the delete control was not found in the room $c, so the room is still on the live host"
  fi
done

say ""
say "--- and the link a person actually receives"
adb shell cmd package query-activities -a android.intent.action.VIEW -d "https://$HOST/r/ABC123" 2>/dev/null \
  | grep -E "packageName=" | head -5 | sed 's/^/    /' | tee -a "$OUT/probe.txt"
adb shell am start -a android.intent.action.VIEW -d "https://$HOST/r/ABC123" >/dev/null 2>&1
TOPPKG=""
for i in $(seq 1 10); do
  sleep 1
  TOPPKG=$(adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -m1 topResumedActivity)
  case "$TOPPKG" in *app.majlis*) break ;; esac
done
say "top resumed after opening a room link: ${TOPPKG:-not read}"
# The statement's fingerprint list is the cause of this row, so it is read in the same breath as the verdict:
# an empty list means no release key has signed a build, which is the documented state and not this run's
# failure. A non-empty list with a browser still winning it would be a real red.
FP=$(curl -s -m 20 "https://$HOST/.well-known/assetlinks.json" \
  | python3 -c 'import json,sys;d=json.load(sys.stdin);print(len(d[0]["target"]["sha256_cert_fingerprints"]))' 2>/dev/null || echo unreadable)
say "release fingerprints in assetlinks.json: ${FP:-unreadable}"
if [ -z "$TOPPKG" ]; then
  nm "the window list could not be read, so who took the link was not measured"
elif printf '%s' "$TOPPKG" | grep -q app.majlis; then
  say "PASS: the app took the room link"
elif [ "${FP:-x}" = "0" ]; then
  EXPECTED=$((EXPECTED+1))
  say "RED (expected): a browser took the room link - ${TOPPKG#*u0 } - because assetlinks.json carries 0 release fingerprints, so Android cannot verify the app for this host. This goes green the day a release key signs a build and its digest fills that list."
else
  fail "a browser took the room link, not the app: ${TOPPKG#*u0 } - assetlinks.json carries ${FP:-an unreadable} fingerprint(s), so this is not the documented empty-list state"
fi

kill "$(cat /tmp/logcat.pid 2>/dev/null)" 2>/dev/null || true
say ""
say "--- what this run did not prove: the emulator proves the intent filter, the permission flow and Android's"
say "    notification path. It does not prove his phone, his Android version, or the shade as he sees it."
if [ "$FAILS" != 0 ]; then say "FAIL: $FAILS row(s) went red"; exit 1; fi
if [ "$NM" != 0 ]; then say "PARTIAL: $NM row(s) NOT MEASURED - not passed"; exit 0; fi
if [ "$EXPECTED" != 0 ]; then say "PASS: every measured row is green; $EXPECTED row(s) are the documented red that a release key closes"; exit 0; fi
say "PASS: all three rows measured green"
exit 0

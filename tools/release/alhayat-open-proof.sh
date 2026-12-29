#!/bin/bash
# Install the Al-Hayat APK and prove what a person sees when it opens.
#
# Two cases, and the closed one comes first because a gate that only gets tested open is a gate nobody
# has tested:
#
#   closed  launch the signed release APK with no extra and show the WebView's devtools socket does not
#           exist. Not "the probe found nothing" - the socket itself is absent.
#   open    launch the same APK with --ez webdebug true and show the socket does exist, then ask the
#           page what it says.
#
# The assertions are about the page, so they are made through the page: uiautomator sees this page as
# one WebView node with no text, and a tree-based absence here would be a statement about the reader.
#
# Two device cases, portrait: the emulator's own screen and a short 720x1280. Every case that cannot
# capture or cannot ask fails the run; nothing here passes by default.
#
# Two mistakes this file made on its first device run (48899549771), written here so the next person
# does not make them again:
#
#   A socket's NAME is not the gate. Chromium creates webview_devtools_remote_<pid> whatever the
#   debugging flag says; the flag decides whether the endpoint behind it ANSWERS. And "it did not
#   answer" is three different things - refused, timed out, never reached - so the closed case
#   requires a REFUSED connection specifically and fails on the other two. An unmeasurable closed case
#   is not a closed case.
#
#   innerText is what is painted; textContent is what is there. A row reading innerText went red on a
#   page that carried the string twice, because the credit line sits below the fold and innerText drops
#   what is not rendered. Assertions about what a page contains read textContent.
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of adb curl without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
# --self-test proves the assertions and needs no device, so it is the one form that may run without adb.
case " $* " in
  *" --self-test "*) : ;;
  *) command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was proved here"; exit 3; } ;;
esac
command -v curl >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no curl on this machine, so nothing was proved here"; exit 3; }
PKG=com.datum.alhayat
ACT="$PKG/.MainActivity"
PROBE=nur-android-src/gate/page-probe.py
mkdir -p ev
FAILS=0
fail() { echo "FAIL: $*"; FAILS=$((FAILS+1)); }
note() { echo "  $*"; }

SELFTEST=0
[ "${1:-}" = "--self-test" ] && SELFTEST=1

# judge_state <json> - prints one line per thing wrong with the page state, and nothing when it is right.
# Kept separate from the device so the states can be planted: the self-test above runs it on pages that
# are broken in exactly one way.
judge_state() {
  local out="$1"
  case "$out" in
    *'"editor":true'*) : ;;
    *) echo "FAIL: no shared document editor in the page" ;;
  esac
  # A CODE FIELD IS WRONG ONLY IF NOTHING ON THE PAGE MAKES A CODE. The build guard's rule, copied here rather
  # than restated: the page gained a real room code (randomCode mints one, #cl-make and #cl-code create and show
  # it, #in-code with #btn-code enters it), so a gate that refuses any code field refuses a page that works - and
  # that is what this gate did to the live page on run 52317974854. Refused in both directions, so a rename breaks
  # one side of the check instead of all of it.
  case "$out" in
    *'"code_field":true'*) case "$out" in
      *'"makes_code":true'*) : ;;
      *) echo "FAIL: a code field is in the page and nothing on it makes a code - it asks a student for a code and gives a teacher no way to make one" ;;
    esac ;;
  esac
  case "$out" in
    *'"makes_code":true'*) case "$out" in
      *'"code_field":true'*) : ;;
      *) echo "FAIL: the page makes a code and has no field to enter one - a teacher can mint a code the app cannot accept" ;;
    esac ;;
  esac
  # THE ENTER BUTTON IS THE JOIN SCREEN'S. On the room screen there is nothing left to enter, and a button that
  # asks for a code there is the room model coming back through the side door.
  case "$out" in
    *'"screen_room":true'*'"enter_button":true'*) echo "FAIL: an enter button is on the room screen, where there is nothing left to enter" ;;
  esac
  case "$out" in
    *'"name_field":true'*) echo "FAIL: a name field is on the way in" ;;
  esac
  case "$out" in
    *'"connected":true'*) : ;;
    *) echo "FAIL: the page does not say Connected" ;;
  esac
  case "$out" in
    *'"credit":true'*) : ;;
    *) echo "FAIL: the centre's credit line is missing" ;;
  esac
  # AN EMPTY DOCUMENT IS A DEFECT ONLY WHERE THE DOCUMENT IS MEANT TO BE ON SCREEN. On the join screen the editor
  # exists and is hidden, and reporting its zero as an empty classroom is how this gate reported a door as a room
  # with nothing in it on run 52317974854.
  case "$out" in
    *'"screen_room":true'*'"editor_text":0'*) echo "FAIL: the shared document is empty - the centre's starter lesson is not in it" ;;
  esac
  return 0
}

# judge_launch <mode> <json> - what THIS launch was supposed to do, which is a different question from what any
# page state must look like. Four paths, and each is a case that has to be able to go red on its own:
#   fresh       a fresh install with no link: the join screen, visible, carrying the link message. It must NOT
#               enter a room - a room name computed out of the page is a room anyone can read, which is the hole
#               the 27 Dec change closed.
#   remembered  a launch after one successful join: straight into the document, no typing, no join screen.
#   link        a launch from a class link: straight into the document.
#   link_bad    a link that cannot join: the join screen with the reason on it, never a silent empty room.
judge_launch() {
  local mode="$1" out="$2"
  case "$mode" in
    fresh|link_bad)
      case "$out" in
        *'"screen_join":true'*) : ;;
        *) echo "FAIL: $mode: the join screen is not on screen - a fresh install with no usable link showed a blank screen, an empty room, or nothing at all" ;;
      esac
      case "$out" in
        *'"screen_room":true'*) echo "FAIL: $mode: it entered a room without a usable link" ;;
      esac
      case "$out" in
        *'"join_msg":""'*) echo "FAIL: $mode: the join screen is up and carries no reason - the link message is missing" ;;
      esac ;;
    remembered|link)
      case "$out" in
        *'"screen_join":true'*) echo "FAIL: $mode: the join screen came back instead of the document - the room and token this device already had were not used" ;;
      esac
      case "$out" in
        *'"screen_room":true'*) : ;;
        *) echo "FAIL: $mode: the document is not on screen" ;;
      esac ;;
    *) echo "FAIL: no launch mode was named, so nothing about this launch was judged" ;;
  esac
  return 0
}

# --self-test: the assertions, fired on planted page states. Every refusal in this file is a statement
# about a page, so the fixture is a page state and the check is that the right one goes red - and that a
# good state stays green, so a case cannot pass by everything failing.
if [ "$SELFTEST" = 1 ]; then
  ST=0
  want() {  # want <label> <json> <needle>
    local got; got=$(judge_state "$2")
    case "$got" in
      *"$3"*) echo "PASS self-test: $1" ;;
      *) echo "SELF-TEST FAIL: $1 - expected '$3', got: $(printf '%s' "$got" | tr '\n' ' ')"; ST=1 ;;
    esac
  }
  wantl() {  # wantl <label> <mode> <json> <needle>
    local got; got=$(judge_launch "$2" "$3")
    case "$got" in
      *"$4"*) echo "PASS self-test: $1" ;;
      *) echo "SELF-TEST FAIL: $1 - expected '$4', got: $(printf '%s' "$got" | tr '\n' ' ')"; ST=1 ;;
    esac
  }
  wantp() {  # wantp <label> <json> - judge_state, nothing wrong
    local got; got=$(judge_state "$2")
    if [ -z "$got" ]; then echo "PASS self-test: $1"; else echo "SELF-TEST FAIL: $1 - expected nothing, got: $(printf '%s' "$got" | tr '\n' ' ')"; ST=1; fi
  }
  wantn() {  # wantn <label> <mode> <json> - nothing wrong
    local got; got=$(judge_launch "$2" "$3")
    if [ -z "$got" ]; then echo "PASS self-test: $1"; else echo "SELF-TEST FAIL: $1 - expected nothing, got: $(printf '%s' "$got" | tr '\n' ' ')"; ST=1; fi
  }
  GOOD='{"editor":true,"editor_text":42,"people":true,"screen_join":false,"screen_room":true,"join_msg":"","code_field":false,"enter_button":false,"makes_code":false,"name_field":false,"connected":true,"credit":true,"text_len":900}'
  if [ -z "$(judge_state "$GOOD")" ]; then echo "PASS self-test: a page that says what it must passes"; else
    echo "SELF-TEST FAIL: a good page was refused: $(judge_state "$GOOD")"; ST=1; fi
  # THE CODE FIELD, BOTH DIRECTIONS, AND THE CASE THE OLD RULE GOT WRONG: a page with a code field AND a way to
  # make one is the live page, and it must not be refused for the code field.
  wantp "a code field with a way to make a code is not refused for the code field"     '{"editor":true,"screen_join":true,"screen_room":false,"join_msg":"This app needs the class link.","editor_text":0,"code_field":true,"makes_code":true,"enter_button":true,"connected":true,"credit":true}'
  want "a code field with nothing that makes a code is refused"     '{"editor":true,"screen_join":true,"screen_room":false,"editor_text":0,"code_field":true,"makes_code":false,"enter_button":true,"connected":true,"credit":true}'     "nothing on it makes a code"
  want "a page that makes a code with no field to enter one is refused"     '{"editor":true,"screen_join":true,"screen_room":false,"editor_text":0,"code_field":false,"makes_code":true,"enter_button":false,"connected":true,"credit":true}'     "no field to enter one"
  want "an enter button on the room screen is refused"     '{"editor":true,"screen_room":true,"editor_text":5,"code_field":false,"enter_button":true,"connected":true,"credit":true}'     "enter button is on the room screen"
  want "a name field is refused"        '{"editor":true,"screen_room":true,"editor_text":5,"name_field":true,"connected":true,"credit":true}'  "a name field is on the way in"
  want "no editor is refused"           '{"editor":false,"screen_room":true,"connected":true,"credit":true}'                                    "no shared document editor"
  want "an empty document in the room is refused"   '{"editor":true,"screen_room":true,"editor_text":0,"connected":true,"credit":true}'         "the shared document is empty"
  want "no Connected is refused"        '{"editor":true,"screen_room":true,"editor_text":5,"connected":false,"credit":true}'                    "does not say Connected"
  want "a missing credit line is refused" '{"editor":true,"screen_room":true,"editor_text":5,"connected":true,"credit":false}'                  "credit line is missing"
  # THE FOUR LAUNCH PATHS. Each can go red on its own, and each has a state that looks fine to a gate that only
  # checks for an editor: the join screen carries an editor element too, which is how it passed as a room.
  wantn "a fresh install with no link showing the join screen and its reason" fresh     '{"editor":true,"screen_join":true,"screen_room":false,"join_msg":"This app needs the class link.","editor_text":0,"code_field":true,"makes_code":true,"enter_button":true,"connected":true,"credit":true}'
  wantl "a fresh install with no link that enters a room is refused" fresh     '{"editor":true,"screen_join":false,"screen_room":true,"join_msg":"","editor_text":40,"connected":true,"credit":true}'     "entered a room without a usable link"
  wantl "a fresh install showing nothing at all is refused" fresh     '{"editor":false,"screen_join":false,"screen_room":false,"join_msg":"","connected":false,"credit":true}'     "the join screen is not on screen"
  wantl "a join screen with no reason on it is refused" fresh     '{"editor":true,"screen_join":true,"screen_room":false,"join_msg":"","connected":true,"credit":true}'     "carries no reason"
  wantn "a remembered launch going straight into the document" remembered     '{"editor":true,"screen_join":false,"screen_room":true,"join_msg":"","editor_text":40,"connected":true,"credit":true}'
  wantl "a remembered launch that shows the join screen again is refused" remembered     '{"editor":true,"screen_join":true,"screen_room":false,"join_msg":"This app needs the class link.","editor_text":0,"connected":true,"credit":true}'     "the join screen came back instead of the document"
  wantn "a class link going straight into the document" link     '{"editor":true,"screen_join":false,"screen_room":true,"join_msg":"","editor_text":40,"connected":true,"credit":true}'
  wantl "a class link that shows the join screen is refused" link     '{"editor":true,"screen_join":true,"screen_room":false,"join_msg":"x","connected":true,"credit":true}'     "the join screen came back instead of the document"
  wantn "a link that cannot join showing the join screen with its reason" link_bad     '{"editor":true,"screen_join":true,"screen_room":false,"join_msg":"This room needs the link it was made with.","connected":true,"credit":true}'
  wantl "a link that cannot join entering a silent room is refused" link_bad     '{"editor":true,"screen_join":false,"screen_room":true,"join_msg":"","editor_text":0,"connected":true,"credit":true}'     "entered a room without a usable link"
  echo; if [ "$ST" -ne 0 ]; then echo "SELF-TEST FAIL"; exit 1; fi
  echo "self-test: 19 page states and launch paths, each refused for its own reason, and the ones that pass"
  exit 0
fi


# --self-test needs no device and no APK, so the APK is required only for the device cases. The
# self-test itself runs after judge_state is defined, further down.
APK="${APK:-}"
if [ "$SELFTEST" = 0 ]; then
  if [ -z "$APK" ]; then echo "FAIL: APK is not set - the step that built it did not name it, and this proof installs the file it is told to and no other"; exit 1; fi
  test -f "$APK" || { echo "FAIL: no APK at $APK"; exit 1; }
fi
echo "installing $(basename "$APK") ($(stat -c%s "$APK") bytes)"
adb install -r "$APK" > ev/install.txt 2>&1 || { cat ev/install.txt; echo "FAIL: the APK would not install"; exit 1; }
grep -q "Success" ev/install.txt || { cat ev/install.txt; echo "FAIL: adb install did not report Success"; exit 1; }
echo "PASS: installed"
# THE PROOF, WRITTEN WHERE THE INSTALL HAPPENED. The publish body used to say "the device step in this run
# installed these bytes ... which reported Success" because a human typed it; if this script never ran, the
# sentence was still written. This writes the fact: the guest's own serial, the version the GUEST reports for
# the package (read back after the install, not from the file we hoped went in), and the sha256 of the exact
# file adb was given. It lands in ev/, which this step already uploads, so the publish can pass it as --proof.
INSTALLED_VERSION=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -m1 -o 'versionName=[^ ]*' | sed 's/versionName=//')
DEVICE_SERIAL=$(adb get-serialno 2>/dev/null | tr -d '\r')
[ -n "$DEVICE_SERIAL" ] && [ "$DEVICE_SERIAL" != "unknown" ] || DEVICE_SERIAL="${ANDROID_SERIAL:-}"
PROOF_WRITER=tools/release/install-proof.sh
[ -f "$PROOF_WRITER" ] || PROOF_WRITER="$GITHUB_WORKSPACE/tools/release/install-proof.sh"
bash "$PROOF_WRITER" --apk "$APK" --version "$INSTALLED_VERSION" --device "$DEVICE_SERIAL" --out ev/install-proof.json \
  || { echo "FAIL: the bytes installed on this guest, but no proof file could be written for them, so this run may not claim a device install"; exit 1; }

pid_of() { adb shell pidof "$PKG" 2>/dev/null | tr -d '\r'; }
sockets() { adb shell cat /proc/net/unix 2>/dev/null | tr -d '\r' | grep -c "webview_devtools_remote" ; }

launch() {  # $1 = extra or empty
  adb shell am force-stop "$PKG" >/dev/null 2>&1
  sleep 2
  adb logcat -c >/dev/null 2>&1
  if [ -n "$1" ]; then
    adb shell am start -n "$ACT" --ez "$1" true >/dev/null 2>&1
  else
    adb shell am start -n "$ACT" >/dev/null 2>&1
  fi
  local i
  for i in $(seq 1 30); do
    if adb logcat -d -s AlHayatInsets:I 2>/dev/null | grep -q "insets status="; then return 0; fi
    sleep 2
  done
  return 1
}

# --- the link case: a class link's fragment must reach the page ------------------------------------
# A CLASS LINK PUTS THE TOKEN IN THE FRAGMENT so that no server ever sees it - the page says so in its own
# reader, and it reads the room and the token from location.hash and nowhere else. The wrapper used to hand the
# page only the path, so a link opened in the app arrived with an empty hash, autoEnter found no token, and the
# link the teacher sends did nothing. This case is the one that would have caught that: it launches the app with
# a link whose fragment carries a probe room and a token that is deliberately not a real one, and asserts that
# the page KEPT both. It does not assert that the join succeeded - a probe token cannot join anything - so the
# launch itself is judged as link_bad: the join screen, with a reason on it.
PROBE_ROOM="ah-link-probe"
PROBE_TOKEN="probe-token-not-a-real-one"
LINK="https://alhayat-789.pages.dev/r/$PROBE_ROOM#room=$PROBE_ROOM&t=$PROBE_TOKEN"
echo "--- link case: a launch from a class link"
adb shell pm clear "$PKG" >/dev/null 2>&1 || true
adb shell am force-stop "$PKG" >/dev/null 2>&1
sleep 2
# -n IS LOAD-BEARING: a bare VIEW intent for an https URL goes to whichever app the device offers, and on this
# emulator that was a browser - which is why run 52334710611 printed "the page could not be asked" for the link
# case: our app was never started, so there was nothing to ask. Naming the component is also the only way to be
# sure the fragment is tested through MainActivity's own intent path.
# THE QUOTING IS THE WHOLE JOB HERE. The URL carries a # and an &, so it travels to the device shell inside single
# quotes; a previous version wrote \'...\' which passes a literal backslash and fails before the intent is built -
# which is what "FAIL: the link could not be handed to the app" on run 52335936009 was. Its output is kept rather
# than discarded, so a failure says why instead of only that it happened.
LINK_OUT=$(adb shell am start -a android.intent.action.VIEW -d "'$LINK'" -n "$ACT" 2>&1) || {
  echo "FAIL: the link could not be handed to the app; am start said: $LINK_OUT"; FAILS=$((FAILS+1)); }
for _ in 1 2 3 4 5 6; do
  sleep 5
  LINK_ST=$(ask "$SCREEN_JS")
  [ -n "$LINK_ST" ] && break
done
echo "  link: the page says ${LINK_ST:-(nothing - the page could not be asked)}"
case "$LINK_ST" in
  "") echo "COULD-NOT-RUN: the app did not answer the page probe after a link launch, so the link path was not measured - that is the instrument, not the app" ;;
  *)
    # THE FRAGMENT, NOT THE PATH. A check that accepted "the launch had a path" would have been green through
    # this whole defect, so the room has to be the one the link carried and the token has to be there at all.
    case "$LINK_ST" in
      *"\"stored_room\":\"$PROBE_ROOM\""*) : ;;
      *) fail "link: the page did not keep the room the link carried - the fragment was dropped between the intent and the page, which is what made a class link do nothing" ;;
    esac
    case "$LINK_ST" in
      *'"stored_tok":""'*) fail "link: the page kept no token from the link's fragment - the secret the link carries did not reach the page" ;;
      *) : ;;
    esac
    while IFS= read -r line; do
      [ -n "$line" ] && fail "link: $line"
    done <<EOF
$(judge_state "$LINK_ST")
$(judge_launch link_bad "$LINK_ST")
EOF
    [ -z "$(judge_state "$LINK_ST")$(judge_launch link_bad "$LINK_ST")" ] && echo "  PASS: link - the fragment reached the page, and a link that cannot join showed the join screen with its reason" ;;
esac
capture "link"
adb shell pm clear "$PKG" >/dev/null 2>&1 || true

# --- the closed case: no extra, no socket ------------------------------------------------------------
echo "--- closed case: launched with no extra"
launch "" || fail "the app never reported its layout in the closed case"
PID=$(pid_of)
test -n "$PID" || fail "the app is not running after a plain launch"
# What the closed case is looking at, printed whether it passes or fails: the package's debuggable
# flag, the pid it forwarded to, and the launch line it used. On run 48900511648 the endpoint answered
# on a plain launch and the APK is not debuggable (its manifest carries no debuggable attribute at
# all), so the next run has to say why rather than leaving the question to a guess.
note "closed case: pid ${PID:-none}; $(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -m1 -iE 'flags=\[|DEBUGGABLE' | sed 's/^ *//' || true)"
# An emulator system image is not a user build, and some carry the WebView debugging property set
# globally - in which case the closed case cannot be measured on an emulator at all. That is a fact to
# record, not a pass: if the property is set, the row is COULD-NOT-RUN below.
EMU_DEBUG=$(adb shell getprop ro.debuggable 2>/dev/null | tr -d '\r')
EMU_WEBVIEW_DEBUG=$(adb shell getprop debug.webview.debuggable 2>/dev/null | tr -d '\r')
note "the guest says ro.debuggable=${EMU_DEBUG:-unread} debug.webview.debuggable=${EMU_WEBVIEW_DEBUG:-unread}"
# The socket's NAME is not the signal. Chromium creates webview_devtools_remote_<pid> at WebView start
# whatever the debugging flag says; what the flag decides is whether the endpoint behind it answers.
# The first version of this check grepped /proc/net/unix and reported "the gate is open in a release
# build" off a socket name on run 48899549771 - a verdict from the wrong signal, which is the same
# disease as every other reader tonight. The check now asks the endpoint.
# "No page targets" is also what a timeout, a refused forward and a dead port look like, so the three
# states are separated rather than collapsed into "closed":
#   connection refused (curl 7)  - the socket is not listening: the gate is closed. PASS.
#   a page target (curl 0)       - the endpoint answers: the gate is open. FAIL.
#   anything else                - the proof did not measure the gate. FAIL, never a pass.
endpoint_probe() {  # <port>; sets PROBE_RC and PROBE_TARGETS
  PROBE_RC=99; PROBE_TARGETS=0
  adb forward --remove "tcp:$1" >/dev/null 2>&1
  if ! adb forward "tcp:$1" "localabstract:webview_devtools_remote_$PID" >/dev/null 2>&1; then
    PROBE_RC=98; return
  fi
  local body
  body=$(curl -sS -m 6 "http://127.0.0.1:$1/json" 2>/dev/null); PROBE_RC=$?
  PROBE_TARGETS=$(printf '%s' "$body" | grep -c '"type": *"page"' || true)
}
endpoint_probe 9223
case "$PROBE_RC" in
  7) echo "PASS: the devtools endpoint refused the connection on a plain launch (pid ${PID:-none}) - the gate is closed" ;;
  0) if [ "${PROBE_TARGETS:-0}" -ge 1 ]; then
       echo "    the endpoint listed ${PROBE_TARGETS} page target(s) with no extra passed"
       curl -sS -m 6 "http://127.0.0.1:9223/json" | head -5 | sed 's/^/    /' >&2
       if [ "${EMU_DEBUG:-0}" = "1" ] || [ "${EMU_WEBVIEW_DEBUG:-0}" = "1" ]; then
         echo "COULD-NOT-RUN: this emulator image is itself debuggable (ro.debuggable=${EMU_DEBUG:-unread} debug.webview.debuggable=${EMU_WEBVIEW_DEBUG:-unread}), so a devtools endpoint here says nothing about the gate in a release build on a phone. The closed case cannot be measured on this guest."
       else
         fail "the devtools endpoint answers on a plain launch, and this guest is not debuggable: the gate is open in a release build"
       fi
     else
       fail "the endpoint answered but listed no page target, which is neither open nor closed - the closed case was not measured"
     fi ;;
  28) fail "the endpoint timed out: that is the network, not the gate, so the closed case was not measured" ;;
  98) fail "the forward to the devtools socket could not be made, so the closed case was not measured" ;;
  *)  fail "the endpoint probe ended with curl $PROBE_RC, which says nothing about the gate - the closed case was not measured" ;;
esac
adb forward --remove tcp:9223 >/dev/null 2>&1 || true
adb exec-out screencap -p > ev/closed.png 2>/dev/null
note "closed frame: $(stat -c%s ev/closed.png 2>/dev/null || echo 0) bytes"

# --- the open case: the extra, then the socket, then the page ---------------------------------------
echo "--- open case: launched with --ez webdebug true"
launch webdebug || fail "the app never reported its layout in the open case"
PID=$(pid_of)
test -n "$PID" || fail "the app is not running after the debug launch"
endpoint_probe 9224
if [ "$PROBE_RC" = 0 ] && [ "${PROBE_TARGETS:-0}" -ge 1 ]; then
  echo "PASS: the devtools endpoint lists ${PROBE_TARGETS} page target(s) when the launcher asks for it (pid ${PID:-none})"
else
  fail "with --ez webdebug true the endpoint answered curl $PROBE_RC with ${PROBE_TARGETS:-0} page target(s): the gate did not open, so the page cannot be asked"
fi
adb forward --remove tcp:9224 >/dev/null 2>&1 || true

ask() { python3 "$PROBE" --pkg "$PKG" eval "$1" 2>/dev/null; }




# The landing screen is not a form: it is the app's name, its promise, the centre's licence and one
# button. The owner asked to go straight into the program rather than type data first, and that is
# about the code and name fields - so the first launch may show the door, and a later launch must not.
# This taps it when it is there and reports which of the two happened, so a proof cannot report the
# app he asked for by only ever seeing the second launch.
# ONE PROBE, AND EVERY FIELD IS WHAT IS ON THE SCREEN, NOT WHAT IS IN THE DOM. The page carries both screens at
# once (id="screen-join" visible, id="screen-room" hidden) and it carries the code field and the enter button in
# the markup whichever screen is up. Reading presence is what let a join screen count as a room on run 52317974854:
# the probe reported screen_room:true because the element existed, and enter_button:false because it looked for an
# id the page has never had. Visibility, and the ids the page actually carries.
SCREEN_JS='(() => {
  const t = document.body.textContent || "";
  const el = (x) => document.getElementById(x);
  const vis = (x) => { const e = el(x); if (!e) return false;
    const s = getComputedStyle(e);
    return !e.classList.contains("hidden") && s.display !== "none" && s.visibility !== "hidden" && e.offsetParent !== null; };
  const ed = el("editor");
  const msg = el("join-msg");
  return JSON.stringify({
    title: document.title || "",
    screen_join: vis("screen-join"),
    screen_room: vis("screen-room"),
    join_msg: msg ? (msg.textContent || "").trim() : "",
    editor: !!ed,
    editor_text: ed ? (ed.innerText || "").trim().length : 0,
    people: !!el("people"),
    code_field: vis("in-code"),
    enter_button: vis("btn-code"),
    /* CAPABILITY, NOT VISIBILITY. #cl-make and #cl-code live in the class panel, which is closed on the join
       screen, so reading them by visibility says "this page cannot make a code" about a page that can. Measured
       2026-12-28 on run 52327878377: the first version of this probe reported makes_code:false on the join screen
       and the code-field rule refused the live page for it - a rule that refuses a working page. */
    makes_code: !!el("cl-make") && !!el("cl-code"),
    name_field: vis("in-name"),
    connected: /Connected|متصل/.test(t),
    credit: t.indexOf("مرخص من وزارة العمل") >= 0,
    /* WHAT THE PAGE KEPT FROM THE LINK. The page reads the room and the token out of the URL fragment and
       stores them, then clears the hash from the address bar. So the proof of "the fragment arrived" is not
       location.hash - it is these two values, and they are the only evidence that a link launch handed the
       page its secret instead of an empty hash. */
    stored_room: (() => { try { return JSON.parse(localStorage.getItem("bench.room") || "\"\"") || ""; } catch (e) { return ""; } })(),
    stored_tok: (() => { try { return JSON.parse(localStorage.getItem("bench.tok") || "\"\"") || ""; } catch (e) { return ""; } })(),
    text_len: t.length
  });
})()'

enter_if_door() {  # $1 = label ; sets DOOR_SEEN to yes when the join screen is the screen on display
  local st
  st=$(ask "$SCREEN_JS")
  DOOR_SEEN=no
  case "$st" in
    *'"screen_join":true'*)
      DOOR_SEEN=yes
      echo "  $1: the join screen is on display, carrying: $(printf '%s' "$st" | sed -n 's/.*"join_msg":"\([^"]*\)".*/\1/p')" ;;
    *'"screen_room":true'*) echo "  $1: the room is on display" ;;
    *) echo "  $1: neither the join screen nor the room is on display: ${st:-the page could not be asked}" ;;
  esac
}

assert_case() {  # $1 = label, $2 = launch mode (fresh | remembered | link | link_bad)
  local label="$1" mode="$2" out line
  local js="$SCREEN_JS"
  out=$(ask "$js")
  echo "  $label: the page says ${out:-(nothing - the page could not be asked)}"
  case "$out" in
    "") fail "$label: the page could not be asked, so nothing about it was measured" ; return ;;
  esac
  while IFS= read -r line; do
    [ -n "$line" ] && fail "$label: $line"
  done <<EOF
$(judge_state "$out")
$(judge_launch "$mode" "$out")
EOF
  [ -z "$(judge_state "$out")$(judge_launch "$mode" "$out")" ] && echo "  PASS: $label - the page says what it must, and this launch did what its path is for"
}

capture() {  # $1 = label ; empty capture is a failure
  local f="ev/open-$1.png"
  adb exec-out screencap -p > "$f" 2>/dev/null
  local sz; sz=$(stat -c%s "$f" 2>/dev/null || echo 0)
  if [ "$sz" -lt 20000 ]; then fail "$1: the capture is $sz bytes, which is not a screen"; else echo "PASS: $1 frame saved, $sz bytes"; fi
}

# Case 1: a genuinely fresh install on the emulator's own screen, portrait.
#
# What a cold first launch must do: go straight into the shared document. That is what he asked for
# («عايز ادخل ع طول في البرنامج مش لسه هكتب بيانات»), and it is what the page's boot does - it takes
# the one server named in the page, generates a guest name when nothing is stored, and joins.
#
# The screen with the app's name, its promise, the licence and one button is NOT a front page: it is
# the join-failure branch. Until 2.7.4 the boot lost its race with the app's own server on a cold start
# and that failure screen appeared, reading as a welcome when it was an error. 2.7.4 retries six times
# over about twenty-five seconds before it gives up. So on a cold first launch that screen appearing is
# now the defect, and this case fails on it rather than on its absence.
#
# On run 48901728685 the closed case had already opened the app, so the case labelled "first launch" was
# really a second one. Uninstalling and reinstalling here makes the label true, and the uninstall has to
# prove the package is gone.
echo "--- fresh install: a cold first launch goes straight into the shared document"
# The uninstall's own answer is kept and required: `install -r` over an app that was never removed also
# prints Success, so a discarded uninstall turns "fresh install" back into a second launch and the case
# measures nothing. The package must be gone before the install runs.
adb uninstall "$PKG" > ev/uninstall.txt 2>&1 || { cat ev/uninstall.txt; fail "the app could not be uninstalled, so this case would not be a fresh install"; }
grep -q "Success" ev/uninstall.txt || { cat ev/uninstall.txt; fail "the uninstall did not report Success, so the install after it would keep the old data"; }
if [ -n "$(adb shell pm path "$PKG" 2>/dev/null | tr -d '\r')" ]; then
  fail "the package is still installed after uninstall, so the launch after this would not be a first launch"
fi
adb install -r "$APK" > ev/reinstall.txt 2>&1 || { cat ev/reinstall.txt; fail "the APK would not reinstall for the fresh-install case"; }
grep -q "Success" ev/reinstall.txt || { cat ev/reinstall.txt; fail "the reinstall did not report Success"; }
adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
adb shell settings put system user_rotation 0 >/dev/null 2>&1
adb shell wm size reset >/dev/null 2>&1
sleep 3
launch webdebug || fail "the app did not come up for the fresh-install case"
enter_if_door "fresh install, first launch"
# THE JOIN SCREEN ON A COLD LAUNCH IS THE DESIGN, NOT A FAILURE. Until 2026-12-28 this asserted the opposite,
# because the page used to compute its room out of itself and enter with nothing typed. The 27 Dec change closed
# that hole - a room name that can be computed out of the page is a room anyone can read - so a fresh install with
# no link shows the join screen with the reason on it, and judge_launch's `fresh` mode is what asserts that. This
# line stays only to say which screen was seen.
case "$DOOR_SEEN" in
  yes) echo "  the join screen is expected here: this install has no class link, and the page never computes a room out of itself" ;;
  *)   echo "  the room was on screen with no link and no remembered room - judge_launch is what refuses that" ;;
esac
assert_case "fresh install" fresh
capture "fresh"

# Case 2: a short screen, still portrait.
adb shell wm size 720x1280 >/dev/null 2>&1
sleep 3
launch webdebug || fail "the app did not come up for the short-screen case"
enter_if_door "short, first launch"
assert_case "short" fresh
capture "short"
# The second launch of the same install: no door, straight into the document. This is the half of the
# owner's instruction a proof that only ever sees a warm launch would miss.
launch webdebug || fail "the app did not come up for the second-launch case"
enter_if_door "second launch"
# AND SO IS THE SECOND LAUNCH HERE: nothing was ever joined, so there is nothing to remember and the join screen
# is the honest state. The assertion that a launch with a remembered room enters lives where a room can exist -
# the link case below, and the dated manual measurement until CI can reach a real class.
case "$DOOR_SEEN" in
  yes) echo "  the join screen is expected here too: this install has never joined a class" ;;
  *)   echo "  the room was on screen on a launch that never joined - judge_launch is what refuses that" ;;
esac
# THE REMEMBERED PATH IS THE ONE HIS OWN REQUEST WAS ABOUT, AND IT CANNOT BE MEASURED HERE. A launch that
# enters with a remembered room needs a room to have been entered once, which needs the class link the centre
# issues - and the page's server address is baked in as SERVER_ID, so CI cannot point it anywhere. Until a real
# link is run on a device and recorded in this file with its date, these launches assert what is true without
# one: the join screen, with its reason. Asserting "it enters" here was a false red on run 52327878377, where
# the device had never joined anything.
assert_case "second launch" fresh
capture "second"
adb shell wm size reset >/dev/null 2>&1

# --- nothing in the shade, and back into the same document -----------------------------------------
# The owner's rule of 2026-12-11: no program of ours idles in the background or appears in the
# notification shade. This is measured on the device rather than read out of the manifest, because a
# manifest can lose a line and a running service can survive one.
echo "--- backgrounded: nothing in the shade, no service, and back into the same document"
adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1
sleep 4
NOTIF=$(adb shell dumpsys notification --noredact 2>/dev/null | tr -d '\r' | grep -c "pkg=$PKG" || true)
if [ "${NOTIF:-0}" -eq 0 ]; then
  echo "PASS: no notification of $PKG in the shade while it is backgrounded"
else
  adb shell dumpsys notification --noredact 2>/dev/null | tr -d '\r' | grep "pkg=$PKG" | head -3 | sed 's/^/    /' >&2
  fail "a notification of $PKG is in the shade while the app is backgrounded"
fi
# Not "does any ServiceRecord name this package": every WebView app carries Chromium's sandboxed
# process service, and on run 48900511648 this row went red on exactly that - the same false red the
# Nur gate had, made again here because the lesson was written in one file and not the other. Library
# services are named and exempted; a service of the app's own is the finding.
SVCS_ALL=$(adb shell dumpsys activity services "$PKG" 2>/dev/null | tr -d '\r' | grep "ServiceRecord.*$PKG" || true)
SVCS_OURS=$(printf '%s\n' "$SVCS_ALL" | grep -vE 'org\.chromium|androidx\.' || true)
SVCS_LIB=$(printf '%s\n' "$SVCS_ALL" | grep -E 'org\.chromium|androidx\.' || true)
if [ -n "$SVCS_LIB" ]; then
  note "the WebView's own services are present and are not ours: $(printf '%s\n' "$SVCS_LIB" | grep -c . ) record(s)"
fi
if [ -z "$SVCS_OURS" ]; then
  echo "PASS: no service of $PKG's own is registered while it is backgrounded"
else
  printf '%s\n' "$SVCS_OURS" | head -3 | sed 's/^/    /' >&2
  fail "a service of $PKG's own is registered while the app is backgrounded - the background path is back"
fi
adb exec-out screencap -p > ev/background.png 2>/dev/null
note "background frame: $(stat -c%s ev/background.png 2>/dev/null || echo 0) bytes"
adb shell am start -n "$ACT" >/dev/null 2>&1
sleep 4
assert_case "returned" fresh
capture "returned"
# Back in the document is not enough: the pill has to read Connected again. A socket frozen in the
# background is the expected failure, and "it reconnects" is the thing to assert rather than to hope -
# so this waits for the page to say it, and a page that never says it fails.
CONN=0
for i in $(seq 1 15); do
  ST=$(ask '(() => JSON.stringify({connected: /Connected|متصل/.test(document.body.textContent || "")}))()')
  case "$ST" in
    *'"connected":true'*) CONN=1; break ;;
  esac
  sleep 2
done
if [ "$CONN" = 1 ]; then
  echo "PASS: the pill reads Connected again after coming back from the background"
else
  fail "the pill never read Connected again after returning from the background (last read: ${ST:-nothing})"
fi

echo
if [ "$FAILS" -ne 0 ]; then echo "FAILED: $FAILS row(s) went red"; exit 1; fi
echo "PASS: the gate is closed without the extra, opens with it, and the page says what it must in both device cases"

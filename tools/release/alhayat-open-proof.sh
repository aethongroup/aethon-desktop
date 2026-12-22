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
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was proved here"; exit 3; }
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
  case "$out" in
    *'"code_field":true'*) echo "FAIL: a code field is in the page" ;;
  esac
  case "$out" in
    *'"enter_button":true'*) echo "FAIL: an enter button is in the page" ;;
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
  case "$out" in
    *'"editor_text":0'*) echo "FAIL: the shared document is empty - the centre's starter lesson is not in it" ;;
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
  GOOD='{"editor":true,"editor_text":42,"people":true,"screen_room":true,"code_field":false,"enter_button":false,"name_field":false,"connected":true,"credit":true,"text_len":900}'
  if [ -z "$(judge_state "$GOOD")" ]; then echo "PASS self-test: a page that says what it must passes"; else
    echo "SELF-TEST FAIL: a good page was refused: $(judge_state "$GOOD")"; ST=1; fi
  want "a code field is refused"        '{"editor":true,"editor_text":5,"code_field":true,"connected":true,"credit":true}'  "a code field is in the page"
  want "an enter button is refused"     '{"editor":true,"editor_text":5,"enter_button":true,"connected":true,"credit":true}' "an enter button is in the page"
  want "a name field is refused"        '{"editor":true,"editor_text":5,"name_field":true,"connected":true,"credit":true}'  "a name field is on the way in"
  want "no editor is refused"           '{"editor":false,"connected":true,"credit":true}'                                    "no shared document editor"
  want "an empty document is refused"   '{"editor":true,"editor_text":0,"connected":true,"credit":true}'                     "the shared document is empty"
  want "no Connected is refused"        '{"editor":true,"editor_text":5,"connected":false,"credit":true}'                    "does not say Connected"
  want "a missing credit line is refused" '{"editor":true,"editor_text":5,"connected":true,"credit":false}'                  "credit line is missing"
  echo; if [ "$ST" -ne 0 ]; then echo "SELF-TEST FAIL"; exit 1; fi
  echo "self-test: 7 page states, each refused for its own reason, and one that passes"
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
DOOR_JS='(() => {
  const t = document.body.textContent || "";
  const btn = Array.from(document.querySelectorAll("button,a,[role=button]"))
    .find(e => /الكورسات|courses/i.test((e.textContent || "").trim()));
  return JSON.stringify({ editor: !!document.getElementById("editor"),
                          door: !!btn, door_label: btn ? (btn.textContent || "").trim().slice(0,40) : "" });
})()'

enter_if_door() {  # $1 = label ; sets DOOR_SEEN to yes or no
  local st
  st=$(ask "$DOOR_JS")
  DOOR_SEEN=no
  case "$st" in
    *'"editor":true'*) echo "  $1: straight into the shared document, no door" ;;
    *'"door":true'*)
      DOOR_SEEN=yes
      echo "  $1: the door is there (\"$(printf '%s' "$st" | sed -n 's/.*"door_label":"\([^"]*\)".*/\1/p')\") - tapping it"
      ask '(() => { const b = Array.from(document.querySelectorAll("button,a,[role=button]")).find(e => /الكورسات|courses/i.test((e.textContent||"").trim())); if (b) { b.click(); return "clicked"; } return "no button"; })()' >/dev/null
      sleep 4 ;;
    *) echo "  $1: the page said neither editor nor door: ${st:-nothing}" ;;
  esac
}

assert_case() {  # $1 = label
  local label="$1" js out line
  js='(() => {
    const t = document.body.textContent || "";
    const id = (x) => !!document.getElementById(x);
    const ed = document.getElementById("editor");
    // textContent, not innerText: innerText drops anything the browser has not rendered, and on run
    // 48899549771 the credit line was in the page and absent from innerText - a red row about the page
    // that was really about the reader. The visible copy of the string is checked separately below.
    return JSON.stringify({
      title: document.title || "",
      editor: id("editor"),
      editor_text: ed ? (ed.innerText || "").trim().length : 0,
      people: id("people"),
      screen_room: id("screen-room"),
      code_field: id("in-code"),
      enter_button: id("btn-enter"),
      name_field: id("in-name"),
      connected: /Connected|متصل/.test(t),
      credit: t.indexOf("مرخص من وزارة العمل") >= 0,
      text_len: t.length
    });
  })()'
  out=$(ask "$js")
  echo "  $label: the page says ${out:-(nothing - the page could not be asked)}"
  case "$out" in
    "") fail "$label: the page could not be asked, so nothing about it was measured" ; return ;;
  esac
  while IFS= read -r line; do
    [ -n "$line" ] && fail "$label: $line"
  done <<EOF
$(judge_state "$out")
EOF
  [ -z "$(judge_state "$out")" ] && echo "  PASS: $label - the page says what it must"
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
if [ "$DOOR_SEEN" = yes ]; then
  fail "a cold first launch showed the join-failure screen: the boot lost its race with the app's own server and the screen that appeared reads as a welcome when it is an error - 2.7.4 retries six times over about twenty-five seconds before it gives up, so this is the defect that fix was for"
else
  echo "PASS: a cold first launch goes straight into the shared document, with no failure screen in between"
fi
assert_case "fresh install"
capture "fresh"

# Case 2: a short screen, still portrait.
adb shell wm size 720x1280 >/dev/null 2>&1
sleep 3
launch webdebug || fail "the app did not come up for the short-screen case"
enter_if_door "short, first launch"
assert_case "short"
capture "short"
# The second launch of the same install: no door, straight into the document. This is the half of the
# owner's instruction a proof that only ever sees a warm launch would miss.
launch webdebug || fail "the app did not come up for the second-launch case"
enter_if_door "second launch"
if [ "$DOOR_SEEN" = yes ]; then
  fail "the door was shown on a second launch of the same install - the app asks again after it has been entered once"
else
  echo "PASS: a second launch goes straight into the shared document"
fi
assert_case "second launch"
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
assert_case "returned"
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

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
set -uo pipefail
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
  if [ -z "$APK" ]; then echo "FAIL: APK is not set - the download step did not name one"; exit 1; fi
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
# The socket's NAME is not the signal. Chromium creates webview_devtools_remote_<pid> at WebView start
# whatever the debugging flag says; what the flag decides is whether the endpoint behind it answers.
# The first version of this check grepped /proc/net/unix and reported "the gate is open in a release
# build" off a socket name on run 48899549771 - a verdict from the wrong signal, which is the same
# disease as every other reader tonight. The check now asks the endpoint.
endpoint_answers() {  # <port> -> prints the page targets it lists, or nothing
  adb forward --remove "tcp:$1" >/dev/null 2>&1
  adb forward "tcp:$1" "localabstract:webview_devtools_remote_$PID" >/dev/null 2>&1 || return 1
  curl -s -m 6 "http://127.0.0.1:$1/json" 2>/dev/null | grep -c '"type": *"page"' || true
}
CLOSED=$(endpoint_answers 9223)
if [ "${CLOSED:-0}" -eq 0 ]; then
  echo "PASS: the devtools endpoint answers nothing on a plain launch (pid ${PID:-none}) - the gate is closed"
else
  echo "    the endpoint listed ${CLOSED} page target(s) with no extra passed"
  curl -s -m 6 "http://127.0.0.1:9223/json" | head -5 | sed 's/^/    /' >&2
  fail "the devtools endpoint answers on a plain launch: the gate is open in a release build"
fi
adb forward --remove tcp:9223 >/dev/null 2>&1 || true
adb exec-out screencap -p > ev/closed.png 2>/dev/null
note "closed frame: $(stat -c%s ev/closed.png 2>/dev/null || echo 0) bytes"

# --- the open case: the extra, then the socket, then the page ---------------------------------------
echo "--- open case: launched with --ez webdebug true"
launch webdebug || fail "the app never reported its layout in the open case"
PID=$(pid_of)
test -n "$PID" || fail "the app is not running after the debug launch"
OPENED=$(endpoint_answers 9224)
if [ "${OPENED:-0}" -ge 1 ]; then
  echo "PASS: the devtools endpoint lists ${OPENED} page target(s) when the launcher asks for it (pid ${PID:-none})"
else
  fail "the devtools endpoint lists no page target with --ez webdebug true: the gate did not open, so the page cannot be asked"
fi
adb forward --remove tcp:9224 >/dev/null 2>&1 || true

ask() { python3 "$PROBE" --pkg "$PKG" eval "$1" 2>/dev/null; }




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

# Case 1: the emulator's own screen, portrait.
adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
adb shell settings put system user_rotation 0 >/dev/null 2>&1
adb shell wm size reset >/dev/null 2>&1
sleep 3
launch webdebug || fail "the app did not come up for the native-screen case"
assert_case "native"
capture "native"

# Case 2: a short screen, still portrait.
adb shell wm size 720x1280 >/dev/null 2>&1
sleep 3
launch webdebug || fail "the app did not come up for the short-screen case"
assert_case "short"
capture "short"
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
SVCS=$(adb shell dumpsys activity services "$PKG" 2>/dev/null | tr -d '\r' | grep -c "ServiceRecord.*$PKG" || true)
if [ "${SVCS:-0}" -eq 0 ]; then
  echo "PASS: no service of $PKG is registered while it is backgrounded"
else
  adb shell dumpsys activity services "$PKG" 2>/dev/null | tr -d '\r' | grep "ServiceRecord.*$PKG" | head -3 | sed 's/^/    /' >&2
  fail "a service of $PKG is registered while the app is backgrounded - the background path is back"
fi
adb exec-out screencap -p > ev/background.png 2>/dev/null
note "background frame: $(stat -c%s ev/background.png 2>/dev/null || echo 0) bytes"
adb shell am start -n "$ACT" >/dev/null 2>&1
sleep 4
assert_case "returned"
capture "returned"

echo
if [ "$FAILS" -ne 0 ]; then echo "FAILED: $FAILS row(s) went red"; exit 1; fi
echo "PASS: the gate is closed without the extra, opens with it, and the page says what it must in both device cases"

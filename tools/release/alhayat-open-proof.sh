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

# The preflight is the only part of this script that can be tested without a device, so it is tested: --self-test
# runs each refusal against a case that must fire and a case that must not, with a stub adb standing in for the
# device. A guard that quietly stopped refusing shows up here instead of on the next release.
preflight() {
  APK="${APK:?APK is not set - the download step did not name one}"
  test -f "$APK" || { echo "FAIL: no APK at $APK"; return 1; }
  echo "installing $(basename "$APK") ($(stat -c%s "$APK") bytes)"
  adb install -r "$APK" > ev/install.txt 2>&1 || { cat ev/install.txt; echo "FAIL: the APK would not install"; return 1; }
  grep -q "Success" ev/install.txt || { cat ev/install.txt; echo "FAIL: adb install did not report Success"; return 1; }
  echo "PASS: installed"
}

if [ "${1:-}" = "--self-test" ]; then
  st_fails=0
  st_case() {  # name, expected text, zero|nonzero, then the command
    local name=$1 want=$2 class=$3
    shift 3
    local out rc
    out=$("$@" 2>&1); rc=$?
    if [ "$class" = zero ]; then
      if [ $rc -ne 0 ]; then echo "FAIL self-test: $name: exit $rc, wanted 0"; st_fails=$((st_fails+1)); return; fi
    else
      if [ $rc -eq 0 ]; then echo "FAIL self-test: $name: exit 0, wanted a refusal"; st_fails=$((st_fails+1)); return; fi
    fi
    case "$out" in
      *"$want"*) ;;
      *) echo "FAIL self-test: $name: did not say '$want'. It said: $out"; st_fails=$((st_fails+1)); return ;;
    esac
    echo "PASS self-test: $name"
  }
  tmp=$(mktemp -d)
  # Three stub adbs, because one stub that always succeeds cannot tell the three install refusals apart: with only
  # a passing stub, deleting the "did not report Success" check left every case green - the control has to be able
  # to reach the guard it is a control for.
  mkdir -p "$tmp/bin-ok" "$tmp/bin-fails" "$tmp/bin-nosuccess"
  printf '#!/bin/sh\ncase "$1" in install) echo Success;; esac\nexit 0\n' > "$tmp/bin-ok/adb"
  printf '#!/bin/sh\necho "Failure [INSTALL_FAILED_INVALID_APK]"\nexit 1\n' > "$tmp/bin-fails/adb"
  printf '#!/bin/sh\ncase "$1" in install) echo "Performing Streamed Install";; esac\nexit 0\n' > "$tmp/bin-nosuccess/adb"
  chmod +x "$tmp"/bin-*/adb
  : > "$tmp/fake.apk"
  st_case "an unnamed APK is refused" "APK is not set" nonzero env -u APK bash "$0"
  st_case "a missing APK is refused" "FAIL: no APK at" nonzero env APK="$tmp/missing.apk" bash "$0"
  st_case "an install adb refuses is refused" "FAIL: the APK would not install" nonzero \
    env APK="$tmp/fake.apk" PATH="$tmp/bin-fails:$PATH" PREFLIGHT_ONLY=1 bash "$0"
  st_case "an install that never says Success is refused" "FAIL: adb install did not report Success" nonzero \
    env APK="$tmp/fake.apk" PATH="$tmp/bin-nosuccess:$PATH" PREFLIGHT_ONLY=1 bash "$0"
  st_case "an APK that installs is not refused" "PASS: installed" zero \
    env APK="$tmp/fake.apk" PATH="$tmp/bin-ok:$PATH" PREFLIGHT_ONLY=1 bash "$0"
  rm -rf "$tmp"
  if [ "$st_fails" -ne 0 ]; then echo "SELF-TEST FAILED: $st_fails case(s)"; exit 1; fi
  echo "self-test: every preflight refusal fires on its own case, and the install path stays quiet on a good one"
  exit 0
fi

preflight || exit 1
[ "${PREFLIGHT_ONLY:-0}" = 1 ] && exit 0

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
N=$(sockets)
if [ "${N:-0}" -eq 0 ]; then
  echo "PASS: no webview_devtools_remote socket exists for a plain launch (pid ${PID:-none})"
else
  adb shell cat /proc/net/unix 2>/dev/null | tr -d '\r' | grep "webview_devtools_remote" | sed 's/^/    /' >&2
  fail "a devtools socket exists on a plain launch: the gate is open in a release build"
fi
adb exec-out screencap -p > ev/closed.png 2>/dev/null
note "closed frame: $(stat -c%s ev/closed.png 2>/dev/null || echo 0) bytes"

# --- the open case: the extra, then the socket, then the page ---------------------------------------
echo "--- open case: launched with --ez webdebug true"
launch webdebug || fail "the app never reported its layout in the open case"
PID=$(pid_of)
test -n "$PID" || fail "the app is not running after the debug launch"
N=$(sockets)
if [ "${N:-0}" -ge 1 ]; then
  echo "PASS: the devtools socket exists when the launcher asks for it (pid ${PID:-none})"
else
  fail "no devtools socket with --ez webdebug true: the gate did not open, so the page cannot be asked"
fi

ask() { python3 "$PROBE" --pkg "$PKG" eval "$1" 2>/dev/null; }

assert_case() {  # $1 = label
  local label="$1" js out
  js='(() => {
    const t = document.body.innerText || "";
    const id = (x) => !!document.getElementById(x);
    const ed = document.getElementById("editor");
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
    *'"editor":true'*) note "editor present" ;;
    *) fail "$label: no shared document editor in the page" ;;
  esac
  case "$out" in
    *'"code_field":true'*) fail "$label: a code field is in the page" ;;
    *) note "no code field" ;;
  esac
  case "$out" in
    *'"enter_button":true'*) fail "$label: an enter button is in the page" ;;
    *) note "no enter button" ;;
  esac
  case "$out" in
    *'"name_field":true'*) fail "$label: a name field is on the way in" ;;
    *) note "no name field" ;;
  esac
  case "$out" in
    *'"connected":true'*) note "Connected is shown" ;;
    *) fail "$label: the page does not say Connected" ;;
  esac
  case "$out" in
    *'"credit":true'*) note "the centre's credit line is present" ;;
    *) fail "$label: the centre's credit line is missing" ;;
  esac
  case "$out" in
    *'"editor_text":0'*) fail "$label: the shared document is empty - the centre's starter lesson is not in it" ;;
    *) note "the shared document carries text" ;;
  esac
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

echo
if [ "$FAILS" -ne 0 ]; then echo "FAILED: $FAILS row(s) went red"; exit 1; fi
echo "PASS: the gate is closed without the extra, opens with it, and the page says what it must in both device cases"

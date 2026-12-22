#!/usr/bin/env bash
# Two rows about a phone with no signal, because that is where this app is used.
#
# usage: airplane.sh --case cached --apk FILE --version 1.0.48 [--out ev]
#        airplane.sh --case first  --apk FILE --version 1.0.48 [--out ev]
#        airplane.sh --self-test
#
# ROW A, CACHED: the app has been opened once with a signal, so the service worker has filled its bucket. Radio off, cold
# start, and the page must still paint - and the run names the build it painted.
#
# ROW B, FIRST LAUNCH: a freshly installed app has no cache, because the cache is filled by a load and a load needs the
# network. That is the launch the people he hands the app to will hit: installed at home or in the shop, opened standing in
# the yard. The APK carries an offline page (assets/offline.html) and the wrapper loads it when the main frame fails, so the
# row requires either a painted page naming its build or that offline page - never a browser error page and never a blank
# screen.
#
# Exit 0 both rows as declared, 1 a row that failed, 3 could-not-run (no adb, no APK, a device that will not go offline).
set -uo pipefail

PKG=${PKG:-com.aethon.almahdy}
ACT=${ACT:-$PKG/.MainActivity}
WARM_WAIT=${AIRPLANE_WARM_WAIT:-90}

say() { echo "$*"; }

adb_up() { command -v adb >/dev/null 2>&1; }

airplane_on() {
  adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || true
  adb shell settings put global airplane_mode_on 1 >/dev/null 2>&1 || true
  adb shell su root am broadcast -a android.intent.action.AIRPLANE_MODE >/dev/null 2>&1 || true
  adb shell svc wifi disable >/dev/null 2>&1 || true
  adb shell svc data disable >/dev/null 2>&1 || true
}
airplane_off() {
  adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || true
  adb shell settings put global airplane_mode_on 0 >/dev/null 2>&1 || true
  adb shell svc wifi enable >/dev/null 2>&1 || true
  adb shell svc data enable >/dev/null 2>&1 || true
}
# THE PROBE THAT SAID "DOWN" FOR EVERYTHING, AND WHAT REPLACED IT.
# Run 50960060228 measured the first attempt: an ICMP ping answered DOWN with the radio on and with the radio off, so row A
# could never get a network and row B's "the device is offline" precondition was passing on a probe that had never once
# seen one. Run 50966351994 measured the second attempt: a curl/toybox-wget probe, and it died on its own plumbing
# ("NET_DETAIL: unbound variable" - the state was set inside a command substitution, so the parent shell never saw it).
# Both attempts had the same shape: a separate probe, standing in for the thing being measured.
# So there is no separate reachability probe any more. Each row proves its own precondition with the thing it is about:
#   row A is warm when the APP reports a page build with the radio on - that is the app itself saying it loaded the page.
#   row B is offline when the OS says airplane mode took, and a fresh install (uninstalled first, so no cache survives)
#   painting a page build would mean the device was NOT offline - that is now COULD-NOT-RUN, not a pass.
# radio_state and net_hint are evidence printed beside a row's line; neither decides a verdict on its own.
radio_state() {  # the OS's own words about the radio
  local am wf
  am=$(adb shell settings get global airplane_mode_on 2>/dev/null | tr -d '\r' | tail -1)
  wf=$(adb shell dumpsys wifi 2>/dev/null | tr -d '\r' | grep -m1 -oE 'Wi-Fi is (enabled|disabled)' | tail -1)
  echo "airplane-mode=${am:-unreadable} wifi=${wf:-unreadable}"
}
net_hint() {  # evidence only: what the device could see when a row did not get what it needed
  local p
  p=$(adb shell 'ping -c 1 -W 2 1.1.1.1 >/dev/null 2>&1 && echo UP || echo DOWN' 2>/dev/null | tr -d '\r' | tail -1)
  echo "$(radio_state) ping=${p:-nothing}"
}
offline_state_of() {  # $1 the airplane_mode_on reading -> offline|online|cannot-tell
  case "${1:-}" in
    1) echo offline ;;
    0) echo online ;;
    *) echo cannot-tell ;;
  esac
}
wait_build() {  # $1 seconds; prints the page build once the app reports one, and fails if it never does
  local i b
  for i in $(seq 1 "$1"); do
    b=$(page_build)
    [ -n "$b" ] && { echo "$b"; return 0; }
    sleep 1
  done
  return 1
}
launch() {
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  adb logcat -c >/dev/null 2>&1 || true
  adb shell am start -W -n "$ACT" >/dev/null 2>&1 || true
}
page_build() { adb logcat -d 2>/dev/null | tr -d '\r' | grep -o "page build build=[^ ]*" | tail -1 | sed 's/page build build=//'; }
offline_line() { adb logcat -d 2>/dev/null | tr -d '\r' | grep -c "offline first load:"; }
shot() {  # $1 path; prints the number of distinct colours, or "unknown"
  adb exec-out screencap -p > "$1" 2>/dev/null || { echo unknown; return; }
  if command -v magick >/dev/null 2>&1; then
    magick identify -format '%k' "$1" 2>/dev/null || echo unknown
  else
    echo unknown
  fi
}

verdict_cached() {  # $1 build seen, $2 version, $3 colours
  local b=$1 v=$2 c=$3
  if [ -z "$b" ]; then
    echo "FAIL: the app did not report a page build with the radio off, so the cached shell did not paint"; return 1
  fi
  if [ "$b" = "err" ] || [ "$b" = "none" ]; then
    echo "FAIL: the app reported build=$b with the radio off, so the page it painted is not the app's own"; return 1
  fi
  case "$c" in
    ''|unknown) echo "COULD-NOT-RUN: the page build is $b, but the screenshot could not be read, so whether anything painted was not measured"; return 3 ;;
  esac
  if [ "$c" -le 3 ] 2>/dev/null; then
    echo "FAIL: the page build is $b but the screen has $c colours, so it painted nothing"; return 1
  fi
  echo "PASS: with the radio off the app painted $b ($c colours on the screen)"; return 0
}

verdict_first() {  # $1 offline-line count, $2 build seen, $3 colours
  local o=$1 b=$2 c=$3
  if [ "$o" -ge 1 ]; then
    echo "PASS: a first launch with no signal showed the app's own offline page (it logged offline first load)"; return 0
  fi
  if [ -n "$b" ] && [ "$b" != "err" ] && [ "$b" != "none" ]; then
    # A FRESH INSTALL HAS NO CACHE - it was uninstalled before it was installed. So a page build here means the device was
    # not offline, and the row did not test the launch it claims to test. That is could-not-run, never a pass.
    echo "COULD-NOT-RUN: a freshly installed app painted $b with the radio off, so the device was not offline and this row did not test a first launch with no signal"; return 3
  fi
  case "$c" in
    ''|unknown) echo "COULD-NOT-RUN: no page build and no offline page were logged, and the screenshot could not be read"; return 3 ;;
  esac
  if [ "$c" -le 3 ] 2>/dev/null; then
    echo "FAIL: a first launch with no signal painted a blank screen ($c colours) and logged neither a page build nor the offline page"; return 1
  fi
  echo "FAIL: a first launch with no signal logged neither the app's page nor its offline page, and painted $c colours - what it showed is WebView's own error page"; return 1
}

if [ "${1:-}" = "--self-test" ]; then
  n=0; fail=0
  ok() { n=$((n+1)); if eval "$2"; then echo "ok   $1"; else fail=$((fail+1)); echo "FAIL $1"; fi; }
  ok 'a cached launch that painted the page passes'      'verdict_cached almahdy-1.0.48 1.0.48 4211 >/dev/null'
  ok 'a cached launch with no page build is refused'     '! verdict_cached "" 1.0.48 4211 >/dev/null'
  ok 'a cached launch that painted nothing is refused'   '! verdict_cached almahdy-1.0.48 1.0.48 2 >/dev/null'
  ok 'a cached launch whose screen could not be read is could-not-run' 'verdict_cached almahdy-1.0.48 1.0.48 unknown >/dev/null; [ $? = 3 ]'
  ok 'a first launch that showed the offline page passes' 'verdict_first 1 "" 120 >/dev/null'
  ok 'a first launch that painted a page on a fresh install is could-not-run' 'verdict_first 0 almahdy-1.0.48 4000 >/dev/null; [ $? = 3 ]'
  ok 'a first launch showing a browser error page is refused' '! verdict_first 0 "" 88 >/dev/null'
  ok 'a first launch painting blank with nothing logged is refused' '! verdict_first 0 "" 1 >/dev/null'
  ok 'a first launch that could not be read is could-not-run' 'verdict_first 0 "" unknown >/dev/null; [ $? = 3 ]'
  ok 'airplane mode that took is offline'                 '[ "$(offline_state_of 1)" = offline ]'
  ok 'airplane mode that did not take is online'          '[ "$(offline_state_of 0)" = online ]'
  ok 'an unreadable airplane-mode setting is could-not-run' '[ "$(offline_state_of "")" = cannot-tell ]'
  if [ "$fail" = 0 ]; then echo "airplane self-test: $n passed"; exit 0; fi
  echo "airplane self-test: FAILED ($fail of $n)"; exit 1
fi

CASE=""; APK=""; VERSION=""; OUT=ev
while [ $# -gt 0 ]; do
  case "$1" in
    --case) CASE=${2:-}; shift 2 ;;
    --apk) APK=${2:-}; shift 2 ;;
    --version) VERSION=${2:-}; shift 2 ;;
    --out) OUT=${2:-}; shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done
[ -n "$CASE" ] && [ -n "$APK" ] && [ -n "$VERSION" ] || { echo "usage: airplane.sh --case cached|first --apk FILE --version V [--out DIR]" >&2; exit 2; }
adb_up || { echo "COULD-NOT-RUN: adb is not on this machine, so neither airplane row was measured"; exit 3; }
mkdir -p "$OUT"

case "$CASE" in
  cached)
    say "=== airplane row A: the app has been opened once with a signal, then the radio goes off"
    airplane_off >/dev/null
    adb install -r "$APK" >/dev/null 2>&1 || { echo "COULD-NOT-RUN: the APK could not be installed, so the cache could not be warmed and row A was not measured"; exit 3; }
    launch
    WARM=$(wait_build "$WARM_WAIT")
    [ -n "$WARM" ] || { echo "COULD-NOT-RUN: the app never reported a page build with the radio on ($(net_hint)), so the cache could not be warmed and row A was not measured"; exit 3; }
    say "warmed on: $WARM (radio: $(net_hint))"
    airplane_on >/dev/null; sleep 3
    launch; sleep 8
    C=$(shot "$OUT/airplane-cached.png"); B=$(page_build)
    say "painted: ${B:-no page build} ($C colours; radio: $(radio_state))"
    verdict_cached "$B" "$VERSION" "$C"; RC=$?
    airplane_off >/dev/null
    exit "$RC" ;;
  first)
    say "=== airplane row B: a freshly installed app, opened for the first time with no signal"
    airplane_on >/dev/null; sleep 3
    AM=$(adb shell settings get global airplane_mode_on 2>/dev/null | tr -d '\r' | tail -1)
    [ "$(offline_state_of "$AM")" = offline ] || { echo "COULD-NOT-RUN: the device would not go offline ($(net_hint)), so the first launch was not measured"; airplane_off; exit 3; }
    adb uninstall "$PKG" >/dev/null 2>&1 || true
    adb install "$APK" >/dev/null 2>&1 || { echo "COULD-NOT-RUN: the APK could not be installed with the radio off, so the first launch was not measured"; airplane_off; exit 3; }
    launch; sleep 10
    C=$(shot "$OUT/airplane-first.png"); B=$(page_build); O=$(offline_line)
    say "painted: ${B:-no page build}, offline page logged ${O} time(s) ($C colours; radio: $(radio_state))"
    verdict_first "$O" "$B" "$C"; RC=$?
    airplane_off >/dev/null
    exit "$RC" ;;
  *) echo "unknown case: $CASE" >&2; exit 2 ;;
esac

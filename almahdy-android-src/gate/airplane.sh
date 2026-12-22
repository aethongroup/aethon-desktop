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
# THE PATTERN THAT NEVER MATCHED. This read "page build build=<id>" and the app writes "page build <id>" - MainActivity:
# Log.i(TAG, "page build " + value). Run 50981524933 is what that cost: row A's warm-up waited 90 seconds for a line that
# was there the whole time and then reported COULD-NOT-RUN, "the app never reported a page build with the radio on". The
# parse is a named function over a file now, so a self-test can hold it against the line the app actually writes.
# THE LINE, AS IT ACTUALLY ARRIVES. MainActivity logs the result of a JavaScript probe through evaluateJavascript, so the
# value comes back JSON-encoded: page build "build=almahdy-1.0.49 start, bridge=object". Two runs were lost to this - first a
# pattern for "page build build=" (the quote is in the way), then a pattern that captured the quote and the "build=" with it,
# which made "build=err" read as a build named err and turned a failed page into a PASS. The value is the token after build=,
# unquoted.
parse_build() { sed -n 's/.*page build "\{0,1\}build=\([^ "]*\).*/\1/p' "$1" 2>/dev/null | tail -1; }
parse_offline() { grep -c "offline first load:" "$1" 2>/dev/null || true; }
parse_bundled() { grep -c "bundled shell: serving the page this APK carries" "$1" 2>/dev/null || true; }
app_log() { adb logcat -d 2>/dev/null | tr -d '\r' > /tmp/airplane-logcat.txt; echo /tmp/airplane-logcat.txt; }
page_build() { parse_build "$(app_log)"; }
offline_line() { parse_offline "$(app_log)"; }
bundled_line() { parse_bundled "$(app_log)"; }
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
  # err/none are the wrapper's own probe saying the page did not answer as a page - they are failures, never a build name.
  case "$b" in
    err|none|*err*|*none*)
      echo "FAIL: the app reported build=$b with the radio off, so the page it painted is not the app's own cached page - that is the offline page or a dead frame, not the shell"; return 1 ;;
  esac
  case "$c" in
    ''|unknown) echo "COULD-NOT-RUN: the page build is $b, but the screenshot could not be read, so whether anything painted was not measured"; return 3 ;;
  esac
  if [ "$c" -le 3 ] 2>/dev/null; then
    echo "FAIL: the page build is $b but the screen has $c colours, so it painted nothing"; return 1
  fi
  # AND IT HAS TO BE THIS RUN'S BUILD. A build name that does not carry the version this run shipped is a page from somewhere
  # else, and a row that passes on it says nothing about the cut being certified.
  case "$b" in
    *"$v"*) ;;
    *) echo "FAIL: the app reported build=$b with the radio off, which is not the $v build this run shipped"; return 1 ;;
  esac
  echo "PASS: with the radio off the app painted $b ($c colours on the screen)"; return 0
}

verdict_first() {  # $1 offline-line count, $2 build seen, $3 colours, $4 bundled-shell count, $5 version
  local o=$1 b=$2 c=$3 bl=${4:-0} v=${5:-}
  # THE SHELL THE APK CARRIES, PAINTED WITH NO SIGNAL: that is the pass main asked for on 2026-12-22 - the app he opens in
  # the yard is the app, not a notice. The offline notice stays a pass only as the last resort, and it says so.
  if [ "$bl" -ge 1 ] && [ -n "$b" ] && [ "$b" != "err" ] && [ "$b" != "none" ]; then
    case "$b" in *"$v"*) echo "PASS: a first launch with no signal painted the shell this APK carries, $b ($c colours on the screen)"; return 0 ;; esac
    echo "FAIL: a first launch with no signal painted the bundled shell, but it reports build=$b and this run shipped $v"; return 1
  fi
  if [ "$o" -ge 1 ]; then
    echo "PASS: a first launch with no signal showed the app's own offline page (it logged offline first load)"; return 0
  fi
  if [ -n "$b" ] && [ "$b" != "err" ] && [ "$b" != "none" ]; then
    # A FRESH INSTALL HAS NO CACHE, and the bundled shell would have logged its own line. A page build with no bundled line
    # means the device was not offline, and the row did not test the launch it claims to test: could-not-run, never a pass.
    echo "COULD-NOT-RUN: a freshly installed app painted $b with the radio off and never served the bundled shell, so the device was not offline and this row did not test a first launch with no signal"; return 3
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
  ok 'a first launch that showed the offline page passes as the last resort' 'verdict_first 1 "" 120 0 1.0.49 >/dev/null'
  ok 'a first launch that painted the bundled shell passes, and names it' 'verdict_first 0 almahdy-1.0.49 4000 1 1.0.49 >/dev/null'
  ok 'a bundled shell that reports another version is refused' '! verdict_first 0 almahdy-1.0.48 4000 1 1.0.49 >/dev/null'
  ok 'a bundled line with no build at all is not a pass' '! verdict_first 0 "" 4000 1 1.0.49 >/dev/null'
  ok 'a first launch that painted a page on a fresh install is could-not-run' 'verdict_first 0 almahdy-1.0.48 4000 0 1.0.49 >/dev/null; [ $? = 3 ]'
  ok 'a first launch showing a browser error page is refused' '! verdict_first 0 "" 88 >/dev/null'
  ok 'a first launch painting blank with nothing logged is refused' '! verdict_first 0 "" 1 >/dev/null'
  ok 'a first launch that could not be read is could-not-run' 'verdict_first 0 "" unknown >/dev/null; [ $? = 3 ]'
  printf 'I/ALMAHDY: page build "build=almahdy-1.0.49 start, bridge=object"\n' > /tmp/airplane-selftest-log.txt
  ok 'the page build is read out of the line the app actually writes, quotes and all' '[ "$(parse_build /tmp/airplane-selftest-log.txt)" = "almahdy-1.0.49" ]'
  ok 'the old pattern would have missed it' '! grep -q "page build build=" /tmp/airplane-selftest-log.txt'
  printf 'I/ALMAHDY: page build "build=err TypeError: undefined is not an object"\n' > /tmp/airplane-selftest-log.txt
  ok 'a probe that threw reads as err, not as a build named err' '[ "$(parse_build /tmp/airplane-selftest-log.txt)" = "err" ]'
  ok 'and err is refused rather than passed' '! verdict_cached "$(parse_build /tmp/airplane-selftest-log.txt)" 1.0.49 724 >/dev/null'
  ok 'a build that does not carry this version is refused' '! verdict_cached almahdy-1.0.48 1.0.49 4211 >/dev/null'
  ok 'the build this run shipped, on a painted screen, passes' 'verdict_cached almahdy-1.0.49 1.0.49 4211 >/dev/null'
  printf 'I/ALMAHDY: nothing about a page\n' > /tmp/airplane-selftest-log.txt
  ok 'a log with no page build reads empty' '[ -z "$(parse_build /tmp/airplane-selftest-log.txt)" ]'
  printf 'I/ALMAHDY: offline first load: -2 net::ERR_INTERNET_DISCONNECTED\n' > /tmp/airplane-selftest-log.txt
  ok 'the offline page line is counted' '[ "$(parse_offline /tmp/airplane-selftest-log.txt)" = "1" ]'
  rm -f /tmp/airplane-selftest-log.txt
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
    if [ -z "$WARM" ]; then
      echo "COULD-NOT-RUN: the app never reported a page build with the radio on ($(net_hint)), so the cache could not be warmed and row A was not measured"
      # WHAT THE APP DID INSTEAD. Without this, "no page build" is the same sentence for an app that showed its offline
      # page, an app that crashed and an app that never started - three faults with three different fixes.
      echo "the app's own lines from that launch (offline page logged $(offline_line) time(s)):"
      grep -E "ALMAHDY|page build|offline|AndroidRuntime|FATAL" /tmp/airplane-logcat.txt 2>/dev/null | tail -8 || true
      adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -m1 "mResumedActivity" || true
      exit 3
    fi
    say "warmed on: $WARM (radio: $(net_hint))"
    airplane_on >/dev/null; sleep 3
    launch; sleep 8
    C=$(shot "$OUT/airplane-cached.png"); B=$(page_build); BL=$(bundled_line)
    say "painted: ${B:-no page build} ($C colours; radio: $(radio_state); bundled shell served ${BL} time(s))"
    verdict_cached "$B" "$VERSION" "$C"; RC=$?
    # AFTER THE VERDICT, NEVER BEFORE IT. This note read $RC to decide whether to print, and it sat above the line that sets
    # RC - so under `set -u` the row died with "RC: unbound variable" the first time the bundled shell actually painted
    # (run 51008517064, row A: "painted: almahdy-1.0.49 ... bundled shell served 1 time(s)", then the crash). The proof
    # main asked for was on the screen and the script fell over before it could say so.
    # THE OUTCOME THE ROW EXISTS FOR IS MET, BY THE OTHER MECHANISM, AND THE ROW SAYS SO. With the shell bundled, a cold
    # start with no signal paints the app either way; what changes is which copy painted, and a row that hid that would be
    # claiming the cache works when the package did the work.
    if [ "${BL:-0}" -ge 1 ] && [ "${RC:-0}" != 3 ]; then
      echo "the cached page did not serve with the radio off; the shell this APK carries did (build ${B:-unread})"
    fi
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
    C=$(shot "$OUT/airplane-first.png"); B=$(page_build); O=$(offline_line); BL=$(bundled_line)
    say "painted: ${B:-no page build}, offline page logged ${O} time(s), bundled shell served ${BL} time(s) ($C colours; radio: $(radio_state))"
    verdict_first "$O" "$B" "$C" "$BL" "$VERSION"; RC=$?
    airplane_off >/dev/null
    exit "$RC" ;;
  *) echo "unknown case: $CASE" >&2; exit 2 ;;
esac

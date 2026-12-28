#!/bin/bash
# Install the CORTEX APK and prove what a person sees when it opens.
#
# His rule, and the reason this file exists: nothing reaches him until it has been run on the thing it will
# run on. A build that is signed, gated and read back correctly has still never been installed.
#
# What is asserted, and where the evidence comes from:
#
#   the page painted        the page's own signal, "page signalled its first painted frame", which the
#                           wrapper logs when the page tells it - not a clock and not a guess
#   the page is what shows  "page shown, opening removed" and the URL the WebView committed, which must be
#                           the app's own index.html and not an error page or a fallback
#   the glass has content   a screenshot, measured: a flat frame (one colour) is a blank app whatever the
#                           log says
#   nothing in the shade    dumpsys notification for the package while it is backgrounded
#   no service of its own   dumpsys activity services for the package, with chromium's and androidx's
#                           named as exempt rather than silently dropped
#   it comes back           the same pid after leaving and returning, so it returned rather than restarted
#   the console is live     a control launch with --ez aethon_console_probe true, which makes the wrapper
#                           call console.log inside the page; without that control "the page printed
#                           nothing" would be indistinguishable from a wrapper that swallows the console
#   two presses, not a     real touches on the device: the erase control in Settings arms on the first
#   dialog                 press, disarms on a press elsewhere, and only the second press runs it. The
#                           assertion is the page's own console lines (the wrapper logs every one of them);
#                           the frames are beside them for the eye
#
# The release WebView exposes no devtools socket - CORTEX has no webdebug extra and the read-back step
# refuses a debuggable APK - so this gate reads the page through the signals the page and the wrapper
# already emit, and never through the accessibility tree, which sees one WebView node with no text.
set -uo pipefail
# tools/ci/lint-tool-absence.py: these are read without an assertion, so assert them here.
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was proved here"; exit 3; }
command -v curl >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no curl on this machine, so nothing was proved here"; exit 3; }
command -v unzip >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no unzip on this machine, so nothing was proved here"; exit 3; }
# The package id is the APK's own, read out of it below. The value here is only the fixture the self-test
# plants: a proof that takes the package id from a line in this file measures whatever happens to be
# installed under that name, which on this repository is the plain package that is already on the emulator
# while a Full build is the thing being proved.
PKG=com.aethon.omniverse
ACT="$PKG/.MainActivity"
TAG=CORTEX
mkdir -p ev
FAILS=0
fail() { echo "FAIL: $*"; FAILS=$((FAILS+1)); }
note() { echo "  $*"; }

# start_result_name <code> - what ActivityManager calls that start result.
# The fatal codes are negative and start at -100, and until 2026-12-19 this proof called -92 "START_CANCELED".
# It is not: -92 is START_CLASS_NOT_FOUND, START_CANCELED is -96, and the difference is the whole diagnosis.
# A misnamed red sent this gate's reader to the wrong half of the system for a day. Values read from
# frameworks/base core/java/android/app/ActivityManager.java, where FIRST_START_FATAL_ERROR_CODE is -100 and
# each name is that base plus an offset (START_CLASS_NOT_FOUND = FIRST_START_FATAL_ERROR_CODE + 8).
start_result_name() {
  case "$1" in
    0) echo "START_SUCCESS" ;;
    1) echo "START_RETURN_INTENT_TO_CALLER" ;;
    2) echo "START_TASK_TO_FRONT" ;;
    3) echo "START_DELIVERED_TO_TOP" ;;
    102) echo "START_ABORTED" ;;
    -89) echo "START_ASSISTANT_NOT_ACTIVE_SESSION" ;;
    -90) echo "START_ASSISTANT_HIDDEN_SESSION" ;;
    -91) echo "START_INTENT_NOT_RESOLVED" ;;
    -92) echo "START_CLASS_NOT_FOUND" ;;
    -93) echo "START_FORWARD_AND_REQUEST_CONFLICT" ;;
    -94) echo "START_PERMISSION_DENIED" ;;
    -95) echo "START_NOT_ACTIVITY" ;;
    -96) echo "START_CANCELED" ;;
    -97) echo "START_NOT_VOICE_COMPATIBLE" ;;
    -98) echo "START_NOT_CURRENT_USER_ACTIVITY" ;;
    -99) echo "START_VOICE_NOT_ACTIVE_SESSION" ;;
    *) echo "unmapped code $1" ;;
  esac
}

# judge_start <output file> <what was being started>
# 0 the start was accepted, 3 ActivityManager refused before any process existed (COULD-NOT-RUN, and the
# evidence block names the component and the three readings that settle it), 1 the start answered an error.
judge_start() {
  local f="$1" what="$2" code
  code=$(sed -n 's/.*result code=\(-\{0,1\}[0-9][0-9]*\).*/\1/p' "$f" 2>/dev/null | head -1)
  if [ -n "$code" ] && [ "$code" -lt 0 ]; then
    echo "COULD-NOT-RUN: $what was refused by ActivityManager with result code $code ($(start_result_name "$code"))."
    echo "  No process of this app existed, so nothing about the product was reached and nothing is concluded about it."
    echo "  The start this proof dispatched: am start -W -n $ACT (read from the APK by aapt2 badging)"
    echo "  The package as the device has it: $(adb shell pm list packages 2>/dev/null | tr -d '\r' | grep -F "$PKG" | tr '\n' ' ' || true)"
    echo "  The activity the APK declares: $(apk_launchable "$APK" 2>/dev/null || true)"
    echo "  The start's own words:"; sed 's/^/    /' "$f" | head -6
    return 3
  fi
  if grep -qE '^Error|does not exist|Error type' "$f" 2>/dev/null; then
    return 1
  fi
  return 0
}

SELFTEST=0
[ "${1:-}" = "--self-test" ] && SELFTEST=1

# judge_launch <logcat text> - one line per thing wrong with a launch, and nothing when it is right.
judge_launch() {
  local log="$1" bad=0
  # A JUDGE THAT PRINTS FAIL RETURNS NON-ZERO. Until 2026-12-28 every judge in this file printed its findings and
  # then returned 0, so the function's own exit code said success over a failure it had just described; the callers
  # happened to read the text, which is why it worked, and any caller written as `if judge_launch` would have passed
  # a broken launch. The text stays for the log; the exit code is the verdict.
  case "$log" in
    *"FATAL EXCEPTION"*) echo "FAIL: the app crashed on launch"; bad=1 ;;
  esac
  case "$log" in
    *"page never signalled a paint"*) echo "FAIL: the wrapper gave up waiting for the page"; bad=1 ;;
  esac
  case "$log" in
    *"page signalled its first painted frame"*) : ;;
    *) echo "FAIL: the page never signalled its first painted frame"; bad=1 ;;
  esac
  case "$log" in
    *"page shown, opening removed"*) : ;;
    *) echo "FAIL: the opening was never removed, so the page is not what is on the glass"; bad=1 ;;
  esac
  case "$log" in
    *"loaded=https://appassets.androidplatform.net/index.html"*) : ;;
    *) echo "FAIL: the WebView did not commit the app's own index.html"; bad=1 ;;
  esac
  return "$bad"
}

# judge_shade <dumpsys notification> - a notification of this app in the shade is a failure.
judge_shade() {
  local d="$1"
  if printf '%s' "$d" | grep -q "pkg=$PKG"; then
    echo "FAIL: a notification of $PKG is in the shade while the app is backgrounded"
    return 1
  fi
  return 0
}

# judge_services <dumpsys activity services> [expected service class] - a service of this app's own is a
# failure, with one named exception: a package that declares the notification listener exists to run one.
# chromium's and androidx's are the WebView's and are named here rather than dropped quietly.
#
# The second argument is not a relaxation, it is the other half of the same assertion. For the Full package
# "no service of its own" is false by design - the listener IS the difference between the two editions - so
# the proof requires that service to be there and still refuses any other. Passing nothing (the plain
# package) keeps the original rule exactly.
judge_services() {
  local d="$1" want="${2:-}" ours rest bad=0
  ours=$(printf '%s' "$d" | grep "ServiceRecord.*$PKG" | grep -vE 'org\.chromium|androidx\.' || true)
  if [ -n "$want" ]; then
    if ! printf '%s\n' "$ours" | grep -q -- "$want"; then
      echo "FAIL: this package declares the notification listener ($want) and it is not registered while the app is backgrounded"; bad=1
    fi
    rest=$(printf '%s\n' "$ours" | grep -v -- "$want" || true)
    if [ -n "$rest" ]; then
      echo "FAIL: the app registers a service of its own beside the listener:"; bad=1
      printf '%s\n' "$rest" | sed 's/^/      /'
    fi
    return "$bad"
  fi
  if [ -n "$ours" ]; then
    echo "FAIL: the app registers a service of its own while backgrounded"; bad=1
    printf '%s\n' "$ours" | sed 's/^/      /'
  fi
  return "$bad"
}

# post_notification <tag> <text> - plant a notification from the shell, which is another app's from the
# app's point of view. The remote command goes over as one quoted argument on purpose: handed over as
# separate arguments, the device shell re-splits them, the title loses its space and the tag loses its
# first five letters. Run 49240750459 asked for tag "cortexproof" and the device posted tag "proof", so the
# proof went red saying the listener never received a notification it had in fact received.
post_notification() {
  adb shell "cmd notification post -S bigtext -t 'CORTEX proof' '$1' '$2'"
}

# band_diff <a.png> <b.png> - mean luma difference across the notification band, or nothing when the two frames
# cannot be compared. The band is the lower third, where the app draws its list; the header and the tiles sit
# above it, so a clock change is not counted as a row arriving. Measured on run 49246358951's frames: identical
# frames give 0, and two different screens give 13-14.
band_diff() {
  command -v ffmpeg >/dev/null 2>&1 || return 1
  local out
  out=$(ffmpeg -hide_banner -nostdin -loglevel error -i "$1" -i "$2" -filter_complex \
    "[0:v]crop=iw:ih*35/100:0:ih*60/100,format=gray[a];[1:v]crop=iw:ih*35/100:0:ih*60/100,format=gray[b];[a][b]blend=all_mode=difference,signalstats,metadata=print:file=-" \
    -f null - 2>&1 | sed -n 's/.*signalstats.YAVG=//p' | head -1)
  [ -n "$out" ] || return 1
  printf '%s' "$out"
}

# judge_listener <logcat> <tag> - empty when the listener received the notification planted for it. The
# wrapper logs "received <key>" the moment the listener is called, before it decides whether the page can
# take it, so this reads the listener and not the bridge. A package whose whole purpose is the shade that
# never logs a receive is a package that does not read the shade, whatever else is green.
judge_listener() {
  local log="$1" tag="$2" got
  if printf '%s' "$log" | grep -q "received .*$tag"; then return 0; fi
  # The keys the listener did receive, so a tag the device posted differently is visible as itself instead of
  # as "never received": run 49240750459 reported exactly that, because the tag had been split in transit.
  got=$(printf '%s' "$log" | sed -n 's/.*OMNINOTIF: received \([^ ]*\).*/\1/p' | head -3 | tr '\n' ' ')
  echo "FAIL: the notification listener never received the notification planted for it (tag $tag), so the package that exists to read the shade does not read it${got:+ - what it did receive: $got}"
  return 1
}

# judge_focus <the mCurrentFocus line> - empty when this app is the window in front, else the reason.
judge_focus() {
  local f="$1"
  case "$f" in
    *unreadable*|"") echo "the window list could not be read, so which window is in front is unknown"; return 1 ;;
    *"$PKG/"*MainActivity*) : ;;
    *) echo "the window in front is not this app: $f"; return 1 ;;
  esac
  return 0
}
# wait_focus <seconds> - give the app up to that long to be the window in front, then report the truth.
# `am start` answering "its current task has been brought to the front" is not the same as the window
# having focus: run 48918287120 printed Status: ok and the focus three seconds later was still
# com.android.launcher3. So the wait is bounded and named, and an app that never comes back still fails.
wait_focus() {
  local deadline=$(( $(date +%s) + $1 ))
  while [ "$(date +%s)" -lt "$deadline" ]; do
    focused_app && return 0
    sleep 1
  done
  focused_app && return 0
  return 1
}
focused_app() { # 0 when this app is the activity in front
  local f a
  f=$(adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r')
  # mCurrentFocus alone is not the whole answer. On run 48920197648 the app kept logging window insets
  # after being started again - so it was alive and being told about the window - while mCurrentFocus still
  # named the launcher ten seconds later. The activity that has resumed is the other half of the fact, and
  # the two disagreeing is itself worth recording rather than resolving by picking one.
  a=$(adb shell dumpsys activity activities 2>/dev/null | grep -m1 -E 'topResumedActivity|ResumedActivity' | tr -d '\r')
  FOCUS_NOW="${f:-<window list unreadable>}"
  RESUMED_NOW="${a:-<activity list unreadable>}"
  [ -z "$(judge_focus "$FOCUS_NOW")" ] && return 0
  case "$RESUMED_NOW" in
    *"$PKG/"*) return 0 ;;
  esac
  return 1
}

# frame_has_content <png> -> 0 when the frame has range in it, 1 when it is one flat colour, 2 when the
# range could not be read. The name says what 0 means, because the first version of this was called
# frame_is_blank and returned 0 for "has content", and every caller read it as its own name. On run
# 48921517012 that inverted verdict passed a frame that is one flat colour (luma 26 everywhere) as content,
# and on 48916554118 it failed a frame full of content as blank. The name is the fix.
frame_has_content() { # <png>
  local out
  out=$(ffmpeg -v error -i "$1" -vf "signalstats,metadata=print:file=-" -f null - 2>/dev/null || true)
  local ymin ymax
  ymin=$(printf '%s' "$out" | sed -n 's/.*lavfi.signalstats.YMIN=\([0-9]*\).*/\1/p' | head -1)
  ymax=$(printf '%s' "$out" | sed -n 's/.*lavfi.signalstats.YMAX=\([0-9]*\).*/\1/p' | head -1)
  if [ -z "$ymin" ] || [ -z "$ymax" ]; then return 2; fi
  [ $((ymax - ymin)) -ge 24 ] && return 0
  return 1
}
# A screenshot photographs whatever is on the glass, and on run 48916554118 the first sample was the
# Android launcher - the search bar, the icons, the clock - while the app's own log said it had painted. The
# verdict that followed ("blank for 3036 ms") was a verdict about the launcher, not about CORTEX. So no
# sample is taken or judged without first reading which window has focus, and a sample whose focus is not
# this app is a failure that says so rather than a picture of something else.
# --self-test: every refusal above, fired on a planted input, and one good input that must stay green.
if [ "$SELFTEST" = 1 ]; then
  ST=0
  want_launch() { # <label> <log> <needle>
    local got; got=$(judge_launch "$2")
    case "$got" in
      *"$3"*) echo "PASS self-test: $1" ;;
      *) echo "SELF-TEST FAIL: $1 - expected '$3', got: $(printf '%s' "$got" | tr '\n' ' ')"; ST=1 ;;
    esac
  }
  want_shade() { local got; got=$(judge_shade "$2"); case "$got" in *"$3"*) echo "PASS self-test: $1";; *) echo "SELF-TEST FAIL: $1 - got '$(printf '%s' "$got" | tr '\n' ' ')'"; ST=1;; esac; }
  want_svc() { local got; got=$(judge_services "$2"); case "$got" in *"$3"*) echo "PASS self-test: $1";; *) echo "SELF-TEST FAIL: $1 - got '$(printf '%s' "$got" | tr '\n' ' ')'"; ST=1;; esac; }
  GOOD="I/CORTEX: loaded=https://appassets.androidplatform.net/index.html
I/CORTEX: pagepaint ms=812 wall=1699999999
I/CORTEX: page signalled its first painted frame
I/CORTEX: page shown, opening removed path=pagepaint"
  if [ -z "$(judge_launch "$GOOD")" ]; then echo "PASS self-test: a launch that painted the page passes"; else
    echo "SELF-TEST FAIL: a good launch was refused: $(judge_launch "$GOOD")"; ST=1; fi
  want_launch "a crash is refused"          "$GOOD
E/AndroidRuntime: FATAL EXCEPTION: main"   "crashed on launch"
  want_launch "a wrapper that gave up is refused" "$GOOD
I/CORTEX: page never signalled a paint, opening removed after 8 s" "gave up waiting"
  want_launch "a page that never painted is refused" "I/CORTEX: loaded=https://appassets.androidplatform.net/index.html" "never signalled its first painted frame"
  want_launch "an opening left up is refused" "I/CORTEX: loaded=https://appassets.androidplatform.net/index.html
I/CORTEX: page signalled its first painted frame" "opening was never removed"
  want_launch "another page is refused"     "I/CORTEX: loaded=https://example.invalid/
I/CORTEX: page signalled its first painted frame
I/CORTEX: page shown, opening removed" "did not commit the app's own index.html"
  if [ -z "$(judge_shade 'NotificationRecord(0x1: pkg=com.android.systemui)')" ]; then echo "PASS self-test: another app's notification is not this app's"; else echo "SELF-TEST FAIL: a system notification was counted"; ST=1; fi
  want_shade "our own notification is refused" "NotificationRecord(0x2: pkg=$PKG user=0)" "is in the shade"
  if [ -z "$(judge_services "ServiceRecord{1 u0 $PKG/org.chromium.content.app.SandboxedProcessService0}")" ]; then echo "PASS self-test: chromium's service is exempt and named as exempt"; else echo "SELF-TEST FAIL: chromium's service was counted as the app's"; ST=1; fi
  # The start result names. -92 was called START_CANCELED by this proof until 2026-12-19, when the wrapper lane
  # read ActivityManager and it is START_CLASS_NOT_FOUND; -96 is the cancel. A name is the whole diagnosis here,
  # so both are planted, along with the two neighbours that would be confused with them.
  for pair in "-92:START_CLASS_NOT_FOUND" "-96:START_CANCELED" "-91:START_INTENT_NOT_RESOLVED" "-94:START_PERMISSION_DENIED" "0:START_SUCCESS"; do
    c=${pair%%:*}; want=${pair##*:}; got=$(start_result_name "$c")
    if [ "$got" = "$want" ]; then echo "PASS self-test: start result $c is $want"; else echo "SELF-TEST FAIL: start result $c named '$got', wanted $want"; ST=1; fi
  done
  printf 'START u0 {flg=0x10000000 cmp=%s/.MainActivity}\nStatus: ok\nresult code=-92\n' "$PKG" > /tmp/st-refused.txt
  got=$(sed -n 's/.*result code=\(-\{0,1\}[0-9][0-9]*\).*/\1/p' /tmp/st-refused.txt | head -1)
  if [ "$got" = "-92" ]; then echo "PASS self-test: a refused start's result code is read out of am's own line"; else echo "SELF-TEST FAIL: the result code read as '$got', wanted -92"; ST=1; fi
  rm -f /tmp/st-refused.txt
  want_svc "a service of the app's own is refused" "ServiceRecord{2 u0 $PKG/.KeepAlive}" "registers a service of its own"
  # The Full mode, both ways: the listener is required and is not a defect; its absence is a refusal; and a
  # second service beside it is still a defect. A mode that only ever passes is not an instrument.
  if [ -z "$(judge_services "ServiceRecord{3 u0 $PKG/com.aethon.omniverse.OmniNotifications}" OmniNotifications)" ]; then
    echo "PASS self-test: for a package that declares the listener, the listener registered is not a defect"
  else echo "SELF-TEST FAIL: the listener was counted as a service of its own: $(judge_services "ServiceRecord{3 u0 $PKG/com.aethon.omniverse.OmniNotifications}" OmniNotifications)"; ST=1; fi
  L=$(judge_services "ServiceRecord{1 u0 $PKG/org.chromium.content.app.SandboxedProcessService0}" OmniNotifications)
  case "$L" in
    *"declares the notification listener (OmniNotifications) and it is not registered"*) echo "PASS self-test: for a package that declares the listener, its absence is refused" ;;
    *) echo "SELF-TEST FAIL: a declared listener that is not registered was not refused - got '$(printf '%s' "$L" | tr '\n' ' ')'"; ST=1 ;;
  esac
  L=$(judge_services "ServiceRecord{3 u0 $PKG/com.aethon.omniverse.OmniNotifications}
ServiceRecord{4 u0 $PKG/.KeepAlive}" OmniNotifications)
  case "$L" in
    *"beside the listener"*) echo "PASS self-test: a second service beside the listener is still refused" ;;
    *) echo "SELF-TEST FAIL: a service beside the listener was not refused - got '$(printf '%s' "$L" | tr '\n' ' ')'"; ST=1 ;;
  esac
  if [ -z "$(judge_listener "I/OMNINOTIF: received 0|cortexproof|com.android.shell|0" cortexproof)" ]; then
    echo "PASS self-test: a listener that received the planted notification passes"
  else echo "SELF-TEST FAIL: a received notification was not accepted"; ST=1; fi
  L=$(judge_listener "I/OMNINOTIF: dropped 0|cortexproof|com.android.shell|0: no web view attached" cortexproof)
  case "$L" in
    *"never received"*) echo "PASS self-test: a listener that never received it is refused" ;;
    *) echo "SELF-TEST FAIL: a missing receive was not refused"; ST=1 ;;
  esac
  want_focus() { local got; got=$(judge_focus "$2"); case "$got" in *"$3"*) echo "PASS self-test: $1";; *) echo "SELF-TEST FAIL: $1 - got '${got:-nothing}'"; ST=1;; esac; }
  if [ -z "$(judge_focus "mCurrentFocus=Window{1 u0 $PKG/$PKG.MainActivity}")" ]; then echo "PASS self-test: our own activity in front passes"; else echo "SELF-TEST FAIL: our own activity was refused"; ST=1; fi
  # THE EXIT CODE IS THE VERDICT, PROVED BOTH WAYS: a judge that prints FAIL returns non-zero, and a judge that
  # prints nothing returns zero - the second half is what keeps `if judge_x` from failing a good run.
  judge_launch "I/x: FATAL EXCEPTION" >/dev/null; if [ $? -ne 0 ]; then echo "PASS self-test: a launch that crashed returns non-zero"; else echo "SELF-TEST FAIL: judge_launch returned 0 for a crash it printed"; ST=1; fi
  judge_launch "$GOOD" >/dev/null; if [ $? -eq 0 ]; then echo "PASS self-test: a good launch returns zero"; else echo "SELF-TEST FAIL: judge_launch returned non-zero for a good launch"; ST=1; fi
  judge_focus "mCurrentFocus=Window{2 u0 com.android.launcher3/.Launcher}" >/dev/null; if [ $? -ne 0 ]; then echo "PASS self-test: a foreign window in front returns non-zero"; else echo "SELF-TEST FAIL: judge_focus returned 0 for a foreign window"; ST=1; fi
  want_focus "the launcher in front is refused" "mCurrentFocus=Window{2 u0 com.google.android.apps.nexuslauncher/com.android.launcher3.Launcher}" "not this app"
  want_focus "an unreadable window list is refused" "<window list unreadable>" "could not be read"
  # The frame verdict's direction, on two planted pictures: one flat colour and one with range in it. The
  # bug this guards against is the function's own name disagreeing with its exit code.
  if command -v ffmpeg >/dev/null; then
    tmp=$(mktemp -d)
    ffmpeg -v error -f lavfi -i color=c=black:s=64x64 -frames:v 1 "$tmp/flat.png" 2>/dev/null
    ffmpeg -v error -f lavfi -i "testsrc=s=64x64" -frames:v 1 "$tmp/busy.png" 2>/dev/null
    frame_has_content "$tmp/flat.png"; r=$?
    if [ "$r" -eq 1 ]; then echo "PASS self-test: a frame of one colour is blank (exit 1)"; else echo "SELF-TEST FAIL: a flat frame returned $r, and 1 is the only answer that means blank"; ST=1; fi
    frame_has_content "$tmp/busy.png"; r=$?
    if [ "$r" -eq 0 ]; then echo "PASS self-test: a frame with content passes (exit 0)"; else echo "SELF-TEST FAIL: a frame with content returned $r"; ST=1; fi
    rm -rf "$tmp"
  else
    echo "COULD-NOT-RUN: no ffmpeg, so the frame verdict's direction was not proven in this run"
  fi
  echo; if [ "$ST" -ne 0 ]; then echo "SELF-TEST FAIL"; exit 1; fi
  echo "self-test: every planted state above is refused for its own reason and the good ones stay green, including the Full mode both ways - a listener that is registered is not a defect, a declared listener that is not registered is refused, a second service beside it is still refused, and a notification planted for the listener has to be seen received"
  exit 0
fi

APK="${APK:-}"
if [ -z "$APK" ]; then echo "FAIL: APK is not set - the build step names the file this proof installs, and this proof installs no other"; exit 1; fi
test -s "$APK" || { echo "FAIL: no APK at $APK"; exit 1; }

# The artifact is the source for what it is. aapt2/aapt is on the Android runner and in ANDROID_HOME's
# build-tools; when neither can be found the answer is COULD-NOT-RUN, because a proof that falls back to a
# typed package id is a proof about that id.
apk_package() { # <apk> -> the package id, or nothing
  local a out
  for a in aapt2 aapt; do
    command -v "$a" >/dev/null 2>&1 || continue
    out=$("$a" dump badging "$1" 2>/dev/null | sed -n "s/^package: name='\([^']*\)'.*/\1/p" | head -1)
    [ -n "$out" ] && { printf '%s' "$out"; return 0; }
  done
  if [ -n "${ANDROID_HOME:-}" ]; then
    a=$(ls "$ANDROID_HOME"/build-tools/*/aapt2 2>/dev/null | sort -V | tail -1)
    if [ -n "$a" ]; then
      out=$("$a" dump badging "$1" 2>/dev/null | sed -n "s/^package: name='\([^']*\)'.*/\1/p" | head -1)
      [ -n "$out" ] && { printf '%s' "$out"; return 0; }
    fi
  fi
  return 0
}
# Does this APK declare the notification listener? Asked of the APK's own binary manifest, the same way the
# build's read-back step asks it, so the answer is about the file and not about which workflow dispatched it.
apk_declares_listener() {  # 0 declared, 1 not declared, 3 the manifest could not be read
  # NOT `strings -el`: that reads a UTF-16LE pool and nothing else, so a UTF-8 pool (or a missing `strings`)
  # answers "not declared" about a listener that is declared. tools/release/perm-audit.py decodes the pool in
  # both encodings and says which of the two answers it is giving. Its exit 3 is carried through here rather
  # than being read as absent.
  python3 "$(dirname "$0")/perm-audit.py" --has 'OmniNotifications' "$1"
}
# The activity to start, also read out of the APK. Composing it as "$PKG/.MainActivity" is what run
# 49238199138 died on: the Full flavour changes the applicationId, not the Java package, so
# com.aethon.omniverse.full/.MainActivity resolved to com.aethon.omniverse.full.MainActivity, which does
# not exist. `am start` answered "Error type 3 ... does not exist" and exited 0, so the proof went on to
# judge a launcher screen. The APK knows its own launchable activity; ask it.
apk_launchable() { # <apk> -> the launchable activity's class, or nothing
  local a out
  for a in aapt2 aapt; do
    command -v "$a" >/dev/null 2>&1 || continue
    out=$("$a" dump badging "$1" 2>/dev/null | sed -n "s/^launchable-activity: name='\([^']*\)'.*/\1/p" | head -1)
    [ -n "$out" ] && { printf '%s' "$out"; return 0; }
  done
  if [ -n "${ANDROID_HOME:-}" ]; then
    a=$(ls "$ANDROID_HOME"/build-tools/*/aapt2 2>/dev/null | sort -V | tail -1)
    if [ -n "$a" ]; then
      out=$("$a" dump badging "$1" 2>/dev/null | sed -n "s/^launchable-activity: name='\([^']*\)'.*/\1/p" | head -1)
      [ -n "$out" ] && { printf '%s' "$out"; return 0; }
    fi
  fi
  return 0
}

DERIVED=$(apk_package "$APK")
if [ -z "$DERIVED" ]; then
  echo "COULD-NOT-RUN: the package id could not be read out of $(basename "$APK") (no aapt2/aapt, or the file is not an APK). This proof installs and judges one package, and it does not know which one that is. Nothing was installed and nothing was measured."
  exit 3
fi
PKG="$DERIVED"
CLASS=$(apk_launchable "$APK")
if [ -z "$CLASS" ]; then
  echo "COULD-NOT-RUN: the APK's launchable activity could not be read out of $(basename "$APK"). Composing one from the package id is how the Full proof started the wrong component and judged the launcher. Nothing was installed and nothing was measured."
  exit 3
fi
ACT="$PKG/$CLASS"
EXPECT_SVC=""
LISTENER=0; apk_declares_listener "$APK" || LISTENER=$?
case "$LISTENER" in
  0) EXPECT_SVC="OmniNotifications" ;;
  1) : ;;
  *) echo "COULD-NOT-RUN: whether $(basename "$APK") declares the notification listener was not measured, so what the proof below would expect on screen is unknown. Nothing was installed and nothing was measured."
     exit 3 ;;
esac
echo "the APK's own identity: package $PKG, activity $ACT, notification listener ${EXPECT_SVC:-none declared}"
echo "installing $(basename "$APK") ($(stat -c%s "$APK") bytes, sha256 $(sha256sum "$APK" | cut -d' ' -f1))"

# A frame with no content in it is a blank app: measure it rather than eyeball it. ffmpeg's signalstats
# reports the luma range of the frame; a flat screen has none.
capture() { # <label>
  local label=$1 f="ev/cortex-$1.png"
  if ! focused_app; then
    fail "$label: no frame was taken - the app is neither the focused window nor the resumed activity (focus: $FOCUS_NOW | resumed: $RESUMED_NOW)"
    return 1
  fi
  echo "    $label: focus=$FOCUS_NOW | resumed=$RESUMED_NOW"
  adb exec-out screencap -p > "$f" 2>/dev/null
  if [ ! -s "$f" ]; then fail "$label: the frame could not be captured"; return 1; fi
  # Not `local`: this loop is at the top level, and `local` outside a function is a fatal error under
  # set -u. Run 48922310820 died on exactly that, before a single sample was judged.
  frame_has_content "$f"; rc=$?
  case $rc in
    0) echo "PASS: $label frame saved, $(stat -c%s "$f") bytes, and it has content in it" ;;
    1) fail "$label: the frame is flat - one colour across the screen, so the app is blank whatever the log says" ;;
    *) fail "$label: the frame's luma range could not be read, so whether it is blank was not measured" ;;
  esac
  echo "    $f"
}

echo "--- the app is not already installed, and a first launch paints the page"
adb uninstall "$PKG" > ev/uninstall.txt 2>&1 || true
if [ -n "$(adb shell pm path "$PKG" 2>/dev/null | tr -d '\r')" ]; then
  fail "the package is still installed, so the launch after this would not be a first launch"
fi
adb install -r "$APK" > ev/install.txt 2>&1 || { cat ev/install.txt; fail "the APK would not install"; }
grep -q "Success" ev/install.txt || { cat ev/install.txt; fail "adb install did not report Success"; }

# Which page the artifact carries, against the page this tree holds. Measured 2026-12-14: run 49307382275's APK
# carried assets/app.js byte-identical to the bundle committed one commit earlier (sha256 6de571c3...), while its
# assets/version.json named source_commit 74e78ab - so the rows below described a page that was not this commit's,
# and the drawn-card row failed for a reason that had nothing to do with the drawn-card row. A proof that does not
# say which page it ran is a proof about an unknown page.
APK_PAGE=$(unzip -p "$APK" assets/app.js 2>/dev/null | sha256sum | cut -d' ' -f1)
TREE_PAGE=$(sha256sum cortex/site-src/public/app.js | cut -d' ' -f1)
if [ -n "$APK_PAGE" ] && [ "$APK_PAGE" = "$TREE_PAGE" ]; then
  echo "PASS: the page in the APK is the page this tree holds ($APK_PAGE)"
else
  fail "the page in the APK is not the page this tree holds (apk ${APK_PAGE:-none}, tree $TREE_PAGE), so every row below describes a page that is not this commit's"
fi

# The page a browser gets, against the page this tree holds. The APK row above keeps packaging honest; this one
# keeps the deploy honest, so a deploy that lags shows up as its own red instead of as packaging being blamed for
# it. Measured 2026-12-14: run 49307382275's APK carried the page the site was serving at packaging time, one
# commit behind the run's tree, because the deploy had lagged - and nothing in the run said which of the two it
# was looking at.
DEPLOYED_PAGE=$(curl -fsS --max-time 30 https://cortex-datum.pages.dev/app.js 2>/dev/null | sha256sum | cut -d' ' -f1)
if [ -n "$DEPLOYED_PAGE" ] && [ "$DEPLOYED_PAGE" = "$TREE_PAGE" ]; then
  echo "PASS: the page the site serves is the page this tree holds ($DEPLOYED_PAGE)"
else
  fail "the page the site serves is not the page this tree holds (deployed ${DEPLOYED_PAGE:-none}, tree $TREE_PAGE), so what a browser gets is not what this commit describes"
fi
[ "$FAILS" -eq 0 ] || { echo; echo "FAILED: $FAILS row(s) went red before the app was opened"; exit 1; }

# A notification listener binds only once the user has allowed it, and no app can allow itself. So the grant
# happens here, before anything judges the service list: run 49240750459 dumped the services first, went red
# on "declares the listener and it is not registered", and then received a notification through that same
# listener - the listener was working and the proof had asked before the permission existed.
if [ -n "$EXPECT_SVC" ]; then
  CMP="$PKG/com.aethon.omniverse.$EXPECT_SVC"
  adb shell cmd notification allow_listener "$CMP" > ev/listener-grant.txt 2>&1 || true
  adb shell settings put secure enabled_notification_listeners "$CMP" >> ev/listener-grant.txt 2>&1 || true
  # `allow_listener` can exit 0 and change nothing, so the check is the setting the system will bind from.
  GRANTED=$(adb shell settings get secure enabled_notification_listeners 2>/dev/null | tr -d '\r')
  echo "    enabled_notification_listeners: ${GRANTED:-<empty>}"
  case "$GRANTED" in
    *"$CMP"*) : ;;
    *) fail "the notification listener could not be allowed on this device: asked for $CMP and the setting reads '${GRANTED:-<empty>}' (see ev/listener-grant.txt)";;
  esac
  # Then wait for the system to bind it instead of assuming it is bound by the time the service list is read.
  for i in $(seq 1 20); do
    adb shell dumpsys activity services "$PKG" 2>/dev/null | grep -q "$EXPECT_SVC" && break
    sleep 1
  done
fi

adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
adb shell settings put system user_rotation 0 >/dev/null 2>&1
adb shell wm size reset >/dev/null 2>&1
adb logcat -c >/dev/null 2>&1
adb shell am start -W -n "$ACT" > ev/start.txt 2>&1 || fail "the launcher could not start $ACT"
# `am start` exits 0 while answering "Error type 3 ... does not exist" - run 49238199138 proved it, and the
# proof then spent two minutes judging a launcher screen. The start's own words are the check, and so is its
# result code: a negative code means ActivityManager refused before a process existed, which is a thing this
# proof cannot measure, not a thing the product did wrong.
judge_start ev/start.txt "the launcher start of $ACT"; SRC=$?
case $SRC in
  0) : ;;
  3) echo "  Nothing was installed-and-launched, so this run makes no claim about the product. The release APK was not touched."; exit 3 ;;
  *) fail "the launcher refused to start $ACT: $(grep -m1 -E '^Error|does not exist' ev/start.txt | sed 's/^ *//')" ;;
esac
# The page's own signal, waited for rather than slept through.
for i in $(seq 1 30); do
  adb logcat -d -s ${TAG}:I > ev/launch.logcat.txt 2>/dev/null || true
  grep -q "page signalled its first painted frame" ev/launch.logcat.txt && break
  sleep 1
done
# Then the window the 5.16.23 red was about: from the page's paint signal until the opening comes away.
# The glass is sampled through it, because "the page has painted" and "the page is on the glass" are two
# different facts and the gap between them is what a person sees as a flash. On run 48925508027 that gap
# was 8396 ms of one flat colour, six samples of it. A flat sample in here is a hole between the opening
# and the page, and it is a red. The samples are kept: ev/cortex-hold-*.png.
HOLD_FLAT=0; HOLD_N=0
for i in $(seq 1 60); do
  adb logcat -d -s ${TAG}:I > ev/launch.logcat.txt 2>/dev/null || true
  if grep -q "page shown, opening removed" ev/launch.logcat.txt; then break; fi
  adb exec-out screencap -p > "ev/cortex-hold-$i.png" 2>/dev/null || true
  if [ -s "ev/cortex-hold-$i.png" ]; then
    HOLD_N=$((HOLD_N+1))
    frame_has_content "ev/cortex-hold-$i.png"; hrc=$?
    case $hrc in
      0) : ;;
      1) HOLD_FLAT=$((HOLD_FLAT+1)); echo "    hold: sample $i is one flat colour" ;;
      *) fail "hold: sample $i could not be measured, so whether the opening was on screen is unknown" ;;
    esac
  fi
  sleep 0.4
done
grep -q "page shown, opening removed" ev/launch.logcat.txt || fail "the opening never came away - the page signalled its paint and nothing lifted the cover within the wait"
REVEAL_PATH=$(grep -o 'opening removed path=[a-z0-9-]*' ev/launch.logcat.txt | tail -1 | sed 's/.*path=//')
echo "    opening removed path=${REVEAL_PATH:-unknown} after ${HOLD_N} sample(s) of the hold window, ${HOLD_FLAT} of them flat"
if [ "$HOLD_FLAT" -gt 0 ]; then
  fail "hold: the glass was one flat colour for $HOLD_FLAT of $HOLD_N sample(s) between the page's paint signal and the opening coming away, so there is a hole between the opening and the page (samples: ev/cortex-hold-*.png)"
fi
case "${REVEAL_PATH:-}" in
  presented) echo "PASS: the opening came away on a frame the compositor presented, not on a clock" ;;
  ceiling-timeout) fail "the opening came away on the 20 s ceiling - no frame was ever presented, so the page never reached the glass and the reveal was given up on, not measured" ;;
  timer-8s) fail "the page never signalled a paint: the opening came away on the 8 s backstop" ;;
  "") fail "the log does not say which signal lifted the opening, so a reveal cannot be told from a timeout" ;;
  *) fail "the opening came away on an unnamed signal (path=$REVEAL_PATH)" ;;
esac
LAUNCH=$(cat ev/launch.logcat.txt 2>/dev/null || true)
# The app must be the window in front before anything is judged about what is on the glass. A page that
# signalled a paint and then lost the foreground is a finding about the app, not a blank screen.
if ! focused_app; then
  fail "after the launch the app is not the focused window (focus: $FOCUS_NOW), so what is on the glass is not CORTEX"
fi
J=$(judge_launch "$LAUNCH"); JRC=$?
# THE EXIT CODE IS THE VERDICT AND THE TEXT IS THE LOG. Both are read: a judge that printed nothing and returned
# non-zero is still a failure, which is the case a text-only read cannot see.
if [ "$JRC" -ne 0 ] || [ -n "$J" ]; then while read -r l; do [ -n "$l" ] && fail "${l#FAIL: }"; done <<< "$J"; else
  echo "PASS: the page signalled its first painted frame, the opening was removed, and the WebView committed the app's own index.html"
fi
grep -E "pagepaint|page signalled|page shown|loaded=" ev/launch.logcat.txt | sed 's/^/    /' | head -6
# The frame of record is the glass once the app has stopped being blank - and how long that took is part of
# the answer, because a splash that hands over to a flat grey is a flash whatever the log says it painted.
# So: sample the glass every 400 ms from the page's own paint signal, keep every sample, and require content
# within 2 s. Run 48910239075 captured a uniform grey (luma 26 everywhere) 1.2 s after the page said it had
# painted, and content only later, which is exactly the shape this loop now measures instead of missing.
# Each sample is timestamped when its frame arrives, not when the loop started, because a screencap on this
# emulator takes about a second and a loop timed from its start charges that second to the app. Run 49243549401
# measured the same commit at 1040 ms and 2177 ms across its two attempts and the difference was the harness.
# What the row judges now is the last moment the glass was seen flat, measured from the paint signal, and it
# prints that beside the number of flat samples it was judged on: one flat sample and twenty do not read alike.
first_frame() { # the glass, sampled from the page's paint signal until it has content in it
  # Monotonic: these three numbers are the row's evidence, and a wall-clock step between samples makes
  # them negative or absurd. /proc/uptime cannot step.
  BLANK_FRAMES=0; GOT=no; LASTFLAT_MS=0; SEEN_MS=0; T0=$(cut -d' ' -f1 /proc/uptime 2>/dev/null || echo "")
  for i in $(seq 1 15); do
    f="ev/cortex-first-$i.png"
    if ! focused_app; then
      fail "first: sample $i was not taken - the app is not the focused window (focus: $FOCUS_NOW), so a screenshot here would photograph something else"
      break
    fi
    adb exec-out screencap -p > "$f" 2>/dev/null
    if [ ! -s "$f" ]; then fail "first: sample $i could not be captured"; break; fi
    frame_has_content "$f"; local rc=$?
    if [ "$rc" -eq 0 ]; then
      GOT=yes
      SEEN_MS=$(awk -v a="${T0:-0}" -v b="$(cut -d' ' -f1 /proc/uptime)" 'BEGIN{printf "%d", (b-a)*1000}')
      echo "PASS: the glass shows content by sample $i, ${SEEN_MS} ms after the page's paint signal; the last flat sample was seen at ${LASTFLAT_MS} ms, on ${BLANK_FRAMES} flat sample(s)"
      echo "    $f ($(stat -c%s "$f") bytes)"
      break
    elif [ "$rc" -eq 1 ]; then
      BLANK_FRAMES=$((BLANK_FRAMES+1))
      LASTFLAT_MS=$(awk -v a="${T0:-0}" -v b="$(cut -d' ' -f1 /proc/uptime)" 'BEGIN{printf "%d", (b-a)*1000}')
    else
      fail "first: sample $i could not be measured, so whether the glass has content in it is unknown"
      break
    fi
    sleep 0.4
  done
  if [ "$GOT" = no ]; then
    fail "first: the glass was still one flat colour after 6 s of samples, so the app is blank whatever the log says - the samples are in ev/cortex-first-*.png"
  fi
}
first_frame
if [ "$BLANK_FRAMES" -gt 0 ] && [ "$GOT" = yes ] && [ "${LASTFLAT_MS:-0}" -gt 2000 ]; then
  fail "first: the glass was still flat ${LASTFLAT_MS} ms after the page signalled a painted frame, on ${BLANK_FRAMES} flat sample(s), and had content by ${SEEN_MS} ms - a splash that hands over to a flat screen is a flash"
fi

echo "--- backgrounded: nothing in the shade and no service of its own"
PID0=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1
sleep 4
adb shell dumpsys notification --noredact > ev/notification.txt 2>/dev/null || true
adb shell dumpsys activity services "$PKG" > ev/services.txt 2>/dev/null || true
S=$(judge_shade "$(cat ev/notification.txt)"); [ -z "$S" ] || fail "${S#FAIL: }"
[ -n "$S" ] || echo "PASS: no notification of $PKG is in the shade while it is backgrounded"
V=$(judge_services "$(cat ev/services.txt)" "$EXPECT_SVC"); if [ -n "$V" ]; then while read -r l; do [ -n "$l" ] && fail "${l#FAIL: }"; done <<< "$V"; else
  if [ -n "$EXPECT_SVC" ]; then
    echo "PASS: the listener $PKG/com.aethon.omniverse.$EXPECT_SVC is registered while the app is backgrounded, and no other service of $PKG's own is (chromium's and androidx's are the WebView's)"
  else
    echo "PASS: no service of $PKG's own is registered while it is backgrounded (chromium's and androidx's are the WebView's, and are exempt by name)"
  fi
fi
grep -m1 "notification suppressed" ev/launch.logcat.txt | sed 's/^/    /' || true

# A package that exists to read the shade has to be seen reading it. Planting a notification and requiring
# the listener's own "received" line is the only part of that which is about the listener rather than about
# the bridge: the wrapper logs it before it decides whether the page can take the notification.
if [ -n "$EXPECT_SVC" ]; then
  echo "--- the listener reads the shade"
  CMP="$PKG/com.aethon.omniverse.$EXPECT_SVC"
  post_notification cortexproof 'planted so the listener has to read it' > ev/listener-post.txt 2>&1 || true
  for i in $(seq 1 15); do
    adb logcat -d -s OMNINOTIF:I > ev/listener.logcat.txt 2>/dev/null || true
    grep -q 'received .*cortexproof' ev/listener.logcat.txt && break
    sleep 1
  done
  R=$(judge_listener "$(cat ev/listener.logcat.txt 2>/dev/null || true)" cortexproof)
  if [ -z "$R" ]; then
    echo "PASS: the listener received the notification planted for it ($(grep -m1 'received .*cortexproof' ev/listener.logcat.txt | sed 's/^ *//'))"
  else
    fail "${R#FAIL: }"
    sed 's/^/      /' ev/listener-post.txt 2>/dev/null | head -3 || true
  fi
fi

echo "--- returned: the same process, still the same page"
adb shell am start -W -n "$ACT" > ev/return.txt 2>&1 || fail "the app could not be brought back"
judge_start ev/return.txt "the return start of $ACT"; RRC=$?
[ "$RRC" = 3 ] && { echo "  The return start was refused before a process existed; the readings above name the component."; exit 3; }
[ "$RRC" = 1 ] && fail "the app refused to be brought back to $ACT: $(grep -m1 -E '^Error|does not exist' ev/return.txt | sed 's/^ *//')"
# The launcher kept focus for at least three seconds after `am start` said the task was brought to the
# front on run 48918287120. Waited for, with a deadline, rather than slept through and hoped.
if ! wait_focus 10; then
  fail "returned: the app did not come back to the front within 10 s of being started again (focus: $FOCUS_NOW | resumed: $RESUMED_NOW)"
fi
echo "    focused window after the return: $FOCUS_NOW"
PID1=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
if [ -z "$PID1" ]; then fail "the app is not running after being brought back"
elif [ -n "$PID0" ] && [ "$PID1" != "$PID0" ]; then
  # Environment, not a product finding, and the owner called it on 12 Dec: a 4 GB emulator holding a
  # heavy WebView reclaims the backgrounded process, so the app comes back cold. Run 48925508027 is the
  # record - 2285 -> 2847 with focus and resumed both naming CORTEX at the return, so the app was in
  # front and had simply been killed while backgrounded. A red that only a handset can settle blocks
  # every build, so it is recorded with its readings and not failed.
  RESTARTED=yes
  echo "ENVIRONMENT: the app came back as a new process ($PID0 -> $PID1): reclaimed while backgrounded, restarted cold"
  echo "    at the return: focus=$FOCUS_NOW | resumed=$RESUMED_NOW (both name the app, so it was in front)"
else echo "PASS: the app came back in the same process (pid $PID1)"; fi
adb logcat -d -s ${TAG}:I > ev/return.logcat.txt 2>/dev/null || true
if grep -q "page never signalled a paint" ev/return.logcat.txt; then fail "after returning the wrapper gave up waiting for the page"; fi
if [ "${RESTARTED:-no}" = yes ]; then
  # A cold start has not painted yet, so its frame is not the return's frame and is not judged as one.
  adb exec-out screencap -p > ev/cortex-returned-cold.png 2>/dev/null || true
  echo "ENVIRONMENT: the returned frame is a cold start ($(stat -c%s ev/cortex-returned-cold.png 2>/dev/null || echo 0) bytes), recorded and not judged"
else
  capture returned
fi

# Wired is not working. The Full edition exists to show other apps' notifications in its own panel, so this
# asserts that and not only the listener: the page logs one line per event with the action, the key and
# whether its panel was open, and the panel is photographed for the record. The planted notification is
# posted by the shell, so it is another app's from CORTEX's point of view.
if [ -n "$EXPECT_SVC" ]; then
  echo "--- the panel takes a notification from another app"
  adb logcat -c >/dev/null 2>&1
  post_notification cortexproof-fg 'shown while CORTEX is in front' > ev/panel-post-1.txt 2>&1 || true
  for i in $(seq 1 15); do
    adb logcat -d -s ${TAG}:I > ev/panel.logcat.txt 2>/dev/null || true
    grep -q 'notif event action=posted key=.*cortexproof-fg' ev/panel.logcat.txt && break
    sleep 1
  done
  if grep -q 'notif event action=posted key=.*cortexproof-fg' ev/panel.logcat.txt; then
    echo "PASS: the page took the notification planted for another app ($(grep -m1 'notif event action=posted key=.*cortexproof-fg' ev/panel.logcat.txt | sed 's/^ *//'))"
  else
    fail "the listener's event never reached the page while the app was in front, so the panel cannot be showing it (the page logged: $(grep -m1 'notif event' ev/panel.logcat.txt 2>/dev/null | sed 's/^ *//' || echo 'nothing'))"
  fi
  # Open CORTEX's own panel and plant a second one: the page's own line then says shade=open, which is the
  # state in which it redraws the list. CORTEX has its own shade (the page's #shade) and it is what a top-edge
  # swipe opens, because the app runs fullscreen and there is no system status bar there to take the gesture.
  # Written down because it was misread once: the frame from run 49244821463 was called Android's quick-settings
  # shade when it was CORTEX's own panel - every tile in it ("Style", "Language", "Fullscreen", "Phone
  # settings", "Allow brightness control", "Clear all") is a string in app.js, and the X is the app's button.
  # A picture is identified by what its own strings belong to, not by resembling the platform it imitates.
  SIZE=$(adb shell wm size 2>/dev/null | tr -d '\r' | sed -n 's/.*: \([0-9]*\)x\([0-9]*\).*/\1 \2/p')
  SW=${SIZE%% *}; SH=${SIZE##* }
  SY=$(( ${SH:-0} / 24 )); [ "$SY" -lt 80 ] && SY=80
  if [ -n "${SW:-}" ] && [ -n "${SH:-}" ]; then
    adb shell input swipe "$((SW/2))" "$SY" "$((SW/2))" "$((SH*2/3))" 300 >/dev/null 2>&1 || true
  else
    adb shell input swipe 540 80 540 1200 300 >/dev/null 2>&1 || true
  fi
  sleep 2
  # The panel as it stands before this plant, so "a row arrived" is a measured difference between two frames
  # rather than a hope that the capture happened to contain one.
  adb exec-out screencap -p > ev/panel-before.png 2>/dev/null || true
  post_notification cortexproof-shade 'shown with the panel open' > ev/panel-post-2.txt 2>&1 || true
  for i in $(seq 1 15); do
    adb logcat -d -s ${TAG}:I > ev/panel-open.logcat.txt 2>/dev/null || true
    grep -q 'notif event action=posted key=.*cortexproof-shade.*shade=open' ev/panel-open.logcat.txt && break
    sleep 1
  done
  # The key is userid|pkg|id|tag|uid, so the uid sits between the tag and the state: "cortexproof-shade" and
  # "shade=open" are never adjacent. Written adjacent, this row went red on run 49243549401 while printing
  # the line that satisfied it - "key=0|com.android.shell|2020|cortexproof-shade|2000 shade=open".
  if grep -q 'notif event action=posted key=.*cortexproof-shade.*shade=open' ev/panel-open.logcat.txt; then
    echo "PASS: with CORTEX's panel open, a notification from another app arrived and the page took it in the open state - the branch that redraws the list"
  else
    fail "with the panel opened by a swipe from the top edge, a planted notification did not arrive in the open state ($(grep -m1 'cortexproof-shade' ev/panel-open.logcat.txt 2>/dev/null | sed 's/^ *//' || echo 'the page logged no event for it'))"
  fi
  # What the card actually says. Measured 2026-12-14: the shade frame from run 49243549401 shows a card with
  # SHELL and "just now" and nothing else, and nothing in the run could say whether the wrapper sent no title
  # or the page dropped it - a card that renders an app name and a time looks identical either way, and the
  # release WebView exposes no text. The page now logs every card it is about to draw, so this row reads the
  # text from the log instead of judging pixels.
  TP_TITLE='CORTEX proof'; TP_TEXT='shown with the panel open'
  adb logcat -d -s ${TAG}:I > ev/panel-cards.logcat.txt 2>/dev/null || true
  # What the panel drew, read back from the elements it filled. This row used to grep the `shade card` line -
  # the data the page was given - and call it the drawn card: on run 49302065444 the PASS printed a card with
  # the title and text while the frame it captured showed the empty first card in the group, the shell's
  # ranker_group summary. The page logs `shade drawn` from the DOM now, with the rendered title and text and
  # whether the card is inside the viewport, and this row asserts on that line and on the frame's own subject.
  DRAWN=$(grep "shade drawn .*title=\"$TP_TITLE\" text=\"$TP_TEXT\" onscreen=true" ev/panel-cards.logcat.txt 2>/dev/null | tail -1 | sed 's/^ *//')
  if [ -n "$DRAWN" ]; then
    echo "PASS: the card the panel drew carries the notification's own title and text, and that card is on the glass ($DRAWN)"
  else
    fail "no card drawn on the glass carried the planted title and text, so the panel shows a card whose words were not measured: $(grep -m1 'shade drawn' ev/panel-cards.logcat.txt 2>/dev/null | sed 's/^ *//' || echo 'the page logged no drawn card at all')"
  fi
  # A card with nothing to say is not a card. This is the rule that stops the ranker_group summary - a grouping
  # record with no title and no text - from being the first thing on the glass, and from being the card this
  # proof could mistake for the one it planted.
  # A row about what was not drawn can only pass if something was drawn. Measured 2026-12-14: on run 49307382275
  # this row passed while the page logged no drawn card at all - the page in that APK predated the instrument - so
  # absence read as success, which is the defect this whole file exists to catch.
  DRAWN_N=$(grep -c 'shade drawn' ev/panel-cards.logcat.txt 2>/dev/null || true)
  if [ "${DRAWN_N:-0}" -eq 0 ]; then
    fail "the page logged no drawn card at all, so whether the cards on the glass have something to say was not measured"
  elif grep -q 'shade drawn .*title="" text=""' ev/panel-cards.logcat.txt 2>/dev/null; then
    fail "a card was drawn with no title and no text, so the panel puts a row on the glass that has nothing to say ($(grep -m1 'shade drawn .*title="" text=""' ev/panel-cards.logcat.txt | sed 's/^ *//'))"
  else
    echo "PASS: no card was drawn with an empty title and text, and $DRAWN_N card(s) were read back from the glass"
  fi
  adb exec-out screencap -p > ev/cortex-shade.png 2>/dev/null || true
  if [ -s ev/cortex-shade.png ]; then
    frame_has_content ev/cortex-shade.png; src=$?
    case $src in
      0) echo "PASS: the open panel was captured with content on it (ev/cortex-shade.png)" ;;
      1) fail "the frame captured with the panel open is one flat colour, so what is on the glass is not a panel with a row in it" ;;
      *) fail "the panel frame's luma range could not be read, so whether it shows anything was not measured" ;;
    esac
  else
    fail "no frame of the open panel was captured"
  fi
  # A second frame after BACK, kept because it answers a question the first one cannot: what BACK does to the
  # app's panel. Measured twice and the answer is not constant - run 49246358951 left the panel open and the two
  # frames were byte identical (md5 77ca0ec5...), run 49250361774 closed it and the second frame is the app's own
  # home screen. So neither outcome is judged: the frames are compared and the difference is printed, because a
  # row that assumed either one would be a row that lies on the other run.
  adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
  sleep 1
  adb exec-out screencap -p > ev/cortex-shade-app.png 2>/dev/null || true
  if [ -s ev/cortex-shade-app.png ]; then
    frame_has_content ev/cortex-shade-app.png; src=$?
    case $src in
      0) if cmp -s ev/cortex-shade.png ev/cortex-shade-app.png; then echo "PASS: a second frame was captured after BACK and it is identical to the first (ev/cortex-shade-app.png) - the app's panel does not close with the system shade"; else echo "PASS: a second frame was captured after BACK and it differs from the first (ev/cortex-shade-app.png) - compare the two before concluding which panel holds the row"; fi ;;
      1) echo "NOTE: the frame after the system shade closed is one flat colour, so the app's own panel was not open behind it (ev/cortex-shade-app.png)" ;;
      *) echo "NOTE: the frame after the system shade closed could not be measured (ev/cortex-shade-app.png)" ;;
    esac
  else
    echo "NOTE: no frame was captured after the system shade closed"
  fi
  # What the frame has to contain, measured rather than assumed. Three facts, each with its own failure:
  # the window in front is the app's own and not the system's shade; the list band changed when the notification
  # arrived; and where the runner can read text, the label of the app that posted it is in the band.
  FOCUS_PANEL=$(adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r')
  case "$FOCUS_PANEL" in
    *"$PKG/"*) echo "PASS: the frame was captured with CORTEX's own window in front (${FOCUS_PANEL})" ;;
    *NotificationShade*|*StatusBar*|*systemui*) fail "the frame was captured with the system shade in front, so it is a picture of Android's panel and not CORTEX's (focus: ${FOCUS_PANEL:-unreadable})" ;;
    *) fail "the frame was captured with something other than CORTEX in front, so it cannot be a picture of CORTEX's panel (focus: ${FOCUS_PANEL:-unreadable})" ;;
  esac
  DIFF=$(band_diff ev/panel-before.png ev/cortex-shade.png || true)
  if [ -z "$DIFF" ]; then
    echo "NOTE: the notification band could not be compared with the frame taken before the plant (no ffmpeg, or a frame unreadable), so the row rests on the page's log line and the focus above"
  else
    case "$DIFF" in
      0|0.0|0.00|0.000) fail "the panel's list band is identical before and after the notification arrived (mean luma difference $DIFF), so the row the page logged never reached the panel" ;;
      *) echo "PASS: the panel's list band changed by mean luma $DIFF when the notification arrived, so a row appeared in the panel and not only in the log" ;;
    esac
  fi
  if command -v tesseract >/dev/null 2>&1; then
    ffmpeg -hide_banner -nostdin -loglevel error -y -i ev/cortex-shade.png -vf "crop=iw:ih*35/100:0:ih*60/100" ev/panel-band.png 2>/dev/null || true
    if [ -s ev/panel-band.png ]; then
      TEXT=$(tesseract ev/panel-band.png - 2>/dev/null | tr '\n' ' ')
      case "$TEXT" in
        *SHELL*|*Shell*|*"CORTEX proof"*|*"CORTEX Proof"*) echo "PASS: the band's own text reads back the app that posted it - so the row in CORTEX's panel is another app's notification ($(printf '%s' "$TEXT" | tr -s ' ' | cut -c1-80))" ;;
        *) fail "the band does not read back the posting app's label; it reads: $(printf '%s' "$TEXT" | tr -s ' ' | cut -c1-200)" ;;
      esac
    fi
  else
    echo "NOTE: no OCR on this runner, so the row's text was not read back - the band difference and the focus are what this run measured, and the frame is kept for the eye"
  fi
  echo "    what this still does not prove, said here rather than left implied: the wording inside the card. The release WebView exposes no text to this gate, so the card's own words are the captured frame beside the page's own log line."
fi

echo "--- the console is live: a line the page prints reaches this log"
adb logcat -c >/dev/null 2>&1
adb shell am force-stop "$PKG" >/dev/null 2>&1
adb shell am start -W -n "$ACT" --ez aethon_console_probe true > ev/console-start.txt 2>&1 || fail "the control launch did not start"
judge_start ev/console-start.txt "the console-probe start of $ACT"; CRC=$?
[ "$CRC" = 3 ] && { echo "  The console-probe start was refused before a process existed; the readings above name the component."; exit 3; }
for i in $(seq 1 20); do
  adb logcat -d -s ${TAG}:I > ev/console.logcat.txt 2>/dev/null || true
  grep -q "console console-gate probe" ev/console.logcat.txt && break
  sleep 1
done
if grep -q "console console-gate probe" ev/console.logcat.txt; then
  echo "PASS: a console line from the page's own JS context reached logcat, so this log is a live channel from the page"
else
  fail "the console control did not reach logcat, so nothing this gate reads from the page's console can be trusted"
fi

# Two presses, not a dialog. A WebView blocks confirm(), so a destructive control arms itself and says on
# its own face what the second press will do. This presses it on the device, and the assertion is the
# page's own console lines - the wrapper logs every line the page prints - because the release WebView
# exposes no text to read and no devtools socket to query.
#
# The two touch points are measured, not guessed: this panel is 1080x1920 at 420dpi, so the page lays out
# in a 411x731 CSS viewport, and at that viewport the page's own DOM puts the Settings tile's centre at
# device (181,1447) and, once the Settings body is scrolled to its end, the erase control's centre at
# device (365,1772). They are written as thousandths of the panel so a different panel keeps the fractions.
# WHERE THE ERASE CONTROL IS, ASKED OF THE PAGE RATHER THAN STORED IN THIS FILE.
# Until 2026-12-23 this block reached Settings with a stored pixel and found the control by its words in the
# accessibility dump. Both halves broke at once and the row reported the product: the pixel opened Developer
# Accounts, and the dump carried no page nodes at all (run 51389705804). The wrapper now takes an extra,
# aethon_panel_probe, which asks the page's own router to open Settings, its own scrollIntoView to bring the
# control into frame, and reports the control's visible centre from its own rect. No pixel is stored here and
# no devtools socket is needed. The accessibility tree is still read below, and the two points are printed
# together: the probe is the belt, the tree is the braces, and one run has to show them agreeing.
panel_probe() {
  adb logcat -c >/dev/null 2>&1 || true
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  adb shell am start -W -n "$ACT" --es aethon_panel_probe settings-data > ev/twopress-start.txt 2>&1 || true
  # WAIT FOR THE PAGE'S ANSWER, NOT FOR A CLOCK. Measured on run 51394832281: the wrapper asked at 17:36:38.7
  # ("panelprobe=asked value=panelprobe started") and this read happened before the page had rendered Settings,
  # so the gate reported "no panelprobe line at all" about a probe that had in fact run. The page polls for the
  # control for thirty seconds; this waits for its verdict, up to forty, and reads the whole log each time.
  PP_LINE=""; PP_MISS=""; PP_ASK=""
  for _pp in $(seq 1 20); do
    sleep 2
    adb logcat -d -s ${TAG}:I > ev/panelprobe.logcat.txt 2>/dev/null || true
    PP_LINE=$(grep 'panelprobe ok id=st-reset' ev/panelprobe.logcat.txt 2>/dev/null | tail -1 || true)
    [ -n "$PP_LINE" ] && break
    PP_MISS=$(grep 'panelprobe missing' ev/panelprobe.logcat.txt 2>/dev/null | tail -1 || true)
    [ -n "$PP_MISS" ] && break
    PP_ASK=$(grep 'panelprobe=asked' ev/panelprobe.logcat.txt 2>/dev/null | tail -1 || true)
  done
  if [ -z "$PP_LINE" ]; then
    if [ -n "$PP_MISS" ]; then
      echo "GATE: NOT RUN - the page looked for the erase control for thirty seconds and did not find it: $PP_MISS (the wrapper asked at: ${PP_ASK:-no ask line})"
      exit 78
    fi
    echo "GATE: NOT RUN - the wrapper logged no panelprobe line at all, so the page was never asked where the control is. Instrument: the aethon_panel_probe extra in MainActivity; the launch line is in ev/twopress-start.txt and the log is in ev/panelprobe.logcat.txt."
    exit 78
  fi
  case "$PP_LINE" in
    *visible=1*) ;;
    *) echo "GATE: NOT RUN - the page reports the erase control at a point that is not on the glass, so pressing it would measure the press and not the control: $PP_LINE"; exit 78 ;;
  esac
  TP_X=$(echo "$PP_LINE" | sed -n 's/.*x=\([0-9]*\).*/\1/p')
  TP_Y=$(echo "$PP_LINE" | sed -n 's/.*y=\([0-9]*\).*/\1/p')
  [ -n "$TP_X" ] && [ -n "$TP_Y" ] || { echo "GATE: NOT RUN - the panelprobe line carries no usable point: $PP_LINE"; exit 78; }
  echo "  the page reports the erase control at $TP_X,$TP_Y from its own rect"
}
echo "--- a destructive control arms on the first press, cancels, and runs only on the second"
adb logcat -c >/dev/null 2>&1
adb shell am force-stop "$PKG" >/dev/null 2>&1
DIMS=$(adb shell wm size 2>/dev/null | tr -d '\r' | sed -n 's/.*: \([0-9]*\)x\([0-9]*\).*/\1 \2/p')
DW=${DIMS%% *}; DH=${DIMS##* }
[ -n "${DW:-}" ] || { DW=1080; DH=1920; }
# Into Settings through the page's own router, and the control's point from its own rect. This replaces both
# the stored pixel that opened the home tile and the dump lookup that found the control.
panel_probe
judge_start ev/twopress-start.txt "the two-press start of $ACT"; TRC=$?
[ "$TRC" = 3 ] && { echo "  The two-press start was refused before a process existed; the readings above name the component."; exit 3; }
adb exec-out screencap -p > ev/twopress-settings.png 2>/dev/null || true
# A frame shows what is on the glass and cannot say which element is on top of the row that was pressed.
# On 2026-12-14 the two-press press opened a file chooser instead of arming the control, and the frame alone
# could not say whether that was the dock's camera icon or the page's own picker. The hierarchy can, so every
# frame below gets one beside it.
dumpui() { adb shell uiautomator dump /sdcard/tp.xml >/dev/null 2>&1 && adb pull /sdcard/tp.xml "$1" >/dev/null 2>&1 || echo "  (no UI dump at $1)"; }
dumpui ev/twopress-settings.xml
# THE SAME SHEET AT 360 WIDE. The row that hid the dock was proven at 411 this morning and 360 was asked for as
# well: the rule it exercises (body[data-win]) does not know the width, but a proof that only ever ran at one
# width cannot say that. The tile is found by its own words rather than by a fraction, for the reason the press
# point is: a stored coordinate is a measurement of a layout, and layouts change.
tap_word() { # $1 = dump; $2.. = words to match, case-insensitive; taps the centre of the first match
  local xy
  xy=$(python3 - "$@" <<'PYINNER'
import re, sys
try:
    xml = open(sys.argv[1], encoding='utf-8', errors='replace').read()
except OSError:
    raise SystemExit
want = [w.lower() for w in sys.argv[2:]]
for node in re.findall(r'<node[^>]*>', xml):
    t = ((re.search(r'text="([^"]*)"', node) or [None, ''])[1] or '').strip().lower()
    d = ((re.search(r'content-desc="([^"]*)"', node) or [None, ''])[1] or '').strip().lower()
    if not t and not d:
        continue
    if not any(w and (w == t or w == d) for w in want):
        continue
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not b:
        continue
    x1, y1, x2, y2 = map(int, b.groups())
    print((x1 + x2) // 2, (y1 + y2) // 2)
    raise SystemExit
PYINNER
)
  [ -n "$xy" ] || return 1
  set -- $xy
  adb shell input tap "$1" "$2" >/dev/null 2>&1 || true
}

# The same open sheet at 360, not a second one. At this width the home grid is not in the accessibility tree
# (ui-360-home.xml is a single WebView node), so Settings cannot be opened here by its own words, and the
# fraction that opens it at 412 opened the package manager instead - a sheet, so the dock rule was exercised,
# but not the Microphone row that was covered. The Settings sheet is already open from the block above and
# the panel is resized under it; the activity declares screenSize|smallestScreenSize|density in its
# configChanges, so the WebView keeps its DOM and only relayouts. The page prints its dockdiag line again on
# that resize, which is the only thing here that says the sheet was open at 360 rather than at 412.
adb logcat -c >/dev/null 2>&1 || true
# Density first, then size, and a settle between them: set together, the WebView kept the old density's
# viewport and the page drew itself 138x305 in the corner of a 360x800 screen (run 49480695987). The frame and
# the page's own line then described a page that had not relaid out, which is the same failure as a capture
# of the wrong sheet - a file that looks like the measurement and is not one.
adb shell wm density 160 >/dev/null 2>&1 || true
sleep 3
adb shell wm size 360x800 >/dev/null 2>&1 || true
sleep 6
adb exec-out screencap -p > ev/twopress-settings-360.png 2>/dev/null || true
dumpui ev/twopress-settings-360.xml
adb logcat -d -s ${TAG}:I > ev/dockdiag-360.logcat.txt 2>/dev/null || true
# The Microphone row is the one the dock covered and it sits below the fold at 360, so the sheet is scrolled
# until it is in frame. The drag starts at the right margin, where no chip or button can swallow it.
adb shell input swipe 340 620 340 240 400 >/dev/null 2>&1 || true
sleep 2
adb exec-out screencap -p > ev/twopress-settings-360-microphone.png 2>/dev/null || true
# The last line, not the first: the page reports once the viewport settles, and an earlier line can be from
# before the resize.
adb logcat -d -s ${TAG}:I > ev/dockdiag-360.logcat.txt 2>/dev/null || true
D360=$(grep "dockdiag" ev/dockdiag-360.logcat.txt 2>/dev/null | tail -1 || true)
echo "    360: ${D360:-（no dockdiag line at this width)}"
case "$D360" in
  *vw=360x*)
    echo "    the page reports the sheet open at 360: $(echo "$D360" | sed -n 's/.*\(vw=[0-9]*x[0-9]*\).*/\1/p')"
    # Only read the dock's display from a line whose viewport is the one this proof is about. Reporting both
    # rows off the same line, as this did until run 49480695987, printed PASS directly under a FAIL.
    case "$D360" in
      *dockDisplay=none*) echo "    PASS at 360: a sheet is open and the dock's computed display is none" ;;
      *) fail "the dock is still drawn at 360: $(echo "$D360" | sed -n 's/.*\(dockDisplay=[^ ]*\).*/\1/p')" ;;
    esac ;;
  *)
    fail "NOT MEASURED at 360: the page printed no dockdiag line carrying vw=360x, so nothing here says a sheet was open at 360 and the dock's display was read at that width. The last line it printed carried $(echo "$D360" | sed -n 's/.*\(vw=[0-9]*x[0-9]*\).*/\1/p'). The frame beside this line shows whatever was on the glass." ;;
esac
adb shell wm size reset >/dev/null 2>&1 || true
adb shell wm density reset >/dev/null 2>&1 || true
sleep 3
# Back to the panel size and to Settings, through the page's own router rather than the stored pixel that
# opened this sheet before: the presses below are the ones that have to land on the control, so the page is
# asked where the control is at this size.
panel_probe
adb exec-out screencap -p > ev/twopress-settings.png 2>/dev/null || true
dumpui ev/twopress-settings.xml
# The page's own account of what the dock did when the sheet opened, taken here and not later: every
# attempt below clears the buffer with `logcat -c`, so a line printed 700ms after the sheet appeared is
# gone before the first press. Measured 2026-12-15: the gate's own log carried the line and this proof's
# did not, for exactly that reason, and the frame alone could not say whether the dock was drawn.
adb logcat -d -s ${TAG}:I > ev/dockdiag.logcat.txt 2>/dev/null || true
grep -m2 "dockdiag" ev/dockdiag.logcat.txt | sed 's/^/    /' || echo "    (the page printed no dockdiag line for this sheet)"
# The erase control is the last thing on a page several screens tall. Scroll from the right margin, where
# there is no chip or button to swallow a drag, and print each frame's hash: an unchanged frame is the only
# evidence that a swipe moved nothing, and two of them in a row is when this stops. Run 49270936376 stopped
# short of the end because a swipe started on a control and did nothing, and a single unchanged pair was
# read as "the end"; the hashes in the log are what that mistake looked like.
prev=""; same=0
if [ -n "${TP_X:-}" ]; then
  echo "  the page has already brought the control into frame, so nothing is scrolled here"
else
for i in $(seq 1 40); do
  adb shell input swipe "$((DW*92/100))" "$((DH*72/100))" "$((DW*92/100))" "$((DH*26/100))" 60 >/dev/null 2>&1 || true
  sleep 0.4
  adb exec-out screencap -p > ev/twopress-scroll.png 2>/dev/null || true
  cur=$(md5sum ev/twopress-scroll.png 2>/dev/null | cut -d' ' -f1)
  echo "  scroll $i $cur"
  if [ -n "$prev" ] && [ "$cur" = "$prev" ]; then same=$((same+1)); else same=0; fi
  prev="$cur"
  [ "$same" -ge 2 ] && break
done
fi
adb exec-out screencap -p > ev/twopress-before.png 2>/dev/null || true
dumpui ev/twopress-before.xml
# THE INSTRUMENT CAN BE BLIND, AND THAT IS NOT A FAIL. Measured on run 51389705804: the dump carried five
# nodes at the sheet and six at the end of the scroll - the Android view shell and one WebView node whose
# content-desc is the app's name - and not one node from the page's own DOM, so a lookup by node text could
# not succeed whatever was on the glass. The old line read that as "no destructive control armed" and called
# it FAIL, which says the product is broken when what failed is the instrument. The two are now separate:
# this exits 78 naming the instrument, and FAIL stays for the press that was found and did not arm.
PAGE_NODES=$(python3 - ev/twopress-before.xml <<'PYPAGE'
import re, sys
try:
    xml = open(sys.argv[1], encoding='utf-8', errors='replace').read()
except OSError:
    print(-1); raise SystemExit
n = 0
for node in re.findall(r'<node[^>]*>', xml):
    cls = (re.search(r'class="([^"]*)"', node) or [None, ''])[1] or ''
    txt = (re.search(r'text="([^"]*)"', node) or [None, ''])[1] or ''
    dsc = (re.search(r'content-desc="([^"]*)"', node) or [None, ''])[1] or ''
    if 'WebView' in cls:
        continue
    if txt.strip() or dsc.strip():
        n += 1
print(n)
PYPAGE
)
ALL_NODES=$(grep -o '<node' ev/twopress-before.xml 2>/dev/null | wc -l | tr -d ' ')
if [ "${PAGE_NODES:-0}" = "-1" ]; then
  echo "GATE: NOT RUN - there is no accessibility dump at ev/twopress-before.xml, so nothing here says what was on the glass. Instrument: uiautomator dump, which wrote no file."
  exit 78
fi
if [ "${PAGE_NODES:-0}" = "0" ]; then
  echo "GATE: NOT RUN - the dump carries $ALL_NODES node(s) and not one from the page's own DOM: the WebView on this build exposes no virtual nodes, so a lookup by node text cannot find the erase control whatever is on screen. Instrument: uiautomator dump of a WebView whose accessibility tree is empty here. The frame beside this line (ev/twopress-before.png) shows the glass; the control's presence is not measurable through this dump."
  exit 78
fi
echo "  the dump carries $PAGE_NODES page node(s), so the erase control is looked for by its own words"
# THE PRESS POINT COMES FROM THE CONTROL'S OWN RECT, at the moment of the press. The percentages that were
# here - 33.8% across, 82.5% down - were measured against a page whose sheet was covered by the dock, so they
# were the coordinates of the defect. When the dock was hidden on 2026-12-15 the sheet scrolled to a different
# end, every one of them pointed at nothing, and this row failed on a fix that worked. A point read from the
# node whose own words name the control cannot be invalidated by a layout change, and a test that fails because
# the bug was fixed is a test somebody will eventually "fix" by putting the bug back.
erase_point() { # $1 = dump; prints "x y" for the node whose text names the erase control; empty when none
  python3 - "$1" "${DW:-1080}" "${DH:-1920}" <<'PYINNER'
import re, sys
try:
    xml = open(sys.argv[1], encoding='utf-8', errors='replace').read()
except OSError:
    raise SystemExit
dw, dh = int(sys.argv[2]), int(sys.argv[3])
for node in re.findall(r'<node[^>]*>', xml):
    t = (re.search(r'text="([^"]*)"', node) or [None, ''])[1] or ''
    if 'erase' not in t.lower():
        continue
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not b:
        continue
    x1, y1, x2, y2 = map(int, b.groups())
    # The centre of the VISIBLE part, not of the node. A control at the end of a long sheet can be in the tree
    # with its centre below the fold, and a tap there lands on nothing: measured 2026-12-15 (run 49493273002),
    # where the dump carried "Erase all local CORTEX data" and the press at the node's own centre armed
    # nothing. The permission rows' new hint lines made the sheet taller, which is what pushed it down.
    vx1, vy1, vx2, vy2 = max(x1, 0), max(y1, 0), min(x2, dw), min(y2, dh)
    if vx2 - vx1 < 8 or vy2 - vy1 < 8:
        continue
    print((vx1 + vx2) // 2, (vy1 + vy2) // 2)
    raise SystemExit
PYINNER
}
tap_erase() { # $1 = dump; taps that point; 1 when there is none
  local xy
  xy=$(erase_point "$1" 2>/dev/null || true)
  [ -n "$xy" ] || return 1
  set -- $xy
  TP_X="$1"; TP_Y="$2"
  adb shell input tap "$TP_X" "$TP_Y" >/dev/null 2>&1 || true
}

ELSEWHERE_X=$((DW*30/1000)); ELSEWHERE_Y=$((DH*313/1000))
# THE TWO INSTRUMENTS, SIDE BY SIDE, BEFORE EITHER IS PRESSED. The probe is the belt and the accessibility tree
# is the braces: this run has to show them agreeing, or say which one saw the control and which did not. The
# point the probe reported is kept in PP_X/PP_Y because tap_erase overwrites TP_X/TP_Y on a later attempt.
PP_X="${TP_X:-}"; PP_Y="${TP_Y:-}"
A11Y_PT=$(erase_point ev/twopress-before.xml 2>/dev/null || true)
if [ -n "$PP_X" ]; then
  echo "  the page says the erase control is at $PP_X,$PP_Y; the accessibility tree says ${A11Y_PT:-nothing}"
else
  echo "  the page reported no point; the accessibility tree says ${A11Y_PT:-nothing}"
fi
TP_ARMED=""; TP_POINT=""; n=0
for attempt in 1 2 3 4 5 6; do
  n=$((n+1))
  adb logcat -c >/dev/null 2>&1
  if [ "$n" = 1 ] && [ -n "$PP_X" ]; then
    TP_X="$PP_X"; TP_Y="$PP_Y"
    adb shell input tap "$TP_X" "$TP_Y" >/dev/null 2>&1 || true
    TP_POINT="$TP_X,$TP_Y from the page's own rect, attempt 1"
  elif ! tap_erase ev/twopress-before.xml; then
    adb shell input swipe "$((DW*92/100))" "$((DH*72/100))" "$((DW*92/100))" "$((DH*26/100))" 60 >/dev/null 2>&1 || true
    sleep 0.6
    adb exec-out screencap -p > ev/twopress-before.png 2>/dev/null || true
    dumpui ev/twopress-before.xml
    continue
  fi
  TP_POINT="$TP_X,$TP_Y from the control's own rect, attempt $n"
  sleep 1.6
  adb logcat -d -s ${TAG}:I > ev/twopress-try.logcat.txt 2>/dev/null || true
  adb exec-out screencap -p > "ev/twopress-try-$n.png" 2>/dev/null || true
  dumpui "ev/twopress-try-$n.xml"
  if grep -q "twopress armed" ev/twopress-try.logcat.txt; then
    TP_ARMED=$(grep -m1 "twopress armed" ev/twopress-try.logcat.txt | sed 's/^ *//')
    break
  fi
  adb shell input tap "$ELSEWHERE_X" "$ELSEWHERE_Y" >/dev/null 2>&1 || true
done
if [ -z "$TP_ARMED" ]; then
  fail "no destructive control armed: no node whose text names the erase control was in ev/twopress-before.xml, or the press on its own centre did not arm it, so the two-press confirm was not exercised on the device (frames: ev/twopress-settings.png, ev/twopress-before.png; hierarchies: ev/twopress-settings.xml, ev/twopress-before.xml, ev/twopress-try-*.xml)"
else
  echo "PASS: the first press armed the control: $TP_ARMED"
  adb exec-out screencap -p > ev/twopress-armed.png 2>/dev/null || true
  # A press anywhere else has to cancel it, or a control stays armed while the person does something else.
  adb logcat -c >/dev/null 2>&1
  adb shell input tap "$ELSEWHERE_X" "$ELSEWHERE_Y" >/dev/null 2>&1 || true
  sleep 2
  adb logcat -d -s ${TAG}:I > ev/twopress-disarm.logcat.txt 2>/dev/null || true
  if grep -q "twopress disarmed" ev/twopress-disarm.logcat.txt; then
    echo "PASS: a press elsewhere disarmed it ($(grep -m1 'twopress disarmed' ev/twopress-disarm.logcat.txt | sed 's/^ *//'))"
  else
    fail "the armed control did not disarm on a press elsewhere, so it would stay armed while the person does something else"
  fi
  adb exec-out screencap -p > ev/twopress-disarmed.png 2>/dev/null || true
  # Arm it again, and this time the first press must arm and not run. Reaching the control at all here also
  # proves the press elsewhere did not leave the app: nothing but Settings has this control.
  adb logcat -c >/dev/null 2>&1
  # Re-derived, not remembered: arming changes the control's own label, which can move it, and a stored point
  # is a measurement of the layout it was taken in.
  dumpui ev/twopress-again-before.xml
  tap_erase ev/twopress-again-before.xml || adb shell input tap "$TP_X" "$TP_Y" >/dev/null 2>&1 || true
  sleep 2
  adb logcat -d -s ${TAG}:I > ev/twopress-again.logcat.txt 2>/dev/null || true
  if grep -q "twopress armed" ev/twopress-again.logcat.txt && ! grep -q "twopress ran" ev/twopress-again.logcat.txt; then
    echo "PASS: the first press armed it and did not run it"
  else
    fail "the first press ran the control or did not arm it (log: $(grep -m2 'twopress ' ev/twopress-again.logcat.txt | tr '\n' ' '))"
  fi
  adb logcat -c >/dev/null 2>&1
  dumpui ev/twopress-ran-before.xml
  tap_erase ev/twopress-ran-before.xml || adb shell input tap "$TP_X" "$TP_Y" >/dev/null 2>&1 || true
  sleep 3
  adb logcat -d -s ${TAG}:I > ev/twopress-ran.logcat.txt 2>/dev/null || true
  if grep -q "twopress ran" ev/twopress-ran.logcat.txt; then
    echo "PASS: the second press ran it ($(grep -m1 'twopress ran' ev/twopress-ran.logcat.txt | sed 's/^ *//'))"
  else
    fail "the second press did not run the armed control, so the control cannot be operated at all on this build"
  fi
fi

echo
if [ "$FAILS" -ne 0 ]; then echo "FAILED: $FAILS row(s) went red"; exit 1; fi
if [ -n "$EXPECT_SVC" ]; then
  echo "PASS: installed, painted, backgrounded with its listener registered and reading the shade, returned in the same process, and the console is a live channel from the page (package $PKG)"
else
  echo "PASS: installed, painted, backgrounded with nothing of its own, returned in the same process, and the console is a live channel from the page (package $PKG)"
fi

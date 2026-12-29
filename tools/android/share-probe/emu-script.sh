#!/usr/bin/env bash
# The emulator script for alhayat-share-probe.yml, kept in a file because a workflow expression value cannot
# hold it. Measured 2026-12-30: the step's inline script was 23,302 characters against GitHub's 21,000-character
# cap on one expression value, and GitHub refuses the whole workflow at parse time when a value is over it - so
# every dispatch of that workflow was refused and the probe could not run at all. tools/ci/workflow-expression-cap.py
# and tools/ci/lint-expression-budget.py both named it. Shortening it to fit was the wrong fix: the length is
# the script, and a 23,000-character script shortened to satisfy a parser is a probe that measures less.
#
# The two account values the workflow interpolated are environment here, passed by the step's env: block as
# ACCOUNT_NAME and ACCOUNT_PIN. Everything else is the block as it was, line for line.
set -euo pipefail
set -e
mkdir -p out
REC="Android/data/com.datum.shareprobe/files/share-probe.txt"
adb shell settings put secure user_setup_complete 1 >/dev/null 2>&1 || true
adb shell pm disable-user --user 0 com.google.android.apps.photos >/dev/null 2>&1 || true
adb shell "su 0 setprop persist.sys.timezone Africa/Cairo" >/dev/null 2>&1 \
  || adb shell setprop persist.sys.timezone Africa/Cairo >/dev/null 2>&1 || true
for i in 1 2 3; do
  python3 tools/android/tap-text.py "NEXT" --timeout 6 >/dev/null 2>&1 || true
  sleep 1
done
adb install -r "$PROBE"
adb install -r "$APK"
# EVERY PERMISSION THE APP ASKS FOR AT FIRST LAUNCH IS GRANTED BEFORE IT STARTS. RECORD_AUDIO alone was
# not enough: run 52010064908 granted the microphone and the app then put up "Allow الحياة to take
# pictures and record video?", which stood in front of the whole app exactly as the microphone dialog
# had on the run before it. A dialog nobody dismissed is a frame of the dialog with a green job over it.
for perm in RECORD_AUDIO CAMERA READ_EXTERNAL_STORAGE READ_MEDIA_IMAGES POST_NOTIFICATIONS; do
  adb shell pm grant com.alhayat.room "android.permission.$perm" >/dev/null 2>&1 || echo "note: could not grant $perm (not declared, or not grantable on this image)"
done
adb shell pm grant com.alhayat.room android.permission.INTERNET || true
# a record from an earlier attempt must never be read as this attempt's answer
adb shell rm -f "/sdcard/$REC" >/dev/null 2>&1 || true
echo "probe installed: $(adb shell pm list packages | grep -c com.datum.shareprobe) package(s) named com.datum.shareprobe"
ACT=$(adb shell cmd package resolve-activity --brief com.alhayat.room 2>/dev/null | tail -1 | tr -d '\r')
[ -n "$ACT" ] || { echo "COULD-NOT-RUN: no launchable activity for com.alhayat.room"; exit 3; }
adb shell am start -n "$ACT"
sleep 8
# UIAUTOMATOR WAITS FOR THE ACCESSIBILITY STREAM TO GO QUIET, AND A WEBVIEW WITH A RUNNING ANIMATION
# NEVER DOES. Measured 2026-12-29 on run 52571142435: three dump attempts, every one "ERROR: could not
# get idle state" and no file written, with the app in front the whole time. These three settings are
# the documented way to let a dump settle. If the dump reads afterwards, the tree-read wall was one
# settings command and the WebView was never the problem; if it still does not, the app's own rendering
# genuinely never settles, which is a finding about the app rather than the harness.
for sc in window_animation_scale transition_animation_scale animator_duration_scale; do
  adb shell settings put global "$sc" 0 >/dev/null 2>&1 || echo "note: could not set $sc"
done
echo "animation scales: window=$(adb shell settings get global window_animation_scale) transition=$(adb shell settings get global transition_animation_scale) animator=$(adb shell settings get global animator_duration_scale)"
# WHICH ROOM ADDRESS THE APP ACTUALLY HAS, MEASURED ON THE DEVICE. The page posts its sign-in to
# ${ROOM}/account, and ROOM is decided in app.js from location.protocol: over http - which is how the
# app loads its own page from 127.0.0.1:8731 - it is http://127.0.0.1:8100 unless NATIVE.room or a
# stored ah.room says otherwise. Nothing in the Android source listens on 8100. So this prints what
# the device has rather than what the source suggests: the listening sockets, the page's own boot
# line about the session it found, and the shell's port line. Read-only, and it changes no verdict.
echo "=== listening sockets on the device:"
adb shell ss -ltn 2>/dev/null | head -20 || echo "note: ss answered nothing on this image"
for p in 8100 8731; do
  if adb shell ss -ltn 2>/dev/null | grep -q ":$p"; then echo "port $p: LISTENING on the device"
  else echo "port $p: nothing listening on the device"; fi
done
echo "=== the page's own session line (app.js prints it at boot):"
adb logcat -d 2>/dev/null | grep -i "native-session" | tail -5 || echo "note: no native-session line yet"
echo "=== the shell's own port and session lines:"
adb logcat -d 2>/dev/null | grep -E "AlHayatPort|AlHayatRoomSession" | tail -5 || true
# THE SHIPPED PAGE, DRIVEN OVER LOOPBACK, BECAUSE THE TREE CAN NEVER BE READ HERE. The app serves its
# own bundled page from 127.0.0.1:8731 (MainActivity: new ServerSocket(8731, 8, 127.0.0.1), with
# deliberately no fallback port because the origin carries the page's storage), so `adb forward` puts
# exactly that page on this machine. This measures THREE things and says which:
#   1. the page the APK carries answers over the forward, and it is the page with the sign-in form on it
#      (the two inputs the student types into, by the ids app.js gives them);
#   2. the base the page resolves for its room, read from the injected window.AH_ROOM_BASE, and the
#      sign-in endpoint that base names answers as data;
#   3. whether those credentials have an account - and if they do not, this step says so rather than
#      creating one, because a gate that registers accounts to test sign-in has changed the thing it
#      was measuring.
# WHAT IT DOES NOT MEASURE, and the sentence says so: the app's WebView rendering that page and wiring
# its form. That needs a browser or a devtools socket and is a separate row.
LOOPBACK_UNMEASURED=""
adb forward tcp:8731 tcp:8731 || echo "note: adb forward answered non-zero"
page=$(curl -sS -m 25 http://127.0.0.1:8731/ || true)
if [ -z "$page" ]; then
  LOOPBACK_UNMEASURED="the app's own page did not answer on 127.0.0.1:8731 through adb forward, so nothing about the shipped sign-in form was measured"
else
  echo "the shipped page answered over loopback: $(printf '%s' "$page" | wc -c) byte(s)"
  script=$(curl -sS -m 25 http://127.0.0.1:8731/app.js || true)
  for id in nameIn pinIn; do
    if printf '%s' "$script" | grep -q "id=\"$id\""; then echo "the shipped page carries #$id"
    else LOOPBACK_UNMEASURED="the shipped page carries no #$id, so the form this gate knows how to drive is not the form the app serves"; fi
  done
  base=$(printf '%s' "$page" | sed -n 's/.*window\.AH_ROOM_BASE="\([^"]*\)".*/\1/p' | head -1)
  [ -n "$base" ] || base=$(printf '%s' "$script" | sed -n 's/.*AH_ROOM_BASE="\([^"]*\)".*/\1/p' | head -1)
  echo "the page resolves its room base to: ${base:-NOT FOUND IN THE SERVED BYTES}"
  if [ -n "$base" ]; then
    ans=$(curl -sS -m 25 -X POST "$base/account" -H 'content-type: application/json' \
          --data "{\"name\":\"${ACCOUNT_NAME}\",\"pin\":\"${ACCOUNT_PIN}\",\"mode\":\"login\"}" || true)
    echo "the room's sign-in endpoint answered: $ans"
    case "$ans" in
      *'"ok":true'*) echo "SIGN-IN MEASURED: the room accepted this account through the base the shipped page names, and returned a session. This is the page's own endpoint and the page's own base - not the app's WebView wiring it." ;;
      *no_account*) echo "NOT MEASURED AS A SIGN-IN: the room has no account by this name. This gate does not create one, so the sign-in itself is unproven here; the device path creates it when it types." ;;
      *) LOOPBACK_UNMEASURED="the room's sign-in endpoint answered something this step does not recognise, so nothing is concluded about signing in: $ans" ;;
    esac
  fi
fi
# THE PAGE, IN A BROWSER ENGINE - AND THE ROW SAYS IT IS THE PAGE, NOT THE WEBVIEW. A browser on this
# runner opens the forwarded page, types into #nameIn and #pinIn, presses the door and reads the
# session the page stored. That measures the shipped page in a real engine; it does NOT measure the
# app's WebView drawing it, and a row that said "sign-in works" off this would be a claim about a
# Chrome tab. The container stays unmeasured until a debug-only build carries a socket for it, and
# that build is never published.
if command -v google-chrome >/dev/null 2>&1 || [ -n "${CHROME_BIN:-}" ]; then
  npm i --no-save ws >/tmp/npm-ws.log 2>&1 || echo "note: could not install ws (the driver falls back to a global WebSocket)"
  BROWSER_RC=0
  # A BROWSER THAT HANGS MUST NOT HOLD THE GATE. Run 52586243352 sat in this step for nine minutes
  # with no line printed, which is the same failure shape as a step that dies silently: the gate's
  # own silence timeout eventually decides, and nobody learns why. So the driver gets a hard ceiling,
  # and hitting it is a could-not-run with a sentence rather than a FAIL about the page.
  timeout 300 node tools/android/page-signin.mjs --url http://127.0.0.1:8731/ \
    --name "${ACCOUNT_NAME}" --pin "${ACCOUNT_PIN}" --timeout 120 || BROWSER_RC=$?
  case "$BROWSER_RC" in
    0) echo "PAGE MEASURED IN A BROWSER ENGINE: the shipped page signed in and stored a session. The app's WebView that draws this page is still unmeasured." ;;
    3) LOOPBACK_UNMEASURED="${LOOPBACK_UNMEASURED:-the shipped page could not be driven in a browser engine, so the form itself was not exercised}" ;;
    124) LOOPBACK_UNMEASURED="${LOOPBACK_UNMEASURED:-the browser driver did not finish within 300s, so the page was not measured}" ;;
    *) echo "FAIL: the shipped page was driven in a browser, typed into and submitted, and it did not sign in - see the line above" ; exit 1 ;;
  esac
else
  echo "note: no google-chrome on this runner, so the page was not driven in a browser engine (the loopback fetch above still measured what it could)"
fi
ensure_app() {
  F=$(adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1)
  case "$F" in
    *com.alhayat.room*) echo "in front: the app" ;;
    *com.datum.shareprobe*) echo "in front: the probe (it finishes at once; that is expected)" ;;
    *) echo "NOT IN FRONT: ${F:-nothing} - relaunching"; adb shell am start -n "$ACT" >/dev/null 2>&1; sleep 3 ;;
  esac
}
dismiss_dialog() {
  for label in "WHILE USING THE APP" "Allow" "OK" "السماح"; do
    if python3 tools/android/tap-text.py "$label" --timeout 3 >/dev/null 2>&1; then
      echo "dismissed a system dialog by pressing \"$label\""; sleep 1; return 0
    fi
  done
  return 0
}
# A SCREEN THAT NEVER IDLES IS A SCREEN uiautomator REFUSES. The dump is tried three ways and each
# failure's words are kept, so "not there" is only ever said after the screen was actually read.
tree_has() {
  for attempt in 1 2 3; do
    adb shell uiautomator dump /sdcard/probe-tree.xml >/tmp/dump.err 2>&1 || true
    adb exec-out cat /sdcard/probe-tree.xml > out/tree.xml 2>/dev/null || true
    grep -q '<hierarchy' out/tree.xml || adb exec-out uiautomator dump /dev/tty > out/tree.xml 2>>/tmp/dump.err || true
    grep -q '<hierarchy' out/tree.xml && break
    echo "the tree dump came back unreadable on attempt $attempt: $(tr '\n' ' ' < /tmp/dump.err | cut -c1-200)" >&2
    sleep 2
  done
  grep -q '<hierarchy' out/tree.xml || { echo "COULD-NOT-RUN: no tree could be read, so what is on screen was not measured" >&2; return 2; }
  grep -qF "$1" out/tree.xml
}
ensure_app
dismiss_dialog
# THE BOXES ARE FOUND BY WHAT THEY ARE, NOT BY WHAT THEY SAY. Measured 2026-12-29 on run 52559485239:
# this block used to tap "field:name" and "field:pin" - labels this page has never carried - so the
# taps missed, `input text` went into whatever already had focus, and the account name, the PIN and
# then the share file name were all typed into ONE field. The screenshots from that run read
# "khtibar2631730918" and then "khtibar2631730918share.tx" - the first keystroke lost to a field that
# did not have focus yet. uiautomator exposes the page's inputs as EditText nodes, which is a fact
# about the screen rather than about a version of the page, and tools/android/edit-field.py is the
# same tool the room's own behaviours drive uses for exactly this reason.
# MEASURED LIMITATION, NOT A HYPOTHESIS: THIS APP'S WEBVIEW NEVER REACHES IDLE, SO ITS
# ACCESSIBILITY TREE CANNOT BE READ AND NO SETTLE WAIT WILL CHANGE THAT. Two runs, 2026-12-29:
# 52571142435 (three attempts, "ERROR: could not get idle state", no file written, app in front)
# and 52573026751 (the same with window/transition/animator animation scales confirmed 0/0/0 before
# the dump). uiautomator waits for the accessibility event stream to go quiet; this WebView never
# does. Anything below that needs the tree is therefore unreachable here, and the honest route to
# this app's screen is the page itself over adb forward tcp:8731, not the tree. Written here so the
# next person does not spend the same three runs finding it out.
#
# A COULD-NOT-RUN MUST CARRY ITS OWN REASON. Run 52563489790 (2026-12-29) spent 2m11s here and then
# said "no tree could be read", which is a sentence about the sign-in boxes printed from a step that
# only knows the dump came back empty. The two causes need opposite fixes - uiautomator refusing a
# screen that never idles ("ERROR: could not get idle state", the classic for a WebView) versus a
# dump that wrote nothing at all - and the log could not tell them apart because this function threw
# the dump's own words away. So it prints them, every attempt, and keeps the file it wrote.
dump_entry() {
  for attempt in 1 2 3; do
    adb shell uiautomator dump /sdcard/entry.xml >/tmp/entry-dump.err 2>&1 || true
    adb exec-out cat /sdcard/entry.xml > out/entry.xml 2>/dev/null || true
    grep -q '<hierarchy' out/entry.xml && return 0
    echo "dump attempt $attempt read no hierarchy. uiautomator said: $(tr '\n' ' ' < /tmp/entry-dump.err 2>/dev/null | cut -c1-300)" >&2
    echo "dump attempt $attempt: the file it wrote begins: $(head -c 200 out/entry.xml 2>/dev/null | tr '\n' ' ')" >&2
    # A DUMP THAT NEEDS A STILL SCREEN IS NOT A SCREEN THAT CANNOT BE READ: wait for the window to
    # stop changing before the next attempt, rather than asking the same question three times.
    adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus >&2 || true
    sleep 3
  done
  return 2
}
# NOTHING IS TYPED WHEN THERE IS NO BOX. `input text` goes to whatever holds focus, which is how the
# first run put a PIN and a file name into the account name field.
enter_box() { # $1 = the 1-based editable box, $2 = the text
  dump_entry || { echo "COULD-NOT-RUN: no tree could be read after three attempts, so the sign-in boxes were not found and nothing was typed. The dump's own words and the first bytes of the file it wrote are above this line: if uiautomator said it could not get idle state, the screen never settled and this says nothing about the app; if it wrote nothing, the dump itself failed"; exit 3; }
  XY=$(python3 tools/android/edit-field.py out/entry.xml "$1" 2>/dev/null) || {
    echo "COULD-NOT-RUN: there is no editable box $1 on the screen, so nothing was typed - the entry screen has not arrived, or this is not it"; exit 3; }
  X=$(printf '%s' "$XY" | cut -d' ' -f1)
  Y=$(printf '%s' "$XY" | cut -d' ' -f2)
  echo "box $1 is at $X,$Y"
  adb shell input tap "$X" "$Y"
  sleep 1
  adb shell input text "$2"
  sleep 1
}
enter_box 1 "${ACCOUNT_NAME}"
enter_box 2 "${ACCOUNT_PIN}"
adb shell input keyevent 4
sleep 1
python3 tools/android/tap-text.py "ادخل" || python3 tools/android/tap-text.py "Enter" || adb shell input keyevent 66 || true
sleep 8
ensure_app
# ASSERT THAT WE ARE PAST THE SIGN-IN SCREEN. Without this, a harness that never signed in reports the
# next thing it cannot find as a fact about the app: run 52559485239 ended "no share control on any file
# row, so nothing was shared", which was TRUE and pointed at the app while the harness was still on the
# entry screen. A downstream absence is not a finding when the upstream state was never reached.
dump_entry || { echo "COULD-NOT-RUN: no tree could be read after signing in, so whether the sign-in succeeded was not measured"; exit 3; }
if python3 tools/android/edit-field.py out/entry.xml 1 >/dev/null 2>&1; then
  echo "COULD-NOT-RUN: still on the entry screen after typing - an editable box is still on it. Nothing after this point was measured, and this is not a statement about the app's share control: either the sign-in did not take (a wrong account or PIN), or the entry screen did not submit. The frame is in out/after-signin.png."
  adb exec-out screencap -p > out/after-signin.png || true
  exit 3
fi
echo "past the entry screen: no editable box remains on it"
ensure_app
python3 tools/android/tap-text.py "افتح الغرفة" || python3 tools/android/tap-text.py "Open the room" || echo "note: no open-the-room control"
sleep 6
ensure_app
python3 tools/android/tap-text.py "الكود" || python3 tools/android/tap-text.py "Code" || echo "note: no code control"
sleep 10
ensure_app
dismiss_dialog
# THE COLUMN IS OPENED IF IT IS NOT ALREADY: the code screen opens with its files in front of it, and a
# blind tap on the toggle would close them.
if ! tree_has '+ ملف'; then
  python3 tools/android/tap-text.py "الملفات" || python3 tools/android/tap-text.py "Files" || echo "note: no files toggle"
  sleep 3
  ensure_app
fi
adb exec-out screencap -p > out/1-files-column.png
# A FILE TO SHARE. The workspace may start empty; the card's own "+ ملف" then "إنشاء" makes one.
if ! tree_has 'شارك الملف'; then
  python3 tools/android/tap-text.py "+ ملف" || echo "note: no + ملف"
  sleep 2
  adb shell input text "share.txt"
  sleep 1
  python3 tools/android/tap-text.py "إنشاء" || python3 tools/android/tap-text.py "Create" || echo "note: no create control"
  sleep 3
  ensure_app
fi
adb exec-out screencap -p > out/2-before-share.png
python3 tools/android/tap-text.py "شارك الملف" || python3 tools/android/tap-text.py "Share the file" || { echo "FAIL: no share control on any file row, so nothing was shared"; adb exec-out screencap -p > out/3-no-share-control.png; exit 1; }
sleep 4
adb exec-out screencap -p > out/3-chooser.png
python3 tools/android/tap-text.py "ShareProbe" || { echo "FAIL: the chooser did not offer the probe, so nothing was received"; exit 1; }
sleep 5
adb exec-out screencap -p > out/4-after-share.png
# THE RECORD, OR A FAILURE THAT SAYS SO.
if adb exec-out cat "/sdcard/$REC" > out/share-probe.txt 2>/dev/null && [ -s out/share-probe.txt ]; then
  echo "=== the receiver's own record ==="
  cat out/share-probe.txt
  python3 - out/share-probe.txt <<'PY'
import json, sys
lines = [l for l in open(sys.argv[1]).read().splitlines() if l.strip()]
r = json.loads(lines[-1])
print('filename: %s' % (r.get('display_name') or r.get('title') or '<none>'))
print('bytes: %s' % r.get('bytes'))
print('type told to the receiver: %s' % r.get('intent_type'))
print('type resolved for the URI: %s' % r.get('resolved_type'))
print('stream opened: %s%s' % (r.get('opened'), '' if r.get('opened') else ' - ' + str(r.get('open_error'))))
bad = []
if not r.get('opened'):
    bad.append('the receiver could not open the stream (%s)' % r.get('open_error'))
if r.get('bytes') in (None, -1):
    bad.append('the byte count was never measured')
elif r.get('bytes') == 0:
    bad.append('the receiver was handed zero bytes')
if not (r.get('display_name') or r.get('title')):
    bad.append('the receiver was told no filename')
if bad:
    print('FAIL: ' + '; '.join(bad))
    raise SystemExit(1)
print('PASS: the receiver opened the stream and recorded %s bytes of %s' % (r.get('bytes'), r.get('display_name') or r.get('title')))
PY
else
  echo "FAIL: the probe wrote no record at /sdcard/$REC, so nothing can be said about what was received - and a share nobody recorded is not a share that worked"
  adb shell ls -l "/sdcard/Android/data/com.datum.shareprobe/files/" 2>&1 || true
  exit 1
fi
timeout 60 adb logcat -d > out/logcat.txt || true
ls -l out
# THE LOOPBACK MEASUREMENT FAILS THE RUN, AFTER THE SHARE EVIDENCE IS KEPT. It is checked here rather
# than where it happened so the share record still lands in the artifact, and it is a failure rather
# than a warning because a step that could not measure the shipped page has not concluded anything
# about it - the same rule as everywhere else tonight.
[ -z "$LOOPBACK_UNMEASURED" ] || { echo "COULD-NOT-RUN: $LOOPBACK_UNMEASURED"; exit 3; }

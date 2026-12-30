#!/usr/bin/env bash
# The six behaviours this gate asserts, moved out of .github/workflows/alhayat-room-six-behaviours.yml
# on 2026-12-27. The inline form reached 21,941 characters in one expression value, over GitHub's
# 21,000 cap, and it had already cost a red that reached nobody: the hygiene run at 23:24Z failed on the
# cap itself, in a workflow whose red receipt did not wait for that job. A script in a file can be run by
# hand, read in a diff, and tested without a runner - tools/android/six-behaviours-selftest.sh does that.
#
# Run: bash tools/android/six-behaviours.sh          (on a booted emulator, from the job's workspace)
#      bash tools/android/six-behaviours-selftest.sh (anywhere, no device)
set -e
# EVERY TOOL THIS SCRIPT READS A NUMBER OR A VERDICT OUT OF IS PROVED PRESENT FIRST. The repository's own
# tool-absence check named this file five times the moment it moved out of the workflow: each of those reads was
# already swallowing its failure with `|| true` or `2>/dev/null`, so a missing adb looked like an empty list and an
# empty list looks like a behaviour that left nothing behind. That is the same defect as a gate that cannot read.
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: adb is not on this machine, so no behaviour below could be measured"; exit 3; }
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: python3 is not on this machine, so the taps could not be aimed"; exit 3; }
mkdir -p out
# THE NUMBERS, IN ONE PLACE, FROM tools/android/coords.md AT 360x800. Device pixels, dpr 2.
FILES_TOGGLE="138,988"
NEW_FILE="360,474"
NEW_FOLDER="360,550"
FILE_ROW="360,726"
MIC="206,844"
SHARE_SCREEN="516,844"
STOP="516,998"
CAMERA_IN_CARD="504,458"
TAKE_SHOT="510,1130"
CANCEL_SHOT="212,1130"
tap() { adb shell input tap ${1%,*} ${1#*,}; sleep "${2:-2}"; }
shot() { adb exec-out screencap -p > "out/$1.png"; echo "frame: out/$1.png"; }

# A CONTROL THAT WAS NEVER ON THE SCREEN IS NOT A PRODUCT FAILURE. Run 52043854361 tapped the file toggle, the folder,
# the camera card, the mic and the share on the ROOM screen, because the bar never answered and nothing had navigated
# to the code screen - and then reported "0 of 6 worked, 6 failed". Six consequences of one missing navigation, written
# down as six defects in the app. A miss is recorded against the behaviour that needed it and its verdict says "not
# measured", so a reader can tell "this does not work" from "we never got there".
UNREACHED=""
# FRAMES THAT ARE NOT FRESH. Set by the one control whose tap is known to change the screen; read by the summary.
STALE_FRAMES=0
unreached() {  # unreached <behaviour> [<control that was not there>]
  # THE CONTROL IS RECORDED, NOT JUST THE BEHAVIOUR. Run 52064026295 measured #camShot at 510,1130 and tapped it, then
  # found #camCancel absent and marked photo unreached - and the verdict still said "the shutter was never on the screen",
  # which its own out/3-controls.txt contradicts one line above. A sentence that names the wrong control as the reason is
  # the same defect as a wrapper that reports a success it never checked: it is a claim about something it did not read.
  # So whichever control actually failed is carried here and printed as the reason.
  UNREACHED="$UNREACHED $1"
  if [ -n "${2:-}" ]; then UNREACHED_WHY="${UNREACHED_WHY:-}$1|$2;"; fi
  echo "note: $1 was never attempted - ${2:-the control it needs} was not on the screen"
}
tap_word() {  # tap_word <what> <arabic> [<english>]
  _what="$1"; _ar="$2"; _en="${3:-}"
  if python3 tools/android/tap-text.py "$_ar"; then return 0; fi
  if [ -n "$_en" ] && python3 tools/android/tap-text.py "$_en"; then return 0; fi
  echo "note: no $_what control"
  return 1
}

# WHAT WAS ON THE SCREEN WHEN THE THING WAS NOT. Run 10 (52033610039) refused the first tap with "'اكتب اسمك' is not
# on screen after 20s" and its artifact held four files, none of them a picture of what was on the screen at that
# moment: the only evidence was a list of launcher labels inside a sentence. A refusal about the screen now leaves the
# screen, the window that had focus and the activity that was resumed, in out/, under a name that says which refusal
# wrote it. Nothing here judges the app; it records what the instrument could see.
whats_on_screen() {
  _tag="${1:-unlabelled}"
  adb exec-out screencap -p > "out/9-what-was-on-screen-$_tag.png" 2>/dev/null
  {
    echo "--- what was on the screen when '$2' was not, $(date -u +%Y-%m-%dT%H:%M:%SZ) ---"
    echo "frame: out/9-what-was-on-screen-$_tag.png"
    adb shell dumpsys window 2>/dev/null | grep -E 'mCurrentFocus|mFocusedApp' | head -4
    adb shell dumpsys activity activities 2>/dev/null | grep -E 'ResumedActivity|topResumedActivity' | head -4
    adb shell pidof com.alhayat.room 2>/dev/null | sed 's/^/app pid: /'
    adb shell dumpsys activity processes 2>/dev/null | grep -iE 'ProcessRecord.*alhayat' | head -2
  } > "out/9-what-was-on-screen-$_tag.txt" 2>&1
  cat "out/9-what-was-on-screen-$_tag.txt"
}
# WHAT A BEHAVIOUR LEFT ON DISK, READ WHERE IT LIVES. A screen recording goes to Movies/Al-Hayat/*.mp4,
# which is external and adb can stat it; a camera photo lands in a real directory too. Only the code
# section's workspace is private, and that is localStorage, so there is nothing there to read.
DIRS="/sdcard/Movies/Al-Hayat /sdcard/Movies /sdcard/DCIM/Camera /sdcard/DCIM /sdcard/Pictures /sdcard/Android/data/com.alhayat.room/files"
left_after() {
  {
    echo "--- what is on disk after: $1 ---"
    for d in $DIRS; do
      adb shell "ls -l $d 2>/dev/null" | sed "s|^|$d: |" || true
    done
    NEWEST=$(adb shell "ls -t /sdcard/Movies/Al-Hayat/*.mp4 /sdcard/DCIM/Camera/*.jpg 2>/dev/null | head -1" | tr -d '\r')
    if [ -n "$NEWEST" ]; then
      echo "newest recording or photo: $NEWEST"
      echo "size: $(adb shell "stat -c %s '$NEWEST' 2>/dev/null || wc -c < '$NEWEST'" | tr -d '\r')"
      echo "first 32 bytes: $(adb shell "od -An -tx1 -N32 '$NEWEST' 2>/dev/null" | tr -d '\n')"
    else
      echo "no recording or photo on disk in the directories above"
    fi
  } | tee "out/$1-left.txt"
}

{ echo "wm size: $(adb shell wm size | tr -d '\r')"
  echo "wm density: $(adb shell wm density | tr -d '\r')"
  # WHICH BROWSER MEASURED THIS. The emulator's WebView is 101.0.4951.61 - four years old, and older than the dvh
  # unit by seven majors - so a gate that does not print this can spend a night measuring a browser no modern phone
  # runs. Main's line, 27 Dec 04:51. If the runtime cannot be read, that is said here rather than left blank.
  WV=$(adb shell dumpsys webviewupdate 2>/dev/null | grep -iE 'Current WebView package' | head -1 | tr -d '\r')
  [ -n "$WV" ] || WV=$(adb shell dumpsys package com.google.android.webview 2>/dev/null | grep -m1 versionName | tr -d '\r')
  echo "webview: ${WV:-COULD-NOT-RUN: the device did not report which WebView it runs}"
} | tee out/0-device-pixels.txt

# WHICH ARTIFACT THIS RUN MEASURES. Main's ruling, 27 Dec 04:51: the gate measures the harness build type, because
# the devtools socket page-eval asks the page through exists only there and the shipped release cannot open it. A
# measurement of that artifact is a measurement of this app's page on this shell, not of the release APK - so the run
# names the bytes it installed, and refuses rather than installing nothing and reporting on the result.
APKS=$(ls /tmp/apk/*.apk 2>/dev/null || true)
[ -n "$APKS" ] || { echo "COULD-NOT-RUN: no APK in /tmp/apk, so no behaviour below was measured"; exit 3; }
{ echo "--- the artifact this run installs ---"
  for a in $APKS; do
    echo "installing: $a"
    echo "  bytes:  $(stat -c%s "$a")"
    echo "  sha256: $(sha256sum "$a" | cut -d' ' -f1)"
  done
  echo "build type: ${AH_BUILD_TYPE:-release} - the harness type is DEBUG-SIGNED on purpose (signingConfigs.debug), so it"
  echo "  can never be mistaken for shipped bytes, and the shipped release carries no devtools socket at all"
} | tee out/0-artifact-installed.txt

adb shell settings put secure user_setup_complete 1 >/dev/null 2>&1 || true
adb shell pm disable-user --user 0 com.google.android.apps.photos >/dev/null 2>&1 || true
adb shell "su 0 setprop persist.sys.timezone Africa/Cairo" >/dev/null 2>&1 \
  || adb shell setprop persist.sys.timezone Africa/Cairo >/dev/null 2>&1 || true
for i in 1 2 3; do
  python3 tools/android/tap-text.py "NEXT" --timeout 6 >/dev/null 2>&1 || true
  sleep 1
done
# THE OLD COPY GOES FIRST. The harness package is debug-signed and a shipped copy of the same id is signed with the
# release key, so installing over one gives INSTALL_FAILED_UPDATE_INCOMPATIBLE - and a gate that fails on a leftover app
# from a previous run is a gate reporting the device's state as the product's. The uninstall's failure is ignored (there
# may be nothing there) and the fact that it was attempted is printed, so the next run's reader knows the device was
# cleaned rather than assumed clean.
adb uninstall com.alhayat.room >/dev/null 2>&1 && echo "uninstalled the previous com.alhayat.room" || echo "uninstall: nothing to remove (or not removable), installing over it"
adb install -r /tmp/apk/*.apk
# A PERMISSION DIALOG HAS NO PAGE BOX, so every permission the app asks for at first launch is granted
# before the first start. Two runs died on exactly this: the microphone dialog, then the camera one.
for perm in RECORD_AUDIO CAMERA READ_EXTERNAL_STORAGE READ_MEDIA_IMAGES POST_NOTIFICATIONS; do
  adb shell pm grant com.alhayat.room "android.permission.$perm" >/dev/null 2>&1 \
    || echo "note: could not grant $perm (not declared, or not grantable on this image)"
done
ACT=$(adb shell cmd package resolve-activity --brief com.alhayat.room 2>/dev/null | tail -1 | tr -d '\r')
# THE DEVTOOLS SOCKET OPENS ONLY FOR A LAUNCH THAT ASKS FOR IT. MainActivity opens the WebView's remote debugging socket
# only when BuildConfig.HARNESS is true AND the launch carries --ez webdebug true (MainActivity.java:190-196), so the
# harness package started with a plain `am start` has no socket at all - which is exactly what run 52051022490 hit:
# "COULD-NOT-RUN: the page did not answer with the entry form's geometry". The extra is passed only for the harness build,
# because the release build folds HARNESS to false and would ignore it anyway; passing it always would be a lie about
# what the shipped package accepts.
START_ARGS=""
case "${AH_BUILD_TYPE:-release}" in
  harness) START_ARGS="--ez webdebug true" ;;
esac
echo "launch: am start -n $ACT ${START_ARGS:-(no extra: this is not the harness build, so no devtools socket is asked for)}"
[ -n "$ACT" ] || { echo "COULD-NOT-RUN: no launchable activity for com.alhayat.room"; exit 3; }
adb shell am start -n "$ACT" $START_ARGS
sleep 8
ensure_app() {
  F=$(adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1)
  case "$F" in
    *com.alhayat.room*) echo "in front: the app" ;;
    *) echo "NOT IN FRONT: ${F:-nothing} - relaunching"; adb shell am start -n "$ACT" $START_ARGS >/dev/null 2>&1; sleep 3 ;;
  esac
}
ensure_app
shot 1-entry-form

# SIGN IN WITH A THROWAWAY ACCOUNT. The fields are found by the page's own hooks, which is the one place a
# label is still the right instrument: a text field has no coordinate in the table and its label is fixed.
# THE DOOR IS TAPPED, NOT LOOKED UP. The sign-in is local: a name of two or more characters and a PIN of
# four to eight digits make the account on the device and go straight to the room, with no server call in
# the path. Four runs failed here for one reason - text was typed into a field that had no focus,
# because nothing has focus until the field itself is tapped - so the fields are tapped by their measured
# boxes and the tree is not consulted at all. Device pixels, 360x800, dpr 2.
# NO TAP COORDINATES FOR THE FORM ANY MORE. The boxes this block used were right when they were written
# and went stale when the notice card appeared above the field: on run 52016302130 the tap for the name
# field landed 258 px above it, inside the card, the text went nowhere, and every behaviour after it was
# photographed on the entry screen - which the run called green. A WebView's inputs arrive in the
# accessibility tree as EditText nodes in page order, carrying their value, so field 0 is the name and
# field 1 is the PIN, wherever the layout has moved them.
# THE PAGE DRAWS ITS OWN FIELDS, so uiautomator sees no EditText: run 52023435320 said "the screen
# exposes 0 edit field(s) and field 0 was asked for" on an entry screen that was plainly there. So the
# field is tapped by the placeholder a person reads, and the value is proved by finding the typed text in
# the tree - the two things a person could check by looking.
field_tap() { python3 tools/android/tap-text.py "$1"; }
field_has() { python3 tools/android/tap-text.py --has "$1" --timeout 10; }

# type_into_field <text> <what>: type, then prove the page holds it. The tap before this may have missed -
# tap_id prints and records that - and until 2026-12-30 the type ran anyway, so a missed tap typed into
# whatever had focus and the next step created a file or a folder with no name. field_has is the page's own
# answer, so the check is the DOM's, not a screenshot's.
# THE INSTRUMENT IS PROVED BEFORE IT IS USED. field_has is the page's own answer and the typing check leans
# on it, so if --has exits 0 for a string the page does not carry, every type in this run would "pass"
# without proving anything - a check that cannot fail, which is what the typing fix exists to remove. It is
# asked once, for a string nothing on the page could hold, before the first type.
FIELD_HAS_PROVED=0
prove_field_has() {
  local absent="field-has-must-refuse-this-absent-string-7f3a91"
  if field_has "$absent"; then
    echo "::error::tap-text.py --has answered 0 for a string that is not on the page, so every typing check in this run would pass without proving anything"
    exit 1
  fi
  FIELD_HAS_PROVED=1
  echo "  instrument proved: --has refuses a string the page does not carry"
}
type_into_field() {
  local text="$1" what="$2"
  [ "${FIELD_HAS_PROVED:-0}" = 1 ] || prove_field_has
  if ! adb shell input text "$text"; then
    echo "  NOT MEASURED: adb refused the text for $what"; return 1
  fi
  sleep 1
  if ! field_has "$text"; then
    echo "  NOT MEASURED: after typing $what the page does not hold \"$text\""; return 1
  fi
  echo "  typed $what: the page holds \"$text\""
  return 0
}
# the door's own retry, which only exists when the course did not arrive (measured 360x800, failed state)
RETRY_BOX="522,570"
ime_dialog() {
  for label in "DON'T ALLOW" "ALLOW" "Allow" "OK" "السماح" "WHILE USING THE APP"; do
    if python3 tools/android/tap-text.py "$label" --timeout 3 >/dev/null 2>&1; then
      echo "dismissed a keyboard or system dialog by pressing \"$label\""; sleep 1; return 0
    fi
  done
  return 0
}

# THE DOOR IS READ BEFORE IT IS TOUCHED, AND IT IS GIVEN TIME. Run 6 tapped the name field at its
# ready-state coordinate while the door was in its failed state: the notice card was up, the form sat
# 125 CSS px lower, every tap landed on the card and the typed name went nowhere.
#
# WHAT THIS WAITS FOR AND HOW LONG: the app's own `AlHayatContent: state=ready` line, for up to 120
# seconds, polled every 3 seconds. `slow` means the course has not arrived YET and is not a failure, so it
# keeps waiting. `failed` is the page saying it tried and could not, so the retry the card offers is
# pressed once, and the wait starts again from that point. Nothing is pressed while the door is merely
# slow. The first version of this check read the log once, eight seconds after launch, and stopped - which
# would have failed a working app that took twenty-five seconds, as the content job shows it can.
DOOR_WAIT="${DOOR_WAIT:-120}"

# The file is an argument so the self-test can point this at a planted log without a device. The precedence is
# deliberate and asserted there: the course arriving wins over a stale failed line, because a page that loaded its
# course and then logged a failed fetch for something else is a door that is open.
door_state() {
  local f="${1:-out/logcat-door.txt}"
  if grep -q "AlHayatContent: loaded subjects=" "$f" 2>/dev/null; then echo "ready"; return 0; fi
  if grep -q "AlHayatContent: state=failed" "$f" 2>/dev/null; then echo "failed"; return 0; fi
  if grep -q "AlHayatContent: state=slow" "$f" 2>/dev/null; then echo "slow"; return 0; fi
  echo "unknown"; return 0
}
door_log() { timeout 60 adb logcat -d > out/logcat-door.txt 2>/dev/null || true; }
WAITED=0
RETRIED=0
# THE RETRY IS PRESSED THE MOMENT THE PAGE SAYS FAILED, not on the next poll: a deadline that lands
# between the two would otherwise stop the run on a door it could still have recovered.
door_maybe_retry() {
  if [ "$1" = "failed" ] && [ "$RETRIED" = "0" ]; then
    echo "the door says failed: the course did not arrive. Pressing the retry the card offers, once."
    RETRIED=1
    tap "$RETRY_BOX" 3
    ensure_app
  fi
  return 0
}
door_log
DOOR="$(door_state)"
door_maybe_retry "$DOOR"
while [ "$DOOR" != "ready" ] && [ "$WAITED" -lt "$DOOR_WAIT" ]; do
  sleep 3
  WAITED=$((WAITED + 3))
  door_log
  DOOR="$(door_state)"
  echo "door after ${WAITED}s: $DOOR"
  door_maybe_retry "$DOOR"
done
echo "DOOR: $DOOR after ${WAITED}s, retried=$RETRIED" | tee out/1d-door-state.txt
if [ "$DOOR" != "ready" ]; then
  grep -E "AlHayatContent" out/logcat-door.txt | tail -8 | tee -a out/1d-door-state.txt || true
  echo "COULD-NOT-RUN: the door was still '$DOOR' after ${DOOR_WAIT}s, so no behaviour could be reached. The lines above are what the page said about the course."
  exit 3
fi
# THE ACCOUNT COMES FROM THE ENVIRONMENT, NOT FROM A WORKFLOW EXPRESSION. GitHub expands ${{ }} inside the workflow
# file and nowhere else, so the line that used to read the inputs here was, in a shell script, a bad substitution -
# run 52033085876 died on it at line 168 after the door had already been proved ready. The workflow passes both as env;
# an empty one is a refusal, because a run that signs in as nobody measures nothing.
NAME="${ACCOUNT_NAME:-}"
PIN="${ACCOUNT_PIN:-}"
if [ -z "$NAME" ] || [ -z "$PIN" ]; then
  echo "COULD-NOT-RUN: ACCOUNT_NAME and ACCOUNT_PIN must be passed to this script (the workflow passes them as env); nothing was typed and nothing below is a verdict about the app"
  exit 3
fi
# THE ENTRY'S COORDINATES COME FROM THE PAGE, AND WHAT WAS TYPED IS PROVED BY THE PAGE'S OWN VALUE. Main's ruling,
# 27 Dec 05:28, after run 52049439274: the dvh fix gave .app a real height, .wel's centring moved the door down 110
# device pixels, and the hardcoded table typed the account name into the PIN field while the check said "what was
# typed is in the field" - because it read a change in a rectangle, and a keyboard sliding over that rectangle
# satisfies it. A coordinate table that rots whenever a layout changes is what we spent the night fighting.
#
# So: the page says where the two inputs and the door button are, in CSS pixels, with its own devicePixelRatio; the
# script converts to device pixels, taps with adb and TYPES WITH ADB (never by setting .value through CDP - that
# would test our own assignment, not the app's typing); and the proof that it landed is the field's .value read back
# from the page. The pixel diff stays as an informational line, because it is evidence of a redraw and nothing more.
devtools_forward() {
  _pid=$(adb shell pidof -s com.alhayat.room 2>/dev/null | tr -d '\r')
  adb forward tcp:9222 localabstract:webview_devtools_remote_${_pid} >/dev/null 2>&1 || true
  # THE FORWARD AND THE SOCKET, SAID OUT LOUD. If page-eval cannot reach the port, these two lines say whether the forward
  # exists and whether the WebView published a socket at all - which is the difference between a harness fault and the app
  # not having opened one.
  {
    echo "app pid: ${_pid:-<none>}"
    echo "adb forward --list: $(adb forward --list 2>/dev/null | tr '\n' ' ' | tr -s ' ')"
    echo "webview devtools sockets: $(adb shell 'cat /proc/net/unix' 2>/dev/null | grep -o 'webview_devtools_remote_[0-9]*' | sort -u | tr '\n' ' ')"
  } | tee out/1e-devtools.txt >&2
  # ^ TEE'S STDOUT GOES TO STDERR, because these three lines are notes. They used to go to stdout, which is the stream
  # entry_geometry's caller captures, so GEO carried "app pid: 2943" ahead of the assignments and `eval "$GEO"` tried to
  # run `app pid: 2943` as a command: exit 127 under set -e, and run 52055941917 died there in under two seconds with no
  # verdict printed and no out/1e-entry-geometry.txt written at all. The geometry was right; the note broke the eval.
}
# THE GEOMETRY IS EVALLED THROUGH A FILTER, because the value captured from entry_geometry is a transcript of the run and
# only the assignment lines are the answer. Whatever else ends up in it - a note, a warning, a line from another tool -
# must not become a command. This is the shape that failed: `eval "$GEO"` on a value whose first line was "app pid: 2943".
geo_eval() {  # geo_eval "<transcript>": sets DPR/NAME_X/NAME_Y/PIN_X/PIN_Y/DOOR_X/DOOR_Y from the assignment lines only
  eval "$(printf '%s\n' "$1" | grep -E '^(DPR|NAME_[XY]|PIN_[XY]|DOOR_[XY])=' || true)"
}
entry_geometry() {  # prints eval-able NAME_X=.., PIN_X=.., DOOR_X=.., DPR=.. ; or nothing
  devtools_forward
  # PAGE-EVAL'S REFUSAL GOES TO STDOUT, NOT STDERR (its say() prints there), so the two streams are kept together and
  # the reader below tries the JSON first and quotes the raw text when it is not JSON. Run 52051758010 printed an empty
  # reason because the refusal was being written into the JSON file and the stderr file stayed empty.
  python3 tools/android/page-eval.py --json \
    --expr '(function(){var d=window.devicePixelRatio||1;function r(id){var e=document.getElementById(id);if(!e)return null;var b=e.getBoundingClientRect();return [b.left,b.top,b.right,b.bottom];}return {dpr:d,name:r("nameIn"),pin:r("pinIn"),door:r("nameBtn")};})()' \
    > out/1e-entry-geometry.raw 2>&1 || true
  python3 - <<'GEOM9'
import json
raw = open("out/1e-entry-geometry.raw", encoding="utf-8", errors="replace").read()
# PAGE-EVAL PRINTS ITS OWN NOTE BEFORE THE JSON ("the page advertised ...; attaching through ..."), so the file is a note
# and then one JSON object. The reader takes the LAST line that parses, not the whole file: run 52054245727 answered with
# the geometry - {"dpr": 2, "name": [31, 241.5, 329, 292], ...} - and this reader called it "neither a geometry nor a
# reason" because the note above it made the file invalid JSON.
o = None
for line in reversed(raw.splitlines()):
    line = line.strip()
    if not line.startswith("{"):
        continue
    try:
        o = json.loads(line)
        break
    except Exception:
        continue
try:
    if o is None:
        raise ValueError("no JSON line")
except Exception:
    print("REASON " + (" ".join(raw.split())[:400] or "<page-eval printed nothing at all>"))
    raise SystemExit
v = o.get("value") or {}
if not isinstance(v, dict) or not v.get("name") or not v.get("pin") or not v.get("door"):
    raise SystemExit
d = float(v.get("dpr") or 1)
def centre(r):
    return int(round((r[0] + r[2]) / 2 * d)), int(round((r[1] + r[3]) / 2 * d))
nx, ny = centre(v["name"]); px, py = centre(v["pin"]); dx, dy = centre(v["door"])
print("DPR=%s" % (int(d) if d == int(d) else d))
print("NAME_X=%d" % nx); print("NAME_Y=%d" % ny)
print("PIN_X=%d" % px);  print("PIN_Y=%d" % py)
print("DOOR_X=%d" % dx); print("DOOR_Y=%d" % dy)
GEOM9
}
entry_values() {  # prints "name=<value> pin=<value>" from the page, or nothing
  python3 tools/android/page-eval.py --json \
    --expr '(function(){var n=document.getElementById("nameIn"),p=document.getElementById("pinIn");return {name:(n?n.value:"<no name field>"),pin:(p?p.value:"<no pin field>")};})()' \
    > out/1e-entry-values.raw 2>&1 || true
  python3 - <<'VALS9'
import json
raw = open("out/1e-entry-values.raw", encoding="utf-8", errors="replace").read()
o = None
for line in reversed(raw.splitlines()):
    line = line.strip()
    if not line.startswith("{"):
        continue
    try:
        o = json.loads(line)
        break
    except Exception:
        continue
try:
    if o is None:
        raise ValueError("no JSON line")
except Exception:
    print("REASON " + (" ".join(raw.split())[:400] or "<page-eval printed nothing at all>"))
    raise SystemExit
v = o.get("value") or {}
if not isinstance(v, dict):
    raise SystemExit
print("name=%r pin=%r" % (v.get("name"), v.get("pin")))
VALS9
}

whats_on_screen before-entry "nothing - this is the state before the first tap"

# entry_field <what> <box> <tap> <value>: tap the box, type, put the layout back with ESCAPE, and require the box's
# own pixels to have changed. A tap that missed leaves the box identical, and that is COULD-NOT-RUN - the harness
# could not do its part - never a verdict about the app.
entry_field() {
  _what="$1"; _box="$2"; _tap="$3"; _val="$4"
  adb exec-out screencap > "out/1b-$_what-before.raw"
  tap "$_tap" 2
  adb shell input text "$_val"
  sleep 2
  adb shell input keyevent 111
  sleep 2
  adb exec-out screencap > "out/1c-$_what-after.raw"
  # THE PIXEL DIFF IS EVIDENCE OF A REDRAW AND NOTHING MORE. It used to be the gate, and it said "what was typed is in
  # the field" on a run where the name field was empty and the PIN field held the account name - a keyboard sliding over
  # the rectangle satisfies a rectangle diff. The gate is the page's own .value, read after both fields are typed.
  if python3 tools/android/ink.py diff --box "$_box" --min 100 "out/1b-$_what-before.raw" "out/1c-$_what-after.raw" >/dev/null 2>&1; then
    echo "note: the $_what box was redrawn after the tap and the typing (evidence of a redraw; the value check below is the proof)"
  else
    echo "note: the $_what box was not redrawn after the tap and the typing - if the value check below passes, the field took the text without a visible repaint"
  fi
}

# THE GEOMETRY IS READ BEFORE ANYTHING IS TAPPED, AND A PAGE THAT WILL NOT ANSWER IS COULD-NOT-RUN. Without the socket
# there is no honest way to aim at these fields: the numbers rot, and a miss reads as a product failure.
GEO="$(entry_geometry)"
case "$GEO" in
  *NAME_X=*PIN_X=*DOOR_X=*) geo_eval "$GEO"; echo "$GEO" | tr '\n' ' ' | tee out/1e-entry-geometry.txt; echo ;;
  REASON*) echo "COULD-NOT-RUN: the page did not answer with the entry form's geometry. page-eval said: ${GEO#REASON }. Nothing below this line is a verdict about the app."
     exit 3 ;;
  *) echo "COULD-NOT-RUN: the geometry reader returned neither a geometry nor a reason (${GEO:-nothing}), which is a fault in this harness, not in the app."
     exit 3 ;;
esac
NAME_BOX="20,$((NAME_Y-50)),700,$((NAME_Y+50))"; PIN_BOX="20,$((PIN_Y-50)),700,$((PIN_Y+50))"
entry_field name "$NAME_BOX" "$NAME_X,$NAME_Y" "$NAME"
entry_field pin  "$PIN_BOX"  "$PIN_X,$PIN_Y"  "$PIN"
# THE PAGE SAYS WHAT THE FIELDS HOLD. This is the sentence that would have named tonight's cause in one line: run
# 52049439274 read "the name box changed" while the name field was empty and the PIN field held the account name.
VALUES="$(entry_values)"
{ echo "--- what the page says the two fields hold ---"; echo "${VALUES:-<the page did not answer>}"; } | tee out/1e-entry-values.txt
case "$VALUES" in
  *"name='$NAME'"*"pin='$PIN'"*) echo "the page says both fields hold what was typed" ;;
  *) echo "COULD-NOT-RUN: the fields do not hold what was typed - the page reads ${VALUES:-nothing}. Nothing below this line is a verdict about the app."
     exit 3 ;;
esac
ime_dialog
shot 1a-entry-filled

# THE DOOR IS RE-READ AFTER THE KEYBOARD IS PUT AWAY, AND BOTH READS ARE PRINTED. Main's line, 27 Dec 05:51: the geometry
# was read once before any typing, and the door is tapped after two rounds of typing and two ESCAPEs. If the keyboard was
# up at read time, DOOR_Y was the shifted-up position and the tap after the ESCAPE lands above the button - and whether the
# IME is up at read time is a property of the WebView and the image, not something anybody can know by reasoning. So the
# door's rect is read again here, both reads are written down, and the tap uses the second one: the tap is on the button by
# measurement rather than by assumption, and if the two differ the shift is in the log as evidence.
GEO2="$(entry_geometry)"
{ echo "--- the door's rect, read twice ---"
  echo "before typing: ${GEO:-<none>}" | tr '\n' ' '; echo
  echo "after the keyboard was put away: ${GEO2:-<none>}" | tr '\n' ' '; echo
} | tee out/1e-door-rect-twice.txt
case "$GEO2" in
  *DOOR_X=*) geo_eval "$GEO2"; echo "the door is tapped at the position the page reports now: $DOOR_X,$DOOR_Y" ;;
  *) echo "COULD-NOT-RUN: the door's rect could not be re-read after the keyboard was put away (${GEO2:-nothing}), so where the button is now is unknown and a tap here would be a guess. Nothing below this line is a verdict about the app."
     exit 3 ;;
esac
# THE DOOR IS PRESSED AT ITS OWN RECT'S CENTRE, and the proof that it opened is the app's own paint line: the page
# logs "console paint route=<x>" every time it paints, so the room painting is the app saying it is in the room.
ROOM_PAINTS_BEFORE=$(adb logcat -d 2>/dev/null | grep -c 'console paint route=room' || true)
tap "$DOOR_X,$DOOR_Y" 8
ensure_app
ime_dialog
ROOM_PAINTS_AFTER=$(adb logcat -d 2>/dev/null | grep -c 'console paint route=room' || true)
{
  echo "--- did the door open? the app's own paint lines ---"
  echo "route=room paints before the press: ${ROOM_PAINTS_BEFORE:-0}"
  echo "route=room paints after the press:  ${ROOM_PAINTS_AFTER:-0}"
} | tee out/1c-entry-fields.txt
if [ "${ROOM_PAINTS_AFTER:-0}" -gt "${ROOM_PAINTS_BEFORE:-0}" ]; then
  echo "the door opened: the app painted route=room after the press"
else
  echo "COULD-NOT-RUN: the app painted route=room ${ROOM_PAINTS_AFTER:-0} time(s) after the door and ${ROOM_PAINTS_BEFORE:-0} before it, so the room was never entered and nothing below this line is a verdict about the app"
  exit 3
fi
shot 1a-after-enter

# ---------------------------------------------------------------- the destination bar, before anything else
# Main's question, 27 Dec 03:46: both frames of the room show the bar's band flat dark, and the bar is seven
# destinations at 64 CSS px pinned to the bottom - so on a 1598-pixel frame at dpr 2 it belongs in roughly
# y 1336..1476. Two facts settle it, and neither needs the accessibility tree: whether anything is DRAWN in that band
# (pixels against the band's own colour), and whether a tap at the band's centre CHANGES THE ROUTE (the app's own
# paint line). If nothing is drawn and nothing answers, the room has no way to reach الكود on this build, and that is
# a fact about the app - every behaviour below would be measured from the room, so nothing below is run.
NAV_ROWS="12,1376,708,1476"    # the bar's own 100 device rows: CSS 688..738 of an 800-tall viewport
NAV_ABOVE="12,1336,708,1376"   # the 40 rows above it, which are the card's shadow and are not the bar
NAV_TAP="360,1400"
adb exec-out screencap > out/2a-nav-band.raw
{ echo "--- the destination bar's band, in two boxes ---"
  echo "the bar's own rows ($NAV_ROWS):"
  python3 tools/android/ink.py band --box "$NAV_ROWS" --min 200 out/2a-nav-band.raw || true
  echo "the rows above it ($NAV_ABOVE) - the card's shadow, not the bar:"
  python3 tools/android/ink.py band --box "$NAV_ABOVE" --min 200 out/2a-nav-band.raw || true
} | tee out/2a-nav-band.txt
# THE VERDICT READS THE BAR'S OWN ROWS, NOT THE BAND TOTAL. Run 52043854361 printed "the destination bar's band has ink
# in it: something is drawn where the bar belongs" on 815 changed pixels, and its own rows line said 1376..1415: 0,
# 1416..1455: 0, 1456..1476: 0 - every one of the 815 was the card's shadow in the 40 rows above. A verdict that
# discards the evidence printed directly above it is worse than no verdict, so the shadow is measured, printed, and
# not counted.
if python3 tools/android/ink.py band --box "$NAV_ROWS" --min 200 out/2a-nav-band.raw >/dev/null 2>&1; then
  echo "the bar's own rows have ink in them: something is drawn where the bar belongs"
else
  echo "the bar's own rows are flat: nothing is drawn where the bar belongs"
fi
# THE PAGE'S OWN LINE ABOUT THE BAR, READ OUT LOUD. It was in run 52043854361's artifact fourteen times and no step
# ever read it, so the bar's verdict sat in the artifact while we measured pixels. Whatever the page prints under
# "nav state=" is copied here verbatim, with its count, so the next reading is a sentence rather than an inference.
{ echo "--- the page's own line about the bar ---"
  N=$(adb logcat -d 2>/dev/null | grep -c 'nav state=' || true)
  echo "nav state lines in this capture: ${N:-0}"
  adb logcat -d 2>/dev/null | grep -o 'nav state=[^"]*' | tail -8 || true
} | tee out/2a-nav-state.txt
ROUTE_BEFORE_NAV=$(adb logcat -d 2>/dev/null | grep -o 'console paint route=[a-z]*' | tail -1)
tap "$NAV_TAP" 4
ensure_app
shot 2b-after-nav-probe
adb exec-out screencap > out/2d-after-nav.raw
ROUTE_AFTER_NAV=$(adb logcat -d 2>/dev/null | grep -o 'console paint route=[a-z]*' | tail -1)
{
  echo "--- the destination bar: drawn? answered? ---"
  echo "the app's last paint before the tap: ${ROUTE_BEFORE_NAV:-<none>}"
  echo "the app's last paint after the tap:  ${ROUTE_AFTER_NAV:-<none>}"
} | tee out/2c-nav-probe.txt
# THE BAR IS AN INFORMATIONAL LINE, NOT A PASS CONDITION. Main's ruling, 27 Dec 04:21: the bar's own defect is tracked
# on its own, and the six behaviours must not wait behind it. A tap that opened a sheet or a modal without changing the
# route would also read as a deaf bar, so the answer is taken from the screen as well as from the paint log: the frame
# before and the frame after are compared over the content area, and a change of more than 5000 pixels is the screen
# answering even when no route line moved.
if [ "${ROUTE_BEFORE_NAV:-none}" = "${ROUTE_AFTER_NAV:-none}" ]; then
  if python3 tools/android/ink.py diff --box 0,120,718,1320 --min 5000 out/2a-nav-band.raw out/2d-after-nav.raw >/dev/null 2>&1; then
    echo "note: the bar's tap changed no route but did change the screen - it opened something without navigating"
  else
    echo "note: the bar did not answer a tap at its own centre (no route change, and the screen did not change either) - this line cannot fail the run"
  fi
else
  echo "note: the bar answered: the app painted ${ROUTE_AFTER_NAV#console paint } after a tap at $NAV_TAP"
fi
# THE ENTRY SCREEN IS GONE WHEN THE APP SAYS IT PAINTED THE ROOM, which is the check above; there is no second
# read of the same fact here, and nothing below depends on the accessibility tree to know where it is.
python3 tools/android/tap-text.py "ادخل الغرفة" || python3 tools/android/tap-text.py "Enter the room" || echo "note: no enter-the-room control"
sleep 8
ensure_app
python3 tools/android/tap-text.py "افتح الغرفة" || python3 tools/android/tap-text.py "Open the room" || echo "note: no open-the-room control"
sleep 6
ensure_app
ime_dialog
shot 2-room

# WHAT THE PHONE HELD BEFORE ANY BEHAVIOUR. A behaviour is proved by a file that was not here before, so
# the list is taken once, here, and compared at the end: a name in the after list and not in this one is a
# file the tap wrote. Nothing below presses BACK - BACK leaves a WebView and the gate then measures the
# launcher - so a keyboard or a system dialog is dismissed by its own word.
# THE LIST HAS TO CARRY THE PATH, NOT THE NAME. This was `ls` over two directories, which prints a bare file name per
# line and a header line per directory. The recording verdict then ran `stat` on that bare name from adb's own working
# directory, where it does not exist, so every recording read "0 bytes, header " - a failure invented by the path, not
# by the product. One file per line, absolute, no headers: the glob is expanded by the device's shell, and a pattern
# that matched nothing is dropped rather than echoed.
FILES_BEFORE="$(adb shell 'for d in /sdcard/Movies/Al-Hayat /sdcard/DCIM/Camera; do for f in "$d"/*; do [ -e "$f" ] && echo "$f"; done; done 2>/dev/null' | tr -d '\r')"
echo "$FILES_BEFORE" | tee out/0-files-before.txt

# A CONTROL IS TAPPED WHERE THE PAGE SAYS IT IS, ONE AT A TIME, AND A CONTROL THAT IS NOT THERE IS COULD-NOT-RUN.
# The six behaviours used to be tapped at a table of coordinates, and tonight that table rotted twice: the door moved with
# the dvh fix and the camera and mic controls never answered at their old numbers (408 AlHayat lines in run 27's logcat and
# not one of them Cam or Mic). The rect is read from the element itself, through the same socket the door uses, and a
# missing element marks the behaviour unreached rather than tapping the room and calling the product broken.
tap_id_optional() {  # like tap_id, but an absent element is normal and marks nothing unreached
  # «بعدين» on the picture card is drawn only while state.picAsk is true, which is the first run of the app on a device -
  # so its absence on a re-run is the normal state, not a fault in the harness and not a verdict about the product.
  _oid="$1"; _ohold="${2:-3}"
  python3 tools/android/page-eval.py --json \
    --expr "(function(){var e=document.getElementById('$_oid');if(!e)return null;var b=e.getBoundingClientRect();var d=window.devicePixelRatio||1;return {x:Math.round((b.left+b.right)/2*d),y:Math.round((b.top+b.bottom)/2*d),w:Math.round((b.right-b.left)*d),h:Math.round((b.bottom-b.top)*d)};})()" \
    > "out/ctrl-$_oid.raw" 2>&1 || true
  _oxy=$(python3 - "$_oid" <<'PY'
import json, sys
tid = sys.argv[1]
raw = open("out/ctrl-%s.raw" % tid, encoding="utf-8", errors="replace").read()
o = None
for line in reversed(raw.splitlines()):
    line = line.strip()
    if not line.startswith("{"):
        continue
    try:
        o = json.loads(line); break
    except Exception:
        continue
v = (o or {}).get("value")
if isinstance(v, dict) and v.get("w", 0) > 0 and v.get("h", 0) > 0:
    # THE POINT HAS TO BE THE THING, NOT ONLY THE RIGHT COORDINATES. A rect says where an element is; it does not say what
    # a finger at that point reaches. Run 52065744212 measured [data-wsnew="file"] at 359,396, tapped it, and the naming row
    # never appeared - and the screen afterwards had a file open, so the tap did something, just not that. elementFromPoint
    # is the page's own answer to "what is here", and it costs nothing: it is the same eval.
    # A HIT IS THE TARGET OR ANY DESCENDANT OF IT. The files toggle is a <button data-wsfiles="1"> whose content is an inline
    # <svg>, so elementFromPoint answers "svg" at the button's centre - and the svg is a child of the element that owns the
    # click handler, so a thumb there fires the button. Comparing the hit's NAME with the selector's name refused that, which
    # is a check stricter than reality; the containment is the fact, the name is only how the sentence reads.
    print("%s %s %d,%d" % ("OK" if v.get("hitOk") else "OBSTRUCT", v.get("hit") or "nothing", v["x"], v["y"]))
PY
)
  if [ -z "$_oxy" ]; then
    echo "#$_oid is not on the screen, which is normal for this control - nothing was tapped and nothing is unreached" | tee -a out/3-controls.txt
    return 0
  fi
  echo "optional: #$_oid is at $_oxy by the page's own rect" | tee -a out/3-controls.txt
  tap "$_oxy" "$_ohold"
}

tap_id() {  # tap_id <element-id|css-selector> <behaviour> [hold]
  _tid="$1"; _tbeh="$2"; _thold="${3:-3}"
  # A SELECTOR IS ACCEPTED WHERE THERE IS NO ID, because the controls that have none are the ones this gate has never
  # measured. The workspace's own buttons carry attributes and no ids: the files column toggle is [data-wsfiles="1"],
  # new file is [data-wsnew="file"], new folder is [data-wsnew="dir"], and the confirm that creates either is
  # [data-wsnewok="1"] (workspace.js:518-519, 558). So behaviours 1 and 2 were the last two driven by a word-tap through
  # the accessibility tree - the instrument that came back from com.android.launcher3 while the app was in front. An
  # argument that starts with '[' or '#' is a selector and is looked up with querySelector; anything else is an id.
  # Everything after this case is unchanged on purpose: the same rect, the same "not on the screen is unreached" rule,
  # and a selector that matches nothing is the same named refusal as a missing id, with the selector printed in it.
  case "$_tid" in
    \[*|\#*) _tfind="document.querySelector('$_tid')" ;;
    *)         _tfind="document.getElementById('$_tid')" ;;
  esac
  # the selector cannot be a file name, so the log is keyed by a slug of it
  _tslug=$(printf '%s' "$_tid" | tr -c 'A-Za-z0-9' '_')
  # WHAT A REFUSED TAP LEFT BEHIND. The probe is one selector and its own words are printed beside its answer, so
  # the line reads as what was asked rather than as what the step was hoping for.
  _tprobe='[data-wsnew]'
  python3 tools/android/page-eval.py --json \
    --expr "(function(){var e=$_tfind;if(!e)return null;var b=e.getBoundingClientRect();var d=window.devicePixelRatio||1;var cx=(b.left+b.right)/2,cy=(b.top+b.bottom)/2;var hit=document.elementFromPoint(cx,cy);var ok=!!(hit&&(hit===e||e.contains(hit)||hit.contains(e)));var nm=function(n){if(!n)return null;var t=(n.tagName||'').toLowerCase();if(n.id)t+='#'+n.id;if(n.dataset){if(n.dataset.wsnew)t+='[data-wsnew='+n.dataset.wsnew+']';if(n.dataset.wsnewok)t+='[data-wsnewok]';if(n.dataset.wsfiles)t+='[data-wsfiles]';}var c=(n.getAttribute&&n.getAttribute('class'))||'';if(c)t+='.'+String(c).split(/\\s+/)[0];return t;};return {x:Math.round(cx*d),y:Math.round(cy*d),w:Math.round((b.right-b.left)*d),h:Math.round((b.bottom-b.top)*d),v:(e.value===undefined?null:String(e.value)),hit:nm(hit),hitOk:ok};})()" \
    > "out/ctrl-$_tslug.raw" 2>&1 || true
  _txy=$(python3 - "$_tslug" <<'PY'
import json, sys
tid = sys.argv[1]
raw = open("out/ctrl-%s.raw" % tid, encoding="utf-8", errors="replace").read()
o = None
for line in reversed(raw.splitlines()):
    line = line.strip()
    if not line.startswith("{"):
        continue
    try:
        o = json.loads(line); break
    except Exception:
        continue
v = (o or {}).get("value")
if isinstance(v, dict) and v.get("w", 0) > 0 and v.get("h", 0) > 0:
    # THE POINT HAS TO BE THE THING, NOT ONLY THE RIGHT COORDINATES. A rect says where an element is; it does not say what
    # a finger at that point reaches. Run 52065744212 measured [data-wsnew="file"] at 359,396, tapped it, and the naming row
    # never appeared - and the screen afterwards had a file open, so the tap did something, just not that. elementFromPoint
    # is the page's own answer to "what is here", and it costs nothing: it is the same eval.
    # A HIT IS THE TARGET OR ANY DESCENDANT OF IT. The files toggle is a <button data-wsfiles="1"> whose content is an inline
    # <svg>, so elementFromPoint answers "svg" at the button's centre - and the svg is a child of the element that owns the
    # click handler, so a thumb there fires the button. Comparing the hit's NAME with the selector's name refused that, which
    # is a check stricter than reality; the containment is the fact, the name is only how the sentence reads.
    print("%s %s %d,%d" % ("OK" if v.get("hitOk") else "OBSTRUCT", v.get("hit") or "nothing", v["x"], v["y"]))
PY
)
  if [ -z "$_txy" ]; then
    unreached "$_tbeh" "$_tid"
    echo "COULD-NOT-RUN: $_tid is not on the screen, so $_tbeh was not attempted. The page answered: $(tr '\n' ' ' < "out/ctrl-$_tslug.raw" | head -c 200)" | tee -a out/3-controls.txt
    return 1
  fi
  # EVERY TAP SAYS WHAT IT ASKED FOR AND WHAT THE PAGE SAYS IS THERE. A match still prints the element it found, so a log
  # reads as "I asked for X, the page says X is here, I pressed it" - and a mismatch refuses by name instead of tapping
  # somewhere the gate never looked at.
  _tstate=${_txy%% *}
  _trest=${_txy#* }
  _tfound=${_trest%% *}
  _tpt=${_trest##* }
  # THE STATE DECIDES, AND IT IS CONTAINMENT: OK means the element at the point is the target or inside it (a descendant
  # that is what is painted there, like the button's own icon), and only OBSTRUCT - an element that is neither - refuses.
  # The caveat that keeps this from always passing: containment is on the TARGET'S subtree, not on the document, so a fixed
  # band, a modal backdrop or another card's shadow over the point is not a descendant and still refuses.
  case "$_tstate" in
    OK) ;;
    *)
      # A REFUSAL IS NOT THE END OF THE QUESTION, IT IS THE START OF IT. A person's thumb lands on that same point, so before
      # this behaviour is marked unmeasured the page is asked what is actually there - the matched element, the hit element and
      # the hit's ancestry - and then the point is tapped the way a person taps it, once, and the page is read again. That
      # separates "an svg inside the button, and a human tap bubbles" from "something is lying over the button".
      python3 tools/android/page-eval.py --json \
        --expr "(function(){var e=$_tfind;if(!e)return null;var b=e.getBoundingClientRect();var cx=(b.left+b.right)/2,cy=(b.top+b.bottom)/2;var h=document.elementFromPoint(cx,cy);var chain=[];var n=h;for(var i=0;i<4&&n;i++){var t=(n.tagName||'').toLowerCase();if(n.id)t+='#'+n.id;var c=(n.getAttribute&&n.getAttribute('class'))||'';if(c)t+='.'+String(c).split(/\\s+/)[0];chain.push(t);n=n.parentElement;}var self=(e.tagName||'').toLowerCase();if(e.id)self+='#'+e.id;return {self:self,hit:chain[0]||null,chain:chain,contains:!!(h&&e.contains(h)),hitContainsSelf:!!(h&&h.contains(e))};})()" \
        > "out/ctrl-$_tslug.overlap" 2>&1 || true
      _tov=$(python3 - "$_tslug" <<'PY'
import json, sys
raw = open("out/ctrl-%s.overlap" % sys.argv[1], encoding="utf-8", errors="replace").read()
o = None
for line in reversed(raw.splitlines()):
    line = line.strip()
    if not line.startswith("{"):
        continue
    try:
        o = json.loads(line); break
    except Exception:
        continue
v = (o or {}).get("value") or {}
print("%s | hit %s | chain %s | target-contains-hit=%s hit-contains-target=%s"
      % (v.get("self") or "?", v.get("hit") or "?", " > ".join(v.get("chain") or []),
         v.get("contains"), v.get("hitContainsSelf")))
PY
)
      echo "overlap at $_tpt: $_tov" | tee -a out/3-controls.txt
      # THE TAP A PERSON MAKES, ONCE, AT THE SAME POINT - and then the page is read again. Whatever this leaves is what a thumb
      # would leave; the behaviour below is still unmeasured, but the product question is answered by this line.
      tap "$_tpt" 3
      shot "ctrl-$_tslug.aftertap"
      # THREE CONTROLS THAT ALL ANSWERED null LEAVE THREE IDENTICAL FILES. Run 52074724905's micBtn, startShare and
      # camCancel raws were byte-identical - same ws line, same {"value": null} - and that is the answer, not a
      # collapsed transfer: the page was asked three different questions and gave the same "nothing here" to each.
      # THE COMMENT GOES ABOVE THE COMMAND, NOT INSIDE IT. These three lines used to sit between the python3 line and
      # its --expr, and a line ending in a backslash continued into a comment: bash ends the comment at the newline, so
      # the command kept only "python3 tools/android/page-eval.py --json", the --expr below it ran as a command of its
      # own, and "|| true" swallowed the failure. Nothing was written and nothing said so - which is how three after-tap
      # files came back as three identical nulls that were really no file at all.
      python3 tools/android/page-eval.py --json \
        --expr "(function(){var b=document.querySelector('$_tprobe');var e=$_tfind;var r=e?e.getBoundingClientRect():null;return {probe_present:!!b,probe_tag: b? b.tagName.toLowerCase() : null,target_w: r?Math.round(r.width):null,target_h: r?Math.round(r.height):null};})()" \
        > "out/ctrl-$_tslug.aftertap" 2>&1 || true
      _tat=$(python3 - "$_tslug" "$_tprobe" <<'PY'
import json, sys
raw = open("out/ctrl-%s.aftertap" % sys.argv[1], encoding="utf-8", errors="replace").read()
o = None
for line in reversed(raw.splitlines()):
    line = line.strip()
    if not line.startswith("{"):
        continue
    try:
        o = json.loads(line); break
    except Exception:
        continue
v = (o or {}).get("value") or {}
# THE LABEL IS THE SELECTOR. This line used to read "naming row present after a human tap: yes" while the probe
# asked for [data-wsnew] - the new-file BUTTON - so "yes" meant "the files column opened", which is what a raw tap
# on the files toggle does. That line was read as a product fact about the naming row. A name that describes what
# the step hoped to prove drifts from what it measured; a name built from the selector cannot.
print("'%s' present after the tap: %s; target rect now %sx%s"
      % (sys.argv[2], "yes" if v.get("probe_present") else "no", v.get("target_w"), v.get("target_h")))
PY
)
      echo "after a raw tap at $_tpt: $_tat" | tee -a out/3-controls.txt
      unreached "$_tbeh" "$_tid"
      echo "COULD-NOT-RUN: I asked for '$_tid', and the element at $_tpt (the point its own rect names) is '$_tfound', so $_tbeh was not tapped - a tap there would have hit something else. What is there and what a person's tap left is in the two lines above." | tee -a out/3-controls.txt
      return 1 ;;
  esac
  echo "$_tbeh: $_tid is at $_tpt by the page's own rect, and the page says '$_tfound' is at that point (out/ctrl-$_tslug.raw)" | tee -a out/3-controls.txt
  # A TAP THE GATE MADE IS A TAP THE GATE MUST SHOW. Run 52074724905 measured [data-wsnew="file"] at 359,396, the page said
  # the button itself was at that point, the run's own frame agreed with both - and then the next control was "not on the
  # screen" with no frame in between, so "the product ignored the tap" and "the tap opened something else" were
  # indistinguishable and the verdict had to say unmeasured. The frame after the tap is the difference between a finding and
  # an inference: it is taken here, on every control that was tapped, and its path is written down so a reader knows where
  # to look. A gate that cannot show what its own tap did has not measured the product, it has measured itself.
  # AND A FRAME AFTER A TAP IS ONLY EVIDENCE IF IT WAS TAKEN AFTER THE TAP. A screenshot step that silently re-serves the
  # previous frame looks exactly like a product that ignored the tap, which is the same answer with the opposite meaning. So
  # the frame before the tap is kept as well, and the one control whose tap is known to change the screen - the files toggle,
  # which opens the column - must come back changed. If it does not, the frames are not fresh and the summary says so instead
  # of reporting verdicts built on a stale picture.
  # THE PAGE SAYS THE ELEMENT IS THERE; THE DEVICE HAS TO SAY THE APP IS IN FRONT. Run 52081643432: the MediaProjection
  # consent dialog was never dismissed, and while it covered the room the page still answered that #micBtn was at
  # 362,843 - elementFromPoint cannot see a native window - so the gate tapped the dialog's backdrop twice and the
  # microphone was filed as "the mic never reported on and off" under the product's name. The focused window is read
  # before every tap, and a window that is not the app refuses by name instead of tapping into it.
  _tfocus=$(adb shell dumpsys window 2>/dev/null | grep -m1 'mCurrentFocus' | grep -o 'u0 [^}]*' | sed 's/^u0 //')
  case "${_tfocus:-}" in
    ""|*alhayat*) : ;;
    *) unreached "$_tbeh" "$_tid, which the page puts at $_tpt, but the app is not in front: the focused window is $_tfocus"
       echo "COULD-NOT-RUN: $_tid is at $_tpt by the page's own rect, but the window with focus is $_tfocus, so $_tbeh was not tapped - a tap there would have gone to that window, and the page cannot see it." | tee -a out/3-controls.txt
       return 1 ;;
  esac
  shot "ctrl-$_tslug.before"
  tap "$_tpt" "$_thold"
  shot "ctrl-$_tslug.tap"
  _tdiff=$(sh tools/android/frames-differ.sh "out/ctrl-$_tslug.before.png" "out/ctrl-$_tslug.tap.png" 2>&1) || _tdiff="COULD-NOT-RUN: the two frames were not compared ($_tdiff)"
  echo "  frames around the tap: out/ctrl-$_tslug.before.png -> out/ctrl-$_tslug.tap.png: $_tdiff" | tee -a out/3-controls.txt
  case "$_tslug" in
    _data_wsfiles__1__)
      if [ "$_tdiff" != "changed" ]; then
        STALE_FRAMES=$((STALE_FRAMES + 1))
        echo "NOT FRESH: the files toggle was tapped and the frame after it is $_tdiff from the frame before it, and that tap opens the column - so the frames this run kept are not pictures of the screen after the tap, and no verdict here can be read as a picture of what the product did. This is the gate, not the product." | tee -a out/3-controls.txt
      fi ;;
  esac
}

# ---------------------------------------------------------------- behaviour 1 and 2: a file, a folder
# THE CODE SCREEN IS ENTERED BY THE ROUTE, NOT BY A TAP ON A BAR THAT MAY NOT BE DRAWN. Main's ruling, 27 Dec 04:51:
# with the bar not answering, every tap below landed on the room, where none of these controls exists - six
# consequences of one missing navigation. THE TAP THAT USED TO STAND HERE IS GONE (main's ruling, 27 Dec 06:51):
# tap "472,1506" 6 aimed at the system navigation bar - the pill's bottom edge is at 1480 and the system bar starts at
# 1472, and x=472 sits between home at 360 and recents at 540 - so it either did nothing or opened the overview and took
# the app out of the foreground, after which the route would be set on a WebView that is no longer resumed. Everything it
# was meant to tell us is said better by the page's own nav state and the ink band on the bar's own rows. A step whose
# information is available elsewhere and whose only remaining power is to break the run is not an informational line.
ensure_app
# page-eval asks the page itself, through the socket the harness build type opens (build.gradle: HARNESS=true; the
# shipped release carries no webdebug extra at all). If the socket is not there the refusal below is COULD-NOT-RUN,
# and it names the socket rather than the app.
adb forward tcp:9222 localabstract:webview_devtools_remote_$(adb shell pidof -s com.alhayat.room | tr -d '\r') >/dev/null 2>&1 || true
python3 tools/android/page-eval.py --hash code --json --settle 3 > out/2z-route-code.json 2>out/2z-route-code.err || true
CODE_HASH=$(python3 - <<'PY'
import json
try:
    o = json.load(open("out/2z-route-code.json"))
except Exception:
    print(""); raise SystemExit
v = o.get("value") or {}
p = v.get("page") or {}
print(p.get("hash") or "")
PY
)
case "$CODE_HASH" in
  */code|*/code/*) echo "the page says its route is '$CODE_HASH': the code screen is the screen the six are tapped on" | tee out/2z-route-code.txt ;;
  *) echo "COULD-NOT-RUN: the page never moved to the code route - it read back '${CODE_HASH:-nothing}', and page-eval's own answer is out/2z-route-code.json ($(head -c 200 out/2z-route-code.err 2>/dev/null | tr '\n' ' ')). The six behaviours below were never attempted; this is the harness, not six product defects." | tee out/2z-route-code.txt
     exit 3 ;;
esac
ensure_app
# THE FILES COLUMN AND THE TWO CREATE CONTROLS ARE TAPPED WHERE THE PAGE SAYS THEY ARE. None of the four has an id -
# [data-wsfiles="1"] opens the column, [data-wsnew="file"] and [data-wsnew="dir"] open the naming row, [data-wsnewok="1"]
# confirms it, and #wsNewName is the one that does have an id - which is why these two behaviours were still driven by a
# word-tap through the accessibility tree. Each is measured from its own rect at the moment it is tapped, and the naming
# row only exists after the tap before it, so they are sequential on purpose.
# WHAT THE WORKSPACE HOLDS, READ FROM THE PAGE ITSELF, BEFORE AND AFTER THE TWO CREATES.
# Behaviours 1 and 2 have no line in logcat to assert on - the page writes AlHayatCam, AlHayatMic and AlHayatContent and
# nothing for a file - so the gate used to refuse them by name and every run ended red with two unmeasured behaviours.
# The workspace list is drawn by the page from its own model and every row carries its path: a file is
# data-wsopen="<path>" and a folder is data-wsdir="<path>" (workspace.js:329 and 334). That list is a stronger fact than
# a log line, because it is the app's own model saying the file exists, and it is read through the same socket the entry
# uses. A read that fails is a REASON line, never an empty list, so "no files" cannot be mistaken for "could not look".
ws_list() {  # the workspace list the page draws, one path per line, or "REASON <why>"
  python3 tools/android/page-eval.py --json \
    --expr '(function(){return Array.from(document.querySelectorAll("[data-wsopen],[data-wsdir]")).map(function(e){return e.getAttribute("data-wsopen")||e.getAttribute("data-wsdir");});})()' \
    > out/7-workspace-list.raw 2>&1 || true
  python3 - <<'WL7Q'
import json
raw = open("out/7-workspace-list.raw", encoding="utf-8", errors="replace").read()
o = None
for line in reversed(raw.splitlines()):
    line = line.strip()
    if not line.startswith("{"):
        continue
    try:
        o = json.loads(line); break
    except Exception:
        continue
if o is None:
    print("REASON " + (" ".join(raw.split())[:300] or "page-eval printed nothing"))
elif not o.get("ok", False):
    print("REASON " + str(o.get("could_not_run") or "the page refused"))
else:
    v = o.get("value")
    if isinstance(v, list):
        for p in v:
            print(str(p))
    else:
        print("REASON the answer was not a list: " + repr(v)[:200])
WL7Q
}
WS_BEFORE="$(ws_list)"
tap_id '[data-wsfiles="1"]' files 3 || true
shot 3-code-files
tap_id '[data-wsnew="file"]' file 2 || true
tap_id '#wsNewName' file 1 || true
type_into_field "share-notes.txt" "the new file's name" || unreached "a file's name" '#wsNewName'
sleep 1
tap_id '[data-wsnewok="1"]' file 3 || true
sleep 3
ensure_app
shot 4-file-created
tap_id '[data-wsnew="dir"]' folder 2 || true
tap_id '#wsNewName' folder 1 || true
type_into_field "notes" "the new folder's name" || unreached "a folder's name" '#wsNewName'
sleep 1
tap_id '[data-wsnewok="1"]' folder 3 || true
sleep 3
ensure_app
shot 5-folder-created
WS_AFTER="$(ws_list)"
{ echo "--- the workspace list the page draws, before and after the two creates ---"
  echo "before:"; printf '%s\n' "${WS_BEFORE:-REASON nothing was read}"
  echo "after:";  printf '%s\n' "${WS_AFTER:-REASON nothing was read}"
} | tee out/7-workspace-list.txt
# WHAT IT LEFT BEHIND, AND WHERE IT IS. The code section's workspace is the page's own localStorage, so
# there is no file on disk to stat and this says exactly that rather than implying a look it could not
# take. A release build is not debuggable either, so /data/data is not readable at all - which is not the
# same finding and is not reported as one.
{ echo "the code section's workspace is the page's localStorage: there is no file on disk for a created"
  echo "file or folder to be measured against. The evidence for these two is the frame and the workspace"
  echo "list the page itself draws, not a byte count."
} | tee out/6-where-the-workspace-lives.txt
left_after code-section


# ---------------------------------------------------------------- behaviours 3 and 4: camera preview, a photo
# THE ROOM IS ENTERED BY THE ROUTE, NOT BY A TAP ON THE BAR. This stood as tap "648,1506" 4, and it is the same band as
# the tap above: y=1506 is inside the system navigation bar's rows, so it either does nothing or opens the overview and
# leaves the app out of the foreground - and behaviours 3 and 4 would then be measured on a WebView that is not resumed.
# The page's own router is the mechanism (location.hash, default "room"), the same one that took us to the code screen,
# and the read-back REFUSES rather than proceeding: if the page does not report the room, the next two behaviours are not
# attempted and the run says so.
# THE PICTURE CARD IS ON THE SETTINGS SCREEN, NOT THE ROOM. #picCamera lives inside picCard() (app.js:855-870), and
# picCard() is only called from the settings screen (app.js:1964) - run 52062034288 went to '#/room', the page confirmed
# it, and #picCamera was still not on the screen, which is what named the mistake. The route is read back and the run
# refuses rather than tapping a screen that does not carry the control.
python3 tools/android/page-eval.py --hash settings --json --settle 3 > out/2y-route-settings.json 2>out/2y-route-settings.err || true
ROOM_HASH=$(python3 - <<'PY'
import json
try:
    o = json.load(open("out/2y-route-settings.json"))
except Exception:
    print(""); raise SystemExit
v = o.get("value") or {}
p = v.get("page") or {}
print(p.get("hash") or "")
PY
)
case "$ROOM_HASH" in
  */settings|*/settings/*) echo "the page says its route is '${ROOM_HASH}': on the settings screen, where the picture card is" | tee out/2y-route-settings.txt ;;
  *) echo "COULD-NOT-RUN: the page did not report the settings route after the code section - it read back '${ROOM_HASH:-nothing}', and page-eval's own answer is out/2y-route-settings.json ($(head -c 200 out/2y-route-settings.err 2>/dev/null | tr '\n' ' ')). Behaviours 3 and 4 were never attempted; this is the harness, not the product." | tee out/2y-route-settings.txt
     exit 3 ;;
esac
ensure_app
# THE SETTINGS SCREEN CARRIES NO ROOM CONTROL, so nothing of the room is tapped here. This used to put the picture
# card away and tap #micBtn before the camera, on a screen where picSkip (drawn by viewRoom) and #micBtn (drawn by
# viewRoom, app.js:1459) are not present - which marked the microphone unreached before behaviour 6 was reached.
ensure_app
shot 7-settings-before-camera
# THE CAMERA CARD IS TAPPED WHERE THE PAGE SAYS IT IS, like the rest. Run 52060031387 found #micBtn at 362,843 by the
# page's own rect - 156 device pixels from the table's 206,844, which is why the microphone never answered at the old
# number - and then reported the camera "fails" because this tap was still a coordinate that opened nothing. The control
# is #picCamera in the room's own card (app.js:867, wired to openCamera at :923).
tap_id picCamera camera 6 || true
ensure_app
shot 8-camera-preview
tap_id camShot photo 6 || true
ensure_app
shot 9-photo-taken
left_after photo
# THE PHOTO IS READ FROM THE APP'S OWN STORE, AT THE MOMENT OF THE SHOT. setPic (app.js:747-753) draws the frame to a
# 144px square JPEG (shrinkToSquare, :756-764, toDataURL("image/jpeg")) and writes the data URL to localStorage
# 'ah.pic', then posts it to the room. Nothing in this app or its wrapper writes /sdcard/DCIM, so the verdict's
# "no new .jpg in DCIM" could never pass on a photo that worked - the same shape as the folder: an assertion on
# something the product does not write. avatarHTML (:2318-2324) draws state.pic into #picCard, so the store and the
# card are both read here, on the route the camera was opened from, before anything else is tapped.
python3 tools/android/page-eval.py --json \
  --expr "(function(){var v=null;try{v=JSON.parse(localStorage.getItem('ah.pic'));}catch(e){}if(typeof v!=='string'||v.indexOf('data:image/jpeg')!==0)return null;var i=document.querySelector('#picCard img');var b=null;if(i){var r=i.getBoundingClientRect();b={w:Math.round(r.width),h:Math.round(r.height)};}return {len:v.length,card:b};})()" \
  > out/photo-pic.raw 2>&1 || true
# THE SHEET CLOSES ITSELF ON A SHOT THAT WORKED, SO #camCancel IS GONE BY DESIGN ONE TAP LATER. shootPhoto
# (app.js:805-810) takes the frame, calls setPic, then closeCamera() -> state.cam = null -> render(), which destroys the
# sheet that carried camShot and camCancel. Tapping the cancel under the behaviour's own name therefore marked photo
# unreached on every build that took a picture - the control the gate demanded is the one success removes - and the
# verdict could never read anything but could-not-run. It is a cleanup for a sheet left open, so it is recorded under
# its own name and cannot touch the photo verdict.
tap_id camCancel photo-cleanup 3 || true
ensure_app
shot 10-after-photo

# THE RECORDING MEETS A CONSENT DIALOG ANDROID SHOWS EVERY SESSION. It comes from com.android.systemui, so no pm grant and
# no appop pre-answers it, and perm-dialog.py cannot see it either - its PACKAGE is com.android.permissioncontroller. So:
# press the dialog's own android:id/button1, then CONFIRM the dialog is gone. When it is not, the recording never started,
# and a recording that never started is COULD-NOT-RUN for that behaviour, not a product failure.
consent_media_projection() {
  sleep 3
  adb shell uiautomator dump /sdcard/consent.xml >/dev/null 2>&1 || true
  adb pull /sdcard/consent.xml out/5-consent.xml >/dev/null 2>&1 || true
  # THE DIALOG IS NOT A PERMISSION DIALOG, AND perm-dialog.py WILL NOT PRESS IT. Measured on run 52081643432, whose own
  # dump is in its artifact: the MediaProjection consent is a com.android.systemui AlertDialog titled through
  # android:id/alertTitle, with android:id/button3 "CANCEL" and android:id/button1 "START NOW". perm-dialog.py looks for
  # permission_message, found no title, and exited 1 WITHOUT PRESSING ANYTHING; the caller's "|| true" swallowed that,
  # the dialog stayed up for the rest of the run, and stopShare and both mic taps landed on its backdrop - which is how
  # a recording came back unmeasured and a microphone came back "the mic never reported on and off", both with the
  # product's name on the reason. So the press is by the ids the dump actually carries, it says which node it pressed,
  # and it verifies by the window the device says has focus rather than by a dump that costs eleven seconds.
  # >>> consent-press: extracted by tools/android/six-behaviours-selftest.sh between these two markers, so the press
  # can be run against a planted dump with no device.
  python3 - <<'PY' | tee out/5-consent.txt
import re, subprocess, sys, time
xml = open("out/5-consent.xml", encoding="utf-8", errors="replace").read()
nodes = []
for m in re.finditer(r"<node\b[^>]*>", xml):
    tag = m.group(0)
    def a(n, tag=tag):
        mm = re.search(r'\b%s="([^"]*)"' % n, tag)
        return mm.group(1) if mm else ""
    nodes.append({"pkg": a("package"), "id": a("resource-id"), "text": a("text"), "bounds": a("bounds")})
if not any(n["pkg"] == "com.android.systemui" for n in nodes):
    print("no com.android.systemui dialog was on the screen after the share control")
    raise SystemExit(0)
title = next((n["text"] for n in nodes if n["id"].endswith("/alertTitle")), "")
if not (("record" in title.lower()) or ("casting" in title.lower()) or ("تسجيل" in title)):
    print("COULD-NOT-RUN: a com.android.systemui window is on the screen but it is not the recording consent dialog (title %r), so nothing was pressed and the recording was not measured" % title)
    raise SystemExit(1)
btn = next((n for n in nodes if n["id"] == "android:id/button1" and n["pkg"] == "com.android.systemui"), None)
if btn is None:
    btn = next((n for n in nodes if n["pkg"] == "com.android.systemui" and n["text"].strip().upper() in ("START NOW", "ابدأ الآن")), None)
if btn is None:
    ids = ", ".join(sorted({n["id"] for n in nodes if n["pkg"] == "com.android.systemui" and n["id"]}))
    print("COULD-NOT-RUN: the consent dialog %r carries no start button; the ids it does carry are %s" % (title, ids))
    raise SystemExit(1)
m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", btn["bounds"])
if not m:
    print("COULD-NOT-RUN: %s has no readable bounds (%r)" % (btn["id"] or btn["text"], btn["bounds"]))
    raise SystemExit(1)
x1, y1, x2, y2 = (int(v) for v in m.groups())
x, y = (x1 + x2) // 2, (y1 + y2) // 2
r = subprocess.run(["adb", "shell", "input", "tap", str(x), str(y)], capture_output=True, text=True)
if r.returncode != 0:
    print("COULD-NOT-RUN: the tap at %d,%d on %s was refused (%s)" % (x, y, btn["id"] or btn["text"], r.stderr.strip()))
    raise SystemExit(1)
print("pressed %s (%r) at %d,%d on the dialog %r" % (btn["id"] or btn["text"], btn["text"], x, y, title))
def focus():
    d = subprocess.run(["adb", "shell", "dumpsys", "window"], capture_output=True, text=True).stdout
    mm = re.search(r"mCurrentFocus=Window\{[^}]*?\su0\s+([^\s}]+)", d)
    return mm.group(1) if mm else None
for _ in range(20):
    f = focus()
    if f and not f.startswith("com.android.systemui"):
        print("the dialog is gone: focus is %s" % f)
        raise SystemExit(0)
    time.sleep(0.3)
print("COULD-NOT-RUN: the consent dialog did not go away after its own button was pressed - focus is %s" % (focus() or "unreadable"))
raise SystemExit(1)
PY
  # <<< consent-press
  # THE PRESS'S OWN EXIT CODE, THROUGH THE TEE. A pipeline answers with its last command, and tee always succeeds -
  # which is how a refusal becomes a quiet success. PIPESTATUS is the press's own answer.
  if [ "${PIPESTATUS[0]:-1}" -ne 0 ]; then return 1; fi
  return 0
}

# ---------------------------------------------------------------- back to the room, where behaviours 5 and 6 live
# THE ROOM'S CONTROLS ARE NOT ON THE SETTINGS SCREEN. #startShare and #micBtn are drawn by viewRoom (app.js:1457-1459)
# and by nothing else. The gate hashed to settings for behaviours 3 and 4 and never came back, so it then tapped
# #startShare and #micBtn on a screen that carries neither, and both behaviours were filed as unreached with the
# product's name on it. That is the harness, not the product, and it is the same shape as the folder verdict: a
# reading taken from a screen the step was not on. The route is set and read back first, and a route that does not
# come back refuses by name instead of tapping.
python3 tools/android/page-eval.py --hash room --json --settle 3 > out/2x-route-room.json 2>out/2x-route-room.err || true
ROOM_BACK=$(python3 - <<'PY'
import json
try:
    o = json.load(open("out/2x-route-room.json"))
except Exception:
    print(""); raise SystemExit
v = o.get("value") or {}
p = v.get("page") or {}
print(p.get("hash") or "")
PY
)
case "$ROOM_BACK" in
  */room|*/room/*) echo "the page says its route is '${ROOM_BACK}': back in the room, where the share and mic controls are" | tee out/2x-route-room.txt ;;
  *) echo "COULD-NOT-RUN: the page did not report the room route before behaviours 5 and 6 - it read back '${ROOM_BACK:-nothing}', and page-eval's own answer is out/2x-route-room.json ($(head -c 200 out/2x-route-room.err 2>/dev/null | tr '\n' ' ')). This is the harness, not the product." | tee out/2x-route-room.txt
     unreached recording "the room screen was never reached, so the share control was never on the screen"
     unreached microphone "the room screen was never reached, so the mic control was never on the screen" ;;
esac
ensure_app
# ON A FIRST RUN THE ROOM DRAWS THE PICTURE CARD ABOVE THE SHARE BOX and pushes it down, so it is put away here, in the
# room, which is the only screen that draws it (picAskCard, app.js:894, called from viewRoom). «بعدين» is called by its
# id and its absence is normal: picSkip is drawn only while state.picAsk is true, which is the app's first run on a
# device. Tapping a coordinate for it was tapping the card whether or not it was drawn.
tap_id_optional picSkip 3
ensure_app
shot 7-room-before-share

# ---------------------------------------------------------------- behaviour 5: a screen recording with a byte count
# THE SHARE CONTROL BY ITS ID, NOT BY ITS WORD: startShare (app.js:1458) changes its label to «سجّل الشاشة» when the build
# carries a recorder, which is why a tap aimed by its word could never be safe.
tap_id startShare recording 6 || true
ensure_app
if ! consent_media_projection; then
  unreached recording "the recording consent dialog did not go away after its own button was pressed"
fi
shot 11-recording
sleep 4
# THE STOP IS stopShare, NOT camVid. camVid (app.js:850) is the camera sheet's preview <video autoplay playsinline muted>
# - it has no handler and it is gone once the sheet closes, so the old tap could never stop anything: the recording ran to
# the end of the run or never started. stopShare (app.js:1457) is the same button while state.room.rec is true.
tap_id stopShare recording 8 || true
ensure_app
shot 12-recording-stopped
left_after recording

# ---------------------------------------------------------------- behaviour 6: audio with a byte count
tap_id micBtn microphone 6 || true
ensure_app
shot 13-mic
sleep 4
tap_id micBtn microphone 8 || true
ensure_app
shot 14-mic-stopped
left_after audio

# ---------------------------------------------------------------- SIX ASSERTIONS, NOT SIX PICTURES
# A green run has to mean something without a person reading it. Each behaviour is one fact about what the
# phone holds after its tap: a line the app wrote to logcat, or a file that was not in the before list.
# FAIL exits the step non-zero. COULD-NOT-RUN does not fail the run, because a fact that could not be read
# is not a failure - it is a measurement that did not happen, and the line says which one and why.
timeout 60 adb logcat -d > out/logcat.txt || true
{ echo "--- the app's own lines about what it wrote ---"
  grep -E "$MARKER_RE" out/logcat.txt | tail -60 || echo "none"
} | tee out/15-app-lines.txt
FILES_AFTER="$(adb shell 'for d in /sdcard/Movies/Al-Hayat /sdcard/DCIM/Camera; do for f in "$d"/*; do [ -e "$f" ] && echo "$f"; done; done 2>/dev/null' | tr -d '\r')"
echo "$FILES_AFTER" | tee out/16-files-after.txt
NEW_FILES="$(comm -13 <(echo "$FILES_BEFORE" | sort) <(echo "$FILES_AFTER" | sort) | sed '/^$/d')"
FAILED=0
COULD_NOT_RUN=0
: > out/17-verdicts.txt
verdict() {  # verdict <behaviour> <works|fails|could-not-run> <detail>
  echo "VERDICT $1: $2 - $3" | tee -a out/17-verdicts.txt
  if [ "$2" = "fails" ]; then FAILED=$((FAILED + 1)); fi
  # A COULD-NOT-RUN IS COUNTED, NOT SWALLOWED. This function used to count only "fails", and the line below
  # it still says "6 of 6 without a failure" - so a run where logcat carried none of the app's lines, and all
  # six behaviours were therefore never asserted, printed a full set and exited 0. That is the shape this
  # repository kills everywhere else: a check that could not look must not borrow the words of a pass. It is
  # counted here and the tail exits 3 when any behaviour was unmeasured, so a reader can tell "six worked"
  # from "six were not looked at".
  if [ "$2" = "could-not-run" ]; then COULD_NOT_RUN=$((COULD_NOT_RUN + 1)); fi
  return 0
}
# EVERY MARKER THIS GATE GREPS MUST EXIST IN THE PRODUCT. The list used to be five families; alhayat-room/app/app.js
# writes three - AlHayatCam, AlHayatContent, AlHayatMic - and AlHayatWs, AlHayatShare and AlHayatRecord exist nowhere in
# the product at all. A gate that names markers nothing writes can never assert those behaviours on any build, and it
# reports "none of the page's own lines reached logcat" while the page is fine. The selftest now asserts, mechanically,
# that every marker named here appears in the page's own source, and a behaviour with no marker is refused by name.
MARKERS="AlHayatCam: AlHayatMic: AlHayatContent:"
MARKER_RE="AlHayat(Cam|Mic|Content)[: ]"
if ! grep -qE "$MARKER_RE" out/logcat.txt; then
  # THE GUARD READS THE APP'S OWN TAGS, NOT THE WORD "AlHayat". It used to grep the substring "AlHayat", which is in the
  # process name (com.alhayat.room), the activity label (AlHayatRoom) and the shell's own lines (AlHayatInsets,
  # AlHayatUpdate) - so the guard passed on a capture that carried none of the page's lines, and the six went on to be
  # judged as product failures. A guard whose failing side has never been seen to fail is not a guard; the selftest
  # plants this case.
  for b in file folder camera photo recording microphone; do
    verdict "$b" "could-not-run" "none of the page's own lines ($MARKERS) reached logcat on this build, so nothing could be asserted"
  done
else
  unmeasured() {  # unmeasured <behaviour> <detail>; true when its control was never on the screen
    case " $UNREACHED " in
      *" $1 "*)
        _uwhy=""
        case "${UNREACHED_WHY:-}" in
          *"$1|"*) _uwhy=$(printf '%s' "${UNREACHED_WHY:-}" | tr ';' '\n' | grep -m1 "^$1|" | cut -d'|' -f2-) ;;
        esac
        if [ -n "$_uwhy" ]; then
          verdict "$1" "could-not-run" "$_uwhy was not on the screen, so $1 was not attempted and nothing about it was measured"
        else
          verdict "$1" "could-not-run" "$2"
        fi
        return 0 ;;
    esac
    return 1
  }
  # THESE TWO HAVE NO MARKER IN THE PRODUCT, AND THAT IS SAID RATHER THAN JUDGED. The gate used to read AlHayatWs: file
  # created / folder created, and the page writes no such line - so on every build these two fell to "fails", which is a
  # product verdict drawn from a marker nothing writes. They are refused by name until the page writes one or the gate
  # reads the workspace list the page draws (out/6-where-the-workspace-lives.txt already says where that list lives).
  # BEHAVIOURS 1 AND 2 ARE ASSERTED ON THE LIST THE PAGE DRAWS. They have no logcat line to read, and refusing them by
  # name made every run red with two unmeasured behaviours; the list is the app's own model and it carries the paths.
  ws_verdict() {  # ws_verdict <behaviour> <name that was typed>
    _wb="$1"; _wn="$2"
    # A BEHAVIOUR THAT WAS NEVER TAPPED CANNOT HAVE FAILED. Run 52071737083: the files toggle was refused by the new
    # elementFromPoint check (the point its own rect names carries an svg that is not inside it), so nothing was tapped and
    # nothing was typed - and this function still read the unchanged list and said "file: fails", which is the exact
    # conflation the whole gate exists to refuse. The unreached list is consulted first, and its reason wins.
    if unmeasured "$_wb" "the control this behaviour needs was never on the screen, so nothing was tapped and nothing about it was measured"; then return 0; fi
    case "${WS_AFTER:-REASON no read}" in
      REASON*) verdict "$_wb" "could-not-run" "the workspace list could not be read from the page after the create (${WS_AFTER#REASON }), so whether $_wn exists was not measured"; return 0 ;;
    esac
    case "${WS_BEFORE:-REASON no read}" in
      REASON*) verdict "$_wb" "could-not-run" "the workspace list could not be read before the create (${WS_BEFORE#REASON }), so what the create added was not measured"; return 0 ;;
    esac
    # A FOLDER'S PATH ENDS IN A SLASH AND THE NAME HE TYPED DOES NOT. Measured in a browser on this page on 2026-12-27,
    # driving the real controls: pressing the new-folder control with "notes" typed makes the list read
    # ["notes/","main.js","notes.txt"] and stores the node as {p:"notes/",d:1} - addDir writes the slash, and buildTree
    # builds a dir's path as parts.join("/") + "/". The create and the list agree with each other; this grep compared a
    # name with a path, and so the one behaviour that worked was reported as a failure on every run that created a
    # folder. Both sides are compared with the trailing slash removed, and the fixed-line grep stays: "notes" still
    # does not match "notes2" or a substring of a longer path.
    _wn="${_wn%/}"
    _after_paths="$(printf '%s\n' "$WS_AFTER" | sed 's#/*$##')"
    _before_paths="$(printf '%s\n' "$WS_BEFORE" | sed 's#/*$##')"
    if printf '%s\n' "$_after_paths" | grep -Fxq -- "$_wn"; then
      if printf '%s\n' "$_before_paths" | grep -Fxq -- "$_wn"; then
        verdict "$_wb" "could-not-run" "$_wn was already in the workspace before this behaviour ran, so its creation is not what put it there"
      else
        verdict "$_wb" "works" "$_wn is in the workspace list the page draws (out/7-workspace-list.txt)"
      fi
    else
      verdict "$_wb" "fails" "$_wn is not in the workspace list after the create, read with a folder's trailing slash removed; the list the page draws is out/7-workspace-list.txt"
    fi
    return 0
  }
  ws_verdict file "share-notes.txt"
  ws_verdict folder "notes"
  # A CONTROL THAT WAS NEVER ON THE SCREEN IS NOT A PRODUCT FAILURE. Without this line the four measuring behaviours
  # judged "fails" whenever their marker was absent, which is the same reading for "the tap missed" and "the product did
  # not do it" - the exact conflation the door taught us to refuse.
  if unmeasured camera "the camera's open control was never on the screen, so no preview was asked for and nothing about the camera was measured"; then :
  elif grep -q "AlHayatCam: preview open tracks=" out/logcat.txt; then
    verdict camera "works" "$(grep -m1 -o 'AlHayatCam: preview open tracks=[0-9]*' out/logcat.txt)"
  else
    verdict camera "fails" "the camera never reported an open preview"
  fi
  # THE PHOTO IS JUDGED ON WHAT THE APP ITSELF KEEPS, read at the shot (out/photo-pic.raw). Three answers, and the
  # third is not a failure: the store holds no JPEG (a shot that did not happen), the store holds one and the card
  # draws it (a photo that worked), or the page did not answer at all (could-not-run, because an absent answer is a
  # fact about the instrument until the source says otherwise).
  # >>> photo-verdict: extracted by tools/android/six-behaviours-selftest.sh between these two markers, so the
  # judgment can be run with no device. Everything between them reads out/photo-pic.raw and nothing else.
  PHOTO="$(python3 - <<'PY'
import json
o = None
try:
    raw = open("out/photo-pic.raw", encoding="utf-8", errors="replace").read()
except OSError:
    raw = ""
for line in reversed(raw.splitlines()):
    line = line.strip()
    if not line.startswith("{"):
        continue
    try:
        o = json.loads(line); break
    except Exception:
        continue
# NO JSON AT ALL AND AN ANSWER OF null ARE DIFFERENT FACTS. The first is the instrument not answering (could-not-run);
# the second is the page saying its store holds no picture (a shutter that did nothing), and the third, ok=false, is
# the expression failing to run, which is the instrument again.
if o is None:
    print(""); raise SystemExit
if not o.get("ok"):
    print(""); raise SystemExit
v = o.get("value")
if v is None or not isinstance(v, dict):
    print("NULL"); raise SystemExit
b = v.get("card") or {}
print("%d %d %d" % (v.get("len") or 0, b.get("w") or 0, b.get("h") or 0))
PY
)"
  if unmeasured photo "the shutter was never on the screen, so no photo was asked for and nothing about the photo was measured"; then :
  elif [ "$PHOTO" = "NULL" ]; then
    verdict photo "fails" "the app's own store holds no JPEG after the shutter - the page answered that ah.pic is not a picture (out/photo-pic.raw)"
  elif [ -z "$PHOTO" ]; then
    verdict photo "could-not-run" "the page did not answer what it holds as the picture after the shutter (out/photo-pic.raw), so the shot was not measured"
  else
    set -- $PHOTO
    PLEN="${1:-0}"; PW="${2:-0}"; PH="${3:-0}"
    if [ "$PLEN" -gt 2000 ] && [ "$PW" -gt 0 ] && [ "$PH" -gt 0 ]; then
      verdict photo "works" "ah.pic holds a JPEG data URL of $PLEN characters and the picture card draws it at ${PW}x${PH} (out/photo-pic.raw)"
    elif [ "$PLEN" -gt 2000 ]; then
      verdict photo "could-not-run" "ah.pic holds a JPEG data URL of $PLEN characters, but the picture card was not drawn when the check ran, so the picture was not seen on the screen"
    else
      verdict photo "fails" "the app's own store holds a picture of only $PLEN characters, too small to be the 144px JPEG the shutter writes (out/photo-pic.raw)"
    fi
  fi
  # <<< photo-verdict
  REC="$(echo "$NEW_FILES" | grep -i '\.mp4$' | head -1)"
  if unmeasured recording "the recording control was never on the screen, so no recording was asked for and nothing about it was measured"; then :
  elif [ -z "$REC" ]; then
    verdict recording "fails" "no new .mp4 in /sdcard/Movies/Al-Hayat after the stop"
  else
    SZ="$(adb shell "stat -c %s '$REC' 2>/dev/null || echo 0" | tr -d '\r')"
    HEAD="$(adb shell "od -An -tx1 -N16 '$REC' 2>/dev/null" | tr -d ' \r\n')"
    case "$HEAD" in
      *66747970*) OK=1 ;;
      *) OK=0 ;;
    esac
    if [ "${SZ:-0}" -gt 10000 ] && [ "$OK" = "1" ]; then
      verdict recording "works" "$REC, $SZ bytes, ftyp present"
    else
      verdict recording "fails" "$REC is ${SZ:-0} bytes, header $HEAD"
    fi
  fi
  if unmeasured microphone "the mic control was never on the screen, so nothing was asked of the microphone and nothing about it was measured"; then :
  elif grep -q "AlHayatMic: on" out/logcat.txt && grep -q "AlHayatMic: off" out/logcat.txt; then
    verdict microphone "works" "AlHayatMic: on, then off"
  elif grep -q "AlHayatMic: fail" out/logcat.txt; then
    # THE APP'S OWN WORDS FOR THE REFUSAL, QUOTED. A refusal and a control that was never reached look the same in a
    # frame; they do not look the same in a line, and the line is the app's, not the gate's reading of it.
    verdict microphone "fails" "the app refused the microphone: $(grep -m1 -o 'AlHayatMic: fail[^\"]*' out/logcat.txt | head -c 200)"
  else
    verdict microphone "fails" "the mic never reported on and off, and the app wrote no refusal either"
  fi
fi
# THE COUNTS IN WORDS, AND FIRST IN THE STEP SUMMARY. A job that exits 3 because two behaviours were unmeasured looks in
# a run list exactly like a job that failed, so the red has to say which it is without anyone opening it: measured,
# failed and unmeasured, by number, in one sentence, at the top of the summary.
SUMMARY="six behaviours: $((6 - FAILED - COULD_NOT_RUN)) measured and working, $FAILED failed, $COULD_NOT_RUN unmeasured"
if [ "${STALE_FRAMES:-0}" -gt 0 ]; then
  SUMMARY="$SUMMARY; THE FRAMES ARE NOT FRESH ($STALE_FRAMES control(s) tapped without the screen changing), so no verdict above is a picture of what the product did"
fi
echo "VERDICTS: $SUMMARY" | tee -a out/17-verdicts.txt
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  _sm="${GITHUB_STEP_SUMMARY}.ah"
  { echo "**$SUMMARY**"; cat "$GITHUB_STEP_SUMMARY" 2>/dev/null; } > "$_sm" && mv "$_sm" "$GITHUB_STEP_SUMMARY" \
    || echo "note: the step summary could not be written, so the counts are only in out/17-verdicts.txt"
fi
ls -l out
[ "$FAILED" -eq 0 ] || { echo "FAIL: $FAILED of the six behaviours did not leave the fact they were supposed to leave"; exit 1; }
[ "$COULD_NOT_RUN" -eq 0 ] || {
  # A HARNESS FAULT, NAMED AS ONE. When a control was never on the screen the run is not six product defects and it is
  # not a pass either: nothing was measured, and the fault is in the screen the harness drove or in the harness itself.
  # The two sentences are kept apart so a reader cannot mistake one for the other.
  case "$UNREACHED" in
    *[!\ ]*) echo "HARNESS: $COULD_NOT_RUN of the six behaviours were never attempted on this build because the control they need was never on the screen (unreached:$UNREACHED). Nothing was measured; this is a fault in the harness or in the screen it drove, not six product defects." ;;
    *) echo "COULD-NOT-RUN: $COULD_NOT_RUN of the six behaviours were never asserted on this build, so this run measured $((6 - COULD_NOT_RUN)) of 6 and the rest are unknown - not a pass" ;;
  esac
  exit 3
}

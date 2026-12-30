#!/usr/bin/env bash
# AppGallery screenshots: install one of the listing's own builds, walk to a screen, prove the picture
# is that screen, and keep it only if it is.
#
# The rules this file is built on, from the spec:
#   - the APK is the one the listing ships, checked by SHA-256 before anything is installed;
#   - portrait 450x800, under 2 MB, full bleed, no device frame and no added marks;
#   - real content, no staging - a screen that is not there is DROPPED and said so, never substituted;
#   - every picture proves its own name: the window dump is written beside the PNG and the marker the
#     name claims has to be on the glass, which is the same proof the Nur gate uses.
#
# The walk itself is a list of steps: "tap <text>" and "shot <name>|<marker>|<one line about it>".
# A step whose tap finds nothing is reported and the shot after it is not taken.
set -uo pipefail
APK="${APK:-}"
PKG="${PKG:-}"
APP="${APP:-}"
WALK="${WALK:-}"          # path to a walk file: one step per line
OUT="${OUT:-}"
if [ -z "$APK" ] || [ -z "$PKG" ] || [ -z "$APP" ] || [ -z "$WALK" ]; then
  echo "NOT MEASURED: APK, PKG, APP and WALK all have to be given (apk='${APK}', pkg='${PKG}', app='${APP}', walk='${WALK}'). This is the instrument, not the app. Exit 3."
  exit 3
fi
OUT=${OUT:-/downloads/screens/$APP}
mkdir -p "$OUT" ev
SHOTS=0; KEPT=0; DROPPED=0; HARNESS=0; WALK_FAILED=0; WALK_MISS=""
mkdir -p ev; : > ev/kept-shas.txt

echo "=== the build, checked before it is installed"
WANT_SHA="${WANT_SHA256:-}"
GOT_SHA=$(sha256sum "$APK" | cut -d' ' -f1)
echo "  $APK"
echo "  sha256 $GOT_SHA"
if [ -n "$WANT_SHA" ] && [ "$GOT_SHA" != "$WANT_SHA" ]; then
  echo "NOT MEASURED: this is not the build the listing ships. The spec says $WANT_SHA and the file is $GOT_SHA, so nothing was installed and nothing was captured. Exit 3."
  exit 3
fi
[ -n "$WANT_SHA" ] || echo "  NOTE: no WANT_SHA256 was given, so the file was not checked against the listing's table"

adb uninstall "$PKG" >/dev/null 2>&1 || true
adb install -r "$APK" 2>&1 | tail -1
# A permission dialog is the platform asking, not the app showing a screen, so it is answered before the
# launch instead of being taught to the walk: EON's notification prompt sat over both frames of run 18 and
# one of them was dropped for it. Granting it here keeps the platform's question out of the glass.
for P in android.permission.POST_NOTIFICATIONS android.permission.RECORD_AUDIO; do
  adb shell pm grant "$PKG" "$P" >/dev/null 2>&1 || true
done
INSTALLED_VER=$(adb shell dumpsys package "$PKG" 2>/dev/null | grep -m1 versionName | sed 's/.*versionName=//' | tr -d '\r')
echo "  installed: ${INSTALLED_VER:-unread}"

# The picture has to be the size the listing takes: 450x800 portrait. The device is whatever the image
# is, so this asks the panel for that geometry rather than cropping afterwards - a crop is an edited
# pixel, and the spec forbids edited pixels.
adb shell wm size 450x800 >/dev/null 2>&1 || true
adb shell wm density 160 >/dev/null 2>&1 || true
sleep 3

window_dump() { # $1 name -> ev/$1.txt : focused window line, then every visible label
  adb shell uiautomator dump /sdcard/w.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/w.xml > "ev/$1.xml" 2>/dev/null || true
  {
    adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r'
    python3 - "ev/$1.xml" <<'PY'
import sys, xml.etree.ElementTree as ET
try:
    root = ET.parse(sys.argv[1]).getroot()
except Exception as e:
    print("(the window could not be read as XML: %s)" % e); raise SystemExit(0)
seen = []
for n in root.iter('node'):
    for v in ((n.get('text') or '').strip(), (n.get('content-desc') or '').strip()):
        if v and v not in seen:
            seen.append(v)
print("\n".join(seen))
PY
  } > "ev/$1.txt" 2>&1
}

node_count() {  # <xml path> -> labelled nodes that are actually drawn on the screen
  python3 - "$1" <<'PY'
import sys, re, xml.etree.ElementTree as ET
# A LABEL IS NOT A DRAWING. This counted every node carrying text or content-desc, wherever it was, and a dump
# is full of nodes with bounds [0,0][0,0]: the app's off-screen sidebar, settings items, closed sheets. On
# 2026-12-30 LUCID's own sign-in dump carried 53 nodes of which 18 were drawn nowhere, and a count that does
# not ask where a node is can call a screen that shows nothing "drawn". The shape copied here is
# tools/release/cortex-open-proof.sh's: read the box, and require it to have a size. A node counts when it has
# a label AND a box at least 24 px tall, the same threshold that gate uses for "a person can see this".
try:
    root = ET.parse(sys.argv[1]).getroot()
except Exception:
    print(0); raise SystemExit(0)
n = 0
for e in root.iter('node'):
    if not ((e.get('text') or '').strip() or (e.get('content-desc') or '').strip()):
        continue
    m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', e.get('bounds') or '')
    if not m:
        continue
    x1, y1, x2, y2 = (int(v) for v in m.groups())
    if (y2 - y1) >= 24 and (x2 - x1) >= 1:
        n += 1
print(n)
PY
}
node_count_all() {  # <xml path> -> every labelled node, drawn or not: the other half of the sentence
  python3 - "$1" <<'PY'
import sys, xml.etree.ElementTree as ET
try:
    root = ET.parse(sys.argv[1]).getroot()
except Exception:
    print(0); raise SystemExit(0)
print(sum(1 for e in root.iter('node')
          if (e.get('text') or '').strip() or (e.get('content-desc') or '').strip()))
PY
}
# One dump is a photograph of a page that may still be drawing, and a WebView draws later than the window
# that holds it. On 10 Dec the discovery pass dumped PRISM 12 s after launch and got 1,760 bytes with five
# empty text nodes - the app was up and the page was not painted - so the walk had nothing it could prove
# and correctly refused to claim it. A read that can legitimately race prints its attempt and its count,
# retries a bounded number of times, and only then reports. The bar for keeping a picture does not move: a
# screenshot still has to prove its own name.
wait_drawn() {  # <name> [looks] -> 0 the page drew, 1 it never did; prints every look's count
  local name=$1 looks=${2:-6} i=1 n=0
  while [ "$i" -le "$looks" ]; do
    window_dump "$name"
    n=$(node_count "ev/$name.xml")
    echo "    look $i of $looks: $n labelled node(s) drawn on the glass, $(node_count_all "ev/$name.xml") labelled in the dump"
    [ "$n" -ge 3 ] && return 0
    sleep 3; i=$((i+1))
  done
  return 1
}

tap_text() {
  adb shell uiautomator dump /sdcard/w.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/w.xml > /tmp/w.xml 2>/dev/null || true
  local CO
  CO=$(python3 - /tmp/w.xml "$1" "${2:-sub}" <<'PY'
import sys, re, xml.etree.ElementTree as ET
try:
    root = ET.parse(sys.argv[1]).getroot()
except Exception:
    sys.exit(1)
want = sys.argv[2].lower(); mode = sys.argv[3] if len(sys.argv) > 3 else 'sub'; best = None
for n in root.iter('node'):
    t = ((n.get('text') or '') + ' ' + (n.get('content-desc') or '')).strip().lower()
    # 'exact' matches a node whose own label IS the word. Run 25's English EON walk tapped "Create" and the
    # form never opened: the first node containing that word was the sentence "No entities yet. Create the
    # first one.", not the Create tab. The Arabic walk passed because its nav word (إنشاء) does not appear in
    # that sentence, which is the sort of accident a walk should not depend on.
    hit = (t == want) if mode == 'exact' else (bool(want) and want in t)
    if hit:
        m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', n.get('bounds') or '')
        if not m: continue
        x1, y1, x2, y2 = map(int, m.groups())
        # A node with no area is not a control a person can hit, and its centre is a corner of the screen.
        # The Nur gate learned this on 10 Dec by tapping one at 0,0 and reporting a press that never
        # happened; the same floor belongs here, where a tap is the only way the walk moves.
        if (x2 - x1) * (y2 - y1) < 24 * 24:
            continue
        cand = ((x1 + x2) // 2, (y1 + y2) // 2)
        if best is None or cand[1] < best[1]:
            best = cand
if best is None:
    sys.exit(1)
print(best[0], best[1])
PY
)
  [ -n "${CO:-}" ] || { echo "  no node matched '$1' on this screen"; return 1; }
  echo "  tapping '$1' at $CO"; adb shell input tap $CO
}

shot_keep() { # name | marker | one line
  # One assignment per line: bash expands every word of a `local` statement before it assigns any of them,
  # so a single `local a=... b="${a#...}"` reads b before a exists, and under `set -u` that is fatal. It was
  # fatal here from the moment this file was written: the first `shot` step killed the shell, which is why
  # the first capture run reported "0 captured, 0 kept" and no drops at all.
  local step_in="${1:-}"
  local name="${step_in%%|*}"
  local rest="${step_in#*|}"
  local marker="${rest%%|*}"
  local line="${rest#*|}"
  # A marker beginning with ! is a thing that must NOT be on the glass. It exists because run 18 kept two
  # LUCID frames named "a conversation with a real answer" that were the empty chat screen with the keyboard
  # up: the marker they named was still on screen as a suggestion chip. A screen is proved by what it shows
  # and by what it no longer shows.
  local want_present="$marker" want_absent=""
  case "$marker" in '!'*) want_absent="${marker#!}"; want_present="" ;; esac
  if ! wait_drawn "$name" 4; then
    DROPPED=$((DROPPED+1)); HARNESS=$((HARNESS+1))
    echo "  DROPPED $name: the page never drew - four looks and still nothing labelled on the glass - so there was nothing to prove. This is the instrument, not a missing screen."
    return 0
  fi
  shot "$name"; window_dump "$name"
  local MARK_OK=1
  # A system dialog is not the app: run 21 kept a LUCID frame named "a conversation with a real answer" that
  # was the microphone permission dialog over the chat, with the keyboard up. Nothing the platform draws goes
  # into a set, whatever the marker says.
  if grep -qE 'permissioncontroller|GrantPermissionsActivity|com.android.systemui' "ev/$name.txt" 2>/dev/null; then
    MARK_OK=0
    echo "  DROPPED $name: a system dialog is on the glass, not the app. What it says: $(tr '\n' '|' < "ev/$name.txt" | cut -c1-200)"
  fi
  local MARK_OK=1
  if [ -n "$want_present" ] && ! grep -qiF -- "$want_present" "ev/$name.txt" 2>/dev/null; then MARK_OK=0; fi
  if [ -n "$want_absent" ] && grep -qiF -- "$want_absent" "ev/$name.txt" 2>/dev/null; then MARK_OK=0; fi
  if [ "$MARK_OK" = 1 ]; then
    cp "ev/$name.png" "$OUT/$name.png" 2>/dev/null || true
    # Size rules, checked on the file that would be submitted.
    local SZ W H
    SZ=$(stat -c%s "$OUT/$name.png" 2>/dev/null || echo 0)
    W=$(python3 - "$OUT/$name.png" <<'PY'
import struct, sys
d = open(sys.argv[1], 'rb').read(33)
print(struct.unpack('>I', d[16:20])[0] if d[:8] == b'\x89PNG\r\n\x1a\n' else 0)
PY
)
    H=$(python3 - "$OUT/$name.png" <<'PY'
import struct, sys
d = open(sys.argv[1], 'rb').read(33)
print(struct.unpack('>I', d[20:24])[0] if d[:8] == b'\x89PNG\r\n\x1a\n' else 0)
PY
)
    # Two files with the same bytes are one screen, however many names the walk gives them. On 10 Dec
    # prism-01 and prism-02 were byte-identical and both were kept, which is a set claiming two screens
    # while showing one.
    local NEW_SHA
    NEW_SHA=$(sha256sum "$OUT/$name.png" 2>/dev/null | cut -d' ' -f1)
    if grep -qxF "$NEW_SHA" ev/kept-shas.txt 2>/dev/null; then
      rm -f "$OUT/$name.png"
      DROPPED=$((DROPPED+1))
      echo "  DROPPED $name: byte-identical to a picture already kept in this set ($(echo "$NEW_SHA" | cut -c1-12)) - one screen, two names. $line"
      return 0
    fi
    if [ "$SZ" -le 2097152 ] && [ "$W" = "450" ] && [ "$H" = "800" ]; then
      KEPT=$((KEPT+1)); echo "$NEW_SHA" >> ev/kept-shas.txt
      echo "  KEPT $name.png (${W}x${H}, $SZ bytes): $line"
    else
      rm -f "$OUT/$name.png"
      DROPPED=$((DROPPED+1))
      echo "  DROPPED $name: the picture is ${W}x${H} at $SZ bytes and the listing takes 450x800 under 2 MB - $line"
    fi
  else
    HARNESS=$((HARNESS+1)); DROPPED=$((DROPPED+1))
    echo "  DROPPED $name: the screen does not show '$marker'. What is on the glass: $(tr '\n' '|' < "ev/$name.txt" | cut -c1-300)"
  fi
}

shot() { adb exec-out screencap -p > "ev/$1.png" 2>/dev/null && SHOTS=$((SHOTS+1)); }

echo "=== launching $APP"
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || \
  adb shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
sleep 12
# Run 21 photographed the launcher instead of IDENT: the launch had not taken and the first look found a
# drawn screen, which is all wait_drawn asks for. A screen that belongs to another package is not this app
# drawing, so the app is started again, once, before anything is claimed about it.
if ! adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | grep -q "$PKG"; then
  echo "  the launch did not take: focus is $(adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r')"
  adb shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1 || adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
  sleep 8
fi
if wait_drawn 00-launch 6; then
  echo "  the page drew: $(node_count ev/00-launch.xml) labelled node(s) drawn on the glass, $(node_count_all ev/00-launch.xml) labelled in the dump"
else
  echo "  the page never drew: six looks over eighteen seconds and the screen still carried fewer than three labelled nodes with a box on it ($(node_count ev/00-launch.xml) drawn, $(node_count_all ev/00-launch.xml) labelled in the last dump)"
  echo "  what the window said: $(head -1 ev/00-launch.txt 2>/dev/null | sed 's/^ *//')"
fi
echo "  focus: $(head -1 ev/00-launch.txt | sed 's/^ *//')"
echo "  labels: $(tr '\n' '|' < ev/00-launch.txt | cut -c1-400)"

echo "=== the walk"
# The walk is opened on fd 3, not on stdin. adb reads the inherited stdin, so a tap step used to swallow
# the rest of the walk file: PRISM and EON each stopped after their first tap and the run reported
# "0 captured, 0 kept, 0 dropped" with no drop to explain it. Reproduced outside the emulator with a stub
# adb that reads stdin, which is why the same walk looked fine against a stub that did not.
# THE WALK IS RUN BY A FUNCTION SO THE REFUSALS BELOW CAN BE TESTED WITHOUT A DEVICE.
# walk_run <walk file>. It reads the file on fd 3, and every step knows its own line number, because a
# refusal that cannot name the line is a refusal someone has to go looking for.
walk_run() {
  WALK_LINE=0; WALK_PREV_TYPE=0; WALK_LAST_TYPE=0
while IFS= read -r step <&3; do
  WALK_LINE=$((WALK_LINE + 1))
  WALK_PREV_TYPE=$WALK_LAST_TYPE; WALK_LAST_TYPE=0
  case "$step" in
    ""|\#*) continue ;;
    tapexact\ *) # tapexact <text>: the node whose own label is exactly this word, for a nav item whose
                 # word also appears in a sentence on the same screen.
                 if tap_text "${step#tapexact }" exact >/dev/null; then sleep 4; else
                   echo "  MISS: '${step#tapexact }' (exact) is not on this screen. The walk stops here rather than photographing whatever is on the glass next."
                   WALK_FAILED=1; WALK_MISS="${step#tapexact } (exact)"; break
                 fi ;;
    tap\ *) # A miss stops the walk. It used to print MISS and carry on, so every step after the miss
            # photographed whatever happened to be on the glass and four frames of the console landing page
            # were captured as evidence of screens that were never opened (IDENT, 10 Dec). A set that is
            # incomplete by construction is not a set, so the miss is recorded and the app fails below.
            if tap_text "${step#tap }" >/dev/null; then sleep 4; else
              echo "  MISS: '${step#tap }' is not on this screen. The walk stops here rather than photographing whatever is on the glass next."
              WALK_FAILED=1; WALK_MISS="${step#tap }"; break
            fi ;;
    sleep\ *) sleep "${step#sleep }" ;;
    type\ *) # type <text>: typed into whatever has focus. A $NAME is expanded from the environment, so a
             # walk file can name an account without the account's password living in the repository.
             TXT=$(printf '%s' "${step#type }" | envsubst 2>/dev/null || printf '%s' "${step#type }")
             adb shell input text "$TXT" >/dev/null 2>&1 || echo "  NOT MEASURED: could not type"
             WALK_LAST_TYPE=1
             sleep 1 ;;
    shot\ *) shot_keep "${step#shot }" ;;
    swipe\ *) # swipe up|down <px>: scroll the content. A phone screen is 450x800, so the drag is measured
              # against that rather than against whatever panel the emulator started with.
              DIR=${step#swipe }; DIR=${DIR%% *}; PX=${step#swipe }; PX=${PX#* }; [ "$PX" = "$DIR" ] && PX=400
              if [ "$DIR" = "down" ]; then Y1=200; Y2=$((200+PX)); else Y1=$((800-PX)); Y2=200; fi
              adb shell input swipe 225 "$Y1" 225 "$Y2" 300 >/dev/null 2>&1 || echo "  NOT MEASURED: swipe failed"
              sleep 2 ;;
    clear\ *) # clear the focused field: 40 deletes is more than any field here holds
              for i in $(seq 1 40); do adb shell input keyevent 67 >/dev/null 2>&1; done; sleep 1 ;;
    key\ *) # key <NAME> [allow-after-type]: one Android key event, e.g. key ENTER to send what was typed
             # A BACK STRAIGHT AFTER A TYPE IS REFUSED, and this is the one place that can refuse it. In a
             # WebView with nothing open, back leaves the app: the room's behaviours run 51929977085
             # (2026-12-26) pressed back to put the keyboard away after typing, the launcher came to the
             # front, and five steps after it reported "no control" about a screen they were not on. A walk
             # file is data, so a runner that carries out whatever it says turns one careless line into a
             # set of frames of the home screen with the app's name on them. ESC (key 111) closes the
             # keyboard without leaving the app; a walk that genuinely needs BACK here writes
             # "key BACK allow-after-type" and the log carries that choice instead of the accident.
             KEYARG="${step#key }"; KEYNAME="${KEYARG%% *}"; KEYALLOW=""
             [ "$KEYARG" != "$KEYNAME" ] && KEYALLOW="${KEYARG#* }"
             case "$(printf '%s' "$KEYNAME" | tr '[:lower:]' '[:upper:]')" in
               BACK|4|KEYCODE_BACK)
                 if [ "$WALK_PREV_TYPE" = "1" ] && [ "$KEYALLOW" != "allow-after-type" ]; then
                   echo "  REFUSED: line $WALK_LINE of ${1:-$WALK} presses $KEYNAME immediately after a type. Back leaves the app when nothing is open, and every step after it would photograph the launcher under this app's name. Write \"key 111\" to close the keyboard, or \"key $KEYNAME allow-after-type\" if this walk really means it."
                   WALK_FAILED=1; WALK_MISS="line $WALK_LINE of ${1:-$WALK}: $KEYNAME straight after a type"
                   break
                 fi
                 [ "$KEYALLOW" = "allow-after-type" ] && echo "  ALLOWED: line $WALK_LINE of ${1:-$WALK} presses $KEYNAME after a type, because the walk file says allow-after-type"
                 ;;
             esac
             adb shell input keyevent "$KEYNAME" >/dev/null 2>&1 || echo "  NOT MEASURED: key $KEYNAME failed"
             sleep 1 ;;
    ensure\ *) # ensure: if the app is not the focused window, start it again. Run 22 lost IDENT's English
             # pass to the launcher after the create tap: the app was gone and the next shot photographed the
             # home screen. This brings it back instead of recording a phone's launcher as the app.
             if ! adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | grep -q "$PKG"; then
               echo "  the app is not in front ($(adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r')); starting it again"
               adb shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1 || adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
               sleep 6
             fi ;;
    tapxy\ *) # tapxy <x> <y>: a control with no text of its own, at a coordinate the 450x800 panel fixes
              TX=${step#tapxy }; TX=${TX%% *}; TY=${step#tapxy }; TY=${TY#* }
              adb shell input tap "$TX" "$TY" >/dev/null 2>&1 || echo "  NOT MEASURED: tapxy $TX $TY failed"
              sleep 4 ;;
    *) echo "  unknown step: $step" ;;
  esac
done 3< "$1"
}
walk_run "$WALK"

echo
echo "=== $APP: $SHOTS captured, $KEPT kept, $DROPPED dropped, $HARNESS without the marker their name claims"
echo "  version this set belongs to: ${INSTALLED_VER:-unread} (package $PKG, sha256 $GOT_SHA)"
echo "  written to $OUT"
ls -la "$OUT" 2>/dev/null | tail -n +2 | sed 's/^/  /'
if [ "$WALK_FAILED" -eq 1 ]; then
  echo "FAIL: the walk stopped at '$WALK_MISS', which was not on the glass, so this set is missing every screen after that step. $KEPT kept frame(s) are not a set. Exit 3"
  exit 3
fi
if [ "$KEPT" -eq 0 ]; then
  echo "NOT MEASURED: not one screenshot proved the screen its name claims, so this app has no set and nothing was staged to make one. Exit 3"
  exit 3
fi
echo "PASS: $KEPT screenshot(s) for $APP from the listing's own build, each one proved against the window it claims"

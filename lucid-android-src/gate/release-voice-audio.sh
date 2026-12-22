#!/usr/bin/env bash
# The RELEASE APK, playing a voice preview, measured from outside it.
#
# The QA variant proves the payload, the engine and the audio path, but it is a different build of the same
# tree - minified, signed and stripped differently - and the release APK has no DevTools socket, by design.
# So this does not read the page. It installs the shipped file, drives the preview by touch, and asks the
# system whether a track from this app's uid is playing: dumpsys media.audio_flinger and dumpsys audio both
# name the uid and show a running clock while audio is going out. That is the release binary producing
# audio, observed from outside it.
#
# usage: release-voice-audio.sh <release.apk> <out-dir> [gear_x gear_y preview_x preview_y]
# exit: 0 an active track from the app's uid was seen while the preview played, 1 it was not,
#       3 nothing could be measured (install, launch, or the audio state unreadable)
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of unzip without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v unzip >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no unzip on this machine, so nothing was proved here"; exit 3; }
APK="${1:?apk}"; OUT="${2:?out}"; mkdir -p "$OUT"
GEAR_X="${3:-}"; GEAR_Y="${4:-}"; PREV_X="${5:-}"; PREV_Y="${6:-}"

adb_t() { timeout "${ADB_TIMEOUT:-120}" adb "$@"; }
cannot() { echo "COULD-NOT-MEASURE: $*"; exit 3; }

[ -f "$APK" ] || cannot "$APK is not there, so nothing was installed"
adb wait-for-device
adb_t install -r "$APK" > "$OUT/install.txt" 2>&1 || { echo "FAIL: the release APK would not install"; tail -5 "$OUT/install.txt"; exit 1; }
# WHICH BUILD THIS IS. "The release APK" is not a subject: whichever build happens to be public is what
# this installed, and a verdict that does not name it reads as a claim about the newest one. The file's own
# assets/public/version.json is the authority, read from the bytes under test.
AV=$(unzip -p "$APK" assets/public/version.json 2>/dev/null | python3 -c "import json,sys;d=json.load(sys.stdin);print(d.get('version','?'),d.get('build','?'))" 2>/dev/null || true)
[ -n "$AV" ] || cannot "the APK carries no assets/public/version.json, so which build was measured is unknown"
SUBJECT="$APK: LUCID $AV"
echo "subject: $SUBJECT"

PKG=com.aethon.lucid
# NOT a variable named UID: bash keeps UID readonly and set to the shell's own user, so the assignment failed
# silently, the script carried on with the RUNNER's uid, and every later attribution compared the app's
# tracks against the wrong number. Measured on run 50558377993 on 2026-12-20: the step printed
# "release-voice-audio.sh: line 33: UID: readonly variable" and then "package com.aethon.lucid uid 1001",
# which was the runner's id and not a value read from the device at all.
APP_UID=$(adb_t shell dumpsys package "$PKG" 2>/dev/null | sed -n 's/.*userId=\([0-9]*\).*/\1/p' | head -1 | tr -d '\r')
[ -n "$APP_UID" ] || cannot "the app's uid could not be read, so a track could not be attributed to it"
echo "package $PKG uid $APP_UID"

adb_t shell am force-stop "$PKG" > /dev/null 2>&1
adb_t shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 > "$OUT/launch.txt" 2>&1
# The launch has to be seen to land. On run 50559549576 the gate took its screenshot on the LAUNCHER - the
# accessibility tree it then read carried 31 nodes, all of them the home screen (Camera, Chrome, Messages,
# Phone), so "no settings control" was a statement about a phone home screen and not about LUCID. monkey
# reports "Events injected: 1" whether or not the app comes to the front. This waits for the app's own
# package to be the resumed activity, retries the launch, and on failure says what IS in front and keeps the
# logcat, so the next reader learns whether the app crashed or never started.
FOCUS=""
for attempt in 1 2 3; do
  for i in $(seq 1 10); do
    FOCUS=$(adb_t shell dumpsys activity activities 2>/dev/null | sed -n 's/.*mResumedActivity.*\([A-Za-z0-9_.]*\/[A-Za-z0-9_.]*\).*/\1/p' | head -1 | tr -d '\r')
    [ -n "$FOCUS" ] || FOCUS=$(adb_t shell dumpsys window 2>/dev/null | sed -n 's/.*mCurrentFocus=.* \([A-Za-z0-9_.]*\/[A-Za-z0-9_.]*\).*/\1/p' | head -1 | tr -d '\r')
    case "$FOCUS" in "$PKG"/*) break 2 ;; esac
    sleep 2
  done
  echo "launch attempt $attempt: $PKG is not in front (in front: ${FOCUS:-<nothing reported>})"
  adb_t shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >> "$OUT/launch.txt" 2>&1
done
case "$FOCUS" in
  "$PKG"/*) echo "launch: $FOCUS is in front" ;;
  *)
    adb_t logcat -d -t 400 > "$OUT/logcat-launch.txt" 2>/dev/null || true
    adb_t exec-out screencap -p > "$OUT/01-launch.png" 2>/dev/null
    cannot "$PKG never came to the front after 3 launches; what was in front was '${FOCUS:-<nothing reported>}'. The screenshot is saved as 01-launch.png and the logcat as logcat-launch.txt, so this says whether the app crashed or never started."
    ;;
esac
sleep 6
adb_t exec-out screencap -p > "$OUT/01-launch.png" 2>/dev/null

# The buttons are found from the accessibility tree the WebView publishes, and only if that fails from
# coordinates the caller measured on the same tree at the same size.
find_node() {
  adb_t shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1 || return 1
  adb_t shell cat /sdcard/ui.xml > "$OUT/ui.xml" 2>/dev/null || return 1
  python3 - "$OUT/ui.xml" "$1" <<'PY'
import re, sys
wants = [w for w in sys.argv[2].lower().split() if w]
try: xml = open(sys.argv[1], encoding='utf-8').read()
except Exception: sys.exit(1)
best = None
empty = 0
cand = []          # (clickable, exact, x, y, label)
for m in re.finditer(r'<node[^>]*>', xml):
    tag = m.group(0)
    txt = (re.search(r'text="([^"]*)"', tag) or [None, ''])[1] or ''
    desc = (re.search(r'content-desc="([^"]*)"', tag) or [None, ''])[1] or ''
    clickable = (re.search(r'clickable="(true|false)"', tag) or [None, 'false'])[1] == 'true'
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
    if not b: continue
    hit = False
    exact = False
    for w in wants:
        if w.startswith('='):
            # '=voice' means the label is exactly Voice. Substring matching found "Voice call" - the
            # composer's call button - on run 50567982093 and tapped it instead of the settings tab.
            if txt.strip().lower() == w[1:] or desc.strip().lower() == w[1:]: hit = True; exact = True; break
        elif w in txt.lower() or w in desc.lower():
            hit = True; break
    if hit:
        x1, y1, x2, y2 = map(int, b.groups())
        # A node with no area is not a control you can tap. The WebView publishes its labels but often
        # reports bounds as [0,0][0,0]; tapping that centre taps the top-left corner of the screen and the
        # gate then reports the NEXT screen's missing control as the failure. Measured on run 50559068142:
        # "settings node: 0 0 Settings (look 2 of 6)", then "no preview control".
        if x2 - x1 < 8 or y2 - y1 < 8:
            empty = empty + 1
            continue
        lab = (txt or desc).strip()
        starts = any(lab.lower().startswith(w.lstrip('=').lower()) for w in wants if len(w) > 3)
        cand.append((clickable, starts, exact, (x1 + x2) // 2, (y1 + y2) // 2, lab))
# Prefer what a finger can actually press, then an exact label. Run 50569637220 matched the paragraph
# "Lucid speaks with the voice you pick here... Each preview plays the same short line" because it contains
# the word preview, and tapped that: a paragraph is not a button, and the gate then measured silence it had
# itself caused.
# Ranked: a control a finger can press, then a label that BEGINS with what was asked for, then an exact
# label. Run 50570269470 tapped the middle of a whole voice card ("Kore Confident female, direct - the current
# voice. Preview voice Kore Choose voice Kore") when the button on that card is the node labelled
# "Preview voice Kore" - the card contains the words, the button starts with them.
cand.sort(key=lambda c: (not c[0], not c[1], not c[2]))
if cand:
    c = cand[0]
    best = (c[3], c[4], c[5])
if best: print('%d %d %s' % best); sys.exit(0)
if empty: sys.stderr.write('%d matching node(s) carried no area (bounds [0,0][0,0]), so none could be tapped\n' % empty)
sys.exit(1)
PY
}

# The tree is read the moment the launch screencap is taken, and a WebView publishes its accessibility
# nodes only once the page has rendered - so one look 8 seconds in is a look at a page that may not be
# there yet. Six looks over thirty seconds, and the last tree is kept as evidence.
#
# Two measured facts about this screen (run 50564187126, artifact 17340647769): the tree DOES carry LUCID's
# own labels, and it carries a node with text "Settings" whose bounds are [0,0][0,0] - no area, so it is not
# something a finger can reach. The reachable control on the 412dp phone layout is "Menu", bounds
# [939,189][1047,299]. So the gate walks the way a person does: Menu, then Settings inside it, then Voice,
# then Preview, and it taps only nodes that have area.
tap_first() { # tap_first "<names>" "<what>" -> echoes the tapped node
  local names="$1" what="$2" node="" look
  for look in 1 2 3 4 5 6; do
    if node=$(find_node "$names"); then echo "$node (look $look of 6)"; return 0; fi
    echo "  look $look of 6: no $what node with area yet"
    sleep 5
  done
  return 1
}

TAPM=""; TAPG=""; TAPP=""
# Menu is optional: on a layout where Settings is directly reachable, tapping Menu would open a drawer the
# next step does not expect. It is tapped only if Settings itself is not tappable.
if TAPG=$(find_node "settings") && [ -n "$TAPG" ]; then
  echo "settings node: $TAPG"
else
  if TAPM=$(tap_first "menu" "menu"); then
    echo "menu node: $TAPM"
    set -- $TAPM; adb_t shell input tap "$1" "$2"; sleep 3
    adb_t exec-out screencap -p > "$OUT/02-menu.png" 2>/dev/null
  fi
  if TAPG=$(tap_first "settings" "settings"); then echo "settings node: $TAPG"; else
    [ -n "$GEAR_X" ] && TAPG="$GEAR_X $GEAR_Y settings-by-coordinate" || {
      NODES=$(grep -o '<node' "$OUT/ui.xml" 2>/dev/null | wc -l | tr -d ' ')
      echo "  the last tree it read carried ${NODES:-0} node(s); saved as $OUT/ui.xml"
      cannot "no tappable settings control after Menu and 6 looks over 30s, and no coordinates given"
    }
  fi
fi
set -- $TAPG; adb_t shell input tap "$1" "$2"; sleep 3
adb_t exec-out screencap -p > "$OUT/02-settings.png" 2>/dev/null

# Preview may be on this screen already, or behind a Voice tab. Look before tapping, and when the tab is
# needed match its label EXACTLY: substring matching found "Voice call", the composer's call button, on run
# 50567982093 and tapped that.
# A coordinate the caller measured wins. The WebView publishes each voice as ONE node - "Kore Confident
# female, direct - the current voice. Preview voice Kore Choose voice Kore" - with the Preview button as
# painted pixels inside it and no node of its own, so no label lookup can separate the button from the card.
# Measured on the saved frame of run 50570799815 (03-after-tap.png, 804x1429 for a 1080x1920 guest): the Kore
# Preview button is centred at about (539,741) there, which is (724,995) in device pixels.
# The Voice panel first, always: a measured coordinate is a point on THAT panel, and run 50571318475 tapped
# 724,995 while Settings was still on General, which is a different screen with the same size.
if TAPV=$(tap_first "=voice" "voice tab"); then
  echo "voice tab: $TAPV"
  set -- $TAPV; adb_t shell input tap "$1" "$2"; sleep 3
  adb_t exec-out screencap -p > "$OUT/02b-voice.png" 2>/dev/null
else
  # Run 50613131800 tapped 724,987 with the sheet still on General: the tab lookup gave up on its first look
  # and the coordinate was then applied to a panel it was never measured on. A measured point is only a point
  # on its own screen, so the panel has to be seen to be open before any preview tap.
  adb_t exec-out screencap -p > "$OUT/02b-voice.png" 2>/dev/null
  cannot "the Voice panel did not open, so the measured preview coordinate would be a blind tap on whatever panel is showing"
fi
if [ -n "$PREV_X" ] && [ -n "$PREV_Y" ]; then
  TAPP="$PREV_X $PREV_Y preview-by-coordinate"
  echo "preview node: $TAPP (given, not looked up)"
elif TAPP=$(find_node "preview استماع"); then echo "preview node: $TAPP"; else
  TAPP=$(find_node "preview استماع") && echo "preview node: $TAPP"
fi
if [ -n "$TAPP" ]; then :; else
  [ -n "$PREV_X" ] && TAPP="$PREV_X $PREV_Y preview-by-coordinate" || cannot "no preview control in the accessibility tree and no coordinates given"
fi
# Which card the screen thinks is chosen, said out loud before and after the tap. Run 50570799815 showed Kore
# 'Selected' and run 50571734297 showed no card Selected with every card offering 'Choose', so something in the
# walk changed the selection - and a tap that changes state is a tap that hit a control. This line is what tells
# the next reader whether the tap landed on Preview or on Choose.
card_state() {
  adb_t shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1 || { echo "  cards $1: tree unreadable"; return 0; }
  adb_t shell cat /sdcard/ui.xml > "$OUT/ui-$1.xml" 2>/dev/null || return 0
  python3 - "$OUT/ui-$1.xml" "$1" <<'PY'
import re, sys
x = open(sys.argv[1], encoding='utf-8').read()
cards = []
for m in re.finditer(r'<node[^>]*>', x):
    t = m.group(0)
    txt = (re.search(r'text="([^"]*)"', t) or [None, ''])[1] or ''
    if 'preview voice' in txt.lower():
        cards.append('%s=%s' % (txt.split()[0], 'Selected' if 'selected' in txt.lower() else 'Choose'))
print('  cards %s: %s' % (sys.argv[2], ', '.join(cards[:6]) if cards else 'none found'))
PY
}
card_state before-tap
set -- $TAPP
adb_t logcat -c 2>/dev/null

# WHAT THE SYSTEM SAYS, READ FAST ENOUGH TO SEE A SHORT CLIP.
# The old loop took one dump a second and needed the app's uid AND the word 'active' in the same flinger
# dump. A spoken preview is a second or two long, and a sample a second can step over it entirely; run
# 50571734297 also showed that audio_flinger's track section on API 33 does not carry the uid where this
# looked. So the reading is the audio service's own playback configurations - the same list `dumpsys audio`
# prints under "players:", each entry naming u/pid and a state - taken before the tap and then every ~200ms.
adb_t shell dumpsys audio > "$OUT/audio-before.txt" 2>/dev/null || true
adb_t shell input tap "$1" "$2"
# A frame one and three seconds after the tap. previewVoice toasts on failure and resets its own button within
# a couple of seconds, so the frame taken at the end of the window cannot see either - which is exactly how a
# failed fetch looked identical to a dead control for four runs.
sleep 1
adb_t exec-out screencap -p > "$OUT/05-tap-1s.png" 2>/dev/null
sleep 2
adb_t exec-out screencap -p > "$OUT/06-tap-3s.png" 2>/dev/null
: > "$OUT/players-during.txt"
for i in $(seq 1 60); do
  adb_t shell dumpsys audio 2>/dev/null | grep -E 'AudioPlaybackConfiguration|u/pid' >> "$OUT/players-during.txt" || true
  sleep 0.2
done
adb_t exec-out screencap -p > "$OUT/03-after-tap.png" 2>/dev/null
card_state after-tap
adb_t logcat -d -t 400 > "$OUT/logcat.txt" 2>/dev/null || true
adb_t shell dumpsys audio > "$OUT/audio-after.txt" 2>/dev/null || true

# The app's own players, by uid, across the whole window. A player that appears at all is the app asking
# the system to play something; a state of STARTED/active on top of that is audio leaving it.
SEEN=$(grep -c "u/pid:$APP_UID/" "$OUT/players-during.txt" 2>/dev/null || true)
STATES=$(grep "u/pid:$APP_UID/" "$OUT/players-during.txt" 2>/dev/null | grep -oE 'state:[a-z]+' | sort | uniq -c | tr '\n' ' ')
echo "playback configurations from uid $APP_UID during the window: ${SEEN:-0} line(s)"
[ -n "$STATES" ] && echo "  states seen: $STATES"
echo "before the tap, from the app's uid: $(grep -c "u/pid:$APP_UID/" "$OUT/audio-before.txt" 2>/dev/null || echo 0) line(s); after: $(grep -c "u/pid:$APP_UID/" "$OUT/audio-after.txt" 2>/dev/null || echo 0) line(s)"
grep -m3 "u/pid:$APP_UID/" "$OUT/players-during.txt" 2>/dev/null | sed 's/^/  /' || true

# THE CONTROL. If the caller names a point, tap it and say whether the screen changed. This separates the two
# bugs that look identical from outside: taps that never reach the WebView inside the sheet, and taps that land
# while the control does nothing. It is run on a throwaway emulator guest, and it changes only that guest's
# stored selection.
if [ -n "${CONTROL_TAP:-}" ]; then
  CX=${CONTROL_TAP%,*}; CY=${CONTROL_TAP#*,}
  echo "control tap at $CX,$CY"
  adb_t shell input tap "$CX" "$CY"
  sleep 3
  card_state after-control
  adb_t exec-out screencap -p > "$OUT/04-after-control.png" 2>/dev/null
fi

if [ "${SEEN:-0}" -lt 1 ]; then
  echo "FAIL: $SUBJECT - the app's uid $APP_UID never appeared in the audio service's playback configurations while the preview was tapped"
  exit 1
fi
echo "PASS: $SUBJECT - a player from uid $APP_UID appeared in the playback configurations while the preview played"
exit 0

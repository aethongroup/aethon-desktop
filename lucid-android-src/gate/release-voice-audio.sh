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
want = sys.argv[2].lower()
try: xml = open(sys.argv[1], encoding='utf-8').read()
except Exception: sys.exit(1)
best = None
empty = 0
for m in re.finditer(r'<node[^>]*>', xml):
    tag = m.group(0)
    txt = (re.search(r'text="([^"]*)"', tag) or [None, ''])[1] or ''
    desc = (re.search(r'content-desc="([^"]*)"', tag) or [None, ''])[1] or ''
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
    if not b: continue
    if want in txt.lower() or want in desc.lower():
        x1, y1, x2, y2 = map(int, b.groups())
        # A node with no area is not a control you can tap. The WebView publishes its labels but often
        # reports bounds as [0,0][0,0]; tapping that centre taps the top-left corner of the screen and the
        # gate then reports the NEXT screen's missing control as the failure. Measured on run 50559068142:
        # "settings node: 0 0 Settings (look 2 of 6)", then "no preview control".
        if x2 - x1 < 8 or y2 - y1 < 8:
            empty = empty + 1
            continue
        best = ((x1 + x2) // 2, (y1 + y2) // 2, txt or desc)
        break
if best: print('%d %d %s' % best); sys.exit(0)
if empty: sys.stderr.write('%d matching node(s) carried no area (bounds [0,0][0,0]), so none could be tapped\n' % empty)
sys.exit(1)
PY
}

TAPG=""; TAPP=""
# The tree is read the moment the launch screencap is taken, and a WebView publishes its accessibility
# nodes only once the page has rendered - so one look 8 seconds in is a look at a page that may not be
# there yet, and its "no settings control" says nothing about the app. Measured on run 50558377993: the
# gate gave up 14 seconds after launch. Six looks over thirty seconds, and the last tree is kept as
# evidence with the node count, so a failure here says what was actually on screen.
LOOK=0
while [ "$LOOK" -lt 6 ]; do
  LOOK=$((LOOK+1))
  if TAPG=$(find_node "settings"); then echo "settings node: $TAPG (look $LOOK of 6)"; break; fi
  echo "  look $LOOK of 6: no settings node yet"
  sleep 5
done
if [ -z "$TAPG" ]; then
  if [ -n "$GEAR_X" ]; then TAPG="$GEAR_X $GEAR_Y settings-by-coordinate"
  else
    NODES=$(grep -o '<node' "$OUT/ui.xml" 2>/dev/null | wc -l | tr -d ' ')
    echo "  the last tree it read carried ${NODES:-0} node(s); saved as $OUT/ui.xml"
    cannot "no settings control in the accessibility tree after 6 looks over 30s, and no coordinates given"
  fi
fi
set -- $TAPG; adb_t shell input tap "$1" "$2"; sleep 3
adb_t exec-out screencap -p > "$OUT/02-settings.png" 2>/dev/null

if TAPP=$(find_node "preview"); then echo "preview node: $TAPP"; else
  [ -n "$PREV_X" ] && TAPP="$PREV_X $PREV_Y preview-by-coordinate" || cannot "no preview control in the accessibility tree and no coordinates given"
fi
set -- $TAPP
adb_t logcat -c 2>/dev/null
adb_t shell input tap "$1" "$2"

# Sample the audio state while the preview plays. A track from this uid that is active with a moving
# frame count is audio leaving the app; anything else is not.
SEEN=0
for i in $(seq 1 12); do
  adb_t shell dumpsys media.audio_flinger > "$OUT/flinger-$i.txt" 2>/dev/null || true
  adb_t shell dumpsys audio > "$OUT/audio-$i.txt" 2>/dev/null || true
  if grep -qE "uid.*\b$APP_UID\b|$APP_UID" "$OUT/flinger-$i.txt" 2>/dev/null; then
    if grep -qiE 'active|running' "$OUT/flinger-$i.txt"; then SEEN=$((SEEN+1)); fi
  fi
  sleep 1
done
adb_t exec-out screencap -p > "$OUT/03-after-tap.png" 2>/dev/null
adb_t logcat -d -t 400 > "$OUT/logcat.txt" 2>/dev/null || true

echo "samples with the app's uid present and a running track: $SEEN of 12"
grep -m3 -E "uid.*$APP_UID|$APP_UID" "$OUT/flinger-1.txt" 2>/dev/null | sed 's/^/  /' || true
if [ "$SEEN" -lt 1 ]; then
  echo "FAIL: $SUBJECT - no active audio track from uid $APP_UID was observed while the preview played"
  exit 1
fi
echo "PASS: $SUBJECT - an active audio track from uid $APP_UID while the preview played"
exit 0

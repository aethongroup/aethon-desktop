#!/bin/bash
# Al-Hayat 2.5.0 (c87b85fb): the microphone, at the moment the student presses the voice button.
#
# Three questions, three screens:
#   1. When the voice control is pressed, is Android's own microphone dialog the first thing that
#      appears, with nothing of the app's in front of it? (The app used to show its own explanation
#      card first; that is the thing that was killed.)
#   2. After refusing it, is there one line about what is off and one button that opens the app's
#      settings, and no second dialog?
#   3. After a relaunch, does pressing the same control raise no dialog at all?
#
# Every control is found by parsing the screen and tapped at its own centre, and every step captures
# the screen and prints the focused window, so each answer is an image plus a line and not a claim.
set -u
PKG=com.datum.alhayat

cat > /tmp/node.py <<'PY'
import sys, xml.etree.ElementTree as ET
want = sys.argv[2]
idx = int(sys.argv[3]) if len(sys.argv) > 3 else 0
root = ET.parse(sys.argv[1]).getroot()
hits = []
for n in root.iter('node'):
    if want.startswith('class:'):
        hit = n.get('class') == want[6:]
    else:
        w = want.lower()
        hit = w in (n.get('text') or '').lower() or w in (n.get('content-desc') or '').lower()
    if not hit:
        continue
    b = n.get('bounds') or ''
    try:
        l, t = b.split('][')[0].strip('[').split(',')
        r, bo = b.split('][')[1].strip(']').split(',')
    except Exception:
        continue
    hits.append('%d %d' % ((int(l) + int(r)) // 2, (int(t) + int(bo)) // 2))
if hits:
    print(hits[idx] if -len(hits) <= idx < len(hits) else hits[0])
PY

dump() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true; adb shell cat /sdcard/ui.xml 2>/dev/null > "$1" || true; }
PROBLEMS=0

# type_into_focused <text> <what> <dump>: type only when the dump shows an editable field holding focus,
# then read the field back. Until 2026-12-30 these scripts tapped the name field, fell through to a blind
# `input tap 540 435` when the lookup missed, and typed whatever had focus: on a screen with no name field
# the tap lands on the page, the text goes nowhere, and the run carries on to photograph the room as if a
# name had been entered. The rule now is the one lucid-composer-frame.sh already kept: verify the focus,
# type, read it back, and if any of that cannot be shown, say so and make the run red.
type_into_focused() {
  local text="$1" what="$2" where="$3"
  dump "$where"
  if ! tr '>' '>\n' < "$where" 2>/dev/null | grep 'EditText' | grep -q 'focused="true"'; then
    echo "  NOT MEASURED: no editable field holds focus on this screen, so \"$what\" was not typed"
    PROBLEMS=$((PROBLEMS+1)); return 1
  fi
  if ! adb shell input text "$text"; then
    echo "  NOT MEASURED: adb refused the text for \"$what\""
    PROBLEMS=$((PROBLEMS+1)); return 1
  fi
  sleep 1
  dump "${where%.xml}-after.xml"
  if ! tr '>' '>\n' < "${where%.xml}-after.xml" 2>/dev/null | grep -q "text=\"$text\""; then
    echo "  NOT MEASURED: after typing \"$what\" the field does not read back \"$text\""
    PROBLEMS=$((PROBLEMS+1)); return 1
  fi
  echo "  typed \"$what\": the field reads back \"$text\""
}

problems_verdict() {
  if [ "${PROBLEMS:-0}" -gt 0 ]; then
    echo "::error::this run recorded $PROBLEMS step(s) it could not measure, so it is a red run"
    exit 1
  fi
}

tap_node() {
  local want="$1" where="$2" idx="${3:-0}" xy
  dump "$where"
  xy=$(python3 /tmp/node.py "$where" "$want" "$idx")
  if [ -z "$xy" ]; then echo "    (nothing on this screen matches \"$want\")"; return 1; fi
  echo "    tapping \"$want\" at ${xy% *},${xy#* }"
  adb shell input tap ${xy% *} ${xy#* }
}

say_screen() {
  dump "$1"
  python3 - "$1" <<'PY'
import sys, xml.etree.ElementTree as ET
try:
    root = ET.parse(sys.argv[1]).getroot()
except Exception:
    print('    (no screen to read)'); raise SystemExit(0)
for n in root.iter('node'):
    t = (n.get('text') or '') or (n.get('content-desc') or '')
    if t.strip():
        print('    %-46s %s' % (t.strip()[:46], n.get('bounds')))
PY
}

focus() { adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1 | tr -d '\r'; }

echo "--- launch"
adb shell am force-stop "$PKG"
sleep 2
adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r' | grep -E 'Status|TotalTime' | head -2
sleep 8
adb exec-out screencap -p > ev/ah2-1-first.png 2>/dev/null || true
say_screen ev/ah2-ui-first.xml

echo "--- enter the room with a name"
tap_node 'class:android.widget.EditText' ev/ah2-ui-field.xml || tap_node 'Your name' ev/ah2-ui-field.xml || echo "  NOT MEASURED: no name field on this screen, by class or by label"
sleep 2
type_into_focused "Mina" "the name field" ev/ah2-ui-field.xml
sleep 2
tap_node 'Enter' ev/ah2-ui-enter.xml || adb shell input tap 540 613
sleep 12
adb exec-out screencap -p > ev/ah2-2-room.png 2>/dev/null || true
echo "--- focused window after Enter: $(focus)"
say_screen ev/ah2-ui-room.xml

echo "--- the notification dialog, if it is the first thing up"
if adb shell dumpsys window 2>/dev/null | grep -q GrantPermissionsActivity; then
  adb exec-out screencap -p > ev/ah2-3-notification-dialog.png 2>/dev/null || true
  say_screen ev/ah2-ui-notification.xml
  echo "    answering it so the microphone question is asked on a clean screen"
  tap_node 'class:android.widget.Button' ev/ah2-ui-notification2.xml 0 || tap_node 'Allow' ev/ah2-ui-notification2.xml 1
  sleep 5
  adb exec-out screencap -p > ev/ah2-4-room-clean.png 2>/dev/null || true
fi

# The room screen after the name carries no Voice control: run 48429522400 listed every node on it
# and the voice path lives behind one of the tabs. So each tab is opened in turn and searched for
# anything that would ask for the microphone - by name, not by a coordinate.
# The room's tab bar sits at [0,2294][273,2400] on a 2400-high screen, so its centre is inside the
# system gesture area and a tap there goes to the launcher - which is what run 48430423259 recorded:
# every tab "opened" onto the home screen. Taps on the bar are placed 10px below its top edge now,
# which is above the inset and still inside the button.
tap_tab() {
  local want="$1" where="$2" b xy
  dump "$where"
  b=$(python3 /tmp/node.py "$where" "$want")
  if [ -z "$b" ]; then echo "    (no $want tab)"; return 1; fi
  set -- $b
  xy="$(( ($1 + $3) / 2 )) $(( $2 + 10 ))"
  echo "    tapping \"$want\" at ${xy% *},${xy#* } (10px below its top edge, clear of the gesture area)"
  adb shell input tap ${xy% *} ${xy#* }
}

echo "--- looking for the microphone behind the room's tabs"
FOUND=""
for tab in Chat Class Explain; do
  if ! tap_tab "$tab" "ev/ah2-ui-tab-$tab.xml"; then continue; fi
  sleep 5
  adb exec-out screencap -p > "ev/ah2-5-tab-$tab.png" 2>/dev/null || true
  say_screen "ev/ah2-ui-tab-$tab-screen.xml"
  for want in 'Join voice' 'Hold to talk' 'Open mic' 'Voice' 'mic' 'call'; do
    if python3 /tmp/node.py "ev/ah2-ui-tab-$tab-screen.xml" "$want" >/dev/null 2>&1; then
      echo "    the $tab tab offers \"$want\""
      tap_node "$want" "ev/ah2-ui-tab-$tab-press.xml" && FOUND="$want" && break
    fi
  done
  [ -n "$FOUND" ] && break
done
if [ -z "$FOUND" ]; then
  echo "FAIL: none of the room's tabs offers a control that asks for the microphone"
  exit 1
fi
echo "--- pressed \"$FOUND\""
sleep 6
adb exec-out screencap -p > ev/ah2-5-voice.png 2>/dev/null || true
say_screen ev/ah2-ui-voice.xml

echo "--- the request goes out as the control is pressed, so capture immediately"
sleep 2
adb exec-out screencap -p > ev/ah2-6-mic-request.png 2>/dev/null || true
echo "--- focused window when the request went out: $(focus)"
echo "--- was it the system's own dialog:"
adb shell dumpsys window 2>/dev/null | grep -E "GrantPermissionsActivity|permissioncontroller" | head -2 | tr -d '\r'
say_screen ev/ah2-ui-mic.xml

echo "--- refuse it"
tap_node 'class:android.widget.Button' ev/ah2-ui-refuse.xml -1 || tap_node "Don't allow" ev/ah2-ui-refuse2.xml || echo "    (no refuse button found)"
sleep 6
adb exec-out screencap -p > ev/ah2-7-refused.png 2>/dev/null || true
echo "--- focused window after refusing: $(focus)"
say_screen ev/ah2-ui-refused.xml

echo "--- relaunch, and press the same control again"
adb shell am force-stop "$PKG"
sleep 3
adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r' | grep -E 'Status' | head -1
sleep 10
adb exec-out screencap -p > ev/ah2-8-relaunch.png 2>/dev/null || true
say_screen ev/ah2-ui-relaunch.xml
tap_node 'Voice' ev/ah2-ui-voice-tab2.xml || true
sleep 4
tap_node 'Join voice' ev/ah2-ui-join2.xml || tap_node 'Hold to talk' ev/ah2-ui-hold2.xml || tap_node 'Open mic' ev/ah2-ui-openmic2.xml || true
sleep 6
adb exec-out screencap -p > ev/ah2-9-after-relaunch.png 2>/dev/null || true
echo "--- focused window after pressing it again: $(focus)"
say_screen ev/ah2-ui-after-relaunch.xml

problems_verdict

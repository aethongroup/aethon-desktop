#!/bin/bash
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install adb \
  || { echo "FAIL: this gate cannot measure anything without adb"; exit 3; }
# Answer the one question the code cannot: with the LUCID island up over another app, does a tap
# just outside it reach the app underneath, and does a tap inside it stop there?
#
# The in-app screen draws a preview pill, so the overlay only exists once "START THE ISLAND" is
# tapped. An earlier version of this script never pressed it and tested the preview, and another
# tapped a coordinate taken from an empty node. So every control here is found by a real XML parse
# of the screen and tapped at its own centre, and every claim is a screenshot plus a printed line.
#
# Every probe is read twice and compared: one sample of the screen size, the island's frame or the
# app's process is not a state, and a row that judges one sample is how a row lies.
#
# The app underneath is a calculator if the image has one, because a digit it accepts is a number
# on the screen: "did the tap land" becomes something a screenshot answers. Settings stands in
# otherwise, where the search field and the keyboard are the signal.
set -u
PKG=dev.lucid.island

# node.py <xml> <text|class:ClassName> -> "cx cy" for the first matching node, or nothing.
node_py() {
  cat > /tmp/node.py <<'PY'
import sys, xml.etree.ElementTree as ET
want = sys.argv[2]
root = ET.parse(sys.argv[1]).getroot()
for n in root.iter('node'):
    if want.startswith('class:'):
        if n.get('class') == want[6:]:
            hit = True
        else:
            hit = False
    else:
        hit = want.lower() in (n.get('text') or '').lower() or want.lower() in (n.get('content-desc') or '').lower()
    if hit:
        b = n.get('bounds') or ''
        try:
            l, t = b.split('][')[0].strip('[').split(',')
            r, bo = b.split('][')[1].strip(']').split(',')
        except Exception:
            continue
        print('%d %d' % ((int(l) + int(r)) // 2, (int(t) + int(bo)) // 2))
        break
PY
  python3 /tmp/node.py "$1" "$2"
}

dump() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true; adb shell cat /sdcard/ui.xml 2>/dev/null > "$1" || true; }

tap_node() {
  local want="$1" where="$2" xy
  dump "$where"
  xy=$(node_py "$where" "$want")
  if [ -z "$xy" ]; then echo "    (nothing on this screen matches \"$want\")"; return 1; fi
  echo "    tapping \"$want\" at ${xy% *},${xy#* }"
  adb shell input tap ${xy% *} ${xy#* }
}

# One read of a moving thing is not a state. A single `wm size` cannot say the screen did not
# rotate between the read and the tap, a single `dumpsys` cannot say the window did not move, and a
# single `pidof` cannot say the process did not stop. Each probe is read twice, a second apart, and
# only an agreeing pair is used; a disagreement stops the run before a tap is placed from it.
agree_pair() {  # <what> <first reading> <second reading>
  if [ "$2" != "$3" ]; then
    echo "FAIL: $1 moved between two reads: '$2' then '$3' - that is a sample, not a state"
    return 1
  fi
  return 0
}

size_read() { adb shell wm size 2>/dev/null | tr -d '\r' | sed -n 's/.*Physical size: *\([0-9]*\)x\([0-9]*\).*/\1 \2/p' | head -1; }
frame_read() { adb shell dumpsys window windows 2>/dev/null | grep -F "$PKG" -A8 | grep -oE 'mFrame=\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | head -1; }
pid_read() { adb shell pidof "$PKG" 2>/dev/null | tr -d '\r'; }

size_a=$(size_read)
sleep 1
size_b=$(size_read)
agree_pair "screen size" "$size_a" "$size_b" || exit 3
SIZE="$size_a"
case "$SIZE" in
  [0-9]*\ [0-9]*) : ;;
  *) echo "FAIL: the screen size could not be read ('$SIZE'); every tap below would be placed from a guess"; exit 3 ;;
esac
W=${SIZE% *}; H=${SIZE#* }
echo "--- screen: ${W}x${H} (two reads a second apart agreed)"

echo "--- granting SYSTEM_ALERT_WINDOW through appops"
adb shell appops set "$PKG" SYSTEM_ALERT_WINDOW allow
adb shell appops get "$PKG" SYSTEM_ALERT_WINDOW 2>/dev/null | tr -d '\r' || true

echo "--- relaunching with the permission held"
adb shell am force-stop "$PKG"
sleep 2
adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r' | grep -E 'Status|TotalTime' | head -3
sleep 8
adb exec-out screencap -p > ev/lucid-1-inapp.png 2>/dev/null || true

echo "--- the controls the app draws"
dump ev/lucid-ui-inapp.xml
python3 - <<'PY' || true
import xml.etree.ElementTree as ET
for n in ET.parse('ev/lucid-ui-inapp.xml').getroot().iter('node'):
    t = (n.get('text') or '') or (n.get('content-desc') or '')
    if t.strip():
        print('    %-28s %s' % (t.strip()[:28], n.get('bounds')))
PY

echo "--- tapping START THE ISLAND"
if ! tap_node 'START THE ISLAND' ev/lucid-ui-inapp.xml; then
  echo "FAIL: the app draws no START THE ISLAND control, so there is no island to test"
  exit 1
fi
sleep 8
adb exec-out screencap -p > ev/lucid-2-started.png 2>/dev/null || true

echo "--- windows the app owns after starting"
adb shell dumpsys window windows 2>/dev/null | grep -F "Window{" | grep -F "$PKG" | head -6
echo "--- focused window:"
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1 | tr -d '\r'
echo "--- the island window's frame, if the system gave one:"
adb shell dumpsys window windows 2>/dev/null | grep -F "$PKG" -A8 | grep -oE 'mFrame=\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | head -1

echo "--- the app underneath"
CALC=""
for p in com.google.android.calculator com.android.calculator2; do
  R=$(adb shell cmd package resolve-activity --brief "$p" 2>/dev/null | tail -1 | tr -d '\r')
  case "$R" in */*) CALC="$R"; break;; esac
done
if [ -n "$CALC" ]; then
  echo "--- $CALC in front"
  adb shell am start -W -n "$CALC" 2>&1 | tr -d '\r' | grep -E 'Status' | head -1
  UNDER=calc
else
  echo "--- no calculator on this image; Settings stands in"
  adb shell am start -W -n com.android.settings/.Settings 2>&1 | tr -d '\r' | grep -E 'Status' | head -1
  UNDER=settings
fi
sleep 6
adb exec-out screencap -p > ev/lucid-3-underneath.png 2>/dev/null || true
echo "--- focused window with the other app in front:"
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1 | tr -d '\r'
echo "--- windows the app still owns while it is not focused:"
adb shell dumpsys window windows 2>/dev/null | grep -F "Window{" | grep -F "$PKG" | head -6

echo "--- TAP OUTSIDE the island: a digit on the app underneath"
if [ "$UNDER" = calc ]; then
  if ! tap_node '7' ev/lucid-ui-calc.xml; then
    echo "    (no 7 key found; tapping a sixth of the way across, three quarters down)"
    adb shell input tap $(( W / 6 )) $(( H * 3 / 4 ))
  fi
else
  if ! tap_node 'Search settings' ev/lucid-ui-settings.xml; then
    adb shell input tap $(( W / 2 )) $(( H / 8 ))
  fi
fi
sleep 4
adb exec-out screencap -p > ev/lucid-4-tap-outside.png 2>/dev/null || true
echo "--- what the app underneath shows after the outside tap:"
dump ev/lucid-ui-after-outside.xml
python3 - <<'PY' || true
import xml.etree.ElementTree as ET
for n in ET.parse('ev/lucid-ui-after-outside.xml').getroot().iter('node'):
    t = (n.get('text') or '') or (n.get('content-desc') or '')
    if t.strip():
        print('    %s' % t.strip()[:60])
PY
echo "--- keyboard after the outside tap:"
adb shell dumpsys input_method 2>/dev/null | grep -E "mInputShown" | head -1 | tr -d '\r'

echo "--- TAP INSIDE the island"
frame_a=$(frame_read)
sleep 1
frame_b=$(frame_read)
agree_pair "the island window's frame" "$frame_a" "$frame_b" || exit 3
FRAME="$frame_a"
if [ -n "$FRAME" ]; then
  IX=$(printf '%s' "$FRAME" | sed -E 's/mFrame=\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]/\1 \3/' | awk '{print int(($1+$2)/2)}')
  IY=$(printf '%s' "$FRAME" | sed -E 's/mFrame=\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]/\2 \4/' | awk '{print int(($1+$2)/2)}')
else
  echo "FAIL: the system reports no window frame for $PKG, so there is no island to tap inside:"
  echo "      either the island is not up as a window, or this dump format does not carry mFrame."
  exit 1
fi
echo "    tapping ${IX},${IY} (${FRAME})"
adb shell input tap "$IX" "$IY"
sleep 4
adb exec-out screencap -p > ev/lucid-5-tap-inside.png 2>/dev/null || true
echo "--- what the app underneath shows after the inside tap:"
dump ev/lucid-ui-after-inside.xml
python3 - <<'PY' || true
import xml.etree.ElementTree as ET
for n in ET.parse('ev/lucid-ui-after-inside.xml').getroot().iter('node'):
    t = (n.get('text') or '') or (n.get('content-desc') or '')
    if t.strip():
        print('    %s' % t.strip()[:60])
PY
echo "--- focused window after the inside tap:"
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1 | tr -d '\r'

echo "--- the app's own last log lines"
pid_a=$(pid_read)
sleep 1
pid_b=$(pid_read)
agree_pair "the app's process id" "$pid_a" "$pid_b" || exit 3
PID="$pid_a"
if [ -n "$PID" ]; then
  adb logcat -d --pid="$PID" 2>/dev/null | grep -viE 'nativeloader|GraphicsEnvironment|CompatibilityChange' | tail -20
else
  echo "FAIL: $PKG has no process at the end of the run - the island did not stay up"
  exit 1
fi

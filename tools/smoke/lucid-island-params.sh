#!/bin/bash
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install adb \
  || { echo "FAIL: this gate cannot measure anything without adb"; exit 3; }
# What the island's window is actually added as.
#
# The two frames from run 48428496112 show a second pill drawn inside the app's own page and nothing
# at all over Settings, while the system lists a second window owned by the app (Window #7, no
# activity). That is the signature of a window added with the wrong type, so the question is now a
# code question with a runtime answer: what type, flags, gravity and size the window carries, and
# whether a service is what owns it.
#
# Nothing here changes the app. It starts it, presses the one button, and prints what the window
# manager and the app's own log say about the window that results.
set -u
PKG=dev.lucid.island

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

echo "--- the overlay permission the app can see"
adb shell appops get "$PKG" SYSTEM_ALERT_WINDOW 2>/dev/null | tr -d '\r' || true
echo "--- does the app think it can draw over others"
adb shell dumpsys package "$PKG" 2>/dev/null | grep -iE "SYSTEM_ALERT_WINDOW|draw over" | head -3 | tr -d '\r'

echo "--- launch and press the button"
adb shell am force-stop "$PKG"; sleep 2
adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r' | grep -E 'Status' | head -1
sleep 8
dump ev/lucidp-ui-before.xml
XY=$(python3 /tmp/node.py ev/lucidp-ui-before.xml 'START THE ISLAND')
if [ -z "$XY" ]; then echo "FAIL: no START THE ISLAND control on the first screen"; exit 1; fi
echo "    tapping START THE ISLAND at ${XY% *},${XY#* }"
adb shell input tap ${XY% *} ${XY#* }
sleep 8
adb exec-out screencap -p > ev/lucidp-started.png 2>/dev/null || true

echo "--- services the app is running (is the island a service or the activity)"
adb shell dumpsys activity services "$PKG" 2>/dev/null | grep -E "ServiceRecord|isForeground|app=|intent=|createTime" | head -12 | tr -d '\r'

echo "--- every window the app owns, with the params it was added with"
adb shell dumpsys window windows > ev/lucidp-windows.txt 2>/dev/null || true
python3 - <<'PY'
import re
text = open('ev/lucidp-windows.txt', encoding='utf-8', errors='replace').read()
blocks = re.split(r'\n(?=  Window #)', text)
for b in blocks:
    if 'dev.lucid.island' not in b:
        continue
    head = b.strip().splitlines()[0]
    print('  ' + head.strip()[:110])
    for line in b.splitlines()[1:]:
        s = line.strip()
        if re.match(r'(ty|fl|gr|w=|h=|fmt|pflg|mAttrs|mFrame|frame=|mOwnerUid|isOnScreen|mHasSurface|mViewVisibility|mHidden|mPolicyVisibility)', s):
            print('      ' + s[:120])
PY

echo "--- the window's type in words"
adb shell dumpsys window windows 2>/dev/null | grep -F "$PKG" -A40 | grep -oE 'ty=[A-Z_]+|ty=[0-9]+' | sort | uniq -c | head

echo "--- the app's own log about the window"
# Three states, not two. A pidof that comes back empty is not "the island is not running" - it is a read
# that told us nothing, and an empty read printed as a verdict is how a row says the app is absent when
# the truth is that the process list was not readable. So the read is bounded and retried, what it
# returned is printed, and when it never returns a pid the row stops as could-not-measure (3).
_pid_read() { adb shell pidof "$PKG" 2>&1 | tr -d '\r'; }
PID=""; PID_ERR=""
for _try in 1 2 3 4 5; do
  PID_ERR="$(_pid_read || true)"
  PID="$(printf '%s' "$PID_ERR" | tr -d '[:space:]')"
  case "$PID" in
    ''|*[!0-9]*) PID=""; sleep 2 ;;
    *) break ;;
  esac
done
echo "pidof $PKG returned: ${PID_ERR:-<empty>}"
if [ -z "$PID" ]; then
  echo "COULD-NOT-MEASURE: pidof returned no pid in 5 reads over about 8 seconds, so whether the app is"
  echo "                   running was not measured. This is not 'the island is not running': nothing here"
  echo "                   could see the process list, and the row's verdict would be a guess."
  exit 3
fi
adb logcat -d --pid="$PID" 2>&1 | grep -viE 'nativeloader|GraphicsEnvironment|CompatibilityChange' | tail -30 || true

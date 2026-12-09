#!/bin/bash
# The island meets a device for the first time.
#
# The lane proved with Robolectric that the service calls WindowManager.addView with type 2038 and
# content-wrapping params. No emulator has drawn it. This drives the four things that only a device
# can answer, in the lane's own log vocabulary:
#   1. the overlay is added at all: "overlay.added type=2038 ... width=wrap_content"
#   2. the window manager agrees: one window from the package, ty=APPLICATION_OVERLAY
#   3. it survives the app losing focus: the same window is still there over Settings
#   4. it does not eat what is beside it, and it does take what is on it: a Settings row takes a tap
#      outside the pill, and a tap on the pill brings LUCID forward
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
    hits.append('%d %d %d %d' % (int(l), int(t), int(r), int(bo)))
if hits:
    print(hits[idx] if -len(hits) <= idx < len(hits) else hits[0])
PY

dump() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true; adb shell cat /sdcard/ui.xml 2>/dev/null > "$1" || true; }
focus() { adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1 | tr -d '\r'; }

# The package's own windows, with the type each was added with, and the frame of the overlay.
app_windows() {
  adb shell dumpsys window windows > ev/isl-windows.txt 2>/dev/null || true
  python3 - <<'PY'
import re
try:
    t = open('ev/isl-windows.txt', encoding='utf-8', errors='replace').read()
except Exception:
    print('    (no window dump)'); raise SystemExit(0)
for m in re.finditer(r'(?m)^\s*Window #\d+.*$', t):
    seg = t[m.start():m.start()+3000]
    if 'dev.lucid.island' not in seg:
        continue
    ty = re.search(r'ty=([A-Z_0-9]+)', seg)
    fr = re.search(r'mFrame=\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]', seg)
    print('    %s  ty=%s  frame=%s' % (m.group(0).strip()[:78], ty.group(1) if ty else '?', fr.group(0) if fr else 'none'))
PY
}

overlay_frame() { # prints "l t r b" of the package's APPLICATION_OVERLAY window, if there is one
  python3 - <<'PY'
import re
t = open('ev/isl-windows.txt', encoding='utf-8', errors='replace').read()
for m in re.finditer(r'(?m)^\s*Window #\d+.*$', t):
    seg = t[m.start():m.start()+3000]
    if 'dev.lucid.island' not in seg or 'ty=APPLICATION_OVERLAY' not in seg:
        continue
    fr = re.search(r'mFrame=\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]', seg)
    if fr:
        print(fr.group(1), fr.group(2), fr.group(3), fr.group(4)); break
PY
}

echo "--- clearing the log so the island's own lines are the only ones in it"
adb logcat -c >/dev/null 2>&1 || true

echo "--- the permission the app can see, before it starts"
adb shell appops set "$PKG" SYSTEM_ALERT_WINDOW allow
adb shell appops get "$PKG" SYSTEM_ALERT_WINDOW 2>/dev/null | tr -d '\r' || true

echo "--- launch and press start"
adb shell am force-stop "$PKG"; sleep 2
adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r' | grep -E 'Status' | head -1
sleep 8
adb exec-out screencap -p > ev/isl-1-app.png 2>/dev/null || true
dump ev/isl-ui-app.xml
echo "    the controls the app draws:"
python3 - <<'PY'
import xml.etree.ElementTree as ET
for n in ET.parse('ev/isl-ui-app.xml').getroot().iter('node'):
    t = (n.get('text') or '') or (n.get('content-desc') or '')
    if t.strip(): print('      %-30s %s' % (t.strip()[:30], n.get('bounds')))
PY
XY=$(python3 /tmp/node.py ev/isl-ui-app.xml 'START THE ISLAND')
if [ -z "$XY" ]; then echo "FAIL: no START THE ISLAND control on the first screen"; exit 1; fi
set -- $XY
CX=$(( ($1 + $3) / 2 )); CY=$(( ($2 + $4) / 2 ))
echo "    tapping START THE ISLAND at $CX,$CY"
adb shell input tap "$CX" "$CY"
sleep 8
adb exec-out screencap -p > ev/isl-2-started.png 2>/dev/null || true

echo "--- the island's own log lines"
adb logcat -d -s LucidIsland 2>/dev/null | tr -d '\r' | tail -30

echo "--- the windows the package owns now"
app_windows
echo "--- focused window: $(focus)"

echo "--- Settings in front: does the island survive losing focus"
adb shell am start -W -n com.android.settings/.Settings 2>&1 | tr -d '\r' | grep -E 'Status' | head -1
sleep 5
adb exec-out screencap -p > ev/isl-3-over-settings.png 2>/dev/null || true
app_windows
echo "    focused window: $(focus)"

echo "--- TAP BESIDE the pill: a Settings row, which is outside the island's frame"
XY=$(dump ev/isl-ui-settings.xml; python3 /tmp/node.py ev/isl-ui-settings.xml 'Battery')
if [ -z "$XY" ]; then echo "    (no Battery row; tapping a quarter down the screen)"; adb shell input tap 540 900; else
  set -- $XY; CX=$(( ($1 + $3) / 2 )); CY=$(( ($2 + $4) / 2 ))
  echo "    tapping the Battery row at $CX,$CY"
  adb shell input tap "$CX" "$CY"
fi
sleep 5
adb exec-out screencap -p > ev/isl-4-tap-beside.png 2>/dev/null || true
echo "    focused window after the tap beside: $(focus)"
dump ev/isl-ui-after-beside.xml
python3 - <<'PY'
import xml.etree.ElementTree as ET
for n in ET.parse('ev/isl-ui-after-beside.xml').getroot().iter('node'):
    t = (n.get('text') or '') or (n.get('content-desc') or '')
    if t.strip(): print('      %s' % t.strip()[:50])
PY

echo "--- TAP ON the pill"
app_windows
FR=$(overlay_frame)
if [ -n "$FR" ]; then
  set -- $FR; IX=$(( ($1 + $3) / 2 )); IY=$(( ($2 + $4) / 2 ))
  echo "    the island's frame is [$1,$2][$3,$4]; tapping its centre $IX,$IY"
else
  echo "    no APPLICATION_OVERLAY window to tap; tapping where a pill would sit, 540,240"
  IX=540; IY=240
fi
adb shell input tap "$IX" "$IY"
sleep 5
adb exec-out screencap -p > ev/isl-5-tap-on-pill.png 2>/dev/null || true
echo "    focused window after the tap on the pill: $(focus)"
adb logcat -d -s LucidIsland 2>/dev/null | tr -d '\r' | tail -12

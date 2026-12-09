#!/bin/bash
# Two things about the island that only a device answers.
#
# 1. THE PILL, TAPPED WHILE IT IS DRAWN. The last run tapped it while the window manager had it
#    hidden, so that tap proved nothing. This taps it over the app's own page, where the pill is
#    visibly on screen, and reports whether LUCID comes forward and what the app logs.
# 2. THE CLOCK. The status bar read 11:33 while the pill read 23:33 - two formats in one frame. The
#    device is switched between 12-hour and 24-hour here and the pill is captured in each, because
#    a bug that hides on whichever setting the emulator defaults to is not a bug that is fixed.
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

island_window() { # prints the island window's state and its attrs, one line each
  adb shell dumpsys window windows > ev/tap-windows.txt 2>/dev/null || true
  python3 - <<'PY'
import re
t = open('ev/tap-windows.txt', encoding='utf-8', errors='replace').read()
for m in re.finditer(r'(?m)^\s*Window #\d+.*$', t):
    seg = t[m.start():m.start()+2000]
    if 'dev.lucid.island' not in seg or 'ty=APPLICATION_OVERLAY' not in seg:
        continue
    print('      ' + m.group(0).strip()[:80])
    for key in ('mAttrs', 'mViewVisibility', 'mPolicyVisibility', 'isVisible', 'mHasSurface', 'mDrawState'):
        hit = re.search(r'^\s*(' + key + r'[^\n]*)', seg, re.M)
        if hit:
            print('        ' + hit.group(1).strip()[:130])
    break
PY
}

echo "--- clock setting before anything: $(adb shell settings get system time_12_24 2>/dev/null | tr -d '\r') (12 or 24; null = the device default)"
echo "--- the status bar's own reading: $(adb shell date +%H:%M 2>/dev/null | tr -d '\r') in 24-hour terms"

echo "--- start the island"
adb logcat -c >/dev/null 2>&1 || true
adb shell appops set "$PKG" SYSTEM_ALERT_WINDOW allow
adb shell am force-stop "$PKG"; sleep 2
adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r' | grep -E 'Status' | head -1
sleep 8
dump ev/tap-ui-app.xml
XY=$(python3 /tmp/node.py ev/tap-ui-app.xml 'START THE ISLAND')
if [ -z "$XY" ]; then echo "FAIL: no START THE ISLAND control"; exit 1; fi
set -- $XY
echo "    tapping START THE ISLAND at $(( ($1+$3)/2 )),$(( ($2+$4)/2 ))"
adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 ))
sleep 8
adb exec-out screencap -p > ev/tap-1-pill-visible.png 2>/dev/null || true
echo "--- the island window while the app is in front:"
island_window
adb logcat -d -s LucidIsland 2>/dev/null | tr -d '\r' | tail -6

echo "=== 1. TAP THE PILL WHILE IT IS DRAWN"
echo "--- focus before the tap: $(focus)"
adb shell input tap 540 217
sleep 5
echo "--- focus after tapping the pill: $(focus)"
adb exec-out screencap -p > ev/tap-2-after-pill-tap.png 2>/dev/null || true
echo "--- what the app logged for the tap:"
adb logcat -d -s LucidIsland 2>/dev/null | tr -d '\r' | tail -12
echo "--- the window after the tap:"
island_window

echo "=== 2. THE CLOCK IN BOTH FORMATS"
for mode in 24 12; do
  adb shell settings put system time_12_24 "$mode" >/dev/null 2>&1 || true
  echo "--- time_12_24=$mode; the device now reads $(adb shell date +%H:%M 2>/dev/null | tr -d '\r') / $(adb shell date +%I:%M 2>/dev/null | tr -d '\r')"
  # restart the app and the island so the pill reads the clock again
  adb shell am force-stop "$PKG"; sleep 2
  adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r' | grep -E 'Status' | head -1
  sleep 7
  dump "ev/tap-ui-$mode.xml"
  XY=$(python3 /tmp/node.py "ev/tap-ui-$mode.xml" 'START THE ISLAND')
  if [ -n "$XY" ]; then set -- $XY; adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 )); fi
  sleep 7
  adb exec-out screencap -p > "ev/tap-3-clock-$mode.png" 2>/dev/null || true
  dump "ev/tap-ui-clock-$mode.xml"
  echo "    the pill in ${mode}-hour mode, as text on the screen:"
  tr '>' '>\n' < "ev/tap-ui-clock-$mode.xml" | grep -oE 'text="[^"]+"' | grep -v 'text=""' | head -12
done

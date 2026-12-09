#!/bin/bash
# Al-Hayat 2.5.0 (f81c58cc): the four things only a device can answer.
#
#   1. gesture navigation, and all four tabs switched by their centres
#   2. the microphone dialog, with the focused window printed at the instant it appears
#   3. refusal: one line and one settings button, no second dialog, and no ask again that launch
#   4. allowed: the push-to-talk strip stays across tabs and goes when the mic is pressed again
#
# The tab bar used to sit inside the gesture inset, so a tap on its centre was a home gesture - the
# centre is exactly what this presses, on a device set to gesture navigation, because that is the
# only version of this test that proves the fix.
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
    hits.append('%d %d %d %d' % (int(l), int(t), int(r), int(bo)))
if hits:
    print(hits[idx] if -len(hits) <= idx < len(hits) else hits[0])
PY

dump() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true; adb shell cat /sdcard/ui.xml 2>/dev/null > "$1" || true; }
focus() { adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1 | tr -d '\r'; }
say() { dump "$1"; python3 - "$1" <<'PY'
import sys, xml.etree.ElementTree as ET
try:
    for n in ET.parse(sys.argv[1]).getroot().iter('node'):
        t = (n.get('text') or '') or (n.get('content-desc') or '')
        if t.strip(): print('      %-44s %s' % (t.strip()[:44], n.get('bounds')))
except Exception as e:
    print('      (no screen to read)')
PY
}

# tap_any <labels...> <dump>: tap the centre of the first label that is on the screen.
tap_any() {
  local where="${@: -1}" label xy
  for label in "${@:1:$#-1}"; do
    dump "$where"
    xy=$(python3 /tmp/node.py "$where" "$label")
    if [ -n "$xy" ]; then
      set -- $xy
      local cx=$(( ($1 + $3) / 2 )) cy=$(( ($2 + $4) / 2 ))
      echo "      tapping \"$label\" at $cx,$cy"
      adb shell input tap "$cx" "$cy"
      return 0
    fi
  done
  echo "      (none of: ${*:1:$#-1})"
  return 1
}

echo "=== 1. GESTURE NAVIGATION"
adb shell cmd overlay enable com.android.internal.systemui.navbar.gestural >/dev/null 2>&1 || true
sleep 3
echo "    navigation_mode is now: $(adb shell settings get secure navigation_mode 2>/dev/null | tr -d '\r') (2 = gesture)"

adb shell am force-stop "$PKG"; sleep 2
adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r' | grep -E 'Status' | head -1
sleep 8
adb exec-out screencap -p > ev/g-1-first.png 2>/dev/null || true
say ev/g-ui-first.xml

echo "--- enter the room"
tap_any 'class:android.widget.EditText' ev/g-ui-field.xml || tap_any 'Your name' 'اسمك' ev/g-ui-field.xml || true
sleep 2
adb shell input text "Mina"
sleep 2
tap_any 'Enter' 'دخول' ev/g-ui-enter.xml || true
sleep 12
adb exec-out screencap -p > ev/g-2-room.png 2>/dev/null || true
echo "    focused window: $(focus)"
say ev/g-ui-room.xml

echo "--- the four tabs, each tapped at its own centre, on gesture navigation"
for pair in "Code:الكود" "Class:الفصل" "Chat:الشات" "Explain:اشرح"; do
  en=${pair%%:*}; ar=${pair##*:}
  echo "  -- $en"
  if tap_any "$en" "$ar" "ev/g-ui-tab-$en.xml"; then
    sleep 4
    adb exec-out screencap -p > "ev/g-3-tab-$en.png" 2>/dev/null || true
    echo "     focused window after the tap: $(focus)"
    say "ev/g-ui-tab-$en-after.xml"
  fi
done

echo "=== 2. THE MICROPHONE DIALOG"
echo "--- back to the code tab and press the mic"
tap_any 'Code' 'الكود' ev/g-ui-back-code.xml || true
sleep 4
say ev/g-ui-code.xml
MICOK=0
for label in 'mic' 'Mic' 'المايك' 'record' 'voice' 'الصوت'; do
  if tap_any "$label" ev/g-ui-mic.xml; then MICOK=1; break; fi
done
if [ "$MICOK" = 0 ]; then
  # The button is in the top bar; if it has no accessible name, press the top bar's right-hand
  # button rather than give up, and say that is what happened.
  echo "      no named mic control; pressing the top bar's last button"
  dump ev/g-ui-topbar.xml
  XY=$(python3 - <<'PY'
import xml.etree.ElementTree as ET
best=None
for n in ET.parse('ev/g-ui-topbar.xml').getroot().iter('node'):
    if n.get('class') != 'android.widget.Button':
        continue
    b=n.get('bounds') or ''
    try:
        l,t=b.split('][')[0].strip('[').split(','); r,bo=b.split('][')[1].strip(']').split(',')
    except Exception: continue
    if int(t) < 700 and (best is None or int(l) > best[0]): best=(int(l),int(t),int(r),int(bo))
if best: print(best[0],best[1],best[2],best[3])
PY
)
  if [ -n "$XY" ]; then set -- $XY; adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 )); fi
fi
sleep 3
adb exec-out screencap -p > ev/g-4-mic-dialog.png 2>/dev/null || true
echo "    focused window at the instant of the request: $(focus)"
adb shell dumpsys window 2>/dev/null | grep -E "GrantPermissionsActivity|permissioncontroller" | head -2 | tr -d '\r'
say ev/g-ui-dialog.xml

echo "=== 3. REFUSAL"
tap_any 'class:android.widget.Button' ev/g-ui-refuse.xml -1 2>/dev/null || tap_any "Don't allow" 'رفض' ev/g-ui-refuse.xml || true
sleep 5
adb exec-out screencap -p > ev/g-5-refused.png 2>/dev/null || true
echo "    focused window after refusing: $(focus)"
say ev/g-ui-refused.xml

echo "--- relaunch: does it ask again that launch"
adb shell am force-stop "$PKG"; sleep 3
adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r' | grep -E 'Status' | head -1
sleep 10
adb exec-out screencap -p > ev/g-6-relaunch.png 2>/dev/null || true
say ev/g-ui-relaunch.xml
tap_any 'Code' 'الكود' ev/g-ui-relaunch-code.xml || true
sleep 3
for label in 'mic' 'Mic' 'المايك' 'voice' 'الصوت'; do tap_any "$label" ev/g-ui-relaunch-mic.xml && break; done || true
sleep 5
adb exec-out screencap -p > ev/g-7-relaunch-press.png 2>/dev/null || true
echo "    focused window after pressing it again: $(focus)"
say ev/g-ui-relaunch-after.xml

echo "=== 4. ALLOWED: the strip, and the tabs under it"
adb shell pm grant "$PKG" android.permission.RECORD_AUDIO 2>&1 | head -1
adb shell am force-stop "$PKG"; sleep 3
adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r' | grep -E 'Status' | head -1
sleep 10
tap_any 'Code' 'الكود' ev/g-ui-allow-code.xml || true
sleep 3
for label in 'mic' 'Mic' 'المايك' 'voice' 'الصوت'; do tap_any "$label" ev/g-ui-allow-mic.xml && break; done || true
sleep 5
adb exec-out screencap -p > ev/g-8-strip.png 2>/dev/null || true
say ev/g-ui-strip.xml
for pair in "Class:الفصل" "Chat:الشات" "Explain:اشرح"; do
  en=${pair%%:*}; ar=${pair##*:}
  tap_any "$en" "$ar" "ev/g-ui-strip-$en.xml" || continue
  sleep 4
  adb exec-out screencap -p > "ev/g-9-strip-$en.png" 2>/dev/null || true
  echo "  -- strip on $en:"; say "ev/g-ui-strip-$en-after.xml"
done
echo "--- press the mic again: the strip should go"
for label in 'mic' 'Mic' 'المايك' 'voice' 'الصوت'; do tap_any "$label" ev/g-ui-strip-off.xml && break; done || true
sleep 4
adb exec-out screencap -p > ev/g-10-strip-off.png 2>/dev/null || true
say ev/g-ui-strip-off-after.xml

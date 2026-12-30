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

# Every tab, tapped at the centre of its own bounds in the tree that is about to be pressed, with
# the gap under the bar printed each time. The gap is the number the gesture-inset fix is judged
# on, and reading the tab's own bounds is what stops a layout change leaving a stale tap behind.
tabs_pass() {
  local tag="$1" here en cx cy l t r b gap
  here=$(dirname "$0")
  dump "ev/g-ui-tabs-$tag.xml"
  python3 "$here/tabs.py" "ev/g-ui-tabs-$tag.xml" > "ev/g-tabs-$tag.txt" 2>/dev/null || true
  cat "ev/g-tabs-$tag.txt"
  while read -r en cx cy l t r b gap; do
    [ -n "$en" ] || continue
    if [ "${cx:-}" = MISS ]; then
      echo "  -- $en: NOT IN THE TREE, so it was not tapped"
      continue
    fi
    echo "  -- $en: tapping its own centre $cx,$cy (bounds [$l,$t][$r,$b], gap under the bar $gap px)"
    adb shell input tap "$cx" "$cy"
    sleep 3
    adb exec-out screencap -p > "ev/g-3-tab-$tag-$en.png" 2>/dev/null || true
    dump "ev/g-ui-tab-$tag-$en-after.xml"
    echo "     focused window after the tap: $(focus)"
    python3 "$here/tabs.py" "ev/g-ui-tab-$tag-$en-after.xml" 2>/dev/null | sed 's/^/     now: /'
  done < "ev/g-tabs-$tag.txt"
}

echo "=== 1. GESTURE NAVIGATION"
adb shell cmd overlay enable com.android.internal.systemui.navbar.gestural >/dev/null 2>&1 || true
sleep 3
echo "    navigation_mode is now: $(adb shell settings get secure navigation_mode 2>/dev/null | tr -d '\r') (2 = gesture)"

# The notifications dialog fires on entering the room and then sits in front of everything that
# follows. It is not one of the four questions, so it must not exist in this run: grant it up front
# and prove it is gone before the first capture, because every answer below is void if it stays.
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS 2>&1 | head -1
adb shell am force-stop "$PKG"; sleep 2
adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r' | grep -E 'Status' | head -1
sleep 8
adb exec-out screencap -p > ev/g-1-first.png 2>/dev/null || true
if focus | grep -q GrantPermissionsActivity; then
  echo "      NOTE: a system permission dialog is in front before anything was asked for."
  echo "      Its text is in ev/g-ui-first-dialog.xml; it is not one of the four questions."
  dump ev/g-ui-first-dialog.xml
fi
say ev/g-ui-first.xml

echo "--- enter the room"
tap_any 'class:android.widget.EditText' ev/g-ui-field.xml || tap_any 'Your name' 'اسمك' ev/g-ui-field.xml || echo "  NOT MEASURED: no name field on this screen, by class or by either label"
sleep 2
type_into_focused "Mina" "the name field" ev/g-ui-field.xml
sleep 2
tap_any 'Enter' 'دخول' ev/g-ui-enter.xml || true
sleep 12
adb exec-out screencap -p > ev/g-2-room.png 2>/dev/null || true
echo "    focused window: $(focus)"
say ev/g-ui-room.xml

echo "--- the four tabs, each tapped at its own centre, on gesture navigation"
# The tab bar used to sit inside the gesture inset, so this is the step the whole run exists for:
# read the bar out of the tree, tap each tab's own centre, and print the gap under it every time.
tabs_pass "1"

echo "=== 2. THE MICROPHONE DIALOG"
# A permission that an earlier install of the same package was granted never asks again, so the
# dialog this step looks for would be missing for a reason that has nothing to do with the app.
# Revoking force-stops the app, so relaunch after it and print what the permission now reads.
adb shell pm revoke "$PKG" android.permission.RECORD_AUDIO 2>&1 | head -1
adb shell pm clear-permission-flags "$PKG" android.permission.RECORD_AUDIO user-set user-fixed 2>&1 | head -1
echo "    RECORD_AUDIO now: $(adb shell dumpsys package "$PKG" 2>/dev/null | grep -m1 'RECORD_AUDIO' | tr -d '\r')"
adb shell am force-stop "$PKG"; sleep 2
adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r' | grep -E 'Status' | head -1
sleep 10
echo "--- back to the code tab and press the mic"
tap_any 'Code' 'الكود' ev/g-ui-back-code.xml || true
sleep 4
say ev/g-ui-code.xml
MICOK=0
for label in 'الصوت' 'mic' 'Mic' 'المايك' 'record' 'voice'; do
  if tap_any "$label" ev/g-ui-mic.xml; then MICOK=1; break; fi
done
if [ "$MICOK" = 0 ]; then
  # The last run pressed the top bar's last button when it found no named mic control. That button
  # is the menu, so it opened a menu and then reported on the menu. Nothing is pressed now.
  echo "      NOT PROVEN: no control named for the microphone was found, and nothing else was pressed"
  dump ev/g-ui-topbar.xml
fi
sleep 3
adb exec-out screencap -p > ev/g-4-mic-dialog.png 2>/dev/null || true
echo "    focused window at the instant of the request: $(focus)"
adb shell dumpsys window 2>/dev/null | grep -E "GrantPermissionsActivity|permissioncontroller" | head -2 | tr -d '\r'
say ev/g-ui-dialog.xml

echo "=== 3. REFUSAL"
if tap_any "Don't allow" "Don’t allow" 'رفض' ev/g-ui-refuse.xml; then
  echo "      refused with the dialog's own refuse button"
else
  echo "      REFUSAL NOT PROVEN: no refuse button was found, and nothing else was pressed."
  echo "      (tapping the first Button in the dialog is the Allow button - that is what the last run did)"
fi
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
# A strip that exists only while listening is gone by the time a five second wait is over, so the
# first read is early and the second is late: absence at both is the finding, absence at one is not.
sleep 0.4
adb exec-out screencap -p > ev/g-8-strip-early.png 2>/dev/null || true
say ev/g-ui-strip-early.xml
sleep 3
adb exec-out screencap -p > ev/g-8-strip.png 2>/dev/null || true
say ev/g-ui-strip.xml
for pair in "Class:الفصل" "Chat:الشات" "Explain:اشرح"; do
  en=${pair%%:*}; ar=${pair##*:}
  tap_any "$en" "$ar" "ev/g-ui-strip-$en.xml" || continue
  sleep 4
  adb exec-out screencap -p > "ev/g-9-strip-$en.png" 2>/dev/null || true
  echo "  -- strip on $en:"; say "ev/g-ui-strip-$en-after.xml"
  # the strip must not move the bar: the gap is measured again with the strip up
  python3 tools/smoke/tabs.py "ev/g-ui-strip-$en-after.xml" 2>/dev/null | sed 's/^/     gap: /'
done
echo "--- press the mic again: the strip should go"
for label in 'الصوت' 'mic' 'Mic' 'المايك' 'voice'; do tap_any "$label" ev/g-ui-strip-off.xml && break; done || true
sleep 4
adb exec-out screencap -p > ev/g-10-strip-off.png 2>/dev/null || true
say ev/g-ui-strip-off-after.xml

problems_verdict

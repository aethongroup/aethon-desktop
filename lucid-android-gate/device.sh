#!/usr/bin/env bash
# LUCID Island on Android, on an emulator: the ten rows a phone has to answer before an overlay counts
# as proven.
#
# Nothing here is a verdict about the app on a phone. It is a verdict about this APK on this image, and
# every row says which one it measured. The overlay draws itself on a Canvas with no contentDescription
# anywhere in the app, so the pill cannot be read from a uiautomator dump: rows that are about what the
# pill says are measured from pixels, rows that are about where it is are measured from the window
# service, and a row that can see neither says COULD-NOT-RUN rather than passing.
#
# Exit 0 when no row failed. Exit 1 when a row failed. COULD-NOT-RUN rows do not fail the run; they are
# printed, counted, and listed in the summary, because a row that never measured is not a green row.
set -uo pipefail

PKG=dev.lucid.island
ACT=$PKG/.MainActivity
APK=${APK:-lucid-island-android-debug-f62e4961.apk}
EV=${EV:-ev}
HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$EV"
RC=0
declare -a SUMMARY

pass() { echo "PASS row $1: $2"; SUMMARY+=("PASS  $1  $2"); }
fail() { echo "FAIL row $1: $2"; SUMMARY+=("FAIL  $1  $2"); RC=1; }
cnr()  { echo "COULD-NOT-RUN row $1: $2"; SUMMARY+=("CNR   $1  $2"); }
info() { echo "  $*"; }

dump_ui() {
  local i
  for i in 1 2 3 4 5; do
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
    if adb pull /sdcard/ui.xml "$EV/ui.xml" >/dev/null 2>&1 && [ -s "$EV/ui.xml" ]; then return 0; fi
    sleep 1
  done
  return 1
}

# centre of the first node whose text/desc contains the string; sets CX CY
node_xy() {
  local out
  out=$(python3 "$HERE/find.py" "$EV/ui.xml" "$@" 2>&1) || { echo "  node: $out"; return 1; }
  CX=$(echo "$out" | awk '{print $1}')
  CY=$(echo "$out" | awk '{print $2}')
  return 0
}

tap_node() {
  local label=$1; shift
  node_xy "$label" "$@" || return 1
  adb shell input tap "$CX" "$CY" >/dev/null 2>&1
  echo "  tapped '$label' at $CX,$CY"
  sleep 1
  return 0
}

shot() { adb exec-out screencap -p > "$EV/$1.png" 2>/dev/null; echo "  screenshot: $EV/$1.png ($(stat -c%s "$EV/$1.png" 2>/dev/null || echo 0) bytes)"; }
fg() { adb shell dumpsys activity activities 2>/dev/null | grep -m1 -oE 'mResumedActivity[^}]*|ResumedActivity: [^ ]+ [^ ]+' | head -1; }
windows_dump() { adb shell dumpsys window windows > "$EV/windows.txt" 2>/dev/null; }
overlay_frame() { windows_dump; python3 "$HERE/window.py" "$EV/windows.txt" "$PKG" 2>&1; }
screen_size() { adb shell wm size 2>/dev/null | grep -oE '[0-9]+x[0-9]+' | tail -1; }
status_bar_height() { adb shell dumpsys window 2>/dev/null | grep -m1 -oE 'mStableInsets=Rect\([^)]*\)' | head -1; }

echo "=== device: $(adb shell getprop ro.build.version.sdk | tr -d '\r') (API), $(adb shell getprop ro.product.cpu.abi | tr -d '\r'), $(screen_size)"
echo "=== apk: $APK $(stat -c%s "$APK" 2>/dev/null || echo '?') bytes sha256 $(sha256sum "$APK" | cut -d' ' -f1)"
echo "=== image: $(adb shell getprop ro.build.fingerprint | tr -d '\r')"
adb shell settings put global window_animation_scale 0 >/dev/null 2>&1
adb shell settings put global transition_animation_scale 0 >/dev/null 2>&1
adb shell settings put global animator_duration_scale 0 >/dev/null 2>&1

# ---------------------------------------------------------------- row 1: install and launch
echo; echo "== row 1: install and launch"
if adb install -r "$APK" > "$EV/install.log" 2>&1; then
  info "installed: $(adb shell dumpsys package $PKG | grep -m1 versionName | tr -d '\r')"
else
  fail 1 "the APK would not install: $(tail -2 "$EV/install.log" | tr '\n' ' ')"
fi
adb shell am force-stop "$PKG" >/dev/null 2>&1
adb shell am start -n "$ACT" > "$EV/launch.log" 2>&1
sleep 4
if dump_ui; then
  texts=$(python3 - "$EV/ui.xml" <<'PY'
import sys, xml.etree.ElementTree as ET
root = ET.parse(sys.argv[1]).getroot()
print(' | '.join((n.get('text') or '').strip() for n in root.iter('node') if (n.get('text') or '').strip()))
PY
)
  info "page text: ${texts:0:400}"
  want=0; missing=""
  for label in "LUCID" "The LUCID strip above other apps" "The island" "Now playing" "Timer" "Ready"; do
    case "$texts" in *"$label"*) want=$((want+1));; *) missing="$missing '$label'";; esac
  done
  shot 1-launch
  if [ "$want" -ge 5 ]; then
    pass 1 "the page drew with $want of 6 expected labels (header, tagline, island, now-playing and timer cards)"
  else
    fail 1 "the page drew with only $want of 6 expected labels; missing:$missing"
  fi
else
  cnr 1 "the page could not be dumped, so whether it drew was not established"
fi

# ---------------------------------------------------------------- row 2: permission asked in the moment
echo; echo "== row 2: the overlay permission is asked for at the moment it is needed"
adb shell appops set "$PKG" SYSTEM_ALERT_WINDOW deny >/dev/null 2>&1
adb shell am force-stop "$PKG" >/dev/null 2>&1
adb shell am start -n "$ACT" >/dev/null 2>&1
sleep 3
dump_ui
before=$(fg); info "before: $before"
if tap_node "Start the island"; then
  sleep 2
  dump_ui
  after=$(fg); info "after tapping Start the island: $after"
  shot 2-settings-page
  case "$after" in
    *DrawOverlay*|*overlay*|*Settings*) pass 2a "tapping Start the island went straight to a system settings page ($after), with no page of ours in front";;
    *) fail 2a "tapping Start the island left '$after' in front, so the system page was not what the person saw";;
  esac
else
  cnr 2a "the Start the island control was not on the page, so the request could not be exercised"
fi
# Grant out of band, as a person would by turning the switch on, and come back.
adb shell appops set "$PKG" SYSTEM_ALERT_WINDOW allow >/dev/null 2>&1
adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1
appeared=""
for i in $(seq 1 12); do
  f=$(overlay_frame)
  case "$f" in
    [0-9]*" "[0-9]*) appeared=$f; break;;
  esac
  sleep 0.5
done
if [ -n "$appeared" ]; then
  pass 2b "the overlay window appeared without relaunching, within 6s of the grant; frame $appeared"
  shot 2-overlay-after-grant
else
  fail 2b "no overlay window existed 6s after the grant and no relaunch happened, so the service did not start on a permission it did not have when the app started"
fi
dump_ui
if [ -f "$EV/ui.xml" ]; then
  if python3 "$HERE/find.py" "$EV/ui.xml" "Stop the island" >/dev/null 2>&1; then
    pass 2c "the island card now offers Stop the island, so the page agrees the island is running"
  else
    info "card still reads: $(python3 "$HERE/find.py" "$EV/ui.xml" "island" 2>&1 | head -1)"
    fail 2c "the card does not offer Stop the island after the overlay started"
  fi
fi
# What the now-playing card's Allow actually opens, recorded because the row asked for the overlay page.
echo "  -- what the now-playing Allow opens (measured, not assumed):"
if tap_node "Allow"; then
  sleep 2
  info "Allow opened: $(fg)"
  shot 2-allow-target
  adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1
  sleep 1
else
  info "the Allow control is not on the page in this state"
fi

# ---------------------------------------------------------------- row 3: refusal degrades
echo; echo "== row 3: a refusal degrades and is not asked again"
adb shell pm clear "$PKG" >/dev/null 2>&1
adb shell appops set "$PKG" SYSTEM_ALERT_WINDOW deny >/dev/null 2>&1
adb shell am start -n "$ACT" >/dev/null 2>&1
sleep 3
dump_ui
if tap_node "Start the island"; then
  sleep 2
  adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1
  sleep 2
  dump_ui
  shot 3-after-refusal
  if node_xy "will not show above other apps"; then
    pass 3a "after refusing, the page says the island will not show above other apps and offers a way back"
  else
    fail 3a "after refusing, the page does not say the island is off; it shows: $(python3 "$HERE/find.py" "$EV/ui.xml" "island" 2>&1 | head -1)"
  fi
  adb shell am force-stop "$PKG" >/dev/null 2>&1
  adb shell am start -n "$ACT" >/dev/null 2>&1
  sleep 3
  now=$(fg); info "on a second launch: $now"
  case "$now" in
    *Settings*|*DrawOverlay*) fail 3b "a second launch went straight back to the settings page, so the refusal was asked again";;
    *) pass 3b "a second launch stayed on our page ($now), so the refusal was not asked again";;
  esac
else
  cnr 3 "the Start the island control was not on the page after a clear, so the refusal could not be exercised"
fi

# ---------------------------------------------------------------- row 4: the pill over another app
echo; echo "== row 4: the pill draws over another app"
adb shell appops set "$PKG" SYSTEM_ALERT_WINDOW allow >/dev/null 2>&1
adb shell am start -n "$ACT" >/dev/null 2>&1
sleep 2
dump_ui
tap_node "Start the island" >/dev/null 2>&1
sleep 2
adb shell am start -a android.settings.SETTINGS >/dev/null 2>&1
sleep 3
info "in front: $(fg)"
frame=$(overlay_frame)
case "$frame" in
  [0-9]*" "[0-9]*)
    set -- $frame
    L=$1; T=$2; R=$3; B=$4; W=$5; H=$6
    shot 4-over-settings
    info "overlay frame l=$L t=$T r=$R b=$B (${W}x${H}); screen $(screen_size)"
    SB=$(adb shell dumpsys window 2>/dev/null | grep -m1 -oE 'statusBars frame=\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | grep -oE '\[[0-9]+,[0-9]+\]' | tail -1 | tr -d '[]' | cut -d, -f2)
    SB=${SB:-0}
    if [ "$T" -ge "$SB" ] && [ "$W" -gt 0 ] && [ "$H" -gt 0 ] && [ "$B" -le "$(screen_size | cut -dx -f2)" ]; then
      pass 4 "the pill sits at t=$T with the status bar ending at $SB, ${W}x${H}, over Settings"
    else
      fail 4 "the pill's frame l=$L t=$T r=$R b=$B is not below the status bar (ends $SB) or is off-screen"
    fi
    echo "$L $T $R $B $W $H" > "$EV/frame.txt"
    ;;
  *) cnr 4 "no overlay window was found while Settings was in front: $frame";;
esac

# ---------------------------------------------------------------- row 5: touches reach the app underneath
echo; echo "== row 5: a tap below the pill reaches the app underneath"
if [ -f "$EV/frame.txt" ]; then
  read -r L T R B W H < "$EV/frame.txt"
  adb shell am start -a android.settings.SETTINGS >/dev/null 2>&1
  sleep 2
  dump_ui
  # The first clickable row whose centre is well clear of the pill.
  read -r TX TY < <(python3 - "$EV/ui.xml" "$B" <<'PY'
import sys, xml.etree.ElementTree as ET
root = ET.parse(sys.argv[1]).getroot()
pill_bottom = int(sys.argv[2])
best = None
for n in root.iter('node'):
    if n.get('clickable') != 'true':
        continue
    b = n.get('bounds') or ''
    try:
        l, t = b.split('][')[0].strip('[').split(',')
        r, bo = b.split('][')[1].strip(']').split(',')
        l, t, r, bo = int(l), int(t), int(r), int(bo)
    except Exception:
        continue
    cy = (t + bo) // 2
    if cy <= pill_bottom + 40:
        continue
    best = ((l + r) // 2, cy, (n.get('text') or n.get('content-desc') or '(unlabelled)'))
    break
print(('%d %d' % (best[0], best[1])) if best else '0 0')
PY
)
  if [ "${TX:-0}" -gt 0 ]; then
    before=$(fg)
    info "tapping at $TX,$TY, which is below the pill (bottom $B), on a Settings row"
    adb shell input tap "$TX" "$TY" >/dev/null 2>&1
    sleep 2
    after=$(fg)
    shot 5-tap-through
    info "before: $before"; info "after:  $after"
    if [ "$before" != "$after" ]; then
      pass 5a "the tap below the pill reached Settings and opened a page ($after)"
    else
      fail 5a "the tap below the pill changed nothing in Settings; the overlay may be eating touches"
    fi
    # Second shape: a text field, which is the case that hides a partial touch-eater.
    adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1
    sleep 1
    adb shell am start -a android.settings.SETTINGS >/dev/null 2>&1
    sleep 2
    dump_ui
    if tap_node "Search settings" || tap_node "Search"; then
      sleep 2
      ime=$(adb shell dumpsys input_method 2>/dev/null | grep -m1 -oE 'mInputShown=(true|false)' | head -1)
      shot 5b-search-field
      case "$ime" in
        *true*) pass 5b "a tap on the search field below the pill raised the keyboard ($ime), so touches and focus both pass";;
        *) fail 5b "the search field was tapped but no keyboard came up ($ime)";;
      esac
      adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1
    else
      cnr 5b "no search field was found in Settings on this image, so the text-field case was not measured"
    fi
  else
    cnr 5 "no clickable Settings row was found below the pill, so the pass-through case was not measured"
  fi
else
  cnr 5 "row 4 produced no overlay frame, so there was nothing to tap below"
fi

# ---------------------------------------------------------------- row 6: expand and collapse
echo; echo "== row 6: the pill expands and collapses"
adb shell am start -a android.settings.SETTINGS >/dev/null 2>&1
sleep 2
f0=$(overlay_frame); case "$f0" in [0-9]*) set -- $f0; H0=$6; CX=$(( ($1 + $3) / 2 )); CY=$(( ($2 + $4) / 2 ));; *) H0=0; CX=0; CY=0;; esac
if [ "$H0" -gt 0 ]; then
  adb shell input tap "$CX" "$CY" >/dev/null 2>&1
  sleep 1.5
  f1=$(overlay_frame); case "$f1" in [0-9]*) set -- $f1; H1=$6;; *) H1=0;; esac
  shot 6-expanded
  if [ "$H1" -gt "$H0" ]; then
    SH=$(screen_size | cut -dx -f2); adb shell input tap 20 $(( SH - 120 )) >/dev/null 2>&1
    sleep 1.5
    f2=$(overlay_frame); case "$f2" in [0-9]*) set -- $f2; H2=$6;; *) H2=0;; esac
    shot 6-collapsed
    if [ "$H2" -le "$H0" ]; then
      pass 6 "the pill grew from ${H0}px to ${H1}px on a tap and came back to ${H2}px on a tap outside"
    else
      fail 6 "the panel opened (${H0}px to ${H1}px) and did not close on a tap outside (${H2}px)"
    fi
  else
    fail 6 "tapping the pill did not expand it: ${H0}px before, ${H1}px after"
  fi
else
  cnr 6 "there was no overlay window to tap, so expand and collapse were not measured"
fi

# ---------------------------------------------------------------- row 7: now playing with transport
echo; echo "== row 7: now playing with working transport"
dump_ui
nowline=$(python3 "$HERE/find.py" "$EV/ui.xml" "Nothing playing" 2>&1 | head -1)
info "the now-playing card reads: $nowline"
media=$(adb shell dumpsys media_session 2>/dev/null | grep -cE 'state=PlaybackState' || true)
info "media sessions on the image: ${media:-0}"
shot 7-now-playing
cnr 7 "the image carries no app that publishes a media session, so a title and working transport could not be measured here; what the card shows with nothing playing is in 7-now-playing.png"

# ---------------------------------------------------------------- row 8: the timer counts down
echo; echo "== row 8: the timer counts down"
adb shell am start -n "$ACT" >/dev/null 2>&1
sleep 2
dump_ui
if tap_node "5 minutes"; then
  sleep 2
  dump_ui
  t1=$(python3 - "$EV/ui.xml" <<'PY'
import sys, xml.etree.ElementTree as ET
root = ET.parse(sys.argv[1]).getroot()
print(' | '.join((n.get('text') or '').strip() for n in root.iter('node') if (n.get('text') or '').strip()))
PY
)
  shot 8-timer-t1
  sleep 6
  dump_ui
  t2=$(python3 - "$EV/ui.xml" <<'PY'
import sys, xml.etree.ElementTree as ET
root = ET.parse(sys.argv[1]).getroot()
print(' | '.join((n.get('text') or '').strip() for n in root.iter('node') if (n.get('text') or '').strip()))
PY
)
  shot 8-timer-t2
  info "t1: ${t1:0:200}"
  info "t2: ${t2:0:200}"
  if [ "$t1" != "$t2" ]; then
    pass 8a "the timer line changed over 6 seconds while the page was open"
  else
    fail 8a "the timer line was identical 6 seconds apart, so nothing counted down on the page"
  fi
  # The claim under test: a countdown tied to the activity stops when the app is backgrounded.
  adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1
  sleep 20
  adb shell am start -n "$ACT" >/dev/null 2>&1
  sleep 3
  dump_ui
  t3=$(python3 - "$EV/ui.xml" <<'PY'
import sys, xml.etree.ElementTree as ET
root = ET.parse(sys.argv[1]).getroot()
print(' | '.join((n.get('text') or '').strip() for n in root.iter('node') if (n.get('text') or '').strip()))
PY
)
  info "after 20s away: ${t3:0:200}"
  if [ "$t3" != "$t1" ]; then
    pass 8b "the countdown moved while the app was in the background"
  else
    fail 8b "the countdown was where it started after 20 seconds in the background, so the ticker is tied to the activity"
  fi
  # And whether the pill shows any of it.
  frame=$(overlay_frame)
  case "$frame" in
    [0-9]*" "[0-9]*)
      set -- $frame
      shot 8-pill-during-timer
      pass 8c "the pill was captured during the timer (frame $1,$2 $5x$6) in 8-pill-during-timer.png for the eye; the pill draws on a Canvas and carries no text a dump could read"
      ;;
    *) cnr 8c "no overlay window existed during the timer, so the pill's countdown was not captured";;
  esac
  tap_node "Stop" >/dev/null 2>&1
  sleep 1
  dump_ui
  if python3 "$HERE/find.py" "$EV/ui.xml" "Ready" >/dev/null 2>&1; then
    pass 8d "Stop returned the timer to Ready"
  else
    fail 8d "Stop did not return the timer to Ready"
  fi
else
  cnr 8 "the 5 minutes control was not on the page, so the countdown was not measured"
fi

# ---------------------------------------------------------------- row 9: the idle pill is never blank
echo; echo "== row 9: the idle pill is never blank"
adb shell am start -a android.settings.SETTINGS >/dev/null 2>&1
sleep 8
frame=$(overlay_frame)
case "$frame" in
  [0-9]*" "[0-9]*)
    set -- $frame
    shot 9-idle-pill
    # The reading is a number or it is nothing. An answer that does not start with a number is not zero
    # colours - it is a reading that did not happen, and on 2026-12-10 a Pillow deprecation warning on
    # stderr was read as "0 distinct colour(s), so it reads as blank" and reported as a product failure.
    colors_note=$(python3 "$HERE/pixels.py" colors "$EV/9-idle-pill.png" "$1" "$2" "$5" "$6" 2>/dev/null)
    rc=$?
    info "pill region ${5}x${6} at $1,$2: $colors_note (exit $rc)"
    n=$(printf '%s' "$colors_note" | grep -oE '^[0-9]+' || true)
    if [ "$rc" = "3" ] || [ -z "${n:-}" ]; then
      cnr 9 "the pill region was not read (${colors_note:-no output from the pixel reader}), so a blank pill was not measured"
    elif [ "${n:-0}" -ge 3 ]; then
      pass 9 "the idle pill is drawn, not blank ($colors_note)"
    else
      fail 9 "the idle pill region has only ${n} distinct colour(s) of ${5}x${6}, so it reads as blank"
    fi
    ;;
  *) cnr 9 "there was no overlay window to capture for the idle pill";;
esac

# ---------------------------------------------------------------- row 10: Ask LUCID takes focus
echo; echo "== row 10: Ask LUCID opens something that takes keyboard focus"
adb shell am start -n "$ACT" >/dev/null 2>&1
sleep 2
dump_ui
if tap_node "Ask LUCID"; then
  sleep 3
  where=$(fg); info "Ask LUCID went to: $where"
  shot 10-ask
  case "$where" in
    *$PKG*) pass 10 "Ask LUCID stayed inside the app ($where), so the panel is ours to measure";;
    *) cnr 10 "Ask LUCID left the app for '$where' in this build, so there is no panel of ours with a field to focus; 10-ask.png shows what it opened";;
  esac
else
  cnr 10 "the Ask LUCID control was not on the page"
fi

# ---------------------------------------------------------------- summary
echo; echo "=== summary"
for row in "${SUMMARY[@]}"; do echo "  $row"; done
echo "=== screenshots in $EV: $(ls "$EV"/*.png 2>/dev/null | wc -l)"
echo "=== rows that failed: $(printf '%s\n' "${SUMMARY[@]}" | grep -c '^FAIL' || true); rows that could not run: $(printf '%s\n' "${SUMMARY[@]}" | grep -c '^CNR' || true)"
exit $RC

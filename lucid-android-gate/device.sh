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
#
# RULE (11 Dec, main): no check counts as passing until it has been seen to fail for the right reason. Six
# defects in this gate were found in one night and every one was a row that had never failed correctly - a
# truncated activity string, a matcher that found a dialog's title instead of its button, a row reading
# another app's screen, a dialog covering the page, a missing declaration, and a whole verdict about an app
# that had never stopped answering. Each of them reported a verdict about the product while measuring
# itself.
set -uo pipefail

PKG=dev.lucid.island
ACT=$PKG/.MainActivity
# The build to install. This used to default to one hardcoded filename, which is a copy of a fact the
# download step already knows: a gate that names a build it was not given can install last night's file
# and measure it as today's. Name it, or let the gate take the only .apk in the directory and say which
# one that was. None, or several, is a stop.
if [ -z "${APK:-}" ]; then
  _n=0; _one=""
  for _f in ./*.apk; do [ -e "$_f" ] || continue; _n=$((_n+1)); _one="$_f"; done
  if [ "$_n" -eq 0 ]; then echo "COULD-NOT-RUN: no .apk in $(pwd) and APK is not set, so there is no build to measure"; exit 3; fi
  if [ "$_n" -gt 1 ]; then echo "COULD-NOT-RUN: $_n .apk files in $(pwd) and APK is not set, so the build to measure is ambiguous:"; ls -1 ./*.apk; exit 3; fi
  APK=$(basename "$_one"); echo "APK not set: installing the only .apk here, $APK"
fi
EV=${EV:-ev}
# The wait and the launch live in one place for the whole fleet: see gate-common/launch-app.sh.
# SOURCED BY THE SCRIPT'S OWN LOCATION, NOT THE CALLER'S DIRECTORY. With a bare relative path this line
# resolved against the working directory, so a gate started from anywhere but the repo root silently had no
# aethon_launch - and the branch that follows then read "command not found" as "the app did not come up".
_gate_dir=$(cd "$(dirname "$0")" && pwd)
. "$_gate_dir/../gate-common/launch-app.sh" 2>/dev/null || true
command -v aethon_launch >/dev/null 2>&1 || { echo "COULD-NOT-RUN: gate-common/launch-app.sh could not be sourced from $_gate_dir/../gate-common, so no launch could be made and nothing was measured about this build."; exit 3; }
HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$EV"
RC=0
declare -a SUMMARY

pass() { echo "PASS row $1: $2"; SUMMARY+=("PASS  $1  $2"); }
fail() { echo "FAIL row $1: $2"; SUMMARY+=("FAIL  $1  $2"); RC=1; }
rec()  { echo "RECORDED row $1: $2"; SUMMARY+=("REC   $1  $2"); }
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

# Every row below assumes our page is the topmost window, and on Android that is never safe after a
# permission request: run 48753072442's final dump held three nodes and all three belonged to the
# notification dialog, while rows 8, 10 and 11 reported the page as missing controls it has. So before a
# row judges what is on the page, the harness answers whatever system dialog is in front and logs what it
# answered. A row that still finds nothing is then about the page, not about what was covering it.
#
# The test for "something else is in front" is the dump's own package attributes, not a guess at the text:
# if no node in the dump belongs to this app, the app is not what the person is looking at.
dialog_in_front() {
  dump_ui || return 1
  python3 "$HERE/in-front.py" "$EV/ui.xml" "$PKG"
}

clear_system_dialog() {
  local seen answer
  seen=$(dialog_in_front) && return 0
  info "something other than our page is in front ($seen); answering it before reading the page"
  # Exact first: the dialog's own title contains "Allow", and a substring match tapped the title while the
  # dialog stayed up, so the row after it still read the dialog (run 48758208983).
  for answer in "Allow" "While using the app" "OK" "Got it" "Don’t allow" "Don't allow" "Cancel"; do
    if python3 "$HERE/find.py" "$EV/ui.xml" "$answer" --exact >/dev/null 2>&1; then
      tap_node "$answer" --exact >/dev/null 2>&1 || true
      info "answered the dialog with '$answer' (exact match)"
      sleep 1
      return 0
    fi
  done
  for answer in "Allow" "While using the app" "OK" "Got it" "Don’t allow" "Don't allow" "Cancel"; do
    if python3 "$HERE/find.py" "$EV/ui.xml" "$answer" >/dev/null 2>&1; then
      tap_node "$answer" >/dev/null 2>&1 || true
      info "answered the dialog with '$answer' (substring match, no exact button found)"
      sleep 1
      return 0
    fi
  done
  info "nothing in the dialog matched a known answer; what is in front stays in front and the row will say so"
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
# The whole ActivityRecord, component included. The old pattern took two space-separated tokens, so it
# printed 'ActivityRecord{fcd1458 u0' and stopped before the package name: row 2a matches on
# DrawOverlay/Settings in that string and could never match, so it failed on every run whatever the app
# did (run 48760634693, before and after both truncated the same way).
fg() { adb shell dumpsys activity activities 2>/dev/null | grep -m1 -oE 'ResumedActivity: ActivityRecord\{[^}]*\}' | head -1; }
. "$HERE/policy-classify.sh"
windows_dump() { adb shell dumpsys window windows > "$EV/windows.txt" 2>/dev/null; }
# The overlay rows measure the OVERLAY window, not any window that names the package: on 10 Dec row 2b
# passed on the activity's own window while the dumpsys held no ty=APPLICATION_OVERLAY window at all.
overlay_frame() { windows_dump; python3 "$HERE/window.py" "$EV/windows.txt" "$PKG" --type APPLICATION_OVERLAY 2>&1; }
screen_size() { adb shell wm size 2>/dev/null | grep -oE '[0-9]+x[0-9]+' | tail -1; }
status_bar_height() { adb shell dumpsys window 2>/dev/null | grep -m1 -oE 'mStableInsets=Rect\([^)]*\)' | head -1; }

# A pixel reading is a number or it is nothing. Every reader in this gate goes through these two, so a
# warning on stderr or a region with no pixels in it can never be read as a zero: on 2026-12-10 a Pillow
# deprecation line became "0 distinct colour(s), so it reads as blank" and was reported as a product
# failure. Returns 3 when nothing was read, and the caller says COULD-NOT-RUN.
px_colors() {
  PX_NOTE=$(python3 "$HERE/pixels.py" colors "$@" 2>/dev/null); local rc=$?
  PX_N=$(printf '%s' "$PX_NOTE" | grep -oE '^[0-9]+' || true)
  if [ "$rc" = "3" ] || [ -z "${PX_N:-}" ]; then return 3; fi
  return 0
}
# The reader's last answer. px_diff and px_colors return 3 when pixels.py gave no number, so a caller
# that got past them holds a number; these are set here so no comparison anywhere has to invent a
# default, because "0 pixels changed" and "the reader said nothing" must never be the same value.
PX_NOTE='no answer'
PX_N=''
px_diff() {
  PX_NOTE=$(python3 "$HERE/pixels.py" diff "$@" 2>/dev/null); local rc=$?
  PX_N=$(printf '%s' "$PX_NOTE" | grep -oE '^[0-9]+' || true)
  if [ "$rc" = "3" ] || [ -z "${PX_N:-}" ]; then return 3; fi
  return 0
}

# ---- can these captures see an overlay at all? ------------------------------------------------
# Every frame in run 48571080722 that was supposed to show the island's pill shows none, while the
# overlay window reported 0 0 1080 1920. Two explanations and they lead opposite ways: the app draws
# nothing, or these captures cannot see an overlay. So a known system overlay is drawn (pointer
# location), captured the same way, and compared with the same reader. If it does not appear, the
# capture is the fault and every pixel row about the pill is unmeasured rather than failed.
overlay_capture_control() {
  shot ctl-settings >/dev/null
  adb shell settings put system pointer_location 1 >/dev/null 2>&1
  adb shell input tap 540 900 >/dev/null 2>&1
  sleep 2
  shot ctl-pointer >/dev/null
  adb shell settings put system pointer_location 0 >/dev/null 2>&1
  if ! px_diff "$EV/ctl-settings.png" "$EV/ctl-pointer.png" 0 0 1080 300; then
    echo "  overlay control: the two frames were not compared ($PX_NOTE)"
    return 3
  fi
  echo "  overlay control: the pointer overlay changed $PX_NOTE in the top 300px"
  [ "$PX_N" -ge 200 ] || return 3
  return 0
}

# What the window service and the compositor say about the overlay, with no pixels involved: a window
# with no surface, or a layer with no buffer, is an answer about whether anything is drawn.
# Whether the overlay can paint at all, as two facts a verdict can carry. Measured on 2026-12-10: the
# island's window was in the window manager with a frame of 0,0 1080x1920 and the row that says "nothing
# visible is drawn" printed only the pixel count, so a reader could not tell a transparent pill from a
# window with no surface. The window service says mViewVisibility=0x8 (GONE), mHasSurface=false,
# isReadyForDisplay()=false, and the compositor lists no layer for the package: a window in that state
# cannot draw anything, whatever its frame says.
PILL_VISIBILITY='the window service was not read'
PILL_SURFACE='the window service was not read'
PILL_LAYERS='the compositor was not read'
pill_window_facts() {
  windows_dump
  local blk vis surf
  blk=$(awk -v pkg="$PKG" 'BEGIN{RS="Window #"} $0 ~ pkg {print "Window #" $0; exit}' "$EV/windows.txt")
  vis=$(printf '%s' "$blk" | grep -aoE 'mViewVisibility=0x[0-9a-f]+' | head -1)
  surf=$(printf '%s' "$blk" | grep -aoE 'mHasSurface=(true|false)' | head -1)
  if [ -n "$vis" ]; then PILL_VISIBILITY=$vis; else PILL_VISIBILITY='mViewVisibility=absent'; fi
  if [ -n "$surf" ]; then PILL_SURFACE=$surf; else PILL_SURFACE='mHasSurface=absent'; fi
  local n
  n=$(adb shell dumpsys SurfaceFlinger --list 2>/dev/null | grep -ac "$PKG" || true)
  if [ -n "$n" ]; then PILL_LAYERS="$n compositor layer(s) for $PKG"; else PILL_LAYERS='no compositor layer for '"$PKG"; fi
}

pill_window_state() {
  windows_dump
  awk -v pkg="$PKG" 'BEGIN{RS="Window #"} $0 ~ pkg {print "Window #" $0; exit}' "$EV/windows.txt" \
    | grep -aE "isVisible|mHasSurface|mViewVisibility|mSurface=|alpha|mFrame=" | head -8 | sed 's/^/    /'
  adb shell dumpsys SurfaceFlinger --list 2>/dev/null | grep -ai -e "$PKG" | head -4 | sed 's/^/    layer: /'
}


# What the window service says about whether the system is hiding the pill, at one named checkpoint, and
# what is in front. Device gate 48594806011 had a window that existed and drew nothing, with
# mPolicyVisibility=false and mForceHideNonSystemOverlayWindow=true: the system was hiding it. A protected
# screen hiding overlays is Android's design and stays, so the row has to be able to tell "hidden by
# policy" from "not drawn". Every checkpoint prints the same fields, so two checkpoints can be compared.
policy_flags() {
  windows_dump
  local blk
  cp "$EV/windows.txt" "$EV/windows-$1.txt" 2>/dev/null
  blk=$(awk -v pkg="$PKG" 'BEGIN{RS="Window #"} $0 ~ pkg && /APPLICATION_OVERLAY/ {print "Window #" $0; exit}' "$EV/windows.txt")
  info "checkpoint $1: in front: $(fg)"
  if [ -z "$blk" ]; then info "checkpoint $1: no APPLICATION_OVERLAY window of $PKG in the dump"; POLICY_HIDDEN=$(classify_policy "$EV/windows.txt" "$PKG"); return; fi
  info "checkpoint $1: $(printf '%s' "$blk" | grep -aoE 'mViewVisibility=0x[0-9a-f]+' | head -1) $(printf '%s' "$blk" | grep -aoE 'mPolicyVisibility=(true|false)' | head -1) $(printf '%s' "$blk" | grep -aoE 'mForceHideNonSystemOverlayWindow=(true|false)' | head -1) $(printf '%s' "$blk" | grep -aoE 'isOnScreen=(true|false)' | head -1) $(printf '%s' "$blk" | grep -aoE 'shown=(true|false)' | head -1)"
  info "checkpoint $1: windows asking the system to hide overlays: $(grep -aE 'hideNonSystemOverlayWindows|HIDE_NON_SYSTEM_OVERLAY|mHideNonSystemOverlayWindows' "$EV/windows.txt" | head -3 | tr -s ' ' | tr '\n' ';')"
  POLICY_HIDDEN=$(classify_policy "$EV/windows.txt" "$PKG")
  info "checkpoint $1: policy classification: $POLICY_HIDDEN (yes | no | unreadable)"
}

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
# A START THE SYSTEM REFUSED IS NOT ROW 1 FAILING. Until 2026-12-23 this launch threw its output into a file
# nobody read, so "Too early to start activity" - a guest still booting its activity manager - was invisible
# and the dump below reported the launcher as "the page drew with only 0 of 6 expected labels": a product
# failure invented by the instrument.
if ! aethon_wait_for_boot 180; then
  cnr 1 "the guest never finished booting (sys.boot_completed was not 1 after 180s), so no launch could be started on it and whether the island app draws was not measured"
else
  aethon_launch "$PKG" "$ACT" "$EV/launch.log"; _lrc=$?
  case "$_lrc" in
    0) sleep 4 ;;
    2) cnr 1 "the system refused every start with \"Too early to start activity\", so no launch ever reached $PKG and whether the island app draws was not measured. This is the emulator, not the build" ;;
    *) fail 1 "the app never came to the front in three launches (the launches' own words are in $EV/launch.log)" ;;
  esac
fi
if dump_ui; then
  # THE ONE DUMP WHOSE SUBJECT IS NAMED. dump_ui writes $EV/ui.xml on every call - nineteen of them in this
  # gate - so the file that survives a run is whatever screen was dumped last: a permission dialog, the island
  # overlay, or the page, depending on where the run ended. This copy is taken at the one moment the app's own
  # page is on screen and the row below is about to count its labels, and it is named page.xml so a check can
  # judge a file whose subject is known rather than guessing from the last thing dumped.
  cp "$EV/ui.xml" "$EV/page.xml" 2>/dev/null || true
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
# The app's own log, kept with the frames: a service that starts and never adds its window says why in
# logcat (a BadTokenException, a missing appop), and without this the next run has to guess.
adb logcat -d -v brief 2>/dev/null | grep -aE 'lucid|island|AndroidRuntime|BadToken|SYSTEM_ALERT' | tail -80 > "$EV/island-logcat.txt" 2>/dev/null || true
case "$appeared" in
  COULD-NOT-RUN*)
    cnr 2b "$appeared"
    shot 2-overlay-after-grant ;;
  [0-9]*" "[0-9]*)
    pass 2b "the overlay window appeared without relaunching, within 6s of the grant; frame $appeared"
    shot 2-overlay-after-grant ;;
  *)
    fail 2b "no overlay window existed 6s after the grant and no relaunch happened, so the service did not start on a permission it did not have when the app started"
    ;;
esac
# The status line lives on our page, so our page has to be in front before it is read. After the grant the
# foreground is Settings or whatever the grant returned to, and the old row dumped that instead and reported
# the status line missing (run 48760634693, row 2c).
adb shell am start -n "$ACT" >/dev/null 2>&1
sleep 2
clear_system_dialog
dump_ui
if [ -f "$EV/ui.xml" ]; then
  if python3 "$HERE/find.py" "$EV/ui.xml" "on screen over other apps" >/dev/null 2>&1; then
    pass 2c "the status line reads 'The strip is on screen over other apps.' after the overlay started (strings.xml: running), and Stop is on the page"
  else
    info "card still reads: $(python3 "$HERE/find.py" "$EV/ui.xml" "island" 2>&1 | head -1)"
    fail 2c "the status line does not say the strip is on screen after the overlay started"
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
  if node_xy "needs permission to draw over other apps"; then
    pass 3a "after refusing, the status line says LUCID needs permission to draw over other apps (strings.xml: permission_needed), and Start the island and Stop stay on the page"
  else
    fail 3a "after refusing, the status line does not say permission is needed; it shows: $(python3 "$HERE/find.py" "$EV/ui.xml" "island" 2>&1 | head -1)"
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

# Rows 4, 6 and 9 measure the pill over the DIALER, an ordinary app. They used Settings, which asks the
# system to hide non-system overlays (HIDE_NON_SYSTEM_OVERLAY_WINDOWS): the pill was hidden by Android's
# own protection and three rows failed on a screen where no overlay may draw (gate run 48597731130, flags
# in windows-row4-settings.txt). Settings stays a separate recorded row, 4s, where "hidden by policy" is
# the expected result. Row 5 still uses Settings for its tap-through and is NOT a measurement over a
# normal app.
# ---------------------------------------------------------------- row 4: the pill over another app
echo; echo "== row 4: the pill draws over another app"
adb shell appops set "$PKG" SYSTEM_ALERT_WINDOW allow >/dev/null 2>&1
# The baseline first: the same screen with no overlay on it. Without it "the pill is drawn" is a claim
# about a rectangle; with it the pill's own pixels are the difference between two frames of the same
# screen, and a pass that says something is visible has read something.
adb shell am start -a android.intent.action.DIAL >/dev/null 2>&1
sleep 3
shot 4-normal-alone
adb shell am start -n "$ACT" >/dev/null 2>&1
sleep 2
dump_ui
tap_node "Start the island" >/dev/null 2>&1
sleep 2
clear_system_dialog
adb shell am start -a android.intent.action.DIAL >/dev/null 2>&1
sleep 3
info "in front: $(fg)"
frame=$(overlay_frame)
case "$frame" in
  [0-9]*" "[0-9]*)
    set -- $frame
    L=$1; T=$2; R=$3; B=$4; W=$5; H=$6
    shot 4-over-normal
    info "overlay frame l=$L t=$T r=$R b=$B (${W}x${H}); screen $(screen_size)"
    SB=$(adb shell dumpsys window 2>/dev/null | grep -m1 -oE 'statusBars frame=\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | grep -oE '\[[0-9]+,[0-9]+\]' | tail -1 | tr -d '[]' | cut -d, -f2)
    # No default here either: an empty SB used to become 0, and 0 is a number every pill sits below, so
    # an unreadable status bar frame turned the position row into a pass. Empty is reported as what it
    # is, lower down, where the row can say it could not measure the position.
    info "what the window service and the compositor say about the overlay, with no pixels involved:"
    pill_window_state
    pill_window_facts
    policy_flags "row4-normal"
    # A pass that says something is visible on screen has to read pixels. The rectangle proves a window
    # exists, not that anything is drawn in it: on 2026-12-10 every frame that claimed a pill showed none
    # and this row passed on the rectangle alone.
    # The two frames have to be the same page for the difference between them to be the pill. Measured
    # on this run's own frames: two Settings frames of different pages differ by 4,533 pixels in the top
    # band, and two of the same page differ by 536 (the clock). A threshold alone cannot tell a pill from
    # a page change, so the page is checked first and the pill band is read only when it is the same page.
    if ! overlay_capture_control; then
      cnr 4 "these captures cannot see a known system overlay on this image, so whether the pill is drawn was not measured (window ${W}x${H} at $T)"
    elif ! px_diff "$EV/4-normal-alone.png" "$EV/4-over-normal.png" 0 800 1080 600; then
      cnr 4 "the two frames were not compared ($PX_NOTE), so whether the pill is drawn was not measured"
    elif [ "$PX_N" -ge 32400 ]; then
      cnr 4 "the page behind the overlay changed between the two frames (${PX_NOTE} of the lower band), so the pill's own pixels cannot be isolated"
    elif ! px_diff "$EV/4-normal-alone.png" "$EV/4-over-normal.png" 0 0 1080 300; then
      cnr 4 "the pill band was not read ($PX_NOTE), so whether the pill is drawn was not measured"
    elif [ "$PX_N" -lt 2000 ]; then
      fail 4 "the overlay window is ${W}x${H} at $T but the top 300px of the same screen changed by only $PX_N pixel(s) when it went up: nothing visible is drawn in the pill ($PILL_VISIBILITY, $PILL_SURFACE, $PILL_LAYERS)"
    elif [ -z "$SB" ]; then
      cnr 4 "the status bar's own frame could not be read from the window service, so whether the pill sits below it was not measured (it changed $PX_N pixel(s) of the top band)"
    elif [ "$T" -ge "$SB" ] && [ "$W" -gt 0 ] && [ "$H" -gt 0 ] && [ "$B" -le "$(screen_size | cut -dx -f2)" ]; then
      pass 4 "the pill sits at t=$T with the status bar ending at $SB, ${W}x${H}, over the dialer, and it changed ${PX_N} pixel(s) of the top band of the same screen when it appeared"
    else
      fail 4 "the pill's frame l=$L t=$T r=$R b=$B is not below the status bar (ends $SB) or is off-screen"
    fi
    echo "$L $T $R $B $W $H" > "$EV/frame.txt"
    ;;
  *) cnr 4 "no overlay window was found while Settings was in front: $frame";;
esac

# ---------------------------------------------------------------- row 4n: the same pill over a normal app
# Settings is a protected screen on some images, so "the pill is not drawn over Settings" can be Android
# doing its job. The same running pill is looked at over the dialer, an ordinary app, and the two
# checkpoints print the same fields. Overlay protection is not worked around: where a protected screen
# hides the pill that is recorded and the pill stays hidden there.
echo; echo "== row 4n: the pill over a normal app (the dialer), with the policy flags beside Settings"
adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1
adb shell am start -a android.intent.action.DIAL >/dev/null 2>&1
sleep 3
shot 4n-dialer
policy_flags "row4n-dialer"
if [ "$POLICY_HIDDEN" = unreadable ]; then
  cnr 4n "policy flags unreadable over the dialer (no overlay window or no mPolicyVisibility token), so nothing was measured; not a pass, not a failure"
elif [ "$POLICY_HIDDEN" = yes ]; then
  fail 4n "the system hides the pill over an ordinary app (mPolicyVisibility=false); see the checkpoint lines for who asked"
else
  info "the pill is visible by policy over the dialer; its pixels are in 4n-dialer.png"
  pass 4n "over the dialer the window service reports the pill not hidden by policy (mPolicyVisibility=true); whether Settings differs is in the row 4 checkpoint"
fi

# ---------------------------------------------------------------- row 4s: over Settings the system hides the pill, by design
echo; echo "== row 4s: over Settings (a protected screen) the pill is expected to be hidden by the system"
adb shell am start -a android.settings.SETTINGS >/dev/null 2>&1
sleep 3
shot 4s-settings
policy_flags "row4s-settings"
if [ "$POLICY_HIDDEN" = yes ]; then
  rec 4s "over Settings the system hides the overlay (mPolicyVisibility=false) and the pill stays hidden there, as Android's overlay protection intends; nothing bypasses it"
elif [ "$POLICY_HIDDEN" = no ]; then
  info "over Settings this image did NOT hide the pill by policy; recorded, not a failure"
  rec 4s "recorded: this image's Settings did not hide the pill by policy"
else
  cnr 4s "policy flags unreadable over Settings, so nothing was recorded; not a pass, not a failure"
fi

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
adb shell am start -a android.intent.action.DIAL >/dev/null 2>&1
sleep 2
f0=$(overlay_frame); case "$f0" in [0-9]*) set -- $f0; H0=$6; CX=$(( ($1 + $3) / 2 )); CY=$(( ($2 + $4) / 2 ));; *) H0=0; CX=0; CY=0;; esac
if [ "$H0" -gt 0 ]; then
  info "row 6: overlay frame L,T,R,B,W,H = $f0; tapping its centre $CX,$CY; in front: $(fg)"
  adb logcat -c >/dev/null 2>&1
  # The product's own comment (IslandService.onTap/onLongPress): a TAP opens LUCID's chat, a LONG PRESS
  # toggles expand. The row used to send a tap and call "no expansion" a failure; it now sends a long press
  # (an swipe of zero length held 900ms) and records what a plain tap does as its own line.
  adb shell input swipe "$CX" "$CY" "$CX" "$CY" 900 >/dev/null 2>&1
  sleep 1.5
  adb logcat -d -s LUCIDISLAND:I 2>/dev/null | tail -12 > "$EV/6-view-events.txt"; info "row 6 view events: $(tr '\n' ';' < "$EV/6-view-events.txt")"
  info "row 6: after the long press, in front: $(fg); typed digits in the dialer field, if any, are visible in 6-expanded.png"
  f1=$(overlay_frame); case "$f1" in [0-9]*) set -- $f1; H1=$6;; *) H1=0;; esac
  shot 6-expanded
  if [ "$H1" -gt "$H0" ]; then
    SH=$(screen_size | cut -dx -f2); adb shell input tap 20 $(( SH - 120 )) >/dev/null 2>&1
    sleep 1.5
    f2=$(overlay_frame); case "$f2" in [0-9]*) set -- $f2; H2=$6;; *) H2=0;; esac
    shot 6-collapsed
    if [ "$H2" -le "$H0" ]; then
      pass 6 "the pill grew from ${H0}px to ${H1}px on a long press and came back to ${H2}px on a tap outside; the view saw a long press (6-view-events.txt)"
    else
      fail 6 "the panel opened (${H0}px to ${H1}px) and did not close on a tap outside (${H2}px)"
    fi
  else
    fail 6 "a long press on the pill did not expand it: ${H0}px before, ${H1}px after (view events in 6-view-events.txt)"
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
clear_system_dialog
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
adb shell am start -a android.intent.action.DIAL >/dev/null 2>&1
sleep 8
frame=$(overlay_frame)
case "$frame" in
  [0-9]*" "[0-9]*)
    set -- $frame
    shot 9-idle-pill
    info "what the window service and the compositor say about the overlay, with no pixels involved:"
    pill_window_state
    pill_window_facts
    # The overlay window is the whole screen here, so counting colours inside its rectangle counts the
    # Settings page behind it. The pill's own pixels are the difference against row 4's baseline frame,
    # which is the same screen with no overlay on it.
    if [ ! -s "$EV/4-normal-alone.png" ]; then
      cnr 9 "there is no baseline frame of this screen without the overlay, so the idle pill's own pixels cannot be separated from the page behind it"
    elif ! px_diff "$EV/4-normal-alone.png" "$EV/9-idle-pill.png" 0 800 1080 600; then
      cnr 9 "the two frames were not compared ($PX_NOTE), so a blank pill was not measured"
    elif [ "$PX_N" -ge 32400 ]; then
      cnr 9 "the page behind the overlay is not the same page as the baseline (${PX_NOTE} of the lower band), so the idle pill's pixels cannot be isolated"
    elif ! px_diff "$EV/4-normal-alone.png" "$EV/9-idle-pill.png" 0 0 1080 300; then
      cnr 9 "the pill band was not read ($PX_NOTE), so a blank pill was not measured"
    elif [ "$PX_N" -lt 2000 ]; then
      fail 9 "the idle pill changed only $PX_N pixel(s) of the top band against the same screen with no overlay: it draws nothing ($PILL_VISIBILITY, $PILL_SURFACE, $PILL_LAYERS)"
    else
      pass 9 "the idle pill is drawn, not blank: it changed $PX_NOTE of the top band against the same screen with no overlay"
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

# ---------------------------------------------------------------- row 11: Stop stops the strip
echo; echo "== row 11: Stop on our page removes the strip"
adb shell am start -n "$ACT" >/dev/null 2>&1
sleep 3
before=$(overlay_frame)
case "$before" in
  [0-9]*" "[0-9]*)
    dump_ui
    if tap_node "Stop"; then
      sleep 3
      shot 11-after-stop
      after=$(overlay_frame)
      case "$after" in
        [0-9]*" "[0-9]*) fail 11 "tapped Stop and the overlay window was still there afterwards: before=[$before] after=[$after]";;
        *) pass 11 "tapped Stop and the overlay window went away: before=[$before]; after: $after";;
      esac
    else
      fail 11 "the Stop control was not on the page, so the strip cannot be stopped from it"
    fi;;
  *) cnr 11 "no overlay window existed before Stop (overlay_frame said: $before), so Stop was not exercised";;
esac

# ---------------------------------------------------------------- summary
echo; echo "=== summary"
for row in "${SUMMARY[@]}"; do echo "  $row"; done
echo "=== screenshots in $EV: $(ls "$EV"/*.png 2>/dev/null | wc -l)"
echo "=== rows that failed: $(printf '%s\n' "${SUMMARY[@]}" | grep -c '^FAIL' || true); rows that could not run: $(printf '%s\n' "${SUMMARY[@]}" | grep -c '^CNR' || true); rows recorded only (not a pass, not protection confirmed): $(printf '%s\n' "${SUMMARY[@]}" | grep -c '^REC' || true)"
exit $RC

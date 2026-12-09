#!/usr/bin/env bash
# The panel mid-task: while a task runs, the panel shows the task, not the instructions for turning
# phone control on.
#
# What this proves, and nothing else:
#   - with a task in flight, the panel carries the step list;
#   - with a task in flight, the panel does NOT carry the "Turn it on - two screens" setup block
#     ("Allow restricted settings" / the Settings steps), which is for the off state;
#   - the same two facts hold at 360dp wide, where the setup block used to push the steps below the fold.
#
# It is a separate script on purpose. Inserting a focus-stealing step into control-gate.sh's flow would
# risk the checks that already work, and a red would then say nothing about either thing.
#
# It turns phone control on itself, from the secure setting, because control-gate.sh ends by turning it
# off on purpose: the first version of this script assumed a bound service and reported NOT REACHED on
# its first run for that reason alone.
#
# It also checks that the read happened while the task was still in flight, from the app's own log
# ("step 1/4" started, no "task ended" yet). A read taken after the task finished is not a mid-task
# read, so it is not counted, and a run that counts none exits 2 - never a pass, because a check that
# never looked is not evidence.
#
# What it does NOT prove: any phone but this emulator, or any task other than the one it starts.
set -u
PKG=com.aethon.lucid
SVC="$PKG/com.aethon.lucid.control.LucidControlService"
PANEL="$PKG/.MainActivity"
OUT="${OUT:-/tmp/lucid-panel-midtask}"
ADB="${ADB:-adb}"
FAILS=0
REACHED=0
mkdir -p "$OUT"

# The bound-service reader is one file that this gate and control-gate.sh both read, so the two copies
# can no longer disagree about what "bound" looks like. It is missing beside this gate in a copy that was
# taken without it, and that is a harness fault: without it this gate cannot tell a bound service from an
# unbound one, and a check that cannot recognise what it is looking for reads zero.
HERE="$(cd "$(dirname "$0")" && pwd)"
if [ ! -f "$HERE/a11y-bound.sh" ]; then
  echo "HARNESS: FAIL - a11y-bound.sh is missing beside this gate, so it cannot tell a bound service from an unbound one."
  echo "NOT REACHED"
  exit 2
fi
. "$HERE/a11y-bound.sh"

adb_t() { timeout "${ADB_TIMEOUT:-90}" "$ADB" "$@"; }
fail() { echo "FAIL: $*"; FAILS=$((FAILS+1)); }
note() { echo "  $*"; }

dump_ui() { adb_t shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb_t shell cat /sdcard/ui.xml > "$1" 2>/dev/null; [ -s "$1" ]; }
panel_text() {
  python3 - "$1" <<'PY'
import sys, xml.etree.ElementTree as ET
try:
    t = ET.parse(sys.argv[1])
except Exception:
    print("")
    raise SystemExit(0)
print(" | ".join((n.get("text") or "") for n in t.iter("node") if (n.get("text") or "").strip()))
PY
}
shot() { adb_t exec-out screencap -p > "$OUT/$1.png" 2>/dev/null; local s; s=$(stat -c%s "$OUT/$1.png" 2>/dev/null || echo 0); [ "$s" -gt 1000 ] || fail "the screenshot $1 came back empty ($s bytes)"; }
log_count() { adb_t logcat -d 2>/dev/null | grep -c "LUCID-Control: $1" || true; }

open_panel() {
  adb_t shell am start -n "$PANEL" --ez aethon_control_panel true >/dev/null 2>&1
  sleep "${1:-3}"
}

# Phone control on, from the secure setting, the same way control-gate.sh does it. A line in the setting
# is not a bound service, so this waits for dumpsys to name it before saying yes - and it asks the shared
# reader, so it accepts both spellings the image has used instead of only the package name. On 9 December
# this function matched the package only, the image printed the label, and it reported its own success as
# "the system did not bind the service" while printing the bound service as the proof.
enable_phone_control() {
  adb_t shell appops set "$PKG" ACCESS_RESTRICTED_SETTINGS allow >/dev/null 2>&1
  adb_t shell settings put secure enabled_accessibility_services "$SVC" >/dev/null 2>&1
  adb_t shell settings put secure accessibility_enabled 1 >/dev/null 2>&1
  local i d
  for i in $(seq 1 20); do
    d=$(adb_t shell dumpsys accessibility 2>/dev/null)
    if a11y_bound_ok "$d"; then
      echo "  the system has the service bound: $(a11y_bound_segment "$d")"
      return 0
    fi
    sleep 1
  done
  # Name the shape it saw, so a log can tell "unbound" apart from "bound in a spelling the reader does not know".
  echo "  the system did not bind the service in 20s."
  echo "  bound services read: $(a11y_bound_segment "$d")"
  echo "  enabled settings line: $(printf '%s' "$d" | tr '\n' ' ' | grep -o 'enabled_accessibility_services=[^ ]*' | head -1)"
  echo "  dumpsys accessibility, first 300 chars: $(printf '%s' "$d" | tr '\n' ' ' | cut -c1-300)"
  return 1
}

# The panel is taller than the screen. At 412 and at 360 the Start button sits below the fold, so the
# first dump does not carry it - and on 9 December this gate read one dump, found no Start, and failed with
# "the panel does not offer Start" about a panel that offers it. control-gate.sh already scrolls for the
# same button; this does the same, and taps as soon as it is on screen. A control below the fold is not a
# control that is missing, and a gate that cannot tell the two apart is judging the viewport.
tap_start() { # label
  local label="$1" i w h xy="" size
  # Physical size, not the wm override: the dump reports bounds in physical pixels even at 360dp, which is
  # why the leg gate's tap at 540 1756 lands on a 360-wide screen. Swiping in the override space would miss.
  size=$(adb_t shell wm size 2>/dev/null | sed -n 's/^Physical size: \([0-9]*\)x\([0-9]*\).*/\1 \2/p' | tail -1)
  w=${size%% *}; h=${size##* }
  case "$w" in ''|*[!0-9]*) w=1080 ;; esac
  case "$h" in ''|*[!0-9]*) h=2280 ;; esac
  for i in 1 2 3 4; do
    if ! dump_ui "$OUT/ui-before-$label.xml"; then
      fail "could not read the panel before starting a task ($label), so nothing was measured"
      return 1
    fi
    case "$(panel_text "$OUT/ui-before-$label.xml")" in
      *"Start the task"*)
        note "the panel offers Start ($label)"
        xy=$(python3 lucid-android-src/gate/panel-tap.py "$OUT/ui-before-$label.xml" "Start the task" 2>/dev/null)
        break ;;
    esac
    note "'Start the task' is not on screen yet ($label); scrolling and reading again (attempt $i of 4)"
    adb_t shell input swipe $((w/2)) $((h*9/10)) $((w/2)) $((h*2/5)) 250 >/dev/null 2>&1
    sleep 1
  done
  if [ -z "${xy:-}" ]; then
    case "$(panel_text "$OUT/ui-before-$label.xml")" in
      *"Start the task"*) fail "Start was in the dump but its rect could not be read ($label)" ;;
      *) fail "the panel never showed 'Start the task' in 4 reads with scrolling ($label), so no task could be put in flight (last read: $(panel_text "$OUT/ui-before-$label.xml" | cut -c1-200))" ;;
    esac
    return 1
  fi
  adb_t shell input tap $xy
  note "tapped Start ($label)"
  return 0
}

# Read the panel while a task runs and judge it. $1 is a label used for the files.
# Returns 0 when the read happened mid-task, 3 when the task had already ended by the time the panel
# was read (that read is discarded, not judged).
read_midtask() {
  local label="$1" step_before ended_before step_after ended_after txt
  step_before=$(log_count "step 1/4")
  ended_before=$(log_count "task ended")
  tap_start "$label" || return 1
  # Read the panel straight away: the task opens Settings, so the panel has to be brought back in front
  # by the same tap a person would use, and every second spent here is a second the task may finish in.
  open_panel 1
  if ! dump_ui "$OUT/ui-$label.xml"; then fail "could not read the panel while a task ran ($label), so nothing was measured"; return 1; fi
  txt=$(panel_text "$OUT/ui-$label.xml")
  shot "panel-midtask-$label"
  step_after=$(log_count "step 1/4")
  ended_after=$(log_count "task ended")
  if [ "${ended_after:-0}" -gt "${ended_before:-0}" ]; then
    note "the task had already ended when the panel was read ($label): step 1/4 ${step_before:-0} -> ${step_after:-0}, task ended ${ended_before:-0} -> ${ended_after:-0}; this read is discarded, it says nothing about the panel mid-task"
    return 3
  fi
  if [ "${step_after:-0}" -le "${step_before:-0}" ]; then
    fail "the tap started nothing, so there was no task in flight to read ($label): step 1/4 ${step_before:-0} -> ${step_after:-0}"
    return 1
  fi
  note "the app's own log says the task was still in flight for this read ($label): step 1/4 ${step_before:-0} -> ${step_after:-0}, task ended ${ended_before:-0} -> ${ended_after:-0}"
  case "$txt" in
    *"Turn it on"*|*"Allow restricted settings"*|*"two screens"*)
      fail "the setup block is on the panel while a task runs ($label): $(echo "$txt" | cut -c1-200)" ;;
    *) note "no setup block on the panel while a task ran ($label)" ;;
  esac
  case "$txt" in
    *"The task:"*|*"step 1"*|*"Running"*)
      note "the panel carries the task while it runs ($label)" ;;
    *) fail "the panel carries neither the step list nor the running state while a task runs ($label): $(echo "$txt" | cut -c1-200)" ;;
  esac
  REACHED=$((REACHED+1))
  return 0
}

echo "== panel mid-task: 412dp"
adb_t shell wm size reset >/dev/null 2>&1
adb_t shell wm density reset >/dev/null 2>&1
if ! enable_phone_control; then
  fail "phone control could not be turned on for this run, so no task could be put in flight"
  echo "NOT REACHED"
  exit 2
fi
open_panel 3
read_midtask 412 || true

echo "== panel mid-task: 360dp"
adb_t shell wm size 360x800 >/dev/null 2>&1
adb_t shell wm density 160 >/dev/null 2>&1
sleep 2
open_panel 3
read_midtask 360 || true
adb_t shell wm size reset >/dev/null 2>&1
adb_t shell wm density reset >/dev/null 2>&1

echo
if [ "$REACHED" -eq 0 ]; then echo "NOT REACHED: no task was ever in flight while the panel was read"; exit 2; fi
if [ "$FAILS" -gt 0 ]; then echo "FAIL: $FAILS check(s) do not hold ($REACHED read(s) of a running panel)"; exit 1; fi
echo "PASS: the panel showed the task and not the setup block while a task ran, at 412 and 360 ($REACHED read(s))"
exit 0

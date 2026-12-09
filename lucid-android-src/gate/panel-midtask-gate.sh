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
# What it does NOT prove: any phone but this emulator, or any task other than the one it starts. If the
# task finishes before the panel can be read, that is reported as NOT REACHED and exits 2 - never as a
# pass, because a check that never looked is not evidence.
set -u
PKG=com.aethon.lucid
PANEL="$PKG/.MainActivity"
OUT="${OUT:-/tmp/lucid-panel-midtask}"
ADB="${ADB:-adb}"
FAILS=0
REACHED=0
mkdir -p "$OUT"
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

open_panel() {
  adb_t shell am start -n "$PANEL" --ez aethon_control_panel true >/dev/null 2>&1
  sleep 3
}

# Read the panel while a task runs and judge it. $1 is a label used for the files.
judge_midtask() {
  local label="$1"
  if ! dump_ui "$OUT/ui-$label.xml"; then fail "could not read the panel while a task ran ($label), so nothing was measured"; return; fi
  local txt; txt=$(panel_text "$OUT/ui-$label.xml")
  shot "panel-midtask-$label"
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
}

echo "== panel mid-task: 412dp"
adb_t shell wm size reset >/dev/null 2>&1
adb_t shell wm density reset >/dev/null 2>&1
open_panel
# Start a task from the panel. "Start the task" is the control the panel offers when phone control is on;
# if it is not there this run cannot measure anything and says so instead of passing.
dump_ui "$OUT/ui-before.xml"
case "$(panel_text "$OUT/ui-before.xml")" in
  *"Start the task"*) note "the panel offers Start" ;;
  *) fail "the panel does not offer Start, so this run could not put a task in flight (phone control may be off; run control-gate.sh first)"; echo "NOT REACHED"; exit 2 ;;
esac
xy=$(python3 lucid-android-src/gate/panel-tap.py "$OUT/ui-before.xml" "Start the task" 2>/dev/null)
if [ -n "${xy:-}" ]; then adb_t shell input tap $xy; else fail "Start was in the dump but its rect could not be read"; fi
sleep 2
open_panel
judge_midtask 412

echo "== panel mid-task: 360dp"
adb_t shell wm size 360x800 >/dev/null 2>&1
adb_t shell wm density 160 >/dev/null 2>&1
sleep 2
open_panel
judge_midtask 360
adb_t shell wm size reset >/dev/null 2>&1
adb_t shell wm density reset >/dev/null 2>&1

echo
if [ "$REACHED" -eq 0 ]; then echo "NOT REACHED: no task was ever in flight while the panel was read"; exit 2; fi
if [ "$FAILS" -gt 0 ]; then echo "FAIL: $FAILS check(s) do not hold ($REACHED read(s) of a running panel)"; exit 1; fi
echo "PASS: the panel showed the task and not the setup block while a task ran, at 412 and 360 ($REACHED read(s))"
exit 0

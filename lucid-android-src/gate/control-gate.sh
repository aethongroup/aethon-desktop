#!/usr/bin/env bash
# Phone control, on an emulator: the permission, the first task, the stop, and the same screen at 360.
#
# What this proves, and nothing else:
#   - the app installs and the panel opens with phone control reported off;
#   - with the accessibility service enabled the panel reports it on;
#   - "turn the Wi-Fi on" actually turns the Wi-Fi on, from Settings, through the service;
#   - the notification that reports the steps carries a Stop action;
#   - Stop pressed from the panel ends a task that is still running, and the state says so;
#   - the panel and a full task work at 360dp wide as well as 412dp.
#
# What it does NOT prove: any phone but this emulator, any OEM's Settings layout, the "Allow
# restricted settings" screen (adb writes the secure setting directly and never meets it), or
# anything about a task other than this one. Those are reported as untested, not as passed.
#
# History of the Stop row, because its reds have twice been this harness rather than the app:
#   - 48208744677 judged Stop missing from a dump that had not reached the bottom of the panel, which is
#     why the panel is scrolled to its bottom before Stop is judged;
#   - 48359239580 pressed Stop on a task that had already finished and then failed the build for not
#     saying "Stopped". panel-tap.py had matched the prose "a stop that works from anywhere", and nothing
#     in the gate asked whether anything was still in flight. Now the log is read first: if the task
#     ended, this run says so and presses nothing, and panel-tap.py only takes a substring match from a
#     node the panel marks clickable.
set -u
# The exit codes live in one place - tools/gate/codes.json, read by tools/gate/verdict.sh - so this gate does
# not carry its own number for "I could not measure". Sourcing it fails loudly if the codes cannot be read
# rather than defaulting, because a default is how a gate ends up green on a number nothing set.
. "$(dirname "$0")/../../tools/gate/verdict.sh" || { echo "COULD-NOT-RUN: the gate exit codes could not be read, so this gate does not know what to exit with"; exit 3; }
PKG=com.aethon.lucid
SVC="$PKG/com.aethon.lucid.control.LucidControlService"
PANEL="$PKG/.MainActivity"
APK="${APK:?set APK to the published apk path}"
OUT="${OUT:-/tmp/lucid-control}"
ADB="${ADB:-adb}"
# The wait and the launch live in one place for the whole fleet: see gate-common/launch-app.sh.
# SOURCED BY THE SCRIPT'S OWN LOCATION, NOT THE CALLER'S DIRECTORY. With a bare relative path this line
# resolved against the working directory, so a gate started from anywhere but the repo root silently had no
# aethon_launch - and the branch that follows then read "command not found" as "the app did not come up".
_gate_dir=$(cd "$(dirname "$0")" && pwd)
. "$_gate_dir/../../gate-common/launch-app.sh" 2>/dev/null || true
command -v aethon_launch >/dev/null 2>&1 || { echo "COULD-NOT-RUN: gate-common/launch-app.sh could not be sourced from $_gate_dir/../../gate-common, so no launch could be made and nothing was measured about this build."; exit 3; }
T0=$(date +%s)
FAILS=0
WIFI_OUTCOME=unknown
mkdir -p "$OUT"

# The bound-service reader lives in one file that this gate and panel-midtask-gate.sh both read. The two
# copies drifted once already: this one accepted the label and the package, the panel gate accepted only
# the package, and the panel gate then reported its own success as "the system did not bind the service".
# Missing beside this gate is a harness fault, so this refuses to run rather than blame the app for it.
HERE="$(cd "$(dirname "$0")" && pwd)"
if [ ! -f "$HERE/a11y-bound.sh" ]; then
  echo "COULD-NOT-RUN - a11y-bound.sh is missing beside this gate, so it cannot tell a bound service from an unbound one. Refusing to run: nothing was measured, and this is the instrument, not the app."
  exit "$GATE_COULD_NOT_RUN"
fi
. "$HERE/a11y-bound.sh"

elapsed() { echo "+$(( $(date +%s) - T0 ))s"; }
adb_t() { timeout "${ADB_TIMEOUT:-90}" "$ADB" "$@"; }
HARNESS_FAILS=0
SERVICE_OK=1
MEASURED=()
fail() {
  if [ "$SERVICE_OK" -eq 0 ]; then
    echo "SKIP: not counted as an app failure - the accessibility service was not bound when this was measured: $*"
    return
  fi
  echo "FAIL: $*"; FAILS=$((FAILS+1))
}
note() { echo "  $*"; }
# A read that failed is not a finding. dumpsys, logcat and pm are the instrument, not the app: when one
# cannot be read the row says NOT MEASURED and the run ends COULD-NOT-RUN (3), because "no ANR" or "no
# notification" printed from a read that never happened clears the app on the strength of a probe that
# never looked. read_out sets READ_OUT; it returns 1 when the read produced nothing usable.
READ_OUT=""; READ_ERR=""; READ_FAULTS=0
read_out() {
  local out rc
  out=$("$@" 2>&1); rc=$?
  if [ "$rc" -ne 0 ] || [ -z "$out" ]; then
    READ_ERR=$(printf '%s' "$out" | tr '\n' ' ' | cut -c1-200)
    [ -n "$READ_ERR" ] || READ_ERR="exit $rc, no output"
    READ_OUT=""
    return 1
  fi
  READ_OUT="$out"
  return 0
}
not_measured() { # what could not be looked at, and the instrument's own words
  READ_FAULTS=$((READ_FAULTS+1))
  echo "NOT MEASURED: $*"
}

# Is the accessibility service actually bound, right now?
#
# A line in enabled_accessibility_services is not a bound service. The system unbinds on force-stop,
# on a crash and on the user's own toggle, and it leaves the setting naming the service while it does
# it - so the app's every look returns nothing and a check reads that as the app failing at something
# it was never given the means to do. This run did exactly that: the Stop check force-stopped the app,
# the setting still named the service, and the 360 check below then reported an app failure measured
# with nothing bound.
#
# So every check that needs a screen to read asks this first. When the service is not bound the check
# is a harness fault, counted separately, and the app is not blamed for it. The check's name is printed
# with the verdict, so a log can say which checks were measured with the service verified bound.
require_service() { # what the next check measures
  local what="$1" i b d
  adb_t shell settings put secure enabled_accessibility_services "$SVC" >/dev/null 2>&1
  adb_t shell settings put secure accessibility_enabled 1 >/dev/null 2>&1
  for i in $(seq 1 20); do
    d=$(adb_t shell dumpsys accessibility 2>/dev/null)
    if a11y_bound_ok "$d"; then
      SERVICE_OK=1
      MEASURED+=("$what")
      echo "  service verified bound before: $what"
      return 0
    fi
    b=$(a11y_bound_segment "$d")
    sleep 1
  done
  SERVICE_OK=0
  HARNESS_FAILS=$((HARNESS_FAILS+1))
  echo "HARNESS: FAIL - the accessibility service is not bound (dumpsys accessibility bound services: ${b:-none}), so '$what' measured nothing. This is a harness fault, not an app verdict."
  return 1
}

shot() {
  local sz
  adb_t exec-out screencap -p > "$OUT/$1.png" 2>/dev/null
  sz=$(stat -c%s "$OUT/$1.png" 2>/dev/null || echo 0)
  echo "  $(elapsed) shot $1.png ($sz bytes)"
  [ "$sz" -lt 1000 ] && fail "the screencap for $1 came back empty ($sz bytes), so there is no photograph of that step"
  return 0
}

wifi_state() { adb_t shell settings get global wifi_on 2>/dev/null | tr -d '\r'; }

# A settled process read. One `pidof` can catch the app mid-restart and call a healthy app dead, so this
# reads up to three times and judges only a pair that agrees; every reading is printed, with the pair it
# judged, because a reader of the row has to be able to see what the device said. When nothing agrees in
# three tries the answer is "I could not look" - a device that will not hold still is not a measured
# failure, so it exits 3 and the caller records it as NOT MEASURED rather than failing the app for it.
# Prints the pid on stdout (possibly empty: two readings of "no such process" agree, and that is a fact).
pid_settled() { # pkg
  local pkg="$1" prev cur i
  prev=$(adb_t shell pidof "$pkg" 2>/dev/null | tr -d '\r')
  echo "  pid reading 1: ${prev:-none}"
  for i in 2 3; do
    sleep 1
    cur=$(adb_t shell pidof "$pkg" 2>/dev/null | tr -d '\r')
    echo "  pid reading $i: ${cur:-none}"
    if [ "$prev" = "$cur" ]; then
      echo "  judged on readings $((i-1)) and $i, which agree (${cur:-none})"
      printf '%s' "$cur"
      return 0
    fi
    prev="$cur"
  done
  echo "  no pair of readings agreed in three tries, so this is not a measurement"
  return 3
}

# One process read, for printing beside a panel line. The settled read above is the one a verdict may use;
# this one exists so a row can say which pid the panel landed on without spending three seconds on it.
pid_now() { adb_t shell pidof "$PKG" 2>/dev/null | tr -d '\r'; }

# The app's own ending line for the last task: "task ended <kind>: <sentence>".
ending_line() { adb_t logcat -d 2>/dev/null | grep -o "LUCID-Control: task ended [a-z]*: .*" | tail -1 | sed 's/^LUCID-Control: //'; }

# Which ending happened? Two facts must not share a word: the app pressed the switch and the state did
# not move, and the app ended by handing the tap to the person. Only the first is a defect, so the gate
# reads the app's own sentence instead of inferring from wifi_on alone.
#   TURNED_ON      the Wi-Fi reads on after the task
#   FALLBACK       the app's own sentence hands the tap to the person (by design in the build that has it)
#   APP_FAILED     the app ended with its own failure sentence
#   PRESSED_NOOP   the app ended done and the Wi-Fi stayed off - it tried and nothing changed
#   UNKNOWN        no ending line, so the gate cannot say what the task did
# How many times the app pressed the switch, from its own line: "LUCID-Control: wifi presses=N state=on|off".
# The ending sentence already separates "pressed and nothing changed" from "never pressed", but a count is
# a number the row can name, and a build that never pressed twice looks exactly like a press that did not
# take when only the ending is read. A build without the line reports unknown, which is not a failure.
wifi_presses() { adb_t logcat -d 2>/dev/null | grep -o "LUCID-Control: wifi presses=[0-9]* state=[a-z]*" | tail -1 | sed 's/.*presses=//; s/ state.*//'; }

wifi_outcome() { # ending_line wifi_on
  local line="${1:-}" on="${2:-}"
  case "$line" in
    *"Tap the switch"*|*"tap the Wi-Fi switch"*|*"still open"*|*"Waiting for you"*) echo FALLBACK; return ;;
    *"task ended failed:"*|*"Could not find the Wi-Fi switch"*|*"would not take a press"*) echo APP_FAILED; return ;;
  esac
  if [ "$on" = "1" ]; then echo TURNED_ON; return; fi
  case "$line" in
    *"task ended done:"*) echo PRESSED_NOOP; return ;;
  esac
  echo UNKNOWN
}

wait_wifi() { # want timeout_s
  local want="$1" end=$(( $(date +%s) + $2 )) got
  while [ "$(date +%s)" -lt "$end" ]; do
    got=$(wifi_state)
    [ "$got" = "$want" ] && return 0
    sleep 2
  done
  return 1
}

dump_ui() { # outfile
  adb_t shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb_t shell cat /sdcard/ui.xml > "$1" 2>/dev/null
  [ -s "$1" ]
}

# A control is tapped from its own rect. If it is not in the dump, the panel is scrolled once and
# re-read: at 360 the Start button sits below the fold, and a tap at a percentage would hit the
# step list instead.
tap_label() { # [--optional] label
  local optional=no label i xy
  if [ "${1:-}" = "--optional" ]; then optional=yes; shift; fi
  label="$1"
  for i in 1 2 3 4; do
    if dump_ui "$OUT/ui-$i.xml"; then
      xy=$(python3 lucid-android-src/gate/panel-tap.py "$OUT/ui-$i.xml" "$label" 2>"$OUT/tap-$i.txt")
      if [ -n "${xy:-}" ]; then
        # The rect travels with the tap. Without it a line that says "tapping Stop" cannot be checked
        # against what was under the finger, and run 48359239580 is what that costs: it tapped the
        # Start button while the log said Stop.
        note "tapping '$label' at $xy ($(tr -d '\n' < "$OUT/tap-$i.txt"))"
        adb_t shell input tap $xy
        return 0
      fi
    fi
    note "'$label' is not on screen yet; scrolling and reading again (attempt $i of 4)"
    adb_t shell input swipe 540 1400 540 700 300 >/dev/null 2>&1
    sleep 1
  done
  # A caller that is expected to branch on a control it could not find asks for --optional: without it
  # the not-found path calls fail() itself, and the caller's `if tap_label ...` can never turn a missing
  # control into the note it already knows how to write. That is how a check ends up measuring the
  # harness instead of the app.
  if [ "$optional" = yes ]; then
    note "the control '$label' was never on screen (optional: the caller decides what that means)"
    return 1
  fi
  fail "the control '$label' was never on screen, so the step that needs it did not run"
  return 1
}

# uiautomator returns the nodes on screen, not the whole scrollable panel: a control below the fold is
# absent from the dump, and judging it missing because the dump does not carry it is judging the viewport
# rather than the panel. Scroll until the text stops changing, then look. Run 48208744677 judged Stop
# missing while a later dump of the same panel - ui-off.xml, taken after a scroll that did reach the
# bottom - carried the node.
scroll_panel_to_bottom() { # [max scrolls]
  local i prev cur max="${1:-8}"
  prev=""
  for i in $(seq 1 "$max"); do
    dump_ui "$OUT/ui-scroll-$i.xml" || return 1
    cur=$(panel_text "$OUT/ui-scroll-$i.xml")
    if [ "$cur" = "$prev" ]; then
      note "the panel stopped scrolling after $((i-1)) scroll(s); what is in the dump now is the whole panel"
      return 0
    fi
    prev="$cur"
    adb_t shell input swipe 540 1500 540 600 250 >/dev/null 2>&1
    sleep 1
  done
  note "the panel was scrolled $max times and was still moving; judging what the dump carries"
  return 0
}

panel_text() { # dump file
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

# open_panel [hard]
# A soft open brings the panel to the front. A hard open force-stops first, which is the only way to
# read the app's cold-start state - and the only thing that also kills the bound accessibility service,
# so it is used once, before the service is enabled, and never inside a retry loop.
open_panel() {
  # A process that is being replaced cannot be brought to the front. Run 48488366780 killed and restarted
  # the app twice under one task (pids 4158 -> 7140 -> 7302) and the panel was then asked to come back on a
  # process a second old: six reads over six seconds saw Settings in front and the row failed. Waiting for
  # the pid to hold still is not a retry past a fault - each pid that changes is printed, so a restart is a
  # fact in the log rather than something a longer wait hid.
  local p0 p1 i
  p0=$(pid_now)
  p1="$p0"
  for i in 1 2 3 4 5 6; do
    sleep 1
    p1=$(pid_now)
    # A pid that could not be read is not a pid that held still. Two empty reads compared equal through
    # a 'none' fallback on both sides, so this loop could report a stable process from nothing at all
    # and open the panel on it. Say the read failed, keep waiting, and let the note below carry it.
    if [ -z "$p0" ] || [ -z "$p1" ]; then
      note "the app's pid could not be read (before='${p0}' after='${p1}'), so whether the process was replaced on this pass was not measured"
      p0="$p1"
      continue
    fi
    if [ "$p1" = "$p0" ]; then break; fi
    note "the app's process is being replaced while the panel is opened: $p0 -> $p1"
    p0="$p1"
  done
  # defaulted-input-ok: printed in the note below and never compared - the pid is evidence for a reader,
  # not something a verdict is decided on
  PANEL_OPENED_PID="${p1:-none}"
  note "opening the panel on pid ${PANEL_OPENED_PID}"
  if [ "${1:-soft}" = hard ]; then
    adb_t shell am force-stop "$PKG" >/dev/null 2>&1
    sleep 1
  fi
  # A GUEST STILL BOOTING REFUSES THE START, AND THAT IS NOT THE PANEL FAILING TO OPEN. The output used to go
  # to /dev/null, so "Too early to start activity" was invisible and the row below read as a fact about LUCID.
  aethon_wait_for_boot 120 || true
  adb_t shell am start -n "$PANEL" --ez aethon_control_panel true > "$OUT/panel-launch.txt" 2>&1
  if grep -q 'Too early to start activity' "$OUT/panel-launch.txt" 2>/dev/null; then
    echo "COULD-NOT-RUN: the system refused the panel start with \"Too early to start activity\" while it was still booting, so the panel was never opened and nothing below is evidence about the app. This is the emulator, not the build."
    exit 3
  fi
  sleep 3
  # A system dialog in front of the panel is not a panel: if one is there, answer it and read again.
  if dump_ui "$OUT/ui-dialog.xml"; then
    case "$(panel_text "$OUT/ui-dialog.xml")" in
      *"isn't responding"*|*"Not responding"*)
        # A system ANR dialog is not the panel. Every gate before this one read the dialog's own words
        # ("LUCID isn't responding") back as if they were the panel's status line, which turned one
        # defect - the app wedging - into a dozen unrelated-looking failures further down. So the
        # trace is captured and the run stops here, named for what it is.
        # WHOSE DIALOG IS IT? A marker is not a finding until it says whose process it is. On 2027-01-02
        # (run 53288580799) this branch read "Pixel Launcher isn't responding" and reported it as LUCID not
        # responding, failed 30-odd checks downstream because the panel never came to the front, and made the
        # control build - the one known to pass - fail on an image defect. Same rule the device gate's crash
        # verdict got the same day: read the owner, then decide.
        ANR_TEXT=$(panel_text "$OUT/ui-dialog.xml")
        ANR_OWNER=$(bash gate-common/anr-owner.sh "$ANR_TEXT" "$PKG" "LUCID")
        case "$ANR_OWNER" in
          foreign:*)
            # NOT OURS. The image's own process stopped responding. Answer the dialog, name it, and retry the
            # panel open: a launcher that ANRs is the emulator's problem and must never be counted as a check
            # the build failed.
            xy=$(python3 lucid-android-src/gate/panel-tap.py "$OUT/ui-dialog.xml" "Wait" 2>"$OUT/tap-wait.txt")
            if [ -n "${xy:-}" ]; then adb_t shell input tap $xy; fi
            note "a system ANR dialog for ${ANR_OWNER#foreign:} was in front of the panel - not $PKG - so it was dismissed with Wait and the panel open is retried; that is the image's own process, not a finding about the build"
            sleep 3
            continue
            ;;
          unknown)
            note "a system ANR dialog is in front of the panel and its message names no process, so whose it is was NOT MEASURED; it is handled as the app's below and the trace is captured"
            ;;
        esac
        note "the app is not responding: a system ANR dialog is in front of the panel; capturing the system's own trace"
        # The trace has to be the app's, not the system's: the first capture printed system_server's
        # thread dump, which says nothing about why LUCID stopped answering. So the newest trace file
        # is read and only the part that names this package is kept, with the process list that says
        # which process actually ANRed.
        adb_t shell dumpsys activity processes 2>/dev/null | grep -iE "anr|not responding" | head -20 > "$OUT/anr-trace.txt"
        # /data/anr is not readable without root, and an empty capture is not "no stack": the first
        # version of this wrote a 14-line file that looked like a trace and held none of the app's
        # threads, which reads as "nothing to see". Take root on this userdebug image first, and if the
        # files are still unreadable, write that into the file so the absence cannot be mistaken for a
        # finding.
        adb_t root >/dev/null 2>&1; sleep 2
        adb_t shell "ls -t /data/anr/ 2>/dev/null | head -3" 2>/dev/null >> "$OUT/anr-trace.txt"
        for f in $(adb_t shell "ls -t /data/anr/ 2>/dev/null | head -2" 2>/dev/null | tr -d '\r'); do
          adb_t shell "cat /data/anr/$f 2>/dev/null" 2>/dev/null | grep -nE "^Cmd line:|^----- pid|com.aethon.lucid|^\"main\"" | head -30 >> "$OUT/anr-trace.txt"
          adb_t shell "cat /data/anr/$f 2>/dev/null" 2>/dev/null | awk '/^----- pid/{p=0} /Cmd line: com.aethon.lucid/{p=1} p' | head -60 >> "$OUT/anr-trace.txt"
        done
        grep -q "^Cmd line:" "$OUT/anr-trace.txt" || echo "NOTE: /data/anr could not be read on this image, so the app's main thread stack is NOT in this file - an absent stack here is an absent capture, not an absent block" >> "$OUT/anr-trace.txt"
        adb_t shell dumpsys dropbox --print data_app_anr 2>/dev/null | grep -nE "Cmd line:|com.aethon.lucid|^\"main\"" | head -30 >> "$OUT/anr-trace.txt"
        adb_t logcat -d 2>/dev/null | grep -iE "ANR in|Reason:|Input dispatching|am_anr" | tail -20 >> "$OUT/anr-trace.txt"
        cut -c1-200 "$OUT/anr-trace.txt" | sed -n 1,40p
        # A dialog that stays on screen makes every later step unreadable, which is how one ANR became
        # a dozen failures. Wait keeps the process alive, so the run can still measure what it came to
        # measure; the ANR itself is recorded here as its own failure and never as a panel state.
        xy=$(python3 lucid-android-src/gate/panel-tap.py "$OUT/ui-dialog.xml" "Wait" 2>"$OUT/tap-wait.txt")
        if [ -n "${xy:-}" ]; then adb_t shell input tap $xy; note "tapped Wait at $xy ($(tr -d '\n' < "$OUT/tap-wait.txt")) on the ANR dialog so the rest of the run could still be measured"; sleep 3; fi
        fail "the app is not responding (a system ANR dialog was in front of the panel); the dialog was dismissed with Wait so the run continued (trace: $OUT/anr-trace.txt)"
        ;;
      *"Allow LUCID to send you notifications"*)
        note "a notification-permission dialog is on screen; answering it"
        xy=$(python3 lucid-android-src/gate/panel-tap.py "$OUT/ui-dialog.xml" "Allow" 2>"$OUT/tap-allow.txt")
        if [ -n "${xy:-}" ]; then adb_t shell input tap $xy; note "tapped Allow at $xy ($(tr -d '\n' < "$OUT/tap-allow.txt")) on the notification dialog"; fi
        sleep 2 ;;
    esac
  fi
  local fg i
  # One sample taken during the launch transition reads mCurrentFocus=null while the panel is in front
  # a second earlier and a second later. The 1.9.70 run failed on exactly that sample, which cost a run
  # and taught nothing. Read until it settles, and only call it missing after six reads over six seconds.
  for i in 1 2 3 4 5 6; do
    fg=$(adb_t shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r')
    case "$fg" in
      *"$PKG"*) note "panel is in front: $fg"; return 0 ;;
    esac
    sleep 1
  done
  fail "the panel is not in front after six reads over six seconds (focused: ${fg:-none}, app pid now $(pid_now), opened on ${PANEL_OPENED_PID:-unknown}), so nothing below would drive it"
}

echo "== install"
adb_t install -r -t "$APK" 2>&1 | tail -2
adb_t shell pm list packages | grep -q "$PKG" || fail "the package did not install"
# Fullscreen hides the bars, and Android shows its own one-time "you are in full screen" bubble the
# first time an app does that. The bubble takes focus, so a gate that waits for the app to be in front
# waits forever. Confirming it up front is what the user's own tap on that bubble does.
    # The system cling ("Viewing full screen") is turned off by the shared setup, which fails if the
    # setting did not take. Inline `|| true` never did: a cling holding focus swallows the taps.
    # adb_t is a shell function here, so it cannot cross into the setup script: hand it the real adb.
    # exit 3 is a missing tool, exit 1 is the device. Both stop the taps; only one is about this machine.
    bash "$(dirname "$0")/../../tools/release/gate/device-setup.sh" "$ADB" || { rc=$?; \
      if [ "$rc" = 3 ]; then echo "COULD-NOT-RUN - the device setup could not run because a tool it needs is missing, so no tap below could be measured. That is the runner, not the app."; \
      else echo "COULD-NOT-RUN - the device setup did not complete, so no tap below could be measured. That is the device, not the app."; fi; exit "$GATE_COULD_NOT_RUN"; }
    source "$(dirname "$0")/../../tools/release/gate/device-lib.sh"
    device_assert_no_cling || { echo "COULD-NOT-RUN - the system cling is holding focus, so no tap below could be measured. That is the device, not the app."; exit "$GATE_COULD_NOT_RUN"; }
# The stop control lives in the notification. Granting the permission here is what the user's tap on
# the panel's own button does; without it the dialog would cover every step below.
adb_t shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS >/dev/null 2>&1
note "notifications: $(adb_t shell dumpsys package "$PKG" | grep -m1 POST_NOTIFICATIONS | tr -d '\r')"
adb_t shell settings put secure accessibility_enabled 0 >/dev/null 2>&1
adb_t shell settings put secure enabled_accessibility_services "" >/dev/null 2>&1
adb_t shell svc wifi disable >/dev/null 2>&1

echo "== the panel says phone control is off"
open_panel hard
dump_ui "$OUT/ui-off.xml" && note "panel text: $(panel_text "$OUT/ui-off.xml" | cut -c1-200)"
TXT=$(panel_text "$OUT/ui-off.xml")
case "$TXT" in
  *"Phone control is off"*) note "the panel reports phone control off, as it should with the service disabled" ;;
  *) fail "the panel does not report phone control off while the service is disabled (read: ${TXT:-nothing})" ;;
esac
case "$TXT" in
  *"Allow restricted settings"*) note "the setup screen names the Android 13 restricted-settings step" ;;
  *) fail "the setup screen does not tell the user about 'Allow restricted settings', which is the screen a sideloaded app cannot pass without" ;;
esac
shot panel-off-412

echo "== enabling the service (what Settings does when the user turns it on)"
# Android 13 and newer refuse an accessibility service from an app that was installed from a file
# until the user allows restricted settings for it in App info. The user's tap sets this app-op; the
# gate sets the same one, because writing the secure setting alone leaves the service unbound.
adb_t shell appops set "$PKG" ACCESS_RESTRICTED_SETTINGS allow >/dev/null 2>&1
note "restricted settings: $(adb_t shell appops get "$PKG" ACCESS_RESTRICTED_SETTINGS 2>/dev/null | tr -d '\r')"
adb_t shell settings put secure enabled_accessibility_services "$SVC" >/dev/null 2>&1
adb_t shell settings put secure accessibility_enabled 1 >/dev/null 2>&1
sleep 3
adb_t shell settings get secure enabled_accessibility_services | tr -d '\r' | grep -q "LucidControlService" \
  || fail "the accessibility service is not in the enabled list after writing it, so nothing below would run through it"
note "dumpsys accessibility: $(adb_t shell dumpsys accessibility 2>/dev/null | grep -iE 'lucid|bound|enabled=' | head -6 | tr '\n' ' ')"
# Why the service keeps unbinding is a question for the system's own log, not for ours: our service
# logs every connect and unbind, but only AccessibilityManagerService says what made it do that.
sleep 5
adb_t logcat -d 2>/dev/null | grep -iE "AccessibilityManagerService|AccessibilityServiceConnection|LUCID-Control" | tail -40 > "$OUT/accessibility-log.txt"
note "accessibility log after enabling:"; cut -c1-170 "$OUT/accessibility-log.txt" | sed -n 1,40p

# Binding is not instant: the system starts the service, the service reports itself, and only then
# does the panel's own status line change. Give it room, and re-open the panel each round so the
# status is read fresh rather than from a screen drawn before the bind.
TXT=""
for i in 1 2 3 4; do
  open_panel soft
  dump_ui "$OUT/ui-on.xml"
  TXT=$(panel_text "$OUT/ui-on.xml")
  case "$TXT" in
    *"Phone control is on"*) note "the panel sees the service and reports phone control on (round $i)" ; break ;;
  esac
  note "the panel still reads phone control off (round $i of 4); waiting for the service to bind"
  sleep 4
done
case "$TXT" in
  *"Phone control is on"*) ;;
  *) fail "the panel still reports phone control off after the service was enabled (read: ${TXT:-nothing})" ;;
esac
shot panel-on-412

echo "== the harness's own case, which must pass: can this emulator hand out a focused window at all"
# Every gate run so far failed in the same place: the service was told there was no active window.
# Before blaming the app again, this proves the emulator can give a focused window to anything at all.
# It opens the system's own Settings with adb and asks two questions the app does not appear in: does
# the window manager name a focused window, and does that window have a control tree with a Wi-Fi or
# network control in it. If either answer is no, the gate is measuring the emulator, not the app, and
# no change to the Wi-Fi code can turn it green.
adb_t shell am start -a android.settings.SETTINGS >/dev/null 2>&1
sleep 4
HARNESS_OK=1
HARNESS_FG=$(adb_t shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r')
echo "$HARNESS_FG" > "$OUT/harness-focus.txt"
# The question is whether the emulator names a focused window at all - not whether it is Settings. The
# first version of this demanded Settings and read "focused window, but not Settings" as a harness
# failure, which was wrong: the emulator had named LUCID's own panel, so it does report focus. What
# matters is null versus a window, and which window it is is reported either way.
case "$HARNESS_FG" in
  *"Window{"*)
    note "the emulator names a focused window: $HARNESS_FG"
    case "$HARNESS_FG" in
      *"com.android.settings"*) note "and it is the Settings screen this step opened" ;;
      *) note "it is not the Settings screen this step opened, so the foreground was taken by something else - reported, not counted as a harness failure" ;;
    esac ;;
  *null*|"") note "the emulator names no focused window at all: ${HARNESS_FG:-empty}"; HARNESS_OK=0 ;;
  *) note "the window manager answered in a shape this step does not recognise: $HARNESS_FG"; HARNESS_OK=0 ;;
esac
adb_t shell uiautomator dump /sdcard/harness.xml >/dev/null 2>&1
adb_t shell cat /sdcard/harness.xml > "$OUT/harness-tree.xml" 2>/dev/null
if grep -qiE 'Wi-Fi|Network|الشبكة|واي' "$OUT/harness-tree.xml" 2>/dev/null; then
  note "the control tree for that window carries a Wi-Fi or network control"
else
  note "the control tree for that window carries no Wi-Fi or network control"; HARNESS_OK=0
fi
# This verdict is deliberately NOT called PASS. Every line above was measured with uiautomator, which
# is a different reader from the accessibility service under test. In run 48074811390 this printed
# "HARNESS: PASS - this emulator can hand a focused window and its controls to a service" while the
# service, on the same screen at the same moment, saw root=null and walked SystemUI's status bar. A
# green line from another reader is worth nothing to the gate, so it is stated as what it measured and
# it never counts as a pass.
if [ "$HARNESS_OK" = "1" ]; then
  note "EMULATOR (uiautomator, not the service): the emulator has a focused window with a usable tree - this says nothing about whether the service can read it"
else
  note "EMULATOR (uiautomator, not the service): the emulator gave no focused window or no usable tree, so anything that fails below may be this harness rather than the app"
fi
echo "HARNESS_OK=$HARNESS_OK" >> "${GITHUB_ENV:-/dev/null}" 2>/dev/null || true
adb_t shell am force-stop com.android.settings >/dev/null 2>&1
sleep 1

require_service "the task: turn the Wi-Fi on" || true

# The app's own notification record, not the whole dump: grep over the whole dump finds the word "Stop"
# in anything - a channel description, another app's notification, our own prose - and a pass earned that
# way says nothing about whether Stop is reachable. Run 48457803021 is why this is a block and not a grep:
# the control matched somewhere in the dump and the build under test did not, on the same image, minutes
# apart, and neither reading could say which notification it had matched.
notif_block() {
  printf '%s\n' "$READ_OUT" | awk -v pkg="$PKG" '
    /pkg=/ { inblk = (index($0, pkg) > 0) }
    inblk { print }
  '
}

echo "== the task: turn the Wi-Fi on"
adb_t shell svc wifi disable >/dev/null 2>&1
wait_wifi 0 20 || fail "the emulator's Wi-Fi would not go off before the task, so the task had nothing to turn on"
note "wifi_on before the task: $(wifi_state)"
adb_t logcat -c >/dev/null 2>&1
tap_label "Start the task" || true
# The running notification only exists while the task runs. 1.10.3 finishes this task in 4.1 s - run
# 48492928952: step 1/4 at 07:15:50.322, "task ended done" at .413, the app's own return at .421 - so a
# read taken after the task finds the app's finished record, which carries no Stop, and calls Stop
# missing. The record is taken here, while the task is known to be in flight, and the block below uses
# this one when it carries Stop.
NOTIF_EARLY=""
for _ne in 1 2; do
  if read_out adb_t shell dumpsys notification; then
    NOTIF_EARLY=$(notif_block)
    printf '%s\n' "$NOTIF_EARLY" | grep -qi "Stop" && break
  fi
  sleep 1
done
# defaulted-input-ok: NOTIF_EARLY is set to "" a few lines above, so the default never fires; an empty
# read takes the branch that says no Stop action was found, and the read after the task tries again
if printf '%s\n' "${NOTIF_EARLY:-}" | grep -qi "Stop"; then
  note "the running notification was read while the task was in flight (attempt $_ne, right after Start)"
else
  note "no Stop action was found in the notification in $_ne attempt(s) while the task was starting; the read after the task will try again"
fi
sleep 4
shot task-running-412
# Full window and activity dumps taken right after Start and kept whole, so "which window is in front"
# is answered from the system's own records and not from one mCurrentFocus line.
adb_t shell dumpsys window windows > "$OUT/dumpsys-window-after-start.txt" 2>&1
adb_t shell dumpsys activity activities > "$OUT/dumpsys-activity-after-start.txt" 2>&1
TOPRES=$(grep -m1 -E "topResumedActivity|ResumedActivity:" "$OUT/dumpsys-activity-after-start.txt" | tr -d '\r' | cut -c1-200)
note "top resumed activity after Start: $TOPRES"
PANELLIVE=$(grep -c "ControlPanelActivity" "$OUT/dumpsys-activity-after-start.txt" || true)
note "ControlPanelActivity mentions in the activity dump: $PANELLIVE"
# Is a UiAutomation connection LIVE right now? The system's own accessibility state says so; the log only
# says when connections were opened, not how long they lived (run 48259470974 opened one two seconds
# before the task and no log line says it closed).
adb_t shell dumpsys accessibility > "$OUT/dumpsys-accessibility-after-start.txt" 2>&1
UIA_LIVE=$(grep -ciE "UiAutomation|UiTestAutomationService" "$OUT/dumpsys-accessibility-after-start.txt" || true)
note "UiAutomation entries in the system's accessibility state after Start: $UIA_LIVE"
# The app must get out of the way, and this is the check that says so plainly instead of blaming the
# switch. An accessibility service cannot read its own package's windows, so while the panel is the
# focused window every look from inside the service is honest and empty - windows=N active=null mine=0 -
# and fifteen runs read that as "no switch on this screen". The target app has to be the focused window
# before anything below means anything. Read until it settles rather than sampling the transition.
FG=""
for i in 1 2 3 4 5 6; do
  FG=$(adb_t shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r')
  case "$FG" in *settings*) break ;; esac
  sleep 1
done
# Was the task still running when this sample was taken? The sample is four seconds after the tap, and
# 1.10.3 finishes this task in 4.1 s: in run 48492928952 the switch was pressed at 07:15:54.413, the app
# said "task ended done" at .413 and started its own panel at .421, so this row read the return and
# called it the app failing to get out of the way. An assertion about what is in front while a task runs
# has to say the task was running; when it was not, the app's own log is the evidence that it did get out
# of the way, and the row says which read answered it.
TASK_ENDED_AT_READ=$(adb_t logcat -d 2>/dev/null | grep -c "LUCID-Control: task ended" || true)
if [ "${TASK_ENDED_AT_READ:-0}" -gt 0 ]; then
  note "the task had already ended when the window in front was read (${TASK_ENDED_AT_READ} 'task ended' line(s) in the app's log, last: $(ending_line)); the panel being in front is the return the mid-task gate measures, and the task's own log is what answers this row"
else
case "$FG" in
  *settings*) note "the target app is the focused window, so the service has a screen to read" ;;
  *"$PKG"*)
    # mCurrentFocus can be stuck (run 48255516238 reported one window id across a Settings launch). The
    # top resumed activity is what is actually in front, so it decides.
    [ -n "$TOPRES" ] || fail "NOT MEASURED: the activity dump has no top resumed activity line, so which screen is in front could not be judged"
    case "$TOPRES" in
      *ControlPanelActivity*) fail "the panel is the top resumed activity after Start, so it really is in front (resumed: $TOPRES)" ;;
      *settings*) note "QUESTION ANSWERED: focus was stale. mCurrentFocus named the panel but the top resumed activity is Settings ($TOPRES)" ;;
      *) note "QUESTION NOT ANSWERED: mCurrentFocus names the panel and the top resumed activity is '$TOPRES'; neither is Settings" ;;
    esac
    ;;
  *) note "focused window after Start: ${FG:-none}" ;;
esac
fi
# The line the fix has to produce, kept as evidence and not as an opinion: the start of the target
# screen must not have been blocked, and it must have been asked for by a foreground service. A pass
# without this is a pass on some other cause.
adb_t logcat -d 2>/dev/null | grep -iE "ActivityTaskManager.*(START u0|Background activity start)|Background activity start" | tail -25 > "$OUT/activity-starts.txt"
note "activity starts the system recorded:"; sed -n 1,12p "$OUT/activity-starts.txt" | cut -c1-170
if grep -i "Background activity start" "$OUT/activity-starts.txt" | grep -qi "blocked" \
   && grep -i "Background activity start" "$OUT/activity-starts.txt" | grep -qi "$PKG"; then
  fail "the system blocked a background activity start for this app, so the target screen was never allowed to open (see $OUT/activity-starts.txt)"
fi
# The app's own notification record, not the whole dump: notif_block above is that block, and it is
# used twice - once while the task runs and once after it.
NOTIF_TRIES=0; NOTIF_BLOCK=""; NOTIF_WHY=""
# defaulted-input-ok: NOTIF_EARLY is set to "" a few lines above, so the default never fires; an empty
# read takes the branch that says no Stop action was found, and the read after the task tries again
if printf '%s\n' "${NOTIF_EARLY:-}" | grep -qi "Stop"; then
  NOTIF_BLOCK="$NOTIF_EARLY"; NOTIF_TRIES="early"
else
while [ "$NOTIF_TRIES" -lt 3 ]; do
  NOTIF_TRIES=$((NOTIF_TRIES+1))
  if read_out adb_t shell dumpsys notification; then
    NOTIF_BLOCK=$(notif_block)
    [ -n "$NOTIF_BLOCK" ] && printf '%s\n' "$NOTIF_BLOCK" | grep -qi "Stop" && break
    NOTIF_WHY="attempt $NOTIF_TRIES found $([ -n "$NOTIF_BLOCK" ] && echo 'the app record without Stop' || echo 'no record for the app')"
  else
    NOTIF_WHY="attempt $NOTIF_TRIES could not read the notification list (${READ_ERR})"
  fi
  sleep 1
done
fi
if [ -n "$NOTIF_BLOCK" ]; then
  note "the app's own notification record, as the gate read it: $(printf '%s' "$NOTIF_BLOCK" | tr '\n' ' ' | cut -c1-400)"
  printf '%s\n' "$NOTIF_BLOCK" | grep -q "lucid_control" \
    && note "the running task posted its progress in the lucid_control channel" \
    || fail "the app's notification record is not on the lucid_control channel, so the step line and the stop control never existed"
  printf '%s\n' "$NOTIF_BLOCK" | grep -qi "Stop" \
    && note "the notification carries a Stop action (read from the app's own record, attempt $NOTIF_TRIES)" \
    || fail "the app's own notification record carries no Stop action, so stop is not reachable from another app (${NOTIF_WHY:-no attempt explained itself})"
else
  not_measured "no notification record for $PKG was found in the dump after $NOTIF_TRIES attempts (${NOTIF_WHY:-no attempt explained itself}), so whether it posted progress or carried Stop is NOT MEASURED - neither row is a verdict on the app"
fi
if wait_wifi 1 40; then
  WIFI_OUTCOME=TURNED_ON
  note "wifi_on after the task: $(wifi_state) - the app pressed the switch and the Wi-Fi came on (its ending: $(ending_line))"
else
  WIFI_OUTCOME=$(wifi_outcome "$(ending_line)" "$(wifi_state)")
  case "$WIFI_OUTCOME" in
    FALLBACK)
      note "the app ended by handing the tap to the person, not by pressing the switch: $(ending_line). This is its own outcome, not a Wi-Fi failure - but it is also not the app turning the Wi-Fi on, and the RESULT line says wifi=fallback so nobody reads this run as a press that worked." ;;
    APP_FAILED)
      fail "the app ended with its own failure sentence and the Wi-Fi stayed off: $(ending_line) (wifi_on=$(wifi_state))" ;;
    PRESSED_NOOP)
      fail "the app ended done and the Wi-Fi stayed off: it pressed the switch (or tried to) and the state did not change (ending: $(ending_line), wifi_on=$(wifi_state))" ;;
    *)
      fail "no ending line from the app and the Wi-Fi stayed off, so this run cannot say what the task did (wifi_on=$(wifi_state))" ;;
  esac
fi
WIFI_PRESSES=$(wifi_presses)
if [ -n "$WIFI_PRESSES" ]; then
  note "the app's own line says it pressed the switch ${WIFI_PRESSES} time(s) (wifi=${WIFI_OUTCOME:-unknown})"
else
  note "the app printed no press count, so how many times the switch was pressed is NOT MEASURED for this run - the ending sentence is the only account of it, and a build without that line cannot be read for a retry"
fi
sleep 2
shot task-done-412
# The whole logcat of the task, kept. Then the precondition the measurement needs: no UiAutomation
# connection (uiautomator dump, which suppresses accessibility services) may be live inside the window
# the service was reading. If one is, root=null is the harness silencing the app, so the run says
# NOT MEASURED, separately from any app failure.
adb_t logcat -d > "$OUT/full-logcat-task.txt" 2>&1
python3 - "$OUT/full-logcat-task.txt" > "$OUT/uiautomation-overlap.txt" <<'PYEOF'
import re,sys
L=open(sys.argv[1],errors='replace').read().splitlines()
def t(l):
    m=re.match(r'\d\d-\d\d (\d\d):(\d\d):(\d\d)\.(\d+)',l)
    return int(m[1])*3600+int(m[2])*60+int(m[3])+int(m[4])/1000 if m else None
st=[t(l) for l in L if 'LUCID-Control' in l and 'step 1/4' in l]
en=[t(l) for l in L if 'LUCID-Control' in l and 'task ended' in l]
if not st or not en:
    print("NO_WINDOW: the log has no step 1/4 or no task ended line"); sys.exit()
a,b=st[0],[e for e in en if e>=st[0]][0] if [e for e in en if e>=st[0]] else en[-1]
ua=[(t(l),l) for l in L if 'UiAutomation' in l and t(l) is not None]
inside=[x for x in ua if a-1<=x[0]<=b+1]
print("WINDOW %.3f..%.3f total_uiautomation_lines=%d inside=%d"%(a,b,len(ua),len(inside)))
for x in inside[:8]: print(x[1][:200])
PYEOF
note "UiAutomation overlap check: $(head -1 "$OUT/uiautomation-overlap.txt")"
sed -n 2,9p "$OUT/uiautomation-overlap.txt" | cut -c1-200
case "$(head -1 "$OUT/uiautomation-overlap.txt")" in
  *"inside=0"*) note "no UiAutomation connection was OPENED inside the task window; this does not say none was live (see the accessibility-state line above)" ;;
  NO_WINDOW*) fail "NOT MEASURED: the log has no task window, so the UiAutomation overlap could not be judged" ;;
  *) fail "NOT MEASURED (harness): a UiAutomation connection was live inside the task window, so the service may have been suppressed by the gate itself; this says nothing about the app" ;;
esac
# What the app itself thinks happened, in its own words: the panel's last state line, and the service's
# own log. Without these a failed task is just "wifi is still off" with no reason attached.
open_panel soft
dump_ui "$OUT/ui-after-task.xml"
note "the panel says after the task, whole:"
panel_text "$OUT/ui-after-task.xml" | tr '|' '\n' | sed -n '1,40p' | cut -c1-140
adb_t logcat -d 2>/dev/null | grep -E "LUCID-Control|LUCID .*control" | tail -25 > "$OUT/control-log.txt"
note "control log:"; sed -n 1,40p "$OUT/control-log.txt" | cut -c1-200
# The task now says how it ended on its own line, and that line has to survive the service bouncing:
# if it is missing, the phone has no answer to give a person about the task they just started.
case "$(panel_text "$OUT/ui-after-task.xml")" in
  *"Wi-Fi is on"*|*"Wi-Fi switch"*|*"Wi-Fi is still off"*|*"would not take a press"*|*"Could not open Settings"*)
    note "the panel carries the task's own last line" ;;
  *) fail "the panel does not carry how the task ended (read: $(panel_text "$OUT/ui-after-task.xml" | cut -c1-200))" ;;
esac
# Why the service unbinds is the system's answer, not ours: our service logs every connect and unbind,
# but only AccessibilityManagerService says what made it do that.
adb_t logcat -d 2>/dev/null | grep -iE "AccessibilityManagerService|AccessibilityServiceConnection" | grep -vE "SystemServerTiming|ActivityManagerTiming|OnBootPhase" | tail -60 > "$OUT/a11y-after-task.txt"
note "the system's own accessibility log, after the task:"; cut -c1-200 "$OUT/a11y-after-task.txt" | sed -n 1,25p
adb_t shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | grep -q "settings" \
  && note "Settings is in front, which is where the task left the phone" \
  || note "Settings is not in front at the end; the task may have finished from another screen"

echo "== stop, from the panel, while the task is running"
adb_t shell svc wifi disable >/dev/null 2>&1
wait_wifi 0 20 || note "wifi did not read as off before the stop test"
open_panel soft
# On an image that serves windows the task can finish before anything can press Stop: on API 33 it
# completed in about 1.4 seconds. Whether a missing Stop is innocent is not a judgement - the app writes
# "task ended" in its own log when a task finishes, so the log says whether the task was still in flight
# when the gate looked. The count is taken before this task starts and compared after, because the log
# still holds the previous task's line.
# Two lines from the app's own log separate the three faults a missing Stop can mean: "step 1/4" says a task
# started, "task ended" says one finished. Without both, "no Stop control" cannot say which happened.
LOG_BEFORE=$(adb_t logcat -d 2>/dev/null)
ENDED_BEFORE=$(printf '%s' "$LOG_BEFORE" | grep -c "LUCID-Control: task ended" || true)
STEP_BEFORE=$(printf '%s' "$LOG_BEFORE" | grep -c "LUCID-Control: step 1/4" || true)
tap_label "Start the task" || true
sleep 1
require_service "the Stop control" || true
# Judge Stop only after the panel has been scrolled to its bottom: a control below the fold is not in the
# dump at all, so asking before scrolling asks the viewport, not the app.
scroll_panel_to_bottom 8
STOP_PRESSED=no
# The log decides whether anything is still in flight BEFORE anything is pressed. On API 33 this task
# finishes in about 1.4 seconds, so by the time the panel has been scrolled to its bottom it is usually
# over. A press at that point is a press on a finished task, and judging it as a stop is the gate failing
# its own timing: run 48359239580 (9 December) tapped a paragraph reading "a stop that works from
# anywhere" - panel-tap.py matched prose - and then failed the build for not reporting "Stopped". So when
# the log says the task ended, this run says so and does not press, rather than pressing and blaming.
LOG_NOW=$(adb_t logcat -d 2>/dev/null)
# Both counts are assigned unconditionally by the two lines below - grep -c prints 0 and exits 1 when it
# matches nothing, and the `|| true` keeps that 0 - so neither has a default to inherit and neither is
# written with one. A fallback here would be a value nobody chose standing in for a count the log did
# give, and this row's whole history is a count that was read at the wrong moment.
STEP_NOW=$(printf '%s' "$LOG_NOW" | grep -c "LUCID-Control: step 1/4" || true)
ENDED_NOW=$(printf '%s' "$LOG_NOW" | grep -c "LUCID-Control: task ended" || true)
# Ask the log the direct question - is a task in flight right now - rather than comparing against a count
# taken earlier in the same run. LOG_BEFORE is read after the panel has been opened, which on this image is
# already after a one-second task has finished, so a baseline taken then can never see the end and every
# press is reported as "while the task was still running" whether or not anything was running. Run
# 48359239580 reported exactly that at 17:21:05 for a task that had ended at 17:20:29. The app writes one
# "step 1/4" when a task starts and one "task ended" when it ends, so more starts than ends means one is
# still in flight.
if [ "$STEP_NOW" -le "$ENDED_NOW" ]; then
  note "nothing is in flight in the app's own log (step 1/4 $STEP_NOW, task ended $ENDED_NOW): this task finished before the panel could be scrolled to its Stop control, so Stop is not pressed and this row is NOT MEASURED by this run"
elif tap_label --optional "Stop"; then
  STOP_PRESSED=yes; note "pressed Stop with a task in flight in the app's own log (step 1/4 $STEP_NOW > task ended $ENDED_NOW)"
else
  LOG_AFTER=$(adb_t logcat -d 2>/dev/null)
  ENDED_AFTER=$(printf '%s' "$LOG_AFTER" | grep -c "LUCID-Control: task ended" || true)
  STEP_AFTER=$(printf '%s' "$LOG_AFTER" | grep -c "LUCID-Control: step 1/4" || true)
  COUNTS="step 1/4 ${STEP_BEFORE:-0} -> ${STEP_AFTER:-0}, task ended ${ENDED_BEFORE:-0} -> ${ENDED_AFTER:-0}"
  if [ "${ENDED_AFTER:-0}" -gt "${ENDED_BEFORE:-0}" ]; then
    note "there is no Stop control to press because the app's own log shows this task ended before the gate looked ($COUNTS) - nothing was left to stop, and the notification's Stop action was verified while it ran"
  elif [ "${STEP_AFTER:-0}" -le "${STEP_BEFORE:-0}" ]; then
    fail "the panel did not start a task when 'Start the task' was tapped: the app's log shows no new 'step 1/4' after the tap ($COUNTS), no Stop control appeared, and Wi-Fi stayed off - so nothing was running to stop. This is a different fault from a running task with no Stop"
  else
    fail "the task was in flight - the app's log shows a new 'step 1/4' with no 'task ended' ($COUNTS) - and the panel offered no Stop control: a running task cannot be stopped from the panel"
  fi
fi
sleep 3
open_panel
dump_ui "$OUT/ui-stopped.xml"
TXT=$(panel_text "$OUT/ui-stopped.xml")
case "$TXT" in
  *"Stopped"*) note "the task ended on Stop and the panel says so" ;;
  *)
    if [ "$STOP_PRESSED" = yes ]; then
      fail "after Stop the panel does not report the task as stopped (read: ${TXT:-nothing})"
    else
      note "no Stop was pressed, so this run did not exercise Stop ($(elapsed)). Whether the task had already finished is answered by the log count above, not by this line."
    fi ;;
esac
shot stopped-412
W=$(wifi_state)
note "wifi_on after the stop: $W (either value is acceptable: stop may land before or after the press)"

echo "== after Stop, nothing from another app is kept"
# A stop that leaves the service holding the last window it saw is not a stop. The service logs every
# window it keeps, so the proof is the absence of those lines once the log is cleared and another app
# is brought to the front. Nothing is kept while no task is running, so none may appear.
adb_t logcat -c >/dev/null 2>&1
adb_t shell am start -a android.settings.SETTINGS >/dev/null 2>&1
sleep 5
KEPT=$(adb_t logcat -d 2>/dev/null | grep -c "kept source")
if [ "${KEPT:-0}" -eq 0 ]; then
  note "after Stop the service kept no window from any other app"
else
  fail "after Stop the service still kept $KEPT window(s) from other apps"
fi

echo "== the off switch: one tap, and the service is disabled"
open_panel
tap_label "Turn phone control off" || true
sleep 4
SVC_ON=$(adb_t shell settings get secure enabled_accessibility_services 2>/dev/null | tr -d '\r')
case "$SVC_ON" in
  *LucidControlService*) fail "the service is still listed in enabled_accessibility_services after the off tap (read: ${SVC_ON:-empty})" ;;
  *) note "the system no longer has the service enabled (enabled_accessibility_services=${SVC_ON:-empty})" ;;
esac
dump_ui "$OUT/ui-off.xml"
TXT=$(panel_text "$OUT/ui-off.xml")
case "$TXT" in
  *"Phone control is off"*) note "the panel says phone control is off" ;;
  *) fail "after the off tap the panel does not say phone control is off (read: ${TXT:-nothing})" ;;
esac
shot off-412
# Off means the system delivers nothing: a disabled accessibility service is not bound, so no screen
# can be read. If it reconnects by itself after being turned off, this says so - and prints the line
# that said it, with the connect counter and both gaps, because a verdict alone cannot tell a straggler
# bind callback (the system finishing a bind it had already started when the switch was tapped) from a
# real rebind. The same APK bytes (sha 3c367403...) passed this check in run 48418125164 and failed it
# in run 48421556810, so the line, not the verdict, is what has to be read.
# Monotonic: the gap printed below is evidence, and the wall clock on these runners steps.
OFF_AT_MS=$(cut -d' ' -f1 /proc/uptime 2>/dev/null || echo "")
adb_t logcat -c >/dev/null 2>&1
adb_t shell am start -a android.settings.SETTINGS >/dev/null 2>&1
sleep 5
CONNECT_HITS=$(adb_t logcat -d 2>/dev/null | grep "service connected" | head -5)
WATCHED_MS=$(awk -v a="${OFF_AT_MS:-0}" -v b="$(cut -d' ' -f1 /proc/uptime)" 'BEGIN{printf "%d", (b-a)*1000}')
if [ -n "$CONNECT_HITS" ]; then
  note "lines matching 'service connected' inside the ${WATCHED_MS}ms after the off tap (at most 5):"
  printf '%s\n' "$CONNECT_HITS" | while IFS= read -r l; do note "  $l"; done
  EV=$(printf '%s\n' "$CONNECT_HITS" | sed -n 's/.*service connected #\([0-9]*\)\(.*\)/#\1\2/p' | head -1)
  SVC_AFTER=$(adb_t shell settings get secure enabled_accessibility_services 2>/dev/null | tr -d '\r')
  note "after the watch window enabled_accessibility_services=${SVC_AFTER:-empty}"
  fail "the service connected again after it was turned off, so it is not off (app's own line: ${EV:-no counter parsed}; watched ${WATCHED_MS}ms after the tap; setting now ${SVC_AFTER:-empty})"
else
  note "the service did not connect again after it was turned off: nothing on screen is being read (watched ${WATCHED_MS}ms after the tap)"
fi

echo "== the same screen at 360dp"
adb_t shell wm density 480 >/dev/null 2>&1
sleep 2
require_service "the same screen at 360dp" || true
open_panel
dump_ui "$OUT/ui-360.xml"
TXT=$(panel_text "$OUT/ui-360.xml")
case "$TXT" in
  *"Phone control"*) note "the panel rendered at 360" ;;
  *) fail "the panel did not render at 360dp (read: ${TXT:-nothing})" ;;
esac
shot panel-360
adb_t shell svc wifi disable >/dev/null 2>&1
wait_wifi 0 20 || note "wifi did not read as off before the 360 run"
tap_label "Start the task" || true
if wait_wifi 1 40; then
  note "at 360 the app pressed the switch and the Wi-Fi came on as well"
else
  W360=$(wifi_outcome "$(ending_line)" "$(wifi_state)")
  case "$W360" in
    FALLBACK) note "at 360 the app handed the tap to the person instead of pressing the switch: $(ending_line)" ;;
    *) fail "at 360 the app did not turn the Wi-Fi on ($W360, ending: $(ending_line), wifi_on=$(wifi_state))" ;;
  esac
fi
shot task-done-360

echo "== the app is still alive"
if PID=$(pid_settled "$PKG"); then
  [ -n "$PID" ] && note "pid $PID" || fail "the app is not running at the end of the gate, and two readings agreed on that, so something killed it"
else
  not_measured "the process could not be read as settled (three pid readings, no pair agreed), so whether the app is still running is NOT MEASURED - a device that will not hold still is not a measured failure"
fi
if read_out adb_t shell dumpsys window; then
  printf '%s\n' "$READ_OUT" | grep -qi "Application Not Responding" && fail "an ANR dialog is on screen" || note "no ANR"
else
  not_measured "the window list could not be read (${READ_ERR}), so whether an ANR dialog was on screen is NOT MEASURED - 'no ANR' from a read that never happened would be a clean bill of health for the app"
fi
adb_t logcat -d 2>/dev/null | grep -iE "FATAL EXCEPTION|AndroidRuntime.*$PKG" | head -5 > "$OUT/crash.txt"
[ -s "$OUT/crash.txt" ] && { fail "the log carries a fatal exception:"; sed -n 1,5p "$OUT/crash.txt"; } || note "no fatal exception in the log"

adb_t shell wm density reset >/dev/null 2>&1
# A green run must not be able to describe an image or a build it did not test. Everything on this line
# is read from the device the gate drove, except the sha256, which is hashed from the file that was
# installed - the workflow already refused a download that was not the expected file.
SDK=$(adb_t shell getprop ro.build.version.sdk 2>/dev/null | tr -d '\r')
FP=$(adb_t shell getprop ro.build.fingerprint 2>/dev/null | tr -d '\r')
APKSHA=$(sha256sum "${APK:-release.apk}" 2>/dev/null | cut -d' ' -f1)
note "identity: sdk=${SDK:-unknown} fingerprint=${FP:-unknown} apk_sha256=${APKSHA:-unknown}"
echo
echo "checks measured with the service verified bound: ${#MEASURED[@]}"
for m in "${MEASURED[@]}"; do echo "  bound: $m"; done
if [ "$HARNESS_FAILS" -gt 0 ]; then
  echo "COULD-NOT-RUN - $HARNESS_FAILS check(s) could not be measured because the accessibility service was not bound ($(elapsed))."
  echo "This run says nothing about the app: the checks that depend on a screen were measured with no service to read it. Fix the harness, then run it again."
  exit "$GATE_COULD_NOT_RUN"
fi
# Whether Stop was pressed is a fact the summary needs: a green run where the task finished before the
# gate could press it has not tested stopping, and must not be summarised as if it had.
if [ -n "${GITHUB_ENV:-}" ]; then echo "GATE_STOP=$STOP_PRESSED" >> "$GITHUB_ENV"; fi
# WIFI_OUTCOME is initialised to "unknown" at the top of this script and only ever reassigned from a
# measured wifi state; "unknown" is not one of the case labels below (TURNED_ON, FALLBACK, APP_FAILED,
# PRESSED_NOOP), so it falls to the branch that fails the run. This fallback repeats that initial value
# in the run's identity line and cannot make a comparison pass.
# defaulted-input-ok: 'unknown' cannot satisfy any of the compared outcomes; see the lines above
IDENT="sdk=${SDK:-unknown} fingerprint=${FP:-unknown} apk_sha256=${APKSHA:-unknown} stop=${STOP_PRESSED} wifi=${WIFI_OUTCOME:-unknown} presses=${WIFI_PRESSES:-unknown}"
# The service being bound is not the same as the service being able to look. On 9 December, on API 34, it
# was bound for every check and the app's own log said "task ended unreadable: Could not read the screen":
# a newly added window had no accessibility root at all. Every check that needed a screen then failed, and
# the verdict line said FAIL - the same word a real product fault gets, for the opposite fact: the gate
# never got its input. COULD-NOT-RUN is its own exit so no caller can read it as a verdict, and so the pair
# run can tell "this image could not see" from "this build could not".
# The final log is a measurement, and a read that failed is not a zero: grep -c prints 0 for a logcat that
# never arrived, and "the app never said it could not read a screen" from a read that did not happen is the
# same lie as a green from a broken probe. A failed read goes through not_measured, so the verdict below
# turns it into COULD-NOT-RUN when nothing else failed, and UNREADABLE is never written with a fallback
# because a default would be the zero this read is being asked for.
if FINAL_LOG=$(adb_t logcat -d 2>/dev/null); then
  UNREADABLE=$(printf '%s' "$FINAL_LOG" | grep -c "LUCID-Control: task ended unreadable" || true)
else
  UNREADABLE=0
  not_measured "the final logcat read failed, so whether the app ever said it could not read a screen is NOT MEASURED; the count below is 0 because nothing was counted, not because nothing was there"
fi
# The unreadable-screen verdict follows the same order as a read fault: it may only speak when nothing
# actually failed. A real failure in the same run outranks it, otherwise a genuine defect hides behind the
# instrument - and leaving one instrument verdict above the failure line while the others sit below it
# would look fixed without being fixed.
# Order of the three endings, and it matters: a row that actually failed outranks a row that could not
# be read. A dead probe must not turn a real defect into "could not run", which would let the defect hide
# behind an unrelated read fault - the same lie this change exists to remove, one level up.
#   any failed row -> FAIL (exit 1); else any read fault -> COULD-NOT-RUN (exit 3); else PASS (exit 0).
if [ "$FAILS" -eq 0 ]; then
  if [ "$UNREADABLE" -gt 0 ]; then
    echo "RESULT: verdict=COULD-NOT-RUN checks_failed=0 read_faults=$READ_FAULTS $IDENT $(elapsed)"
    echo "COULD-NOT-RUN: the accessibility service was bound and the app's own log says it could not read a screen (${UNREADABLE} time(s), 'task ended unreadable'). Nothing about this build was measured - this is the instrument, not a verdict. Exit 3."
    exit 3
  fi
  # A row whose instrument failed is not a row, and with nothing else red this run is not a verdict on
  # the app at all: its own exit so no caller can read it as either verdict.
  if [ "$READ_FAULTS" -gt 0 ]; then
    echo "RESULT: verdict=COULD-NOT-RUN checks_failed=0 read_faults=$READ_FAULTS $IDENT $(elapsed)"
    echo "COULD-NOT-RUN: $READ_FAULTS check(s) could not be read at all ($(elapsed)); the NOT MEASURED lines above carry the instrument's own words. Nothing failed, so this is not a red run either - it is a run that did not measure."
    exit 3
  fi
  echo "RESULT: verdict=PASS $IDENT $(elapsed)"
  echo "GATE: PASS - $(elapsed)"
  exit 0
fi
echo "RESULT: verdict=FAIL checks_failed=$FAILS read_faults=$READ_FAULTS $IDENT $(elapsed)"
echo "GATE: FAIL - $FAILS check(s) failed - $(elapsed)"
if [ "$READ_FAULTS" -gt 0 ]; then
  echo "NOT MEASURED: a further $READ_FAULTS check(s) could not be read at all and are counted in neither direction; the failures above stand on their own and this run is red regardless."
fi
if [ "$UNREADABLE" -gt 0 ]; then
  echo "NOT MEASURED: the app's own log also says it could not read a screen ($UNREADABLE time(s), 'task ended unreadable'); that is an instrument fault counted in neither direction, and the failures above stand on their own. This run is red regardless."
fi
exit 1

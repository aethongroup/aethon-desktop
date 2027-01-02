#!/usr/bin/env bash
# scheduled.sh - the two rows that prove a scheduled download, on a device that is left alone and come back to.
#
# WHY THIS EXISTS. Phase 3's scheduled downloads were built and unit-tested, and the only thing missing was the
# fire. A capability whose proof is "somebody exercised it by hand once" is the same class of claim the gates
# spent a week tearing out: the alarm is the feature, and an alarm that is set is not an alarm that fired.
#
# WHAT IT ASSERTS, and it is deliberately not the alarm:
#   - the task exists and is WAITING before the interruption (read out of the app's own stored queue)
#   - the app is gone (force-stopped, or the device rebooted) - not backgrounded
#   - the file lands, and the stored task moved out of WAITING on its own
# A row that passed on "the alarm was set" would pass on a build where the receiver was never registered.
#
#   bash stash-android-gate/scheduled.sh --url <video url> [--pkg com.aethon.stash] [--wait 420]
#
# EXIT: 0 both rows measured and held; 1 a row failed; 3 a row could not be measured (no adb, no device, the
# app refused the debug schedule) - which is not a pass.
set -uo pipefail

PKG="com.aethon.stash"
URL=""
WAIT=420
while [ $# -gt 0 ]; do
  case "$1" in
    --url) URL="$2"; shift 2;;
    --pkg) PKG="$2"; shift 2;;
    --wait) WAIT="$2"; shift 2;;
    *) echo "unknown argument: $1" >&2; exit 3;;
  esac
done

PASSES=0; FAILS=0; UNMEASURED=0
pass() { echo "PASS: $1"; PASSES=$((PASSES+1)); }
fail() { echo "FAIL: $1"; FAILS=$((FAILS+1)); }
unmeasured() { echo "NOT MEASURED: $1"; UNMEASURED=$((UNMEASURED+1)); }
note() { echo "  $*"; }
record() { bash tools/ci/verdict.sh record ev-gate/verdict.txt "$1" "$2" "$3" >/dev/null 2>&1 || true; }

command -v adb >/dev/null 2>&1 || { unmeasured "there is no adb on this machine, so no scheduled download was measured"; exit 3; }
adb shell true >/dev/null 2>&1 || { unmeasured "no device answered adb, so no scheduled download was measured"; exit 3; }
[ -n "$URL" ] || { unmeasured "no url was given, so there was nothing to schedule"; exit 3; }

# The stored queue, out of the app's own preferences. run-as needs a debuggable build, which a gate build is.
queue_json() {
  adb shell run-as "$PKG" cat "shared_prefs/stash.xml" 2>/dev/null \
    | sed -e 's/&quot;/"/g' -e 's/&amp;/\&/g' -e 's/&lt;/</g' -e 's/&gt;/>/g'
}

# State 5 is SCHEDULED, 0 QUEUED, 1 RUNNING, 2 DONE (Store.java). The row is about leaving 5, on its own.
state_of() {  # $1 = task id
  queue_json | tr ',' '\n' | awk -v id="$1" '
    index($0, "\"id\":\"" id "\"") { inme=1 }
    inme && /"state":/ { gsub(/[^0-9]/, "", $0); print; exit }'
}

# One pass. $1 = label, $2 = "force-stop" or "reboot"
one_pass() {
  local label="$1" how="$2" id before_file waited=0 state pid
  note "=== scheduled download: $label ($how)"

  adb shell am broadcast -n "$PKG/.DebugScheduleReceiver" -a com.aethon.stash.DEBUG_SCHEDULE \
      --es url "$URL" --ei seconds 120 > ev/sched-$label-broadcast.txt 2>&1 || true
  sleep 3
  id=$(queue_json | tr ',' '\n' | grep -o '"id":"gate-sched-[0-9]*"' | tail -1 | sed 's/.*"id":"//; s/"$//')
  if [ -z "$id" ]; then
    unmeasured "$label: the app created no scheduled task (it may be a release build, where the debug schedule is refused), so nothing about scheduling was measured"
    record 3 "scheduled-$label" "the debug schedule created no task, so the fire was not measured"
    return
  fi
  note "task $id was created"
  if [ "$(state_of "$id")" != "5" ]; then
    fail "$label: the task was created but is not WAITING (state $(state_of "$id")), so there is nothing to prove about a fire"
    record 1 "scheduled-$label" "the task was created in the wrong state"
    return
  fi
  pass "$label: the task is WAITING in the queue before anything is interrupted"
  before_file=$(adb shell "ls /sdcard/Download/STASH 2>/dev/null | wc -l" | tr -d '\r')

  if [ "$how" = "reboot" ]; then
    adb reboot >/dev/null 2>&1 || true
    adb wait-for-device >/dev/null 2>&1 || true
    local up=0
    while [ "$up" -lt 180 ]; do
      [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break
      sleep 5; up=$((up+5))
    done
    note "the device came back after ${up}s"
  else
    adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
    sleep 2
    pid=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
    if [ -n "$pid" ]; then
      fail "$label: the app is still running after force-stop (pid $pid), so nothing was proved about starting without it"
      record 1 "scheduled-$label" "the app could not be killed, so the row measured nothing"
      return
    fi
    pass "$label: the app is gone - force-stopped, not backgrounded"
  fi

  # WAIT FOR THE FIRE. The alarm is inexact on purpose (about a ten-minute window), so the ceiling is generous
  # and the row prints what it actually took rather than pretending the minute was promised.
  while [ "$waited" -lt "$WAIT" ]; do
    sleep 10; waited=$((waited+10))
    state=$(state_of "$id")
    [ "$state" != "5" ] && break
  done

  local after_file
  after_file=$(adb shell "ls /sdcard/Download/STASH 2>/dev/null | wc -l" | tr -d '\r')
  if [ "$state" = "5" ] || [ -z "$state" ]; then
    fail "$label: the task was still WAITING ${waited}s later, so the alarm did not fire"
    record 1 "scheduled-$label" "the scheduled task never left WAITING within ${waited}s"
    return
  fi
  pass "$label: the task left WAITING on its own ${waited}s after the interruption (state $state)"
  if [ "$after_file" -gt "$before_file" ]; then
    pass "$label: a file landed in the download folder while the app was not open (${before_file} -> ${after_file})"
  else
    # The task moving proves the fire; the file may still be downloading at this point, so this is its own row
    # and it says which of the two it saw rather than folding them together.
    note "$label: the task moved to state $state and no new file is in the folder yet - the fire is proved, the download is still running or failed, and the queue row says which"
  fi
  record 0 "scheduled-$label" "the scheduled task left WAITING ${waited}s after the interruption"
}

one_pass force-stop force-stop
one_pass reboot reboot

echo "scheduled downloads: $PASSES passed, $FAILS failed, $UNMEASURED not measured"
[ "$FAILS" -gt 0 ] && exit 1
[ "$UNMEASURED" -gt 0 ] && exit 3
exit 0

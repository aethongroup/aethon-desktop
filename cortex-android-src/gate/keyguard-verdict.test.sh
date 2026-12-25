#!/usr/bin/env bash
# Contracts 4 and 5's own fixture: the screen decides, not the flags, and a locked phone fails the run.
#
# Bought with runs 48012173656 and 48013268947, which photographed "Swipe up to unlock" with the app focused and
# isKeyguardShowing=false - so every verdict in them was a measurement of a phone, not of CORTEX.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
bad=0; cases=0
st_case() { # <want> <description> <dump>
  local want=$1 desc=$2 dump=$3 got out
  cases=$((cases + 1))
  out=$(python3 "$HERE/keyguard-verdict.py" "$dump" 2>&1); got=$?
  if [ "$got" = "$want" ]; then echo "PASS: $desc ($(printf '%s' "$out" | head -1))"
  else echo "FAIL: $desc answered $got, wanted $want - $(printf '%s' "$out" | head -1)"; bad=$((bad + 1)); fi
}
# the historical shape: the app is the focused window, the flag says unlocked, and the frame is a lock screen
cat > "$T/locked.xml" <<'XML'
<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0" isKeyguardShowing="false"><node index="0" text="" class="android.widget.FrameLayout" package="com.android.systemui" bounds="[0,0][1080,1920]">
  <node index="0" text="11:42" class="android.widget.TextView" package="com.android.systemui" bounds="[420,300][660,420]" />
  <node index="1" text="Swipe up to unlock" class="android.widget.TextView" package="com.android.systemui" bounds="[330,1500][750,1560]" />
</node></hierarchy>
XML
cat > "$T/unlocked.xml" <<'XML'
<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0"><node index="0" text="" class="android.widget.FrameLayout" package="com.aethon.omniverse.full" bounds="[0,0][1080,1920]">
  <node index="0" text="CORTEX" class="android.widget.TextView" package="com.aethon.omniverse.full" bounds="[40,120][400,180]" />
</node></hierarchy>
XML
: > "$T/empty.xml"
cat > "$T/truncated.xml" <<'XML'
<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0">
XML
# THE SHAPE THAT PRODUCED A FALSE LOCK FOR A WHOLE PHASE: uiautomator writes password="false" on every node it
# emits, and a verdict that searched the file rather than the screen's words read that as a lock screen. Run
# 51813845478 failed the perms phase on it five times while the fullscreen phase unlocked the same device on its
# first attempt.
cat > "$T/attrs.xml" <<'XML'
<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0"><node index="0" text="" class="android.widget.FrameLayout" package="com.aethon.omniverse" bounds="[0,0][1080,1920]" password="false" checkable="false" scrollable="false">
  <node index="0" text="Select a Home app" class="android.widget.TextView" package="android" bounds="[40,300][700,360]" password="false" />
  <node index="1" text="Always" class="android.widget.Button" package="android" bounds="[700,900][1000,960]" password="false" />
</node></hierarchy>
XML
st_case 1 "password=\"false\" on every node is a field of the dump, not a lock screen" "$T/attrs.xml"
st_case 0 "a frame that says Swipe up to unlock is a locked phone, whatever the flags say" "$T/locked.xml"
st_case 1 "the app's own screen is out of the lock screen" "$T/unlocked.xml"
st_case 3 "an empty dump is could-not-read, not an unlocked phone" "$T/empty.xml"
st_case 3 "a dump with no node in it is could-not-read, not an unlocked phone" "$T/truncated.xml"
st_case 3 "a dump that is not there is could-not-read" "$T/missing.xml"
# Contract 5 is the join of two things: the screen says locked (above) and a run that never gets out of the lock
# screen fails. The loop is the one perms.sh runs, driven here with a fake adb and a real dump file, so the
# second half is proved rather than assumed - and it is the gate's own code that is proved, not a copy of it.
harness() { # <dump> -> runs keyguard_settle in a subshell with a fake device
  local dump=$1
  (
    set -uo pipefail
    . "$HERE/verdict-exit.sh"
    . "$HERE/keyguard.sh"
    FAILS=0; UNMEASURED=0
    fail() { echo "FAIL: $1"; FAILS=$((FAILS+1)); }
    note() { echo "  $*"; }
    adb() { return 0; }
    ui_dump() { :; }
    # The readiness wait is bounded here too, at one iteration: a fixture that spends its own 120 s budget
    # twice takes four minutes to answer, and the wait path still runs once with the fake device.
    KG_DUMP="$dump"; KG_SLEEP=0; KG_READY_BUDGET=0
    keyguard_settle || { verdict_exit; exit $?; }
    verdict_exit
  )
}
st_cmd() { # <want> <description> <command...>
  local want=$1 desc=$2; shift 2
  local got out
  cases=$((cases + 1))
  out=$("$@" 2>&1); got=$?
  if [ "$got" = "$want" ]; then echo "PASS: $desc ($(printf '%s' "$out" | tail -1))"
  else echo "FAIL: $desc answered $got, wanted $want - $(printf '%s' "$out" | tail -1)"; bad=$((bad + 1)); fi
}
st_cmd 1 "a phone that never unlocks fails the run instead of reporting a FAIL about the app" harness "$T/locked.xml"
st_cmd 0 "a phone that unlocks carries on" harness "$T/unlocked.xml"
if [ "$bad" -ne 0 ]; then echo "FAIL: $bad of $cases case(s)"; exit 1; fi
echo "self-test: $cases cases, each one refusing the shape it was bought with"

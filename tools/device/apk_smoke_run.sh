#!/usr/bin/env bash
# The APK smoke test's device run, as a script rather than as a reactivecircus script: block.
#
# A script: block runs one sh -c per line, so the `set -u` it carried never reached the line that needed
# it, and a line that failed on its own was followed by the next one as if it had not. Here errexit and
# nounset are real, and the same code can be run by hand against an attached device:
#
#   APK_PATH=/path/to/app.apk PKG=com.example ACT=com.example/.Main PKG_WAIT=40 \
#     EXPECT_CORES=4 EXPECT_RAM=3072 EXPECT_AUDIO=present \
#     bash tools/device/apk_smoke_run.sh
#
# Needs: adb, an APK the earlier steps downloaded and verified, tools/smoke/run-drive.sh,
# tools/release/gate/emulator-state.sh, a device or emulator that is the machine this run declared.
#
# PKG, ACT and APK_PATH arrive through GITHUB_ENV from the steps above; the emulator's own shape arrives
# as EXPECT_CORES, EXPECT_RAM, EXPECT_AUDIO and WAIT_SECONDS on the step's env.
set -euo pipefail

# The code that judges, recorded in the log: a payload can be pinned and the gate still be wrong.
git rev-parse HEAD 2>/dev/null | sed 's/^/code: /' || echo 'code: (not a git tree, nothing recorded)'

# adb is asserted before anything is read out of it: two rows below take a pid from a call whose failure
# is swallowed on purpose (an app that is gone has no pid, and that is a finding, not a fault), and a
# number read out of a binary that was never there is the same lie as an empty read used as a verdict.
command -v adb >/dev/null 2>&1 || {
  echo "NOT MEASURED: adb is not on this runner, so nothing on the device was read"
  exit 3
}

# The four inputs are read from the step env, and a missing one is a run that could not measure: exit 3
# with the reason, not a red row and not a green one.
for v in EXPECT_CORES EXPECT_RAM EXPECT_AUDIO WAIT_SECONDS; do
  eval "val=\${$v:-}"
  [ -n "$val" ] || { echo "NOT MEASURED: $v is not set, so the machine this run declares cannot be compared with the one it measures on"; exit 3; }
done

mkdir -p ev
# THE DEVICE IS THE INSTRUMENT, SO IT IS ASKED WHETHER IT IS THERE BEFORE ANYTHING IS READ OUT OF IT. Run
# 49278901288 (2026-12-14) printed "adb: device offline" twice inside the setup calls below, swallowed both
# with `|| true`, went on to launch the app, captured 16,656 logcat lines, and then reported "no 'Create this
# EON' control after 40s" - a red about the app, from a device that had already told the harness it was
# offline. The keyguard dismissal is one of those calls, so a phone still sitting on its lock screen is the
# most likely reason that run's app never reached its gallery, and the log said nothing about it.
#
# A setup call that fails is not setup. The run stops here, names the call, and quotes what adb answered,
# because green has to mean adb was healthy throughout and no retry below can be hiding a later failure.
echo "--- adb devices:"
adb devices 2>&1 | tr -d '\r' | tee ev/devices.txt
awk 'NR>1 && $2=="device" {found=1} END {exit !found}' ev/devices.txt || {
  echo "NOT MEASURED: no device in 'adb devices' is in the 'device' state, so nothing on it was read; what adb said is in ev/devices.txt"
  exit 3
}
setup() {  # setup <what it is for> <adb args...>: a call that fails stops the run and names itself
  local what="$1"; shift
  local out
  if ! out=$(adb "$@" 2>&1); then
    echo "NOT MEASURED: the setup call '$what' (adb $*) failed, so the device was not in the state this run needs and what the app did was not measured: $(printf '%s' "$out" | tr '\n' ' ' | cut -c1-300)"
    exit 3
  fi
}
setup 'keep the screen on' shell svc power stayon true
setup 'stay awake while plugged in' shell settings put global stay_on_while_plugged_in 7
setup 'wake the screen' shell input keyevent KEYCODE_WAKEUP
setup 'dismiss the keyguard' shell wm dismiss-keyguard
setup 'accept the immersive-mode prompt' shell settings put secure immersive_mode_confirmations confirmed
echo "--- device: $(adb shell getprop ro.product.cpu.abi | tr -d '\r'), $(adb shell getprop ro.build.version.sdk | tr -d '\r')"

# The emulator's own state, before anything is measured on it. The drive's window row below pairs with
# this one; together they say whether a reading was taken on a clean machine.
EXPECT_CORES="$EXPECT_CORES" EXPECT_RAM="$EXPECT_RAM" EXPECT_AUDIO="$EXPECT_AUDIO" \
  bash tools/release/gate/emulator-state.sh start || { echo "FAIL: the emulator is not the machine this run declared, so nothing measured below is a verdict about the app"; exit 1; }
adb shell df -h /data | tail -1 || true

pwd
# The path is found and written once, and every line that needs it reads it back from the file: a
# variable would not have survived the runner's per-line shells, and a script that reads it twice can
# read two different things.
APK="${APK_PATH:-}"; [ -n "$APK" ] && [ -f "$APK" ] || APK=$(ls "$GITHUB_WORKSPACE"/*.apk 2>/dev/null | head -1 || true); printf '%s' "$APK" > ev/apk.path
[ -n "$(cat ev/apk.path 2>/dev/null)" ] || { echo "FAIL: no APK at $GITHUB_WORKSPACE - the file this run downloaded and verified is not here"; ls -l "$GITHUB_WORKSPACE" | head -20; exit 1; }
echo "--- installing $(basename "$(cat ev/apk.path)") ($(stat -c%s "$(cat ev/apk.path)") bytes) from $(cat ev/apk.path)"
# ONE ATTEMPT, AND ITS OUTPUT IS KEPT. Until 2026-12-14 this was `-r`, else a plain install, else nothing -
# all three ending in `|| true` - so a device that was unreachable at the install read the same as a
# successful one until something later went red about the app. A device that cannot be reached is a
# could-not-run; an APK the device refuses is a red about the bytes.
if ! adb install -r "$(cat ev/apk.path)" > ev/install.txt 2>&1; then
  if grep -qiE "device offline|no devices|device not found" ev/install.txt; then
    echo "NOT MEASURED: adb could not reach the device to install the APK ($(tail -1 ev/install.txt | tr -d '\r')), so the app was never on it and nothing below is a finding about the app"
    exit 3
  fi
  echo "FAIL: the APK did not install; see ev/install.txt: $(tail -3 ev/install.txt | tr '\n' ' ')"
  exit 1
fi
tail -3 ev/install.txt
grep -q "Success" ev/install.txt || { echo "FAIL: adb install exited 0 but its output does not say Success; see ev/install.txt"; exit 1; }

adb shell dumpsys package "$PKG" | grep -E "versionName|versionCode|firstInstallTime" | head -3 || true
setup 'stop any previous instance' shell am force-stop "$PKG"
sleep 2
setup 'clear the log buffer' logcat -c
adb shell am start -W -n "$ACT" 2>&1 | tr -d '\r' | tr '\n' ' ' > ev/start.txt || true
echo "--- launch: $(cat ev/start.txt)"
case "$(cat ev/start.txt)" in *"Status: ok"*) : ;; *) echo "FAIL: the app did not start; the launch line is above"; adb logcat -d > ev/logcat.txt 2>/dev/null || true; exit 1;; esac

PID=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r' || true); echo "--- pid: ${PID:-none}"
sleep "$WAIT_SECONDS"

adb logcat -d > ev/logcat.txt 2>/dev/null || true
adb logcat -d -b crash > ev/crash.txt 2>/dev/null || true
echo "--- logcat lines: $(wc -l < ev/logcat.txt)"
# AN EMPTY LOG IS NOT A READING. Until 2026-12-14 this printed "logcat lines: 0" and carried on, so a run
# that never captured the device log reached the drive's control check and reported "the app did not reach
# its first-run gallery" - a verdict about the app, drawn from nothing. A read that came back empty is a
# reading about the harness: it exits 3 here, before anything judges the app, so no row in this run can be
# read as a finding about the APK.
if [ ! -s ev/logcat.txt ]; then
  echo "NOT MEASURED: the device's log came back empty (0 lines from 'adb logcat -d'), so what the app did after the launch was not read. Nothing below judged it, and no row about the app should be read out of this run."
  exit 3
fi
echo "--- first error-level line after the launch:"
grep -m1 -E "^[0-9]{2}-[0-9]{2} [0-9:.]+ +[0-9]+ +[0-9]+ E " ev/logcat.txt || echo "(none)"
echo "--- crash buffer:"
grep -m5 -E "FATAL|Exception" ev/crash.txt || echo "(empty)"

PID2=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r' || true); printf '%s' "$PID2" > ev/pid2.txt; echo "--- pid after ${WAIT_SECONDS}s: ${PID2:-none (the app is gone)}"
if adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | grep -q "$PKG"; then echo "PASS: the app is the focused window at the capture"; else echo "NOTE: the app is not the focused window at the capture:"; adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus|mFocusedApp" | head -2 || true; fi

adb exec-out screencap -p > ev/screen.png 2>/dev/null || true
# The view hierarchy beside the picture. A screenshot cannot tell a launcher that listed the device's apps
# from a page drawing its own dock - CORTEX's page carries an os-dock and its bundle names Phone, Messages
# and Camera - and the dump is the only artifact that can, because it carries the labels.
adb shell uiautomator dump /sdcard/ui-home.xml >/dev/null 2>&1 || true
adb pull /sdcard/ui-home.xml ev/ui-home.xml >/dev/null 2>&1 || true
[ -s ev/ui-home.xml ] && echo "--- ui dump: ev/ui-home.xml ($(wc -c < ev/ui-home.xml) bytes)" || echo "--- ui dump: NOT TAKEN (uiautomator refused or the pull failed)"
adb shell wm size | tr -d '\r' | sed 's/^/--- screen: /' || true

# The caller's own steps, in a script: the drive runs on the way out, red or green, and its exit code is
# what this row fails on - rc is captured, the state row is written, and only then does the script return
# non-zero.
printf '%s' "${PID:-}" > ev/pid.txt
# WHAT STARTED, IN ONE LINE, BEFORE ANYTHING JUDGES IT. "The app never started" and "the app started and
# then stalled" are two different bugs that used to arrive as one indistinguishable red: a run with no pid
# at either point is the first, a run with a pid at the launch and none after the wait is the second. The
# device state is printed beside them, because a device that went offline mid-run is a third answer and it
# is not about the app either. Run 49278901288 had pid 4332, so its app did start; its red was drawn without
# that being said anywhere in the log.
echo "--- device at the verdict: $(adb devices 2>&1 | tr -d '\r' | awk 'NR>1 && NF {printf "%s %s; ", $1, $2}')"
if [ -z "${PID:-}" ] && [ -z "${PID2:-}" ]; then
  echo "--- what started: nothing. No pid at the launch and none after ${WAIT_SECONDS}s, so the app never started."
elif [ -z "${PID2:-}" ]; then
  echo "--- what started: it started and was gone. pid $PID at the launch, no pid after ${WAIT_SECONDS}s, so it started and then stalled or was killed."
else
  echo "--- what started: it started and stayed. pid $PID at the launch, $PID2 after ${WAIT_SECONDS}s."
fi
rc=0; bash tools/smoke/run-drive.sh || rc=$?; bash tools/release/gate/emulator-state.sh end || true; [ "$rc" -eq 0 ]

echo "--- what it wrote (its own data dir, if it is debuggable)"
adb shell run-as "$PKG" ls -R /data/data/"$PKG" > ev/data-dir.txt 2>&1 || echo "(not readable: not debuggable)" | tee ev/data-dir.txt
head -40 ev/data-dir.txt
echo "--- what it wrote (shared storage)"
{ adb shell ls -l /sdcard/Android/data/"$PKG"/files 2>&1; adb shell ls -l /sdcard/Download 2>&1; } | tee ev/shared.txt | head -30 || true

echo "--- app's own log lines (tag or pid), last 40:"
{ [ -n "$(cat ev/pid2.txt 2>/dev/null)" ] && adb logcat -d --pid="$(cat ev/pid2.txt)" | tail -40; } || echo "(no pid)"

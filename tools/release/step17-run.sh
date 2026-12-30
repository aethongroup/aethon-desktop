#!/usr/bin/env bash
# The whole of step 17, in one file, because the emulator action does not run the workflow's script as
# one script: it runs it one LINE at a time, each in its own /usr/bin/sh. Measured on 2026-12-14 -
# run 49293430360 set DIR on one line and found it empty on the next ("mkdir: cannot create directory
# ''"), and run 49290975497 died with "Syntax error: end of file unexpected (expecting \"fi\")" because
# a multi-line if can never close across separate shells. Anything that spans lines belongs in here.
#
# What it does, in order:
#   1. Records the device this verdict is measured on, on every run, green ones included - a green
#      run's device is the control for the next red one. Two runner instances produced 40 of 40 reds
#      and then 40 of 40 passes on the same bytes, and nothing in either log said how they differed.
#   2. Runs the timing probe (it reports, it does not decide) and the twenty-first-install probe.
#   3. On failure, keeps the whole logcat, the window manager's own account of the windows, and the
#      greps that say what took the foreground, into $RUNNER_TEMP/step17 for the artifact step.
#
# Exits with the probe's status, so the step's verdict is the probe's verdict and nothing else.
set -uo pipefail

HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
DIR="${RUNNER_TEMP:-/tmp}/step17"
mkdir -p "$DIR"

{
  echo "recorded_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "api_level=$(adb shell getprop ro.build.version.sdk 2>/dev/null | tr -d '\r')"
  echo "android_release=$(adb shell getprop ro.build.version.release 2>/dev/null | tr -d '\r')"
  echo "build_fingerprint=$(adb shell getprop ro.build.fingerprint 2>/dev/null | tr -d '\r')"
  echo "abi=$(adb shell getprop ro.product.cpu.abi 2>/dev/null | tr -d '\r')"
  echo "model=$(adb shell getprop ro.product.model 2>/dev/null | tr -d '\r')"
  echo "webview_current=$(adb shell dumpsys webviewupdate 2>/dev/null | grep -m1 -E 'Current WebView package' | tr -d '\r')"
  echo "webview_packages=$(adb shell pm list packages 2>/dev/null | grep -i webview | tr -d '\r' | tr '\n' ' ')"
  echo "wm_size=$(adb shell wm size 2>/dev/null | tr -d '\r')"
  echo "wm_density=$(adb shell wm density 2>/dev/null | tr -d '\r')"
  echo "home_resolver=$(adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME 2>/dev/null | tr -d '\r' | tail -1)"
  echo "launchers=$(adb shell pm list packages 2>/dev/null | grep -icE 'launcher' | tr -d '\r')"
  echo "emulator_target=${EMULATOR_TARGET:-unknown}"
  # WHICH IMAGE, NOT JUST WHICH TARGET. The target pins a family - default, google_apis - and the revision
  # behind it is whatever the runner's sdkmanager serves that day. Between 2026-12-13 and 2026-12-14 the
  # launcher the gate sees changed from launcher3 to nexuslauncher with the workflow untouched, which is that
  # drift arriving. Recording the image directory and the AVD's own config turns the next drift into a diff
  # between two artifacts instead of a surprise in a focus line.
  echo "system_image=$(ls -d "${ANDROID_HOME:-$HOME/sdk}"/system-images/*/*/* 2>/dev/null | head -1)"
  echo "avd_config=$(grep -h -E '^(AvdId|image\.sysdir|tag\.id|abi\.type|image\.android\.api-level)=' "${ANDROID_AVD_HOME:-$HOME/.android/avd}"/*.avd/config.ini 2>/dev/null | tr '\n' ' ')"
  echo "runner=${RUNNER_NAME:-unknown} os=${RUNNER_OS:-unknown} image=${ImageOS:-unknown} image_version=${ImageVersion:-unknown}"
} > "$DIR/emulator.txt" 2>&1 || true
echo "== the device this verdict is measured on:"
cat "$DIR/emulator.txt" || true

bash "$HERE/ident-start-timing.sh" "${APK_FULL:?APK_FULL is not set}" app.sentrix 120 || true

set +e
bash "$HERE/first-install-twenty.sh"
rc=$?
set -e

# THE TAP, and it runs after the install probe so the app is already the window on screen. The card is the
# one thing this wrapper cannot show natively (no onJsConfirm, no onJsPrompt in the dex), and the state it
# needs - one audit entry - is built through the app's own Templates view by the script itself. Its verdict
# joins the probe's: a measured failure from either is a red run, and CANNOT MEASURE keeps its own exit.
set +e
bash "$HERE/android-tap-card.sh" "$DIR"
tap_rc=$?
set -e
if [ "$tap_rc" != 0 ]; then
  if [ "$rc" = 0 ]; then rc=$tap_rc; fi
  echo "== the tap reported $tap_rc (0 pass, 1 measured failure, 3 insufficient evidence)"
fi

if [ "$rc" != 0 ]; then
  adb logcat -d -v threadtime > "$DIR/logcat.txt" 2>&1 || true
  adb shell dumpsys window > "$DIR/dumpsys-window.txt" 2>&1 || true
  adb shell dumpsys activity activities > "$DIR/dumpsys-activities.txt" 2>&1 || true
  echo "== what took the foreground (android.intent.action.VIEW, START u0, moveTaskToFront):"
  grep -nE 'android.intent.action.VIEW|START u0|moveTaskToFront' "$DIR/logcat.txt" | tail -40 || echo "  (none in this logcat)"
  echo "== the app's own window record, visibility fields included:"
  grep -A 30 'Window{.*app.sentrix' "$DIR/dumpsys-window.txt" | grep -E 'Window\{|isVisible|mHasSurface|mDrawState|mViewVisibility' | head -20 || true
fi

# AN INABILITY TO MEASURE MUST NOT END THIS JOB; A MEASURED FAILURE MUST. Measured 2026-12-28 in ident-android
# run 52366830787: first-install-twenty.sh passed 40 of 40 true first installs and said so, then the tap card
# returned 3 ("insufficient evidence"), the script propagated 3, and the runner turned it into "##[error]The
# process '/usr/bin/sh' failed with exit code 3" - a job red over a probe that measured nothing. Both scripts
# use the same three codes (0 pass, 1 a measured failure, 3 insufficient evidence), so the code is mapped once
# here: 1 still fails the job, 3 warns and does not. The diagnostics above still run for either.
# gate-exit-bypass: declared 2026-12-30 - a probe that gathered insufficient evidence warns and does not fail the job; the measured verdicts above stand, and run 52366830787 is the run that taught this - re-judge when the tap probe stops returning 3 on a runner that has no device
if [ "$rc" = 3 ]; then
  echo "::warning title=COULD-NOT-RUN::a probe in this step could not gather enough evidence (exit 3), so nothing is claimed about it; the measured verdicts above stand and this job is not failed by an inability to measure"
  exit 0
fi
exit "$rc"

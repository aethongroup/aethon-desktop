#!/usr/bin/env bash
# Drives the four offline steps on a booted emulator, with the radio off from before the install.
# The driving itself is tools/release/ident-offline-executor.py, which reuses the screen harness in
# ident-screen-frames.py; this file only boots, keys the device and hands over. Keeping the boot here means
# the same waits the open-proof already learned (boot_completed, keyguard, one input event) are not re-invented.
set -uo pipefail
OUT=ev; mkdir -p "$OUT"
APK=$(ls -1 ./*.apk 2>/dev/null | head -1)
[ -n "$APK" ] || { echo "FAIL: no APK in the workspace, so nothing was installed and no step was driven"; exit 1; }
say(){ echo "[$(date -u +%H:%M:%S)] $*"; }

adb wait-for-device
for i in $(seq 1 90); do
  [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break
  sleep 2
done
sleep 5
adb shell input keyevent 82 >/dev/null 2>&1 || true
adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
sleep 3
say "booted: android $(adb shell getprop ro.build.version.release | tr -d '\r') api $(adb shell getprop ro.build.version.sdk | tr -d '\r')"

# The radio goes off here, before anything is installed: a first launch with a connection fills a cache and
# every step afterwards stops being an offline step. The python driver re-asserts it, because a boot that
# re-enables wifi between this line and the launch would otherwise go unnoticed.
adb shell svc wifi disable >/dev/null 2>&1 || true
adb shell svc data disable >/dev/null 2>&1 || true
adb shell settings put global airplane_mode_on 1 >/dev/null 2>&1 || true
adb shell am broadcast -a android.intent.action.AIRPLANE_MODE --ez state true >/dev/null 2>&1 || true
sleep 8

MODE="${MODE:-steps}"
SPEC="${SPEC:-tools/release/ident-offline-probes/text-node.json}"
say "mode: $MODE, radio off"
if [ "$MODE" = "probe" ]; then
  # A walk of the device's own screens, driven by a JSON list of actions, so a node type the driver has never
  # reached is a spec rather than an instrument. The report carries the controls on the screen after every
  # action and the connectivity reading beside it.
  python3 tools/release/ident-offline-executor.py --probe "$APK" "$OUT" "$SPEC"
  exit $?
fi
if [ "$MODE" = "watch" ]; then
  # Does the shell appear and get torn down, or never appear? That decides the size of the fix, so it is
  # measured before anything is changed.
  python3 tools/release/ident-offline-executor.py --watch "$APK" "$OUT"
  WRC=$?
  # The timeline is the whole point of a watch run, and an artifact zip is not readable from where the answer is
  # needed. The same lines also go into the run's own summary, which anyone can read without a download.
  if [ -f "$OUT/shell-timeline.txt" ]; then
    { echo "### shell timeline"; echo '```'; tail -c 60000 "$OUT/shell-timeline.txt"; echo '```'; } >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
    say "timeline: $(wc -l < "$OUT/shell-timeline.txt") lines"
    tail -c 4000 "$OUT/shell-timeline.txt"
  else
    say "timeline: NOT WRITTEN (no ev/shell-timeline.txt)"
  fi
  say "watch exit $WRC"
  exit "$WRC"
else
  python3 tools/release/ident-offline-executor.py "$APK" "$OUT"
fi
RC=$?
say "executor exit $RC (0 = four steps driven and each has a verdict, 1 = could not drive the app, 3 = a step was not measured)"
# The report is printed by the driver and written to ev/executor.md; a non-zero exit must not hide it.
[ -f "$OUT/executor.md" ] && cat "$OUT/executor.md"
exit "$RC"

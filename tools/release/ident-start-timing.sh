#!/bin/sh
# How long from starting the app to its window being the one on screen.
#
# The gate "the app started but is not the window on screen" is a verdict, not a number: it cannot tell a
# slow boot from a broken one. On 2026-12-13 the console page became the app's page and the probe sat for
# 35 minutes where the previous build took 4, with "Skipped 44 frames" and 1518ms frames in the app's own
# log. A person feels that every time they open the app, so it is measured rather than inferred: one
# install, one start, and the elapsed time to the focused window, printed whether it arrives or not.
#
# The settle window is not widened anywhere: this reports, the gate still decides.
set -u
APK=${1:?usage: ident-start-timing.sh <apk>}
PKG=${2:-app.sentrix}
LIMIT=${3:-120}
ADB=${ADB:-adb}

[ -f "$APK" ] || { echo "CANNOT MEASURE: no APK at $APK"; exit 3; }
$ADB uninstall "$PKG" >/dev/null 2>&1 || true
if ! $ADB install -r "$APK" >/tmp/install.log 2>&1; then
  echo "CANNOT MEASURE: the install failed: $(tail -2 /tmp/install.log)"
  exit 3
fi
ACT=$($ADB shell cmd package resolve-activity --brief "$PKG" 2>/dev/null | tail -1 | tr -d '\r')
[ -n "$ACT" ] || { echo "CANNOT MEASURE: no launchable activity for $PKG"; exit 3; }
$ADB logcat -c >/dev/null 2>&1 || true

start=$(date +%s%N)
$ADB shell am start -W -n "$ACT" >/tmp/start.log 2>&1
waited=0
while [ "$waited" -lt $((LIMIT * 4)) ]; do
  focus=$($ADB shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1 | tr -d '\r')
  if printf '%s' "$focus" | grep -q "$PKG"; then
    end=$(date +%s%N)
    printf 'TIME-TO-FOCUS: %.2fs (%s)\n' "$(awk -v a="$start" -v b="$end" 'BEGIN{printf "%.2f", (b-a)/1000000000}')" "$focus"
    $ADB shell am force-stop "$PKG" >/dev/null 2>&1 || true
    exit 0
  fi
  sleep 0.25
  waited=$((waited + 1))
done
end=$(date +%s%N)
printf 'NEVER FOCUSED within %ss (%.2fs elapsed); last focus: %s\n' "$LIMIT" "$(awk -v a="$start" -v b="$end" 'BEGIN{printf "%.2f", (b-a)/1000000000}')" "${focus:-<none>}"
echo "--- am start said:"; sed -n '1,12p' /tmp/start.log
echo "--- the app's own lines since the start:"
$ADB logcat -d -v brief 2>/dev/null | grep -E "$PKG|SENTRIX|chromium|ANR|FATAL|Choreographer" | tail -40
exit 1

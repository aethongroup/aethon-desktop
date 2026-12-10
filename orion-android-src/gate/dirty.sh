#!/usr/bin/env bash
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install python3 \
  || { echo "FAIL: this gate cannot measure anything without python3"; exit 3; }
# The dirty half of the clean-against-dirty test: the same APK, installed on a profile that
# has run the app before. The shell found that buildHomeGrid can run before desktop() wipes
# #desktop with innerHTML, which on a stored-state profile happens to be safe and on a clean
# one throws the grid away, so this is the case that used to pass.
#
# Usage: bash orion-android-src/gate/dirty.sh ORION.apk
set -uo pipefail
APK=${1:?usage: dirty.sh <apk>}
G=$(dirname "$0")

echo "--- install and run once, so the profile has state"
adb install -r "$APK" >/dev/null 2>&1 || { echo "FAIL: the APK did not install"; exit 1; }
adb shell am force-stop com.aethon.orion >/dev/null 2>&1 || true
adb shell am start -W -n com.aethon.orion/.MainActivity >/dev/null 2>&1 || true
sleep 12
echo "  first run done: $(python3 "$G/bridges.py" gridtiles 2>/dev/null || echo 'no answer')"

echo "--- relaunch on the stored profile, and sample the launcher"
adb shell am force-stop com.aethon.orion >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -W -n com.aethon.orion/.MainActivity >/dev/null 2>&1 || true
T=0
for STEP in 1 1 2 4; do
  sleep "$STEP"
  T=$((T + STEP))
  R=$(python3 "$G/bridges.py" gridtiles 2>/dev/null || true)
  echo "  at ${T}s: ${R:-no answer}"
done

echo "--- the same fit probe the build runs"
FIT=$(python3 "$G/bridges.py" fit 2>/dev/null || true)
printf '%s' "$FIT" | python3 "$G/fit.py" | sed 's/^/  /'
if printf '%s' "$FIT" | python3 "$G/fit.py" >/dev/null 2>&1; then
  echo "PASS: the launcher fits on a stored-state profile"
  exit 0
fi
echo "FAIL: the launcher does not fit on a stored-state profile"
exit 1

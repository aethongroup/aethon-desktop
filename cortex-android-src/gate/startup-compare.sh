#!/usr/bin/env bash
# Compare three fresh installs of each APK, interleaved on the same guest with no pre-grants.
set -euo pipefail
base=$(realpath startup-baseline/CORTEX-Android-5.87.4-release.apk)
shopt -s nullglob
apks=(CORTEX-*Android-*.apk)
[ "${#apks[@]}" -eq 1 ] && [ -s "$base" ] || { echo 'NOT MEASURED: need one candidate and the shipped baseline'; exit 3; }
export CORTEX_STARTUP_ONLY=1
mkdir -p ev-startup
sha256sum "$base" "${apks[0]}" | tee ev-startup/apks.sha256
rc=0
for trial in baseline-1 candidate-1 candidate-2 baseline-2 baseline-3 candidate-3; do
  case "$trial" in baseline-*) apk=$base ;; *) apk=${apks[0]} ;; esac
  : > ev-startup/"$trial".log
  status=0
  CORTEX_TEST_APK="$apk" bash cortex-android-src/gate/perms.sh > ev-startup/"$trial".log 2>&1 || status=$?
  if [ -d ev ]; then mv ev "ev-startup/$trial"; fi
  printf '%s exit=%d\n' "$trial" "$status" | tee -a ev-startup/summary.txt
  tail -8 ev-startup/"$trial".log
  if [ "$status" -ne 0 ]; then rc=1; fi
done
exit "$rc"

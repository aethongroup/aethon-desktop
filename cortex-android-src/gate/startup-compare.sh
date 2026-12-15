#!/usr/bin/env bash
# Compare N fresh installs of each APK, interleaved on the same guest with no pre-grants.
#
# LAUNCHES sets N (default 3). Measured 2026-12-15: three each said nothing either way when the candidate had
# stalled twice in five launches and the shipped build none in three - the answer has to be a rate, and a rate
# needs enough launches to tell 40% from 0%. Strict alternation, baseline first, so neither side is
# systematically the warm one; the cost is that a guest which settles as it warms favours whichever runs later,
# and alternating spreads that over both.
set -euo pipefail
base=$(realpath startup-baseline/CORTEX-Android-5.87.4-release.apk)
shopt -s nullglob
apks=(CORTEX-*Android-*.apk)
[ "${#apks[@]}" -eq 1 ] && [ -s "$base" ] || { echo 'NOT MEASURED: need one candidate and the shipped baseline'; exit 3; }
export CORTEX_STARTUP_ONLY=1
mkdir -p ev-startup
sha256sum "$base" "${apks[0]}" | tee ev-startup/apks.sha256
rc=0
# FIRST decides which side gets the guest's cold first launch. The default keeps the baseline first, which is
# what every comparison before 2026-12-15 did - and that means the candidate's cold start was never sampled:
# both ANRs we have happened on a fresh guest's first launch, and the first launch was always the baseline.
FIRST=${FIRST:-baseline}
case "$FIRST" in baseline|candidate) ;; *) echo "NOT MEASURED: FIRST=$FIRST is neither baseline nor candidate"; exit 3 ;; esac
LAUNCHES=${LAUNCHES:-3}
case "$LAUNCHES" in ''|*[!0-9]*) echo "NOT MEASURED: LAUNCHES=$LAUNCHES is not a count"; exit 3 ;; esac
[ "$LAUNCHES" -ge 1 ] || { echo "NOT MEASURED: LAUNCHES=$LAUNCHES asks for no launches"; exit 3; }
trials=()
for i in $(seq 1 "$LAUNCHES"); do
  if [ "$FIRST" = candidate ]; then trials+=("candidate-$i" "baseline-$i"); else trials+=("baseline-$i" "candidate-$i"); fi
done
echo "launches per side: $LAUNCHES, first: $FIRST (${trials[*]})" | tee ev-startup/plan.txt
for trial in "${trials[@]}"; do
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

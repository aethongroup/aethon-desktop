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
  # One line per launch with the numbers a decision needs, not only the verdict: the launch time Android
  # measured, the paint time the probe saw, whether an ANR was declared, and the main thread's top frames
  # as the trace recorded them. A stall with no frames is reported as such, never guessed at.
  log=ev-startup/"$trial".log
  total=$(grep -m1 -oE 'TotalTime: [0-9]+' "$log" 2>/dev/null | grep -oE '[0-9]+' || true)
  paint=$(grep -m1 -oE '[0-9]+s after the probe' "$log" 2>/dev/null | grep -oE '^[0-9]+' || true)
  anr=no; grep -qE 'ANR in com\.aethon\.omniverse' "$log" 2>/dev/null && anr=yes
  # The trace's frames are indented by however many spaces the dump and the gate's own prefix add, so the
  # match is "whitespace then at ", not a fixed indent: a fixed four-space pattern matched nothing on a real
  # log (the fixture with eight spaces proved it) and the row would have said "no frames" about a trace full
  # of them - the same silent-blindness this whole change exists to stop.
  frames=$(awk '/the main thread as the trace recorded it:/{f=1;next} f&&/^[ \t]+at /{gsub(/^[ \t]+/,"");print; c++; if(c==4) exit}' "$log" 2>/dev/null | paste -sd'|' -)
  # The classification is deliberately narrow and says so when it cannot decide: our own code on the main
  # thread means ours; the render-sync wait with none of our frames means the guest; anything else is a
  # trace for a person to read, not a verdict this script invents.
  class=unclear
  case "${frames:-}" in
    *com.aethon.omniverse*) class=ours ;;
    *nSyncAndDrawFrame*|*ThreadedRenderer*|*HardwareRenderer*) class=guest ;;
    '') [ "$anr" = no ] && class=none ;;
  esac
  printf '%s exit=%d anr=%s launch_ms=%s paint_s=%s class=%s frames=%s\n' \
    "$trial" "$status" "$anr" "${total:-unknown}" "${paint:-unknown}" "$class" "${frames:-none}" \
    | tee -a ev-startup/summary.txt
  tail -8 ev-startup/"$trial".log
  if [ "$status" -ne 0 ]; then rc=1; fi
done

# The rate per side, which is the thing a single pass/fail cannot say.
for side in candidate baseline; do
  n=$(printf '%s\n' "${trials[@]}" | grep -c "^$side-" || true)
  stalls=$(grep -E "^$side-[0-9]+ " ev-startup/summary.txt 2>/dev/null | grep -c 'anr=yes' || true)
  printf '%s: %s launch(es), %s stalled\n' "$side" "${n:-0}" "${stalls:-0}" | tee -a ev-startup/summary.txt
done
# Contract 16: this was three lines beginning "VERDICT:" while the run's actual status came from $rc, which is
# a note wearing a verdict's shape - a reader could take the classification for the outcome. The classification
# is a note now, and the one verdict below is printed from the exit the script really returns.
if grep -E 'class=ours' ev-startup/summary.txt >/dev/null 2>&1; then
  class_note="a stall put our own code on the main thread - the app is the cause, not the guest"
elif grep -E 'class=unclear' ev-startup/summary.txt >/dev/null 2>&1; then
  class_note="at least one stall has no frames this script can read - read ev-startup/<trial>/anr/main-thread.txt before deciding"
else
  class_note="every stall this run saw waited in the renderer, with none of our frames on the main thread"
fi
printf '  the stalls this run saw: %s\n' "$class_note" | tee -a ev-startup/summary.txt
if [ "$rc" -ne 0 ]; then
  echo "FAIL: a launch in this comparison did not complete - the stalls this run saw: $class_note"
  exit 1
fi
echo "PASS: every launch in this comparison completed - the stalls this run saw: $class_note"
exit 0

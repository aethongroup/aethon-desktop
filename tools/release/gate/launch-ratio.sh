#!/usr/bin/env bash
bash "$(dirname "$0")/../../../tools/ci/require-binaries.sh" --no-install adb \
  || { echo "FAIL: this gate cannot measure anything without adb"; exit 3; }
#
# Cold start, judged against this emulator instead of against a fixed millisecond budget.
#
# WHY THIS EXISTS. The shared cold-start gate asks "was there an ANR during a cold start", and on this
# emulator that question is answered by the host, not by the build. Twenty-one runs of one identical
# APK in one afternoon: emulator boot 34.3-44.7 s, cold-start launch 3140-7318 ms, Pearson r(boot,
# launch) = 0.68. Every run at or over 5000 ms recorded the ANR (12 of 12); below 5000 ms, 4 of 9 did.
# Inside ONE session six launches of the same APK spread 3498-7011 ms. One full pass out of 21. More
# memory, a different GPU mode and audio off changed nothing. So a pass rate from that check is the
# probability that the host was fast enough, and it says nothing about the app.
#
# WHAT THIS DOES INSTEAD. A reference app that renders nothing (a WebView on about:blank, same theme,
# same window flags, no page, no JS) is installed on the same emulator in the same session, and the
# app's launch is divided by the reference's. Both are measured the same way, three times each,
# interleaved, each after am force-stop and pm clear, 10 s apart. R is the median of the reference,
# S the median of the app.
#
#   PASS if S <= 2.5R and the worst app launch <= 4R and the app answered a tap within 3 s of painting.
#
# WHAT IT WILL NOT CATCH - read this before trusting a pass:
#   * a change that slows the reference and the app together (the ratio stays flat while both get worse)
#   * absolute cost on a fast host: a mid-range phone can be unusable while the ratio passes here
#   * jank outside the launch window
#   * the margin: a 2x spread inside one session still yields the occasional false pass and false fail
#   * it does not replace the strip check. That one failed for the right reason twice, on near-black
#     frames after the app's own first frame, and a ratio cannot see a wrong frame at all.
#
# env: APK, PKG, REFAPK, REFPKG (required), RUNS (default 3), APP_SHA256/REF_SHA256/EXPECT_STALL_MS
#      OUT (default ev/ratio), TAP_BUDGET_MS (default 3000)
set -uo pipefail
: "${APK:?launch-ratio.sh needs APK - the app under test}"
: "${PKG:?launch-ratio.sh needs PKG - the package the app declares}"
: "${REFAPK:?launch-ratio.sh needs REFAPK - the reference APK built from tools/release/gate/refapp}"
: "${REFPKG:?launch-ratio.sh needs REFPKG - usually com.aethon.refgate}"
: "${RUNS:?launch-ratio.sh needs RUNS - how many launches per app; a median needs at least three, and a default would pick that number for you}"
OUT=${OUT:-ev/ratio}
TAP_BUDGET_MS=${TAP_BUDGET_MS:-3000}
mkdir -p "$OUT"
FAILS=0
fail() { echo "FAIL: $1"; FAILS=$((FAILS+1)); }
note() { echo "NOTE: $1"; }

case "$APK" in /*) ;; *) APK="$PWD/$APK" ;; esac
case "$REFAPK" in /*) ;; *) REFAPK="$PWD/$REFAPK" ;; esac
for f in "$APK" "$REFAPK"; do [ -f "$f" ] || { echo "FAIL: no APK at $f"; exit 1; }; done
[ "$RUNS" -ge 3 ] || { echo "FAIL: RUNS=$RUNS; a median needs three launches, and two cannot tell a median from a coin"; exit 1; }

echo "=== the two files"
ls -l "$APK" "$REFAPK" | sed 's/^/  /'
sha256sum "$APK" "$REFAPK" | sed 's/^/  /'

# PRE-FLIGHT, before anything is installed. Two facts have to hold or nothing below means anything:
# the two sides are different packages, and each file is the one we meant to measure.
#
# This block exists because of run 48276530826. Its slow build was installed as com.aethon.refgate.slow
# while the gate launched com.aethon.refgate, so the reference was measured twice, the ratio came out
# 0.80, and it read as a pass. A number from that run is not evidence of anything. Aborting here is
# the point: do not measure and then interpret, check first.
APP_SHA=$(sha256sum "$APK" | cut -d' ' -f1)
REF_SHA=$(sha256sum "$REFAPK" | cut -d' ' -f1)
PREFLIGHT=0
if [ "$PKG" = "$REFPKG" ]; then
  echo "FAIL: the app under test and the reference are both '$PKG'. One install would replace the"
  echo "      other and the gate would compare an app with itself. Nothing was measured."
  PREFLIGHT=1
fi
if [ -n "${APP_SHA256:-}" ] && [ "$APP_SHA256" != "$APP_SHA" ]; then
  echo "FAIL: the app under test is $APP_SHA, not the $APP_SHA256 this run was told to measure."
  echo "      Nothing was measured: a hash that does not match means the file is not the build."
  PREFLIGHT=1
fi
if [ -n "${REF_SHA256:-}" ] && [ "$REF_SHA256" != "$REF_SHA" ]; then
  echo "FAIL: the reference is $REF_SHA, not the $REF_SHA256 this run was told to measure. Nothing was measured."
  PREFLIGHT=1
fi
[ "$PREFLIGHT" -eq 0 ] || exit 1
echo "pre-flight: two different packages ($REFPKG vs $PKG), and each file is the one expected"
echo "            app ${APP_SHA256:-$APP_SHA}  reference ${REF_SHA256:-$REF_SHA}"

# The device's own uptime when the gate starts. This is a host-speed indicator, not the boot duration:
# the emulator's boot time is logged by the action that starts it, not by the device.
UPTIME_START=$(adb shell cat /proc/uptime 2>/dev/null | tr -d '\r' | awk '{print int($1)}')
echo "=== device uptime when the gate started: ${UPTIME_START:-unknown} s (host-speed indicator, not boot duration)"

# Third-party packages before either install, so the app's real id can be read from the device if the
# id we were handed is wrong. It was: run 48276510158 installed the APK, adb said Success, and the gate
# then failed with "com.aethon.omniverse is not installed", because that id came from a regex over the
# binary manifest. The device's own list is the only word for what got installed.
pkgs() { adb shell pm list packages -3 2>/dev/null | tr -d '\r' | sed 's/^package://' | sort; }
BEFORE=$(pkgs)
adb install -r -g "$REFAPK" 2>&1 | tail -1
adb install -r -g "$APK" 2>&1 | tail -1
AFTER=$(pkgs)
NEW=$(comm -13 <(printf '%s\n' "$BEFORE") <(printf '%s\n' "$AFTER") | grep -vx "$REFPKG" | head -1)
if ! printf '%s\n' "$AFTER" | grep -qx "$PKG"; then
  if [ -n "${NEW:-}" ]; then
    echo "NOTE: PKG was '$PKG', which the device does not have. The only package this install added"
    echo "      besides the reference is '$NEW', so that is the app under test."
    PKG="$NEW"
  else
    echo "FAIL: $PKG is not installed and the install added no package besides the reference, so"
    echo "      nothing below measures the app."
    exit 1
  fi
fi
printf '%s\n' "$AFTER" | grep -qx "$REFPKG" || { echo "FAIL: the reference $REFPKG is not installed"; exit 1; }
echo "app under test on the device: $PKG"

# The component to start, resolved from the device, per package. "$PKG/.MainActivity" is only correct
# when the package id and the class namespace are the same string, and for the known-bad reference they
# are not: its id is com.aethon.refgate.slow while its activity class is com.aethon.refgate.MainActivity.
# `am start -n com.aethon.refgate.slow/.MainActivity` therefore started nothing, the app under test
# logged no refstall line, and the gate read the reference's own 0 and reported "the known-bad build is
# not the bad one" (runs 48277836906 and 48278631138). The device knows the component; ask it.
component() {
  adb shell cmd package resolve-activity --brief "$1" 2>/dev/null | tr -d '\r' | tail -1
}
REFCOMP=$(component "$REFPKG"); APPCOMP=$(component "$PKG")
case "$REFCOMP" in */*) : ;; *) echo "FAIL: the device resolved no launcher component for $REFPKG (got '$REFCOMP'), so the reference cannot be started"; exit 1;; esac
case "$APPCOMP" in */*) : ;; *) echo "FAIL: the device resolved no launcher component for $PKG (got '$APPCOMP'), so the app under test cannot be started"; exit 1;; esac
echo "components: reference $REFCOMP, app $APPCOMP"
comp_of() { if [ "$1" = "$REFPKG" ]; then printf '%s' "$REFCOMP"; else printf '%s' "$APPCOMP"; fi; }

# One cold start of each, thrown away: the first launch after install pays dexopt and the first WebView
# process start, and that cost belongs to neither side's median.
echo "=== warm-up (discarded): one launch of each"
for t in "$REFPKG" "$PKG"; do
  adb shell am force-stop "$t" >/dev/null 2>&1
  adb shell pm clear "$t" >/dev/null 2>&1
  adb shell am start -W -n "$(comp_of "$t")" >/dev/null 2>&1
  sleep 5
  adb shell am force-stop "$t" >/dev/null 2>&1
done

# The stall is a checked fact, not an assumption about bytes. A build made with -PrefStall=<ms> logs
# refstall ms=<ms> on every launch, and when this run was told to expect one, the number has to be
# there and has to match before launch 1 is measured.
if [ -n "${EXPECT_STALL_MS:-}" ]; then
  STALL_SEEN=$(adb logcat -d 2>/dev/null | grep -o 'refstall ms=[0-9]*' | tail -1 | sed 's/[^0-9]//g')
  if [ -z "$STALL_SEEN" ]; then
    echo "FAIL: this run expects a build that stalls ${EXPECT_STALL_MS} ms, and the app under test"
    echo "      logged no refstall line at all. Nothing was measured."
    exit 1
  fi
  if [ "$STALL_SEEN" != "$EXPECT_STALL_MS" ]; then
    echo "FAIL: this run expects a stall of ${EXPECT_STALL_MS} ms and the app under test reports"
    echo "      ${STALL_SEEN} ms. Nothing was measured: the known-bad build is not the bad one."
    exit 1
  fi
  echo "pre-flight: the app under test reports STALL_MS=${STALL_SEEN}, as this run expects"
fi

# One measured launch. Prints: total_ms wait_ms probe_ms anr_lines crash_lines
measure() {
  local pkg="$1" tag="$2" i="$3"
  adb shell am force-stop "$pkg" >/dev/null 2>&1
  adb shell pm clear "$pkg" >/dev/null 2>&1
  sleep 10
  adb logcat -c >/dev/null 2>&1 || true
  local out total wait
  out=$(adb shell am start -W -n "$(comp_of "$pkg")" 2>&1 | tr -d '\r')
  total=$(printf '%s\n' "$out" | sed -n 's/^TotalTime: //p' | head -1)
  wait=$(printf '%s\n' "$out" | sed -n 's/^WaitTime: //p' | head -1)
  # Long enough to cover the page's own first paint on this emulator with margin; the probe lines are
  # read from logcat afterwards, so the wait only has to outlast the slowest thing being measured.
  sleep 10
  local log="$OUT/logcat-$tag-$i.txt"
  adb logcat -d > "$log" 2>/dev/null || true
  local probe anr crash
  # The 1000 ms posted-task wait is the reference's own ruler: it says how much this host inflates a
  # known piece of work on the main thread. The app under test has no such tag - we do not get to add
  # one to somebody else's build - so its probe is reported as NA and its paint is proven below by the
  # platform's own Displayed line and by rendered frames.
  if [ "$tag" = ref ]; then
    probe=$(grep -o 'refprobe ms=[0-9]*' "$log" 2>/dev/null | tail -1 | sed 's/[^0-9]//g')
  else
    # A build that carries its own pagepaint line gets it printed; one that does not is NA, not a fail.
    probe=$(grep -o 'pagepaint ms=[0-9]*' "$log" 2>/dev/null | tail -1 | sed 's/[^0-9]//g')
    [ -n "$probe" ] || probe=NA   # NA is this line's own word for "the build printed no pagepaint", not a number
  fi
  # Counted, never failed on: an ANR line is a fact about this run, and this gate's verdict is the
  # ratio. Failing on it would put the host back in charge of the answer.
  anr=$(grep -cE "am_anr.*${pkg}|ANR in .*${pkg}" "$log" 2>/dev/null || true)
  # "FATAL EXCEPTION" names no package, so counting it over the whole buffer counts other processes'
  # exceptions as this app's. Attribute first: the app's own pid, or a line that names it.
  . "$(dirname "$0")/logcat-attribution.sh"
  app_lines "$log" "$log.app-lines" "$pkg" "${ADB:-adb}"
  crash=$(grep -c 'FATAL EXCEPTION' "$log.app-lines" 2>/dev/null || true)
  printf '%s %s %s %s %s\n' "${total:-NA}" "${wait:-NA}" "${probe:-NA}" "${anr:-NA}" "${crash:-NA}"
}

# The median of everything measured, whatever RUNS is. The old form took three arguments and silently
# ignored a fourth, so a five-launch run would have reported the median of the first three.
median_of() {
  local n=$# vals
  vals=$(printf '%s\n' "$@" | sort -n)
  local mid=$(( (n + 1) / 2 ))
  if [ $(( n % 2 )) -eq 1 ]; then
    printf '%s\n' "$vals" | sed -n "${mid}p"
  else
    printf '%s\n' "$vals" | sed -n "${mid}p;$(( mid + 1 ))p" | awk '{s+=$1} END{printf "%.0f\n", s/2}'
  fi
}

REF=(); APP=(); REF_P=(); APP_P=(); APP_ANR=()
for i in $(seq 1 "$RUNS"); do
  for tag in ref app; do
    if [ "$tag" = ref ]; then pkg="$REFPKG"; else pkg="$PKG"; fi
    read -r total wait probe anr crash < <(measure "$pkg" "$tag" "$i")
    printf 'launch %s/%s %-3s TotalTime=%s ms WaitTime=%s ms probe=%s ms anr-lines=%s crashes=%s\n' \
      "$i" "$RUNS" "$tag" "${total}" "${wait}" "${probe}" "${anr}" "${crash}"
    if [ "$tag" = ref ]; then REF+=("$total"); REF_P+=("$probe"); else APP+=("$total"); APP_P+=("$probe"); APP_ANR+=("$anr"); fi
  done
done

for v in "${REF[@]}" "${APP[@]}"; do
  case "$v" in ''|*[!0-9]*) fail "a launch produced no TotalTime (got '$v'), so the ratio cannot be computed";; esac
done
[ "$FAILS" -eq 0 ] || { echo "FAIL: the numbers above are incomplete; no verdict is given"; exit 1; }

# An ANR line is counted, not failed: the emulator throws them at random and a gate that fails on one
# would be red half the time for nothing. But a number that is only printed drifts without anyone
# noticing, so it is also compared against the last accepted count, and a run above it fails. The
# baseline is a file in the repo on purpose: raising it is a decision someone makes and commits, with
# the run it came from, not something the next green run does for itself.
ANR_TOTAL=0
for v in "${APP_ANR[@]}"; do case "$v" in ''|*[!0-9]*) continue;; esac; ANR_TOTAL=$(( ANR_TOTAL + v )); done
[ -n "${ANR_BASE_FILE:-}" ] || ANR_BASE_FILE="$(dirname "$0")/anr-baseline.txt"
ANR_BASE=$(head -1 "$ANR_BASE_FILE" 2>/dev/null | tr -dc '0-9')
echo "  anr lines across the app launches: $ANR_TOTAL (accepted baseline: ${ANR_BASE:-none})"
if [ -z "$ANR_BASE" ]; then
  fail "there is no ANR baseline at $ANR_BASE_FILE. A count with nothing to compare against is not a check: write the accepted number and the run it came from, then run again."
fi
if [ "$ANR_TOTAL" -gt "$ANR_BASE" ]; then
  fail "the app threw $ANR_TOTAL ANR line(s) across ${RUNS} launches, above the accepted baseline of $ANR_BASE ($ANR_BASE_FILE). Either this build is worse at launching, or the baseline is being raised on purpose - say which, and if it is the baseline, change the file with the run id in the comment."
fi
echo "ANR_COUNT=$ANR_TOTAL"

R=$(median_of "${REF[@]}")
S=$(median_of "${APP[@]}")
WORST_APP=$(printf '%s\n' "${APP[@]}" | sort -n | tail -1)
RATIO=$(awk -v s="$S" -v r="$R" 'BEGIN{ if (r<=0) {print "NA"} else printf "%.2f", s/r }')

echo
echo "=== the six numbers"
echo "  reference launches : ${REF[*]} ms   median R = $R ms"
echo "  app launches       : ${APP[*]} ms   median S = $S ms   worst = $WORST_APP ms"
echo "  reference probe    : ${REF_P[*]} ms (the wait of a 1000 ms posted task on this host)"
echo "  app probe          : ${APP_P[*]} ms (NA where the app carries no pagepaint line)"
echo "  S/R = $RATIO   (pass needs S <= 2.5R, so S <= $(awk -v r="$R" 'BEGIN{printf "%.0f", 2.5*r}') ms; worst app <= 4R = $(awk -v r="$R" 'BEGIN{printf "%.0f", 4*r}') ms)"
echo "  device uptime at gate start: ${UPTIME_START:-unknown} s"

# A tap, on the app only, timed by the app's own frame counter rather than by a sleep.
echo
echo "=== the tap"
adb shell am force-stop "$PKG" >/dev/null 2>&1
adb shell pm clear "$PKG" >/dev/null 2>&1
sleep 10
adb shell am start -W -n "$APPCOMP" >/dev/null 2>&1
PAINTED=0
for _ in $(seq 1 60); do
  if adb logcat -d 2>/dev/null | grep -qE "Displayed ${PKG}/" ; then PAINTED=1; break; fi
  fr=$(adb shell dumpsys gfxinfo "$PKG" 2>/dev/null | tr -d '\r' | sed -n 's/^Total frames rendered: //p' | head -1)
  if [ -n "${fr:-}" ] && [ "$fr" -gt 0 ] 2>/dev/null; then PAINTED=1; break; fi
  sleep 0.5
done
TAP_MS=NA
if [ "$PAINTED" -eq 0 ]; then
  fail "the app never painted (no Displayed line, no rendered frames), so the tap clause has nothing to measure from"
else
  adb shell dumpsys gfxinfo "$PKG" reset >/dev/null 2>&1 || true
  before=$(adb shell dumpsys gfxinfo "$PKG" 2>/dev/null | tr -d '\r' | sed -n 's/^Total frames rendered: //p' | head -1)
  # The clock starts BEFORE the tap is sent. Taken after it, a frame drawn while adb was still
  # returning counted as before the clock started: run 48279415708 printed "first frame -814 ms after
  # the tap", which is not a measurement, and a negative number cannot trip a 3000 ms budget.
  # Milliseconds from a monotonic clock. The comment above already records a run that printed "first
  # frame -814 ms after the tap" and could not trip a budget; that was one shape of the same defect, and
  # the other is a wall-clock step during the wait, which makes the loop exit at once or never. /proc/uptime
  # cannot step, and a negative delta is treated as no measurement rather than as zero.
  t0=$(cut -d' ' -f1 /proc/uptime)
  elapsed_ms() { awk -v a="$t0" -v b="$(cut -d' ' -f1 /proc/uptime)" 'BEGIN{printf "%d", (b-a)*1000}'; }
  adb shell input tap 540 1200 >/dev/null 2>&1
  after=$before
  while [ "$(elapsed_ms)" -ge 0 ] && [ "$(elapsed_ms)" -lt "$TAP_BUDGET_MS" ]; do
    after=$(adb shell dumpsys gfxinfo "$PKG" 2>/dev/null | tr -d '\r' | sed -n 's/^Total frames rendered: //p' | head -1)
    if [ -n "$before" ] && [ -n "$after" ] && [ "$after" -gt "$before" ] 2>/dev/null; then
      TAP_MS=$(elapsed_ms); break
    fi
    sleep 0.1
  done
  if [ "$TAP_MS" = NA ]; then
    echo "  tap: no frame was rendered within ${TAP_BUDGET_MS} ms of the tap (frames ${before:-?} -> ${after:-?})"
    fail "the app did not answer a tap within ${TAP_BUDGET_MS} ms of painting"
  else
    echo "  tap: first frame ${TAP_MS} ms after the tap (frames ${before} -> ${after})"
    # A negative time is not a fast tap, it is a broken clock, and it must never be read as a pass:
    # it is below any budget. This assertion exists because that is exactly what run 48279415708 did.
    [ "$TAP_MS" -ge 0 ] || fail "the tap time came out ${TAP_MS} ms, which cannot happen - the clock order is wrong, so this number is not a measurement"
    [ "$TAP_MS" -le "$TAP_BUDGET_MS" ] || fail "the app took ${TAP_MS} ms to answer a tap, over the ${TAP_BUDGET_MS} ms budget"
  fi
fi

echo
echo "=== verdict"
OVER=$(awk -v s="$S" -v r="$R" 'BEGIN{print (s <= 2.5*r) ? 0 : 1}')
WORST_OVER=$(awk -v w="$WORST_APP" -v r="$R" 'BEGIN{print (w <= 4*r) ? 0 : 1}')
[ "$OVER" = 0 ] || fail "S=${S} ms is more than 2.5 x the reference R=${R} ms (S/R=$RATIO)"
[ "$WORST_OVER" = 0 ] || fail "the worst app launch ${WORST_APP} ms is more than 4 x the reference R=${R} ms"

echo "  R=$R ms  S=$S ms  S/R=$RATIO  worst-app=$WORST_APP ms  tap=${TAP_MS} ms  uptime=${UPTIME_START:-unknown}s"
echo
echo "=== what this pass does not cover, so nobody over-trusts it"
echo "  * a change that slows the reference and the app together: the ratio stays flat while both get worse"
echo "  * absolute cost on a fast host: a mid-range phone can be unusable while the ratio passes here"
echo "  * jank outside the launch window"
echo "  * the margin: a 2x spread inside one session still yields the occasional false pass and false fail"
echo "  * the strip check is a separate gate and still has to pass; a ratio cannot see a wrong frame"

if [ "$FAILS" -ne 0 ]; then echo "RESULT: FAIL ($FAILS)"; exit 1; fi
echo "RESULT: PASS"

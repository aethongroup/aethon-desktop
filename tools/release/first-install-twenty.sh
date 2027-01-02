#!/usr/bin/env bash
# Every publish carries the first-install measurement, or says plainly that it has none.
#
# tools/release/apk-install-proof.sh measures one install: it reads the package name out of the APK,
# uninstalls whatever is on the device, installs, launches, and proves the app is the window on screen.
# One install is enough to catch a broken archive; it is not enough to catch a fault that appears only
# sometimes, and the class that matters most here - a FIRST install, with nothing to update over - is
# exactly the one a single attempt can miss. So this repeats the true first install and counts.
#
# usage: first-install-twenty.sh            (reads APK_STORE, APK_FULL and ATTEMPTS from the environment)
#        APK_STORE=a.apk APK_FULL=b.apk ATTEMPTS=20 first-install-twenty.sh
# Exit 0 under the publish policy below, 1 a measured failure, 3 insufficient evidence.
set -uo pipefail
APK_STORE=${APK_STORE:-}
APK_FULL=${APK_FULL:-}
ATTEMPTS=${ATTEMPTS:-20}
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
PROOF=${PROOF:-"$HERE/apk-install-proof.sh"}
MANIFEST=${MANIFEST:-python3 "$HERE/apk-manifest.py"}
# The launcher this device is expected to resolve HOME to once setup is done. Empty records and does
# not fail; set, a different launcher is a refusal that names it, because a different launcher decides
# who holds the focus and nothing measured under it is a measurement of the app.
EXPECTED_LAUNCHER=${EXPECTED_LAUNCHER:-}

cannot(){ echo "CANNOT MEASURE: $*"; exit 3; }

# The refusals, planted and fired. adb and the proof script are stubbed, because the question is whether each
# refusal happens and says why - a gate nobody has seen refuse may not refuse at all.
self_test() {
  local dir bad=0
  dir=$(mktemp -d); mkdir -p "$dir/bin"
  # getprop answers 1 so the boot wait exits at once; every other call is a no-op.
  printf '#!/bin/bash\ncase "$*" in *getprop*) echo 1;; esac\nexit 0\n' > "$dir/bin/adb"; chmod +x "$dir/bin/adb"
  : > "$dir/a.apk"; : > "$dir/b.apk"
  run() { # <label> <want> <env assignments...>
    local label=$1 want=$2; shift 2
    local rc
    env PATH="$dir/bin:$PATH" "$@" bash "$0" >"$dir/out" 2>&1 && rc=0 || rc=$?
    if [ "$rc" = "$want" ]; then echo "PASS self-test: $label exits $want"
    else echo "SELF-TEST FAIL: $label exited $rc, wanted $want; said: $(head -1 "$dir/out")"; bad=1; fi
  }
  run "no APK_STORE"                  3 APK_FULL="$dir/b.apk" ATTEMPTS=1
  run "no APK_FULL"                   3 APK_STORE="$dir/a.apk" ATTEMPTS=1
  run "ATTEMPTS is not a number"      3 APK_STORE="$dir/a.apk" APK_FULL="$dir/b.apk" ATTEMPTS=lots
  run "an APK path that is not there" 3 APK_STORE="$dir/missing.apk" APK_FULL="$dir/b.apk" ATTEMPTS=1
  run "no proof script beside this one" 3 APK_STORE="$dir/a.apk" APK_FULL="$dir/b.apk" ATTEMPTS=1 \
      PROOF="$dir/missing-proof"
  # A manifest that runs and names nothing is the case where the package name cannot be read: it must say
  # so and stop, rather than measure an install of the empty string.
  printf '#!/bin/bash\nexit 0\n' > "$dir/quiet-manifest"; chmod +x "$dir/quiet-manifest"
  run "a manifest that names no package" 3 APK_STORE="$dir/a.apk" APK_FULL="$dir/b.apk" ATTEMPTS=1 \
      MANIFEST="$dir/quiet-manifest"
  # No adb at all: the first thing this script needs, and the one that must not turn into a failure of the
  # package. Run with an empty PATH and the shell by its own absolute path.
  local rc=0
  env PATH="/nonexistent" "$BASH" "$0" >"$dir/out" 2>&1 || rc=$?
  if [ "$rc" = 3 ]; then echo "PASS self-test: no adb on the machine exits 3"
  else echo "SELF-TEST FAIL: no adb on the machine exited $rc, wanted 3; said: $(head -1 "$dir/out")"; bad=1; fi

  # The counting rule. A stub proof and a stub manifest, because the question is what the script decides
  # from an exit code and a log line, not what a device does. The stub kills the first STUB_KILLS attempts
  # and passes the rest, so the same rule is driven at one unmeasured attempt in twenty and above it.
  printf '#!/bin/bash\necho "package app.sentrix"\n' > "$dir/manifest"; chmod +x "$dir/manifest"
  cat > "$dir/proof" <<'STUB'
#!/bin/bash
n=$(cat "$STUB_COUNT" 2>/dev/null || echo 0); n=$((n + 1)); echo "$n" > "$STUB_COUNT"
if [ "$n" -le "${STUB_KILLS:-1}" ]; then
  case "${STUB_MODE:-pass}" in
    attributed)   echo "  the dependency that died: Process com.google.android.gms.ui (pid 4594) has died"
                  echo "CANNOT MEASURE: app.sentrix was killed from outside (reason=12 DEPENDENCY DIED)"; exit 3 ;;
    unattributed) echo "CANNOT MEASURE: app.sentrix was killed from outside (reason=12 DEPENDENCY DIED after <not in this window> died)"; exit 3 ;;
    hang)         sleep 30; exit 98 ;;
    fail)         echo "FAIL: app.sentrix started but is not the window on screen"; exit 1 ;;
    launcher)     echo "CANNOT MEASURE: app.sentrix is resumed (topResumedActivity=ActivityRecord{1 u0 app.sentrix/.MainActivity t9}) and its window drew, is visible and is not obscured (isVisible=true, mDrawState=HAS_DRAWN), while the focus is held by com.google.android.apps.nexuslauncher/.NexusLauncherActivity. A launcher keeping the focus off a normal application window is a window-manager condition on this device"; exit 3 ;;
  esac
fi
echo "PASS: app.sentrix installed, started, and is the foreground window on this device"
exit 0
STUB
  chmod +x "$dir/proof"
  rule() { # <label> <want> <mode> <kills> <attempts>
    local label=$1 want=$2 mode=$3 kills=$4 att=$5
    STUB_COUNT="$dir/count-$label" run "$label" "$want" \
      STUB_MODE="$mode" STUB_KILLS="$kills" STUB_COUNT="$dir/count-$label" \
      MANIFEST="$dir/manifest" PROOF="$dir/proof" \
      APK_STORE="$dir/a.apk" APK_FULL="$dir/b.apk" ATTEMPTS="$att"
  }
  rule "one unmeasured in twenty, attributed"        0 attributed   1 10
  rule "one unmeasured in twenty, naming nothing"    1 unattributed 1 10
  rule "two unmeasured in twenty, both attributed"   3 attributed   2 10
  rule "a measured failure beside an attributed kill" 1 fail         1 10
  # The summary line has to add up. A failed attempt is not a measured pass, and in run 49420042820 the
  # line said it was: "40 of 40 measured and passed, 0 unmeasured, 1 failed".
  run "one measured failure, nothing unmeasured" 1 \
    STUB_MODE=fail STUB_KILLS=1 STUB_COUNT="$dir/count-sum" \
    MANIFEST="$dir/manifest" PROOF="$dir/proof" \
    APK_STORE="$dir/a.apk" APK_FULL="$dir/b.apk" ATTEMPTS=10
  if grep -q '^first installs: 19 of 20 measured and passed, 0 unmeasured, 1 failed' "$dir/out"; then
    echo "PASS self-test: the summary line counts a failed attempt as failed, not as a measured pass"
  else echo "SELF-TEST FAIL: the summary line said: $(grep '^first installs:' "$dir/out" | tail -1)"; bad=1; fi
  # The launcher condition is neither a failure nor an attributable kill, and it must stop the run at the
  # first one: forty attempts measure the device forty times and the build zero times.
  STUB_COUNT="$dir/count-launcher" run "the launcher holds the focus off a resumed window" 3 \
    STUB_MODE=launcher STUB_KILLS=10 STUB_COUNT="$dir/count-launcher" \
    MANIFEST="$dir/manifest" PROOF="$dir/proof" \
    APK_STORE="$dir/a.apk" APK_FULL="$dir/b.apk" ATTEMPTS=10
  if [ "$(cat "$dir/count-launcher" 2>/dev/null || echo 0)" = "1" ]; then
    echo "PASS self-test: the launcher condition stopped the run at the first attempt"
  else
    echo "SELF-TEST FAIL: the launcher condition ran $(cat "$dir/count-launcher" 2>/dev/null || echo 0) attempts instead of stopping at 1"; bad=1
  fi
  # The setup wait, and the per-attempt ceiling. The AOSP image answered HOME with the SDK setup activity
  # on 2026-12-15 while two attempts passed and the next hung, so a device that never leaves setup is
  # refused by name instead of measured, and a hung attempt is a named unmeasured try instead of a step
  # that never returns.
  mkdir -p "$dir/bin2"
  printf '#!/bin/bash\ncase "$*" in *getprop*) echo 1;; *resolve-activity*) echo com.android.sdksetup/.DefaultActivity;; esac\nexit 0\n' > "$dir/bin2/adb"; chmod +x "$dir/bin2/adb"
  rc=0
  env PATH="$dir/bin2:$PATH" SETUP_TIMEOUT=0 APK_STORE="$dir/a.apk" APK_FULL="$dir/b.apk" ATTEMPTS=1 MANIFEST="$dir/manifest" PROOF="$dir/proof" bash "$0" >"$dir/out" 2>&1 || rc=$?
  if [ "$rc" = 3 ] && grep -q 'never finished setting up' "$dir/out"; then echo "PASS self-test: a device still in setup is refused by name"
  else echo "SELF-TEST FAIL: a device still in setup exited $rc, wanted 3; said: $(head -1 "$dir/out")"; bad=1; fi
  timeout_rule() { # label, expected exit, initial hangs, total invocations, expected summary
    local label=$1 expected_rc=$2 hangs=$3 calls=$4 summary=$5 rc=0 log="$dir/out" count="$dir/count-timeout-$1"
    env PATH="$dir/bin:$PATH" ATTEMPT_TIMEOUT=1 APK_STORE="$dir/a.apk" APK_FULL="$dir/b.apk" \
      ATTEMPTS=1 MANIFEST="$dir/manifest" PROOF="$dir/proof" STUB_MODE=hang STUB_KILLS="$hangs" \
      STUB_COUNT="$count" bash "$0" >"$log" 2>&1 || rc=$?
    if [ "$rc" = "$expected_rc" ] && [ "$(cat "$count")" = "$calls" ] && \
      grep -q 'UNMEASURED try 1.*retrying this slot once' "$log" && grep -qE '^  slot [0-9]+/[0-9]+: ' "$log" && grep -qF "$summary" "$log" && \
      # THE ROW MUST SAY WHEN A SLOT NEEDED A RETRY, and the case that plants one hang is the only place that can
      # prove it. Without this the label could be added and never printed and every case would still pass.
      { case "$summary" in *"needed a retry"*) grep -q 'PASS AFTER A RETRY' "$log" ;; *) true ;; esac; }; then
      echo "PASS self-test: $label (exit $rc, $calls calls): $(grep '^first installs:' "$log")"
    else echo "SELF-TEST FAIL: $label exited $rc with $(cat "$count") calls"; cat "$log"; bad=1; fi
  }
  timeout_rule 'one hang then measured pass' 0 1 3 'first installs: 2 of 2 measured and passed, 0 unmeasured, 0 failed'
  timeout_rule 'two hangs leave the slot unmeasured and block publish' 3 2 3 'first installs: 1 of 2 measured and passed, 1 unmeasured, 0 failed'
  # The budget. A spent budget must name every slot it did not reach and refuse, rather than run on into the
  # job's ceiling and end `cancelled`; and it must not touch the device at all once it is spent.
  rc=0; count="$dir/count-budget"
  env PATH="$dir/bin:$PATH" BUDGET_SECONDS=0 ATTEMPT_TIMEOUT=1 APK_STORE="$dir/a.apk" APK_FULL="$dir/b.apk" \
    ATTEMPTS=2 MANIFEST="$dir/manifest" PROOF="$dir/proof" STUB_MODE=hang STUB_KILLS=9 STUB_COUNT="$count" \
    bash "$0" >"$dir/out" 2>&1 || rc=$?
  if [ "$rc" = 3 ] && [ "$(cat "$count" 2>/dev/null || echo 0)" = "0" ] && \
    [ "$(grep -cE '^  slot [0-9]+/4: NOT REACHED' "$dir/out")" = "4" ] && \
    grep -qF 'first installs: 0 of 4 measured and passed, 0 unmeasured, 0 failed, 4 not reached (0s budget)' "$dir/out"; then
    echo "PASS self-test: a spent budget names all four slots NOT REACHED, touches no device, and refuses (exit 3)"
  else echo "SELF-TEST FAIL: the budget case exited $rc with $(cat "$count" 2>/dev/null || echo 0) calls; said: $(grep -E 'first installs:|NOT REACHED' "$dir/out" | tail -2)"; bad=1; fi
  # The declared launcher. Matching proceeds; a different one is refused by name rather than measured.
  mkdir -p "$dir/bin3"
  printf '#!/bin/bash\ncase "$*" in *getprop*) echo 1;; *resolve-activity*) echo com.android.launcher3/.uioverrides.QuickstepLauncher;; esac\nexit 0\n' > "$dir/bin3/adb"; chmod +x "$dir/bin3/adb"
  rc=0
  env PATH="$dir/bin3:$PATH" EXPECTED_LAUNCHER=com.android.launcher3 STUB_KILLS=0 STUB_COUNT="$dir/count-pin1" APK_STORE="$dir/a.apk" APK_FULL="$dir/b.apk" ATTEMPTS=1 MANIFEST="$dir/manifest" PROOF="$dir/proof" bash "$0" >"$dir/out" 2>&1 || rc=$?
  if [ "$rc" = 0 ] && grep -q 'the launcher is the one this gate declared' "$dir/out"; then echo "PASS self-test: the declared launcher matches and the run proceeds"
  else echo "SELF-TEST FAIL: a matching declared launcher exited $rc, wanted 0; said: $(head -1 "$dir/out")"; bad=1; fi
  rc=0
  env PATH="$dir/bin3:$PATH" EXPECTED_LAUNCHER=com.google.android.apps.nexuslauncher STUB_KILLS=0 STUB_COUNT="$dir/count-pin2" APK_STORE="$dir/a.apk" APK_FULL="$dir/b.apk" ATTEMPTS=1 MANIFEST="$dir/manifest" PROOF="$dir/proof" bash "$0" >"$dir/out" 2>&1 || rc=$?
  if [ "$rc" = 3 ] && grep -q "declares launcher 'com.google.android.apps.nexuslauncher'" "$dir/out"; then echo "PASS self-test: a launcher that is not the declared one is refused by name"
  else echo "SELF-TEST FAIL: a mismatched launcher exited $rc, wanted 3; said: $(head -1 "$dir/out")"; bad=1; fi
  rm -rf "$dir"
  return "$bad"
}
[ "${1:-}" = "--self-test" ] && { self_test; exit $?; }
command -v adb >/dev/null 2>&1 || cannot "no adb on this machine, so no APK was installed anywhere"
[ -n "$APK_STORE" ] || cannot "APK_STORE is not set, so the store build was not measured"
[ -n "$APK_FULL" ] || cannot "APK_FULL is not set, so the channel build was not measured"
[ -x "$PROOF" ] || [ -f "$PROOF" ] || cannot "no apk-install-proof.sh beside this script at $PROOF"
case "$ATTEMPTS" in ''|*[!0-9]*) cannot "ATTEMPTS='$ATTEMPTS' is not a whole number";; esac

adb wait-for-device
for i in $(seq 1 90); do
  _boot=$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)
  [ -n "$_boot" ] && [ "$_boot" = "1" ] && break
  sleep 2
done
sleep 5

# THE DEVICE HAS TO HAVE FINISHED SETTING UP BEFORE ANYTHING IS MEASURED. On the AOSP image on 2026-12-15
# HOME still resolved to com.android.sdksetup/.DefaultActivity while two attempts passed and the next one
# hung: the SDK setup activity owns HOME until setup completes, so a gate that reads focus before then is
# measuring a half-configured device. Poll until HOME is something else, with a ceiling, and refuse by
# name - a setup stub answering HOME is not a launcher, and recording it as one describes a machine that
# was never ready.
setup_wait() {
  local waited=0 ceiling=${SETUP_TIMEOUT:-300} home
  while :; do
    home=$(adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME 2>/dev/null | tr -d '\r' | tail -1)
    case "$home" in
      *sdksetup*) ;;
      *) SETUP_HOME="$home"; echo "the device finished setting up: HOME resolves to ${home:-<nothing>}"; return 0 ;;
    esac
    if [ "$waited" -ge "$ceiling" ]; then
      cannot "HOME still resolves to the setup activity '${home}' after ${ceiling}s, so this device never finished setting up. Nothing measured on it would be a measurement of the app, and no attempt was run."
    fi
    sleep 5; waited=$((waited + 5))
  done
}
setup_wait

# WHAT THE DEVICE RESOLVES, RECORDED ON EVERY RUN AND PINNED WHEN A CALLER DECLARES IT. On the AOSP image on
# 2026-12-15 this read com.android.launcher3/.uioverrides.QuickstepLauncher once setup had finished. A
# launcher that is not the declared one is not a failure of the build and not a device fault to be counted:
# it is a different machine, so the gate says which launcher it got and refuses by name.
echo "launcher=${SETUP_HOME:-<none>}"
if [ -n "$EXPECTED_LAUNCHER" ]; then
  case "$SETUP_HOME" in
    *"$EXPECTED_LAUNCHER"*) echo "PASS: the launcher is the one this gate declared ($EXPECTED_LAUNCHER)" ;;
    *) cannot "this gate declares launcher '$EXPECTED_LAUNCHER' and the image it got resolves home to '${SETUP_HOME:-<none>}'. A different launcher decides who holds the focus, so nothing measured here would be a measurement of the app, and no attempt was run." ;;
  esac
fi

failed=0
passed=0
retried_slots=0
unmeasured=0
unreached=0
KILLS=()
unresolved_timeouts=0
TOTAL=$((ATTEMPTS * 2))
slot=0
# THE STEP'S OWN BUDGET, because the job has one too and being killed by it is the least useful verdict
# there is: a cancelled job says nothing about whether the app installed, whether the instrument hung, or
# whether the harness gave up. Measured 2026-12-15: with one retry per hung slot, three or four hangs reach
# the job's 45-minute ceiling, and that run would have ended `cancelled`. So the step stops itself, names
# every slot it did not reach, and exits 3 under the same rule as a second timeout - no unmeasured slot
# publishes unless it is a named death of a process outside the app.
# The budget is measured on a monotonic clock. A wall-clock step backwards would move the budget away
# from this loop, which is the one thing it must not do: the step exists to stop itself before the job's
# ceiling does, and a clock that steps turns "stops itself" into "killed by the runner".
LOOP_START=$(cut -d' ' -f1 /proc/uptime 2>/dev/null || echo "")
# 2400s, not 1200: the run that first used the retry took 33 minutes for its forty slots (8 hangs, each
# 180s plus a retry that passed), so a 20-minute budget would have refused a run that measured everything
# and passed. The budget exists to end the step before the job's own ceiling does, not to guess how long a
# healthy run takes, so it sits under that ceiling with room, and the job's ceiling moves out to leave it
# room to fire.
BUDGET=${BUDGET_SECONDS:-2400}
echo "budget: ${BUDGET}s for $TOTAL slots; a slot this does not reach is named NOT REACHED and refuses the publish"
for apk in "$APK_STORE" "$APK_FULL"; do
  [ -f "$apk" ] || cannot "no APK at $apk"
  pkg=$($MANIFEST "$apk" 2>/dev/null | awk '$1=="package"{print $2}')
  [ -n "$pkg" ] || cannot "could not read the package name out of $apk"
  echo "=== $(basename "$apk"): $ATTEMPTS true first installs of $pkg"
  for n in $(seq 1 "$ATTEMPTS"); do
    slot=$((slot + 1))
    # Reset per slot: without this, one slot's retry labels every later slot "AFTER A RETRY" too, which is the
    # opposite of the fact this line exists to record.
    retried=0
    # A slot the budget did not reach is named as such, one line per slot, so the artifact carries the
    # partial story even when the budget runs out: a summary that never arrives says nothing at all.
    ELAPSED=$(awk -v a="${LOOP_START:-0}" -v b="$(cut -d' ' -f1 /proc/uptime 2>/dev/null || echo 0)" 'BEGIN{printf "%d", b-a}')
    if [ "${ELAPSED:--1}" -lt 0 ]; then echo "COULD-NOT-RUN: the budget clock went backwards, so how long this has run is not known"; exit 3; fi
    if [ "$ELAPSED" -ge "$BUDGET" ]; then
      echo "  slot $slot/$TOTAL: NOT REACHED - the step's ${BUDGET}s budget was spent before this slot, so it was not measured"
      unreached=$((unreached + 1))
      continue
    fi
    # A first install is one with nothing to update over, so the package is removed before every attempt.
    adb uninstall "$pkg" >/dev/null 2>&1 || true
    rc=0
    out=$(timeout "${ATTEMPT_TIMEOUT:-180}" bash "$PROOF" --apk "$apk" --settle 4 2>&1) || rc=$?
    if [ "$rc" = 124 ]; then
      # WHICH WAIT RAN OUT IS ON THE LINES BELOW, so this line does not assert a number it cannot know: the proof
      # now bounds its own `am start -W` (START_BOUND, 20s) and a stall there exits 124 long before this step's
      # ${ATTEMPT_TIMEOUT:-180}s kill. Measured 2026-12-17 (run 50072312621): 12 of 27 slots stalled in that one
      # command and each cost the whole 180s, 2160 of the 2400 seconds spent on slots that then passed in 2.6s.
      echo "  slot $slot/$TOTAL: UNMEASURED try 1 - DID NOT FINISH; the reason is on the lines below (either the proof's own ${START_BOUND:-75}s bound on am start -W, or this step's ${ATTEMPT_TIMEOUT:-180}s attempt timeout); retrying this slot once"
      printf '%s\n' "$out" | sed 's/^/    /'
      adb uninstall "$pkg" >/dev/null 2>&1 || true
      rc=0
      out=$(timeout "${ATTEMPT_TIMEOUT:-180}" bash "$PROOF" --apk "$apk" --settle 4 2>&1) || rc=$?
      if [ "$rc" = 124 ]; then
        reason="slot $slot/$TOTAL: UNMEASURED - both tries DID NOT FINISH; each try's own reason is on the lines below"
        echo "  $reason"
        printf '%s\n' "$out" | sed 's/^/    /'
        unmeasured=$((unmeasured + 1))
        unresolved_timeouts=$((unresolved_timeouts + 1))
        continue
      fi
      retried=1
      echo "  slot $slot/$TOTAL: retry finished (exit $rc)"
    fi
    if [ "$rc" = 0 ]; then
      # A SLOT THAT PASSED AFTER A RETRY IS A DIFFERENT FACT FROM ONE THAT PASSED FIRST TIME. Measured 2026-12-29 on
      # ident run 52443689925: five slots stalled at the 20s bound and came up on the retry, and the rows said only
      # "PASS" - so the run read as a clean forty and the stalls were invisible in the only line anyone scans.
      if [ "${retried:-0}" = "1" ]; then
        echo "  slot $slot/$TOTAL: PASS AFTER A RETRY - $(echo "$out" | tail -1)"
        retried_slots=$((retried_slots + 1))
      else
        echo "  slot $slot/$TOTAL: PASS - $(echo "$out" | tail -1)"
      fi
      passed=$((passed + 1))
    else
      # An attempt the proof could not measure is not an attempt that failed: a kill from outside the app
      # (see apk-install-proof.sh's exit-record branch) exits 3, and counting it as a failure is how forty
      # device kills read as a broken app on 2026-12-13. Counted apart, and reported apart, below.
      if [ "$rc" = 3 ]; then
        # A launcher holding the focus off a resumed, drawn, unobscured window is a condition of this device,
        # not of the build. It is not an attempt that failed, and it is not one that can be attributed to a
        # process being killed either, so none of the rules below fit it. Forty identical attempts told
        # nobody anything on 2026-12-14, so this stops the run at the first one and says it once, carrying
        # how many attempts had actually been judged before it - the number attempted is not the number
        # judged, and only the second one says what the build was proven to do here.
        if printf '%s\n' "$out" | grep -q 'A launcher keeping the focus'; then
          cannot "the launcher kept the focus off $pkg's own resumed, drawn, unobscured window on this device, so the foreground claim was not measured: $(printf '%s\n' "$out" | sed -n 's/^CANNOT MEASURE: //p' | tail -1) Before it, $passed of $((passed + failed + unmeasured + 1)) attempts had been judged and every judged one passed. The rest were not run: they would measure the same device condition, not the build"
        fi
        # An unmeasured attempt is a licence to publish only when the proof named the process OUTSIDE our app
        # that killed it. The line is quoted, not summarised: "the device flaked" is a claim, "Process
        # com.google.android.gms.ui (pid 4594) has died" is evidence, and only the second one lets a build
        # out. An exit 3 that names nothing, or that names our own package, is counted as a failure - the
        # attribution is read from the log, never inferred from the exit code.
        dep=$(printf '%s\n' "$out" | sed -n 's/.*the dependency that died: //p' | tail -1)
        if [ -n "$dep" ] && [ "$dep" != "<not in this window>" ] && ! printf '%s' "$dep" | grep -q "$pkg"; then
          unmeasured=$((unmeasured + 1))
          KILLS+=("attempt $n ($(basename "$apk")): $dep")
        else
          failed=$((failed + 1))
          echo "  slot $slot/$TOTAL: could not be measured AND the log names no process outside $pkg that killed it, so it counts as a failure"
        fi
      else
        failed=$((failed + 1))
      fi
      echo "  slot $slot/$TOTAL: $([ "$rc" = 3 ] && echo "COULD NOT MEASURE" || echo FAIL) (exit $rc)"
      # The whole attempt, not its last two lines: the lines that decide which side is wrong -
      # "launchable activity:", "foreground:", "Status: ok" - are exactly the ones a tail cuts.
      printf '%s\n' "$out" | sed 's/^/    /'
      [ "$n" = 1 ] && printf '%s\n' "$out" > "${EV:-.}/attempt-1-$(basename "$apk").log" 2>/dev/null || true
    fi
  done
done

# Measured-and-passed is what is left after the attempts that could not be measured AND the ones that
# were measured and failed. Run 49420042820 printed "40 of 40 measured and passed, 0 unmeasured, 1
# failed" - a line that contradicts itself - because this subtraction counted a failed attempt as a pass.
# A summary that overstates what happened is worse than no summary: it is the one line a reader trusts.
MEASURED=$((TOTAL - unmeasured - failed - unreached))

# The rule, and it is this narrow on purpose:
#   a publish proceeds when every attempt that was measured passed, and every attempt that was not measured
#   is individually attributed to a process outside this app being killed, quoted from the proof's own log;
#   and it refuses when those named outside-process deaths exceed one in twenty (2 in 40).
#   A timed-out try is unmeasured and gets one retry. If both tries time out, the slot stays unmeasured
#   and blocks publish regardless of the count: a second timeout cannot distinguish a hang from a stall.
# The ceiling is what stops the rule becoming "we always ship anyway": one attempt in forty killed by a
# Google process is Android being Android, and eight in forty is a sick emulator whose run is a CANNOT
# MEASURE for the whole build rather than a pass with a footnote. A measured failure is never covered by
# this, and an attribution is never inferred - an unmeasured attempt whose log names nothing counts as a
# failure, above.
echo "first installs: $MEASURED of $TOTAL measured and passed, $unmeasured unmeasured, $failed failed$([ "$retried_slots" -gt 0 ] && echo ", $retried_slots needed a retry")$([ "$unreached" -gt 0 ] && echo ", $unreached not reached (${BUDGET}s budget)")"
for k in ${KILLS[@]+"${KILLS[@]}"}; do echo "  unmeasured, attributed: $k"; done

if [ "$failed" -gt 0 ]; then
  echo "FAIL: $failed first install(s) out of $TOTAL did not install, start or stay in front"
  exit 1
fi
if [ "$unreached" -gt 0 ]; then
  cannot "$unreached of $TOTAL slots were never measured: the step's ${BUDGET}s budget was spent before them, so the instrument, not the build, is what ran out. The publish policy allows no unmeasured slot that is not a named death of a process outside the app"
fi
if [ "$unresolved_timeouts" -gt 0 ]; then
  cannot "$unresolved_timeouts of $TOTAL first-install slots timed out twice - the instrument cannot distinguish a hang from a launch stall; the publish policy tolerates no unresolved timeouts"
fi
if [ "$unmeasured" -gt 0 ]; then
  if [ "$((unmeasured * 20))" -gt "$TOTAL" ]; then
    cannot "$unmeasured of $TOTAL first installs could not be measured, which is more than one in twenty - a device in that state is not healthy enough for this to be a pass with a footnote"
  fi
  echo "PASS: $MEASURED of $TOTAL first installs measured and passed; the $unmeasured unmeasured one(s) were each killed by a process outside the app, named above, and that is within one in twenty"
  exit 0
fi
echo "PASS: $TOTAL true first installs, every one installed, opened and was the window on screen"

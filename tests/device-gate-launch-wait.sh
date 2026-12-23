#!/usr/bin/env bash
# THE LAUNCH WAIT, PROVED WITHOUT AN EMULATOR.
#
# On 2026-12-23 two LUCID device gate runs (51221978993, 51224257977) ended "the guest never brought the app to
# the front", which reads as a fact about the build. It was not: every launch in both runs had been refused by
# the system with "java.lang.IllegalStateException: Too early to start activity", because the gate started the
# app before ActivityManagerService was ready. The gate now waits for sys.boot_completed, waits out a refused
# start instead of counting it against the app, and polls for the app's own focus instead of one look after 3s.
#
# This test drives launch_app through a fake adb and asserts four things:
#   1. a refused start is waited out, does not use up an attempt, and the run still passes when the app arrives;
#   2. a system that refuses every start ends NOT RUN (78) and says the SYSTEM refused it - the app is not blamed;
#   3. a guest that never finishes booting ends NOT RUN (78) and says so;
#   4. the quiet case prints no refusal at all, so a run that works cannot read like one that was refused.
#
# It runs in about a second: the fake adb answers instantly and `sleep` is a no-op on PATH.
set -u
root=$(cd "$(dirname "$0")/.." && pwd)
gate="$root/lucid-android-src/gate/device-gate.sh"
[ -f "$gate" ] || { echo "FAIL: $gate is not there, so this test proves nothing"; exit 1; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
fails=0
pass() { echo "PASS: $*"; }
bad() { echo "FAIL: $*"; fails=$((fails+1)); }

mkdir -p "$tmp/bin"
# The fake adb. Its state lives in $FAKE as one small file per fact, so a scenario sets the world before it runs.
cat > "$tmp/bin/adb" <<'ADB'
#!/usr/bin/env bash
set -u
c() { cat "$FAKE/$1" 2>/dev/null || echo 0; }
case "$*" in
  *"getprop sys.boot_completed"*) echo "$(c boot)" ;;
  *"am start"*)
    r=$(c refuse)
    if [ "${r:-0}" -gt 0 ]; then
      echo $((r-1)) > "$FAKE/refuse"
      printf 'Starting: Intent { cmp=com.aethon.lucid/.MainActivity }\n\nException occurred while executing '"'"'start'"'"':\njava.lang.IllegalStateException: Too early to start activity.\n'
    else
      echo "Status: ok"
    fi
    ;;
  *"dumpsys window"*)
    if [ "$(c focus)" = 1 ]; then
      echo "  mCurrentFocus=Window{1 u0 com.aethon.lucid/com.aethon.lucid.MainActivity}"
    else
      echo "  mCurrentFocus=null"
    fi
    ;;
  *pidof*) echo 4242 ;;
  *) : ;;
esac
exit 0
ADB
chmod +x "$tmp/bin/adb"
# The wait is the thing under test; the clock is not. Every sleep returns at once.
printf '#!/usr/bin/env bash\nexit 0\n' > "$tmp/bin/sleep"
chmod +x "$tmp/bin/sleep"

run() { # name boot refuse focus -> sets out, rc
  local name="$1" boot="$2" refuse="$3" focus="$4"
  local d="$tmp/$name"
  mkdir -p "$d/state" "$d/out"
  echo "$boot" > "$d/state/boot"; echo "$refuse" > "$d/state/refuse"; echo "$focus" > "$d/state/focus"
  : > "$d/release.apk"
  out=$(FAKE="$d/state" ADB="$tmp/bin/adb" APK="$d/release.apk" OUT="$d/out" \
        EXPECT_VERSION="lucid-android-v1.10.131" PATH="$tmp/bin:$PATH" GATE_LIB_ONLY=1 \
        bash -c 'source "$1" >/dev/null 2>&1; set +u; launch_app first' _ "$gate" 2>&1)
  rc=$?
}

# 1. refused twice, then the app comes up. Two refusals must not use up the three attempts.
run refused-then-up 1 2 1
[ "$rc" = 0 ] && pass "a refused start is waited out and the run still passes once the app arrives (exit 0)" \
              || bad "a refused start ended the run (exit $rc) instead of being waited out"
case "$out" in
  *"the SYSTEM refused the start"*) pass "the refusal is reported as the system's, in those words" ;;
  *) bad "the refusal was not reported as the system's: $(printf '%s' "$out" | head -3)" ;;
esac
case "$out" in
  *"the app is in front"*) pass "the app arriving is reported" ;;
  *) bad "the run did not report the app in front: $(printf '%s' "$out" | head -5)" ;;
esac
n=$(printf '%s' "$out" | grep -c 'the SYSTEM refused the start')
[ "$n" = 2 ] && pass "both refusals are named (2 of them)" || bad "expected 2 refusal lines, saw $n"

# 2. every start refused. NOT RUN, and the app is not blamed.
run refused-always 1 9 1
[ "$rc" = 78 ] && pass "a system that refuses every start ends NOT RUN (78)" \
               || bad "expected exit 78 for a system that refuses every start, got $rc"
case "$out" in
  *"the system refused every start"*) pass "the NOT RUN line says the system refused the start" ;;
  *) bad "the NOT RUN line does not say the system refused: $(printf '%s' "$out" | tail -2)" ;;
esac
case "$out" in
  *"never brought the app to the front"*) bad "the app is still blamed for a refusal the system made" ;;
  *) pass "the app is not blamed for the system's refusal" ;;
esac
case "$out" in
  *"FAIL:"*) bad "a NOT RUN counted a failure against the build" ;;
  *) pass "no failure was counted against the build" ;;
esac

# 3. the guest never finishes booting.
run never-boots 0 0 0
[ "$rc" = 78 ] && pass "a guest that never boots ends NOT RUN (78)" || bad "expected exit 78 for a guest that never boots, got $rc"
case "$out" in
  *"never finished booting"*) pass "the NOT RUN line names the boot, not the app" ;;
  *) bad "the boot failure was not named: $(printf '%s' "$out" | tail -2)" ;;
esac

# 4. the quiet case: booted, no refusal, app in front on the first look. Nothing about refusal may appear.
run clean 1 0 1
[ "$rc" = 0 ] && pass "a clean launch passes (exit 0)" || bad "a clean launch failed (exit $rc)"
case "$out" in
  *refused*) bad "a clean run mentions a refused start" ;;
  *) pass "a clean run says nothing about a refusal" ;;
esac
case "$out" in
  *"the guest has finished booting"*) pass "the boot wait reports that it finished" ;;
  *) bad "the boot wait did not report finishing: $(printf '%s' "$out" | head -3)" ;;
esac

echo
if [ "$fails" -gt 0 ]; then echo "RESULT: $fails check(s) failed"; exit 1; fi
echo "RESULT: all checks passed"

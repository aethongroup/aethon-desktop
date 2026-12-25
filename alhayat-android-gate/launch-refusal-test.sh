#!/usr/bin/env bash
# The gate's boot and launch, with the system's refusal planted.
#
# Why this exists: on 2026-12-23 LUCID's gate reported "the guest never brought the app to the front" and it
# read as a fact about the build. Every launch had been refused by the system with
# "java.lang.IllegalStateException: Too early to start activity" - Android's answer to a guest that has not
# finished booting - and the gate had thrown the launch output away, so the refusal was invisible. Eleven of
# the fleet's twelve Android gates had the same shape.
#
# So this plants three states and requires the fleet launcher to name each one:
#   the guest never boots        -> aethon_wait_for_boot 1, and the gate must stop as COULD-NOT-RUN
#   the system refuses the start -> aethon_launch 2, the exception printed, the gate stops as COULD-NOT-RUN
#   the app comes to the front   -> aethon_launch 0, and the gate says nothing
# It also reads the gate itself for the wiring, because a library nobody calls proves nothing.
#
# Usage: bash alhayat-android-gate/launch-refusal-test.sh    (no device, no network)
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/.." && pwd)
GATE="$HERE/update-answer-device.sh"
LAUNCHER="$ROOT/gate-common/launch-app.sh"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
PASS=0; FAIL=0
ok()   { PASS=$((PASS+1)); echo "PASS: $1"; }
bad()  { FAIL=$((FAIL+1)); echo "FAIL: $1"; }

# A fake adb: the three answers a device gives, chosen by AETHON_FAKE_STATE.
mkdir -p "$TMP/bin"
cat > "$TMP/bin/adb" <<'FAKE'
#!/usr/bin/env bash
args="$*"
case "$AETHON_FAKE_STATE" in
  never-boots)
    case "$args" in *"getprop sys.boot_completed"*) echo 0; exit 0 ;; esac ;;
  boots)
    case "$args" in *"getprop sys.boot_completed"*) echo 1; exit 0 ;; esac ;;
esac
case "$args" in
  *"am start"*)
    if [ "$AETHON_FAKE_STATE" = refuses ]; then
      echo "Starting: Intent { cmp=com.alhayat.room/com.datum.alhayat.MainActivity }"
      echo "Error: java.lang.IllegalStateException: Too early to start activity"
      exit 0
    fi
    echo "Status: ok"; exit 0 ;;
  *"dumpsys window"*)
    if [ "$AETHON_FAKE_STATE" = in-front ]; then
      echo "  mCurrentFocus=Window{1a2b u0 com.alhayat.room/com.datum.alhayat.MainActivity}"
    else
      echo "  mCurrentFocus=Window{3c4d u0 com.android.launcher3/.Launcher}"
    fi
    exit 0 ;;
esac
exit 0
FAKE
chmod +x "$TMP/bin/adb"
export PATH="$TMP/bin:$PATH"

run_state() { # <state> <shell snippet> -> prints "<rc>|<output>"
  AETHON_FAKE_STATE="$1" AETHON_REFUSAL_WAITS=1 AETHON_LAUNCH_ATTEMPTS=2 AETHON_FOCUS_POLL_SECONDS=2 \
    bash -c '. "$1"; shift; '"$2" _ "$LAUNCHER" 2>&1
}

# 1. THE GUEST NEVER BOOTS
out=$(AETHON_FAKE_STATE=never-boots bash -c '. "$1"; aethon_wait_for_boot 5; echo "rc=$?"' _ "$LAUNCHER" 2>&1)
case "$out" in *"rc=1"*) ok "a guest that never boots is 1, not a silent pass" ;; *) bad "a guest that never boots: expected rc=1, got: $out" ;; esac

# 2. THE SYSTEM REFUSES THE START
out=$(AETHON_FAKE_STATE=refuses AETHON_REFUSAL_WAITS=1 AETHON_LAUNCH_ATTEMPTS=2 AETHON_FOCUS_POLL_SECONDS=2 \
  bash -c '. "$1"; aethon_launch com.alhayat.room com.alhayat.room/com.datum.alhayat.MainActivity "$2"; echo "rc=$?"' _ "$LAUNCHER" "$TMP/refused.txt" 2>&1)
case "$out" in
  *"rc=2"*) ok "a refused start is 2, so the caller can say COULD-NOT-RUN" ;;
  *) bad "a refused start: expected rc=2, got: $out" ;;
esac
case "$out" in
  *"Too early to start activity"*) ok "the refusal is printed, not swallowed" ;;
  *) bad "the refusal was not printed: $out" ;;
esac

# 3. THE APP COMES TO THE FRONT
out=$(AETHON_FAKE_STATE=in-front AETHON_LAUNCH_ATTEMPTS=2 AETHON_FOCUS_POLL_SECONDS=2 \
  bash -c '. "$1"; aethon_launch com.alhayat.room com.alhayat.room/com.datum.alhayat.MainActivity "$2"; echo "rc=$?"' _ "$LAUNCHER" "$TMP/front.txt" 2>&1)
case "$out" in *"rc=0"*) ok "an app in front is 0" ;; *) bad "an app in front: expected rc=0, got: $out" ;; esac

# 4. THE GATE IS WIRED TO IT, and maps a refusal to COULD-NOT-RUN rather than to a sentence about the app.
grep -q 'aethon_wait_for_boot 180' "$GATE" && ok "the gate waits for boot before it starts the app" || bad "the gate does not call aethon_wait_for_boot"
grep -q 'aethon_launch "\$PKG" "\$COMP"' "$GATE" && ok "the gate starts the app through the fleet launcher" || bad "the gate does not call aethon_launch"
grep -q 'am start -W -n "\$COMP" >/dev/null 2>&1' "$GATE" && bad "the gate still starts the app itself and discards the output" || ok "no launch in the gate throws its output away"
n=$(grep -c 'the SYSTEM refused every start' "$GATE")
[ "$n" -ge 2 ] && ok "both launch paths name a system refusal as COULD-NOT-RUN ($n places)" || bad "only $n place(s) name a system refusal"
grep -q 'COULD-NOT-RUN: the guest never finished booting' "$GATE" && ok "a guest that never boots stops the run as COULD-NOT-RUN" || bad "a guest that never boots has no sentence"
grep -q '\[ "\$LRC" -eq 3 \] && exit 3' "$GATE" && ok "the gate exits 3 on a refusal, never 1" || bad "the gate does not exit 3 on a refusal"

echo
echo "$PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ] || exit 1

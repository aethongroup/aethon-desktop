#!/usr/bin/env bash
# Every refusal in run.sh, fired on purpose, with the reason it claims.
#
#   bash tools/device/signin_stub/run-selftest.sh
#
# The push audit's rule is that a file which carries refusals carries a case for each of them, because
# a refusal nobody has seen fire is a hope. run.sh has eleven, and three of them are the ones this
# afternoon turned on: "the stub provider did not come up", "adb reverse does not list tcp:PORT" and the
# counted egress guard. Each case here runs the real run.sh against a fake adb that fails exactly one
# thing, and asserts two things: the exit code, and the sentence, so a refusal that fires for the wrong
# reason fails the case. The last case is the control: nothing is broken, and no refusal may appear.
#
# No device, no emulator, no network beyond the stub on loopback.
set -u

HERE=$(cd "$(dirname "$0")" && pwd)
T=$(mktemp -d)
FAKE="$T/bin"
mkdir -p "$FAKE" "$T/work"
APK="$T/probe.apk"
: > "$APK"
FAILED=0

# A missing instrument is could-not-measure, not a failure of the probe. This file grades run.sh; if
# run.sh or python3 is not here there is nothing to grade, and before 2026-12-15 that arrived as a
# failed case and exit 1, which reads as "the probe is broken" - a red about the product for a red
# about the checkout. The codes it asserts are run.sh's; the code it returns is its own.
for f in "$HERE/run.sh" "$HERE/selftest.py"; do
  [ -f "$f" ] || { echo "COULD-NOT-RUN: $f is not in this checkout, so the refusals it carries cannot be fired"; exit 3; }
done
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: python3 is not on PATH, and every case here drives the probe through it"; exit 3; }

cat > "$FAKE/adb" <<'ADB'
#!/bin/sh
M=${FAKE_ADB_MODE:-ok}
case "$1" in
  get-state) [ "$M" = nodevice ] && { echo "error: no devices/emulators found" >&2; exit 1; }; echo device; exit 0 ;;
  reverse)
    if [ "${2:-}" = "--list" ]; then
      [ "$M" = reverselist ] && { echo "host-1 tcp:1 tcp:1"; exit 0; }
      echo "host-1 tcp:${FAKE_ADB_PORT:-8787} tcp:${FAKE_ADB_PORT:-8787}"; exit 0
    fi
    [ "$M" = reverse ] && exit 1
    exit 0 ;;
  install) [ "$M" = install ] && { echo "Failure [INSTALL_FAILED_TEST_ONLY]"; exit 1; }; exit 0 ;;
  shell)
    case "${2:-} ${3:-}" in
      "pm list") if [ "$M" = nopkg ]; then echo "package:com.example.other"; else echo "package:com.aethon.lucidprobe"; fi; exit 0 ;;
      "am start") [ "$M" = start ] && { echo "Error: Activity not started"; exit 1; }; exit 0 ;;
    esac
    exit 0 ;;
  logcat)
    [ "${2:-}" = "-c" ] && exit 0
    cat "$FAKE_LOGCAT" 2>/dev/null; exit 0 ;;
  pull) exit 0 ;;
esac
exit 0
ADB
chmod +x "$FAKE/adb"

# A python3 that cannot start the stub, for the one case about the stub not coming up. It sits beside
# the fake adb rather than in its own PATH entry, because run_case puts the fake bin first and a second
# PATH assignment would be overwritten - the first version of this case passed for that reason.
cat > "$FAKE/python3" <<'PY3'
#!/bin/sh
if [ "${FAKE_NO_PROVIDER:-}" = "1" ]; then
  case "$*" in *provider.py*) echo "python3: cannot start the provider" >&2; exit 1 ;; esac
fi
exec /usr/bin/python3 "$@"
PY3
chmod +x "$FAKE/python3"

run_case() { # <label> <wanted exit> <must appear> [must NOT appear] -- env assignments
  local label="$1" want="$2" must="$3" mustnot="${4:-}"
  shift 5
  local out rc
  out=$(env "$@" PATH="$FAKE:$PATH" SIGNIN_WAIT_TRIES=2 SIGNIN_STUB_PORT=8899 FAKE_ADB_PORT=8899 bash "$HERE/run.sh" "$APK" --expect pass --email lucid-probe@signin.test 2>&1)
  rc=$?
  if [ "$rc" != "$want" ]; then
    echo "SELF-TEST FAIL: $label wanted exit $want, got $rc"; echo "$out" | tail -3; FAILED=$((FAILED+1)); return
  fi
  case "$out" in
    *"$must"*) ;;
    *) echo "SELF-TEST FAIL: $label exited $want but never printed '$must'"; echo "$out" | tail -3; FAILED=$((FAILED+1)); return ;;
  esac
  if [ -n "$mustnot" ]; then
    case "$out" in
      *"$mustnot"*) echo "SELF-TEST FAIL: $label printed '$mustnot', which is another refusal firing for the wrong reason"; FAILED=$((FAILED+1)); return ;;
    esac
  fi
  echo "PASS self-test: $label (exit $rc)"
}

# The two argument refusals, which need no device and no stub.
out=$(bash "$HERE/run.sh" "$APK" --bogus 2>&1); rc=$?
if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'unknown argument'; then
  echo "PASS self-test: an unknown argument is refused (exit 1)"
else echo "SELF-TEST FAIL: an unknown argument was not refused as it claims (exit $rc)"; FAILED=$((FAILED+1)); fi

out=$(bash "$HERE/run.sh" "$APK" --expect maybe 2>&1); rc=$?
if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q -- '--expect must be'; then
  echo "PASS self-test: an --expect that is neither pass nor fail is refused (exit 1)"
else echo "SELF-TEST FAIL: a bad --expect was not refused as it claims (exit $rc)"; FAILED=$((FAILED+1)); fi

# A missing APK is could-not-run, not a failure of the app.
out=$(bash "$HERE/run.sh" "$T/nothing.apk" 2>&1); rc=$?
if [ "$rc" = 3 ] && printf '%s' "$out" | grep -q 'no probe APK'; then
  echo "PASS self-test: a missing APK is could-not-run (exit 3)"
else echo "SELF-TEST FAIL: a missing APK was not could-not-run (exit $rc)"; FAILED=$((FAILED+1)); fi

export FAKE_LOGCAT="$T/logcat-empty.txt"
: > "$FAKE_LOGCAT"

run_case "no device attached is could-not-run" 3 "no device is attached" "" -- FAKE_ADB_MODE=nodevice
run_case "the stub not coming up is could-not-run" 3 "did not come up" "" -- FAKE_ADB_MODE=ok FAKE_NO_PROVIDER=1
run_case "adb reverse failing is could-not-run" 3 "adb reverse failed" "" -- FAKE_ADB_MODE=reverse
run_case "adb reverse not listing the port is could-not-run" 3 "does not list tcp:8899" "" -- FAKE_ADB_MODE=reverselist
run_case "an APK that will not install is a failure" 1 "would not install" "" -- FAKE_ADB_MODE=install
run_case "a package that is not installed is a failure" 1 "is not installed" "" -- FAKE_ADB_MODE=nopkg
run_case "an activity that will not start is a failure" 1 "would not start" "" -- FAKE_ADB_MODE=start

# The egress guard: one request to another host, counted by the probe, ends the run as could-not-run.
cat > "$T/logcat-egress.txt" <<'LOG'
12-15 13:00:00.000  2606  2652 I signin-stub: SIGNIN-STUB EGRESS to datumhq.pages.dev/api/auth/oauth/datum/token
LOG
FAKE_LOGCAT="$T/logcat-egress.txt"
export FAKE_LOGCAT
run_case "a request to another host is could-not-run" 3 "left for another host" "no production request was made" -- FAKE_ADB_MODE=ok

# The control: nothing broken, so no refusal may fire. The verdict still fails (no token reached the
# stub), and that is the point - the run reaches its verdict instead of stopping at a refusal.
cat > "$T/logcat-quiet.txt" <<'LOG'
12-15 13:00:00.000  2606  2606 I signin-stub: SIGNIN-STUB state Sign in|no-token|(finishCode not answered yet)
LOG
FAKE_LOGCAT="$T/logcat-quiet.txt"
export FAKE_LOGCAT
out=$(env FAKE_ADB_MODE=ok PATH="$FAKE:$PATH" SIGNIN_WAIT_TRIES=2 SIGNIN_STUB_PORT=8899 FAKE_ADB_PORT=8899 bash "$HERE/run.sh" "$APK" --expect pass --email lucid-probe@signin.test 2>&1); rc=$?
bad=0
for s in "no probe APK" "no device is attached" "did not come up" "adb reverse failed" "does not list" "would not install" "is not installed" "would not start" "left for another host"; do
  case "$out" in *"$s"*) echo "SELF-TEST FAIL: with nothing broken, the refusal '$s' still fired"; bad=1 ;; esac
done
if [ "$bad" = 0 ] && printf '%s' "$out" | grep -q 'finishCode never answered\|handler was never called'; then
  echo "PASS self-test: with nothing broken no refusal fires and the run reaches its verdict (exit $rc)"
elif [ "$bad" = 0 ]; then
  echo "SELF-TEST FAIL: no refusal fired but the run did not reach its verdict either (exit $rc)"; echo "$out" | tail -4; FAILED=$((FAILED+1))
else
  FAILED=$((FAILED+1))
fi

rm -rf "$T"
if [ "$FAILED" = 0 ]; then echo "selftest passed: 11 refusals, each fired for its own reason, and a control that stays quiet"; exit 0; fi
echo "SELF-TEST FAIL: $FAILED case(s)"; exit 1

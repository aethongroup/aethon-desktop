#!/usr/bin/env bash
# Drive the return-leg probe and decide one thing: does a code that comes back to the app's own
# origin become a stored session and an email on the account control?
#
#   tools/device/signin_stub/run.sh <probe.apk> [--expect pass|fail] [--answer script|redirect]
#                                   [--fault none|no_token|wrong_email|state_mismatch|pkce_mismatch]
#                                   [--email lucid-probe@signin.test]
#
# No credential, no account, no production request: the app's API origin is answered by
# tools/device/signin_stub/provider.py on this machine, reached from the device over `adb reverse`.
#
# What this proves: the shipped handler's state check, the PKCE verifier it attaches, the token it
# stores, and the shared account control rendering the email for that session.
# What it does NOT prove, and says so in its last line: the provider exchange, a real account, or
# any real credential. Those need a person and a password, and this gate never claims them.
#
# Exit: 0 the expected outcome happened, 1 it did not, 3 nothing could be measured.
set -u

APK=${1:?usage: run.sh <probe.apk> [--expect pass|fail] [--answer script|redirect] [--fault F] [--email E]}
shift || true
EXPECT=pass
ANSWER=script
FAULT=none
EMAIL=lucid-probe@signin.test
while [ $# -gt 0 ]; do
  case "$1" in
    --expect) EXPECT=${2:?}; shift 2 ;;
    --answer) ANSWER=${2:?}; shift 2 ;;
    --fault) FAULT=${2:?}; shift 2 ;;
    --email) EMAIL=${2:?}; shift 2 ;;
    *) echo "FAIL: unknown argument $1"; exit 1 ;;
  esac
done
case "$EXPECT" in pass|fail) ;; *) echo "FAIL: --expect must be pass or fail"; exit 1 ;; esac

HERE=$(cd "$(dirname "$0")" && pwd)
# 8787 is the port the probe shim points at; a test may move it so a stray listener cannot make a
# "the stub did not come up" case pass for the wrong reason.
PORT=${SIGNIN_STUB_PORT:-8787}
PKG=com.aethon.lucidprobe
ACT="$PKG/com.aethon.lucid.MainActivity"
LOCAL=${EMAIL%@*}
# Evidence is kept, not thrown away: the next question is asked of these files, not of the device.
WORK=${OUT:-/tmp/signin-stub-evidence}
mkdir -p "$WORK"
PROV_PID=""
cleanup() {
  [ -n "$PROV_PID" ] && kill "$PROV_PID" 2>/dev/null
  adb reverse --remove tcp:$PORT >/dev/null 2>&1
}
trap cleanup EXIT

[ -f "$APK" ] || { echo "COULD-NOT-RUN: no probe APK at $APK, so nothing was measured"; exit 3; }
adb get-state >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no device is attached, so nothing was measured"; exit 3; }

echo "== the stub provider, on this machine only (evidence in $WORK)"
python3 "$HERE/provider.py" --port "$PORT" --answer "$ANSWER" --fault "$FAULT" --email "$EMAIL" \
  > "$WORK/provider.log" 2>&1 &
PROV_PID=$!
for i in $(seq 1 30); do
  curl -fsS --max-time 2 "http://127.0.0.1:$PORT/__health" >/dev/null 2>&1 && break
  sleep 0.3
done
curl -fsS --max-time 2 "http://127.0.0.1:$PORT/__health" >/dev/null 2>&1 \
  || { echo "COULD-NOT-RUN: the stub provider did not come up on 127.0.0.1:$PORT"; sed -n '1,5p' "$WORK/provider.log"; exit 3; }
echo "   provider up (answer=$ANSWER fault=$FAULT email=$EMAIL)"

adb reverse tcp:$PORT tcp:$PORT >/dev/null || { echo "COULD-NOT-RUN: adb reverse failed, so the device cannot reach the stub"; exit 3; }
adb reverse --list | grep -q "tcp:$PORT" || { echo "COULD-NOT-RUN: adb reverse does not list tcp:$PORT"; exit 3; }

echo "== the probe app"
adb install -r "$APK" > "$WORK/install.txt" 2>&1 || { echo "FAIL: the probe APK would not install"; cat "$WORK/install.txt"; exit 1; }
adb shell pm list packages | grep -qx "package:$PKG" || { echo "FAIL: $PKG is not installed"; exit 1; }

# Every case starts from a cleared app. Without this the pass case's token survived into the next case,
# which then began signed in, took the check() path instead of the exchange, and reached the real token
# endpoint - one uncontained request in a gate whose claim is egress zero (run 49587035757, no_token case).
adb shell pm clear "$PKG" >/dev/null 2>&1 || true

echo "== the permissions this run settles before the app starts"
# An OS dialog on top of the app is a condition of the device, not a finding about LUCID. Android 13
# asks for notifications the first time an app runs; left up, it covers the page this gate reads and
# the run then reports the app as broken for a question the OS asked (run 49515072010 did exactly
# that: "Allow LUCID to send you notifications?" was the whole screen). Granting it here is the
# harness owning the condition, and the dismissal below is the fallback for any other dialog.
for P in android.permission.POST_NOTIFICATIONS; do
  if adb shell pm grant "$PKG" "$P" > "$WORK/grant.txt" 2>&1; then
    echo "   granted $P before the app started"
  else
    echo "   could not grant $P ($(tr -d '\r' < "$WORK/grant.txt" | head -1)); a dialog it raises is dismissed below"
  fi
done

# A system dialog is met and answered, not waited out, and the run records that it did it.
dialog_words() { # the words of a system dialog on top, empty when there is none
  adb shell uiautomator dump /sdcard/stub-dialog.xml >/dev/null 2>&1 || return 0
  adb pull /sdcard/stub-dialog.xml "$WORK/dialog.xml" >/dev/null 2>&1 || return 0
  grep -q 'permissioncontroller' "$WORK/dialog.xml" || return 0
  grep -o 'text="[^"]*"' "$WORK/dialog.xml" | sed 's/text="//;s/"$//' | tr '\n' ' '
}
clear_system_dialog() { # <when it was met>
  local words; words=$(dialog_words)
  [ -n "$words" ] || return 0
  echo "   a system dialog was on top $1: $words"
  adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1
  sleep 1
  echo "   dismissed it with BACK - a permission dialog dismissed is a refusal, and reading this page needs no permission"
}
adb logcat -c
adb shell am start -n "$ACT" > "$WORK/start.txt" 2>&1 || { echo "FAIL: the probe activity would not start"; cat "$WORK/start.txt"; exit 1; }
clear_system_dialog "when the app had just started"

echo "== waiting for the return leg"
SIGNED_IN=""
# 120 one-second looks is right on a device and far too long for the refusal self-test, which drives
# this script with a fake adb; the seam is a count, so a test cannot make the wait shorter by accident.
for i in $(seq 1 "${SIGNIN_WAIT_TRIES:-120}"); do
  if adb logcat -d -s signin-stub:* > "$WORK/probe.log" 2>/dev/null; then
    if grep -q "SIGNIN-STUB the account control is signed in" "$WORK/probe.log"; then SIGNED_IN=$(grep "the account control is signed in" "$WORK/probe.log" | tail -1); break; fi
    if grep -q "SIGNIN-STUB watch ended" "$WORK/probe.log"; then break; fi
  fi
  sleep 1
done
adb logcat -d -s signin-stub:* > "$WORK/probe.log" 2>/dev/null || true
sed -n '1,40p' "$WORK/probe.log"

# The handler's own answer is the positive mark that the exchange was attempted at all. Without it a
# fault that never ran and a fault that was correctly refused both read as "no token request", and the
# planted-fault control passes on nothing - which is what run 49515072010 printed twice.
CALLED=$(grep 'SIGNIN-STUB finishCode called' "$WORK/probe.log" 2>/dev/null | tail -1)
ANSWER=$(grep 'SIGNIN-STUB state ' "$WORK/probe.log" 2>/dev/null | tail -1 | awk -F'|' '{print $3}')
if [ -n "$CALLED" ]; then FINISH="finishCode called answer=${ANSWER:-not answered yet}"; else FINISH=""; fi
echo "== the shipped handler's own answer: ${FINISH:-the handler was never called}"
curl -fsS --max-time 3 "http://127.0.0.1:$PORT/__state" > "$WORK/state.json" 2>/dev/null || echo '{}' > "$WORK/state.json"

echo "== what the stub saw"
python3 - "$WORK/state.json" <<'PY'
import json, sys
s = json.load(open(sys.argv[1]))
for a in s.get("authorize", []):
    print("   authorize: client=%s redirect=%s method=%s challenge=%s"
          % (a.get("client_id"), a.get("redirect_uri"), a.get("code_challenge_method"),
             "present" if a.get("code_challenge") else "MISSING"))
for t in s.get("token", []):
    print("   token: pkce_match=%s refused=%s verifier_len=%s"
          % (t.get("pkce_match"), t.get("refused") or "-", t.get("verifier_len")))
for u in s.get("userinfo", []):
    print("   userinfo: ok=%s email=%s" % (u.get("ok"), u.get("email") or "-"))
if not s.get("authorize"):
    print("   authorize: NO REQUEST ARRIVED")
PY

echo "== what the screen says"
clear_system_dialog "when the screen was about to be read"
if adb shell uiautomator dump /sdcard/stub-dump.xml >/dev/null 2>&1 && adb pull /sdcard/stub-dump.xml "$WORK/dump.xml" >/dev/null 2>&1; then
  DUMP_TEXT=$(grep -o 'text="[^"]*"' "$WORK/dump.xml" | sed 's/text="//;s/"$//' | tr '\n' ' ')
else
  DUMP_TEXT=""
fi
echo "   screen text: $(printf '%s' "${DUMP_TEXT:-UNREADABLE}" | cut -c1-300)"

# ---- the decision -------------------------------------------------------
# The verdict lives in verdict.py so its control can be proved without a device: the same states,
# planted in fabricated evidence, must come back as different verdicts. A control that can only be
# exercised on a phone is a control nobody can check.
python3 "$HERE/verdict.py" "$WORK/state.json" "$EXPECT" "$EMAIL" "$FAULT" "$SIGNED_IN" "$DUMP_TEXT" "${FINISH:-}"
RC=$?

# What left the device, counted rather than asserted. The probe logs one line per request to a host
# that is neither the app origin nor the stub, so this number is an observation; the old sentence said
# "no production request was made" whenever nothing had been seen, which was wrong on 2026-12-15.
EGRESS=$(grep -c 'SIGNIN-STUB EGRESS' "$WORK/probe.log" 2>/dev/null || true)
[ -n "$EGRESS" ] || EGRESS=0
echo
echo "requests to a host other than the app origin and the stub, counted by the probe: $EGRESS"
grep 'SIGNIN-STUB EGRESS' "$WORK/probe.log" 2>/dev/null | sed 's/^[0-9T:.Z- ]*//' | head -5
if [ "$EGRESS" != "0" ]; then
  echo "COULD-NOT-RUN: $EGRESS request(s) left for another host, so this run measured the network"
  echo "rather than the app and its answers say nothing about LUCID."
  exit 3
fi

echo "NOT COVERED BY THIS RUN: the provider exchange itself, any real DATUM account, any real"
echo "credential, and the shape a real provider's answer takes beyond the one this run asked for"
echo "(answer=$ANSWER). The probe counted zero requests to any host other than the app origin and the"
echo "stub on 127.0.0.1 - a count, not an assumption."
exit $RC

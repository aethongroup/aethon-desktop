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
PORT=8787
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
adb logcat -c
adb shell am start -n "$ACT" > "$WORK/start.txt" 2>&1 || { echo "FAIL: the probe activity would not start"; cat "$WORK/start.txt"; exit 1; }

echo "== waiting for the return leg"
SIGNED_IN=""
for i in $(seq 1 120); do
  if adb logcat -d -s signin-stub:* > "$WORK/probe.log" 2>/dev/null; then
    if grep -q "SIGNIN-STUB the account control is signed in" "$WORK/probe.log"; then SIGNED_IN=$(grep "the account control is signed in" "$WORK/probe.log" | tail -1); break; fi
    if grep -q "SIGNIN-STUB watch ended" "$WORK/probe.log"; then break; fi
  fi
  sleep 1
done
adb logcat -d -s signin-stub:* > "$WORK/probe.log" 2>/dev/null || true
sed -n '1,40p' "$WORK/probe.log"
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
if adb shell uiautomator dump /sdcard/stub-dump.xml >/dev/null 2>&1 && adb pull /sdcard/stub-dump.xml "$WORK/dump.xml" >/dev/null 2>&1; then
  DUMP_TEXT=$(grep -o 'text="[^"]*"' "$WORK/dump.xml" | sed 's/text="//;s/"$//' | tr '\n' ' ')
else
  DUMP_TEXT=""
fi
echo "   screen text: $(printf '%s' "${DUMP_TEXT:-UNREADABLE}" | cut -c1-300)"

# ---- the decision -------------------------------------------------------
# A planted fault must NAME the failure it planted before it counts as caught. The first version
# accepted any failure at all, so with a broken pass case both fault cases came back "caught" for the
# wrong reason - the same lie as a green run that deployed nothing.
python3 - "$WORK/state.json" "$EXPECT" "$EMAIL" "$FAULT" "$SIGNED_IN" "$DUMP_TEXT" <<'PY'
import json, sys
state = json.load(open(sys.argv[1]))
expect, email, fault, signed_line, dump = sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5], sys.argv[6]
local = email.split("@")[0]
auth = state.get("authorize") or []
tok = state.get("token") or []
ui = state.get("userinfo") or []

authorize_ok = bool(auth) and auth[0].get("client_id") == "datum_0bcb0c53b9552345" \
    and auth[0].get("redirect_uri") == "https://lucid-aethon.pages.dev/auth" \
    and auth[0].get("code_challenge_method") == "S256" and bool(auth[0].get("code_challenge"))
token_ok = bool(tok) and tok[0].get("pkce_match") is True
userinfo_ok = bool(ui) and ui[0].get("ok") is True and ui[0].get("email") == email
control_ok = local in (signed_line or "")
screen_ok = local in (dump or "")
session = control_ok or screen_ok

if expect == "pass":
    fails = []
    if not authorize_ok: fails.append("the authorize leg did not carry LUCID's client id, its registered redirect and an S256 challenge")
    if not token_ok: fails.append("no token request arrived carrying a verifier that matches the challenge the stub issued")
    if not userinfo_ok: fails.append("the stub's userinfo was not asked for the test session's email")
    if not control_ok: fails.append("the account control never showed the signed-in email")
    if not screen_ok: fails.append("the email is not on the screen: %s" % (dump[:160] or "the dump was empty"))
    if fails:
        print("FAIL: " + "; ".join(fails))
        sys.exit(1)
    print("PASS: the callback reached the shipped handler, its state check passed, the verifier it "
          "sent matched the challenge, the token was stored, and the shared account control shows "
          "%s for that session" % local)
    sys.exit(0)

# ---- a planted fault: it is caught only when ITS OWN signature is what happened ----
if not authorize_ok:
    print("FAIL: the planted fault %r was never exercised: the flow did not even reach the authorize "
          "leg, so nothing about the fault was measured" % fault)
    sys.exit(1)
if session:
    print("FAIL: %r was planted and the app ended up signed in as %s anyway - the fault was not caught"
          % (fault, local))
    sys.exit(1)

if fault == "no_token":
    # The exchange happened and the stub answered 200 without a token. The app must refuse to store one.
    if not (tok and tok[0].get("pkce_match") is True and tok[0].get("refused") == "no_token"):
        print("FAIL: %r was planted but the token request that carries it never arrived (token "
              "records: %s), so the planted answer was never exercised" % (fault, json.dumps(tok)[:200]))
        sys.exit(1)
elif fault == "state_mismatch":
    # The page must refuse before it exchanges: no token request at all.
    if tok:
        print("FAIL: %r was planted and the page exchanged the code anyway (token records: %s) - its "
              "state check did not refuse" % (fault, json.dumps(tok)[:200]))
        sys.exit(1)
elif fault == "pkce_mismatch":
    if not (tok and tok[0].get("pkce_match") is False and tok[0].get("refused") == "pkce"):
        print("FAIL: %r was planted but no token request arrived to be refused (token records: %s)"
              % (fault, json.dumps(tok)[:200]))
        sys.exit(1)
else:
    print("FAIL: no signature is defined for fault %r, so it cannot be said to have been caught" % fault)
    sys.exit(1)

print("PASS: the planted fault %r was caught by its own signature: the flow reached the authorize leg, "
      "and the app did not end up signed in" % fault)
sys.exit(0)
PY
RC=$?

echo
echo "NOT COVERED BY THIS RUN: the provider exchange itself, any real DATUM account, any real"
echo "credential, and the shape a real provider's answer takes beyond the one this run asked for"
echo "(answer=$ANSWER). No production request was made: every API call this run saw went to the"
echo "stub on 127.0.0.1."
exit $RC

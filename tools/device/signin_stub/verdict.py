#!/usr/bin/env python3
"""Decide one return-leg case, and prove the decision can tell a working leg from a broken one.

    python3 tools/device/signin_stub/verdict.py <state.json> <expect> <email> <fault> <signed_line> <screen> <finish>
    python3 tools/device/signin_stub/verdict.py --self-test

Exit: 0 the expected outcome happened, 1 it did not.

Why this is its own file: the planted-fault control is the gate's proof of itself, and a control that
lives inside a heredoc in a shell script can only be exercised on a device. Run 49515072010 printed
"the planted fault was caught" for a fault that was never exercised, because the verdict read a
missing step as a satisfied check - the fault left no token request behind, and "no token request"
was exactly the signature the fault case was looking for. The fix is the `finishCode` line: the
shipped handler's own answer that the exchange was attempted. Without it, nothing about a fault was
measured and the case says so. --self-test plants each of those states in fabricated evidence and
requires the verdict to come back different, so the control is proved here rather than hoped for on
a device.
"""
import json
import sys


def decide(state, expect, email, fault, signed_line, dump, finish):
    """Return (exit code, sentence). Pure: no device, no network, no clock."""
    local = (email or "").split("@")[0]
    auth = state.get("authorize") or []
    tok = state.get("token") or []
    ui = state.get("userinfo") or []

    authorize_ok = (
        bool(auth)
        and auth[0].get("client_id") == "datum_0bcb0c53b9552345"
        and auth[0].get("redirect_uri") == "https://lucid-aethon.pages.dev/auth"
        and auth[0].get("code_challenge_method") == "S256"
        and bool(auth[0].get("code_challenge"))
    )
    token_ok = bool(tok) and tok[0].get("pkce_match") is True
    userinfo_ok = bool(ui) and ui[0].get("ok") is True and ui[0].get("email") == email
    control_ok = local in (signed_line or "")
    screen_ok = local in (dump or "")
    # The control's own text is the product's control speaking; the uiautomator dump is a second, weaker
    # instrument. The control is the requirement. The dump corroborates when it carries the address, and
    # when it contradicts - a readable dump that still says "Sign in" while the control says signed in -
    # the run fails, because a contradiction is never a pass.
    dump_readable = bool((dump or "").strip()) and "UNREADABLE" not in (dump or "")
    contradiction = control_ok and dump_readable and not screen_ok and "Sign in" in (dump or "")
    session = control_ok or screen_ok
    # The handler ran only if it answered. A call that never resolved is "the exchange was never
    # attempted", which is a different thing from "the exchange refused"; the handler's own object
    # (no_code, no_verifier, state_mismatch, unknown_origin, network, or a provider error) is what
    # says which. Before 2026-12-15 this read "finishCode returned {}", because a promise serialises
    # as {} and the probe logged the call instead of its answer.
    handler_ran = bool(finish) and "finishCode called" in finish and "not answered yet" not in finish

    if expect == "pass":
        fails = []
        if not authorize_ok:
            fails.append("the authorize leg did not carry LUCID's client id, its registered redirect "
                         "and an S256 challenge")
        if not handler_ran:
            fails.append("the shipped handler's finishCode never answered (no resolved answer in the "
                         "app's log), so the exchange was never attempted")
        if not tok and handler_ran and "invalid_grant" in (finish or ""):
            # The handler refused with a provider error and the stub never saw the request: the
            # exchange went somewhere else. That is the harness leaking, not the app failing, and it
            # makes the run's "no production request was made" line false - so it is a could-not-
            # measure, never a verdict on the app.
            return 3, ("COULD-NOT-MEASURE: the handler answered invalid_grant but no token request "
                       "reached the stub, so the exchange left the device and nothing here measured "
                       "the app. The probe's shim did not cover the document that ran finishCode.")
        if not token_ok:
            fails.append("no token request arrived carrying a verifier that matches the challenge the "
                         "stub issued")
        if not userinfo_ok:
            fails.append("the stub's userinfo was not asked for the test session's email")
        if not control_ok:
            fails.append("the account control never showed the signed-in email")
        if contradiction:
            fails.append("the account control says signed in as %s and the screen still says Sign in: "
                         "two instruments disagree, which is never a pass (screen: %s)"
                         % (local, (dump or "")[:160]))
        if fails:
            return 1, "FAIL: " + "; ".join(fails)
        return 0, ("PASS: the callback reached the shipped handler, its state check passed, the verifier "
                   "it sent matched the challenge, the token was stored, and the shared account control "
                   "shows %s for that session" % local)

    # ---- a planted fault: caught only when ITS OWN signature is what happened ----
    if not authorize_ok:
        return 1, ("FAIL: the planted fault %r was never exercised: the flow did not even reach the "
                   "authorize leg, so nothing about the fault was measured" % fault)
    if not handler_ran:
        return 1, ("FAIL: the planted fault %r was never exercised: the authorize leg ran but the "
                   "shipped handler's finishCode never answered, so the exchange the fault lives in "
                   "was never attempted and nothing about the fault was measured" % fault)
    if session:
        return 1, ("FAIL: %r was planted and the app ended up signed in as %s anyway - the fault was "
                   "not caught" % (fault, local))

    if fault == "no_token":
        if not (tok and tok[0].get("pkce_match") is True and tok[0].get("refused") == "no_token"):
            return 1, ("FAIL: %r was planted but the token request that carries it never arrived "
                       "(token records: %s), so the planted answer was never exercised"
                       % (fault, json.dumps(tok)[:200]))
    elif fault == "state_mismatch":
        if tok:
            return 1, ("FAIL: %r was planted and the page exchanged the code anyway (token records: %s) "
                       "- its state check did not refuse" % (fault, json.dumps(tok)[:200]))
    elif fault == "pkce_mismatch":
        if not (tok and tok[0].get("pkce_match") is False and tok[0].get("refused") == "pkce"):
            return 1, ("FAIL: %r was planted but no token request arrived to be refused (token "
                       "records: %s)" % (fault, json.dumps(tok)[:200]))
    else:
        return 1, ("FAIL: no signature is defined for fault %r, so it cannot be said to have been "
                   "caught" % fault)

    return 0, ("PASS: the planted fault %r was caught by its own signature: the flow reached the "
               "authorize leg, the shipped handler attempted the exchange, and the app did not end up "
               "signed in" % fault)


def _state(**kw):
    base = {
        "authorize": [{"client_id": "datum_0bcb0c53b9552345",
                       "redirect_uri": "https://lucid-aethon.pages.dev/auth",
                       "code_challenge_method": "S256", "code_challenge": "abc"}],
        "token": [], "userinfo": [],
    }
    base.update(kw)
    return base


def self_test():
    """Plant each state in fabricated evidence and require the verdicts to differ."""
    EMAIL = "lucid-probe@signin.test"
    FIN = 'finishCode called answer={"ok":false,"error":"http_400"}'
    signed = "SIGNIN-STUB the account control is signed in: lucid-probe|token"
    cases = []

    full = _state(token=[{"pkce_match": True, "verifier_len": 43}],
                  userinfo=[{"ok": True, "email": EMAIL}])
    cases.append(("a working leg passes", 0, (full, "pass", EMAIL, "none", signed, EMAIL, FIN)))
    cases.append(("the same leg with no finishCode answer fails", 1,
                  (full, "pass", EMAIL, "none", signed, EMAIL, "")))
    cases.append(("no token request fails", 1,
                  (_state(userinfo=[{"ok": True, "email": EMAIL}]), "pass", EMAIL, "none", signed, EMAIL, FIN)))
    cases.append(("the control signed in while the screen still says Sign in is a contradiction", 1,
                  (_state(token=[{"pkce_match": True}], userinfo=[{"ok": True, "email": EMAIL}]),
                   "pass", EMAIL, "none", signed, "LUCID by DATUM  Sign in", FIN)))
    cases.append(("a wrong email on the control fails", 1,
                  (_state(token=[{"pkce_match": True}], userinfo=[{"ok": True, "email": EMAIL}]),
                   "pass", EMAIL, "none", "SIGNIN-STUB state someone-else|token", "someone-else", FIN)))

    cases.append(("state_mismatch refused with the handler having run is caught", 0,
                  (_state(), "fail", EMAIL, "state_mismatch", "", "", FIN)))
    cases.append(("state_mismatch with no finishCode answer is never-exercised, not caught", 1,
                  (_state(), "fail", EMAIL, "state_mismatch", "", "", "")))
    cases.append(("state_mismatch that still exchanged is not caught", 1,
                  (_state(token=[{"pkce_match": True}]), "fail", EMAIL, "state_mismatch", "", "", FIN)))
    cases.append(("no_token refused by its own signature is caught", 0,
                  (_state(token=[{"pkce_match": True, "refused": "no_token"}]), "fail", EMAIL,
                   "no_token", "", "", FIN)))
    cases.append(("no_token with no token request at all is not caught", 1,
                  (_state(), "fail", EMAIL, "no_token", "", "", FIN)))
    cases.append(("an unknown fault is not caught", 1,
                  (_state(), "fail", EMAIL, "made_up", "", "", FIN)))
    cases.append(("a fault that ends up signed in is not caught", 1,
                  (full, "fail", EMAIL, "no_token", signed, EMAIL, FIN)))

    bad = 0
    for label, want, args in cases:
        got, sentence = decide(*args)
        if got != want:
            print("SELF-TEST FAIL: %s wanted exit %d, got %d: %s" % (label, want, got, sentence))
            bad += 1
        else:
            print("PASS self-test: %s (exit %d) %s" % (label, got, sentence[:110]))
    # Two verdicts must actually differ, not just two exit codes.
    a = decide(*cases[0][2])[1]
    b = decide(*cases[1][2])[1]
    if a == b:
        print("SELF-TEST FAIL: a working leg and a broken one produced the same sentence")
        bad += 1
    if bad:
        print("SELF-TEST FAIL: %d case(s)" % bad)
        return 1
    print("selftest passed: %d cases, each one decided without a device" % len(cases))
    return 0


def main(argv):
    if len(argv) == 2 and argv[1] == "--self-test":
        return self_test()
    if len(argv) != 8:
        print("usage: verdict.py <state.json> <expect> <email> <fault> <signed_line> <screen> <finish>")
        return 1
    try:
        state = json.load(open(argv[1]))
    except (OSError, ValueError) as e:
        print("COULD-NOT-RUN: the stub's state file could not be read (%s), so nothing was measured" % e)
        return 3
    code, sentence = decide(state, argv[2], argv[3], argv[4], argv[5], argv[6], argv[7])
    print(sentence)
    return code


if __name__ == "__main__":
    sys.exit(main(sys.argv))

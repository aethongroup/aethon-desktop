#!/usr/bin/env python3
"""Prove the stub provider can say both yes and no before any device trusts it.

A stub that accepts whatever arrives would make the return-leg gate green for nothing, so
every refusal it is supposed to make is planted here and asserted: an unregistered
redirect_uri, a code used twice, a verifier that does not match the challenge, and each
`--fault` the gate uses to prove the app's own handling fails when it should.

Runs entirely in this process against 127.0.0.1. No device, no network, no credential.

    tools/device/signin_stub/selftest.py        # exit 0 only if every case behaves
"""
import base64
import hashlib
import http.client
import json
import os
import secrets
import sys
import types
from urllib.parse import urlencode

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import provider  # noqa: E402

API = "/api/auth/oauth/datum"
REDIRECT = "https://lucid-aethon.pages.dev/auth"
CLIENT = "datum_0bcb0c53b9552345"
EMAIL = "probe@signin.test"

FAILS = []


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + ((" - " + detail) if detail and not ok else ""))
    if not ok:
        FAILS.append(name)


def pkce():
    verifier = base64.urlsafe_b64encode(secrets.token_bytes(32)).rstrip(b"=").decode()
    challenge = base64.urlsafe_b64encode(
        hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    return verifier, challenge


class Stub:
    def __init__(self, **kw):
        opts = types.SimpleNamespace(email=kw.get("email", EMAIL),
                                     answer=kw.get("answer", "script"),
                                     fault=kw.get("fault", "none"),
                                     redirect_uri=kw.get("redirect_uri", REDIRECT),
                                     client_id=kw.get("client_id", CLIENT))
        self.httpd, self.state = provider.serve(0, opts)
        self.port = self.httpd.server_address[1]

    def close(self):
        self.httpd.shutdown()
        self.httpd.server_close()

    def call(self, method, path, body=None, headers=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        hdrs = dict(headers or {})
        if body is not None:
            hdrs.setdefault("Content-Type", "application/x-www-form-urlencoded")
        conn.request(method, path, body=body, headers=hdrs)
        r = conn.getresponse()
        raw = r.read().decode("utf-8")
        out = (r.status, dict(r.getheaders()), raw)
        conn.close()
        return out

    def authorize(self, challenge, state="stub-state-1", redirect_uri=REDIRECT, client_id=CLIENT):
        q = urlencode({"response_type": "code", "client_id": client_id,
                       "redirect_uri": redirect_uri, "state": state,
                       "code_challenge": challenge, "code_challenge_method": "S256"})
        return self.call("GET", API + "/authorize?" + q)

    def token(self, code, verifier, redirect_uri=REDIRECT, client_id=CLIENT):
        body = urlencode({"grant_type": "authorization_code", "code": code,
                          "redirect_uri": redirect_uri, "client_id": client_id,
                          "code_verifier": verifier})
        return self.call("POST", API + "/token", body=body)

    def userinfo(self, token):
        return self.call("GET", API + "/userinfo", headers={"Authorization": "Bearer " + token})

    def snapshot(self):
        return json.loads(self.call("GET", "/__state")[2])


def code_from(status, headers, body, answer):
    """The code the authorize leg issued, taken from whichever shape it answered with."""
    if answer == "redirect":
        loc = headers.get("Location") or ""
    else:
        marker = 'location.replace("'
        i = body.find(marker)
        loc = body[i + len(marker):].split('"')[0] if i >= 0 else ""
    if "code=" not in loc:
        return None, loc
    return loc.split("code=")[1].split("&")[0], loc


def case_happy_script():
    s = Stub(answer="script")
    try:
        v, c = pkce()
        st, hd, body = s.authorize(c)
        check("script answer: authorize is 200 html", st == 200 and "text/html" in hd.get("Content-Type", ""), "%s %s" % (st, hd))
        code, loc = code_from(st, hd, body, "script")
        check("script answer: the redirect carries a code and the same state",
              bool(code) and "state=stub-state-1" in loc, loc)
        st, hd, body = s.token(code, v)
        tok = json.loads(body).get("access_token") if st == 200 else None
        check("happy: the token endpoint issues a token for the matching verifier", bool(tok), "%s %s" % (st, body))
        st, hd, body = s.userinfo(tok or "")
        check("happy: userinfo answers the configured email", st == 200 and json.loads(body).get("email") == EMAIL, "%s %s" % (st, body))
        snap = s.snapshot()
        check("happy: the provider recorded the PKCE match", snap["token"] and snap["token"][0]["pkce_match"] is True, json.dumps(snap["token"]))
        check("happy: the authorize leg saw the LUCID client id", snap["authorize"][0]["client_id"] == CLIENT, json.dumps(snap["authorize"]))
    finally:
        s.close()


def case_redirect_answer():
    s = Stub(answer="redirect")
    try:
        v, c = pkce()
        st, hd, body = s.authorize(c)
        check("redirect answer: authorize is a 302", st == 302, str(st))
        code, loc = code_from(st, hd, body, "redirect")
        check("redirect answer: the Location carries a code and the same state",
              bool(code) and "state=stub-state-1" in loc, loc)
    finally:
        s.close()


def case_unregistered_redirect():
    s = Stub()
    try:
        v, c = pkce()
        st, hd, body = s.authorize(c, redirect_uri="https://evil.example/auth")
        check("an unregistered redirect_uri is refused", st == 400 and "invalid_client" in body, "%s %s" % (st, body))
    finally:
        s.close()


def case_code_single_use():
    s = Stub()
    try:
        v, c = pkce()
        _, _, body = s.authorize(c)
        code, _ = code_from(200, {}, body, "script")
        st, _, _ = s.token(code, v)
        check("a code works once", st == 200, str(st))
        st, _, body = s.token(code, v)
        check("the same code twice is refused", st == 400 and "invalid_grant" in body, "%s %s" % (st, body))
    finally:
        s.close()


def case_wrong_verifier():
    s = Stub()
    try:
        v, c = pkce()
        _, _, body = s.authorize(c)
        code, _ = code_from(200, {}, body, "script")
        other, _ = pkce()
        st, _, body = s.token(code, other)
        check("a verifier that does not match the challenge is refused",
              st == 400 and "PKCE" in body, "%s %s" % (st, body))
    finally:
        s.close()


def case_fault_no_token():
    s = Stub(fault="no_token")
    try:
        v, c = pkce()
        _, _, body = s.authorize(c)
        code, _ = code_from(200, {}, body, "script")
        st, _, body = s.token(code, v)
        check("fault no_token: a 200 with no access_token", st == 200 and "access_token" not in body, "%s %s" % (st, body))
    finally:
        s.close()


def case_fault_wrong_email():
    s = Stub(fault="wrong_email")
    try:
        v, c = pkce()
        _, _, body = s.authorize(c)
        code, _ = code_from(200, {}, body, "script")
        _, _, body = s.token(code, v)
        tok = json.loads(body)["access_token"]
        _, _, body = s.userinfo(tok)
        got = json.loads(body).get("email")
        check("fault wrong_email: userinfo answers an email that is not the expected one",
              got and got != EMAIL, str(got))
    finally:
        s.close()


def case_fault_state_mismatch():
    s = Stub(fault="state_mismatch")
    try:
        v, c = pkce()
        _, _, body = s.authorize(c)
        code, loc = code_from(200, {}, body, "script")
        check("fault state_mismatch: the redirect carries a different state",
              bool(code) and "state=stub-other-state" in loc, loc)
    finally:
        s.close()


def case_fault_pkce_mismatch():
    s = Stub(fault="pkce_mismatch")
    try:
        v, c = pkce()
        _, _, body = s.authorize(c)
        code, _ = code_from(200, {}, body, "script")
        st, _, body = s.token(code, v)
        check("fault pkce_mismatch: the correct verifier is still refused",
              st == 400 and "PKCE" in body, "%s %s" % (st, body))
    finally:
        s.close()


def case_userinfo_needs_token():
    s = Stub()
    try:
        st, _, body = s.call("GET", API + "/userinfo")
        check("userinfo without a token is refused", st == 401 and "invalid_token" in body, "%s %s" % (st, body))
    finally:
        s.close()


def main():
    for fn in (case_happy_script, case_redirect_answer, case_unregistered_redirect,
               case_code_single_use, case_wrong_verifier, case_fault_no_token,
               case_fault_wrong_email, case_fault_state_mismatch,
               case_fault_pkce_mismatch, case_userinfo_needs_token):
        print("== " + fn.__name__)
        fn()
    print()
    if FAILS:
        print("SELFTEST FAIL: %d case(s) did not behave: %s" % (len(FAILS), ", ".join(FAILS)))
        return 1
    print("SELFTEST PASS: the stub issues a token only for the code it issued and the verifier "
          "that matches its challenge, refuses a reused code, an unregistered redirect, a "
          "missing token, and every planted fault the gate uses to prove it can fail")
    return 0


if __name__ == "__main__":
    sys.exit(main())

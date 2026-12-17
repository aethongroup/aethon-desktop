#!/usr/bin/env python3
"""A local stand-in for DATUM's OAuth endpoints, for the return-leg gate and nothing else.

It answers the three URLs the shared handler in `datum-oauth.v1.js` calls:

    GET  /api/auth/oauth/datum/authorize   -> a code, aimed at the registered redirect
    POST /api/auth/oauth/datum/token       -> an access token, or a refusal
    GET  /api/auth/oauth/datum/userinfo    -> the email for that token

What it is for: the app's half of the return leg is state comparison, the PKCE verifier it
attaches, the token it stores and the email the account control renders. None of that needs
a provider, a credential or an account. The provider exchange is NOT covered here and the
gate says so in its own output.

Two things it refuses to be slack about, because a stub that accepts anything proves nothing:

  * the token request must carry a verifier whose S256 hash equals the challenge the
    authorize leg issued, for the code it issued, for the redirect_uri and client_id it was
    configured with;
  * a code is single use.

`--fault` plants one failure so the gate can prove it is able to say no:

    none | no_token | wrong_email | state_mismatch | pkce_mismatch

Every request is recorded and readable at /__state, so the gate can assert what actually
arrived rather than trusting the page's own word for it.

Usage:
    provider.py --port 8787 [--email probe@signin.test] [--answer script|redirect]
                [--fault none] [--redirect-uri URL] [--client-id ID]
"""
import argparse
import base64
import hashlib
import json
import secrets
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

API = "/api/auth/oauth/datum"
FAULTS = ("none", "no_token", "wrong_email", "state_mismatch", "pkce_mismatch")


def s256(verifier):
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


class State:
    def __init__(self, opts):
        self.opts = opts
        self.lock = threading.Lock()
        self.codes = {}
        self.tokens = {}
        self.authorize = []
        self.token = []
        self.userinfo = []

    def new_code(self, challenge, state, redirect_uri, client_id):
        code = "stubcode-" + secrets.token_hex(8)
        with self.lock:
            self.codes[code] = {
                "challenge": challenge,
                "state": state,
                "redirect_uri": redirect_uri,
                "client_id": client_id,
                "used": False,
            }
        return code

    def take_code(self, code):
        with self.lock:
            row = self.codes.get(code)
            if not row or row["used"]:
                return None
            row["used"] = True
            return row

    def snapshot(self):
        with self.lock:
            return {
                "authorize": list(self.authorize),
                "token": list(self.token),
                "userinfo": list(self.userinfo),
                "codes_issued": len(self.codes),
                "tokens_issued": len(self.tokens),
                "fault": self.opts.fault,
                "answer": self.opts.answer,
                "email": self.opts.email,
            }


class Handler(BaseHTTPRequestHandler):
    state = None  # set by serve()

    def log_message(self, fmt, *args):  # keep the gate's own output readable
        sys.stderr.write("stub: " + (fmt % args) + "\n")

    # ---- helpers -------------------------------------------------------
    def _send(self, status, body, ctype="application/json", extra=None):
        raw = body if isinstance(body, bytes) else body.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        # The page is served from the app's origin and the stub answers on 127.0.0.1, so every response
        # is cross-origin. Without this the fetch fails as a network error and the handler reports
        # "network" - which is what run 49570644660 printed while the stub held the token request with a
        # matching verifier. The allowlist is the two origins this harness runs on, not a wildcard.
        origin = self.headers.get("Origin") or ""
        if origin in ("https://lucid-aethon.pages.dev", "http://127.0.0.1:8787"):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(raw)

    def do_OPTIONS(self):
        """The preflight the browser sends before a request carrying Authorization.

        Without it the fetch never leaves the page: run 49577093666 showed the stub answering 501 to
        OPTIONS /api/auth/oauth/datum/userinfo, so the identity call never happened and the run reported
        a successful sign-in with an empty email. A preflight is not a request to measure; it is the
        browser asking whether it may make one.
        """
        self.send_response(204)
        origin = self.headers.get("Origin") or ""
        if origin in ("https://lucid-aethon.pages.dev", "http://127.0.0.1:8787"):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
        self.send_header("Access-Control-Max-Age", "600")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _json(self, status, obj):
        self._send(status, json.dumps(obj))

    def _form(self):
        n = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(n).decode("utf-8") if n else ""
        return {k: v[0] for k, v in parse_qs(raw, keep_blank_values=True).items()}

    # ---- routes --------------------------------------------------------
    def do_GET(self):
        u = urlparse(self.path)
        if u.path == "/__state":
            return self._json(200, self.state.snapshot())
        if u.path == "/__health":
            return self._json(200, {"ok": True})
        if u.path == API + "/authorize":
            return self._authorize(parse_qs(u.query, keep_blank_values=True))
        if u.path == API + "/userinfo":
            return self._userinfo()
        return self._json(404, {"error": "not_found", "path": u.path})

    def do_POST(self):
        u = urlparse(self.path)
        if u.path == API + "/token":
            return self._token()
        return self._json(404, {"error": "not_found", "path": u.path})

    def _authorize(self, q):
        def one(name):
            return (q.get(name) or [""])[0]

        redirect_uri = one("redirect_uri")
        client_id = one("client_id")
        state = one("state")
        challenge = one("code_challenge")
        method = one("code_challenge_method")
        row = {
            "redirect_uri": redirect_uri,
            "client_id": client_id,
            "state": state,
            "code_challenge": challenge,
            "code_challenge_method": method,
        }
        with self.state.lock:
            self.state.authorize.append(row)
        if not challenge or method != "S256":
            return self._json(400, {"error": "invalid_request", "detail": "PKCE S256 required"})
        if redirect_uri != self.state.opts.redirect_uri or client_id != self.state.opts.client_id:
            return self._json(400, {"error": "invalid_client",
                                    "detail": "redirect_uri or client_id is not the registered one"})

        code = self.state.new_code(challenge, state, redirect_uri, client_id)
        back_state = "stub-other-state" if self.state.opts.fault == "state_mismatch" else state
        target = "%s?code=%s&state=%s" % (redirect_uri, code, back_state)
        if self.state.opts.answer == "redirect":
            # What a real provider does: a 302. Whether the component ever sees this is the
            # question the gate records rather than assumes.
            return self._send(302, b"", "text/plain", {"Location": target})
        # A page-scripted navigation: the shape the component can intercept.
        page = (
            "<!doctype html><meta charset=utf-8><title>stub provider</title>"
            "<p>stub provider: returning to the app</p>"
            "<script>location.replace(%s);</script>" % json.dumps(target)
        )
        return self._send(200, page, "text/html; charset=utf-8")

    def _token(self):
        form = self._form()
        rec = {
            "grant_type": form.get("grant_type", ""),
            "code": form.get("code", ""),
            "redirect_uri": form.get("redirect_uri", ""),
            "client_id": form.get("client_id", ""),
            "has_verifier": bool(form.get("code_verifier")),
            "verifier_len": len(form.get("code_verifier", "")),
            "pkce_match": False,
            "refused": "",
        }
        if form.get("grant_type") != "authorization_code":
            rec["refused"] = "grant_type"
            with self.state.lock:
                self.state.token.append(rec)
            return self._json(400, {"error": "unsupported_grant_type"})

        row = self.state.take_code(form.get("code", ""))
        if row is None:
            rec["refused"] = "code_unknown_or_used"
            with self.state.lock:
                self.state.token.append(rec)
            return self._json(400, {"error": "invalid_grant"})

        if form.get("redirect_uri") != row["redirect_uri"] or form.get("client_id") != row["client_id"]:
            rec["refused"] = "redirect_uri_or_client"
            with self.state.lock:
                self.state.token.append(rec)
            return self._json(400, {"error": "invalid_grant"})

        verifier = form.get("code_verifier", "")
        want = row["challenge"]
        if self.state.opts.fault == "pkce_mismatch":
            want = s256("not-the-verifier-the-app-sent")
        rec["pkce_match"] = bool(verifier) and s256(verifier) == want
        if not rec["pkce_match"]:
            rec["refused"] = "pkce"
            with self.state.lock:
                self.state.token.append(rec)
            return self._json(400, {"error": "invalid_grant", "detail": "PKCE verifier does not match"})

        if self.state.opts.fault == "no_token":
            # A 200 with no access_token: the shape the handler must refuse rather than store.
            rec["refused"] = "no_token"
            with self.state.lock:
                self.state.token.append(rec)
            return self._json(200, {"token_type": "Bearer", "expires_in": 3600})

        token = "stub-token-" + secrets.token_hex(8)
        with self.state.lock:
            self.state.tokens[token] = row["client_id"]
            self.state.token.append(rec)
            rec["held_from"] = len(self.state.token)  # the token exists from this record onward
        return self._json(200, {"access_token": token, "token_type": "Bearer", "expires_in": 3600})

    def _userinfo(self):
        auth = self.headers.get("Authorization") or ""
        token = auth[7:].strip() if auth.lower().startswith("bearer ") else ""
        rec = {"has_token": bool(token), "ok": False}
        with self.state.lock:
            known = token in self.state.tokens
        if not known:
            rec["refused"] = "token"
            with self.state.lock:
                self.state.userinfo.append(rec)
            return self._json(401, {"error": "invalid_token"})
        email = self.state.opts.email
        if self.state.opts.fault == "wrong_email":
            email = "someone-else@signin.test"
        rec["ok"] = True
        rec["email"] = email
        # The record says what was answered, and the answer carries ok - the handler's who() keeps a
        # response only when d.ok is true, so a body without that field is a refusal with a 200. The
        # record used to say ok:true while the body had no such key, which is how a stub that "held the
        # email" sat beside a handler that reported email "" for five runs (49573764117 to 49580378166).
        body = {"ok": True, "email": email, "sub": "stub-subject-1", "name": "Sign-in probe"}
        rec["answered_keys"] = sorted(body.keys())
        rec["token_held_when_asked"] = known
        with self.state.lock:
            self.state.userinfo.append(rec)
        return self._json(200, body)


def serve(port, opts):
    state = State(opts)
    handler = type("BoundHandler", (Handler,), {"state": state})
    httpd = ThreadingHTTPServer(("127.0.0.1", port), handler)
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, state


def parse_args(argv):
    p = argparse.ArgumentParser()
    p.add_argument("--port", type=int, default=8787)
    p.add_argument("--email", default="probe@signin.test")
    p.add_argument("--answer", choices=("script", "redirect"), default="script")
    p.add_argument("--fault", choices=FAULTS, default="none")
    p.add_argument("--redirect-uri", default="https://lucid-aethon.pages.dev/auth")
    p.add_argument("--client-id", default="datum_0bcb0c53b9552345")
    return p.parse_args(argv)


def main(argv):
    opts = parse_args(argv)
    httpd, _ = serve(opts.port, opts)
    print("stub provider on 127.0.0.1:%d (answer=%s fault=%s email=%s)"
          % (opts.port, opts.answer, opts.fault, opts.email), flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main(sys.argv[1:])

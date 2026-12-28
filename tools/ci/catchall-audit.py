#!/usr/bin/env python3
"""Catch-all audit: does each site answer a path that cannot exist with data, or with its own page?

A site whose fallback swallows a missing path answers 200 (or a 404 carrying the shell's HTML) to anything.
It looks healthy, every caller that parses the body gets a document it cannot read, and the audit that was
trying to read the room could not tell "no such route" from "the site is up".

Classes per host, per path:
  DATA              404/410 with a non-HTML body - the contract holds
  SHELL-AT-200      the missing path answered 200 with the site's own HTML page - a miss shaped like a hit
  HTML-404          honest status, but a page where a program asked for JSON
  AUTH-BEFORE-ROUTE a 401/403 that names itself; the route table sits behind an auth wall
  UNREAD            the probe could not complete
Plus, once per host: NO-IDENTITY when the site carries no identity document at all.

Host verdict: FALLBACK-SWALLOWED when any path answered 200 with the shell (a red), else HTML-404 when any
answered a page under a 404 (named, not red), else CONTRACT-HELD. COULD-NOT-MEASURE when nothing could be read.

The rule this measures is written in docs/RULE-a-blank-is-not-an-answer.md, "The third case: a catch-all is not
a route". The per-deployment gate is tools/release/assert-not-found-contract.mjs; this is the fleet sweep.

usage: catchall-audit.py [--json] [--self-test]
exit:  0 measured (whatever the verdicts), 1 --self-test found the classifier wrong, 3 nothing could be measured
"""
import json
import ssl
import sys
import urllib.error
import urllib.request

HOSTS = [
    "https://datum-dl.pages.dev",
    "https://aethon-dl.aethongroup.workers.dev",
    "https://datum-dl.aethongroup.workers.dev",
    "https://alhayat-room.aethongroup.workers.dev",
    "https://almahdy-store.pages.dev",
    "https://almahdy-store-gate.pages.dev",
    "https://lucid-aethon.pages.dev",
    "https://prism-axd.pages.dev",
    "https://cortex-datum.pages.dev",
    "https://aethon-eon.pages.dev",
    "https://aethonforge.pages.dev",
    "https://ident-web.pages.dev",
    "https://datum-tv.pages.dev",
    "https://datum-hub-4o8.pages.dev",
    "https://datumhq.pages.dev",
    # Added so the audit covers the fleet rather than the hosts someone happened to list: every other site
    # the two behind-sites files name, so a host missing here is a site nobody asks this question of.
    "https://nur-bpc.pages.dev",
    "https://alhayat-789.pages.dev",
    "https://sentrix.aethongroup.workers.dev",
    "https://orion-2t5.pages.dev",
    "https://maktab-library.pages.dev",
    # The room's handout page. Added 2026-12-28 after it answered /nope.json with 200 and its own page: the
    # sweep is only a fleet sweep if the hosts it names are every host, and this one was in nobody's list.
    "https://alroom.pages.dev",
]
PATHS = ["/nope-xyz.js", "/api/nope", "/nope.json", "/missing/app.js"]
IDENTITY = ["/version.json", "/version/web.json", "/build.json"]

ctx = ssl.create_default_context()


def get(url, timeout=20):
    req = urllib.request.Request(url, headers={"user-agent": "catchall-audit", "cache-control": "no-cache"})
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as r:
            body = r.read(4000)
            return r.status, r.headers.get("content-type", ""), body
    except urllib.error.HTTPError as e:
        try:
            body = e.read(4000)
        except Exception:
            body = b""
        return e.code, e.headers.get("content-type", "") if e.headers else "", body
    except Exception as e:
        return None, type(e).__name__, b""


def looks_like_shell(body, ctype):
    if "html" in (ctype or "").lower():
        return True
    head = body[:400].lower()
    return b"<!doctype html" in head or b"<html" in head


def classify_path(st, ct, body):
    if st is None:
        return "UNREAD"
    shell = looks_like_shell(body, ct)
    if st == 200 and shell:
        # The serious one: a miss shaped like a hit. Any caller that checks the status, or parses what it
        # got, reads success and receives the site's own page.
        return "SHELL-AT-200"
    if st == 200:
        return "UNEXPECTED-200"
    if st in (404, 410):
        # Status is honest - nothing reads this as a hit - but a program that asked for JSON got a web
        # page. Named, not treated as a red.
        return "HTML-404" if shell else "DATA"
    if st in (401, 403):
        return "AUTH-BEFORE-ROUTE"
    return "OTHER"


def verdict_of(per_path):
    classes = [v[0] for v in per_path.values()]
    if "SHELL-AT-200" in classes:
        return "FALLBACK-SWALLOWED"
    if "HTML-404" in classes:
        return "HTML-404"
    if classes and all(c == "UNREAD" for c in classes):
        return "COULD-NOT-MEASURE"
    return "CONTRACT-HELD"


def audit_host(host, paths=None):
    paths = paths or PATHS
    ident, ident_found = "NO-IDENTITY", ""
    probes = list(IDENTITY)
    # A worker host carries no site-wide identity document by design: its identity is per product and
    # platform, at /version/<product>/<os> or /version/web.json. Asking it for /version.json and calling the
    # answer a gap would report the router's shape as a missing identity, which is the same mistake as
    # reading a 404 as a decision.
    if ".workers.dev" in host:
        probes = ["/version/web.json", "/version/eon/android", "/version/alhayat-room/android",
                  "/version/almahdy/android"]
    for p in probes:
        st, ct, body = get(host + p)
        if st == 200 and body.strip().startswith(b"{"):
            ident, ident_found = "IDENTITY", p
            break
    per_path = {}
    for p in paths:
        st, ct, body = get(host + p)
        per_path[p] = (classify_path(st, ct, body), st, ct)
    counts = {}
    for v in per_path.values():
        counts[v[0]] = counts.get(v[0], 0) + 1
    return {"host": host, "verdict": verdict_of(per_path), "identity": ident, "identity_at": ident_found,
            "swallowed": counts.get("SHELL-AT-200", 0), "html404": counts.get("HTML-404", 0),
            "of": len(paths), "counts": counts, "paths": per_path}


def self_test():
    """The classifier has to grade two hosts differently, or the sweep is a script nobody can prove.

    Two local hosts: one answers every path with the shell at 200, one answers every path with a JSON 404.
    The same code must call the first FALLBACK-SWALLOWED and the second CONTRACT-HELD.
    """
    import http.server
    import threading

    def serve(kind):
        class H(http.server.BaseHTTPRequestHandler):
            def do_GET(self):
                if kind == "shell":
                    body = b"<!doctype html><html><body>the shell</body></html>"
                    self.send_response(200)
                    self.send_header("content-type", "text/html; charset=utf-8")
                else:
                    body = json.dumps({"error": "not found", "path": self.path}).encode()
                    self.send_response(404)
                    self.send_header("content-type", "application/json; charset=utf-8")
                self.send_header("content-length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, *a):
                pass

        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        return srv

    shell = serve("shell")
    data = serve("data")
    cases = [
        ("a host that answers the shell at 200 is a red",
         "http://127.0.0.1:%d" % shell.server_port, "FALLBACK-SWALLOWED"),
        ("a host that answers a JSON 404 holds the contract",
         "http://127.0.0.1:%d" % data.server_port, "CONTRACT-HELD"),
    ]
    fails = 0
    for name, host, want in cases:
        row = audit_host(host, paths=["/nope.json", "/missing/app.js"])
        got = row["verdict"]
        ok = got == want
        fails += 0 if ok else 1
        print("%s %s: want %s, got %s" % ("PASS" if ok else "FAIL", name, want, got))
    shell.shutdown()
    data.shutdown()
    print("%d/%d self-test case(s) passed" % (len(cases) - fails, len(cases)))
    return 1 if fails else 0


def main():
    if "--self-test" in sys.argv:
        return self_test()
    rows = [audit_host(h) for h in HOSTS]
    if "--json" in sys.argv:
        print(json.dumps(rows, indent=2))
        return 0
    sw = [r for r in rows if r["verdict"] == "FALLBACK-SWALLOWED"]
    h4 = [r for r in rows if r["verdict"] == "HTML-404"]
    ni = [r for r in rows if r["identity"] == "NO-IDENTITY"]
    un = [r for r in rows if r["verdict"] == "COULD-NOT-MEASURE"]
    for r in rows:
        print("%-46s %-20s %-12s %d shell@200, %d html-404 of %d" % (
            r["host"].replace("https://", ""), r["verdict"], r["identity"], r["swallowed"], r["html404"], r["of"]))
    print()
    print("FALLBACK-SWALLOWED %d of %d host(s) - a missing path answered 200 with the site's own page"
          % (len(sw), len(rows)))
    for r in sw:
        print("  " + r["host"].replace("https://", ""))
    print("HTML-404 %d of %d host(s) - honest status, a page where JSON was asked" % (len(h4), len(rows)))
    for r in h4:
        print("  " + r["host"].replace("https://", ""))
    print("NO-IDENTITY %d of %d host(s)" % (len(ni), len(rows)))
    for r in ni:
        print("  " + r["host"].replace("https://", ""))
    if un:
        print("COULD-NOT-MEASURE %d host(s): %s" % (len(un), ", ".join(r["host"] for r in un)))
    return 0 if len(un) < len(rows) else 3


if __name__ == "__main__":
    sys.exit(main())

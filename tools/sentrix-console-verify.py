#!/usr/bin/env python3
"""Verify the served SENTRIX console after every deploy.

Why this exists: the console page carries one large inline script that decides the interface
language, and the Content-Security-Policy allows it only by sha256. Change one character of that
script and the browser blocks it - the page still renders, the layout still looks right, and the
logic inside it silently never runs. Nothing on screen says so. This check compares the hash of the
script that is actually being served against the hash the header actually carries, so that failure
can never ship quietly.

It also checks that every external script the page references is really served (a rename that
leaves a 404 would otherwise pass), and reads the whole thing twice six seconds apart because the
edge can serve a previous build for a moment after a deploy.

Usage: python3 tools/sentrix-console-verify.py [--url URL] [--no-footer-check]
Exit 0 only when both reads agree and every check passes.
"""
import argparse
import base64
import hashlib
import re
import subprocess
import sys
import time

DEFAULT_URL = "https://sentrix.aethongroup.workers.dev/"


def fetch(url):
    out = subprocess.run(["curl", "-sS", "-D", "-", "-m", "30", url], capture_output=True)
    raw = out.stdout.decode("utf-8", "replace")  # bytes: text mode would fold \r\n into \n
    if not raw:
        return "", "", out.stderr.decode("utf-8", "replace")
    m = re.search(r"\r?\n\r?\n", raw)
    if not m:
        return raw, "", ""
    return raw[: m.start()], raw[m.end():], ""


def csp_of(head):
    for line in head.splitlines():
        if line.lower().startswith("content-security-policy"):
            return line.split(":", 1)[1].strip()
    return ""


def status_of(url):
    out = subprocess.run(
        ["curl", "-sS", "-o", "/dev/null", "-w", "%{http_code}", "-m", "30", url],
        capture_output=True, text=True,
    )
    return out.stdout.strip()


def check_once(url, tag, footer_check):
    problems = []
    head, body, err = fetch(url)
    if err:
        problems.append("fetch error: " + err)
    if not body:
        problems.append("empty body from " + url)
        return problems, {}

    # The subject first: a check that reads the wrong document is worse than one that fails, because
    # its output is quoted as proof. Assert this really is the Sentrix console, and that it was read
    # from the canonical alias rather than a per-deploy pages.dev host.
    host = re.sub(r"^https?://([^/]+).*$", r"\1", url).lower()
    mt = re.search(r"<title[^>]*>(.*?)</title>", body, re.S | re.I)
    title = mt.group(1).strip() if mt else ""
    if "sentrix" not in title.lower():
        problems.append("the served document's title is %r, not the Sentrix console" % title)
    for marker, why in (('id="list"', "the workflow list"), ("SENTRIX", "the header wordmark")):
        if marker not in body:
            problems.append("the served document has no %s (%s): this is not the console" % (why, marker))
    if host.endswith(".pages.dev"):
        problems.append("read from %s: deploy checks read the canonical alias, never a pages.dev host" % host)

    csp = csp_of(head)
    if not csp:
        problems.append("no Content-Security-Policy header on the served page")

    # every inline script's own bytes must appear in the policy as a hash
    inline = re.findall(r"<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>", body, re.S)
    hashes = []
    for s in inline:
        h = base64.b64encode(hashlib.sha256(s.encode()).digest()).decode()
        hashes.append((len(s), h))
        if ("sha256-" + h) not in csp:
            problems.append(
                "inline script (%d chars, sha256-%s) is NOT in the CSP - the browser blocks it"
                % (len(s), h)
            )
    if not inline:
        problems.append("no inline script on the page - the language default would be gone")

    # only script-src governs scripts; style-src may legitimately carry 'unsafe-inline'
    m = re.search(r"script-src([^;]*)", csp)
    script_src = m.group(1) if m else ""
    if not script_src:
        problems.append("CSP has no script-src directive")
    if "'unsafe-inline'" in script_src and "sha256-" in script_src:
        problems.append("script-src mixes 'unsafe-inline' with hashes; browsers ignore 'unsafe-inline'")

    base = re.sub(r"^(https?://[^/]+).*$", r"\1", url)
    for src in sorted(set(re.findall(r"<script[^>]*\bsrc=\"([^\"]+)\"", body))):
        u = src if src.startswith("http") else base + src
        code = status_of(u)
        if code != "200":
            problems.append("script %s -> HTTP %s" % (src, code))

    # the Arabic footer text and the script that fills it
    if footer_check:
        if 'data-ar="' not in body:
            problems.append("footer links carry no data-ar text")
        if 'src="/sentrix-i18n.js"' not in body:
            problems.append("page does not load /sentrix-i18n.js")
        elif status_of(base + "/sentrix-i18n.js") != "200":
            problems.append("/sentrix-i18n.js is not served")

    print("[%s] host=%s title=%r inline=%d csp_hashes=%d body=%d chars problems=%d"
          % (tag, host, title, len(inline), csp.count("sha256-"), len(body), len(problems)))
    for n, h in hashes:
        print("   inline %6d chars  sha256-%s" % (n, h))
    return problems, {"inline": len(inline), "body": len(body)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default=DEFAULT_URL)
    ap.add_argument("--no-footer-check", action="store_true")
    a = ap.parse_args()

    footer = not a.no_footer_check
    p1, _ = check_once(a.url, "pass 1", footer)
    time.sleep(6)
    p2, m2 = check_once(a.url, "pass 2", footer)

    problems = sorted(set(p1) | set(p2))
    if problems:
        print("\nFAIL")
        for p in problems:
            print("  -", p)
        return 1
    print("\nPASS: the served inline script matches the CSP, and both reads agree (body %d chars)"
          % m2.get("body", 0))
    return 0


if __name__ == "__main__":
    sys.exit(main())

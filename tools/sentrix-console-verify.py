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


def analyse(url, head, body, footer_check, probe_scripts=True):
    """Everything the check decides, from a head and a body it is handed.

    Split out of check_once so --self-test drives THIS function and not a copy of its rules: on 2026-12-12 a
    self-test that called an inner helper would have stayed green while the real path called a variable that
    no longer existed. A fixture for a function is not a fixture for the path the run takes.
    """
    problems = []

    # The subject first: a check that reads the wrong document is worse than one that fails, because
    # its output is quoted as proof. Assert this really is the Sentrix console, and that it was read
    # from the canonical alias rather than a per-deploy pages.dev host.
    host = re.sub(r"^https?://([^/]+).*$", r"\1", url).lower()
    mt = re.search(r"<title[^>]*>(.*?)</title>", body, re.S | re.I)
    title = mt.group(1).strip() if mt else ""
    # The product was renamed Sentrix -> IDENT on 2026-12-07 and the console's own title and wordmark say
    # IDENT. Requiring the retired name here is how this check stayed red for a day on a correct page; both
    # names are accepted so the rename cannot turn the identity check into a false alarm either way.
    if not any(n in title.lower() for n in ("ident", "sentrix")):
        problems.append("the served document's title is %r, which is neither the IDENT nor the Sentrix console" % title)
    wordmark = "IDENT" if "IDENT" in body else ("SENTRIX" if "SENTRIX" in body else "")
    if not wordmark:
        problems.append("the served document carries no IDENT or SENTRIX wordmark: this is not the console")
    for marker, why in (('id="list"', "the workflow list"),):
        if marker not in body:
            problems.append("the served document has no %s (%s): this is not the console" % (why, marker))
    if host.endswith(".pages.dev"):
        problems.append("read from %s: deploy checks read the canonical alias, never a pages.dev host" % host)

    csp = csp_of(head)
    if not csp:
        problems.append("no Content-Security-Policy header on the served page")

    # Every inline script the browser EXECUTES must appear in the policy as a hash. A <script> element whose
    # type is not a JavaScript MIME type is a data block, not a script: type="application/json" is read with
    # textContent and never runs, so script-src does not apply to it and demanding a hash for it is a false
    # alarm. This check reported exactly that on 2026-12-12: the page carries <script type="application/json"
    # id="sx-packs"> with the language packs, the policy (correctly) does not hash it, and the check called it
    # blocked. The subject is what the browser runs, so the type decides.
    EXECUTABLE_TYPES = {"", "text/javascript", "application/javascript", "application/ecmascript",
                        "text/ecmascript", "module", "text/jscript", "text/livescript"}
    inline = []
    data_blocks = 0
    for m in re.finditer(r"<script([^>]*)>(.*?)</script>", body, re.S):
        attrs, content = m.group(1), m.group(2)
        if re.search(r"\bsrc\s*=", attrs):
            continue
        tm = re.search(r"\btype\s*=\s*[\"']([^\"']*)[\"']", attrs, re.I)
        stype = (tm.group(1).strip().lower() if tm else "")
        if stype not in EXECUTABLE_TYPES:
            data_blocks += 1
            continue
        inline.append(content)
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
        problems.append("no executable inline script on the page - the language default would be gone")

    # only script-src governs scripts; style-src may legitimately carry 'unsafe-inline'
    m = re.search(r"script-src([^;]*)", csp)
    script_src = m.group(1) if m else ""
    if not script_src:
        problems.append("CSP has no script-src directive")
    if "'unsafe-inline'" in script_src and "sha256-" in script_src:
        problems.append("script-src mixes 'unsafe-inline' with hashes; browsers ignore 'unsafe-inline'")

    base = re.sub(r"^(https?://[^/]+).*$", r"\1", url)
    for src in sorted(set(re.findall(r"<script[^>]*\bsrc=\"([^\"]+)\"", body))):
        if not probe_scripts:
            continue
        u = src if src.startswith("http") else base + src
        code = status_of(u)
        if code != "200":
            problems.append("script %s -> HTTP %s" % (src, code))

    # The Arabic surface, by what is on the page rather than by the mechanism that used to carry it. The page
    # no longer loads /sentrix-i18n.js and its footer no longer carries data-ar attributes; it inlines the
    # language data instead. Asserting the old mechanism is how a correct page stayed red, so this asks the
    # question that matters: is Arabic still there, and are the language packs still on the page.
    if footer_check:
        arabic = len(re.findall(r"[\u0600-\u06FF]", body))
        if arabic < 500:
            problems.append("the served page carries %d Arabic characters, so the Arabic surface is gone" % arabic)
        packs = re.search(r'<script[^>]*type="application/json"[^>]*id="sx-packs"[^>]*>(.*?)</script>', body, re.S)
        if not packs:
            problems.append("the page carries no sx-packs language block")
        else:
            try:
                import json as _json
                n = len(_json.loads(packs.group(1)))
                if n < 1:
                    problems.append("the sx-packs language block is empty")
            except Exception as e:
                problems.append("the sx-packs block is not JSON: %s" % e)

    return problems, {"inline": len(inline), "body": len(body), "data_blocks": data_blocks,
                      "title": title, "host": host, "hashes": hashes, "csp_hashes": csp.count("sha256-")}


def check_once(url, tag, footer_check):
    head, body, err = fetch(url)
    problems = []
    if err:
        problems.append("fetch error: " + err)
    if not body:
        problems.append("empty body from " + url)
        return problems, {}
    problems, metrics = analyse(url, head, body, footer_check)
    print("[%s] host=%s title=%r executable_inline=%d data_blocks=%d csp_hashes=%d body=%d chars problems=%d"
          % (tag, metrics.get("host", ""), metrics.get("title", ""), metrics.get("inline", 0),
             metrics.get("data_blocks", 0), metrics.get("csp_hashes", 0), metrics.get("body", 0), len(problems)))
    for n, h in metrics.get("hashes", []):
        print("   inline %6d chars  sha256-%s" % (n, h))
    return problems, metrics



def self_test():
    """The cases that matter, run through analyse() - the same entry point the live check uses."""
    import base64 as b64
    import hashlib as hl

    def page(scripts, title="IDENT console", arabic=True, wordmark="IDENT"):
        body = "<html><head><title>%s</title></head><body>" % title
        body += '<div id="list"></div><span>%s</span>' % wordmark
        for attrs, content in scripts:
            body += "<script%s>%s</script>" % (attrs, content)
        if arabic:
            body += "<p>%s</p>" % ("\u0627\u0644\u0639\u0631\u0628\u064a\u0629 " * 120)
        body += '<script type="application/json" id="sx-packs">{"ar":{},"en":{}}</script>'
        body += "</body></html>"
        return body

    def csp_for(scripts):
        parts = []
        for attrs, content in scripts:
            h = b64.b64encode(hl.sha256(content.encode()).digest()).decode()
            parts.append("'sha256-%s'" % h)
        return "default-src 'self'; script-src 'self' " + " ".join(parts)

    cases = []
    js = ("", "var a=1;")
    ok_body = page([js])
    cases.append(("an executable inline script whose hash the policy carries", ok_body, csp_for([js]), 0))
    bad_body = page([("", "var a=2;")])
    cases.append(("an executable inline script the policy does not hash", bad_body, csp_for([js]), 1))
    # the false alarm of 2026-12-12: a JSON data block needs no hash
    cases.append(("a type=application/json data block with no hash", page([js]), csp_for([js]), 0))
    cases.append(("a page with no Arabic", page([js], arabic=False), csp_for([js]), 1))
    cases.append(("a page that is not the console", page([js], title="something else", wordmark=""), csp_for([js]), 1))

    passed = 0
    for label, body, csp, want in cases:
        head = "HTTP/1.1 200 OK\r\nContent-Security-Policy: %s\r\n\r\n" % csp
        problems, _ = analyse("https://sentrix.aethongroup.workers.dev/", head, body, True, probe_scripts=False)
        got = len(problems)
        good = (got > 0) == (want > 0)
        if good:
            passed += 1
        print("%s %s (problems %d)" % ("PASS" if good else "FAIL", label, got))
        if not good:
            for p in problems:
                print("   -", p)
    print("console-verify self-test: %d/%d" % (passed, len(cases)))
    return 0 if passed == len(cases) else 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default=DEFAULT_URL)
    ap.add_argument("--no-footer-check", action="store_true")
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args()

    if a.self_test:
        return self_test()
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

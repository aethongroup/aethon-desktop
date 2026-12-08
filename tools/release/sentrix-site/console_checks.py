"""Which inline scripts a page ships, and which of them the page's own CSP blocks.

This lives in its own module with a test next to it because the console gate got this wrong once in a way
that mattered: it hashed every <script> body, including <script type="application/json" id="sx-packs">,
which is a block of translation data and is never executed. script-src does not apply to a data block, so
the gate reported a CSP defect on the live console that did not exist and the fix was nearly made.
"""
import base64
import hashlib
import re

EXECUTABLE_TYPES = ("", "text/javascript", "application/javascript", "module")


def inline_scripts(page):
    """Every inline <script> on the page as (tag, body, executable). Scripts with a src are not inline."""
    out = []
    for m in re.finditer(r'(<script(?![^>]*\bsrc\s*=)[^>]*>)(.*?)</script>', page, re.S | re.I):
        tag, body = m.group(1), m.group(2)
        if not body.strip():
            continue
        t = re.search(r'\btype\s*=\s*["\']([^"\']*)["\']', tag)
        kind = (t.group(1) if t else "").strip().lower()
        out.append((tag, body, kind in EXECUTABLE_TYPES))
    return out


def sha256_b64(text):
    return base64.b64encode(hashlib.sha256(text.encode()).digest()).decode()


def directive(csp_header, name):
    """One directive's tokens from a Content-Security-Policy header value, or [] if it is not there."""
    for part in (csp_header or "").split(";"):
        tokens = part.split()
        if tokens and tokens[0].lower() == name:
            return tokens[1:]
    return []


def script_src(csp_header):
    """The tokens that govern scripts: script-src, else default-src, else nothing."""
    return directive(csp_header, "script-src") or directive(csp_header, "default-src")


def blocked_inline(page, csp_header):
    """Hashes of executable inline scripts the policy does not allow. Data blocks are never blocked.

    No Content-Security-Policy header at all means nothing is enforced, so nothing is blocked: /get sends no
    policy, and treating that as "no script is allowed" made the gate roll back a correct deploy.
    """
    if not (csp_header or "").strip():
        return []
    tokens = script_src(csp_header)
    # A policy that says nothing about scripts - /get sends only frame-ancestors - does not restrict them.
    if not tokens or "'unsafe-inline'" in tokens:
        return []
    blocked = []
    for _tag, body, executable in inline_scripts(page):
        if not executable:
            continue
        digest = sha256_b64(body)
        if ("'sha256-%s'" % digest) not in tokens:
            blocked.append(digest)
    return blocked

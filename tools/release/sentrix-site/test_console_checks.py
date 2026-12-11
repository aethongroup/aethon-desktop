#!/usr/bin/env python3
"""The console gate's own test: a page carrying the three kinds of script must be classified correctly.

Run it with python3, no dependencies. It is also a step in the console workflow, before anything is
deployed, so a change to the classifier has to pass here before it can judge a real page.
"""
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
import sys

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from console_checks import blocked_inline, inline_scripts, sha256_b64  # noqa: E402

ALLOWED = "console.log('allowed')\n"
DISALLOWED = "console.log('nobody allowed this')\n"
DATA = '{"de":{"hello":"hallo"},"ar":{"hello":"مرحبا"}}'
TEMPLATE = "<div>{{ x }}</div>"


def page_with(extra=""):
    return (
        "<!doctype html><html><head><title>t</title></head><body>"
        '<script type="application/json" id="sx-packs">%s</script>'
        '<script type="text/template" id="tpl">%s</script>'
        '<script>%s</script>'
        '<script>%s</script>'
        '<script src="/sentrix-i18n.js"></script>'
        "%s</body></html>" % (DATA, TEMPLATE, ALLOWED, DISALLOWED, extra)
    )


def csp(tokens):
    return "default-src 'self'; script-src %s; style-src 'unsafe-inline'" % " ".join(tokens)


def main():
    failures = 0

    def check(name, got, want):
        nonlocal failures
        ok = got == want
        print("  %s %s" % ("PASS" if ok else "FAIL", name))
        if not ok:
            print("       got:  %r\n       want: %r" % (got, want))
            failures += 1

    page = page_with()

    # 1. The JSON data block and the template are not scripts and must not appear at all.
    scripts = inline_scripts(page)
    check("three inline bodies are scripts (the two data blocks are not)",
          [sha256_b64(b) for _t, b, _e in scripts if _e],
          [sha256_b64(ALLOWED), sha256_b64(DISALLOWED)])

    # 2. With only the allowed hash in the policy, exactly the disallowed one is reported.
    check("the disallowed script is the only one blocked",
          blocked_inline(page, csp(["'self'", "'sha256-%s'" % sha256_b64(ALLOWED)])),
          [sha256_b64(DISALLOWED)])

    # 3. Allow both: nothing blocked. The data block was never a candidate either way.
    check("allowing both executable scripts leaves nothing blocked",
          blocked_inline(page, csp(["'self'", "'sha256-%s'" % sha256_b64(ALLOWED),
                                    "'sha256-%s'" % sha256_b64(DISALLOWED)])),
          [])

    # 4. The data block alone, unhashed, is still not a blocked script - this is the 2026-12-08 defect.
    only_data = '<script type="application/json" id="sx-packs">%s</script>' % DATA
    check("a JSON data block is never blocked, hashed or not",
          blocked_inline(only_data, csp(["'self'"])), [])

    # 5. No script-src at all means nothing is allowed by hash.
    check("without script-src the executable script counts as blocked",
          blocked_inline('<script>%s</script>' % ALLOWED, "default-src 'self'"),
          [sha256_b64(ALLOWED)])

    # 6. No policy header at all enforces nothing, so nothing is blocked - /get sends no CSP.
    check("no policy header blocks nothing", blocked_inline(page, ""), [])
    check("no policy header (None) blocks nothing", blocked_inline(page, None), [])

    # 7. A policy with only default-src falls back to it for scripts, which blocks them.
    check("a policy with only default-src blocks the inline scripts",
          blocked_inline(page, "default-src 'self'"), [sha256_b64(ALLOWED), sha256_b64(DISALLOWED)])

    # 8. /get sends frame-ancestors only. It says nothing about scripts, so nothing is blocked - this is the
    #    2026-12-08 second defect, which rolled back a deploy for editing the page's own script.
    check("a frame-ancestors-only policy blocks nothing",
          blocked_inline(page, "frame-ancestors https://orion-2t5.pages.dev https://*.orion-2t5.pages.dev"), [])

    # 9. 'unsafe-inline' allows the inline scripts it names nothing about.
    check("script-src 'unsafe-inline' blocks nothing",
          blocked_inline(page, "script-src 'unsafe-inline' 'self'"), [])

    print("%d check(s) failed" % failures if failures else "all console-check tests passed")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())

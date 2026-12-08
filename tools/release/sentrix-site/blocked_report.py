#!/usr/bin/env python3
"""List the inline scripts each page's own CSP blocks, one `label hash` line per script.

usage: blocked_report.py get:page.html:page.head console:console.html:console.head
Prints nothing for a page that sends no Content-Security-Policy, because nothing is enforced there.
"""
import sys

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from console_checks import blocked_inline  # noqa: E402


def main():
    for spec in sys.argv[1:]:
        label, html_path, head_path = spec.split(":", 2)
        page = open(html_path, encoding="utf-8", errors="replace").read()
        head = open(head_path, encoding="utf-8", errors="replace").read()
        csp = [l.split(":", 1)[1].strip() for l in head.split("\n")
               if l.lower().startswith("content-security-policy")]
        blocked = blocked_inline(page, csp[0] if csp else "")
        print("# %s: %d blocked inline script(s)%s" % (label, len(blocked), "" if csp else " (no policy sent)"))
        for h in blocked:
            print("%s %s" % (label, h))
    return 0


if __name__ == "__main__":
    sys.exit(main())

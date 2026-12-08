#!/usr/bin/env python3
"""Patch the live `sentrix` Worker so the install page stops handing out an old Android build.

Why this is a text patch and not a source edit: the Worker's source project is not in any repository
(see sentrix-engine/deployed/PROVENANCE.md). The repo holds a committed copy of the deployed script, but
the live script may have moved on since, and deploying the repo copy could roll the console back. So the
patch is applied to the LIVE script, and every anchor must be found exactly once or nothing is deployed.

The defect: the console's /dl route and its /dl/versions read GitHub releases through a table that asks
only for `sentrix-android-v`. IDENT's Android builds are published as `ident-android-v`, so the page and
its version labels both resolved to the last Sentrix Android build (2.2.15) while the router served 2.2.19.

usage: patch-site-worker.py <live script> <patched output>
exit: 0 patched, 2 an anchor was missing (nothing is written), 3 an anchor appeared more than once
"""
import sys

# (description, anchor, replacement) - each must appear exactly once in the live script.
PATCHES = [
    (
        "the Android release family: IDENT publishes ident-android-v, not sentrix-android-v",
        'android: slim(await byPrefix("sentrix-android-v"))',
        'android: slim(await byPrefix("ident-android-v")) || slim(await byPrefix("sentrix-android-v"))',
    ),
    (
        "the Android button points at the router, so the page cannot drift from the release",
        '<a class="b" href="/dl/android" data-t>Download for Android</a>',
        '<a class="b" href="https://aethon-dl.aethongroup.workers.dev/latest/sentrix/android" data-t>Download for Android</a>',
    ),
    (
        "the version label follows the button it belongs to",
        """add('a[href="/dl/android"]',v.android)""",
        """add('a[href="https://aethon-dl.aethongroup.workers.dev/latest/sentrix/android"]',v.android)""",
    ),
    (
        "desktop asset names: IDENT publishes IDENT-Setup.exe and IDENT-Linux-*, the old names stay matched",
        'windows: /^Sentrix-Setup.*\\.exe$/i, linux: /^Sentrix-Linux.*\\.AppImage$/i',
        'windows: /^(?:IDENT|Sentrix)-Setup.*\\.exe$/i, linux: /^(?:IDENT|Sentrix)-Linux.*\\.AppImage$/i',
    ),
]


def main() -> int:
    src, dst = sys.argv[1], sys.argv[2]
    text = open(src, encoding="utf-8").read()
    for what, anchor, repl in PATCHES:
        n = text.count(anchor)
        if n == 0:
            print("FAIL: anchor not found, nothing written: %s" % what)
            print("  looked for: %s" % anchor)
            return 2
        if n > 1:
            print("FAIL: anchor appears %d times, nothing written: %s" % (n, what))
            return 3
        text = text.replace(anchor, repl)
        print("patched: %s" % what)
    open(dst, "w", encoding="utf-8").write(text)
    print("wrote %s (%d bytes)" % (dst, len(text.encode())))
    return 0


if __name__ == "__main__":
    sys.exit(main())

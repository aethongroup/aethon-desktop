#!/usr/bin/env python3
"""The page the package carries must be able to clear the status bar on a WebView that reports no inset.

env(safe-area-inset-top) is the display cutout, not the status bar: on a phone without a notch it is 0, and
a page that pads by env() alone puts its top row under the bar. The fix in this product is two halves and
they live in different files: app.js defines window.__setInsets, which MainActivity calls on every layout
change and again when the page finishes loading, and styles.css takes max(env(...), --native-sa-*).

The package carries ONE composed page (bundle-page.py), and the committed copy of it under
app/src/main/assets/app.html is a snapshot. Measured 2026-12-22: that snapshot carries no __setInsets and no
--native-sa-* at all, so a build path that ships it as-is ships a page whose top row sits under the status
bar, and nothing in the build would have said so. This is that check.

usage: page-insets.py --page <app.html> [--self-test]
exit: 0 the page can take the numbers, 1 it cannot (naming what is missing), 3 could not look
"""
import argparse, re, sys

HANDLER = re.compile(r'window\.__setInsets\s*=')
CSSVAR = re.compile(r'--native-sa-t')
MAXED = re.compile(r'max\(\s*var\(--env-sa-t|max\(\s*env\(safe-area-inset-top')

def judge(html):
    """Return (ok, missing) - what the page does not have, in the words a person can act on."""
    missing = []
    if not HANDLER.search(html):
        missing.append('no window.__setInsets (the shell pushes the real insets into it and nothing would answer)')
    if not CSSVAR.search(html):
        missing.append('no --native-sa-t (the page never reads the number the shell pushes)')
    if not MAXED.search(html):
        missing.append('no max(env(safe-area-inset-top), the pushed number) (the page would pad by env() alone)')
    return (not missing), missing

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--page')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        cases = [
            ('a page that takes the numbers', 'window.__setInsets=function(t,r,b,l){}; --native-sa-t:1px; --sa-t:max(var(--env-sa-t, env(safe-area-inset-top,0px)), var(--native-sa-t,0px))', True, None),
            ('the snapshot that was committed', '<style>:root{padding-top:env(safe-area-inset-top)}</style>', False, 'no window.__setInsets'),
            ('a page with the handler and no consumer', 'window.__setInsets=function(){}; padding:env(safe-area-inset-top)', False, 'no --native-sa-t'),
            ('a page that reads the number but never maxes it', 'window.__setInsets=function(){}; --native-sa-t:1px; padding-top:var(--native-sa-t)', False, 'no max(env(safe-area-inset-top)'),
        ]
        bad = 0
        for name, html, want_ok, want_word in cases:
            ok, missing = judge(html)
            if ok != want_ok or (want_word and not any(want_word in m for m in missing)):
                print('FAIL self-test: %s -> ok=%s missing=%s' % (name, ok, missing))
                bad += 1
            else:
                print('PASS self-test: %s -> %s' % (name, 'accepts' if ok else 'refuses: ' + missing[0]))
        print('SELF-TEST PASSED: %d cases' % len(cases) if not bad else 'SELF-TEST FAILED: %d case(s)' % bad)
        return 1 if bad else 0
    if not a.page:
        print('usage: page-insets.py --page <app.html> [--self-test]', file=sys.stderr)
        return 3
    try:
        html = open(a.page, encoding='utf-8', errors='replace').read()
    except OSError as e:
        print('COULD-NOT-RUN: %s could not be read (%s), so whether it can clear the status bar was not measured' % (a.page, e))
        return 3
    if not html.strip():
        print('COULD-NOT-RUN: %s is empty, so whether it can clear the status bar was not measured' % a.page)
        return 3
    ok, missing = judge(html)
    if not ok:
        print('FAIL: %s cannot clear the status bar on a WebView that reports no inset - it has %s. Compose the page with bundle-page.py from alhayat-room/app (where app.js defines window.__setInsets and styles.css takes the max); a committed snapshot of the composed page is not a page this build may ship.' % (a.page, '; '.join(missing)))
        return 1
    print('ok %s: it takes the shell\'s numbers and maxes them with env()' % a.page)
    return 0

if __name__ == '__main__':
    sys.exit(main())

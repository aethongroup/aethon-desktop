#!/usr/bin/env python3
"""Is the page the host serves the page this repository carries?

WHY THIS EXISTS. On 2027-01-02 https://alhayat-789.pages.dev/ served alhayat-web-2.7.15 while
aethongroup/bench-alhayat main carried alhayat-web-2.7.14, and no commit, branch, tag, stash or other remote
in that repository contained 2.7.15. The repository's own gate (tools/gate-site.sh -> check-pointer-page.mjs)
did not refuse it, and could not: it compares the tree's page with the tree's pointer, so it can only catch a
deploy whose page and pointer disagree. A deploy from a tree that is not in the repository has no page to
disagree with, and nothing compared the host with the repository at all. That is the same seam as 2026-12-14,
and the same seam as the update pointer this morning: the thing a person receives is not the thing the
repository says it is.

usage: check-served-page-matches-tree.py --site https://host --tree DIR [--file index.html]
exit 0  the host serves the page the tree carries
exit 1  they differ, naming both stamps and both digests
exit 3  a side could not be read, so nothing was compared
"""
import argparse
import hashlib
import re
import sys
import urllib.request

UA = 'served-page-check/1.0 (+aethongroup release gate)'
STAMP = re.compile(r'<meta name="build" content="([^"]*)"')


def stamp_of(html):
    m = STAMP.search(html)
    return m.group(1) if m else ''


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--site', required=True)
    ap.add_argument('--tree', required=True)
    ap.add_argument('--file', default='index.html')
    a = ap.parse_args()
    local_path = a.tree.rstrip('/') + '/' + a.file
    try:
        local = open(local_path, 'rb').read()
    except OSError as exc:
        print('COULD-NOT-RUN: %s could not be read (%s), so there is nothing to compare the host with' % (local_path, exc))
        return 3
    try:
        req = urllib.request.Request(a.site.rstrip('/') + '/', headers={'User-Agent': UA})
        with urllib.request.urlopen(req, timeout=25) as r:
            served = r.read()
    except Exception as exc:
        print('COULD-NOT-RUN: %s could not be read (%s), so whether it serves this page was not measured'
              % (a.site, exc))
        return 3
    ls, ss = stamp_of(local.decode('utf-8', 'replace')), stamp_of(served.decode('utf-8', 'replace'))
    ld, sd = hashlib.sha256(local).hexdigest()[:16], hashlib.sha256(served).hexdigest()[:16]
    if local == served:
        print('PASS: %s serves the page this tree carries (%s, sha256 %s)' % (a.site, ls or 'no stamp', ld))
        return 0
    if ls and ss and ls != ss:
        print('FAIL: the host serves %s (sha256 %s) and this tree carries %s (sha256 %s) - the live page came from'
              ' a tree this repository does not carry, or the tree has moved and the host has not' % (ss, sd, ls, ld))
    else:
        print('FAIL: the host and this tree carry pages with the same stamp (%s) and different bytes - the page was'
              ' edited without its stamp moving, so the stamp does not identify the page' % (ls or ss or 'none'))
    return 1


if __name__ == '__main__':
    sys.exit(main())

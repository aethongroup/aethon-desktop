#!/usr/bin/env python3
"""Fetch the Maktab Library page, prove it is the build this cut was tested against, and hand it to the packager.

WHY THIS FILE EXISTS RATHER THAN THE ROOM'S FETCHER. The caller first pointed at
alhayat-room-desktop/fetch-alhayat-room-web.py, and run 52118888008 stopped on both legs with:

  FAIL: the served page says it is 'v2445d078', and this cut is 'alhayat-room-web-1.5.291'

That is the room's fetcher doing its job for the room: it derives the stamp it expects from
alhayat-room/app/version.json, so pointed at any other product's page it compares that page to the room's
version and refuses. A shared fetcher would have to be told which product it is for on every call, and the
one time it was not told it packaged the wrong page - which is the failure this file is meant to catch, not
to be. So the library gets its own, and the pin below is the library's page.

THE PIN IS THE TESTED BUILD, IN THREE NUMBERS: bytes, sha256, and the page's own <meta name="build">. A cut
that serves different bytes under the same stamp, or the same bytes under a different stamp, is refused with
both values printed. The pin moves in the commit that records a new deploy, which is the only place it can
move: nothing here derives it from a version document, because the library page has none - its build id is
the hash of its own content.
"""
import hashlib
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

PRODUCT = 'Maktab Library'
UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 maktab-build')

# The page this cut was tested against: deployed 2026-12-27 15:55 EET, deployment c5375f66, read back from
# https://maktab-library.pages.dev/ after the deploy rather than taken from the deploy's own report.
PINNED_STAMP = '2445d078bfdd'
PINNED_SHA256 = 'dd1b0b28f0d6e9aa6566878a52b01d302ac24833c88fc4de15fecb575d028a02'
PINNED_BYTES = 4589065


def fail(msg):
    print('FAIL: ' + msg)
    sys.exit(1)


def get(url, timeout=60):
    # NO-CACHE ON EVERY READ. A build that wraps the page in front of the origin ships what the deployment has
    # already replaced; the read asks for a fresh document rather than whatever the edge was holding.
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Cache-Control': 'no-cache',
                                               'Pragma': 'no-cache'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read(), r.headers.get('content-type', ''), r.geturl()


def stamp_of(page):
    m = re.search(rb'<meta name="build" content="([^"]+)">', page)
    return m.group(1).decode('utf-8') if m else ''


def main():
    if len(sys.argv) != 3:
        fail('usage: fetch-maktab-library-web.py <site> <dest>')
    site = sys.argv[1].rstrip('/')
    dest = sys.argv[2]
    os.makedirs(dest, exist_ok=True)

    try:
        page, ctype, fetched_from = get(site + '/')
    except Exception as e:
        fail('request failed for %s/ : %s' % (site, e))
    if 'text/html' not in ctype:
        fail('%s/ answered %r, not HTML - this is not the app' % (site, ctype))

    sha = hashlib.sha256(page).hexdigest()
    got = stamp_of(page)

    # A PAGE THE SITE NAMES DIFFERENTLY IS READ ONCE MORE WITH A BUSTER, AND ONLY THEN REFUSED. One stale read
    # is a cache somewhere; two in a row is the fetch path, and the cut stops rather than packing a page that
    # is not the one it was tested against.
    if sha != PINNED_SHA256:
        print('the read got %d bytes sha256 %s; the pin is %d bytes sha256 %s - reading once more with a buster'
              % (len(page), sha[:16], PINNED_BYTES, PINNED_SHA256[:16]))
        try:
            page, ctype, fetched_from = get(site + '/?cb=%d' % int(time.time() * 1000))
        except Exception as e:
            fail('the second read failed for %s/ : %s' % (site, e))
        sha = hashlib.sha256(page).hexdigest()
        got = stamp_of(page)
        if sha != PINNED_SHA256:
            fail('the served page is not the build this cut was tested against, twice (a plain read and a\n'
                 '  busted read):\n'
                 '  pinned: %d bytes sha256 %s stamp %s\n'
                 '  served: %d bytes sha256 %s stamp %s\n'
                 '  If the page was meant to move, the pin moves with it in the commit that records the deploy.'
                 % (PINNED_BYTES, PINNED_SHA256, PINNED_STAMP, len(page), sha, got or '(none)'))

    if not got:
        fail('the served page carries no <meta name="build">, so a package built on it could not say '
             'which shell it wraps')
    if got != PINNED_STAMP:
        fail('the served page says it is %r, and this cut is %r. The pin names the page this cut was tested\n'
             '  against; a page that moved without the pin moving would ship a wrapper that cannot say what it\n'
             '  carries.' % (got, PINNED_STAMP))

    # THE PAGE IS ONE FILE AND ASKS FOR NOTHING. build.js inlines every font, stylesheet, script and book, so
    # there is nothing to carry beside index.html. That is measured here rather than assumed: a reference to a
    # same-origin path would mean the package is missing a file, and a wrapper built on it would show a broken
    # screen. The check strips script bodies first, because a book's lesson text can show sample HTML - a
    # reference inside a lesson is content the page displays, not a file it asks for.
    body = re.sub(r'(?is)(<script\b[^>]*>).*?(</script>)', r'\1\2', page.decode('utf-8', 'replace'))
    body = re.sub(r'(?s)<!--.*?-->', ' ', body)
    host = urllib.parse.urlparse(site).netloc
    refs = []
    for m in re.finditer(r'(?:href|src)="([^"]+)"', body):
        u = m.group(1).strip()
        if not u or u.startswith(('data:', '#', 'mailto:', 'javascript:', 'blob:')):
            continue
        if any(c.isspace() or ord(c) > 126 for c in u):
            continue
        p = urllib.parse.urlparse(urllib.parse.urljoin(site + '/', u))
        if p.netloc and p.netloc != host:
            continue
        if not p.path or p.path == '/':
            continue
        refs.append(p.path)
    if refs:
        fail('the page names %d file(s) of its own, and this fetcher carries only index.html:\n  %s\n'
             '  Either the build stopped inlining them - in which case the page is no longer one file and this\n'
             '  fetcher has to carry them - or something was added that the package would be missing.'
             % (len(refs), '\n  '.join(sorted(set(refs))[:10])))

    open(os.path.join(dest, 'index.html'), 'wb').write(page)
    ident = {'product': PRODUCT, 'site': site, 'bytes': len(page), 'sha256': sha, 'stamp': got,
             'fetched_from': fetched_from, 'fetched_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}
    with open(os.path.join(dest, 'build-identity.json'), 'w', encoding='utf-8') as f:
        json.dump(ident, f, indent=2)
        f.write('\n')
    print('%s: %d bytes sha256 %s, page says %s' % (PRODUCT, len(page), sha[:16], got))
    print('wrote %s and %s' % (os.path.join(dest, 'index.html'), os.path.join(dest, 'build-identity.json')))


if __name__ == '__main__':
    main()

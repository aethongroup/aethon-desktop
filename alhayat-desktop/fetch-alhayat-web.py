# -*- coding: utf-8 -*-
"""Fetch the live Al-Hayat page into a directory for the desktop package.

Usage: python3 fetch-alhayat-web.py <site> <dest>

Why this is not four lines of wget: a Pages site answers a request for a missing file with the
single-page app's own index.html and a 200, so "did it return 200" quietly packs HTML under the name
of every asset. The page itself is therefore checked against the sha256 of the build that was tested
on the deploy gate, and every other file is refused if the site answers it with HTML.

The pin is a constant here on purpose. The shared desktop workflow refuses a page with no
<meta name="build">, which is why Al-Hayat's page carries one from 2.6.2 on; this fetcher is the
other half - it refuses a page that is not the one whose link contracts passed, so a package cannot
be built around a page that shipped while nobody was looking. When the page is cut, the pin moves in
the same commit that records the new digest, and the failure below prints both hashes so the person
who moved it can see it worked.

The hash the package carries is written to build-identity.json beside the renderer, so the installed
app can say which served page it wraps: without that, the pin protects the build and nothing
downstream can prove what shipped.

No third-party packages: python3 standard library only, so it runs on the runner.
"""
import hashlib
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

# alhayat-web-2.6.13, and the evidence behind these three numbers, because a pin without it is just a
# number someone typed:
#   2.6.13 removes the DATUM credit and the old company address from the privacy and terms pages. A
#   package built on 2.6.12 carries those two pages inside its privacy and terms screens, so the pin
#   moves before any desktop cut goes public rather than after.
#   Measured here at 05:49 EET on 11 December: https://alhayat-789.pages.dev/ answered HTTP 200,
#   911,174 bytes, sha256 f1d44e3fbd83588c4f12c78ac2c992187e608af7d9d5c98574dc290cd44574e0, and the
#   page's own stamp reads alhayat-web-2.6.13 - the three values below, all three of them. Its privacy
#   page is 4,836 bytes and its terms page 4,092, and neither contains "DATUM" or "aethongroup".
# The previous pins tonight were 2.6.10 (909,941 bytes, 61f5769e...), 2.6.11 (910,424, ccf5a8a2...) and
# 2.6.12 (911,174, bb15f2c0...), each correct for its cut. The site has moved four times tonight, and
# each time this fetcher refused the tree until the pin moved, which is the guard working rather than
# an obstacle. The 2.6.12 run packaged clean; its pages were the reason the cut moved on.


PINNED_SHA256 = 'f1d44e3fbd83588c4f12c78ac2c992187e608af7d9d5c98574dc290cd44574e0'
PINNED_BYTES = 911174
PINNED_STAMP = 'alhayat-web-2.6.13'
PRODUCT = 'Al-Hayat'
UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 alhayat-build')


def fail(msg):
    print('FAIL: ' + msg)
    sys.exit(1)


# A reference is a file the page's markup points at. The page also carries script text that holds
# sample markup on purpose: the Word course teaches what a link and a picture are by showing
# "<a href=\"العنوان\">نص</a>" and "<img src=\"مكان الصورة\" alt=\"وصف\">" as the lesson's own text.
# alhayat-web-2.6.8 shipped that lesson, and a regex over the whole page read five samples as files
# the package needs, refusing a cut whose real references were three and all of them present. Script
# bodies are removed before references are read; the opening tag is kept, so <script src="..."> still
# counts. What this gives up: an asset that only script code ever names (new Image().src = '...') is no
# longer packaged on the strength of that string. A file a student can reach is reached through
# markup, so the trade is the right way round - and the run prints both counts, so a green says what
# it looked at instead of only that it looked. What the sweep counts is the page plus what its markup
# points at: build-identity.json is this fetcher's own record, written after the list, and is never
# one of the files it goes looking for. A gate that counted it read the fetcher's own output as a
# missing asset and made a 5 out of a 4.
SCRIPT_BODY = re.compile(r'(?is)(<script\b[^>]*>).*?(</script\s*>)')


def _paths(text, site):
    out = set()
    for m in re.finditer(r'(?:href|src)="([^"]+)"', text):
        u = m.group(1).strip()
        if not u or u.startswith(('data:', '#', 'mailto:', 'javascript:', 'blob:')):
            continue
        p = urllib.parse.urlparse(urllib.parse.urljoin(site + '/', u))
        if p.netloc and p.netloc != urllib.parse.urlparse(site).netloc:
            continue
        if not p.path or p.path == '/':
            continue
        out.add(p.path)
    return out


def references(text, site):
    """(paths the markup points at, paths that only appear inside script text)."""
    markup = SCRIPT_BODY.sub(r'\1\2', text)
    in_markup = _paths(markup, site)
    return sorted(in_markup), sorted(_paths(text, site) - in_markup)


def get(url, timeout=30):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read(), r.headers.get('content-type', ''), r.geturl()


def main():
    # A Windows runner's stdout is cp1252, and this run prints paths that hold Arabic. On 2026-12-11 the
    # print of a skipped sample raised UnicodeEncodeError after the page had been read and before
    # build-identity.json was written, so the Windows leg died with "the fetcher exited without saying
    # which files it compared" and the release went red for a printing bug, not for a page. The log is
    # read as UTF-8 everywhere it lands, so the stream is told that here, and a character it still
    # cannot take is escaped rather than fatal.
    try:
        sys.stdout.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
    if len(sys.argv) != 3:
        fail('usage: fetch-alhayat-web.py <site> <dest>')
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
    if sha != PINNED_SHA256 or len(page) != PINNED_BYTES:
        fail('the served page did not match the tested build.\n'
             '  pinned: %s bytes sha256 %s\n'
             '  served: %d bytes sha256 %s\n'
             '  If this cut is intended, move PINNED_SHA256, PINNED_BYTES and PINNED_STAMP in this\n'
             '  file in the same commit that records the new digest, after the link contracts pass.'
             % (PINNED_BYTES, PINNED_SHA256, len(page), sha))
    stamp = re.search(rb'<meta name="build" content="([^"]+)">', page)
    if not stamp:
        fail('the served page carries no <meta name="build">, so a package built on it could not say '
             'which shell it wraps')
    stamp = stamp.group(1).decode('utf-8')
    if stamp != PINNED_STAMP:
        fail('the served page says it is %r, the pin expects %r' % (stamp, PINNED_STAMP))

    text = page.decode('utf-8', 'replace')
    refs, skipped = references(text, site)
    print('references: %d from markup, %d skipped inside script text' % (len(refs), len(skipped)))
    for p in skipped:
        print('  skipped %-40s inside script text, not markup' % p)
    # A path is ASCII and has no whitespace. A candidate that is not is prose that happens to start
    # like a reference - a sample typed into markup by mistake - and asking the site for it produces a
    # 404 that reads as a missing file on the site rather than as a sample in a lesson. It is named
    # here rather than filtered out of the list above, because a count that quietly drops a candidate
    # is a count that lies about what the page said.
    prose = [p for p in refs if any(c.isspace() or ord(c) > 126 for c in p)]
    for p in prose:
        print('  not fetched %-35s is not a path (prose), so it was not asked for' % p)
    refs = [p for p in refs if p not in prose]

    files = [{'path': 'index.html', 'bytes': len(page), 'sha256': sha}]
    open(os.path.join(dest, 'index.html'), 'wb').write(page)

    def one(path):
        url = site + path
        try:
            body, ct, final = get(url, timeout=20)
        except urllib.error.HTTPError as e:
            return {'path': path, 'error': 'HTTP %s' % e.code}
        except Exception as e:
            return {'path': path, 'error': str(e)}
        # The fallback this refuses is the app's own index.html served under another name, and it is
        # recognised by its bytes, not by its content type: /privacy/ and /terms/ are real pages and
        # are HTML too, so a content-type rule refused them and would have let the fallback through
        # for any path whose name ends in .html.
        if body == page:
            return {'path': path, 'error': "the site answered the app's own index.html for %s (the "
                                           "fallback), so this is not the file it claims to be" % path}
        rel = path.lstrip('/')
        if rel.endswith('/'):
            rel += 'index.html'
        out = os.path.join(dest, rel)
        os.makedirs(os.path.dirname(out) or dest, exist_ok=True)
        open(out, 'wb').write(body)
        return {'path': rel, 'bytes': len(body), 'sha256': hashlib.sha256(body).hexdigest()}

    with ThreadPoolExecutor(max_workers=8) as ex:
        results = list(ex.map(one, sorted(refs)))

    errors = [r for r in results if r.get('error')]
    for r in results:
        if r.get('error'):
            print('  %-40s %s' % (r['path'], r['error']))
    if errors:
        fail('%d file(s) the page references could not be fetched from %s' % (len(errors), site))
    files.extend(results)

    identity = {
        'product': PRODUCT,
        'shellStamp': stamp,
        'fetchedFrom': fetched_from,
        'page': {'path': 'index.html', 'bytes': len(page), 'sha256': sha},
        'files': files,
    }
    open(os.path.join(dest, 'build-identity.json'), 'w', encoding='utf-8').write(
        json.dumps(identity, indent=2, sort_keys=True) + '\n')

    print('fetched %d file(s) from %s' % (len(files), fetched_from))
    for f in files:
        print('  %-44s %8d  %s' % (f.get('path'), f.get('bytes') or 0, (f.get('sha256') or '')[:16]))
    print('page sha256 %s bytes %d stamp %s' % (sha, len(page), stamp))
    print('FETCHED_FROM=' + fetched_from)


if __name__ == '__main__':
    main()

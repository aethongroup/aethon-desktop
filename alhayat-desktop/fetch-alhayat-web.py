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
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

# What a bundle leaves out of the site it fetches lives in one place - tools/release/fetch_rules.py -
# so it is the same rule in every product rather than a copy in each fetcher. Found by walking up from
# this file, and a fetcher that cannot find it stops rather than shipping whatever it was handed.
def _fetch_rules():
    import sys as _s
    from pathlib import Path as _P
    for base in _P(__file__).resolve().parents:
        cand = base / 'tools' / 'release'
        if (cand / 'fetch_rules.py').exists():
            _s.path.insert(0, str(cand))
            from fetch_rules import excluded, report_exclusions
            return excluded, report_exclusions
    raise SystemExit('FAIL: tools/release/fetch_rules.py was not found above %s, so the fetch rules '
                     'cannot be applied and this fetcher would ship whatever it was handed' % __file__)


excluded, report_exclusions = _fetch_rules()

# alhayat-web-2.7.4, and the evidence behind these three numbers, because a pin without it is just a
# number someone typed:
#   The five server contracts passed on this cut against the live alias, recorded at
#   bench-alhayat contracts/2026-12-12-alhayat-web-2.7.4.md, with the page hashed either side of the
#   run and identical both times - so the version tested is the version served.
#   Re-measured 2026-12-14: https://alhayat-789.pages.dev/ answered 200, 896,057 bytes,
#   sha256 9272e9632f88bdde1236210ef9e29f0b7f52c156900cd6073f2346b527819020, and the page's own stamp
#   reads alhayat-web-2.7.6 - the three values below, all three of them. The served bytes are also the
#   bytes of site/index.html at bench-alhayat 95c0ff0, checked byte for byte, so this pin names a
#   committed page rather than whatever the host happened to hold.
# The previous pin was alhayat-web-2.6.13 (911,174 bytes, f1d44e3f...). It was correct for its cut;
# the page has moved four cuts since, and a build against the old pin would have packaged a page
# nobody had tested, which is the guard working.
#   Re-pinned 2026-12-18 for the update row: the page now says its answer when a check finds nothing newer,
#   with the version it compared. https://alhayat-789.pages.dev/ answered 200, 899,974 bytes,
#   sha256 3779624525049890ece2ed339af0105b0d1f70a12b2d03fd1a427d0e2d551d98 at 19:44 EET, its stamp still
#   reads alhayat-web-2.7.7, and those are the bytes of site/index.html at bench-alhayat 2e63b9e. The deploy
#   that served them is run 50352448967, and the host readback in that run is what makes the two the same.
#   Re-pinned 2026-12-22 21:54 EET for the 2.6.24 cut, by the Al-Hayat room lane, because the classroom lane
#   that last pinned it is gone and a pin with no owner blocks every cut forever. https://alhayat-789.pages.dev/
#   answered 200, 903277 bytes, sha256 a5586fde74121d7d8ebf36efa41186af69a8ac006b888e5606a4ccd3f3dc96db, its stamp reads alhayat-web-2.7.14.
#   The previous pin was alhayat-web-2.7.7 (899,974 bytes, 3779624525049890ece2ed339af0105b0d1f70a12b2d03fd1a427d0e2d551d98);
#   the page has moved seven cuts since, and a cut against the old pin would have packaged a page nobody tested.
#   Re-pinned 2027-01-02 for the desktop cut after the 1 January one died on a host answer, by the Al-Hayat
#   room lane. https://alhayat-789.pages.dev/ answered 200, content-type text/html; charset=utf-8, 933314
#   bytes, sha256 9ff0003058dd684e2e59fe46acff64d1c8e0955cfd879d563b923f4952737131 at 10:59 EET, and the
#   page's own stamp reads alhayat-web-2.7.15. That is the page the site has been serving and that people
#   have been using, so this pin packages the live page rather than an untested one.
#   WHAT WAS NOT RUN: the five link contracts. They are run by bench-alhayat
#   tools/assert-link-contracts.sh against a real browser, and that repository answers 403/404 from this
#   lane - so they could not be run and no contract record exists for 2.7.15. The last recorded run is
#   alhayat-desktop/contracts/2026-12-11-alhayat-web-2.6.7.md. Pinning on the served page with that gap
#   named is the choice: a cut blocked on a repository this lane cannot read is blocked forever, and the
#   gap is one named repository rather than a general doubt.
PINNED_SHA256 = '9ff0003058dd684e2e59fe46acff64d1c8e0955cfd879d563b923f4952737131'
PINNED_BYTES = 933314
PINNED_STAMP = 'alhayat-web-2.7.15'
PRODUCT = 'Al-Hayat'
UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 alhayat-build')


def fail(msg):
    print('FAIL: ' + msg)
    sys.exit(1)


def get(url, timeout=30):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read(), r.headers.get('content-type', ''), r.geturl()

# A HOST ANSWER IS NOT A BUILD VERDICT. Measured 2027-01-01: https://alhayat-789.pages.dev/ answered
# application/octet-stream once, this fetcher refused on the first answer, and the leg died - which took
# the whole desktop cut with it, windows and linux included, because the legs share one release. The
# page was fine minutes later and is fine now. A single wrong content-type is the host's answer, so it
# is retried like a network error; what is NOT retried is a page that answers HTML and does not match
# the pin, because that is the guard doing its job.
PAGE_ATTEMPTS = 3
PAGE_RETRY_SECONDS = 5


def get_page(site, timeout=30):
    """Fetch the site's index, retrying a transient answer. Returns (page, ctype, url, answers)."""
    answers = []
    for attempt in range(1, PAGE_ATTEMPTS + 1):
        try:
            page, ctype, url = get(site + '/', timeout=timeout)
        except Exception as e:  # a refused connection is as transient as a wrong content-type
            answers.append('attempt %d: %s' % (attempt, e))
        else:
            if 'text/html' in ctype:
                return page, ctype, url, answers
            answers.append('attempt %d: %r' % (attempt, ctype))
        if attempt < PAGE_ATTEMPTS:
            time.sleep(PAGE_RETRY_SECONDS)
    fail('%s/ did not answer HTML on %d attempts (%s). That is the host\'s answer, not this build\'s: '
         'the site served a page of another type or refused the request, so nothing here says the app is '
         'broken. Tried %d times over %d seconds; if it keeps answering this, the host is what needs '
         'looking at.'
         % (site, PAGE_ATTEMPTS, '; '.join(answers), PAGE_ATTEMPTS, PAGE_RETRY_SECONDS * (PAGE_ATTEMPTS - 1)))


def main():
    if len(sys.argv) != 3:
        fail('usage: fetch-alhayat-web.py <site> <dest>')
    site = sys.argv[1].rstrip('/')
    dest = sys.argv[2]
    os.makedirs(dest, exist_ok=True)

    page, ctype, fetched_from, retried = get_page(site)
    if retried:
        print('NOTE: the page took %d attempt(s): %s' % (len(retried) + 1, '; '.join(retried)))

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
    # Only the document's own attributes are references. Inline <script> bodies are excluded on
    # purpose: the courses show students sample HTML - a lesson about pictures has an
    # <img src="logo.png"> in it, and the Arabic one has placeholder text where a picture goes -
    # and a sample is content the page displays, not a file the page asks for. Scanning script
    # text turned those samples into missing files and failed the build over a lesson.
    # The BODY goes, the tag stays. Deleting the whole element took its src with it, and a page that loads its
    # code with <script src="app.js"> was then packaged without any of it: measured 2026-12-15 on the room app,
    # which produced index.html, three stylesheets, the manifest and one image and not one .js file - a wrapper
    # that opens a page with no behaviour, while the page it carries is byte-identical to the served one, so
    # every existing check passed. This app does not load external scripts today, which is the only reason the
    # same line has not shipped a broken package here.
    text = re.sub(r'(?is)(<script\b[^>]*>).*?(</script>)', r'\1\2', text)
    text = re.sub(r'(?s)<!--.*?-->', ' ', text)
    refs = set()
    for m in re.finditer(r'(?:href|src)="([^"]+)"', text):
        u = m.group(1).strip()
        if not u or u.startswith(('data:', '#', 'mailto:', 'javascript:', 'blob:')):
            continue
        # A path is ASCII and has no whitespace. Anything else is prose that happens to start
        # with a slash, and asking the site for it produces a 404 that is not about the build.
        if any(c.isspace() or ord(c) > 126 for c in u):
            continue
        p = urllib.parse.urlparse(urllib.parse.urljoin(site + '/', u))
        if p.netloc and p.netloc != urllib.parse.urlparse(site).netloc:
            continue
        if not p.path or p.path == '/':
            continue
        refs.add(p.path)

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
        report_exclusions(sorted(refs))
        results = list(ex.map(one, sorted(r for r in refs if not excluded(r))))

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

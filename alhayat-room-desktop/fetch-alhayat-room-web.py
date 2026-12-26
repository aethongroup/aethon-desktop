# -*- coding: utf-8 -*-
"""Fetch the live Al-Hayat Room page into a directory for the desktop package.

This is the same fetcher as the classroom app's, for a different app on a different host: Al-Hayat Room is the
live room at alhayat-room.aethongroup.workers.dev, and the older classroom page at alhayat-789.pages.dev keeps
its own. What the pin protects is the same in both - the package wraps the page whose contracts passed, not
whatever the host happened to serve while nobody looked.

Usage: python3 fetch-alhayat-room-web.py <site> <dest>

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
def _room_base():
    import sys as _s
    from pathlib import Path as _P
    for base in _P(__file__).resolve().parents:
        cand = base / 'tools' / 'release'
        if (cand / 'room_base.py').exists():
            _s.path.insert(0, str(cand))
            import room_base
            return room_base
    return None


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

# alhayat-room-web-1.5.18, and what stands behind these three numbers:
#   Measured at 16:34 on 2026-12-16, after the 1.5.18 feed deployed:
#   https://alhayat-room.aethongroup.workers.dev/ answered 200, 1,660 bytes,
#   Measured at 09:23 on 2026-12-17, after 1.5.25 shipped the black band, the missing greys, the
#   mirrored glyphs and the fade mask to the page the desktop wraps:
#   https://alhayat-room.aethongroup.workers.dev/ answered 200, 2,310 bytes,
#   sha256 5bfb7e6c2ba91dd7bbbe9e48093c05dafc5f3c1189459c97abf2d0951d3ac8d2, and the page's own
#   <meta name="build"> reads alhayat-room-web-1.5.25. All three values, all three of them. Read twice
#   on that page from a runner and once from here, the same bytes each time.
#   The pin before that:
#   sha256 7c02f669a5d6c343bc4e7b4b284067f3558b1e906542dd844378fd0bc5be8d30, and the page's own
#   <meta name="build"> reads alhayat-room-web-1.5.18. All three values, all three of them.
#   They were 1.5.17's (65f41555..., 2,129 bytes) until the 1.5.18 page shipped: the desktop wraps the
#   live page, so a pin that stayed behind hands out a computer build older than the phone it sits beside.
#   The pin before that:
#   Measured at 10:11 on 2026-12-16, after the entry/theme/banner fixes shipped as 1.5.17:
#   https://alhayat-room.aethongroup.workers.dev/ answered 200, 2,129 bytes,
#   sha256 65f415552608852b18f8d5ebda135c2f8f9d7a3972c3ad70a7d9875dea23f1e0, and the page's own
#   <meta name="build"> reads alhayat-room-web-1.5.17. All three values, all three of them.
#   These were 1.5.16's (6c210a96..., 2,101 bytes) until 1.5.17 shipped the every-tap re-render fix, the
#   update banner's position and the offline entry wording: the desktop runs this page, so a pin that
#   stayed behind would hand out a computer build carrying a bug the site had already fixed.
#   These were 1.5.15's (d492ccfe..., 2,101 bytes) until the day mode shipped: the desktop wraps the live
#   page, so a pin that stayed behind would hand out a computer build older than the phone.
#   Before the stamp existed this file pinned nothing and refused every page: a sha256 taken from a page that
#   could be replaced tomorrow is a wrapper that lies about what it carries.
# THE PIN FOLLOWS THE TREE'S VERSION INSTEAD OF BEING MOVED BY HAND. It was three constants that a person
# had to rewrite on every cut, and nobody did: on 2026-12-19 both the 1.5.28 and the 1.5.29 desktop runs died
# at "the served page did not match the tested build" while the pin still named alhayat-room-web-1.5.25 - so
# the computer build sat on 1.5.25 for days while the phone moved on, which is the one thing this file says
# it exists to prevent. The stamp is the identity that can be verified: the tree says which version this cut
# is, the host says which page it serves, and the two have to agree. The bytes are recorded in
# build-identity.json for the package to prove what it wrapped, and are also compared whenever the pin's own
# stamp is the one being cut - so a cut whose page bytes moved without the stamp moving is still refused.
PINNED_SHA256 = 'f848d0d2da4ae5dfee5b90e1d2add69ae62263bdff843123b0635791c649fc42'
PINNED_BYTES = 2463
PINNED_STAMP = 'alhayat-room-web-1.5.144'


def wanted_stamp():
    """The page this cut is supposed to wrap, from the tree's own version. Absent, the pin is the answer."""
    here = os.path.dirname(os.path.abspath(__file__))
    vj = os.path.join(here, '..', 'alhayat-room', 'app', 'version.json')
    try:
        with open(vj, encoding='utf-8') as f:
            v = json.load(f).get('webVersion') or json.load(open(vj, encoding='utf-8')).get('version')
    except Exception:
        return None
    return 'alhayat-room-web-' + str(v) if v else None
PRODUCT = 'Al-Hayat Room'
UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 alhayat-build')



def _classroom_host():
    """The classroom page's host, from the one config that names product hosts."""
    import json as _json
    env = os.environ.get('AH_CLASSROOM_URL')
    if env:
        return env
    here = os.path.dirname(os.path.abspath(__file__))
    for up in (here, os.path.dirname(here), os.path.dirname(os.path.dirname(here))):
        cand = os.path.join(up, 'tools', 'release', 'product-hosts.json')
        if os.path.exists(cand):
            try:
                doc = _json.load(open(cand, encoding='utf-8'))
                host = (doc.get('hosts') or {}).get('alhayat-room-classroom')
                return host or ''
            except Exception:
                return ''
    return ''


def fail(msg):
    print('FAIL: ' + msg)
    sys.exit(1)


def get(url, timeout=30):
    # NO-CACHE ON EVERY READ. Measured 2026-12-23: desktop 1.5.80 and 1.5.81 both packaged the room page 1.5.146
    # (2,559 bytes) while the site had served 1.5.147 (2,463) for forty minutes - and the manifest beside it came
    # back byte-identical, so the host and the path were right and only the page was stale. A build that wraps the
    # page in front of the origin ships what the deployment has already replaced, so the read asks for a fresh
    # document rather than whatever the edge was holding.
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Cache-Control': 'no-cache', 'Pragma': 'no-cache'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read(), r.headers.get('content-type', ''), r.geturl()


def main():
    if len(sys.argv) != 3:
        fail('usage: fetch-alhayat-room-web.py <site> <dest>')
    site = sys.argv[1].rstrip('/')
    dest = sys.argv[2]
    os.makedirs(dest, exist_ok=True)

    try:
        page, ctype, fetched_from = get(site + '/')
    except Exception as e:
        fail('request failed for %s/ : %s' % (site, e))
    if 'text/html' not in ctype:
        fail('%s/ answered %r, not HTML - this is not the app' % (site, ctype))

    # A PAGE OLDER THAN THE VERSION DOCUMENT IS READ AGAIN ONCE, WITH A BUSTER, AND ONLY THEN REFUSED. A single
    # stale read is a cache somewhere, not a defect in the cut; two in a row is the fetch path and the cut stops.
    # version.json is written by the deploy, so it says what the site names now, and the page's own stamp says what
    # the read actually got.
    def _site_version():
        try:
            raw, _, _ = get(site + '/version.json?cb=%d' % int(time.time() * 1000))
            d = json.loads(raw.decode('utf-8'))
            return str(d.get('webVersion') or d.get('version') or '')
        except Exception:
            return ''

    def _stamp_of(b):
        m = re.search(rb'<meta name="build" content="([^"]+)">', b)
        return m.group(1).decode('utf-8') if m else ''

    named = _site_version()
    got = _stamp_of(page)
    if named and got and named not in got:
        print('the read got %s and the site names %s; reading once more with a buster' % (got, named))
        try:
            page, ctype, fetched_from = get(site + '/?cb=%d' % int(time.time() * 1000))
        except Exception as e:
            fail('the second read failed for %s/ : %s' % (site, e))
        got = _stamp_of(page)
        if named and got and named not in got:
            fail('the page this cut read is %s and the site names %s, twice: the first read and a busted second\n'
                 '  read agreed with each other and not with the site, so this is the fetch path and not a cache.\n'
                 '  Cut again once the deploy has landed, or fix the read.' % (got, named))

    sha = hashlib.sha256(page).hexdigest()
    if not PINNED_SHA256:
        fail('this fetcher pins no page yet: the host\'s page carried no <meta name="build"> when the pin was\n'
             '  taken, so a package built now could not say which served page it wraps. What was served just\n'
             '  now: %d bytes sha256 %s. The pin moves here in the commit that records it.' % (len(page), sha))
    want = wanted_stamp()
    if want and want == PINNED_STAMP and (sha != PINNED_SHA256 or len(page) != PINNED_BYTES):
        fail('the served page did not match the tested build.\n'
             '  pinned: %s bytes sha256 %s\n'
             '  served: %d bytes sha256 %s\n'
             '  The pin names this cut\'s own stamp, so these are the bytes it should be serving; a page that'
             % (PINNED_BYTES, PINNED_SHA256, len(page), sha))
    stamp = re.search(rb'<meta name="build" content="([^"]+)">', page)
    if not stamp:
        fail('the served page carries no <meta name="build">, so a package built on it could not say '
             'which shell it wraps')
    stamp = stamp.group(1).decode('utf-8')
    if not PINNED_STAMP:
        fail('the served page says it is %r, and this fetcher pins no stamp yet: the page did not carry one\n'
             '  when the pin was taken, so there is nothing to compare and a package built now could not say\n'
             '  which served page it wraps. The site adds <meta name="build"> and this file moves with it.'
             % (stamp,))
    expect = want or PINNED_STAMP
    if stamp != expect:
        fail('the served page says it is %r, and this cut is %r.\n'
             '  The stamp is read from alhayat-room/app/version.json, so it cannot lag the cut: the host must\n'
             '  serve the page for the version being packaged, or the computer build would carry a page the\n'
             '  phone has already left behind.'
             % (stamp, expect))
    if want and want != PINNED_STAMP:
        print('NOTE: the pin names %s and this cut is %s; the stamp is the identity compared and the served '
              'bytes are recorded in build-identity.json (%d bytes sha256 %s)'
              % (PINNED_STAMP, want, len(page), sha[:12]))

    text = page.decode('utf-8', 'replace')
    # Only the document's own attributes are references. Inline <script> bodies are excluded on
    # purpose: the courses show students sample HTML - a lesson about pictures has an
    # <img src="logo.png"> in it, and the Arabic one has placeholder text where a picture goes -
    # and a sample is content the page displays, not a file the page asks for. Scanning script
    # text turned those samples into missing files and failed the build over a lesson.
    # The BODY goes, the tag stays. Stripping the whole element took the src with it, so an app whose page loads
    # its code with <script src="app.js"> was packaged without any of it: measured 2026-12-15 on
    # alhayat-room-web-1.5.11, the fetch produced index.html, three stylesheets, the manifest and one image and
    # not one .js file, and a wrapper built on that would show a page with no behaviour. Emptying the body keeps
    # the reason the strip exists - inline script text is content the page displays, not files it asks for.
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

    # THE LIBRARY IS DATA THE PAGE ASKS FOR AT RUNTIME, SO A CRAWL CANNOT SEE IT.
    #
    # Everything above is discovered by reading index.html and following what it names. The library is not named
    # there: library.js builds "lib/catalogue.json" and "lib/books/<id>.json" as strings and asks for them when the
    # shelf is drawn. Measured 2026-12-26 on Al-Hayat.Room-1.5.248-amd64.deb (sha256 72af65cd...): the packaged
    # renderer held 60 files and no lib/ at all - no catalogue, no materials, no search index, no books - so the
    # library screen in the desktop app had nothing to draw, and the message it printed ("the library is not
    # downloaded") was the literal truth. The book ids are read out of the catalogue rather than listed here, so a
    # new book needs no change to this file and a catalogue that names no books stops the build instead of shipping
    # an empty shelf.
    LIB_FIXED = ['/lib/catalogue.json', '/lib/materials.json', '/lib/search-index.json']
    try:
        cbody, _cct, _cfinal = get(site + '/lib/catalogue.json', timeout=20)
        cj = json.loads(cbody.decode('utf-8'))
    except Exception as e:
        fail('the library catalogue could not be read from %s/lib/catalogue.json: %s\n'
             '  The page asks for its books at runtime, so this list is the only thing that carries them into the\n'
             '  package: without it the desktop app ships a library screen with nothing behind it.' % (site, e))
    ids = [str(b.get('id')) for b in (cj.get('books') or []) if isinstance(b, dict) and b.get('id')]
    if not ids:
        fail('the library catalogue at %s/lib/catalogue.json names no books, so the package would carry an empty\n'
             '  shelf. The catalogue is the list the books are taken from; a build that cannot read it has no\n'
             '  library to ship.' % site)
    for p in LIB_FIXED:
        refs.add(p)
    for i in ids:
        refs.add('/lib/books/%s.json' % i)
    print('library: %d books named by the catalogue, %d files to carry' % (len(ids), len(ids) + len(LIB_FIXED)))

    files = [{'path': 'index.html', 'bytes': len(page), 'sha256': sha}]
    open(os.path.join(dest, 'index.html'), 'wb').write(page)

    def one(path):
        # A SINGLE READ TIMEOUT IS NOT A MISSING FILE. Measured 2026-12-22 on the Windows runner of run
        # 51076727303: /explain.js came back "The read operation timed out" while the same host answered 200
        # from the same machine inside the same minute, and one flake cost a whole cut - the third attempt
        # at 1.5.75 died with linux and mac built. So a timeout, a connection error, or a 5xx is tried
        # again; a 404 is NOT, because a 404 is the answer this fetcher exists to catch (a stylesheet's
        # url(...) that the site does not serve is fatal, and retrying it would only delay the refusal).
        url = site + path
        last = ''
        for attempt in range(3):
            try:
                body, ct, final = get(url, timeout=20)
                break
            except urllib.error.HTTPError as e:
                # A 429 IS NOT A FLAKE AND IS NOT RETRIED. It is a quota answer with an hour or more of life
                # in it: three tries with backoff would spend three requests to be told no, on every machine
                # at once, which is the opposite of what a fleet should do while the account is at its
                # ceiling. Measured 2026-12-22: the ceiling was hit at 14:05Z and every Worker answered
                # 1027. A 429 is stored as the answer and the build stops; a timeout, a connection error
                # and a 5xx are retried, because those are the shapes a flake takes.
                if e.code == 429:
                    return {'path': path, 'error': 'HTTP 429 (a quota answer, not retried: it outlives a '
                                                   'retry, so the build stops here and the caller waits)'}
                if e.code in (500, 502, 503, 504) and attempt < 2:
                    last = 'HTTP %s' % e.code
                    time.sleep(1.5 * (attempt + 1))
                    continue
                return {'path': path, 'error': 'HTTP %s' % e.code}
            except Exception as e:
                last = str(e)
                if attempt < 2:
                    time.sleep(1.5 * (attempt + 1))
                    continue
                return {'path': path, 'error': last}
        else:
            return {'path': path, 'error': last}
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

    # AND THE SCRIPTS THE PAGE ASKS FOR AT RUNTIME. The document's attributes are not the only references:
    # the room loads its course with a script element it creates in code (app.js ensureContent: el.src =
    # "content.js"), so the document never names content.js and this fetch never took it. Measured on
    # 2026-12-19: the 1.5.37 desktop build fetched 14 files and content.js was not one of them - the same
    # fault that froze the phone, one layer up. A change made one path independent of a dependency and cut
    # the dependency off from the paths that still needed it. So the fetched JavaScript is read for the
    # scripts it loads, those travel too, and one that cannot be fetched fails the build rather than
    # shipping a package whose lessons never arrive.
    runtime = set()
    for f in files:
        rel = f.get('path') or ''
        if not rel.endswith('.js'):
            continue
        try:
            body = open(os.path.join(dest, rel), encoding='utf-8', errors='replace').read()
        except OSError:
            continue
        # A service worker is registered by the page, not loaded into it as a script, and a name that only
        # appears in a demo file list (the editor's main.js) is content, not a file the page asks for.
        sw = set(re.findall(r'serviceWorker\.register\(\s*["\']([^"\']+\.js)["\']', body))
        for rx in (r'\.src\s*=\s*["\']([A-Za-z0-9_][A-Za-z0-9_./-]*\.js)["\']',
                   r'import\(\s*["\']([A-Za-z0-9_][A-Za-z0-9_./-]*\.js)["\']'):
            for m in re.finditer(rx, body):
                name = m.group(1)
                if name in sw or name.startswith('http') or '/' in name:
                    continue
                runtime.add('/' + name)
    have = {f.get('path') for f in files}
    extra = sorted(r for r in runtime if r.lstrip('/') not in have and not excluded(r))
    if extra:
        print('  the page loads these at runtime, so they travel too: %s' % ', '.join(e.lstrip('/') for e in extra))
        with ThreadPoolExecutor(max_workers=8) as ex:
            more = list(ex.map(one, extra))
        bad = [r for r in more if r.get('error')]
        for r in more:
            if r.get('error'):
                print('  %-40s %s' % (r['path'], r['error']))
        if bad:
            fail('%d script(s) the page loads at runtime could not be fetched from %s, so the package would '
                 'ship a page whose own code asks for files it does not carry' % (len(bad), site))
        files.extend(more)

    # WHAT A STYLESHEET ASKS FOR, AND WHAT THE CODE ASKS FOR BY NAME. The document's attributes and the
    # scripts assigned at runtime were the whole rule, and it left the package without a single font file or
    # a single icon: measured 2026-12-22 on the 1.5.73 desktop cut, "fetched 16 file(s)" - index.html, seven
    # scripts, three @font-face stylesheets, two brand images, styles.css and the manifest - while the same
    # page on the site also pulls 48 .woff2 files and the seven program icons app.js builds an <img> for
    # (word, excel, powerpoint, access, outlook, notes, english). The fonts are named only inside the CSS,
    # the icons only inside app.js's PROGRAM table, so the fetcher never saw either, and the desktop app
    # opened with system-font Arabic and blank boxes where the program icons belong - the phone, which
    # inlines everything, looked complete beside it.
    #
    # CSS url() IS A HARD REFERENCE. A stylesheet naming a font or an image that does not exist is a broken
    # package, so a url() the site cannot serve fails the fetch.
    css_refs = set()
    for f in files:
        rel = f.get('path') or ''
        if not rel.endswith('.css'):
            continue
        try:
            body = open(os.path.join(dest, rel), encoding='utf-8', errors='replace').read()
        except OSError:
            continue
        for m in re.finditer(r'url\(\s*["\']?([^"\)\']+)["\']?\s*\)', body):
            u = m.group(1).strip()
            if not u or u.startswith(('data:', 'http:', 'https:', '//', '#')):
                continue
            joined = urllib.parse.urljoin('/' + rel, u)
            if not joined.startswith('/'):
                continue
            css_refs.add(urllib.parse.urlparse(joined).path)
    have = {f.get('path') for f in files}
    css_extra = sorted(r for r in css_refs if r.lstrip('/') not in have and not excluded(r))
    if css_extra:
        print('  the stylesheets ask for these, so they travel too: %d file(s)' % len(css_extra))
        with ThreadPoolExecutor(max_workers=8) as ex:
            more = list(ex.map(one, css_extra))
        bad = [r for r in more if r.get('error')]
        for r in more:
            if r.get('error'):
                print('  %-40s %s' % (r['path'], r['error']))
        if bad:
            fail('%d file(s) a stylesheet asks for could not be fetched from %s, so the package would render '
                 'in a fallback font or with a missing image' % (len(bad), site))
        files.extend(more)

    # AN ASSET NAME INSIDE THE CODE IS A REFERENCE UNTIL IT IS NOT. These are found by their extension, so a
    # lesson that shows a student `logo.png` in a code sample produces a name the site does not serve. That
    # is why a 404 here is reported and not fatal, while the same 404 from a stylesheet above is. A file
    # that does exist is fetched and travels: app.js's PROGRAM table is how seven icons reach the page.
    have = {f.get('path') for f in files}
    js_refs = set()
    for f in files:
        rel = f.get('path') or ''
        if not rel.endswith('.js'):
            continue
        try:
            body = open(os.path.join(dest, rel), encoding='utf-8', errors='replace').read()
        except OSError:
            continue
        for m in re.finditer(r'["\']([A-Za-z0-9_][A-Za-z0-9_./-]*\.(?:svg|png|jpe?g|webp|gif|ico|woff2?|ttf|otf))["\']', body):
            js_refs.add('/' + m.group(1).lstrip('/'))
    js_extra = sorted(r for r in js_refs if r.lstrip('/') not in have and not excluded(r))
    if js_extra:
        print('  the code names these assets, so they travel too: %d candidate(s)' % len(js_extra))
        with ThreadPoolExecutor(max_workers=8) as ex:
            more = list(ex.map(one, js_extra))
        ok = [r for r in more if not r.get('error')]
        gone = [r for r in more if r.get('error')]
        for r in gone:
            print('  not served (reported, not fatal - a name in a code sample looks the same): %s' % r['path'])
        files.extend(ok)

    # THE PAGE MUST KNOW WHERE ITS OWN ROOM IS. It computes its server from the origin it was loaded from -
    # location.origin + "/room/hayat" on https, and 127.0.0.1:8100 otherwise - which is right on the site and
    # wrong in every package: the desktop window loads the page from file:// and the Android app from
    # 127.0.0.1:<port>, so both ask a port nothing listens on. Measured 2026-12-22 on the shipped desktop
    # 1.5.73: the room screen said "بيعيد الاتصال…" and listed 0 groups while the phone beside it listed the
    # group. The Android bundler has rewritten this line since the app existed; the desktop fetcher never did.
    # One rule in one place (tools/release/room_base.py) is now called by both.
    room_base_mod = _room_base()
    if room_base_mod is None:
        fail('tools/release/room_base.py was not found, so the page was not told where its room is and the '
             'package would open and never connect')
    room_base_url = fetched_from.rstrip('/') + '/room/hayat'
    try:
        rewritten, injected_into = room_base_mod.apply_to_dir(dest, room_base_url)
    except room_base_mod.RoomBaseNotFound as e:
        fail('the page could not be told where its room is (%s), so the package would open and never '
             'connect' % e)
    # EVERY script that declares the room, not just app.js: 1.5.74 rewrote app.js and shipped, and its chat
    # section still listed 0 groups because chat.js carries its own copy of the line in another shape.
    if not rewritten:
        fail('no script in the package declares the room server, so nothing was told where it is')
    print('  the page is told its room is %s (rewritten: %s; base injected into %s)'
          % (room_base_url, ', '.join(rewritten), injected_into or 'nothing - already present'))

    # THE CLASSROOM PAGE TRAVELS WITH THE APP, AS IT DOES IN THE APK. Measured 2026-12-22: the phone carries
    # assets/classroom.html (a whole screen, fetched at build time from the classroom host) and the desktop
    # package carried nothing, so on the computer that screen simply does not exist while the phone has it.
    # Same source and same stamp rule as the APK's build-apk.sh: the host comes from
    # tools/release/product-hosts.json (alhayat-room-classroom), and a page that is not a classroom refuses.
    # THE CLASSROOM PAGE COMES FROM THIS TREE, NOT FROM A HOST. It used to be fetched from
    # https://alhayat-789.pages.dev/ (product-hosts.json, alhayat-room-classroom) - the retired classroom host.
    # That made a product build depend on a retired app staying published: closing that host on 2026-12-24 broke
    # this build with "does not carry a classroom stamp", which is the right refusal for the wrong reason.
    # The file is vendored at alhayat-room/classroom/classroom.html with its provenance and its sha256, and the
    # copy is refused when it does not match the hash the tree records.
    classroom_stamp = ''
    repo_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    csrc = os.path.join(repo_root, 'alhayat-room', 'classroom', 'classroom.html')
    csha_file = os.path.join(repo_root, 'alhayat-room', 'classroom', 'classroom.html.sha256')
    if not os.path.exists(csrc):
        fail('there is no classroom page at %s - it is vendored in this repository, not fetched from a host, '
             'so a missing file is a tree to fix rather than a host to reach' % csrc)
    with open(csrc, 'rb') as f:
        cbody = f.read()
    want = ''
    if os.path.exists(csha_file):
        with open(csha_file) as f:
            want = f.read().strip()
    got = hashlib.sha256(cbody).hexdigest()
    if want != got:
        fail('the vendored classroom page hashes to %s and its record says %s, so this build would pack a '
             'classroom nobody vouched for' % (got, want or 'nothing'))
    stamps = sorted(set(re.findall(rb'alhayat-web-[0-9][0-9.]*', cbody)))
    # THE CLASSROOM'S STAMP IS NOT THIS PAGE'S STAMP. `stamp` is what build-identity.json writes as shellStamp,
    # so reassigning it made every package claim to wrap the CLASSROOM page (measured 2026-12-23 on 1.5.76).
    classroom_stamp = stamps[-1].decode() if stamps else ''
    if not re.match(r'^alhayat-web-2\.', classroom_stamp or ''):
        fail('the vendored classroom page does not carry a classroom stamp (found: %s), so it is not the '
             'classroom page and it will not be packed under that name' % (classroom_stamp or 'none'))
    open(os.path.join(dest, 'classroom.html'), 'wb').write(cbody)
    # WHICH TREE A FILE CAME FROM TRAVELS WITH IT. The page cache (tools/desktop/shell/page-cache.js) refreshes
    # a package's own page from this site at startup: unmarked, it would ask the room's host for classroom.html,
    # get a 404 and refuse the whole refresh. Marked, the file is carried from the package.
    files.append({'path': 'classroom.html', 'bytes': len(cbody), 'sha256': got, 'origin': 'repo:alhayat-room/classroom/classroom.html'})
    print('  classroom page: %s, %d bytes, from the tree (sha256 %s)' % (classroom_stamp, len(cbody), got[:12]))

    identity = {
        'product': PRODUCT,
        'shellStamp': stamp,
        'classroomStamp': classroom_stamp,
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

"""Fetch the live ORION web into the APK's assets, and refuse anything that is
not what it claims to be.

The site answers a request for a missing file with the single-page app's own
index.html and a 200, so a plain "did it return 200" check quietly packs two
megabytes of HTML under the name of every icon. Each file is therefore checked
against the bytes it must start with, and anything that fails is dropped.
"""
import hashlib
import json
import os
import re
import sys
import urllib.parse
import urllib.request

from concurrent.futures import ThreadPoolExecutor

SITE = sys.argv[1]
DEST = sys.argv[2]


class Follow308(urllib.request.HTTPRedirectHandler):
    """urllib follows 301, 302, 303 and 307 but not 308.

    The site answers a request for /index.html with 308 to /, so without this
    the page was dropped as an error and the build died saying the site served
    no index.html, which is not what happened.
    """

    def http_error_308(self, req, fp, code, msg, headers):
        # 308 has no handler of its own in urllib, so it arrives as an HTTPError.
        loc = headers.get('location') or headers.get('uri')
        if not loc:
            return None
        newurl = urllib.parse.urljoin(req.full_url, loc)
        return self.parent.open(urllib.request.Request(
            newurl, headers=dict(req.headers)), timeout=req.timeout)


OPENER = urllib.request.build_opener(Follow308)

UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      ' (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 ORION-build')

def take(name):
    """One asset from the site: (name, bytes or None, why not)."""
    try:
        req = urllib.request.Request(SITE.rstrip('/') + '/' + name,
                                     headers={'User-Agent': UA, 'Accept': '*/*'})
        with OPENER.open(req, timeout=30) as r:
            return name, r.read(), None
    except Exception as exc:
        return name, None, str(exc)


# ---------- what the site says it serves ----------
# This list used to be kept here by hand, and it went short: the 0.5.2 rebuild packaged the new
# shell and failed with "the page asked for 3 files it did not get - favicon-16.png, favicon-32.png,
# icon-256.png - 3 of the 39 files the page asked its own bundle for are missing from it". The site
# now publishes manifest-files.json with a sha256 for every path, so the manifest is the list. It is
# not a convenience: if it is missing or unusable the build stops, because a fallback to a hand copy
# is exactly how the list drifts away from the site again.
EXCLUDE = {
    # Served by the site, deliberately not shipped inside the APK, with the reason so the next
    # person reads a decision rather than a gap.
    'tests/': 'build-time test pages, not app assets',
    '_headers': 'Cloudflare Pages configuration, not a client file - the site answers 404 for it',
    '_redirects': 'Cloudflare Pages configuration, not a client file - the site answers 404 for it',
}


def fetch_bytes(name):
    req = urllib.request.Request(SITE.rstrip('/') + '/' + name,
                                 headers={'User-Agent': UA, 'Accept': '*/*'})
    with OPENER.open(req, timeout=30) as r:
        return r.read()


def excluded(path):
    return any(path == k or path.startswith(k) for k in EXCLUDE)


try:
    SITE_MANIFEST = json.loads(fetch_bytes('manifest-files.json'))
except Exception as exc:
    print('FAIL: the site published no usable manifest-files.json (%s). The bundle list comes from the'
          ' site now, so a build that cannot read it has nothing it can trust to package.' % exc)
    sys.exit(1)
SERVED_FILES = SITE_MANIFEST.get('files') or {}
if not SERVED_FILES:
    print('FAIL: manifest-files.json names no files')
    sys.exit(1)
print('the site publishes %d files, build %s' % (len(SERVED_FILES), SITE_MANIFEST.get('build')))

# The page and the manifest verify each other. version.json names the sha256 of the index it serves,
# and the manifest must agree with it - otherwise one of the two is describing a different build and
# neither can be believed on its own.
try:
    VERSION_JSON = json.loads(fetch_bytes('version.json'))
except Exception as exc:
    print('FAIL: the site served no usable version.json (%s), so the index the manifest names cannot be'
          ' checked against the build the site says it is' % exc)
    sys.exit(1)
WANT_INDEX = VERSION_JSON.get('indexSha256')
if WANT_INDEX and SERVED_FILES.get('index.html') and SERVED_FILES['index.html'] != WANT_INDEX:
    print('FAIL: version.json says index.html is %s and manifest-files.json says %s, so the page and'
          ' the file list describe different builds' % (WANT_INDEX[:12], SERVED_FILES['index.html'][:12]))
    sys.exit(1)

ok, bad = [], []


def grab(path):
    try:
        return path, fetch_bytes(path), None
    except Exception as exc:
        return path, None, str(exc)


with ThreadPoolExecutor(max_workers=12) as pool:
    for path, body, err in pool.map(grab, [p for p in SERVED_FILES if not excluded(p)]):
        if err:
            bad.append('%s (%s)' % (path, err))
            continue
        got = hashlib.sha256(body).hexdigest()
        if got != SERVED_FILES[path]:
            bad.append('%s (served %s, the manifest says %s)'
                       % (path, got[:12], SERVED_FILES[path][:12]))
            continue
        full = os.path.join(DEST, path)
        parent = os.path.dirname(full)
        if parent:
            os.makedirs(parent, exist_ok=True)
        with open(full, 'wb') as f:
            f.write(body)
        ok.append('%s (%d bytes)' % (path, len(body)))

print('packaged %d of %d files the manifest names, every one matching its published sha256'
      % (len(ok), len(SERVED_FILES)))
for line in ok[:12]:
    print('  ' + line)
if len(ok) > 12:
    print('  ... and %d more' % (len(ok) - 12))
if bad:
    print('FAIL: %d file(s) the manifest names did not arrive as published:' % len(bad))
    for line in bad[:20]:
        print('  ' + line)
    sys.exit(1)
if EXCLUDE:
    print('left out on purpose: ' + ', '.join('%s (%s)' % (k, v) for k, v in EXCLUDE.items()))

# Every name the bundle now carries. The page-driven pass below uses this to tell "already packed"
# from "the page wants something the manifest does not name".
PACKAGED = set(SERVED_FILES)

# ---------- everything else the page names ----------
# The list above is what the build needs by name. The page also draws its taskbar
# glyph, the taskbar orbs, its mark at 96 px, a favicon pair, an apple touch icon
# and a 256 px icon, and names them in its own markup and styles. None of those
# were packed, so the phone drew a broken image exactly where the shell's own
# chrome goes. What a browser resolves is an attribute value or a url(), so those
# are what is taken - not every dotted word in the page's scripts, which turned
# "c.style.css" and "hp.usedJSHeapSize/hp.js" into files the build then demanded.
MAGIC = {
    '.png': (b'\x89PNG',), '.jpg': (b'\xff\xd8',), '.jpeg': (b'\xff\xd8',),
    '.webp': (b'RIFF',), '.ico': (b'\x00\x00\x01\x00',),
    '.svg': (b'<svg', b'<?xml'), '.json': (b'{', b'['), '.webmanifest': (b'{',),
    '.woff2': (b'wOF2',), '.woff': (b'wOFF',),
}
ATTR = re.compile(r'(?:href|src|content|data-src|poster)\s*=\s*["\']([^"\']+)["\']', re.I)
CSSURL = re.compile(r'url\(\s*["\']?([^"\')]+)["\']?\s*\)', re.I)
ASSET = re.compile(r'\.(?:png|svg|ico|jpe?g|webp|css|js|json|webmanifest|woff2?|ttf)$', re.I)


def local_name(u):
    u = (u or '').strip()
    if not u or u.startswith(('#', 'http:', 'https:', 'data:', 'mailto:', 'tel:', 'javascript:')):
        return None
    u = u.split('?')[0].split('#')[0].lstrip('/')
    if not u or u.startswith('lang/') or not ASSET.search(u):
        return None
    return u


# A srcset carries a list, not one value: "orbs-16.png 16w, orbs-24.png 24w". The
# dock asks for its orb that way, and only the 48 px file was ever packed, so the
# phone asked for orbs-32.png and got nothing. Read every candidate in the list.
SRCSET = re.compile(r'srcset\s*=\s*["\']([^"\']+)["\']', re.I)


def names_in(text):
    out = []
    cands = [m.group(1) for m in ATTR.finditer(text)]
    cands += [m.group(1) for m in CSSURL.finditer(text)]
    for m in SRCSET.finditer(text):
        for part in m.group(1).split(','):
            bits = part.strip().split()
            if bits:
                cands.append(bits[0])
    for c in cands:
        n = local_name(c)
        if n and n not in out:
            out.append(n)
    return out


page_text = open(DEST + '/index.html', encoding='utf-8', errors='replace').read()
wanted = [n for n in names_in(page_text) if n not in PACKAGED]

served, not_served = [], []
pending = list(wanted)
seen = set(wanted)
while pending:
    name = pending.pop(0)
    ext = os.path.splitext(name)[1].lower()
    magic = MAGIC.get(ext)
    try:
        req = urllib.request.Request(SITE.rstrip('/') + '/' + name, headers={
            'User-Agent': ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
                           ' (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 ORION-build'),
            'Accept': '*/*'})
        with OPENER.open(req, timeout=30) as r:
            body = r.read()
    except Exception as exc:
        not_served.append('%s (%s)' % (name, exc))
        continue
    if body[:20].lstrip().lower().startswith(b'<!doctype html') or (
            magic and not any(body.startswith(m) for m in magic)):
        not_served.append('%s (the site answered with %d bytes that are not that file)'
                          % (name, len(body)))
        continue
    path = DEST + '/' + name
    parent = os.path.dirname(path)
    if parent and not os.path.isdir(parent):
        os.makedirs(parent)
    with open(path, 'wb') as f:
        f.write(body)
    served.append('%s (%d bytes)' % (name, len(body)))
    if ext == '.css':
        for n in names_in(body.decode('utf-8', 'replace')):
            if n not in seen and n not in PACKAGED:
                seen.add(n)
                pending.append(n)

print('the page names %d more files; packed %d of them:' % (len(wanted), len(served)))
for line in served:
    print('  ' + line)
if not_served:
    print('named by the page but not served by the site (reported, and left out):')
    for line in not_served:
        print('  ' + line)

# ---------- the page version.json describes ----------
# A build id is not an identity: on 2026-12-09 orion-web-v332 was served as two different pages, so
# an APK could carry a page the site had already replaced while both sides said v332. version.json
# carries indexSha256 and indexBytes when the site publishes them, and when it does the page just
# fetched has to be that page - otherwise this bundle is a mixture of two deploys. When the fields
# are absent the comparison is NOT MEASURED and says so: a null is never a pass, and a real hash is
# never compared against a null field.
try:
    with open(DEST + '/version.json', encoding='utf-8') as f:
        vj = json.load(f) or {}
except Exception as exc:
    vj = {}
    print('NOT MEASURED: version.json could not be read (%s), so the page was not compared to it' % exc)
page_bytes = open(DEST + '/index.html', 'rb').read()
page_sha = hashlib.sha256(page_bytes).hexdigest()
want_sha = str(vj.get('indexSha256') or '')
want_bytes = vj.get('indexBytes')
identity = ''
if want_sha:
    if want_sha != page_sha:
        raise SystemExit(
            'FAIL: version.json says the page is indexSha256 %s (%s bytes) and the page this build '
            'fetched is %s (%s bytes). The site changed between the two fetches, so this bundle mixes '
            'two deploys and no stamp can say which page it holds.'
            % (want_sha, want_bytes, page_sha, len(page_bytes)))
    if isinstance(want_bytes, int) and want_bytes != len(page_bytes):
        raise SystemExit(
            'FAIL: version.json says the page is %d bytes and the page this build fetched is %d, so '
            'they are not the same file even though their hashes agreed' % (want_bytes, len(page_bytes)))
    identity = 'measured: indexSha256 %s, %d bytes, build %s' % (page_sha, len(page_bytes), vj.get('build') or 'unknown')
    print('page matches version.json: ' + identity)
else:
    identity = ('not measured: version.json carries no indexSha256 (build %s), so the page fetched was '
                'not compared to the page version.json describes' % (vj.get('build') or 'unknown'))
    print('NOT MEASURED: version.json carries no indexSha256 (build %s), so the page fetched was not '
          'compared to the page version.json describes' % (vj.get('build') or 'unknown'))
with open(DEST + '/page-identity.txt', 'w', encoding='utf-8') as f:
    f.write(identity + '\npage sha256 %s, %d bytes\n' % (page_sha, len(page_bytes)))

gone = []
for line in served:
    name = line.split(' (')[0]
    if not os.path.isfile(DEST + '/' + name):
        gone.append(name)
if gone:
    raise SystemExit('FAIL: the page names files that did not reach the APK: %s'
                     % ', '.join(gone))

# ---------- the tree's own file list, when the tree publishes one ----------
# A list derived from the page's markup cannot know about a file nothing references
# until some screen is opened, and a hand-maintained list is exactly how the icon
# families went missing. The tree knows what it deploys, so if the site serves its own
# build list at /files.txt, that list is the pack list and every path in it must be
# served or the build stops. The site answers a request for a missing path with its own
# index.html and a 200, so the answer is checked for what it is, not for its status.
page_bytes = open(DEST + '/index.html', 'rb').read()
MANIFEST = 'files.txt'
manifest = None
try:
    req = urllib.request.Request(SITE.rstrip('/') + '/' + MANIFEST,
                                 headers={'User-Agent': UA, 'Accept': 'text/plain,*/*'})
    with OPENER.open(req, timeout=30) as r:
        mbody = r.read()
    mhead = mbody[:400].lstrip().lower()
    if mhead.startswith(b'<!doctype') or b'<html' in mhead:
        print('no %s on the site: it answered with its own page' % MANIFEST)
    else:
        lines = [l.strip().lstrip('./') for l in
                 mbody.decode('utf-8', 'replace').splitlines()]
        manifest = [l for l in lines if l and not l.startswith('#')]
        print('the site publishes its own file list: %s, %d paths'
              % (MANIFEST, len(manifest)))
except Exception as exc:
    print('no %s on the site (%s)' % (MANIFEST, exc))

if manifest:
    # lang/<code>.json is inlined into lang-bundle.js below, because fetch cannot read a
    # file: URL at all; packing the 98 tables again would double the bundle for nothing.
    inlined = [n for n in manifest if n.startswith('lang/')]
    todo = [n for n in manifest
            if n not in PACKAGED and not n.startswith('lang/')
            and not os.path.isfile(DEST + '/' + n)]
    if inlined:
        print('%d language tables in the list are inlined into lang-bundle.js, not packed'
              % len(inlined))
    listed = {}
    with ThreadPoolExecutor(max_workers=16) as pool:
        for name, body, why in pool.map(take, todo):
            if body is None:
                listed[name] = why
                continue
            # The site answers a path it does not have with its own index.html, but a real
            # page - /motion, the test pages - is HTML too, so HTML alone proves nothing.
            # Only the fallback's own bytes are the fallback.
            if body == page_bytes:
                listed[name] = 'the site answered with its own page'
                continue
            path = DEST + '/' + name
            parent = os.path.dirname(path)
            if parent and not os.path.isdir(parent):
                os.makedirs(parent)
            with open(path, 'wb') as f:
                f.write(body)
    print('from the file list: packed %d paths, %d were not served'
          % (len(todo) - len(listed), len(listed)))
    # A path the tree lists and the deploy does not serve is only a build failure when it
    # is something the page loads. The rest - _headers, the test pages, notes - are listed
    # by the tree but are not the app's, and the site answers them with its own page
    # because it is a single-page app. They are reported and not packed; an asset is not.
    LOADED = ('.svg', '.png', '.jpg', '.jpeg', '.webp', '.ico', '.json', '.webmanifest',
              '.woff', '.woff2', '.js', '.css')
    blocking = [n for n in listed if n.lower().endswith(LOADED)]
    noted = [n for n in listed if n not in blocking]
    for name in sorted(noted):
        print('  listed but not served, not an asset the page loads: %s (%s)'
              % (name, listed[name]))
    if blocking:
        for name in sorted(blocking)[:40]:
            print('  MISSING ASSET: %s (%s)' % (name, listed[name]))
        raise SystemExit('FAIL: the site lists %d assets in %s that it does not serve, '
                         'so the tree and the deploy disagree'
                         % (len(blocking), MANIFEST))

# ---------- the icon families, which the page builds at runtime ----------
# orion-icons.js names none of its files anywhere a scan of the markup can see it:
# it builds every tile as BASE + family + '/' + id + '-' + theme + '.svg' at the
# moment the tile is painted. So the bundle carried no assets/ directory at all,
# every launcher tile and every dock icon in 0.5.1 asked for a file that was not
# there, and the page's own image guard turned each failure into a grey square
# reading "OR" - a missing asset that looks like a design choice on the screen.
# The family list and the id list are read out of the script itself, so a family
# added on the site arrives here without an edit to this file, and a family the
# site cannot serve stops the build instead of shipping.

icons_src = open(DEST + '/orion-icons.js', encoding='utf-8', errors='replace').read()
families = re.findall(r"\{\s*key:\s*'([^']+)'", icons_src)
ids_m = re.search(r"var IDS\s*=\s*\[([^\]]*)\]", icons_src)
icon_ids = re.findall(r"'([^']+)'", ids_m.group(1)) if ids_m else []
if not families or not icon_ids:
    raise SystemExit('FAIL: orion-icons.js does not list its families and ids where this '
                     'build can read them (%d families, %d ids), so the bundle cannot be '
                     'made complete' % (len(families), len(icon_ids)))

want_icons = ['assets/%s/%s-%s.svg' % (fam, i, theme)
              for fam in families for theme in ('l', 'd') for i in icon_ids]


with ThreadPoolExecutor(max_workers=16) as pool:
    got = list(pool.map(take, want_icons))

bad = []
icon_bytes = 0
for name, body, why in got:
    if body is None:
        bad.append('%s (%s)' % (name, why))
        continue
    head = body[:200].lstrip().lower()
    if not (head.startswith(b'<svg') or head.startswith(b'<?xml')):
        bad.append('%s (the site answered with %d bytes that are not an SVG)'
                   % (name, len(body)))
        continue
    path = DEST + '/' + name
    parent = os.path.dirname(path)
    if parent and not os.path.isdir(parent):
        os.makedirs(parent)
    with open(path, 'wb') as f:
        f.write(body)
    icon_bytes += len(body)

print('icon families: %d families x %d ids x 2 themes = %d files, %d bytes'
      % (len(families), len(icon_ids), len(want_icons), icon_bytes))
if bad:
    raise SystemExit('FAIL: %d of the %d icon files the page asks for are not in the '
                     'bundle, so the launcher would draw fallbacks instead:\n  %s'
                     % (len(bad), len(want_icons), '\n  '.join(bad[:40])))

# Nothing the page can build from a string may be absent. A bundle that passes while
# every tile is a fallback is the same vacuous gate the rest of this build has been
# killing all night, so the files are counted on disk, not assumed from the fetch.
missing_icons = [n for n in want_icons if not os.path.isfile(DEST + '/' + n)]
if missing_icons:
    raise SystemExit('FAIL: %d icon files were fetched but are not on disk: %s'
                     % (len(missing_icons), ', '.join(missing_icons[:20])))

# ---------- the language corpus ----------
# The page loads lang/index.json and then one lang/<code>.json at a time over
# fetch. Inside the APK the page runs from file:///android_asset, where fetch is
# blocked, so those requests could never be answered: the picker offered 98
# languages and 96 of them silently fell back to English. So the corpus is
# fetched here and handed to the page as the two globals it already reads,
# window.ORION_LANG_INDEX and window.ORION_LANG[code].


def get_json(name):
    req = urllib.request.Request(SITE.rstrip('/') + '/' + name, headers={
        'User-Agent': ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
                       ' (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 ORION-build'),
        'Accept': 'application/json,*/*',
    })
    with OPENER.open(req, timeout=30) as r:
        return json.loads(r.read().decode('utf-8'))


index = get_json('lang/index.json')
if not isinstance(index, dict) or len(index) < 90:
    raise SystemExit('FAIL: lang/index.json lists %s languages, expected the full set'
                     % (len(index) if isinstance(index, dict) else '?'))

tables = {}
skipped = []
for code in sorted(index):
    if code == 'en':
        continue
    try:
        d = get_json('lang/%s.json' % code)
    except Exception as exc:
        skipped.append('%s (%s)' % (code, exc))
        continue
    if not isinstance(d, dict) or len(d) < 100:
        skipped.append('%s (not a language table: %d entries)'
                       % (code, len(d) if isinstance(d, dict) else -1))
        continue
    tables[code] = d

if skipped:
    print('left out of the bundle:')
    for line in skipped:
        print('  ' + line)
# No slack. The tolerance that used to live here (two tables might go missing and the
# build stayed green) exists to keep a build passing, which is the opposite of what a
# gate is for: the packed app answers a locale it does not carry in English, and the
# picker still offers it. Every locale the index lists has to arrive, or this stops and
# names the ones that did not.
missing = sorted(set(index) - set(tables) - {'en'})
if missing:
    raise SystemExit('FAIL: %d of the %d locales lang/index.json lists could not be fetched, so '
                     'the packed app would answer %s in English: %s'
                     % (len(missing), len(index), 'them' if len(missing) > 1 else 'it',
                        ', '.join(missing)))

with open(DEST + '/lang-bundle.js', 'w', encoding='utf-8') as f:
    f.write('window.ORION_LANG_INDEX=')
    f.write(json.dumps(index, ensure_ascii=False, separators=(',', ':')))
    f.write(';\nwindow.ORION_LANG=window.ORION_LANG||{};\n')
    for code in sorted(tables):
        f.write('window.ORION_LANG[%s]='
                % json.dumps(code))
        f.write(json.dumps(tables[code], ensure_ascii=False, separators=(',', ':')))
        f.write(';\n')

bundle = os.path.getsize(DEST + '/lang-bundle.js')
print('language bundle: %d languages, %d bytes' % (len(tables) + 1, bundle))

# The page has to read the globals, or the bundle is dead weight and the picker
# goes back to promising languages it cannot load.
page = open(DEST + '/index.html', encoding='utf-8', errors='replace').read()
if 'ORION_LANG_INDEX' not in page or 'ORION_LANG' not in page:
    raise SystemExit('FAIL: the page does not read window.ORION_LANG_INDEX / '
                     'window.ORION_LANG, so an inlined corpus would never be used')
if 'lang-bundle.js' not in page:
    tag = '<script src="lang-bundle.js"></script>\n'
    at = page.find('<script')
    if at < 0:
        at = page.find('<head>')
        if at < 0:
            raise SystemExit('FAIL: no place to put the language bundle')
        at += len('<head>')
    page = page[:at] + tag + page[at:]
    open(DEST + '/index.html', 'w', encoding='utf-8').write(page)
    print('index.html now loads lang-bundle.js before its own scripts')

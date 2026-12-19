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


def fault(kind, message, code=1):
    """Refuse, and say which fault it was to the machine that called this - not only to a person.

    The desktop wrapper used to classify a failure by grepping this file's output for three sentences.
    On 2026-12-19 those sentences had long since changed, so every failure fell through to "the fetcher
    exited without saying which files it compared" - and said it while this file had printed all 29 paths
    it refused, on the next line. A report carried in prose breaks silently when the prose changes, and
    the reader then chases the wrong thing, which is what cost a day and a half of desktop legs.

    So every refusal ends with one line a caller can read without reading English:

        FETCH-FAULT {"fault": "...", "exit": N, "summary": "..."}

    The human sentences stay exactly as they were for whoever reads the log. The exit code keeps its old
    meaning - 1 for a finding about the site or the bundle, 3 for could-not-run - so nothing that already
    reads the code changes behaviour.
    """
    print(message)
    print('FETCH-FAULT ' + json.dumps({'fault': kind, 'exit': code,
                                      'summary': message.splitlines()[0][:400]}))
    sys.exit(code)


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
    """One asset from the site: (name, bytes or None, why not, kind).

    THE SAME SPLIT grab() MAKES, because the icon pass needed it and did not have it: run 49383830306 failed
    step 9 with "FAIL: 1 of the 728 icon files the page asks for are not in the bundle" and the one file's
    reason was "(urlopen error [SSL: UNEXPECTED_EOF_WHILE_READING] ...)" - a dropped connection reported as a
    defect in the bundle, taking the whole build down before the gate ran. A 404 is a finding about the site;
    a connection that was cut is a could-not-measure. Retried once, like the manifest pass.
    """
    for attempt in (1, 2):
        try:
            req = urllib.request.Request(SITE.rstrip('/') + '/' + name,
                                         headers={'User-Agent': UA, 'Accept': '*/*'})
            with OPENER.open(req, timeout=30) as r:
                return name, r.read(), None, None
        except urllib.error.HTTPError as exc:
            return name, None, 'HTTP %s' % exc.code, 'http'
        except Exception as exc:
            last = str(exc)
            if attempt == 2:
                return name, None, '%s (retried once, the same answer)' % last, 'transport'
    return name, None, 'unreachable', 'transport'  # not reached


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


FINAL_URL = {}


def fetch_bytes_from(base, name):
    req = urllib.request.Request(base.rstrip('/') + '/' + name,
                                 headers={'User-Agent': UA, 'Accept': '*/*'})
    with OPENER.open(req, timeout=30) as r:
        return r.read()


def fetch_bytes(name):
    req = urllib.request.Request(SITE.rstrip('/') + '/' + name,
                                 headers={'User-Agent': UA, 'Accept': '*/*'})
    with OPENER.open(req, timeout=30) as r:
        body = r.read()
        # Where the request actually landed. A path Pages answers with a clean-URL redirect is served
        # somewhere else, and its bytes cannot be compared with a pin for the path that was asked for.
        try:
            FINAL_URL[name] = r.geturl()
        except Exception:
            pass
        return body


# What a bundle leaves out lives in one place: tools/release/fetch_rules.py, which every product's
# fetcher imports. Documentation is the rule that put it there - on 12 December ORION 0.5.4's mac and
# linux legs refused with "carries more than one build stamp" because the site's BUILD-NOTES.md
# explains the stamp with a literal ellipsis and the fetcher had copied the note into the package.
# THE SAME SPLIT AT THE FIRST FETCH. A site that answers 404 for its own manifest is a finding about the site;
# a connection that is cut is not, and reporting it as one takes the whole build down for a network hiccup.
try:
    SITE_MANIFEST = json.loads(fetch_bytes('manifest-files.json'))
except urllib.error.HTTPError as exc:
    fault('site_manifest_unreadable',
          'FAIL: the site does not serve a usable manifest-files.json (HTTP %s). The bundle list comes from the'
          ' site, so a build that cannot read it has nothing it can trust to package.' % exc.code)
except ValueError as exc:
    fault('site_manifest_unreadable',
          'FAIL: the site served a manifest-files.json that is not JSON (%s), so the bundle list cannot be read.'
          % exc)
except Exception as exc:
    fault('could_not_run',
          'COULD-NOT-RUN: the site\'s manifest-files.json could not be fetched (%s), so whether the bundle'
          ' matches what is published was not measured. This is a transport failure, not a difference.' % exc, 3)
SERVED_FILES = SITE_MANIFEST.get('files') or {}
if not SERVED_FILES:
    fault('site_manifest_empty', 'FAIL: manifest-files.json names no files')
print('the site publishes %d files, build %s' % (len(SERVED_FILES), SITE_MANIFEST.get('build')))

# The page and the manifest verify each other. version.json names the sha256 of the index it serves,
# and the manifest must agree with it - otherwise one of the two is describing a different build and
# neither can be believed on its own.
try:
    VERSION_JSON = json.loads(fetch_bytes('version.json'))
except Exception as exc:
    fault('page_manifest_disagree',
          'FAIL: the site served no usable version.json (%s), so the index the manifest names cannot be'
          ' checked against the build the site says it is' % exc)
WANT_INDEX = VERSION_JSON.get('indexSha256')
if WANT_INDEX and SERVED_FILES.get('index.html') and SERVED_FILES['index.html'] != WANT_INDEX:
    fault('page_manifest_disagree',
          'FAIL: version.json says index.html is %s and manifest-files.json says %s, so the page and'
          ' the file list describe different builds' % (WANT_INDEX[:12], SERVED_FILES['index.html'][:12]))

ok, bad, stale_pin, redirect_pin = [], [], [], []


def grab(path):
    # A TRANSPORT ERROR IS NOT A FINDING ABOUT THE SITE. Run 49343513372 (2026-12-14) failed this gate with
    # "1 file(s) the manifest names did not arrive as published: lang/haw.json (urlopen error [SSL:
    # UNEXPECTED_EOF_WHILE_READING])" - the file was there, the connection was cut - and the step reported it in
    # the same words it uses for a file that arrived with the wrong bytes. That took the whole ORION build down
    # with it, including the rows that would have measured the app. A fetch that fails is retried once here and
    # then reported as a could-not-measure; only a 404 (the site does not serve a file its manifest names) and a
    # hash that disagrees are findings about the site.
    for attempt in (1, 2):
        try:
            return path, fetch_bytes(path), None, None
        except urllib.error.HTTPError as exc:
            return path, None, 'HTTP %s' % exc.code, 'http'
        except Exception as exc:
            last = str(exc)
            if attempt == 2:
                return path, None, '%s (retried once, the same answer)' % last, 'transport'
    return path, None, 'unreachable', 'transport'  # not reached


bad = []
unreachable = []
with ThreadPoolExecutor(max_workers=12) as pool:
    for path, body, err, kind in pool.map(grab, [p for p in SERVED_FILES if not excluded(p)]):
        if err and kind == 'transport':
            unreachable.append('%s (%s)' % (path, err))
            continue
        if err:
            bad.append('%s (%s)' % (path, err))
            continue
        got = hashlib.sha256(body).hexdigest()
        if got != SERVED_FILES[path]:
            # version.json is the one file the site rewrites AFTER it writes its own manifest: the
            # release step puts the notes into it, so the manifest's pin for it is one build behind from
            # then on. On 10 Dec that read as "1 file(s) the manifest names did not arrive as published:
            # version.json (served 6af4f0a41ee3, the manifest says 8f7f6b24db83)" and stopped ORION's
            # build for a file that was live, valid and newer than the pin. A pin that is behind is a
            # fact about the pin, and it says so now instead of accusing the site. The page is still
            # held to the manifest: the served version.json must name the index.html the manifest names,
            # and when it does not, this is a failure exactly as before.
            if path == 'version.json':
                try:
                    live = json.loads(body)
                except Exception:
                    live = None
                want_index = live.get('indexSha256') if isinstance(live, dict) else None
                man_index = SERVED_FILES.get('index.html')
                if (isinstance(live, dict) and live.get('build')
                        and want_index and man_index and want_index == man_index):
                    stale_pin.append(
                        '%s (the manifest pin is behind the live build: the manifest says %s, the site '
                        'serves %s for build %s, and that version.json names the same index.html the '
                        'manifest does, so the page and the build agree and only the pin is old)'
                        % (path, SERVED_FILES[path][:12], got[:12], live.get('build')))
                    full = os.path.join(DEST, path)
                    parent = os.path.dirname(full)
                    if parent:
                        os.makedirs(parent, exist_ok=True)
                    with open(full, 'wb') as f:
                        f.write(body)
                    ok.append('%s (%d bytes, newer than the manifest pin)' % (path, len(body)))
                    continue
            # build.json is written after the manifest too - it describes the tree the manifest lists,
            # so it cannot be in it. Its own content is the check instead of a byte match: it must name
            # the index.html the manifest pins, the build the manifest is, and the number of files the
            # manifest lists. A build.json that disagrees with any of those is a failure as before.
            if path == 'build.json':
                try:
                    live = json.loads(body)
                except Exception:
                    live = None
                man_index = SERVED_FILES.get('index.html')
                man_build = str(SITE_MANIFEST.get('build') or '')
                if (isinstance(live, dict)
                        and live.get('digest') == man_index
                        and str(live.get('stamp') or '') == man_build
                        and live.get('files') == len(SERVED_FILES)):
                    stale_pin.append(
                        '%s (the manifest pin is behind the live file: the manifest says %s, the site '
                        'serves %s, and that build.json names the same index.html digest (%s), the same '
                        'build (%s) and the same %d files the manifest lists, so it describes this tree '
                        'and only the pin is old)'
                        % (path, SERVED_FILES[path][:12], got[:12], (man_index or '')[:12], man_build,
                           len(SERVED_FILES)))
                    full = os.path.join(DEST, path)
                    parent = os.path.dirname(full)
                    if parent:
                        os.makedirs(parent, exist_ok=True)
                    with open(full, 'wb') as f:
                        f.write(body)
                    ok.append('%s (%d bytes, newer than the manifest pin)' % (path, len(body)))
                    continue
            # A path Pages answers with a clean-URL redirect (auth/index.html -> /auth/) is served at
            # its directory URL, so no request can return that file's own bytes and the manifest's pin
            # for it can never be met. That is a fact about the URL, not a licence: the redirect must
            # be the clean-URL one for this same path, and the page served there must be a real page.
            final = FINAL_URL.get(path) or ''
            clean = SITE.rstrip('/') + '/' + path[:-len('index.html')]
            if (path.endswith('/index.html') and final and final.rstrip('/') == clean.rstrip('/')
                    and len(body) > 512 and b'<' in body[:2048]):
                redirect_pin.append(
                    '%s (Pages answers this path with a clean-URL redirect to %s, so the file is served '
                    'at its directory URL: the manifest says %s and the page served there is %s, %d bytes. '
                    'The bundle carries what the deployment serves at that URL; the pin for this path '
                    'cannot be met by any request and is not evidence about the site)'
                    % (path, final, SERVED_FILES[path][:12], got[:12], len(body)))
                full = os.path.join(DEST, path)
                parent = os.path.dirname(full)
                if parent:
                    os.makedirs(parent, exist_ok=True)
                with open(full, 'wb') as f:
                    f.write(body)
                ok.append('%s (%d bytes, served at %s)' % (path, len(body), final))
                continue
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

print('packaged %d of %d files the manifest names (%d matched their published sha256, %d are newer '
      'than their pin, %d are served at a clean-URL redirect)'
      % (len(ok), len(SERVED_FILES), len(ok) - len(stale_pin) - len(redirect_pin), len(stale_pin),
         len(redirect_pin)))
for line in ok[:12]:
    print('  ' + line)
if len(ok) > 12:
    print('  ... and %d more' % (len(ok) - 12))
for line in stale_pin:
    print('  ' + line)
for line in redirect_pin:
    print('  ' + line)
if bad:
    _lines = '\n  '.join(bad[:20])
    fault('manifest_files_missing',
          'FAIL: %d file(s) the manifest names did not arrive as published:\n  %s' % (len(bad), _lines))
if unreachable:
    fault('could_not_run',
          'COULD-NOT-RUN: %d file(s) the manifest names could not be fetched from the live site, so whether the '
          'bundle matches what is published was not measured. These are transport failures, not differences:'
          '\n  %s' % (len(unreachable), '\n  '.join(unreachable[:20])), 3)
# Whatever this fetcher leaves out, it says so: an exclusion that says nothing is how a file goes
# missing for a month without anyone noticing. The rule itself is in tools/release/fetch_rules.py.
report_exclusions(sorted(set(SERVED_FILES) | set(EXCLUDE)))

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

# ---------- the pack list, which is the manifest and nothing else ----------
# A list derived from the page's markup cannot know about a file nothing references until some
# screen is opened, and a hand-maintained list is exactly how the icon families went missing.
page_bytes = open(DEST + '/index.html', 'rb').read()
# This used to read a second list, /files.txt, that the tree also publishes. Two lists are the same
# defect one step removed: the manifest already names every path with its hash, so the pack list comes
# from it and nothing else. The read is retired rather than kept as a cross-check nobody would notice
# diverging.
manifest = sorted(SERVED_FILES)
print('the pack list is the manifest: %d paths, of which %d are language tables'
      % (len(manifest), len([n for n in manifest if n.startswith('lang/')])))

if manifest:
    # lang/<code>.json ships as files and the page fetches them on demand; nothing is inlined.
    inlined = [n for n in manifest if n.startswith('lang/')]
    todo = [n for n in manifest
            if n not in PACKAGED and not n.startswith('lang/')
            and not os.path.isfile(DEST + '/' + n)]
    if inlined:
        print('%d language tables ship as files; the page fetches the one it needs' % len(inlined))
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

# A FAMILY THAT RESOLVES ITS OWN PATHS IS ASKED FOR ITS OWN PATHS. Until 2026-12-18 this list was
# assets/<family>/<id>-<theme>.svg for every family, and the ORBIT family ('orion') is the one family that
# answers through a resolver instead: orion-icons.js's entry for it reads
#   src: function (base, id) { return base + 'icons5/svg/' + id + '-idle' + SVGEXT; }
# so the page has never asked for assets/orion/*.svg and those files do not exist. The build asked anyway, got
# 404 for all of them, and refused the shell: ORBIT desktop 0.5.8 died at "Fetch the live shell" on a path the
# product never requests, which is the same shape as a gate that fails a correct tree. The resolver's template
# is read here and used instead, so the bundle is asked for what the page will actually load.
SRC_TPL = re.compile(
    r"src:\s*function\s*\(\s*base\s*,\s*id\s*\)\s*\{\s*return\s+base\s*\+\s*'([^']*)'\s*\+\s*id\s*\+\s*'([^']*)'")
# A family that also takes the theme and names its files with it. The ORBIT 'ink' row borrows another
# family's directory and needs the theme in the file name:
#   src: function (base, id, theme) { return base + 'orion/' + id + '-' + theme + SVGEXT; }
# This reader refused that shape on 2026-12-19 ("resolves its own file paths with a src() this build cannot
# read") rather than guess a path, which was right - so the reader learns the shape instead. The tail may be
# a quoted extension or a named constant; SVGEXT is the one the page defines, and an unknown name still
# refuses rather than guessing.
SRC_TPL_THEME = re.compile(
    r"src:\s*function\s*\(\s*base\s*,\s*id\s*,\s*theme\s*\)\s*\{\s*return\s+base\s*\+\s*'([^']*)'"
    r"\s*\+\s*id\s*\+\s*'([^']*)'\s*\+\s*theme\s*\+\s*(?:'([^']*)'|([A-Za-z_$][\w$]*))")
EXT_CONSTS = {'SVGEXT': '.svg'}
# The family list is read as a list: the blocks are cut inside the FAMILIES array, so the last family cannot
# run on into the API object below it and be judged by a src() that belongs to the resolver, not to it.
_arr = re.search(r"FAMILIES\s*=\s*\[", icons_src)
_scan = icons_src[_arr.end():] if _arr else icons_src
if _arr:
    _depth, _end = 1, len(_scan)
    for _i, _c in enumerate(_scan):
        if _c == '[':
            _depth += 1
        elif _c == ']':
            _depth -= 1
            if _depth == 0:
                _end = _i
                break
    _scan = _scan[:_end]
family_paths = []
# families whose file name carries the theme: (key, prefix, mid, tail, ids)
theme_family_paths = []
for m in re.finditer(r"\{\s*key:\s*'([^']+)'", _scan):
    key = m.group(1)
    block = _scan[m.start():]
    nxt = re.search(r"\{\s*key:\s*'", block[1:])
    if nxt:
        block = block[:nxt.start() + 1]
    # A family may declare the ids it carries, and then those are the ids to ask for. The ORBIT family does,
    # and the global IDS list includes the installed programs (prism, cortex, eon, forge, sentrix, redline),
    # which draw their own marks inline rather than from this pack. Asking for them by the family's template
    # found six more files nobody requests - the same defect one level down, so the family's own list wins.
    ids_here = icon_ids
    ids_m2 = re.search(r"ids:\s*\[([^\]]*)\]", block)
    if ids_m2:
        own = re.findall(r"'([^']+)'", ids_m2.group(1))
        if own:
            ids_here = own
    else:
        # A FAMILY MAY NAME ITS ID LIST INSTEAD OF WRITING IT OUT, and until 2026-12-19 that shape fell back
        # to the global IDS. The four face packs declare `ids: FACE_IDS` - the twenty system apps they carry -
        # so this build asked each of them for the eight company programs too, and 8 ids x 2 themes x 4 faces
        # is the 64 "missing icons" that stopped ORION 0.6.1 twice. The page never asks for those: html()
        # returns '' for an id its family does not carry, and ORBIT draws its own mark instead. The constant
        # is read from the script, so a family that names its list is asked for its own list.
        named = re.search(r"ids:\s*([A-Za-z_$][\w$]*)", block)
        if named:
            const = re.search(r"var\s+%s\s*=\s*\[([^\]]*)\]" % re.escape(named.group(1)), icons_src)
            if const:
                own = re.findall(r"'([^']+)'", const.group(1))
                if own:
                    ids_here = own
    tpl = SRC_TPL.search(block)
    tpl_theme = SRC_TPL_THEME.search(block)
    if tpl_theme and not tpl:
        prefix_t, mid_t, tail_q, tail_name = tpl_theme.group(1), tpl_theme.group(2), tpl_theme.group(3), tpl_theme.group(4)
        tail = tail_q if tail_q is not None else EXT_CONSTS.get(tail_name or '')
        if tail is None:
            raise SystemExit('FAIL: family %r names its files with a src() whose extension is the constant %r, '
                             'which this build does not know. Add it to EXT_CONSTS rather than guessing .svg.'
                             % (key, tail_name))
        theme_family_paths.append((key, prefix_t, mid_t, tail, ids_here))
        continue
    if not tpl and re.search(r"src:\s*function", block):
        raise SystemExit('FAIL: family %r resolves its own file paths with a src() this build cannot read, so '
                         'what the page will ask for is unknown. Refusing rather than guessing the generic '
                         'assets/<family>/<id>-<theme>.svg path, which is how this build asked for 40 files '
                         'that do not exist.' % key)
    if tpl:
        prefix, suffix = tpl.group(1), tpl.group(2)
        if not suffix.endswith('.svg'):
            suffix += '.svg'
        family_paths.append((key, prefix, suffix, True, ids_here))
    else:
        family_paths.append((key, '%s/' % key, None, False, ids_here))

want_icons = []
seen_icons = set()
for fam, prefix, mid, tail, ids_here in theme_family_paths:
    for i in ids_here:
        for theme in ('l', 'd'):
            n = 'assets/%s%s%s%s%s' % (prefix, i, mid, theme, tail)
            if n not in seen_icons:
                seen_icons.add(n)
                want_icons.append(n)

for fam, prefix, suffix, resolved, ids_here in family_paths:
    for i in ids_here:
        names = ['assets/%s%s%s' % (prefix, i, suffix)] if resolved else \
                ['assets/%s%s-%s.svg' % (prefix, i, theme) for theme in ('l', 'd')]
        for n in names:
            if n not in seen_icons:
                seen_icons.add(n)
                want_icons.append(n)

# THE COMPANY PROGRAMS ARE NOT IN THE FACE PACKS, BY DESIGN. The four face packs carry the twenty system apps;
# the eight installed programs (legal, lucid, prism, cortex, eon, forge, sentrix, redline) are not in them and
# are not meant to be - html() returns '' for an id a family does not carry, and the shell draws the mark from
# assets/orion instead, which carries all twenty-eight. So an id no pack declares is checked once, where the
# shell actually looks for it, rather than demanded of every pack. Measured 2026-12-19: assets/orion/legal-l.svg
# answers 200 and assets/face-win/legal-l.svg answers 404, and a 404 on a URL no screen asks for is not a hole.
covered = set()
for _fam, _prefix, _mid, _tail, _ids in theme_family_paths:
    covered |= set(_ids)
for _fam, _prefix, _suffix, _resolved, _ids in family_paths:
    covered |= set(_ids)
for _i in icon_ids:
    if _i in covered:
        continue
    for _theme in ('l', 'd'):
        _n = 'assets/orion/%s-%s.svg' % (_i, _theme)
        if _n not in seen_icons:
            seen_icons.add(_n)
            want_icons.append(_n)


def _site_status(name, why):
    """A refused icon, with the one fact that says whose fault it is.

    Whether the site's own manifest names the path decides which of two very different things happened: a
    file the site lists and does not serve (the site is serving less than it says), or a path no manifest
    ever named (this build asked for a file the shell never published). Measured 2026-12-19: 29 404s on
    assets/face-*/{forge,sentrix,redline,legal,lucid,prism,cortex,eon}-*.svg, none of which had ever been in
    the tree or in a manifest, killed every ORION desktop leg for a day and a half and read as the site
    being broken. The fetch refuses either way; the line now says which one it is.
    """
    if name in SERVED_FILES:
        return ('%s (%s; the site\'s manifest names this path, so the site is serving less than it lists)'
                % (name, why))
    return ('%s (%s; the site\'s manifest does not name this path, so the page asks for a file the site never '
            'published)' % (name, why))


with ThreadPoolExecutor(max_workers=16) as pool:
    got = list(pool.map(take, want_icons))

bad = []

unreachable = []
unreachable_icons = []
icon_bytes = 0
for name, body, why, kind in got:
    if body is None:
        if kind == 'transport':
            unreachable_icons.append('%s (%s)' % (name, why))
        else:
            bad.append(_site_status(name, why))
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
    fault('icons_missing',
          'FAIL: %d of the %d icon files the page asks for are not in the '
          'bundle, so the launcher would draw fallbacks instead:\n  %s'
          % (len(bad), len(want_icons), '\n  '.join(bad[:40])))

# Nothing the page can build from a string may be absent. A bundle that passes while
# every tile is a fallback is the same vacuous gate the rest of this build has been
# killing all night, so the files are counted on disk, not assumed from the fetch.
if unreachable_icons:
    fault('could_not_run',
          'COULD-NOT-RUN: %d of the %d icon files the page asks for could not be fetched from the live site, so '
          'whether the bundle carries them was not measured. These are transport failures, not differences:'
          '\n  %s' % (len(unreachable_icons), len(want_icons), '\n  '.join(unreachable_icons[:20])), 3)

missing_icons = [n for n in want_icons if not os.path.isfile(DEST + '/' + n)]
if missing_icons:
    fault('icons_not_on_disk',
          'FAIL: %d icon files were fetched but are not on disk: %s'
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

# The tables are NOT inlined any more. They used to be, and the bundle was 4,978,825 bytes of 98
# languages injected as a blocking <script> before the app's own first script - five megabytes parsed
# on every launch, on a phone, for ninety-seven languages nobody had chosen. The page already has the
# lazy path: langLoad() resolves 'en' from the key text, uses window.ORION_LANG[code] when it is
# there, and otherwise fetches lang/<code>.json, falling back to English if that fails. Every one of
# those files is in the manifest and therefore in the bundle, so the fetch is a local read.
packed_langs = [n for n in SERVED_FILES if n.startswith('lang/') and n.endswith('.json')]
missing_files = sorted(set(index) - {n[len('lang/'):-len('.json')] for n in packed_langs} - {'en'})
if missing_files:
    raise SystemExit('FAIL: %d of the %d locales lang/index.json lists have no file in the bundle, so '
                     'the packed app would answer %s in English: %s'
                     % (len(missing_files), len(index), 'them' if len(missing_files) > 1 else 'it',
                        ', '.join(missing_files)))
lang_bytes = sum(os.path.getsize(os.path.join(DEST, n)) for n in packed_langs if os.path.isfile(os.path.join(DEST, n)))
print('language tables: %d packs in the bundle as files, %d bytes total, none inlined into a blocking'
      ' script' % (len(packed_langs), lang_bytes))

# The page has to have the lazy loader, or the packs in the bundle are never read.
page = open(DEST + '/index.html', encoding='utf-8', errors='replace').read()
if 'langLoad' not in page:
    raise SystemExit('FAIL: the packaged page has no langLoad(), so the language packs in the bundle '
                     'would never be read and every locale would answer in English')
if 'lang-bundle.js' in page:
    raise SystemExit('FAIL: the packaged page still asks for lang-bundle.js, which is no longer built - '
                     'a blocking five-megabyte script before the first paint is what this changed')
print('the page loads its packs on demand through langLoad(); no language bundle is injected')

# The fetch record the desktop readback checks a package against. The site publishes no immutable
# deployment address - build.json and version.json name a build and a digest, and the commit-hash
# subdomain Cloudflare would serve it at answers 404 - so this records the alias it actually read and
# says so. The tree identity is the per-file sha256 list in the record itself, which is stronger than
# any digest the site could publish about it.
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'tools', 'release'))
from fetch_record import write_record  # noqa: E402

# The deployment the alias resolved to, when the caller knows it: Cloudflare serves every deployment at
# <deployment-id>.<project>.pages.dev, and that address does not move. It cannot be discovered from the
# site - build.json and version.json name a build and a digest but no id, and no response header carries
# one (checked) - so it arrives as an argument, and is accepted only after proving that address serves
# the same index.html this run fetched. An id that does not answer with these bytes is not recorded.
DEPLOYMENT = None
if '--deployment' in sys.argv:
    i = sys.argv.index('--deployment')
    DEPLOYMENT = (sys.argv[i + 1] if i + 1 < len(sys.argv) else '').strip().rstrip('/')
    if not DEPLOYMENT:
        raise SystemExit('FAIL: --deployment was given with no address')
    if '://' not in DEPLOYMENT:
        # Cloudflare serves a deployment at the first segment of its id, not the whole UUID: the id
        # 6b95e388-6d01-4a91-94c0-d7e3de06317f answers at 6b95e388.<project>.pages.dev, and the full
        # UUID there is a 404. Take the short form and let the byte proof below decide whether it is real.
        short = DEPLOYMENT.split('-')[0] if '-' in DEPLOYMENT and '/' not in DEPLOYMENT else DEPLOYMENT
        DEPLOYMENT = 'https://%s.%s' % (short, urllib.parse.urlparse(SITE).netloc)
    served = fetch_bytes_from(DEPLOYMENT, 'index.html')
    fetched = open(os.path.join(DEST, 'index.html'), 'rb').read()
    if served != fetched:
        raise SystemExit('FAIL: %s does not serve the index.html this run fetched from %s, so it is not '
                         'the deployment these bytes came from and it will not be recorded'
                         % (DEPLOYMENT, SITE))
    print('deployment: %s serves the same index.html as %s (%d bytes), so the record can name it'
          % (DEPLOYMENT, SITE, len(served)))

write_record(DEST, 'ORION', SITE_MANIFEST.get('build'), DEPLOYMENT or SITE,
             extra={'addressKind': 'deployment' if DEPLOYMENT else 'alias',
                    'alias': SITE if DEPLOYMENT else None})

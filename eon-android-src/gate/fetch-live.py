"""Take EON's live web into the Android tree, and refuse anything that is not the
bytes this build was pinned to.

Why this exists: the tree in eon-android-src/www is a copy, and a copy drifts. The
published 1.12.7 APK carried a 1,564-byte index.html with no build stamp while the
live shell was 25 KB. The build takes the live bytes here, checks every file the
page resolves, and stops on the first byte that is not the payload it was told to
ship.

Usage: fetch-live.py <site> <dest dir>
"""
import hashlib
import json
import os
import re
import sys
import urllib.parse
import urllib.request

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

SITE = sys.argv[1].rstrip('/')
DEST = sys.argv[2]

# The payload is whatever the site is serving when the build runs: the site is
# deployed to more than once an evening, and a hard pin went stale inside ten
# minutes on 2026-12-07 (index.html 9a4d011b at 20:32, b58932da at 20:35). What
# the build owes instead is that the page it packages is byte-for-byte the page it
# fetched, with the same build stamp, and that both hashes are printed so the
# release notes and the reader can see which payload shipped. An explicit pin is
# still honoured when one is passed in EON_PIN_INDEX / EON_PIN_EON_JS /
# EON_PIN_EON_CSS, for a build that must reproduce a known payload.
PIN = {n: os.environ.get('EON_PIN_' + n.upper().replace('.', '_'))
       for n in ('index.html', 'eon.js', 'eon.css')}
PIN = {k: v for k, v in PIN.items() if v}
# THE WIDTH COMES FROM THE ONE DECLARATION, NOT FROM THIS FILE. It was typed as 8 here and as 12 in
# gate-common/release-notes.sh, so a product could not satisfy both: EON 1.12.37 built both legs green and
# finalize refused its 8-hex id, and when the product was moved to 12 hex this line refused the same id as
# "not eight hex digits" and killed both legs of 1.12.38. tools/release/content-id.json holds the number and
# the reason; this reads it, and a refusal names the number it got, the number it wanted, and that file.
def _content_id_hex():
    import os
    here = os.path.dirname(os.path.abspath(__file__))
    path = os.path.join(here, '..', '..', 'tools', 'release', 'content-id.json')
    with open(path, encoding='utf-8') as fh:
        return json.load(fh)['hex'], path


CONTENT_ID_HEX, CONTENT_ID_FILE = _content_id_hex()
FP_RE = re.compile(r'^[0-9a-f]{%d}$' % CONTENT_ID_HEX)

# The two files that exist only in the Android copy: the page loads
# native-shim.js, and splash.css is the launch surface. Neither is on the site.
ANDROID_ONLY = {'native-shim.js', 'splash.css'}

MAGIC = {
    '.png': (b'\x89PNG',), '.jpg': (b'\xff\xd8',), '.jpeg': (b'\xff\xd8',),
    '.webp': (b'RIFF',), '.ico': (b'\x00\x00\x01\x00',),
    '.svg': (b'<svg', b'<?xml'), '.json': (b'{', b'['), '.webmanifest': (b'{',),
    '.woff2': (b'wOF2',), '.woff': (b'wOFF',),
}
ATTR = re.compile(r'(?:href|src|content|data-src|poster)\s*=\s*["\']([^"\']+)["\']', re.I)
CSSURL = re.compile(r'url\(\s*["\']?([^"\')]+)["\']?\s*\)', re.I)
ASSET = re.compile(r'\.(?:png|svg|ico|jpe?g|webp|mp4|css|js|json|webmanifest|woff2?|ttf)$', re.I)


class Follow308(urllib.request.HTTPRedirectHandler):
    def http_error_308(self, req, fp, code, msg, headers):
        loc = headers.get('location') or headers.get('uri')
        if not loc:
            return None
        return self.parent.open(urllib.request.Request(
            urllib.parse.urljoin(req.full_url, loc), headers=dict(req.headers)))


OPENER = urllib.request.build_opener(Follow308)
UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 EON-build')


def fetch(name):
    req = urllib.request.Request(SITE + '/' + name,
                                 headers={'User-Agent': UA, 'Accept': '*/*'})
    with OPENER.open(req, timeout=30) as r:
        return r.read()


def local_name(u):
    u = (u or '').strip()
    if not u or u.startswith(('#', 'http:', 'https:', 'data:', 'mailto:', 'tel:', 'javascript:')):
        return None
    u = u.split('?')[0].split('#')[0].lstrip('/')
    if not u or not ASSET.search(u):
        return None
    return u


def names_in(text):
    out = []
    for m in list(ATTR.finditer(text)) + list(CSSURL.finditer(text)):
        n = local_name(m.group(1))
        if n and n not in out:
            out.append(n)
    return out


def stamp_mismatch(expect, build_id, fingerprint):
    """The message a dispatch gets when the stamp it was told to ship is not the live build id.

    The first version of this said "the site is serving build 0.85, this build was asked to ship
    647fc7d2" - a sentence that reads as though 647fc7d2 were a build id, when 647fc7d2 is the
    content fingerprint printed on the line above it. The dispatch that hit it (run 48263316863)
    had passed the fingerprint in expect_stamp, and the message never said so: it cost a full
    build run to find out. Name the value that arrived, name the value that was wanted, and when
    the value that arrived is the live fingerprint (or looks like one), say that it looks like the
    fingerprint was passed. Returns None when the stamp agrees, so a caller can tell the two apart.
    """
    if not expect or expect == build_id:
        return None
    msg = 'FAIL: expect_stamp %r does not match the live build id %r' % (expect, build_id)
    if expect == fingerprint:
        msg += ('; the live content fingerprint is %r, which looks like the fingerprint was passed '
                'instead of the build id' % fingerprint)
    elif FP_RE.match(expect):
        msg += ('; expect_stamp is %d hex digits, the shape of a content fingerprint and not of a '
                'build id like %r; the live content fingerprint is %r' % (CONTENT_ID_HEX, build_id, fingerprint))
    return msg + '; nothing was written'


def main():
    page = fetch('index.html')
    got = {'index.html': page}

    have = hashlib.sha256(page).hexdigest()
    if 'index.html' in PIN and have != PIN['index.html']:
        raise SystemExit('FAIL: the live index.html is not the pinned payload: '
                         'served sha256 %s, pinned %s' % (have, PIN['index.html']))
    html = page.decode('utf-8', 'replace')
    build_m = re.search(r'<meta name="build" content="([^"]*)">', html)
    fp_m = re.search(r'<meta name="fingerprint" content="([^"]*)">', html)
    # The site keeps two things apart on purpose, and its own tests assert the split: the BUILD ID
    # ("0.83") is the release counter from VERSION.json, and the CONTENT FINGERPRINT ("6433b89c") is
    # eight hex digits of a hash over the bytes the shell loads. Gluing them into one meta made a
    # fingerprint look like a build identity - tools/sync-builds.mjs says exactly that in its own
    # comment - so this gate reads both and holds each to its own source: the id to the build the
    # site's own /version.json publishes, the fingerprint to the fingerprint that same document
    # publishes. Two served documents agreeing is stricter than one string matching a shape, and it
    # needs no change to the site and no deploy.
    if not build_m:
        raise SystemExit('FAIL: the live page carries no build id (<meta name="build">), so the APK '
                         'could not prove which payload it was built from')
    if not fp_m:
        raise SystemExit('FAIL: the live page carries no content fingerprint '
                         '(<meta name="fingerprint">), so nothing ties the page to the bytes it loads')
    build_id = build_m.group(1).strip()
    fingerprint = fp_m.group(1).strip()
    if not build_id:
        raise SystemExit('FAIL: the live page carries an empty build id')
    if not FP_RE.match(fingerprint):
        raise SystemExit('FAIL: the live page carries content fingerprint %r, which is %d hex '
                         'character(s) and the content-id width declared in %s is %d'
                         % (fingerprint, len(fingerprint), CONTENT_ID_FILE, CONTENT_ID_HEX))
    try:
        version_bytes = fetch('version.json')
        live_version = json.loads(version_bytes.decode('utf-8', 'replace'))
    except Exception as exc:
        raise SystemExit('FAIL: the site served no readable /version.json (%s), so the page\'s stamp '
                         'cannot be held to anything' % exc)
    if live_version.get('build') != build_id:
        raise SystemExit('FAIL: the page says build %r and /version.json says %r; the two must agree'
                         % (build_id, live_version.get('build')))
    if live_version.get('fingerprint') != fingerprint:
        raise SystemExit('FAIL: the page says fingerprint %r and /version.json says %r; the two must '
                         'agree' % (fingerprint, live_version.get('fingerprint')))
    # The workflow holds the site's version to the version the APK must carry by reading
    # site-copy/version.json, and this script used to fetch and validate /version.json without ever
    # writing it out - so that assertion could not run: run 48318391198 died on FileNotFoundError
    # there. The file the assertion reads is now written by the step that fetched it, from the same
    # bytes that were just checked, so the two cannot drift apart again.
    got['version.json'] = version_bytes
    print('live build id %s and content fingerprint %s, both agreeing with /version.json'
          % (build_id, fingerprint))
    # The stamp the build was told to ship, when one was named. The site deploys
    # several times an evening, so a build that silently ships a newer payload than
    # the one that was reviewed is a build nobody asked for: name both and stop.
    expect = os.environ.get('EON_EXPECT_STAMP', '').strip()
    mismatch = stamp_mismatch(expect, build_id, fingerprint)
    if mismatch:
        raise SystemExit(mismatch)

    named = names_in(page.decode('utf-8', 'replace'))
    report_exclusions(named)
    pending = [n for n in named if n not in got and not excluded(n)]
    seen = set(pending) | set(got)
    while pending:
        name = pending.pop(0)
        if name in ANDROID_ONLY or excluded(name):
            continue
        try:
            body = fetch(name)
        except Exception as exc:
            raise SystemExit('FAIL: the page names %s and the site did not serve it (%s)'
                             % (name, exc))
        if body[:20].lstrip().lower().startswith(b'<!doctype html'):
            raise SystemExit('FAIL: the site answered %s with its own page, so the file does '
                             'not exist and the page would draw a broken image' % name)
        magic = MAGIC.get(os.path.splitext(name)[1].lower())
        if magic and not any(body.startswith(m) for m in magic):
            raise SystemExit('FAIL: %s is not the file its extension says (%d bytes, starts %r)'
                             % (name, len(body), body[:16]))
        got[name] = body
        if name.endswith('.css'):
            for n in names_in(body.decode('utf-8', 'replace')):
                if n not in seen and n not in ANDROID_ONLY:
                    seen.add(n)
                    pending.append(n)

    for n in ('eon.js', 'eon.css'):
        if n not in got:
            raise SystemExit('FAIL: the page never asked for %s, so this is not the payload' % n)
    for n, want in PIN.items():
        if n not in got:
            raise SystemExit('FAIL: the page never asked for %s, so this is not the payload' % n)
        have = hashlib.sha256(got[n]).hexdigest()
        if have != want:
            raise SystemExit('FAIL: %s is not the pinned payload: served %s, pinned %s'
                             % (n, have, want))
    print('payload served at build time:')
    for n in ('index.html', 'eon.js', 'eon.css'):
        print('  %-10s sha256 %s' % (n, hashlib.sha256(got[n]).hexdigest()))

    os.makedirs(DEST, exist_ok=True)
    written = []
    for n, body in got.items():
        path = os.path.join(DEST, n)
        parent = os.path.dirname(path)
        if parent and not os.path.isdir(parent):
            os.makedirs(parent)
        with open(path, 'wb') as f:
            f.write(body)
        written.append('%s (%d bytes)' % (n, len(body)))

    print('took %d files from %s into %s:' % (len(written), SITE, DEST))
    for line in sorted(written):
        print('  ' + line)
    # Real JSON, written by the json module. This used %r, which writes Python's single quotes and
    # produced a file that json.load cannot read: run 48183394167 died in "Read the APK back" with
    # JSONDecodeError "Expecting value: line 2 column 11" reading this file.
    pins = {'site': SITE, 'stamp': build_id, 'fingerprint': fingerprint}
    for n in ('index.html', 'eon.js', 'eon.css'):
        pins[n] = hashlib.sha256(got[n]).hexdigest()
    with open(os.path.join(DEST, '..', 'live-pins.json'), 'w', encoding='utf-8') as f:
        json.dump(pins, f, indent=2, sort_keys=True)
        f.write('\n')
    # The fetch record the desktop readback checks a package against. EON publishes no immutable
    # deployment address either - version.json names a build and a fingerprint, and nothing names the
    # deployment - so the record names the alias it read, says so, and carries the fingerprint.
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'tools', 'release'))
    from fetch_record import write_record
    write_record(DEST, 'EON', build_id, SITE,
                 extra={'addressKind': 'alias', 'treeDigest': fingerprint})


if __name__ == '__main__':
    main()

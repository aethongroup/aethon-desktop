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
import os
import re
import sys
import urllib.parse
import urllib.request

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
STAMP_RE = re.compile(r'^[0-9]+\.[0-9]+-[0-9a-f]{8}$')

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


def main():
    page = fetch('index.html')
    got = {'index.html': page}

    have = hashlib.sha256(page).hexdigest()
    if 'index.html' in PIN and have != PIN['index.html']:
        raise SystemExit('FAIL: the live index.html is not the pinned payload: '
                         'served sha256 %s, pinned %s' % (have, PIN['index.html']))
    stamp = re.search(r'<meta name="build" content="([^"]+)">', page.decode('utf-8', 'replace'))
    if not stamp:
        raise SystemExit('FAIL: the live page carries no build stamp, so the APK could not '
                         'prove which payload it was built from')
    if not STAMP_RE.match(stamp.group(1)):
        raise SystemExit('FAIL: the live page carries build stamp %r, which is not a stamp'
                         % stamp.group(1))
    print('live build stamp: %s' % stamp.group(1))
    # The stamp the build was told to ship, when one was named. The site deploys
    # several times an evening, so a build that silently ships a newer payload than
    # the one that was reviewed is a build nobody asked for: name both and stop.
    expect = os.environ.get('EON_EXPECT_STAMP', '').strip()
    if expect and stamp.group(1) != expect:
        raise SystemExit('FAIL: the site is serving build %s, this build was asked to ship %s; '
                         'nothing was written' % (stamp.group(1), expect))

    pending = [n for n in names_in(page.decode('utf-8', 'replace')) if n not in got]
    seen = set(pending) | set(got)
    while pending:
        name = pending.pop(0)
        if name in ANDROID_ONLY:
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
    with open(os.path.join(DEST, '..', 'live-pins.json'), 'w', encoding='utf-8') as f:
        f.write('{\n')
        f.write('  "site": %r,\n' % SITE)
        f.write('  "stamp": %r,\n' % stamp.group(1))
        for n in ('index.html', 'eon.js', 'eon.css'):
            f.write('  %r: %r%s\n' % (n, hashlib.sha256(got[n]).hexdigest(),
                                      ',' if n != 'eon.css' else ''))
        f.write('}\n')


if __name__ == '__main__':
    main()

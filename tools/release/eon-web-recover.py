"""Take the live EON site into the repo as its source of record, with a manifest of what was taken.

Why this exists: aethon-eon.pages.dev has no deploy path in this repository and no source project -
every deployment is an ad-hoc `wrangler pages deploy` from somebody's working copy, six of them in one
day, in pairs a few minutes apart. That is how a stale OAuth handler (/datum-oauth.v1.js) survives on
an origin whose page stopped referencing it: nothing owns the tree, so nothing removes a file from it.

This fetches every file the live origin serves that anything it serves refers to, records each path
with its byte length and sha256, and writes the tree. The tree it writes is what the deploy workflow
publishes, so the site has a source that can be diffed, reviewed and corrected.

Usage: eon-web-recover.py <site> <dest dir> [--drop path ...]
"""
import hashlib
import json
import os
import re
import sys
import urllib.parse
import urllib.request

SITE = sys.argv[1].rstrip('/')
DEST = sys.argv[2]
DROP = set()
if '--drop' in sys.argv:
    for p in sys.argv[sys.argv.index('--drop') + 1:]:
        DROP.add(p.lstrip('/'))

UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) '
      'Chrome/124.0.0.0 Safari/537.36 EON-recover')
SEEDS = ['/', '/auth/', '/404.html', '/_headers', '/version.json', '/sw.js',
         '/manifest.webmanifest', '/favicon.ico']
ASSET = re.compile(
    r'["\'\(\s]([A-Za-z0-9_@./-]+\.(?:js|css|json|png|svg|jpe?g|webp|gif|ico|woff2?|ttf|otf|'
    r'webmanifest|html|mp4|txt))["\'\)\s?#]')
MAX_FILES = 400


class Follow308(urllib.request.HTTPRedirectHandler):
    """urllib does not follow 308 on every Python it runs on, and the site answers /auth with one."""

    def http_error_308(self, req, fp, code, msg, headers):
        loc = headers.get('location') or headers.get('uri')
        if not loc:
            return None
        return self.parent.open(urllib.request.Request(
            urllib.parse.urljoin(req.full_url, loc), headers=dict(req.headers)))


OPENER = urllib.request.build_opener(Follow308)


def fetch(path):
    req = urllib.request.Request(SITE + path, headers={'User-Agent': UA, 'Accept': '*/*',
                                                       'Cache-Control': 'no-cache'})
    with OPENER.open(req, timeout=30) as r:
        return r.status, r.read()


def is_site_page(body):
    head = body[:200].lstrip().lower()
    return head.startswith(b'<!doctype html') or head.startswith(b'{"ok":false')


def norm(base, ref):
    if ref.startswith(('http://', 'https://', '//', 'data:', 'mailto:', '#')):
        return None
    url = urllib.parse.urljoin(base, ref)
    parsed = urllib.parse.urlparse(url)
    if parsed.netloc and parsed.netloc != urllib.parse.urlparse(SITE).netloc:
        return None
    path = parsed.path
    if not path.startswith('/'):
        path = '/' + path
    return path


def main():
    # This crawler was the only writer of eon-web while the directory was a reconstruction. It is not
    # one now: the tree is a mirror of a pinned aethongroup/eon commit, and a crawl of the host would
    # rewrite it with whatever the host happens to serve, with no commit to answer for it. Crawl into a
    # scratch directory to compare, and re-mirror to change the tree.
    if os.path.abspath(DEST) == os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(
            os.path.abspath(__file__)))), 'eon-web'):
        print('refusing to write into eon-web/: it is a mirror of a pinned aethongroup/eon commit '
              '(see eon-web-MIRROR.md). Crawl into a scratch directory instead, or re-mirror with '
              'tools/release/eon-web-mirror.py --source <clone> --commit <sha>.')
        return 2
    seen, got, missing = set(), {}, []
    queue = list(SEEDS)
    while queue and len(got) < MAX_FILES:
        path = queue.pop(0)
        if path in seen or path.lstrip('/') in DROP:
            continue
        seen.add(path)
        try:
            status, body = fetch(path)
        except Exception as exc:            # a 404 is information, not a crash
            missing.append((path, str(exc)))
            continue
        if status != 200:
            missing.append((path, 'status %s' % status))
            continue
        got[path] = body
        if path.endswith(('.html', '.js', '.css', '.json', '.webmanifest')):
            text = body.decode('utf-8', 'replace')
            for ref in ASSET.findall(text):
                nxt = norm(path, ref)
                if nxt and nxt not in seen:
                    queue.append(nxt)

    files = []
    for path, body in sorted(got.items()):
        rel = path.lstrip('/') or 'index.html'
        if rel.endswith('/'):
            rel += 'index.html'
        out = os.path.join(DEST, rel)
        os.makedirs(os.path.dirname(out) or DEST, exist_ok=True)
        with open(out, 'wb') as f:
            f.write(body)
        files.append({'path': rel, 'bytes': len(body), 'sha256': hashlib.sha256(body).hexdigest()})

    manifest = {
        'site': SITE,
        'note': ('recovered from the live origin by tools/release/eon-web-recover.py, for comparison. '
                 'This is not the repository manifest: eon-web is a mirror of a pinned aethongroup/eon '
                 'commit and its manifest is written by tools/release/eon-web-mirror.py'),
        'dropped': sorted(DROP),
        'count': len(files),
        'bytes': sum(f['bytes'] for f in files),
        'files': files,
    }
    # Next to the crawl, never at the repository root: the root manifest belongs to the mirror, and a
    # crawl that overwrote it would erase the pin the tree is checked against. It did exactly that once.
    manifest_path = os.path.abspath(DEST).rstrip('/') + '-manifest.json'
    with open(manifest_path, 'w', encoding='utf-8') as f:
        json.dump(manifest, f, indent=1, sort_keys=True)
        f.write('\n')

    print('took %d files, %d bytes from %s' % (len(files), manifest['bytes'], SITE))
    for f in files:
        print('  %-40s %8d %s' % (f['path'], f['bytes'], f['sha256'][:16]))
    if missing:
        print('not served (%d): %s' % (len(missing), ', '.join(p for p, _ in missing[:20])))
    print('dropped: %s' % (', '.join(sorted(DROP)) or 'nothing'))
    print('manifest: %s' % manifest_path)
    return 0


if __name__ == '__main__':
    sys.exit(main())

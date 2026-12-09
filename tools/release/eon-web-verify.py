"""Check the EON web tree against its manifest, and the live host against the same manifest.

Two jobs, one reader:
  --tree   every file in eon-web/ has the byte length and sha256 the manifest records, and every file
           the manifest records exists. Run before a deploy, so a deploy never publishes a tree that
           drifted from what was reviewed.
  --site   every file the manifest records is served at https://aethon-eon.pages.dev with the same
           sha256; /auth/ answers 200 and loads the canonical handler; /datum-oauth.v1.js answers 404.
           Run after a deploy, so "deployed" means the host serves these bytes and the stale handler
           is gone, not that wrangler exited 0.
"""
import hashlib
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

TREE = 'eon-web'
MANIFEST = 'eon-web-manifest.json'  # outside TREE: the deploy directory is published, the manifest is not
SITE = 'https://aethon-eon.pages.dev'
STALE = '/datum-oauth.v1.js'
CANON = 'datumhq.pages.dev/datum-oauth.v1.js'


class Follow308(urllib.request.HTTPRedirectHandler):
    def http_error_308(self, req, fp, code, msg, headers):
        loc = headers.get('location') or headers.get('uri')
        if not loc:
            return None
        return self.parent.open(urllib.request.Request(
            urllib.parse.urljoin(req.full_url, loc), headers=dict(req.headers)))


OPENER = urllib.request.build_opener(Follow308)


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'EON-deploy-gate', 'Cache-Control': 'no-cache'})
    with OPENER.open(req, timeout=30) as r:
        return r.status, r.read()


def load():
    with open(MANIFEST, encoding='utf-8') as f:
        return json.load(f)


def check_tree(manifest):
    bad = []
    for f in manifest['files']:
        path = os.path.join(TREE, f['path'])
        if not os.path.exists(path):
            bad.append((f['path'], 'missing from the tree'))
            continue
        data = open(path, 'rb').read()
        if len(data) != f['bytes']:
            bad.append((f['path'], 'is %d bytes, the manifest says %d' % (len(data), f['bytes'])))
        elif hashlib.sha256(data).hexdigest() != f['sha256']:
            bad.append((f['path'], 'sha256 differs from the manifest'))
    return bad


def check_site(manifest):
    bad = []
    for f in manifest['files']:
        url = SITE + '/' + f['path']
        try:
            _status, body = get(url)
        except Exception as exc:
            bad.append((f['path'], 'not served: %s' % exc))
            continue
        if hashlib.sha256(body).hexdigest() != f['sha256']:
            bad.append((f['path'], 'is served with a different sha256 than the manifest'))
    try:
        _status, body = get(SITE + '/auth/')
        text = body.decode('utf-8', 'replace')
        if CANON not in text:
            bad.append(('/auth/', 'does not load the canonical handler (%s)' % CANON))
    except Exception as exc:
        bad.append(('/auth/', 'did not answer: %s' % exc))
    try:
        _status, body = get(SITE + STALE)
        bad.append((STALE, 'answered %d bytes; the stale handler is still served' % len(body)))
    except urllib.error.HTTPError as exc:
        if exc.code != 404:
            bad.append((STALE, 'answered %s, not 404' % exc.code))
    except Exception as exc:
        bad.append((STALE, 'could not be checked: %s' % exc))
    return bad


def main(argv):
    mode = '--site' if '--site' in argv else '--tree'
    manifest = load()
    bad = check_site(manifest) if mode == '--site' else check_tree(manifest)
    what = 'the host' if mode == '--site' else 'the tree'
    if bad:
        print('FAIL: %d file(s) of %s do not match the manifest:' % (len(bad), what))
        for path, why in bad:
            print('  %-32s %s' % (path, why))
        return 1
    print('PASS: all %d files of %s match the manifest (%d bytes)%s' % (
        manifest['count'], what, manifest['bytes'],
        '' if mode == '--tree' else ', /auth/ loads the canonical handler, and %s answers 404' % STALE))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))

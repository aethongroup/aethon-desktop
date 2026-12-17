"""Check the recovered EON web tree against its manifest, and the live host against the same manifest.

The deploy itself lives in aethongroup/eon (.github/workflows/site-deploy.yml, tools/site-gate.py):
that repository owns web/, so it owns the deploy. What is kept here is the recovered tree and this
reader, because they are the diff that proves the new deploy path publishes the same 24 files the live
origin served on 9 Dec 2026, byte for byte.

Two jobs, one reader:
  --tree   every file in eon-web/ has the byte length and sha256 the manifest records, and every file
           the manifest records exists. Run before a deploy, so a deploy never publishes a tree that
           drifted from what was reviewed.
  --site   every file the manifest records is served at https://aethon-eon.pages.dev with the same
           sha256; /auth/ answers 200 and loads the canonical handler; /datum-oauth.v1.js answers 404.
           Run after a deploy, so "deployed" means the host serves these bytes and the stale handler
           is gone, not that wrangler exited 0.

           It refuses to compare at all when the manifest's own build is not the build the host serves
           (exit 3, naming both): a manifest for another build reports every file that build changed as
           a defect, which is a false red about the site and a true one about the manifest. It also
           skips the paths the manifest lists under "unserved" - Pages reads those as configuration and
           never serves them, so asking for them and calling the 404 a mismatch is the check disbelieving
           its own record.
"""
import hashlib
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

TREE = 'eon-web'
MANIFEST = 'eon-web-manifest.json'  # outside TREE: the deploy directory is published, the manifest is not
SITE = 'https://aethon-eon.pages.dev'
STALE = '/datum-oauth.v1.js'
CANON = 'datumhq.pages.dev/datum-oauth.v1.js'
HANDLER = '/api/auth/oauth/datum/token'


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
    """The mirror owns the rules for what this tree may contain, so ask it instead of keeping a second,
    weaker copy of them here.

    That second copy is why the drift went unseen: this reader only looked at the files the manifest
    named, so a hand-added file was never a finding, and the eight files it did look at had been
    failing since the tree was kept by hand. It did exit 1 on them - the gap was that no workflow and
    no pre-push row ran it, so the red existed only when a person typed the command. The mirror check
    is wired into workflow-hygiene.yml, and this reader now asks it rather than deciding again.
    """
    tool = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'eon-web-mirror.py')
    rc = subprocess.call([sys.executable, tool, '--check'])
    return [] if rc == 0 else [('eon-web/', 'is not the pinned commit; the mirror named each file above')]


def check_site(manifest):
    bad = []
    # The manifest already says which files Pages reads as configuration and never serves. Asking the host
    # for them and reporting its 404 as a mismatch is the check disbelieving its own record: measured
    # 2026-12-16, _headers and _routes.json were both reported as "not served" failures.
    unserved = {u['path']: u.get('why', 'listed as unserved') for u in manifest.get('unserved') or []}
    for path, why in sorted(unserved.items()):
        print('skipped: %s - %s' % (path, why))
    for f in manifest['files']:
        if f['path'] in unserved:
            continue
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
    # The path must not answer with the handler. It is not enough to check the status: the host falls
    # back to the app page for a path it does not have, so a removed file answers 200 with index.html
    # (25,391 bytes on 9 Dec) and a status-only check calls that "still served". Compare the bytes.
    page = hashlib.sha256(open(os.path.join(TREE, 'index.html'), 'rb').read()).hexdigest()
    # A cache-buster, because the edge keeps answering a removed file from its own copy: on 9 Dec the
    # no-buster read returned the 6,917-byte handler with cf-cache-status HIT, age 44,167s and
    # s-maxage=604800, while the same path with ?cb= returned the app page. Without this the gate
    # reports the cache, not the deployment - the same trap the Nur leak check hit the same day.
    try:
        _status, body = get(SITE + STALE + '?cb=gate-%d' % int(time.time()))
        digest = hashlib.sha256(body).hexdigest()
        text = body.decode('utf-8', 'replace')
        if digest == page:
            print('note: %s answers 200 with the app page, not the handler - the file is gone and the '
                  'host falls back to index.html' % STALE)
        elif HANDLER in text:
            bad.append((STALE, 'answers %d bytes containing the handler (%s); the stale handler is '
                                'still served' % (len(body), HANDLER)))
        else:
            bad.append((STALE, 'answers %d bytes that are neither the app page nor the handler; check '
                                'what is at that path' % len(body)))
    except urllib.error.HTTPError as exc:
        if exc.code != 404:
            bad.append((STALE, 'answered %s, not 404' % exc.code))
    except Exception as exc:
        bad.append((STALE, 'could not be checked: %s' % exc))
    return bad


def live_build():
    """The build the host says it is serving, or why it could not be read. A comparison against a manifest
    that describes a different build is not a comparison: on 2026-12-16 the manifest described 0d347d9d while
    the host served ff415f86 at the same version, and this reader reported four sha256 mismatches that were
    the two builds being different, not four defects."""
    try:
        _status, body = get(SITE + '/version.json')
        doc = json.loads(body.decode('utf-8', 'replace'))
    except Exception as exc:
        return None, 'the host answered no readable version.json: %s' % exc
    build = str(doc.get('build') or doc.get('fingerprint') or '')
    if not build:
        return None, 'the host version.json names no build: %s' % json.dumps(doc)[:120]
    return build, None


def main(argv):
    mode = '--site' if '--site' in argv else '--tree'
    manifest = load()
    if mode == '--site':
        pinned = str((manifest.get('source') or {}).get('build') or '')
        live, why = live_build()
        if live is None:
            print('COULD-NOT-RUN: %s, so whether this manifest describes the live site cannot be answered' % why)
            return 3
        if not pinned:
            print('COULD-NOT-RUN: the manifest names no build, so there is no way to tell whether it '
                  'describes the build the host serves (%s)' % live)
            return 3
        if pinned != live:
            print('STALE MANIFEST: it describes build %s (version %s, source %s@%s) and the host serves build %s. '
                  'Nothing was compared: the file list belongs to another build, and comparing it would report '
                  'every file that build changed as a defect.' % (
                      pinned, (manifest.get('source') or {}).get('version'),
                      (manifest.get('source') or {}).get('repo'),
                      str((manifest.get('source') or {}).get('commit') or '')[:7], live))
            print('regenerate it from the build being deployed: tools/release/eon-web-mirror.py '
                  '--source <clone of aethongroup/eon> --commit <sha>')
            return 3
    bad = check_site(manifest) if mode == '--site' else check_tree(manifest)
    what = 'the host' if mode == '--site' else 'the tree'
    if bad:
        print('FAIL: %d file(s) of %s do not match the manifest:' % (len(bad), what))
        for path, why in bad:
            print('  %-32s %s' % (path, why))
        return 1
    print('PASS: all %d files of %s match the manifest (%d bytes)%s' % (
        manifest['count'], what, manifest['bytes'],
        '' if mode == '--tree' else ', /auth/ loads the canonical handler, and %s does not serve the '
        'handler' % STALE))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))

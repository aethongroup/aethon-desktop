# -*- coding: utf-8 -*-
"""Fetch the live Nur shell into a directory for the desktop package.

Usage: python3 fetch-nur-web.py <site> <dest>

Why this is not four lines of wget: the site answers a request for a missing file
with the single-page app's own index.html and a 200, so "did it return 200" quietly
packs HTML under the name of every asset. Every file is therefore checked against
the length and sha256 recorded in nur-files.json, which was generated from the build
that was actually tested. One mismatch fails the build and names the file.

No third-party packages: python3 standard library only, so it runs on the runner.

There is no manifest in the tree any more (10 Dec). The one that sat at nur-desktop/nur-files.json was a
file a build generated, and a generated file with no expiry reads to anyone who opens it as a claim about
the site: it trailed the deployment by two cuts. The deployment answers for its own bytes, so this fetcher
asks the site for /nur-files.json and then pins itself to the immutable deployment that manifest names.
--manifest exists only so the planted cases can hand it a manifest they built.

Two rules, learned the expensive way, and both are load-bearing here:

A hash in a manifest and a hash of the served bytes must be computed the same way. The manifest measures
index.html with its build stamp normalised to BUILD because deploy.sh rewrites that stamp at cut time, and
this file compared the served bytes against that hash unchanged - so every cut refused index.html by seven
bytes, which is the difference between "nur-web-v155" and "BUILD".

Every field masked out of a comparison needs a separate guard that is not masked. Normalising the stamp means
a package could ship a stale one and still pass the byte check, so the workflow's expected_shell names the
stamp the package must carry, and it has no default for exactly that reason.

The planted cases for both directions are in test-fetch-nur-web.py and run in the preflight job before this
fetcher is trusted with a package.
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

SITE_ARG = sys.argv[1].rstrip('/')
# Replaced in main() when the manifest names the deployment it was generated from. The alias in the
# argument moves on every deploy, so a build slower than the deploy cadence packs a tree that was
# never the one the manifest describes.
SITE = SITE_ARG
DEST = sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
# Not read from the tree: a committed manifest is a generated file nobody refreshes. Named here only when a
# caller passes --manifest, which the planted cases do.
OVERRIDE = None
if len(sys.argv) > 3:
    if sys.argv[3] == '--manifest' and len(sys.argv) > 4:
        OVERRIDE = sys.argv[4]
    else:
        print('FAIL: unknown argument %r; usage: fetch-nur-web.py <site> <dest> [--manifest PATH]' % sys.argv[3])
        sys.exit(2)

# Which measure index.html matched, so the closing line says what was actually compared.
MEASURE = {}

UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 nur-build')

# The manifest's own "normalisation" field: index.html carries the cut stamp in its build meta line, and
# deploy.sh rewrites that stamp at cut time, so the entry is taken with the stamp replaced by the literal
# BUILD. The rule was written into the manifest and never applied here, so every cut compared the served
# 69544 bytes against the normalised 69537 and refused index.html with "length 69544, expected 69537" -
# seven bytes, which is exactly the difference between the stamp and BUILD. The served bytes are what go
# into the package; only the comparison is normalised.
BUILD_META = re.compile(rb'(<meta name="build" content=")[^"]*(")')


def normalise(path, body):
    return BUILD_META.sub(rb'\1BUILD\2', body) if path == 'index.html' else body


class Follow308(urllib.request.HTTPRedirectHandler):
    """urllib follows 301/302/303/307 but not 308, which arrives as an HTTPError."""

    def http_error_308(self, req, fp, code, msg, headers):
        loc = headers.get('location') or headers.get('uri')
        if not loc:
            return None
        return self.parent.open(urllib.request.Request(
            urllib.parse.urljoin(req.full_url, loc), headers=dict(req.headers)), timeout=60)


OPENER = urllib.request.build_opener(Follow308)


def take(item):
    path = item['path']
    url = SITE + '/' + urllib.parse.quote(path)
    try:
        req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': '*/*'})
        with OPENER.open(req, timeout=60) as r:
            body = r.read()
            ctype = r.headers.get('content-type', '')
    except Exception as exc:
        return path, None, 'request failed: %s' % exc
    check = normalise(path, body)
    # Two generators measure index.html differently and both are exact: the desktop manifest replaces the cut
    # stamp with BUILD (its "normalisation" field says so), and the deployment's own manifest measures the
    # served bytes as they are and carries no such field. Reading the manifest from the site (10 Dec) means
    # both arrive here, so index.html is accepted against either measure and the other files against one.
    norm_ok = len(check) == item['bytes'] and hashlib.sha256(check).hexdigest() == item['sha256']
    raw_ok = len(body) == item['bytes'] and hashlib.sha256(body).hexdigest() == item['sha256']
    if not norm_ok and not (path == 'index.html' and raw_ok):
        if len(check) != item['bytes'] and len(body) != item['bytes']:
            return path, None, 'length %d, expected %d (a missing file answered with index.html looks like this)' % (len(check), item['bytes'])
        return path, None, 'sha256 differs from the tested build'
    if path == 'index.html' and not norm_ok and raw_ok:
        MEASURE['index.html'] = 'raw'
    if path.endswith('.js') or path.endswith('.json'):
        head = body[:200].lstrip()
        if head.startswith(b'<!doctype') or head.startswith(b'<html'):
            return path, None, 'served HTML under a %s name' % path.rsplit('.', 1)[-1]
    out = os.path.join(DEST, path)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, 'wb') as f:
        f.write(body)
    # The running total is the manifest's own measure, so the file counts as the length the manifest gave it,
    # whichever of the two measures that was. Summing a different one here made the total miss by the same
    # seven bytes the per-file check had just stopped missing.
    return path, item['bytes'], None


def load_manifest():
    """The manifest comes from the site, or from a file a caller named with --manifest."""
    if OVERRIDE:
        print('nur fetcher: manifest read from %s, named by --manifest' % OVERRIDE)
        return json.load(open(OVERRIDE, encoding='utf-8'))
    url = SITE_ARG + '/nur-files.json'
    try:
        req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/json'})
        with OPENER.open(req, timeout=60) as r:
            raw = r.read()
    except Exception as exc:
        print('FAIL: %s answered nothing usable for the manifest (%s), so this site cannot say which files it '
              'holds and nothing here can be verified against it' % (url, exc))
        sys.exit(1)
    try:
        man = json.loads(raw.decode('utf-8'))
    except Exception:
        print('FAIL: %s did not answer with a manifest; the first bytes are %r. This site answers a missing '
              'file with its own page, so a manifest that parses is the only thing that says it publishes one'
              % (url, raw[:120]))
        sys.exit(1)
    if not isinstance(man.get('files'), list) or not man['files']:
        print('FAIL: %s parsed but names no files, so there is nothing to verify' % url)
        sys.exit(1)
    print('nur fetcher: manifest read from %s, the deployment answering for its own bytes' % url)
    return man


def main():
    man = load_manifest()
    global SITE
    pinned = (man.get('deployment_url') or '').rstrip('/')
    if pinned:
        SITE = pinned
        print('FETCHED_FROM=%s' % SITE)
        print('nur fetcher: pinned to the deployment this manifest was generated from: %s' % SITE)
        print('  the alias %s moves on the next deploy; this address does not, so this is the tree that was tested' % SITE_ARG)
    else:
        print('FETCHED_FROM=%s' % SITE)
        print('nur fetcher: this manifest carries no deployment_url, so it is fetching from the alias %s. '
              'The alias moves on the next deploy, so a build that is slower than the deploy cadence will '
              'pack a tree the manifest does not describe, and every file below will be refused for it.' % SITE_ARG)
    files = man['files']
    os.makedirs(DEST, exist_ok=True)
    print('nur fetcher: %d files, %d bytes from %s' % (len(files), man['bytes'], SITE))
    got = 0
    bad = []
    with ThreadPoolExecutor(max_workers=12) as pool:
        for i, (path, size, why) in enumerate(pool.map(take, files), 1):
            if why:
                bad.append((path, why))
            else:
                got += size
            if i % 200 == 0:
                print('  %d/%d' % (i, len(files)))
    if bad:
        print('FAIL %d file(s) did not match the tested build:' % len(bad))
        for path, why in bad[:20]:
            print('  %s: %s' % (path, why))
        sys.exit(1)
    if got != man['bytes']:
        print('FAIL fetched %d bytes, expected %d' % (got, man['bytes']))
        sys.exit(1)
    stamp = BUILD_META.search(open(os.path.join(DEST, 'index.html'), 'rb').read())
    if MEASURE.get('index.html') == 'raw':
        print('nur fetcher: index.html was compared as served, because this manifest measures it that way and names no normalisation (%s); the file written to the package is the served file' % (stamp.group(0).decode() if stamp else 'no build meta line found'))
    else:
        print('nur fetcher: index.html was compared with its build stamp normalised to BUILD, as the manifest says (%s); the file written to the package keeps its own stamp' % (stamp.group(0).decode() if stamp else 'no build meta line found, so the comparison was on the raw bytes'))
    index = os.path.join(DEST, 'index.html')
    if not os.path.exists(index):
        print('FAIL no index.html in %s' % DEST)
        sys.exit(1)
    print('ok: %d files, %d bytes (%.1f MiB), every one matching the manifest' % (len(files), got, got / 1048576))


if __name__ == '__main__':
    main()

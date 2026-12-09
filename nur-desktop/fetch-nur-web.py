# -*- coding: utf-8 -*-
"""Fetch the live Nur shell into a directory for the desktop package.

Usage: python3 fetch-nur-web.py <site> <dest>

Why this is not four lines of wget: the site answers a request for a missing file
with the single-page app's own index.html and a 200, so "did it return 200" quietly
packs HTML under the name of every asset. Every file is therefore checked against
the length and sha256 recorded in nur-files.json, which was generated from the build
that was actually tested. One mismatch fails the build and names the file.

No third-party packages: python3 standard library only, so it runs on the runner.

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
MANIFEST = os.path.join(HERE, 'nur-files.json')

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
    if len(check) != item['bytes']:
        return path, None, 'length %d, expected %d (a missing file answered with index.html looks like this)' % (len(check), item['bytes'])
    if hashlib.sha256(check).hexdigest() != item['sha256']:
        return path, None, 'sha256 differs from the tested build'
    if path.endswith('.js') or path.endswith('.json'):
        head = body[:200].lstrip()
        if head.startswith(b'<!doctype') or head.startswith(b'<html'):
            return path, None, 'served HTML under a %s name' % path.rsplit('.', 1)[-1]
    out = os.path.join(DEST, path)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, 'wb') as f:
        f.write(body)
    # The running total is the manifest's own measure, so index.html counts as its normalised length while
    # the file written above keeps the served bytes. Summing the raw length here made the total miss by the
    # same seven bytes the per-file check had just stopped missing.
    return path, len(check), None


def main():
    man = json.load(open(MANIFEST, encoding='utf-8'))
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
    print('nur fetcher: index.html was compared with its build stamp normalised to BUILD, as the manifest says (%s); the file written to the package keeps its own stamp' % (stamp.group(0).decode() if stamp else 'no build meta line found, so the comparison was on the raw bytes'))
    index = os.path.join(DEST, 'index.html')
    if not os.path.exists(index):
        print('FAIL no index.html in %s' % DEST)
        sys.exit(1)
    print('ok: %d files, %d bytes (%.1f MiB), every one matching the manifest' % (len(files), got, got / 1048576))


if __name__ == '__main__':
    main()

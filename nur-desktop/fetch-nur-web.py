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
asks the site for /nur-files.json and pins itself to the immutable deployment that manifest names. A
manifest that names no deployment is refused, not fetched from the alias: a pin that quietly degrades to
"whatever is live now" is not a pin. --manifest exists only so the planted cases can hand it a manifest
they built.

One rule, learned the expensive way: a hash in a manifest and a hash of the served bytes must be computed
the same way, and here that way is the served bytes, for every file including index.html. The desktop
manifest used to record index.html with its cut stamp normalised to BUILD, which is why the workflow's
expected_shell names the stamp a package must carry and has no default: a masked field needs a guard that is
not masked. Since the manifest now comes from the deployment, which measures what it serves, nothing is
masked and nothing needs normalising.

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

UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 nur-build')

# One measure, the served bytes, for every file including index.html (10 Dec). The desktop manifest used to
# record index.html with its cut stamp normalised to BUILD, and this fetcher normalised the served page to
# match; that rule existed for a tree copy whose stamp had to be neutralised before comparing, and the tree
# copy is gone. Accepting either measure would have made index.html the one file whose bytes could disagree
# with the site and still pass, which is the hole this fetcher exists to close. The manifest read here is the
# deployment's own, and it measures what the deployment serves.
BUILD_META = re.compile(rb'(<meta name="build" content=")[^"]*(")')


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
    if len(body) != item['bytes']:
        return path, None, 'length %d, expected %d (a missing file answered with index.html looks like this)' % (len(body), item['bytes'])
    if hashlib.sha256(body).hexdigest() != item['sha256']:
        return path, None, 'sha256 differs from the tested build'
    if path.endswith('.js') or path.endswith('.json'):
        head = body[:200].lstrip()
        if head.startswith(b'<!doctype') or head.startswith(b'<html'):
            return path, None, 'served HTML under a %s name' % path.rsplit('.', 1)[-1]
    out = os.path.join(DEST, path)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, 'wb') as f:
        f.write(body)
    # The running total is the served length, which is the length the manifest gave the file it just matched.
    return path, len(body), None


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


def pinned_address(man, where):
    """The immutable address this manifest names, or a refusal. No fallback to the alias."""
    pinned = (man.get('deployment_url') or '').strip()
    if not pinned.startswith(('https://', 'http://')):
        print('FAIL: the manifest from %s carries no deployment_url, so it cannot say which deployment it '
              'describes. Fetching from the alias would pack whatever is live when this build finishes, and '
              'the fetcher would call that a match; that drift is what this fetcher exists to stop. Refusing '
              'rather than warning. Exit 1.' % where)
        sys.exit(1)
    return pinned.rstrip('/')


def main():
    man = load_manifest()
    global SITE
    SITE = pinned_address(man, OVERRIDE or (SITE_ARG + '/nur-files.json'))
    print('FETCHED_FROM=%s' % SITE)
    print('nur fetcher: pinned to the deployment this manifest was generated from: %s' % SITE)
    print('  the alias %s moves on the next deploy; this address does not, so this is the tree that was tested' % SITE_ARG)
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
    print('nur fetcher: index.html was compared as served, like every other file (%s); nothing here normalises a stamp' % (stamp.group(0).decode() if stamp else 'no build meta line found'))
    index = os.path.join(DEST, 'index.html')
    if not os.path.exists(index):
        print('FAIL no index.html in %s' % DEST)
        sys.exit(1)
    # The fetch record: what this fetcher fetched, from which address, and the hash of every file it
    # wrote. The desktop readback checks the package against this record rather than against the live
    # alias, so a deploy that lands between the fetch and the release cannot turn the row red for a
    # reason that is not the package's fault. Al-Hayat's fetcher has written one of these since its
    # first release; without it a product's packages cannot be checked against what was fetched at all,
    # which is what the readback says in so many words when the file is missing.
    page_body = open(index, 'rb').read()
    page_entry = {'path': 'index.html', 'bytes': len(page_body),
                  'sha256': hashlib.sha256(page_body).hexdigest()}
    # The stamp's value, not the tag: the record is read by a person and compared by a machine, and
    # alhayat-web-2.6.8 is the same fact in one line as <meta name="build" content="..."> is in three.
    stamp_value = re.search(rb'<meta name="build" content="([^"]+)"', page_body)
    identity = {
        'product': 'Nur',
        'shellStamp': (stamp_value.group(1).decode('utf-8', 'replace') if stamp_value else ''),
        'fetchedFrom': SITE + '/',
        'page': page_entry,
        'files': [dict(f) for f in files],
    }
    with open(os.path.join(DEST, 'build-identity.json'), 'w', encoding='utf-8') as fh:
        json.dump(identity, fh, indent=2, sort_keys=True)
        fh.write('\n')
    print('fetch record: %d file(s) from %s -> %s' % (len(identity['files']), identity['fetchedFrom'],
                                                      os.path.join(DEST, 'build-identity.json')))
    print('ok: %d files, %d bytes (%.1f MiB), every one matching the manifest' % (len(files), got, got / 1048576))


if __name__ == '__main__':
    main()

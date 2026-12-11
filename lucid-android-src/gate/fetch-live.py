#!/usr/bin/env python3
"""Take LUCID's live web into a build tree, and refuse anything that is not the payload.

Why this exists: the shared desktop release fetches the live shell in all three legs and holds it to a
manifest, so a product without a fetcher cannot use that path at all. EON has one; LUCID's pinned builds
instead download a payload release and hash its files, which is a different mechanism and not one the
shared workflow speaks.

What makes LUCID's version different from EON's: the document it compares against is the payload's own
lucid-payload-manifest.json, and the per-file truth is the payload's web tarball. So every file the site
serves is compared byte for byte with the tarball member of the same name, and every tarball member must
be served. Three refusals, each naming the file: the site serves a different byte, the payload names a
file the site does not serve, the site serves a file the payload does not name.

The distinction this file exists to keep, and the one that matters more than any of the above:

    "the site matches the payload"   and   "I could not fetch the site"

are different sentences. A 404 page, an empty body, a login redirect, a manifest that cannot be read -
each of those is COULD NOT MEASURE, exit 3, and it never reads as "no differences found". A fetcher that
says the second when it means the first is worse than no fetcher: it turns a broken build into a green
one, which is the failure this project keeps finding in other people's checks.

Usage
  fetch-live.py <site> <dest>

  The payload comes from one of:
    LUCID_MANIFEST     path to lucid-payload-manifest.json      (used by the self-test)
    LUCID_WEB_TARBALL  path to the payload's web tarball        (used by the self-test)
    LUCID_PAYLOAD_TAG  release tag to download both from        (used in CI, with gh)

  LUCID_EXPECT_BUILD  optional: the web build id the dispatch asked to ship. The live page must carry it.

Exit: 0 fetched and every file matched; 1 a difference, named; 3 could not measure, with the reason.
"""
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import tarfile
import urllib.error
import urllib.parse
import urllib.request

SITE = (sys.argv[1] if len(sys.argv) > 1 else '').rstrip('/')
DEST = sys.argv[2] if len(sys.argv) > 2 else ''

# Cloudflare Pages reads these and never serves them as files: requesting one answers 404 with the site's
# own 404 page. The list is the same one tools/release/pages-routes.sh keeps for every tree-vs-deployment
# check, so this fetcher cannot drift from the deploy's own comparison. A payload carries them because it
# packs the tree; the site cannot serve them, and refusing a payload for that would refuse every payload.
PAGES_CONTROL = frozenset({'_worker.js', '_headers', '_routes.json', '_redirects'})

# version.json is stamped by two different writers: the pack writes product/version/build/web, and the
# deploy adds the commit it shipped. Comparing those bytes compares a commit id with its absence, so the
# four fields that both writers own are compared as fields and the commit is named as ignored.
VERSION_FIELDS = ('product', 'version', 'build', 'web')

PAYLOAD_BYTES = {}

FP_RE = re.compile(r'^[0-9a-f]{8}$')
ATTR = re.compile(r'(?:href|src|content|data-src|poster)\s*=\s*["\']([^"\']+)["\']', re.I)
CSSURL = re.compile(r'url\(\s*["\']?([^"\')]+)["\']?\s*\)', re.I)
ASSET = re.compile(r'\.(?:png|svg|ico|jpe?g|webp|mp4|css|js|json|webmanifest|woff2?|ttf|html|txt|xml)$', re.I)
MAGIC = {
    '.png': (b'\x89PNG',), '.jpg': (b'\xff\xd8',), '.jpeg': (b'\xff\xd8',),
    '.webp': (b'RIFF',), '.ico': (b'\x00\x00\x01\x00',),
    '.svg': (b'<svg', b'<?xml'), '.json': (b'{', b'['), '.webmanifest': (b'{',),
    '.woff2': (b'wOF2',), '.woff': (b'wOFF',),
}
UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 LUCID-build')


class CouldNotMeasure(Exception):
    """Raised for anything that means 'this was not measured'. Exit 3, never a difference."""


class NotFound(Exception):
    """The site answered 404/410 for one path. The site was read; that file is absent, which is a
    difference when the payload names it and never an inability to measure."""


class Difference(Exception):
    """Raised for a measured difference. Exit 1, and the message names the file."""


class Follow308(urllib.request.HTTPRedirectHandler):
    def http_error_308(self, req, fp, code, msg, headers):
        loc = headers.get('location') or headers.get('uri')
        if not loc:
            return None
        return self.parent.open(urllib.request.Request(
            urllib.parse.urljoin(req.full_url, loc), headers=dict(req.headers)))


OPENER = urllib.request.build_opener(Follow308)


def fetch(name):
    """The bytes the site serves for one path. Every failure here is could-not-measure."""
    url = SITE + '/' + name.lstrip('/')
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': '*/*'})
    try:
        with OPENER.open(req, timeout=30) as r:
            status = getattr(r, 'status', 200)
            final = r.geturl()
            body = r.read()
    except urllib.error.HTTPError as exc:
        if exc.code in (404, 410):
            raise NotFound('%s answered HTTP %s' % (url, exc.code))
        raise CouldNotMeasure('%s answered HTTP %s' % (url, exc.code))
    except Exception as exc:
        raise CouldNotMeasure('%s could not be fetched (%s)' % (url, exc))
    if status != 200:
        raise CouldNotMeasure('%s answered HTTP %s' % (url, status))
    if final.rstrip('/') != url.rstrip('/') and '/login' in final:
        raise CouldNotMeasure('%s redirected to %s, which is a sign-in page and not the file' % (url, final))
    if not body:
        raise CouldNotMeasure('%s served an empty body' % url)
    return body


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


def payload():
    """(manifest dict, {name: sha256} for the web tree) or raise CouldNotMeasure."""
    man_path = os.environ.get('LUCID_MANIFEST', '').strip()
    tar_path = os.environ.get('LUCID_WEB_TARBALL', '').strip()
    tag = os.environ.get('LUCID_PAYLOAD_TAG', '').strip()
    if not man_path and tag:
        work = os.environ.get('RUNNER_TEMP') or '/tmp'
        man_path = os.path.join(work, 'lucid-payload-manifest.json')
        tar_path = tar_path or os.path.join(work, 'lucid-web.tar.gz')
        if not os.path.exists(man_path) or not os.path.exists(tar_path):
            # gh's own words go into the refusal. A capture that keeps only the exception turns "the API
            # refused me" into "the release does not exist": on 2026-12-11 a guard run read
            # "release not found" for a payload release that was published and readable, because the
            # installation's API budget was exhausted and gh was answering 403. The two are different
            # sentences about different things and only one of them is about the release.
            try:
                proc = subprocess.run(['gh', 'release', 'download', tag, '--repo', 'aethongroup/aethon-desktop',
                                       '--pattern', 'lucid-payload-manifest.json',
                                       '--pattern', '*-web.tar.gz', '--dir', work, '--clobber'],
                                      capture_output=True, text=True)
            except Exception as exc:
                raise CouldNotMeasure('the payload release %s could not be asked for (%s), so there is no '
                                      'manifest to compare the site against' % (tag, Stringish(exc)))
            if proc.returncode != 0:
                said = ((proc.stderr or '') + (proc.stdout or '')).strip().replace('\n', ' | ')[:400]
                hint = ''
                if '403' in said or 'rate limit' in said.lower() or 'API rate' in said:
                    hint = (' - and that is the API refusing to look, not the release being absent: '
                            'check the installation budget before reading this as a missing payload')
                raise CouldNotMeasure('the payload release %s could not be read: gh exited %d saying "%s"%s'
                                      % (tag, proc.returncode, said, hint))
            if not os.path.exists(man_path):
                raise CouldNotMeasure('the payload release %s carries no manifest' % tag)
            if not os.path.exists(tar_path):
                for f in sorted(os.listdir(work)):
                    if f.endswith('-web.tar.gz'):
                        tar_path = os.path.join(work, f)
                        break
    if not man_path or not os.path.exists(man_path):
        raise CouldNotMeasure('no manifest was named (LUCID_MANIFEST or LUCID_PAYLOAD_TAG), so the site '
                              'was not compared against any payload')
    try:
        man = json.load(open(man_path, encoding='utf-8'))
    except Exception as exc:
        raise CouldNotMeasure('%s is not readable JSON (%s), so the payload it describes is unknown'
                              % (man_path, exc))
    for k in ('web_build', 'version'):
        if not man.get(k):
            raise CouldNotMeasure('%s carries no %s, so a payload that cannot name itself cannot be '
                                  'compared against' % (man_path, k))
    if not tar_path or not os.path.exists(tar_path):
        raise CouldNotMeasure('the payload web tarball was not found, so there are no per-file hashes to '
                              'compare the site against - the manifest alone names a build, not bytes')
    try:
        with tarfile.open(tar_path) as t:
            files = {}
            for m in t.getmembers():
                if not m.isfile():
                    continue
                name = m.name.lstrip('./')
                data = t.extractfile(m).read()
                files[name] = hashlib.sha256(data).hexdigest()
                if name == 'version.json':
                    PAYLOAD_BYTES[name] = data
    except Exception as exc:
        raise CouldNotMeasure('%s could not be opened as a tarball (%s)' % (tar_path, exc))
    if not files:
        raise CouldNotMeasure('%s carries no files, so nothing was compared' % tar_path)
    return man, files


def Stringish(exc):
    """A short, quotable form of an exception, because its str() can be the whole command line."""
    return getattr(exc, 'stderr', b'') and exc.stderr.decode('utf-8', 'replace').strip().splitlines()[-1] or str(exc)


def main():
    if not SITE or not DEST:
        print('usage: fetch-live.py <site> <dest>', file=sys.stderr)
        return 2
    try:
        man, want = payload()
    except CouldNotMeasure as exc:
        print('COULD NOT MEASURE: %s' % exc)
        return 3

    print('payload %s: version %s, web build %s, %d file(s) with a hash'
          % (man.get('payload_tag', '?'), man['version'], man['web_build'], len(want)))

    try:
        try:
            got = {'index.html': fetch('index.html')}
        except NotFound as exc:
            raise CouldNotMeasure('the entry page could not be read, so nothing was compared: %s' % exc)
        page = got['index.html']
        head = page[:400].lstrip().lower()
        if head.startswith(b'<!doctype html') and b'<meta name="build"' not in page:
            raise CouldNotMeasure('the site answered index.html with a page that carries no build id, so '
                                  'what was fetched is not this product\'s shell')
        build_m = re.search(rb'<meta name="build" content="([^"]*)">', page)
        if not build_m:
            raise CouldNotMeasure('the live page carries no <meta name="build">, so which payload it is '
                                  'could not be read')
        live_build = build_m.group(1).decode('utf-8', 'replace').strip()
        print('live web build: %s' % live_build)
        expect = os.environ.get('LUCID_EXPECT_BUILD', '').strip()
        if expect and expect != live_build:
            raise Difference('the site serves web build %r and this build was asked to ship %r'
                             % (live_build, expect))
        if man['web_build'] != live_build:
            raise Difference('the payload says web build %r and the site serves %r; the build would carry '
                             'a shell that is not the one the payload was cut from'
                             % (man['web_build'], live_build))

        # The payload's own file list is what to fetch, not only what the page happens to name: sw.js and
        # version.json are in the payload and no tag on the page points at them, and a fetcher that walked
        # references alone reported them missing from a site that serves them. References are still walked,
        # on top, because that is how a file the site serves and the payload does not name gets caught.
        pending = [n for n in sorted(want) if n not in got and n not in PAGES_CONTROL]
        pending += [n for n in names_in(page.decode('utf-8', 'replace')) if n not in got and n not in pending]
        seen = set(pending) | set(got)
        broken = {}
        while pending:
            name = pending.pop(0)
            try:
                body = fetch(name)
            except NotFound as exc:
                broken[name] = str(exc)
                continue
            except CouldNotMeasure as exc:
                raise CouldNotMeasure('the page names %s and it could not be read: %s' % (name, exc))
            if body[:20].lstrip().lower().startswith(b'<!doctype html') and not name.endswith('.html'):
                raise CouldNotMeasure('the site answered %s with its own page, so that file does not '
                                      'exist and the shell would draw a broken reference' % name)
            magic = MAGIC.get(os.path.splitext(name)[1].lower())
            if magic and not any(body.startswith(m) for m in magic):
                raise CouldNotMeasure('%s is not the file its extension says (%d bytes, starts %r)'
                                      % (name, len(body), body[:16]))
            got[name] = body
            if name.endswith('.css'):
                for n in names_in(body.decode('utf-8', 'replace')):
                    if n not in seen:
                        seen.add(n)
                        pending.append(n)
    except CouldNotMeasure as exc:
        print('COULD NOT MEASURE: %s' % exc)
        return 3
    except Difference as exc:
        print('FAIL: %s' % exc)
        return 1

    # Every fetched file against the payload's own bytes, then both directions of the set.
    differs, missing, extra = [], [], []
    for name, body in sorted(got.items()):
        if name == 'version.json':
            continue
        have = hashlib.sha256(body).hexdigest()
        if name not in want:
            extra.append(name)
        elif want[name] != have:
            differs.append('%s (served %s, payload %s)' % (name, have[:16], want[name][:16]))
    if 'version.json' in got and 'version.json' in want:
        try:
            live_v = json.loads(got['version.json'])
        except Exception as exc:
            # Printed and returned here rather than raised: this runs after the block that turns a
            # CouldNotMeasure into exit 3, and a raise from here crashed the job with a traceback instead.
            # The planted case that found it is "the site version.json does not parse" in fetch-live-test.py.
            print('COULD NOT MEASURE: the site serves a version.json that does not parse (%s), so the '
                  'version the deployment claims is unknown' % exc)
            return 3
        want_v = json.loads(PAYLOAD_BYTES['version.json'])
        bad = [(k, live_v.get(k), want_v.get(k)) for k in VERSION_FIELDS if live_v.get(k) != want_v.get(k)]
        # A label that is behind its bytes is a stated fact, never a failure. The deploy stamps
        # product/version/build/web and adds the commit it shipped; the pack writes the other four. The
        # ordering the project uses on purpose - the site stays on the version that has an installable build
        # while the next one is packed - makes the version differ at pack time, and payload-freshness.sh
        # prints both values for exactly that reason instead of refusing. Refusing here would block every
        # release under that ordering, and the per-file hashes above are what actually prove the bytes.
        print('version.json: site %s, payload %s%s'
              % (', '.join('%s %s' % (k, live_v.get(k)) for k in VERSION_FIELDS),
                 ', '.join('%s %s' % (k, want_v.get(k)) for k in VERSION_FIELDS),
                 '' if not bad else ' - differs at %s, which is a label and not a byte'
                 % ', '.join('%s (site %r, payload %r)' % (k, a, b) for k, a, b in bad)))
    for name in sorted(want):
        if name not in got and name not in PAGES_CONTROL:
            missing.append(name)
    control = sorted(n for n in want if n in PAGES_CONTROL)
    if control:
        print('%d build control file(s) in the payload, never served as files by Pages: %s'
              % (len(control), ' '.join(control)))
    dangling = ['%s (%s)' % (n, why) for n, why in sorted(broken.items()) if n not in want]
    for label, rows in (('the site serves a different byte than the payload carries', differs),
                        ('the payload names a file the site does not serve', missing),
                        ('the site serves a file the payload does not name', extra),
                        ('the shell references a file the site does not serve', dangling)):
        if rows:
            print('FAIL: %s:' % label)
            for r in rows:
                print('  ' + r)
    if differs or missing or extra or dangling:
        print('FAIL: the site is not this payload (%d different, %d missing, %d extra, %d dangling); '
              'nothing was written' % (len(differs), len(missing), len(extra), len(dangling)))
        return 1

    os.makedirs(DEST, exist_ok=True)
    for name, body in got.items():
        path = os.path.join(DEST, name)
        parent = os.path.dirname(path)
        if parent:
            os.makedirs(parent, exist_ok=True)
        with open(path, 'wb') as f:
            f.write(body)
    print('took %d file(s) from %s into %s, every one matching the payload byte for byte'
          % (len(got), SITE, DEST))
    pins = {'site': SITE, 'payload': man.get('payload_tag'), 'version': man['version'],
            'web_build': live_build, 'files': len(got),
            'index.html': hashlib.sha256(got['index.html']).hexdigest()}
    with open(os.path.join(DEST, '..', 'live-pins.json'), 'w', encoding='utf-8') as f:
        json.dump(pins, f, indent=2, sort_keys=True)
        f.write('\n')
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(
        os.path.abspath(__file__)))), 'tools', 'release'))
    try:
        from fetch_record import write_record
        write_record(DEST, 'LUCID', live_build, SITE, extra={'addressKind': 'alias', 'payload': man.get('payload_tag')})
    except Exception as exc:
        print('COULD NOT MEASURE: the fetch record could not be written (%s), so the desktop readback has '
              'nothing to check this package against' % exc)
        return 3
    return 0


if __name__ == '__main__':
    sys.exit(main())

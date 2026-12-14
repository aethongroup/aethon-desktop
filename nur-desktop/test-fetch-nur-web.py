# -*- coding: utf-8 -*-
"""The planted cases for fetch-nur-web.py, run before the fetcher is trusted with a package.

A gate that has only ever been seen to pass is a gate nobody has seen refuse. Run 48332990600 refused every
Nur cut for three legs on a comparison that could not pass, and the same three legs would have accepted a
tree that had drifted, so neither direction was trustworthy until both were shown. These cases serve a tiny
site from this machine - no network, no Cloudflare, no release - and check that the fetcher:

  1. accepts a tree that matches its manifest, and writes the served index.html with its own stamp intact;
  2. refuses a file whose sha256 does not match;
  3. refuses index.html when its length is one byte off;
  4. refuses a file the site does not have, which the site answers with index.html and a 200 - the reason
     this fetcher exists at all, because "it returned 200" packs HTML under every missing name;
  5. reads the manifest the site serves, and ignores a stale nur-files.json sitting beside it in the tree -
     the copy the tree used to carry, which trailed the deployment by two cuts;
  6. refuses a manifest that measures index.html with its cut stamp normalised to BUILD, which is how the
     old desktop manifest measured it: one measure, the served bytes;
  7. refuses a site that publishes no manifest, instead of falling back to a copy in the tree;
  8. refuses a manifest that names no deployment, instead of falling back to the alias.

Exit code is 0 only when every case behaves as its line says. Each line names the case, so a failure in the
workflow log says which one broke.
"""
import hashlib
import http.server
import json
import os
import re
import shutil
import socketserver
import subprocess
import sys
import tempfile
import threading

HERE = os.path.dirname(os.path.abspath(__file__))
FETCHER = os.path.join(HERE, 'fetch-nur-web.py')
RULES = os.path.join(HERE, '..', 'tools', 'release', 'fetch_rules.py')
STAMP = 'nur-web-vTEST'
INDEX = ('<!doctype html><html><head><meta name="build" content="%s">'
         '<link rel="stylesheet" href="app.css"></head><body>nur</body></html>' % STAMP).encode()
CSS = b'body{background:#F4EEDF}\n'
BUILD_META = re.compile(rb'(<meta name="build" content=")[^"]*(")')


def normalised(body):
    return BUILD_META.sub(rb'\1BUILD\2', body)


class Spa(http.server.SimpleHTTPRequestHandler):
    """Serves the temp site, and answers anything it does not have with index.html and a 200, like the real one."""

    def translate_path(self, path):
        rel = path.split('?', 1)[0].lstrip('/')
        full = os.path.join(self.directory, rel)
        if not os.path.isfile(full):
            full = os.path.join(self.directory, 'index.html')
        return full

    def log_message(self, *a):
        pass


def serve(directory):
    handler = lambda *a, **k: Spa(*a, directory=directory, **k)  # noqa: E731
    httpd = socketserver.TCPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, 'http://127.0.0.1:%d' % httpd.server_address[1]


def manifest(files):
    """The manifest as the deployment's generator writes it: the served bytes, every file including index.html."""
    entries = []
    for path, body in files:
        check = body
        entries.append({'path': path, 'bytes': len(check), 'sha256': hashlib.sha256(check).hexdigest()})
    return {'files': entries, 'bytes': sum(e['bytes'] for e in entries),
            'normalisation': 'index.html: the value of <meta name="build" content="..."> is replaced by the literal BUILD'}


def run_case(name, site_files, man, expect_ok, want, tmp, where='override', stale_tree=None,
             with_address=True):
    site = tempfile.mkdtemp(dir=tmp)
    for path, body in site_files:
        full = os.path.join(site, path)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, 'wb') as f:
            f.write(body)
    # The copy has to sit in a tree that looks like the repository, because the fetcher finds its rules by
    # walking up from its own file. A bare copy in a temp directory has no tools/release above it, so every
    # case failed with "fetch_rules.py was not found" - eight refusals that said nothing about the fetcher
    # and everything about where the harness put it. The rules are copied to the same relative place they
    # hold in the repo, and the fetcher's own search is left exactly as it ships: the harness moves to
    # match the product, never the other way round.
    box = tempfile.mkdtemp(dir=tmp)
    rules_dir = os.path.join(box, 'tools', 'release')
    os.makedirs(rules_dir, exist_ok=True)
    shutil.copy(RULES, os.path.join(rules_dir, 'fetch_rules.py'))
    fetcher_dir = os.path.join(box, 'nur-desktop')
    os.makedirs(fetcher_dir, exist_ok=True)
    shutil.copy(FETCHER, os.path.join(fetcher_dir, 'fetch-nur-web.py'))
    dest = tempfile.mkdtemp(dir=tmp)
    httpd, url = serve(site)
    # A manifest names the immutable deployment it describes. Here that is the little server above.
    if man is not None and with_address:
        man = dict(man, deployment_url=url)
    if where == 'site':
        with open(os.path.join(site, 'nur-files.json'), 'w', encoding='utf-8') as f:
            json.dump(man, f)
    if where == 'override':
        with open(os.path.join(box, 'nur-files.json'), 'w', encoding='utf-8') as f:
            json.dump(man, f)
    if stale_tree is not None:
        with open(os.path.join(box, 'nur-files.json'), 'w', encoding='utf-8') as f:
            json.dump(stale_tree, f)
    args = [sys.executable, os.path.join(fetcher_dir, 'fetch-nur-web.py'), url, dest]
    if where == 'override':
        args += ['--manifest', os.path.join(box, 'nur-files.json')]
    try:
        p = subprocess.run(args, capture_output=True, text=True, timeout=120)
    finally:
        httpd.shutdown()
        httpd.server_close()
    out = p.stdout + p.stderr
    ok = (p.returncode == 0) if expect_ok else (p.returncode != 0 and want in out)
    print('%s %s' % ('PASS' if ok else 'FAIL', name))
    if not ok:
        print('     expected %s%s, got rc=%d' % ('exit 0' if expect_ok else 'a refusal containing %r' % want,
                                                 '' if expect_ok else '', p.returncode))
        for line in out.strip().splitlines()[-8:]:
            print('     | ' + line)
    if ok and expect_ok:
        # The package must carry the served bytes, not the normalised ones: the app shows that stamp.
        got = open(os.path.join(dest, 'index.html'), 'rb').read()
        if got != INDEX:
            print('FAIL %s: the index.html written into the package is not the served file' % name)
            return False
        print('PASS %s: the packaged index.html keeps its served stamp %s' % (name, STAMP))
    return ok


def main():
    if not os.path.exists(FETCHER):
        print('FAIL no fetcher at %s' % FETCHER)
        return 1
    base = [('index.html', INDEX), ('app.css', CSS)]
    tmp = tempfile.mkdtemp()
    results = []
    try:
        results.append(run_case('a tree that matches its manifest is accepted',
                                base, manifest(base), True, None, tmp))
        wrong = manifest(base)
        for e in wrong['files']:
            if e['path'] == 'app.css':
                e['sha256'] = '0' * 64
        results.append(run_case('a file whose sha256 does not match is refused',
                                base, wrong, False, 'sha256 differs', tmp))
        off = manifest(base)
        for e in off['files']:
            if e['path'] == 'index.html':
                e['bytes'] = e['bytes'] + 1
        results.append(run_case('index.html one byte off is refused',
                                base, off, False, 'length', tmp))
        missing = base + [('missing.js', b'never served')]
        man = manifest(base)
        man['files'].append({'path': 'missing.js', 'bytes': 10,
                             'sha256': hashlib.sha256(b'0123456789').hexdigest()})
        man['bytes'] += 10
        results.append(run_case('a missing file answered with index.html is refused',
                                base, man, False, 'did not match the tested build', tmp))
        # The tree used to carry a generated manifest that trailed the site by two cuts. A stale copy beside
        # the fetcher must change nothing: the site's own manifest is the one read.
        stale = manifest([('index.html', b'<html><head><meta name="build" content="nur-web-vOLD"></head></html>')])
        results.append(run_case('a stale copy in the tree is ignored, the site\'s manifest is read',
                                base, manifest(base), True, None, tmp, where='site', stale_tree=stale))
        # The old desktop rule, kept as a refusal: a manifest that measures index.html with its stamp
        # normalised to BUILD must not pass, because then index.html is the one file whose bytes can
        # disagree with the site. One measure, the served bytes.
        norm = manifest(base)
        for e in norm['files']:
            if e['path'] == 'index.html':
                e['bytes'] = len(normalised(INDEX))
                e['sha256'] = hashlib.sha256(normalised(INDEX)).hexdigest()
        norm['bytes'] = sum(e['bytes'] for e in norm['files'])
        results.append(run_case('a manifest that measures index.html with its stamp normalised is refused',
                                base, norm, False, 'length', tmp, where='site'))
        # No fallback to the alias: a manifest that cannot name its deployment is refused, because a pin that
        # degrades to "whatever is live now" is not a pin.
        results.append(run_case('a manifest with no deployment address is refused',
                                base, manifest(base), False, 'carries no deployment_url', tmp,
                                where='override', with_address=False))
        results.append(run_case('a site that publishes no manifest is refused',
                                base, None, False, 'did not answer with a manifest', tmp, where='absent'))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    print('%d of %d planted cases behaved as their line says' % (sum(1 for r in results if r), len(results)))
    return 0 if all(results) else 1


if __name__ == '__main__':
    sys.exit(main())

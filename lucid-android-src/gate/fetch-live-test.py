#!/usr/bin/env python3
"""Plant each failure the fetcher must catch, and watch it catch them.

A fetcher is an instrument, and an instrument nobody has watched fail is a fetcher whose green means
nothing. This one has a worse failure mode than most: "the site matches the payload" and "I could not
fetch the site" are one word apart in a log and opposite in meaning, so the cases below are mostly about
the second never being printed for the first.

Every case runs the real entry point as a subprocess against a real HTTP server on 127.0.0.1, with the
payload built in a temp directory. No network, no gh, no release.

Usage: python3 lucid-android-src/gate/fetch-live-test.py
"""
import hashlib
import http.server
import io
import json
import os
import shutil
import socketserver
import subprocess
import sys
import tarfile
import tempfile
import threading

HERE = os.path.dirname(os.path.abspath(__file__))
FETCH = os.path.join(HERE, 'fetch-live.py')

INDEX = b'''<!doctype html>
<html><head><meta name="build" content="vd1af17a">
<link rel="stylesheet" href="styles.css">
<script src="app.js"></script>
</head><body><img src="icon.png"><p>LUCID</p></body></html>
'''
CSS = b'body{background:url(icon.png)}'
APP = b'console.log("lucid");\n'
ICON = b'\x89PNG\r\n\x1a\n' + b'\x00' * 32
SW = b'const C = "vd1af17a";\n'
VERSION = b'{"product":"lucid","version":"1.10.14","build":"vd1af17a"}\n'
# The four files Pages reads and never serves. A payload packs them; the site 404s them; the fetcher must
# skip them by name and say so, or every payload is refused for a fact about Pages rather than a defect.
CONTROL = {'_headers': b'/*\n  X-Frame-Options: DENY\n', '_redirects': b'/a /b 301\n',
           '_routes.json': b'{"version":1}\n', '_worker.js': b'export default {}\n'}
# The deploy stamps the commit it shipped into version.json; the pack does not write one. That byte
# difference is not a drift, and the field that carries it is named as ignored rather than compared.
DEPLOY_VERSION = b'{"product":"lucid","version":"1.10.14","build":"vd1af17a","commit":"5caaa927"}\n'


def tree(extra=None, mutate=None):
    """A web tree as a dict name -> bytes."""
    t = {'index.html': INDEX, 'styles.css': CSS, 'app.js': APP, 'icon.png': ICON,
         'sw.js': SW, 'version.json': VERSION}
    t.update(CONTROL)
    if extra:
        t.update(extra)
    if mutate:
        t.update(mutate)
    return t


def write_tree(root, files, drop_control=True):
    """What a deployment serves: everything but the build control files, which Pages never serves."""
    for name, body in files.items():
        if drop_control and name in CONTROL:
            continue
        p = os.path.join(root, name)
        os.makedirs(os.path.dirname(p), exist_ok=True) if os.path.dirname(p) else None
        with open(p, 'wb') as f:
            f.write(body)


def build_payload(tmp, files, extra_member=None):
    """A manifest plus a web tarball, exactly as make-payload.mjs writes them."""
    tar_path = os.path.join(tmp, 'lucid-web.tar.gz')
    with tarfile.open(tar_path, 'w:gz') as t:
        for name, body in files.items():
            info = tarfile.TarInfo('./' + name)
            info.size = len(body)
            t.addfile(info, io.BytesIO(body))
        if extra_member:
            info = tarfile.TarInfo('./' + extra_member)
            info.size = 4
            t.addfile(info, io.BytesIO(b'gone'))
    man = {'product': 'lucid', 'payload_tag': 'lucide-payload-test', 'version': '1.10.14',
           'web_build': 'vd1af17a', 'assets': {}, 'desktop_files': {}}
    man_path = os.path.join(tmp, 'lucid-payload-manifest.json')
    with open(man_path, 'w', encoding='utf-8') as f:
        json.dump(man, f)
    return man_path, tar_path


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve(root):
    handler = lambda *a, **k: Handler(*a, directory=root, **k)
    srv = socketserver.TCPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, 'http://127.0.0.1:%d' % srv.server_address[1]


def run(site, dest, man=None, tar=None, extra_env=None):
    env = dict(os.environ)
    for k in ('LUCID_MANIFEST', 'LUCID_WEB_TARBALL', 'LUCID_PAYLOAD_TAG', 'LUCID_EXPECT_BUILD'):
        env.pop(k, None)
    if man:
        env['LUCID_MANIFEST'] = man
    if tar:
        env['LUCID_WEB_TARBALL'] = tar
    env.update(extra_env or {})
    p = subprocess.run([sys.executable, FETCH, site, dest], capture_output=True, text=True, env=env)
    return p.returncode, (p.stdout + p.stderr).strip()


def main():
    bad = 0
    tmp = tempfile.mkdtemp(prefix='fetch-live-test-')
    try:
        base = tree()
        payload_man, payload_tar = build_payload(tmp, base)

        # 1. The tree the payload was cut from: passes, and says how many files it compared.
        good = os.path.join(tmp, 'good')
        write_tree(good, tree(mutate={'version.json': DEPLOY_VERSION}))
        srv, site = serve(good)
        rc, out = run(site, os.path.join(tmp, 'out1'), payload_man, payload_tar)
        ok = (rc == 0 and 'every one matching the payload byte for byte' in out and 'took 6 file' in out
              and '4 build control file(s)' in out and 'version.json: site ' in out)
        print('  %-46s exit %d %s' % ('the payload\'s own tree', rc, 'ok' if ok else 'WRONG'))
        if not ok:
            print(out)
        bad += 0 if ok else 1
        srv.shutdown()

        # 2. One file differs by a byte: refuses and names that file.
        served = os.path.join(tmp, 'diff')
        write_tree(served, tree(mutate={'app.js': APP + b' '}))
        srv, site = serve(served)
        rc, out = run(site, os.path.join(tmp, 'out2'), payload_man, payload_tar)
        ok = rc == 1 and 'app.js' in out and 'different byte' in out
        print('  %-46s exit %d %s' % ('one file differs by a byte', rc, 'ok' if ok else 'WRONG'))
        if not ok:
            print(out)
        bad += 0 if ok else 1
        srv.shutdown()

        # 3. The payload names a file the site does not serve: refuses and names it.
        p3 = os.path.join(tmp, 'p3')
        os.makedirs(p3, exist_ok=True)
        man3, tar3 = build_payload(p3, base, extra_member='ghost.js')
        srv, site = serve(good)
        rc, out = run(site, os.path.join(tmp, 'out3'), man3, tar3)
        ok = rc == 1 and 'ghost.js' in out and 'does not serve' in out
        print('  %-46s exit %d %s' % ('payload names a file the site lacks', rc, 'ok' if ok else 'WRONG'))
        if not ok:
            print(out)
        bad += 0 if ok else 1
        srv.shutdown()

        # 4. The site serves a file the payload does not name: refuses and names it.
        extra_page = INDEX.replace(b'</head>', b'<script src="extra.js"></script></head>')
        served4 = os.path.join(tmp, 'extra')
        write_tree(served4, tree(extra={'extra.js': b'console.log("x")'}, mutate={'index.html': extra_page}))
        srv, site = serve(served4)
        rc, out = run(site, os.path.join(tmp, 'out4'), payload_man, payload_tar)
        ok = rc == 1 and 'extra.js' in out and 'does not name' in out
        print('  %-46s exit %d %s' % ('site serves a file the payload does not name', rc, 'ok' if ok else 'WRONG'))
        if not ok:
            print(out)
        bad += 0 if ok else 1
        srv.shutdown()

        # 5a. The site answers 404 for index.html: could not measure, never a difference.
        empty = os.path.join(tmp, 'empty')
        os.makedirs(empty, exist_ok=True)
        srv, site = serve(empty)
        rc, out = run(site, os.path.join(tmp, 'out5'), payload_man, payload_tar)
        ok = rc == 3 and 'COULD NOT MEASURE' in out and 'FAIL' not in out
        print('  %-46s exit %d %s' % ('the site answers 404', rc, 'ok' if ok else 'WRONG'))
        if not ok:
            print(out)
        bad += 0 if ok else 1
        srv.shutdown()

        # 5b. The site is not listening at all: could not measure.
        rc, out = run('http://127.0.0.1:9', os.path.join(tmp, 'out5b'), payload_man, payload_tar)
        ok = rc == 3 and 'COULD NOT MEASURE' in out
        print('  %-46s exit %d %s' % ('nothing is listening', rc, 'ok' if ok else 'WRONG'))
        if not ok:
            print(out)
        bad += 0 if ok else 1

        # 6. The manifest cannot be read: could not measure, and says so rather than comparing nothing.
        srv, site = serve(good)
        rc, out = run(site, os.path.join(tmp, 'out6'), os.path.join(tmp, 'no-such-manifest.json'), payload_tar)
        ok = rc == 3 and 'COULD NOT MEASURE' in out and 'FAIL' not in out
        print('  %-46s exit %d %s' % ('the manifest cannot be read', rc, 'ok' if ok else 'WRONG'))
        if not ok:
            print(out)
        bad += 0 if ok else 1

        # 7. The payload carries no web tarball: there are no per-file hashes, so nothing is compared.
        rc, out = run(site, os.path.join(tmp, 'out7'), payload_man, None)
        ok = rc == 3 and 'COULD NOT MEASURE' in out
        print('  %-46s exit %d %s' % ('the payload has no web tarball', rc, 'ok' if ok else 'WRONG'))
        if not ok:
            print(out)
        bad += 0 if ok else 1
        srv.shutdown()

        # 8. The page carries no build id: not this product's shell, so not measured.
        nobuild = os.path.join(tmp, 'nobuild')
        write_tree(nobuild, tree(mutate={'index.html': b'<!doctype html><html><body>hello</body></html>'}))
        srv, site = serve(nobuild)
        rc, out = run(site, os.path.join(tmp, 'out8'), payload_man, payload_tar)
        ok = rc == 3 and 'COULD NOT MEASURE' in out
        print('  %-46s exit %d %s' % ('the page carries no build id', rc, 'ok' if ok else 'WRONG'))
        if not ok:
            print(out)
        bad += 0 if ok else 1
        srv.shutdown()

        # 9. The site advertises a different version than the payload carries: refuses and names both.
        stale = os.path.join(tmp, 'stale')
        write_tree(stale, tree(mutate={'version.json': b'{"product":"lucid","version":"1.10.13",'
                                                     b'"build":"vd1af17a","commit":"5caaa927"}\n'}))
        srv, site = serve(stale)
        rc, out = run(site, os.path.join(tmp, 'out9'), payload_man, payload_tar)
        # A version label behind its bytes is the project's deliberate ordering at pack time (the site stays
        # on the version that has an installable build), so it is printed as a fact and not refused: the
        # per-file hashes are what prove the bytes, and refusing here would block every release.
        ok = rc == 0 and 'version 1.10.13' in out and 'version 1.10.14' in out and 'a label and not a byte' in out
        print('  %-46s exit %d %s' % ('the site advertises an older version (a label, not a byte)', rc, 'ok' if ok else 'WRONG'))
        if not ok:
            print(out)
        bad += 0 if ok else 1
        srv.shutdown()

        # 10. version.json that does not parse: could not measure, never "no differences".
        junk = os.path.join(tmp, 'junk')
        write_tree(junk, tree(mutate={'version.json': b'{oops not json\n'}))
        srv, site = serve(junk)
        rc, out = run(site, os.path.join(tmp, 'out10'), payload_man, payload_tar)
        ok = rc == 3 and 'COULD NOT MEASURE' in out and 'does not parse' in out
        print('  %-46s exit %d %s' % ('the site version.json does not parse', rc, 'ok' if ok else 'WRONG'))
        if not ok:
            print(out)
        bad += 0 if ok else 1
        srv.shutdown()

        # 11. A control file the payload carries and the site serves anyway: nothing to refuse, because the
        # file was never compared - but the skip must not have swallowed a real difference elsewhere.
        ctl = os.path.join(tmp, 'ctl')
        write_tree(ctl, tree(mutate={'version.json': DEPLOY_VERSION, 'app.js': APP + b' '}), drop_control=False)
        srv, site = serve(ctl)
        rc, out = run(site, os.path.join(tmp, 'out11'), payload_man, payload_tar)
        ok = rc == 1 and 'app.js' in out and 'different byte' in out
        print('  %-46s exit %d %s' % ('control files served, and a real difference still found', rc, 'ok' if ok else 'WRONG'))
        if not ok:
            print(out)
        bad += 0 if ok else 1
        srv.shutdown()

        # 12. gh refuses to look. The message must carry gh's own words and must say that this is the API
        # refusing, not the release being absent: on 2026-12-11 a guard run reported "release not found"
        # for a payload release that was published, because the installation's API budget was exhausted
        # and gh was answering 403. A fetcher that cannot repeat what its tool said turns "not allowed to
        # look" into "does not exist", and the second is a fact about the payload.
        bindir = os.path.join(tmp, 'fakebin')
        os.makedirs(bindir, exist_ok=True)
        fake = os.path.join(bindir, 'gh')
        with open(fake, 'w') as f:
            f.write('#!/bin/sh\necho "HTTP 403: API rate limit exceeded for installation" >&2\nexit 1\n')
        os.chmod(fake, 0o755)
        good = os.path.join(tmp, 'good12')
        write_tree(good, tree())
        srv2, site2 = serve(good)
        temp12 = os.path.join(tmp, 'temp12')
        os.makedirs(temp12, exist_ok=True)
        rc, out = run(site2, os.path.join(tmp, 'out12'), extra_env={
            'LUCID_PAYLOAD_TAG': 'lucide-payload-v889',
            'PATH': bindir + os.pathsep + os.environ.get('PATH', ''),
            'RUNNER_TEMP': temp12,
        })
        ok = (rc == 3 and '403' in out and 'rate limit' in out.lower()
              and 'refusing to look' in out)
        print('  %-46s exit %d %s' % ("gh refused: the message carries gh's words", rc, 'ok' if ok else 'WRONG'))
        if not ok:
            print(out)
        bad += 0 if ok else 1
        srv2.shutdown()
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    if bad:
        print('FAIL: %d planted case(s) did not behave; a fetcher that cannot fail on demand cannot be '
              'trusted when it passes' % bad)
        return 1
    print('fetch-live: every planted case behaves')
    return 0


if __name__ == '__main__':
    sys.exit(main())

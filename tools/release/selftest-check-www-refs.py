#!/usr/bin/env python3
"""Prove the asset gate can go red for every fault it names, and never green when it cannot read.

A gate that can only pass is worth nothing. This builds a package, breaks one thing at a time, and
asserts the exit code the gate must produce for that break:

  green    a complete package, including a .gz carried as <path>.bin and an icon named only by the
           web app manifest
  1        a script the page asks for is missing
  1        a stylesheet is missing
  1        an icon named only by the web app manifest is missing
  1        a path the service worker precaches is missing
  1        a file the deployment manifest names is absent
  1        the page's build stamp is not the one this package was supposed to carry
  2        an empty directory
  2        a file that is not a zip
  2        a directory with no index.html
  2        a manifest that cannot be read
  2        no directory and no --apk

Usage: selftest-check-www-refs.py [path to check-www-refs.py]
Exit 0 when every case produced the code it must; 1 otherwise, naming the cases that did not.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
GATE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'check-www-refs.py')

PAGE = """<!doctype html>
<html><head>
<meta name="build" content="selftest-v1">
<link rel="manifest" href="m.webmanifest">
<link rel="stylesheet" href="app.css">
<script src="app.js"></script>
<script src="data/packed.js.gz"></script>
</head><body><img src="icons/favicon.svg"></body></html>
"""

WEBMANIFEST = json.dumps({"icons": [{"src": "icons/icon-192.png"}, {"src": "icons/only-in-manifest.png"}]})
SW = 'const CACHE = ["app.js", "app.css", "data/precached.json"];\n'
MANIFEST = {
    "build": {"stamp": "selftest-v1"},
    "files": [
        {"path": "index.html"},
        {"path": "app.js"},
        {"path": "app.css"},
        {"path": "m.webmanifest"},
        {"path": "sw.js"},
        {"path": "data/precached.json"},
        {"path": "data/packed.js.gz"},
        {"path": "icons/favicon.svg"},
        {"path": "icons/icon-192.png"},
        {"path": "icons/only-in-manifest.png"},
    ],
}


def build(root):
    """A complete package: every reference resolves, including the .gz as .bin."""
    os.makedirs(os.path.join(root, 'data'), exist_ok=True)
    os.makedirs(os.path.join(root, 'icons'), exist_ok=True)
    files = {
        'index.html': PAGE,
        'app.js': 'console.log(1);\n',
        'app.css': 'body{}\n',
        'm.webmanifest': WEBMANIFEST,
        'sw.js': SW,
        'data/precached.json': '{}\n',
        'data/packed.js.gz.bin': 'packed\n',
        'icons/favicon.svg': '<svg/>\n',
        'icons/icon-192.png': 'png\n',
        'icons/only-in-manifest.png': 'png\n',
    }
    for name, body in files.items():
        with open(os.path.join(root, name), 'w', encoding='utf-8') as fh:
            fh.write(body)


def run(args):
    p = subprocess.run([sys.executable, GATE] + args, capture_output=True, text=True)
    return p.returncode, (p.stdout or '') + (p.stderr or '')


def main():
    tmp = tempfile.mkdtemp(prefix='wwwrefs-selftest-')
    cases = []
    try:
        base = os.path.join(tmp, 'good')
        build(base)
        man = os.path.join(tmp, 'nur-files.json')
        with open(man, 'w', encoding='utf-8') as fh:
            json.dump(MANIFEST, fh)

        cases.append(('green: a complete package with the .gz as .bin', 0,
                      ['--dir', base, '--manifest', man, '--expect-stamp', 'selftest-v1']))

        def broken(name, rel, expect=1, extra=None):
            d = os.path.join(tmp, name)
            shutil.copytree(base, d)
            os.remove(os.path.join(d, rel))
            args = ['--dir', d]
            if extra:
                args += extra
            return (name, expect, args)

        cases.append(broken('1: a script the page asks for is missing', 'app.js'))
        cases.append(broken('1: a stylesheet the page asks for is missing', 'app.css'))
        cases.append(broken('1: an icon named only by the web app manifest is missing',
                            'icons/only-in-manifest.png'))
        cases.append(broken('1: a path the service worker precaches is missing',
                            'data/precached.json'))
        cases.append(broken('1: a file the deployment manifest names is absent',
                            'icons/icon-192.png', extra=['--manifest', man]))
        cases.append(('1: the page is stamped something else', 1,
                      ['--dir', base, '--expect-stamp', 'selftest-v2']))
        cases.append(('2: an empty directory', 2, ['--dir', os.path.join(tmp, 'empty')]))
        cases.append(('2: a file that is not a zip', 2, ['--apk', os.path.join(base, 'app.js')]))
        cases.append(('2: a directory with no index.html', 2, ['--dir', os.path.join(tmp, 'noindex')]))
        cases.append(('2: a manifest that cannot be read', 2,
                      ['--dir', base, '--manifest', os.path.join(tmp, 'no-such-manifest.json')]))
        cases.append(('2: nothing to check', 2, []))

        os.makedirs(os.path.join(tmp, 'empty'))
        os.makedirs(os.path.join(tmp, 'noindex'))
        with open(os.path.join(tmp, 'noindex', 'app.js'), 'w') as fh:
            fh.write('x')

        # and one APK, so --apk is proven too: a zip whose assets/www is the good package
        apk = os.path.join(tmp, 'good.apk')
        with zipfile.ZipFile(apk, 'w', zipfile.ZIP_DEFLATED) as z:
            for dirpath, _dirs, files in os.walk(base):
                for f in files:
                    full = os.path.join(dirpath, f)
                    z.write(full, 'assets/www/' + os.path.relpath(full, base).replace(os.sep, '/'))
        cases.append(('green: the same package read straight out of an APK', 0,
                      ['--apk', apk, '--manifest', man, '--expect-stamp', 'selftest-v1']))

        bad = 0
        for label, want, args in cases:
            got, out = run(args)
            ok = got == want
            print('%-4s %-62s want %d, got %d' % ('ok' if ok else 'FAIL', label, want, got))
            if not ok:
                bad += 1
                for line in out.strip().splitlines()[-6:]:
                    print('       %s' % line)
        print()
        if bad:
            print('SELFTEST FAIL: %d of %d cases did not produce the exit code they must' % (bad, len(cases)))
            return 1
        print('SELFTEST PASS: %d cases, each producing the exit code it must' % len(cases))
        return 0
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    sys.exit(main())

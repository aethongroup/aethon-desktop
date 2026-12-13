#!/usr/bin/env python3
"""Prove check-download-links.py can go red, on a tree built for the purpose.

A gate that has only ever been seen green is not a gate. This builds a small correct tree in a
temporary directory, asserts the gate is green on it, then plants one drift at a time and asserts the
gate goes red naming the product and the side that disagreed:

  1. a /dl rule that still names our /gh door while the feed row names the release asset - the state
     every row was in until 2026-12-13, and the shape that took every download down with the Worker;
  2. a product the feed carries and the tree has no document for - /version/<product> answers 404 for
     a build the page offers.

No network, no generation: the fixtures are written here, so this runs in a second and can run on
every change to the gate.

Usage: test-download-links.py [--keep]
"""
import json
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
GATE = os.path.join(HERE, 'check-download-links.py')
ASSET = 'https://github.com/aethongroup/aethon-desktop/releases/download/alpha-v1.0.0/Alpha-1.0.0.exe'
DOOR = 'https://datum-dl.pages.dev/gh/aethongroup/aethon-desktop/alpha-v1.0.0/Alpha-1.0.0.exe'


def build(root, rule_target=ASSET, product_doc=True, version_target=None):
    os.makedirs(os.path.join(root, 'version'), exist_ok=True)
    feed = {'generated': '2026-12-13T00:00:00.000Z', 'products': {'alpha': {'platforms': {
        'windows': {'state': 'build', 'version': '1.0.0', 'tag': 'alpha-v1.0.0',
                    'file': 'Alpha-1.0.0.exe', 'url': ASSET, 'door': DOOR,
                    'size': 10, 'published': '2026-12-13T00:00:00Z', 'sha256': 'a' * 64}}}}}
    open(os.path.join(root, 'versions.json'), 'w', encoding='utf8').write(json.dumps(feed, indent=2) + '\n')
    open(os.path.join(root, 'index.html'), 'w', encoding='utf8').write(
        '<html><body><a href="%s">Download</a></body></html>\n' % ASSET)
    open(os.path.join(root, '_redirects'), 'w', encoding='utf8').write(
        '# fixture\n/dl/alpha/windows %s 302\n/latest/alpha/windows %s 302\n/versions /versions.json 302\n'
        '/version/alpha/windows %s\n/sha256/alpha/windows /sha256/alpha/windows.txt 200\n'
        % (rule_target, ASSET, version_target or '/version/alpha/windows.json 200'))
    if product_doc:
        open(os.path.join(root, 'version', 'alpha.json'), 'w', encoding='utf8').write(
            json.dumps({'product': 'alpha', 'platforms': feed['products']['alpha']['platforms']}) + '\n')


def run(root):
    r = subprocess.run([sys.executable, GATE, root], capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr


def main():
    keep = '--keep' in sys.argv
    cases = []
    with tempfile.TemporaryDirectory() as tmp:
        good = os.path.join(tmp, 'good'); build(good)
        cases.append(('the correct tree is green', good, 0, None))
        door = os.path.join(tmp, 'door'); build(door, rule_target=DOOR)
        cases.append(('a rule naming the door while the feed names the asset is red', door, 1, 'alpha/windows'))
        nodoc = os.path.join(tmp, 'nodoc'); build(nodoc, product_doc=False)
        cases.append(('a product with no document is red', nodoc, 1, 'alpha'))
        worker = os.path.join(tmp, 'worker'); build(
            worker, version_target='https://aethon-dl.aethongroup.workers.dev/version/alpha/windows 302')
        cases.append(('an update route naming the Worker for a public row is red', worker, 1, 'alpha/windows'))
        bad = 0
        for name, root, want, must_name in cases:
            code, out = run(root)
            named = must_name is None or must_name in out
            ok = code == want and named
            bad += not ok
            print(('PASS' if ok else 'FAIL') + ': ' + name + ' (exit %d, wanted %d%s)'
                  % (code, want, '' if named else ', and the message never named %s' % must_name))
            if not ok:
                print('  --- the gate said ---')
                for line in out.strip().splitlines()[:8]:
                    print('  ' + line)
        if keep:
            print('fixtures kept under ' + tmp)
    if bad:
        print('FAIL: %d of %d planted shapes were not judged as they must be' % (bad, len(cases)))
        return 1
    print('all %d planted shapes judged correctly: the gate can go red, and it names the side that drifted' % len(cases))
    return 0


if __name__ == '__main__':
    sys.exit(main())

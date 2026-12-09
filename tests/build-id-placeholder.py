#!/usr/bin/env python3
"""Two assertions about the build id and the placeholder it is stamped over.

The tree carries a placeholder in the id-bearing fields - index.html's two metas and sw.js's C - and
the deploy overwrites them with the real content id. A placeholder that looks like a real id is a trap:
'lucid-build' reading 'v868' in the repo is believed by anyone who reads it, person or gate. So the
placeholder becomes the word 'unstamped', and these are the two assertions that make that safe.

(b) is the point. Derive the id from a tree stamped 'v868', derive it again from the same tree stamped
    'unstamped', and the two ids must be identical. If the blanking rule is right they are, because the
    id-bearing fields are normalised out before hashing; if the rule is wrong the placeholder is inside
    the id, and this is the only test that says so.

(a) is idempotence. Stamp a tree with a known id, hash it, stamp the same tree again with that same id,
    hash again, and the two hashes must be equal. It is worth keeping, but on its own it would pass even
    if the placeholder leaked into the id, because both runs would use the same placeholder.

    python3 tests/build-id-placeholder.py
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile

SRC = 'lucid-web'
BUILD_ID = os.path.join('tools', 'release', 'build-id.py')


def set_placeholder(tree, value):
    """Write `value` into every field the id is stamped into."""
    page = os.path.join(tree, 'index.html')
    s = open(page, encoding='utf-8').read()
    s2 = re.sub(r'(<meta name="(?:build|lucid-build)" content=")[^"]*(")',
                lambda m: m.group(1) + value + m.group(2), s)
    if s2 == s and value not in s:
        raise SystemExit('FAIL: index.html carries no id-bearing meta to stamp')
    open(page, 'w', encoding='utf-8').write(s2)
    sw = os.path.join(tree, 'sw.js')
    t = open(sw, encoding='utf-8').read()
    t2 = re.sub(r'(const C = ")[^"]*(";)', lambda m: m.group(1) + value + m.group(2), t, count=1)
    if t2 == t and value not in t:
        raise SystemExit('FAIL: sw.js carries no cache constant to stamp')
    open(sw, 'w', encoding='utf-8').write(t2)


def derive(tree):
    out = subprocess.run([sys.executable, BUILD_ID, 'lucid', '--from-tree', tree],
                         capture_output=True, text=True)
    if out.returncode != 0:
        raise SystemExit('FAIL: build-id.py could not derive an id: ' + (out.stderr or out.stdout).strip()[:300])
    return out.stdout.strip().splitlines()[-1].strip()


def main():
    root = tempfile.mkdtemp(prefix='buildid-')
    try:
        old_tree = os.path.join(root, 'stamped-v868')
        new_tree = os.path.join(root, 'stamped-unstamped')
        shutil.copytree(SRC, old_tree)
        shutil.copytree(SRC, new_tree)
        set_placeholder(old_tree, 'v868')
        set_placeholder(new_tree, 'unstamped')

        id_old = derive(old_tree)
        id_new = derive(new_tree)
        print('(b) same tree, placeholder v868 -> %s, placeholder unstamped -> %s' % (id_old, id_new))
        if id_old != id_new:
            print('FAIL: the placeholder is inside the id. A tree stamped differently would ship a '
                  'different build id, so the blanking rule does not cover every field the stamp writes.')
            return 1
        print('(b) PASS: the placeholder does not reach the id')

        # (a) idempotence: stamp the derived id back into the tree and derive again.
        first = derive(new_tree)
        set_placeholder(new_tree, first)
        second = derive(new_tree)
        print('(a) stamped %s, derived %s, stamped again, derived %s' % (id_new, first, second))
        if first != second:
            print('FAIL: stamping the id back into the tree moved the id, so the stamp is not idempotent')
            return 1
        print('(a) PASS: stamping the id twice leaves the id alone')
        return 0
    finally:
        shutil.rmtree(root, ignore_errors=True)


if __name__ == '__main__':
    sys.exit(main())

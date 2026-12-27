#!/usr/bin/env python3
"""THE PAGE THIS RUN EMBEDS IS THE PAGE THIS TREE BUILDS.

Measured 2026-12-27, run 52096364686: the run was ordered against the gate store's page,
md5 dd52aedbd49ecea54c93720407b5686b, BUILD='almahdy-1.0.50', and the tree at 3d5548cdf built
md5 0dd431f9c19d48341666679e98249080, BUILD='almahdy-1.0.48'. The APK carried the 1.0.48 page
under a 1.0.50 number. Nothing in the run compared the two, because every row that could have
compared them compared a page with itself: the end row compared the FETCHED page's digest with
the ORDERED digest, and both were the gate's.

The publish path already assumes the answer. Its own comment, at the PAGE_SITE resolution:

    The gate store already holds this version's page - it was refreshed for the gate run - and
    the page's bytes are the same on both hosts, because both are built from this tree.

That assumption is what broke. This row asks it instead of stating it: it builds the page from
the tree at dispatch and compares the bytes with the page this run is about to embed. A tree and
a store that disagree by one BUILD label disagree about which page a phone will paint.

  exit 0  the built page and the embedded page are the same bytes
  exit 1  they are not - both digests, both labels, and the sizes are printed
  exit 3  COULD-NOT-RUN: no served page, no tree, or a build that failed. A build that did not
          run is not agreement, so it is never a pass.

The build runs in a COPY of the tree. build.py writes index.html, _worker.js and sw.js where it
runs, so a check that built in place would rewrite the tree it was asked to measure.
"""
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

BUILD_RE = re.compile(r"BUILD='([^']*)'")


def md5_of(path):
    h = hashlib.md5()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def size_of(path):
    try:
        return os.path.getsize(path)
    except OSError:
        return -1


def label_of(path):
    """The BUILD label a page declares, or '' when it declares none. For the diagnosis line only."""
    try:
        with open(path, 'rb') as f:
            head = f.read(4096).decode('utf8', 'replace')
        m = BUILD_RE.search(head)
        if m:
            return m.group(1)
        with open(path, 'r', encoding='utf8', errors='replace') as f:
            for line in f:
                m = BUILD_RE.search(line)
                if m:
                    return m.group(1)
    except OSError:
        return ''
    return ''


def build_tree(tree, label=None, timeout=300):
    """Build the page from a COPY of the tree. Returns (path, log) or raises BuildFailed."""
    if not os.path.isdir(tree):
        raise BuildFailed('no tree at %s' % tree)
    if not os.path.isfile(os.path.join(tree, 'build.py')):
        raise BuildFailed('no build.py in %s, so this tree cannot say what page it publishes' % tree)
    tmp = tempfile.mkdtemp(prefix='tree-page-')
    copy = os.path.join(tmp, 'tree')
    shutil.copytree(tree, copy, symlinks=True,
                    ignore=shutil.ignore_patterns('.git', 'node_modules', '__pycache__'))
    cmd = [sys.executable, 'build.py'] + ([label] if label else [])
    try:
        p = subprocess.run(cmd, cwd=copy, capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired:
        raise BuildFailed('the tree build did not finish in %ds' % timeout)
    log = ((p.stdout or '') + (p.stderr or '')).strip()
    if p.returncode != 0:
        raise BuildFailed('the tree build failed (exit %d): %s'
                          % (p.returncode, ' | '.join(log.splitlines()[-4:]) or 'no output'))
    out = os.path.join(copy, 'index.html')
    if not os.path.isfile(out) or os.path.getsize(out) == 0:
        raise BuildFailed('the tree build wrote no index.html')
    return out, log, tmp


class BuildFailed(Exception):
    pass


def check(tree, served, label=None, verbose=True):
    """Returns an exit code: 0 agree, 1 disagree, 3 could not run."""
    say = (lambda s: print(s)) if verbose else (lambda s: None)

    if not os.path.isfile(served):
        say('COULD-NOT-RUN: there is no page at %s, so this run has nothing to compare the tree with' % served)
        return 3
    if size_of(served) <= 0:
        say('COULD-NOT-RUN: the page at %s is empty, and an empty page agrees with nothing' % served)
        return 3

    try:
        built, log, tmp = build_tree(tree, label)
    except BuildFailed as e:
        say('COULD-NOT-RUN: %s' % e)
        return 3

    try:
        b_md5, s_md5 = md5_of(built), md5_of(served)
        b_size, s_size = size_of(built), size_of(served)
        b_label, s_label = label_of(built), label_of(served)
        say('the page this tree builds: %s (%d bytes, BUILD=%s)' % (b_md5, b_size, b_label or 'none'))
        say('the page this run embeds: %s (%d bytes, BUILD=%s)' % (s_md5, s_size, s_label or 'none'))
        if b_md5 == s_md5:
            say('PASS: the page this run embeds is the page this tree builds')
            return 0
        if b_label != s_label:
            say('FAIL: and they name different builds - the tree builds %s and the page this run embeds is %s.'
                ' A package carrying one under the other number is a phone painting a version this run did not ship.'
                % (b_label or 'no label', s_label or 'no label'))
        else:
            say('FAIL: same build label, different bytes - the store holds a page this tree does not produce,'
                ' so nothing here can rebuild what ships.')
        say('FAIL: the page this run embeds is not the page this tree builds - tree %s (%d bytes), embedded %s (%d bytes)'
            % (b_md5, b_size, s_md5, s_size))
        return 1
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


# ---------------------------------------------------------------- self-test
FIXTURE_BUILD = '''\
import json, os, sys
label = sys.argv[1] if len(sys.argv) > 1 else ''
if not label:
    label = 'almahdy-' + json.load(open('version.json'))['version']
src = open('index.src.html', encoding='utf8').read().replace('__BUILD__', label)
open('index.html', 'w', encoding='utf8').write(src)
print('built', label)
'''
FIXTURE_FAILING_BUILD = '''\
import sys
sys.stderr.write('FAIL: this tree cannot be built\\n')
sys.exit(1)
'''
FIXTURE_PAGE = "<!doctype html>\n<html><body><script>BUILD='__BUILD__'</script></body></html>\n"


def _tree(root, name, build_src=FIXTURE_BUILD, version='1.0.48'):
    d = os.path.join(root, name)
    os.makedirs(d, exist_ok=True)
    open(os.path.join(d, 'build.py'), 'w', encoding='utf8').write(build_src)
    open(os.path.join(d, 'index.src.html'), 'w', encoding='utf8').write(FIXTURE_PAGE)
    open(os.path.join(d, 'version.json'), 'w', encoding='utf8').write(json.dumps({'version': version}))
    return d


def self_test():
    root = tempfile.mkdtemp(prefix='tree-page-selftest-')
    ok = True

    def case(name, want, tree, served, label=None):
        nonlocal ok
        got = check(tree, served, label, verbose=False)
        good = got == want
        ok = ok and good
        print('%s %s (exit %d, wanted %d)' % ('ok  ' if good else 'BAD ', name, got, want))

    try:
        t = _tree(root, 'same')
        served_same = os.path.join(root, 'served-same.html')
        open(served_same, 'w', encoding='utf8').write(FIXTURE_PAGE.replace('__BUILD__', 'almahdy-1.0.48'))
        case('a tree and a store that build the same page agree', 0, t, served_same)

        # THE INCIDENT'S SHAPE: same page, one label apart. 1.0.50's store page under a tree at 1.0.48.
        served_other = os.path.join(root, 'served-other.html')
        open(served_other, 'w', encoding='utf8').write(FIXTURE_PAGE.replace('__BUILD__', 'almahdy-1.0.50'))
        case('one build label apart is red, not a rounding error', 1, t, served_other)

        # Same label, different bytes: the store holds a page this tree does not produce.
        served_bytes = os.path.join(root, 'served-bytes.html')
        open(served_bytes, 'w', encoding='utf8').write(
            FIXTURE_PAGE.replace('__BUILD__', 'almahdy-1.0.48').replace('</body>', '<!-- hand-patched --></body>'))
        case('same label, different bytes is red', 1, t, served_bytes)

        # A single trailing byte: bytes, not text.
        served_ws = os.path.join(root, 'served-ws.html')
        open(served_ws, 'w', encoding='utf8').write(
            FIXTURE_PAGE.replace('__BUILD__', 'almahdy-1.0.48') + ' ')
        case('one trailing space is red', 1, t, served_ws)

        case('no served page is could-not-run', 3, t, os.path.join(root, 'nope.html'))

        empty = os.path.join(root, 'served-empty.html')
        open(empty, 'w', encoding='utf8').write('')
        case('an empty served page is could-not-run', 3, t, empty)

        case('no tree is could-not-run', 3, os.path.join(root, 'no-tree'), served_same)

        tf = _tree(root, 'failing', build_src=FIXTURE_FAILING_BUILD)
        case('a build that failed is could-not-run, never agreement', 3, tf, served_same)

        nobuild = os.path.join(root, 'nobuild')
        os.makedirs(nobuild, exist_ok=True)
        open(os.path.join(nobuild, 'version.json'), 'w', encoding='utf8').write('{"version":"1.0.48"}')
        case('a tree with no build.py is could-not-run', 3, nobuild, served_same)

        # An explicit label wins, exactly as build.py's own argument does.
        case('a label this run passes is the label the tree builds', 0, t, served_other, label='almahdy-1.0.50')
    finally:
        shutil.rmtree(root, ignore_errors=True)

    print()
    if ok:
        print('all embedded-page controls pass')
        return 0
    print('THE CONTROLS DO NOT ALL PASS - the row is not trustworthy')
    return 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--tree', help='the store tree whose page this run is publishing (e.g. almahdy-store-src)')
    ap.add_argument('--served', help='the page this run fetched and pinned (e.g. /tmp/page.html)')
    ap.add_argument('--label', default=None, help='build label to pass to build.py; default is the tree\'s own')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    if not a.tree or not a.served:
        print('COULD-NOT-RUN: this row needs --tree and --served')
        return 3
    return check(a.tree, a.served, a.label)


if __name__ == '__main__':
    sys.exit(main())

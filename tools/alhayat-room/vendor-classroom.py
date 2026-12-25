#!/usr/bin/env python3
"""Vendor the classroom page, and write the record of its bytes in the same action.

The page this repository carries at alhayat-room/classroom/classroom.html is a copy. Its source is the
bench-alhayat site tree, which the site deploy checks out at a site_repo_sha; the copy exists because the
native build packs the page into the APK and the lesson-counts gate compares what was packed against it.

Why one tool writes both files: the page and its .sha256 were two committed files that nothing kept in
step, and they drifted. Measured on main at da35e2f42, the record said a2a034d2... and the page hashed
c38b0014... - so the native build's own check refused a page that was, by its own record, not the page it
claimed to be. A hash written by hand beside a page is a claim; a hash computed from the bytes just
written is a fact. This tool only ever writes the fact.

  tools/alhayat-room/vendor-classroom.py --from /path/to/classroom.html
  tools/alhayat-room/vendor-classroom.py --from https://alhayat-789.pages.dev/   (fetches index.html)

It refuses a page that carries no build stamp, because vendoring an unstamped page would move the copy
away from the source in the one field that names it.
"""
import argparse, hashlib, os, re, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
DEST = os.path.join(ROOT, 'alhayat-room/classroom/classroom.html')
SHA = DEST + '.sha256'
STAMP = re.compile(rb'alhayat-web-\d+\.\d+\.\d+')


def read_source(src):
    if src.startswith('http://') or src.startswith('https://'):
        url = src if src.endswith('.html') else src.rstrip('/') + '/index.html'
        with urllib.request.urlopen(url, timeout=30) as r:
            return r.read(), url
    with open(src, 'rb') as f:
        return f.read(), src


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--from', dest='src', required=True, help='the page to vendor: a path or an http(s) URL')
    ap.add_argument('--check', action='store_true', help='write nothing; exit 1 if the copy and its record disagree')
    args = ap.parse_args()

    if args.check:
        if not os.path.exists(DEST) or not os.path.exists(SHA):
            print('FAIL: the vendored page or its .sha256 is missing')
            return 1
        got = hashlib.sha256(open(DEST, 'rb').read()).hexdigest()
        want = open(SHA).read().strip()
        if got != want:
            print('FAIL: the vendored page and its record disagree.')
            print('  page   %s' % got)
            print('  record %s' % want)
            print('  Re-vendor it from the source tree; do not edit the record to match the page.')
            return 1
        print('ok: the vendored page is the page its record names (%s)' % got)
        return 0

    body, where = read_source(args.src)
    m = STAMP.search(body)
    if not m:
        print('FAIL: %s carries no alhayat-web-<x.y.z> stamp, so vendoring it would ship a page that names no build' % where)
        return 1
    stamp = m.group(0).decode()
    digest = hashlib.sha256(body).hexdigest()
    with open(DEST, 'wb') as f:
        f.write(body)
    with open(SHA, 'w') as f:
        f.write(digest + '\n')
    print('vendored %s (%s, %d bytes)' % (DEST, stamp, len(body)))
    print('  sha256 %s  (written from the bytes just written)' % digest)
    return 0


if __name__ == '__main__':
    sys.exit(main())

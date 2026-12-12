"""Copy FERRY's committed page into the desktop package, and refuse a copy that is not identical.

FERRY is not a window onto a site. It runs a server on the phone and serves its own page to whatever
device joins the hotspot, so an offline-first product whose only copy of its own interface lives on a
website would break the day the site is unreachable, or the day the build ran in a bad minute. The
page therefore ships with the package, and the page it ships is the committed one.

The shared desktop workflow's contract is a fetcher that takes a site and writes a renderer payload
into a destination. This one ignores the site and copies from the committed tree - and then proves
the copy is identical byte for byte, because "copied at build time" is exactly how a package ends up
shipping a page from three weeks ago. A difference fails the build here rather than shipping.

Usage: fetch-page.py <site> <dest dir>
"""
import hashlib
import os
import shutil
import sys

SITE = sys.argv[1] if len(sys.argv) > 1 else ''
DEST = sys.argv[2]
# The tree the caller checked out; the workflow runs from the repository root.
SRC = 'ferry/page'
SKIP = {'node_modules', '_cache', '.git'}


def digest(path):
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(65536), b''):
            h.update(chunk)
    return h.hexdigest()


def main():
    if not os.path.isdir(SRC):
        print('FAIL: %s is not in this tree, so there is no committed page to package' % SRC)
        return 1
    if not os.path.isfile(os.path.join(SRC, 'index.html')):
        print('FAIL: %s/index.html is missing' % SRC)
        return 1
    if os.path.isdir(DEST):
        shutil.rmtree(DEST)
    os.makedirs(DEST)

    copied = []
    for root, dirs, files in os.walk(SRC):
        dirs[:] = [d for d in dirs if d not in SKIP]
        rel_root = os.path.relpath(root, SRC)
        for name in files:
            rel = name if rel_root == '.' else os.path.join(rel_root, name)
            src = os.path.join(root, name)
            out = os.path.join(DEST, rel)
            os.makedirs(os.path.dirname(out) or DEST, exist_ok=True)
            shutil.copyfile(src, out)
            copied.append(rel)

    # The proof: every byte that went in is the byte that came out, and nothing was left behind.
    bad = []
    for rel in copied:
        a = digest(os.path.join(SRC, rel))
        b = digest(os.path.join(DEST, rel))
        if a != b:
            bad.append(rel)
    if bad:
        print('FAIL: the copy is not the committed page - these files differ: %s' % ', '.join(sorted(bad)))
        return 1

    index = os.path.join(DEST, 'index.html')
    print('copied %d file(s) from the committed %s, every one byte for byte' % (len(copied), SRC))
    print('index.html sha256 %s' % digest(index))
    # The shared workflow prints where the payload came from and records it in the package.
    print('FETCHED_FROM=committed:%s' % SRC)
    if SITE:
        print('note: this product does not fetch a site; the argument %r was ignored on purpose' % SITE)
    return 0


if __name__ == '__main__':
    sys.exit(main())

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

# What a bundle leaves out of the page it carries lives in one place - tools/release/fetch_rules.py -
# so it is the same rule in every product rather than a copy in each fetcher. Found by walking up from
# this file, and a fetcher that cannot find it stops rather than shipping whatever it was handed.
def _fetch_rules():
    from pathlib import Path as _P
    for base in _P(__file__).resolve().parents:
        cand = base / 'tools' / 'release'
        if (cand / 'fetch_rules.py').exists():
            sys.path.insert(0, str(cand))
            from fetch_rules import excluded, report_exclusions
            return excluded, report_exclusions
    raise SystemExit('FAIL: tools/release/fetch_rules.py was not found above %s, so the fetch rules '
                     'cannot be applied and this fetcher would ship whatever it was handed' % __file__)


excluded, report_exclusions = _fetch_rules()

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
    seen = []
    for root, dirs, files in os.walk(SRC):
        dirs[:] = [d for d in dirs if d not in SKIP]
        rel_root = os.path.relpath(root, SRC)
        for name in files:
            rel = name if rel_root == '.' else os.path.join(rel_root, name)
            seen.append(rel)
            if excluded(rel):
                continue
            src = os.path.join(root, name)
            out = os.path.join(DEST, rel)
            os.makedirs(os.path.dirname(out) or DEST, exist_ok=True)
            shutil.copyfile(src, out)
            copied.append(rel)
    # What was left out is printed by name, with the reason: an exclusion that says nothing is how a
    # file goes missing for a month without anyone noticing.
    report_exclusions(seen)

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

    # The address this package came from, written INTO the payload. Every package the shared lane
    # builds has to be able to say where its page came from; a product with no site says
    # "committed:<path>", and it says it in a file the package carries rather than only in a log line
    # the released artefact never sees. Measured 2026-12-13: FERRY's desktop release built all three
    # platforms and then failed finalize with "does not record  anywhere" - an empty address, on a
    # product that deliberately has none.
    with open(os.path.join(DEST, 'source.txt'), 'w', encoding='utf-8') as fh:
        fh.write('committed:%s\n' % SRC)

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

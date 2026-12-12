#!/usr/bin/env python3
"""Write FERRY's build id into the page and into ferry/VERSION, from the page's own bytes.

The build id answers one question: are these the same bytes. It is therefore computed, never typed.
Before this, the id was a hand-written string in two places, and the first change to the page left both
of them claiming a build the bytes no longer were - the gate still passed, because its check only
compared the two hand-written values with each other.

The id is the first seven hex characters of sha256 over the page tree, taking each file's path and its
bytes in sorted order. Same bytes, same id; one changed byte, a different id.

    python3 ferry/tools/release/stamp-page.py            # stamp in place
    python3 ferry/tools/release/stamp-page.py --check    # print the id, change nothing, exit 1 if stale
"""
import hashlib
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PAGE = os.path.normpath(os.path.join(HERE, "..", "..", "page"))
VERSION_FILE = os.path.normpath(os.path.join(HERE, "..", "..", "VERSION"))
INDEX = os.path.join(PAGE, "index.html")
META = re.compile(r'(<meta\s+name=["\']build["\']\s+content=["\'])([^"\']*)(["\'])')


def page_id(root):
    h = hashlib.sha256()
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames.sort()
        for name in sorted(filenames):
            full = os.path.join(dirpath, name)
            rel = os.path.relpath(full, root).replace(os.sep, "/")
            h.update(rel.encode("utf-8") + b"\0")
            with open(full, "rb") as fh:
                body = fh.read()
            if rel == "index.html":
                # The id cannot be part of what the id is computed from, or every stamp would change
                # the answer and the check below would never pass. The stamp is the one field blanked
                # out; everything else in the page counts.
                body = META.sub(lambda m: m.group(1) + "STAMP" + m.group(3), body.decode("utf-8")).encode("utf-8")
            h.update(body)
            h.update(b"\0")
    return "v" + h.hexdigest()[:7]


def read(path):
    try:
        with open(path, "r", encoding="utf-8") as fh:
            return fh.read()
    except FileNotFoundError:
        return ""


def main():
    check = "--check" in sys.argv[1:]
    want = page_id(PAGE)
    html = read(INDEX)
    m = META.search(html)
    have = m.group(2) if m else ""
    have_version = read(VERSION_FILE).strip()
    if check:
        print("page id %s; index.html says %s; VERSION says %s" % (want, have, have_version))
        return 0 if (have == want and have_version == want) else 1
    if not m:
        print("FAIL: no <meta name=\"build\"> in %s, so there is nothing to stamp" % INDEX)
        return 1
    if have != want:
        html = html[:m.start(2)] + want + html[m.end(2):]
        with open(INDEX, "w", encoding="utf-8") as fh:
            fh.write(html)
    if have_version != want:
        with open(VERSION_FILE, "w", encoding="utf-8") as fh:
            fh.write(want + "\n")
    print("stamped %s into index.html and ferry/VERSION" % want)
    return 0


if __name__ == "__main__":
    sys.exit(main())

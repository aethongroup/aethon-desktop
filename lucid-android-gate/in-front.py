#!/usr/bin/env python3
"""Is our app the thing in front, according to a uiautomator dump?

usage: in-front.py <dump.xml> <package>

Prints "ours" and exits 0 when any node in the dump belongs to that package. Otherwise prints
"other:<packages> :: <texts>" and exits 1, so the caller can say what was covering the page
instead of reporting the page as empty.
"""
import sys
import xml.etree.ElementTree as ET


def main(argv):
    if len(argv) < 3:
        print('usage: in-front.py <dump.xml> <package>', file=sys.stderr)
        return 2
    root = ET.parse(argv[1]).getroot()
    pkg = argv[2]
    pkgs, texts = set(), []
    for n in root.iter('node'):
        p = n.get('package') or ''
        if p:
            pkgs.add(p)
        t = (n.get('text') or '').strip()
        if t:
            texts.append(t)
    if any(pkg in p for p in pkgs):
        print('ours')
        return 0
    print('other:' + ','.join(sorted(pkgs)) + ' :: ' + ' | '.join(texts)[:200])
    return 1


if __name__ == '__main__':
    sys.exit(main(sys.argv))

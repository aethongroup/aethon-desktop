#!/usr/bin/env python3
"""Is the row with this text the one the focus is on?

usage: focused-is.py <uiautomator-dump.xml> <text>

Exit 0 when the node carrying focused="true" is the wanted row, or sits inside it - a grid item's
focus usually lands on the tile while the text is on a child TextView. Exit 1 otherwise, with the
focused node's own text on stdout so the caller can print what the focus is actually on.

Why this exists: on 2026-12-14 this picker read key events and not presses, so the harness navigates
it with DPAD and has to know when the focus has arrived before it presses ENTER. "The focus is
somewhere" is not "the focus is on Download".
"""
import sys
import xml.etree.ElementTree as ET


def main():
    if len(sys.argv) < 3:
        print('usage: focused-is.py <dump.xml> <text>')
        return 2
    path, want = sys.argv[1], sys.argv[2].strip().lower()
    tree = ET.parse(path)
    root = tree.getroot()
    parent = {c: p for p in root.iter() for c in p}

    def texts(node):
        out = []
        for key in ('text', 'content-desc'):
            v = (node.get(key) or '').strip().lower()
            if v:
                out.append(v)
        return out

    for node in root.iter('node'):
        if node.get('focused') != 'true':
            continue
        seen = texts(node)
        cur = node
        while cur is not None:
            seen += texts(cur)
            cur = parent.get(cur)
        if any(want == t or want in t for t in seen):
            print('focused on: %s' % want)
            return 0
        print('focused on: %s' % (' / '.join(texts(node)) or '(a node with no text)'))
        return 1
    print('focused on: nothing')
    return 1


if __name__ == '__main__':
    sys.exit(main())

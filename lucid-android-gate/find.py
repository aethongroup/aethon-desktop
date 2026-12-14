#!/usr/bin/env python3
"""Find a node in a uiautomator dump and print where to tap it.

usage: find.py <dump.xml> <text substring> [--attr text|desc|any] [--below Y] [--print-all]

Prints "<cx> <cy> <bounds>" for the first match and exits 0. Exits 1 when nothing matches, and says
what it did see so a failure is readable rather than a bare exit code. Nodes are matched on their text
or content-desc, case-insensitively, on a substring - the app's labels are short and the dump carries
them whole, so a substring is enough and does not depend on exact punctuation.
"""
import sys
import xml.etree.ElementTree as ET

def main(argv):
    if len(argv) < 3:
        print('usage: find.py <dump.xml> <text substring> [--attr text|desc|any] [--below Y]', file=sys.stderr)
        return 2
    path, needle = argv[1], argv[2].lower()
    attr = 'any'
    below = None
    print_all = '--print-all' in argv
    # Exact matching exists because a substring answers "found" for the wrong node: a dialog whose title
    # reads "Allow LUCID Island to send you notifications?" contains "Allow", so a substring search for the
    # button tapped the title and the dialog stayed up (run 48758208983, row 8). The gate's dialog answers
    # ask for --exact first and only fall back to a substring.
    exact = '--exact' in argv
    if '--attr' in argv:
        attr = argv[argv.index('--attr') + 1]
    if '--below' in argv:
        below = int(argv[argv.index('--below') + 1])
    try:
        root = ET.parse(path).getroot()
    except Exception as e:
        print('COULD-NOT-RUN: the dump at %s could not be parsed (%s), so nothing on screen was readable' % (path, e))
        return 3
    seen = []
    hits = []
    for node in root.iter('node'):
        text = (node.get('text') or '')
        desc = (node.get('content-desc') or '')
        if text.strip():
            seen.append(text.strip())
        if desc.strip():
            seen.append('[' + desc.strip() + ']')
        hay = {'text': text, 'desc': desc, 'any': text + ' ' + desc}[attr].lower()
        if exact:
            if hay.strip() != needle:
                continue
        elif needle not in hay:
            continue
        b = node.get('bounds') or ''
        try:
            l, t = b.split('][')[0].strip('[').split(',')
            r, bo = b.split('][')[1].strip(']').split(',')
            l, t, r, bo = int(l), int(t), int(r), int(bo)
        except Exception:
            continue
        if below is not None and (t + bo) // 2 <= below:
            continue
        hits.append(((l + r) // 2, (t + bo) // 2, b, node.get('clickable')))
    if not hits:
        print('not found: "%s". On screen: %s' % (needle, ' | '.join(seen[:40]) if seen else '(no text at all)'))
        return 1
    if print_all:
        for cx, cy, b, clickable in hits:
            print('%d %d %s clickable=%s' % (cx, cy, b, clickable))
        return 0
    cx, cy, b, clickable = hits[0]
    print('%d %d %s clickable=%s' % (cx, cy, b, clickable))
    return 0

if __name__ == '__main__':
    sys.exit(main(sys.argv))

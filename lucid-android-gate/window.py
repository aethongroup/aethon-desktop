#!/usr/bin/env python3
"""Find one window in `dumpsys window windows` and print its frame.

The overlay is a window, so its position is a fact the window service already knows: the harness reads
it instead of guessing from a screenshot. A window whose header names the package is followed until the
next header, and the first frame in that block is the one reported.

usage: window.py <dumpsys.txt> <package substring> [--list]

Prints "<left> <top> <right> <bottom> <width> <height>" for the first matching window, or, with
--list, every matching window header one per line. Exit 1 when no window names the package, and say
which windows were there so the failure is readable.
"""
import re
import sys

FRAME = re.compile(r'm?frame=\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]')

def main(argv):
    if len(argv) < 3:
        print('usage: window.py <dumpsys.txt> <package substring> [--list]', file=sys.stderr)
        return 2
    path, needle = argv[1], argv[2].lower()
    listing = '--list' in argv
    try:
        text = open(path, encoding='utf-8', errors='replace').read()
    except Exception as e:
        print('COULD-NOT-RUN: the dumpsys could not be read (%s)' % e)
        return 3
    blocks = []
    current = None
    for line in text.splitlines():
        if 'Window{' in line:
            current = {'header': line.strip(), 'lines': []}
            blocks.append(current)
        elif current is not None:
            current['lines'].append(line)
    matching = [b for b in blocks if needle in b['header'].lower()]
    if not matching:
        heads = [b['header'][:90] for b in blocks][:20]
        print('no window names "%s". Windows: %s' % (needle, ' || '.join(heads) if heads else '(none)'))
        return 1
    if listing:
        for b in matching:
            print(b['header'][:140])
        return 0
    for b in matching:
        for line in b['lines']:
            m = FRAME.search(line)
            if m:
                l, t, r, bo = (int(v) for v in m.groups())
                print('%d %d %d %d %d %d' % (l, t, r, bo, r - l, bo - t))
                return 0
    print('COULD-NOT-RUN: a window names "%s" but its frame was not in the dump' % needle)
    return 3

if __name__ == '__main__':
    sys.exit(main(sys.argv))

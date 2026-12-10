#!/usr/bin/env python3
"""Find one window in `dumpsys window windows` and print its frame.

The overlay is a window, so its position is a fact the window service already knows: the harness reads
it instead of guessing from a screenshot. A window whose header names the package is followed until the
next header, and the first frame in that block is the one reported.

usage: window.py <dumpsys.txt> <package substring> [--list] [--type APPLICATION_OVERLAY]

Prints "<left> <top> <right> <bottom> <width> <height>" for the first matching window, or, with
--list, every matching window header one per line. Exit 1 when no window names the package, and say
which windows were there so the failure is readable.
"""
import re
import sys

FRAME = re.compile(r'm?frame=\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]')

def main(argv):
    if len(argv) < 3:
        print('usage: window.py <dumpsys.txt> <package substring> [--list] [--type APPLICATION_OVERLAY]', file=sys.stderr)
        return 2
    path, needle = argv[1], argv[2].lower()
    listing = '--list' in argv
    # A window's TYPE is what makes it an overlay. Matching on the package alone found the activity's own
    # window on 10 Dec and reported "the overlay window appeared" for a run whose dumpsys contained no
    # TYPE_APPLICATION_OVERLAY window for the package at all - a false pass in the gate, and the reason
    # rows 4, 6 and 9 kept describing a window that was never the pill.
    want_type = ''
    if '--type' in argv:
        i = argv.index('--type')
        want_type = argv[i + 1] if i + 1 < len(argv) else ''
        if not want_type:
            print('COULD-NOT-RUN: --type was given with no value, so no window could be identified')
            return 3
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
    if want_type:
        typed = []
        for b in matching:
            blob = '\n'.join([b['header']] + b['lines'])
            if re.search(r'ty=' + re.escape(want_type) + r'\b', blob):
                typed.append(b)
        dropped = len(matching) - len(typed)
        if not typed and matching:
            kinds = []
            for b in matching:
                m = re.search(r'ty=([A-Z_]+)', '\n'.join([b['header']] + b['lines']))
                kinds.append(m.group(1) if m else 'no-type')
            print('COULD-NOT-RUN: %d window(s) name "%s" and none of them is ty=%s (they are: %s), so there is no overlay window to measure'
                  % (dropped, needle, want_type, ', '.join(kinds)))
            return 3
        matching = typed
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

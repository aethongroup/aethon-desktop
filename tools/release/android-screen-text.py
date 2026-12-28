#!/usr/bin/env python3
"""Print every text a UI hierarchy dump carries, verbatim, one per line.

Used by android-emulator-install-proof.sh --screen-read, so a device gate can quote what the screen said rather
than describing it. Nothing here interprets the text: a caller that wants to know whether a refusal is still
there greps the output, and a caller that wants to know whether the screen was blank sees "(no text nodes on the
screen)" instead of an empty success.

--tap-center TEXT prints the centre of the first node whose text carries TEXT, as "x y", so a caller can open a
sheet instead of describing the screen it was never able to reach. Run 52295668097 read LUCID's home screen,
found a "Sign in" button, and reported that the screen carried neither the refusal nor an address field: the
sheet it was asked about is behind that button, and nothing had ever tapped it.

Exit: 0 printed, 3 the dump could not be read or the text was not on the screen (an inability to look is never a
pass).
"""
import re
import sys

NODE = re.compile(r'<node\b[^>]*>')
TEXT = re.compile(r'\btext="([^"]*)"')
DESC = re.compile(r'\bcontent-desc="([^"]*)"')
BOUNDS = re.compile(r'\bbounds="\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]"')


def nodes(xml):
    for tag in NODE.findall(xml):
        t = TEXT.search(tag)
        d = DESC.search(tag)
        b = BOUNDS.search(tag)
        label = ' '.join(x.group(1) for x in (t, d) if x)
        yield label, (tuple(int(x) for x in b.groups()) if b else None)


def main(argv):
    if not argv:
        print('usage: android-screen-text.py <ui.xml> [--tap-center TEXT]')
        return 2
    path = argv[0]
    want = None
    if len(argv) == 3 and argv[1] == '--tap-center':
        want = argv[2]
    elif len(argv) != 1:
        print('usage: android-screen-text.py <ui.xml> [--tap-center TEXT]')
        return 2
    try:
        with open(path, encoding='utf-8', errors='replace') as f:
            xml = f.read()
    except OSError as e:
        print('COULD-NOT-RUN: %s could not be read (%s), so nothing is claimed about what the screen says' % (path, e))
        return 3
    if want is not None:
        # ALTERNATIVES, because a control's label depends on the device's locale: the room's record button reads
        # "Mic" in English and "المايك" in Arabic, and a tap target that only knows one of them misses on the
        # other. A content-desc counts as a label too - an icon button carries no text at all.
        wants = [w.strip().lower() for w in want.split('|') if w.strip()]
        for text, bounds in nodes(xml):
            if any(w in text.lower() for w in wants) and bounds:
                x1, y1, x2, y2 = bounds
                print('%d %d' % ((x1 + x2) // 2, (y1 + y2) // 2))
                return 0
        print('COULD-NOT-RUN: no node on the screen carries the text "%s", so nothing was tapped' % want,
              file=sys.stderr)
        return 3
    texts = [t for t, _ in nodes(xml) if t.strip()]
    if texts:
        print('\n'.join(texts))
    else:
        print('(no text nodes on the screen)')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))

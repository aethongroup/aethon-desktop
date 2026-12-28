#!/usr/bin/env python3
"""Print every text a UI hierarchy dump carries, verbatim, one per line.

Used by android-emulator-install-proof.sh --screen-read, so a device gate can quote what the screen said rather
than describing it. Nothing here interprets the text: a caller that wants to know whether a refusal is still
there greps the output, and a caller that wants to know whether the screen was blank sees "(no text nodes on the
screen)" instead of an empty success.

Exit: 0 printed, 3 the dump could not be read (an inability to look is never a pass).
"""
import re
import sys


def main(argv):
    if len(argv) != 1:
        print('usage: android-screen-text.py <ui.xml>')
        return 2
    try:
        with open(argv[0], encoding='utf-8', errors='replace') as f:
            xml = f.read()
    except OSError as e:
        print('COULD-NOT-RUN: %s could not be read (%s), so nothing is claimed about what the screen says' % (argv[0], e))
        return 3
    texts = [t for t in re.findall(r'text="([^"]*)"', xml) if t.strip()]
    if texts:
        print('\n'.join(texts))
    else:
        print('(no text nodes on the screen)')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))

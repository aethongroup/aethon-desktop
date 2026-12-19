#!/usr/bin/env python3
"""Say what kind of screen an accessibility dump is, when the answer is not the app's own tree.

One mode today: `anr <dump>` answers 0 when the screen is Android's "isn't responding" dialog, 1 when it is
not, and 3 when the dump could not be read. It exists because a dialog was reported as a missing composer:
run 50453977806 took its 360-wide dump with "CORTEX Full isn't responding / Close app / Wait" on the glass and
the composer row said no EditText was in the tree, which sends the next person to look at the composer.
"""
import sys
import xml.etree.ElementTree as ET

NOT_RESPONDING = ('isn\'t responding', 'is not responding', 'لا يستجيب', 'لا تستجيب')


def main(argv):
    if len(argv) != 3 or argv[1] != 'anr':
        print("usage: screen-state.py anr <dump.xml>", file=sys.stderr)
        return 2
    try:
        root = ET.parse(argv[2]).getroot()
    except (OSError, ET.ParseError):
        return 3
    texts = [(n.get('text') or '').strip() for n in root.iter('node')]
    for text in texts:
        low = text.casefold()
        if any(needle in low for needle in NOT_RESPONDING):
            return 0
    return 1


if __name__ == '__main__':
    sys.exit(main(sys.argv))

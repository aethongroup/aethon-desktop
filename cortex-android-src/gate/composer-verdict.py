#!/usr/bin/env python3
"""Contract 15: at 360 wide, with the keyboard up, the composer is above the keyboard.

The decision was two shell tests inside fullscreen.sh, reachable only on a device. Its cases are the ones that
have actually gone wrong or been unmeasured: a field that ends below the keyboard's top edge (part of the
composer under the keyboard, which is the defect), a keyboard whose top edge the device never reported (nothing
measured, not a pass), and no focused field at all in the dump (nothing measured either).

Usage: composer-verdict.py <field-top> <field-bottom> <keyboard-top>
Exit: 0 above the keyboard, 1 part of the composer is under it, 3 not measured.
"""
import sys


def num(v):
    try:
        return int(str(v).strip())
    except (TypeError, ValueError):
        return None


def main(argv):
    if len(argv) != 4:
        print('usage: composer-verdict.py <field-top> <field-bottom> <keyboard-top>')
        return 2
    top, bottom, kb = num(argv[1]), num(argv[2]), num(argv[3])
    if top is None or bottom is None:
        print('no focused text field was found while the keyboard was up, so the composer\'s own rect was never '
              'compared with the keyboard')
        return 3
    if kb is None:
        print('the keyboard\'s top edge was not reported, so "the composer is above the keyboard" was not '
              'measured; the photograph is the evidence')
        return 3
    if top >= 0 and bottom <= kb:
        print('the focused field sits entirely above the keyboard (field %d-%d, keyboard top %d)' % (top, bottom, kb))
        return 0
    print('the focused field runs from %d to %d and the keyboard starts at %d, so part of the composer is under '
          'the keyboard at 360' % (top, bottom, kb))
    return 1


if __name__ == '__main__':
    sys.exit(main(sys.argv))

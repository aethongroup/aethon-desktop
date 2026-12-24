#!/usr/bin/env python3
"""Contract 12: the verdict is Android's own sheet, and nothing of the app's own may stand in for it.

The check was `dumpsys window | grep -qiE "GrantPermissionsActivity|permissioncontroller"`, whose exit status
cannot tell "no sheet is up" from "the dump could not be read". At open, that difference is the whole rule: a
gate that reads nothing and says "no permission dialog at open, as intended" has passed a run it did not measure.

Three answers, and the middle one is the rule's reason for existing:
  0  a system permission sheet is up
  1  no system sheet - and the app's own screen, whatever it draws, does not count as one
  3  the dump was empty or unreadable, so neither of the above was measured

Usage: sheet-verdict.py <dumpsys-window.txt>
"""
import re
import sys

CONTROLLERS = ('GrantPermissionsActivity', 'com.google.android.permissioncontroller', 'com.android.permissioncontroller')


def main(argv):
    if len(argv) != 2:
        print('usage: sheet-verdict.py <dumpsys-window.txt>')
        return 2
    try:
        with open(argv[1], encoding='utf-8', errors='replace') as fh:
            text = fh.read()
    except OSError as exc:
        print('the window dump could not be read (%s), so whether a system sheet was up was not measured' % exc)
        return 3
    if not text.strip():
        print('the window dump is empty, so whether a system sheet was up was not measured')
        return 3
    for c in CONTROLLERS:
        if re.search(re.escape(c), text, re.I):
            print('a system permission sheet is up (%s)' % c)
            return 0
    print('no system permission sheet is up; nothing the app draws itself counts as one')
    return 1


if __name__ == '__main__':
    sys.exit(main(sys.argv))

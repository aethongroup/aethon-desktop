#!/usr/bin/env python3
"""Contract 8: declared is a fact about the APK, read from the APK.

The list comes from `aapt2 dump permissions` on the artifact. The loop that read it had three outcomes for a
permission and printed two: declared is a note, not declared is a FAIL, and an EMPTY list - aapt2 missing, or
it reading nothing - printed nothing at all, so the run neither confirmed nor refused. Silence is not a verdict;
it is the one state a person reading the log cannot see.

Usage: declared-verdict.py <declared.txt> <PERMISSION> [PERMISSION...]
Exit: 0 all declared, 1 at least one is not (each named), 3 the list could not be read, so nothing was measured.
"""
import os
import sys


def main(argv):
    if len(argv) < 3:
        print('usage: declared-verdict.py <declared.txt> <PERMISSION> [PERMISSION...]')
        return 2
    path, wanted = argv[1], argv[2:]
    if not os.path.exists(path):
        print('the declared list was never written (%s), so nothing about the manifest was measured' % path)
        return 3
    with open(path, encoding='utf-8', errors='replace') as fh:
        declared = {l.strip() for l in fh if l.strip()}
    if not declared:
        print('the declared list is empty - aapt2 read nothing from the APK - so nothing about the manifest was '
              'measured; this is not the same as a permission being undeclared')
        return 3
    missing = [p for p in wanted if 'android.permission.%s' % p not in declared]
    for p in wanted:
        if p not in missing:
            print('%s is declared in the APK\'s manifest' % p)
    if missing:
        for p in missing:
            print('%s is not declared in the APK\'s manifest, so a request for it is refused with no dialog at all' % p)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))

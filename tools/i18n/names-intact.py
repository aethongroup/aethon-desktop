#!/usr/bin/env python3
"""Brand names survive translation, in every pack.

The language lane's fill translated the product name: 205 values across 71 packs lost a name that has to
stay as it is - "Code Canvas" came back as كود كانفس in Arabic, Llenç de codi in Catalan, Kódové plátno in
Czech. Placeholders were intact, so nothing else noticed.

A brand name is a value that must equal its own key. That is the whole rule, and it is checkable without
knowing a single translation:

    "Code Canvas": "Code Canvas"     right
    "Code Canvas": "كود كانفس"        wrong, and this file says so

usage:
  names-intact.py <pack.js>...          check the packs named
  names-intact.py --dir <dir>           check every *.js in a directory
  names-intact.py --self-test           prove the check fails on a translated name

Exit 0 every named brand survived; 1 one did not, named with the pack and the value; 2 nothing to check
(no packs, or no brand keys in them) - which is NOT a pass.
"""
import glob
import os
import re
import sys

# The names that must come back untouched. Adding to this list is the only way to widen the rule, and
# every entry is a name the user reads as a name rather than as a word.
#
# "Code Canvas" was put here on 2026-12-21 after someone read the Arabic drawer and reported it as a
# missing translation. It is not: 104 of the 105 packs carry the English value, the Bangla drawer says
# "Code Canvas" too, and the Arabic prose keeps the name where it mentions the feature ("افتح Code
# Canvas واكتب شيئاً أولاً"). That consistency is the condition, not a happy accident: the label and the
# prose have to agree. A pack that localises one and not the other gives a half-translated screen,
# which reads worse than an English name, so if the name is ever changed it moves in both places at
# once - and this list moves with it.
BRANDS = ["LUCID", "Code Canvas", "DATUM"]

PAIR = re.compile(r'"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"')


def pairs(text):
    for k, v in PAIR.findall(text):
        yield k, v


def check_file(path):
    """[(brand, got)] for every brand whose value is not the brand itself."""
    try:
        text = open(path, encoding='utf-8').read()
    except Exception as e:
        return None, 'the pack could not be read: %s' % e
    bad = []
    seen = 0
    for k, v in pairs(text):
        if k in BRANDS:
            seen += 1
            if v != k:
                bad.append((k, v))
    return (seen, bad), None


def main(argv):
    if '--self-test' in argv:
        return self_test()

    files = []
    if '--dir' in argv:
        d = argv[argv.index('--dir') + 1]
        files = sorted(glob.glob(os.path.join(d, '*.js')))
    else:
        files = [a for a in argv[1:] if not a.startswith('-')]

    if not files:
        print('NOT MEASURED: no packs were named and none were found, so no brand name was checked')
        return 2

    total_seen = 0
    problems = 0
    for f in files:
        res, err = check_file(f)
        if err:
            print('NOT MEASURED: %s: %s' % (f, err))
            problems += 1
            continue
        seen, bad = res
        total_seen += seen
        for k, v in bad:
            print('FAIL: %s: "%s" was translated to "%s"' % (f, k, v))
            problems += 1

    if total_seen == 0:
        print('NOT MEASURED: %d pack(s) read and none of them carries a brand key, so nothing was checked' % len(files))
        return 2
    if problems:
        print('FAIL: %d problem(s) across %d pack(s); a brand name that gets translated is a name the user no longer recognises' % (problems, len(files)))
        return 1
    print('PASS: %d brand value(s) across %d pack(s) came back as their own name' % (total_seen, len(files)))
    return 0


def self_test():
    import tempfile
    cases = [
        ('a pack that keeps the name', 'window.T={ "Code Canvas": "Code Canvas", "New chat": "محادثة" };', 0),
        ('a pack that translated it', 'window.T={ "Code Canvas": "كود كانفس", "New chat": "محادثة" };', 1),
        ('a pack that translated the product', 'window.T={ "LUCID": "لوسيد" };', 1),
        ('a pack with no brand key at all', 'window.T={ "New chat": "محادثة" };', 2),
    ]
    bad = 0
    d = tempfile.mkdtemp()
    for i, (name, text, want) in enumerate(cases):
        p = os.path.join(d, 'case%d.js' % i)
        open(p, 'w', encoding='utf-8').write(text)
        res, err = check_file(p)
        if err:
            got = 3
        else:
            seen, problems = res
            got = 2 if seen == 0 else (1 if problems else 0)
        ok = got == want
        print('  %-38s exit %d %s' % (name, got, 'ok' if ok else 'WRONG (wanted %d)' % want))
        bad += 0 if ok else 1
    if bad:
        print('FAIL: %d planted case(s) did not behave' % bad)
        return 1
    print('names-intact: every planted case behaves')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))

#!/usr/bin/env python3
"""A product that can build with another product's signing key can silently become an update of it.

Android installs an update over an app only when the signature matches. So a package signed with another
product's key does not merely look wrong - on a phone carrying both, it is an update of the OTHER product.
Measured 2026-12-28: maktab-android-src/app/build.gradle signed its release with
`AH_KEYSTORE_PATH ?: '../keystore/ah.keystore'` and keyAlias `AH_KEY_ALIAS ?: 'alhayat'`, the Al-Hayat room's
key, in a module whose applicationId is com.datum.maktab.

This reads every *-android-src tree and refuses a keystore path, a keystore file name or a key alias that
names a product other than the one the tree belongs to. It is a lint over the tree rather than a runtime check
because the defect is in what the build is TOLD it may use, and a build that is told wrong cannot notice.

WHAT COUNTS AS ANOTHER PRODUCT: the token in the tree's own directory name (maktab-android-src -> maktab) is
the product; the known product tokens are the fleet's. A reference to any of them that is not the tree's own is
a finding. A neutral default (no product name at all) is not a finding here - it is a different question,
whether a key is named at all, and that one belongs to the release build's own refusal.

USAGE
  python3 tools/ci/lint-borrowed-keystore.py [--root .]
  python3 tools/ci/lint-borrowed-keystore.py --self-test

EXIT: 0 clean, 1 finding(s), 3 COULD-NOT-RUN (the tree could not be read - an inability to look is not a pass).
"""
import argparse
import os
import re
import sys

# The fleet's product tokens, as they appear in keystore paths and key aliases.
TOKENS = ('ah', 'alhayat', 'room', 'eon', 'cortex', 'lucid', 'prism', 'nur', 'orion', 'almahdy', 'forge',
          'sentrix', 'ident', 'datum', 'stash', 'maktab', 'ferry', 'redline', 'majlis')

# Where a keystore or an alias is named, in gradle and in shell.
PATTERNS = (
    re.compile(r"""storeFile\s+file\((?P<expr>[^)]*)\)"""),
    re.compile(r"""keyAlias\s*\(?(?P<expr>[^)\n]*)"""),
    re.compile(r"""KEYSTORE_PATH\s*[:=]\s*(?P<expr>[^\s"']*)"""),
    re.compile(r"""KEY_ALIAS\s*[:=]\s*(?P<expr>[^\s"']*)"""),
)

# A token only counts when it is a whole word inside the expression, so "android" never matches "ah".
def tokens_in(expr):
    found = set()
    for t in TOKENS:
        if re.search(r'(?<![a-z0-9])' + re.escape(t) + r'(?![a-z0-9])', expr, re.I):
            found.add(t)
    return found


def product_of(path):
    """maktab-android-src/... -> maktab; alhayat-room-android-src/... -> alhayat-room."""
    for part in path.split(os.sep):
        if part.endswith('-android-src'):
            return part[: -len('-android-src')]
    return ''


def findings_in(text, path):
    product = product_of(path)
    if not product:
        return []
    own = set()
    for t in TOKENS:
        if t in product:
            own.add(t)
    own.add(product)
    # The fleet's abbreviation: AH_* is Al-Hayat's own, so the product that owns it owns the abbreviation too.
    if product.startswith('alhayat'):
        own.add('ah')
    out = []
    for i, line in enumerate(text.splitlines(), 1):
        for rx in PATTERNS:
            for m in rx.finditer(line):
                expr = m.group('expr')
                borrowed = tokens_in(expr) - own
                if borrowed:
                    out.append((i, sorted(borrowed), line.strip()[:160]))
    return out


FIXTURES = {
    'borrows-the-rooms-key': ("""\
    signingConfigs {
        release {
            storeFile file(System.getenv('AH_KEYSTORE_PATH') ?: '../keystore/ah.keystore')
            keyAlias (System.getenv('AH_KEY_ALIAS') ?: 'alhayat')
        }
    }
""", 'maktab-android-src/app/build.gradle', 2),
    'own-key': ("""\
    signingConfigs {
        release {
            storeFile file(System.getenv('MKT_KEYSTORE_PATH'))
            keyAlias (System.getenv('MKT_KEY_ALIAS') ?: 'maktab')
        }
    }
""", 'maktab-android-src/app/build.gradle', 0),
    'the-room-may-use-its-own': ("""\
            storeFile file(System.getenv('AH_KEYSTORE_PATH') ?: '../keystore/ah.keystore')
            keyAlias (System.getenv('AH_KEY_ALIAS') ?: 'alhayat')
""", 'alhayat-room-android-src/app/build.gradle', 0),
    'a-neutral-path-is-not-a-finding': ("""\
            storeFile file(System.getenv('KEYSTORE_PATH') ?: 'release.jks')
""", 'maktab-android-src/app/build.gradle', 0),
}


def self_test():
    bad = 0
    for name, (text, path, want) in FIXTURES.items():
        got = len(findings_in(text, path))
        ok = got == want
        print('%s %s: %d finding(s), expected %d' % ('ok  ' if ok else 'FAIL', name, got, want))
        if not ok:
            bad += 1
    if bad:
        print('self-test: FAILED on %d case(s)' % bad)
        return 1
    print('self-test: all cases behaved - a tree that borrows another product\'s key is refused, the product '
          'that owns the key is not, and a neutral path is left to the release build\'s own refusal')
    return 0


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default='.')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args(argv)
    if a.self_test:
        return self_test()
    if not os.path.isdir(a.root):
        print('COULD-NOT-RUN: %s is not a directory this can read' % a.root)
        return 3
    total = 0
    for dirpath, dirnames, filenames in os.walk(a.root):
        dirnames[:] = [d for d in dirnames if d not in ('.git', 'node_modules', 'build', '.gradle')]
        if '-android-src' not in dirpath:
            continue
        for f in filenames:
            if not (f.endswith('.gradle') or f.endswith('.gradle.kts') or f.endswith('.sh')):
                continue
            path = os.path.join(dirpath, f)
            try:
                text = open(path, encoding='utf-8', errors='replace').read()
            except OSError as e:
                print('COULD-NOT-RUN: %s could not be read (%s)' % (path, e))
                return 3
            for line_no, borrowed, line in findings_in(text, path):
                total += 1
                print('FAIL %s:%d - %s names %s, and this tree is %s'
                      % (path, line_no, line, ', '.join(borrowed), product_of(path)))
    print('%d borrowed key reference(s)' % total)
    return 1 if total else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))

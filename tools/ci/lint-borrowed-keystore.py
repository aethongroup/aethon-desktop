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

THE VOCABULARY IS READ, NOT TYPED. The product names come from tools/release/products.json (the fleet's
vocabulary) and tools/release/unlisted-products.json (products that exist and are deliberately not on the
page). A lint carrying its own list of product names is how a product gets missed: it was 19 names typed here
on 2026-12-28 while the vocabulary carried more, and the next product to be added would have been invisible to
it. Anything that cannot be derived from those two files is recorded in tools/release/product-list-baseline.json
with the reason, so an exception is a decision with its answer beside it.

USAGE
  python3 tools/ci/lint-borrowed-keystore.py [--root .] [--products FILE] [--unlisted FILE] [--baseline FILE]
  python3 tools/ci/lint-borrowed-keystore.py --self-test

EXIT: 0 clean, 1 finding(s), 3 COULD-NOT-RUN (the tree, the vocabulary or a baseline could not be read - an
inability to look is not a pass).
"""
import argparse
import json
import os
import re
import sys

PRODUCTS = 'tools/release/products.json'
UNLISTED = 'tools/release/unlisted-products.json'
BASELINE = 'tools/release/product-list-baseline.json'

# Where a keystore or an alias is named, in gradle and in shell.
PATTERNS = (
    re.compile(r"""storeFile\s+file\((?P<expr>[^)]*)\)"""),
    re.compile(r"""keyAlias\s*\(?(?P<expr>[^)\n]*)"""),
    re.compile(r"""KEYSTORE_PATH\s*[:=]\s*(?P<expr>[^\s"']*)"""),
    re.compile(r"""KEY_ALIAS\s*[:=]\s*(?P<expr>[^\s"']*)"""),
)

class VocabularyError(Exception):
    """The vocabulary could not be read. Not a finding: an inability to look is never a pass."""


def load_vocabulary(products_path, unlisted_path, baseline_path):
    """token -> product, from the two fleet files plus the recorded exceptions.

    products.json carries one key per product (plus settings, which the baseline names as not-products).
    unlisted-products.json carries products that exist and are kept off the page - still products, so still
    names another product's tree must not borrow.
    """
    vocab = {}
    try:
        with open(products_path, encoding='utf-8') as f:
            products = json.load(f)
        with open(unlisted_path, encoding='utf-8') as f:
            unlisted = json.load(f)
        with open(baseline_path, encoding='utf-8') as f:
            baseline = json.load(f)
    except (OSError, ValueError) as e:
        raise VocabularyError('%s could not be read (%s), so this lint cannot say which names belong to other '
                              'products' % (getattr(e, 'filename', 'the vocabulary'), e))
    if not isinstance(products, dict):
        raise VocabularyError('%s is not an object of products, so it names no vocabulary' % products_path)
    not_products = {e['key'] for e in baseline.get('not_products', []) if 'key' in e}
    for key in products:
        if key.startswith('_') or key in not_products:
            continue
        vocab[key.lower()] = key
    for entry in unlisted.get('products', []):
        name = str(entry.get('product', '')).strip()
        if name:
            vocab[name.lower()] = name
    for entry in baseline.get('tokens', []):
        tok, prod = str(entry.get('token', '')).strip().lower(), str(entry.get('product', '')).strip()
        if tok and prod:
            vocab[tok] = prod
    if not vocab:
        raise VocabularyError('%s and %s together name no products, so nothing could be compared'
                              % (products_path, unlisted_path))
    return vocab


# A token only counts when it is a whole word inside the expression, so "android" never matches "ah".
def tokens_in(expr, vocab):
    found = set()
    for t in vocab:
        if re.search(r'(?<![a-z0-9])' + re.escape(t) + r'(?![a-z0-9])', expr, re.I):
            found.add(t)
    return found


def product_of(path):
    """maktab-android-src/... -> maktab; alhayat-room-android-src/... -> alhayat-room."""
    for part in path.split(os.sep):
        if part.endswith('-android-src'):
            return part[: -len('-android-src')]
    return ''


def findings_in(text, path, vocab):
    product = product_of(path)
    if not product:
        return []
    own = set()
    p = product.lower()
    for t, owner in vocab.items():
        # A token belongs to this tree when the token names this product, when this product's own name carries
        # the token, or when the product it names is this tree's product or a shorter name for it: the room's
        # tree is alhayat-room, so the tokens that name alhayat (and its abbreviation ah) are its own.
        o = owner.lower()
        if o == p or o in p or p.startswith(o + '-') or t in p:
            own.add(t)
    own.add(product.lower())
    out = []
    for i, line in enumerate(text.splitlines(), 1):
        for rx in PATTERNS:
            for m in rx.finditer(line):
                expr = m.group('expr')
                borrowed = tokens_in(expr, vocab) - own
                if borrowed:
                    out.append((i, sorted(borrowed), line.strip()[:160]))
    return out


VOCAB = {'maktab': 'maktab', 'alhayat-room': 'alhayat-room', 'alhayat': 'alhayat', 'ah': 'alhayat',
         'room': 'alhayat-room', 'zephyr': 'zephyr'}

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
    # ZEPHYR is in no file this lint used to carry; it is in the vocabulary the lint is handed. One finding
    # proves the list is read rather than remembered.
    'a-product-the-lint-was-never-told-about': ("""\
            storeFile file(System.getenv('ZEPHYR_KEYSTORE_PATH') ?: 'zephyr.jks')
""", 'maktab-android-src/app/build.gradle', 1),
    # The same text with a vocabulary that has never heard of ZEPHYR: nothing to compare, so nothing is found -
    # which is why an unreadable vocabulary is exit 3 and never a pass.
    'a-name-outside-the-vocabulary-is-not-guessed': ("""\
            storeFile file(System.getenv('ZEPHYR_KEYSTORE_PATH') ?: 'zephyr.jks')
""", 'maktab-android-src/app/build.gradle', 0, {'maktab': 'maktab'}),
}


def self_test():
    bad = 0
    for name, case in FIXTURES.items():
        text, path, want = case[0], case[1], case[2]
        vocab = case[3] if len(case) > 3 else VOCAB
        got = len(findings_in(text, path, vocab))
        ok = got == want
        print('%s %s: %d finding(s), expected %d' % ('ok  ' if ok else 'FAIL', name, got, want))
        if not ok:
            bad += 1
    if bad:
        print('self-test: FAILED on %d case(s)' % bad)
        return 1
    # The vocabulary itself: a real file, read rather than typed.
    try:
        vocab = load_vocabulary(PRODUCTS, UNLISTED, BASELINE)
    except VocabularyError as e:
        print('COULD-NOT-RUN %s' % e)
        return 3
    # The tree's own product is derived from its directory name, so the vocabulary only has to name OTHER
    # products. maktab is one of those for every other tree, and it is in the baseline because products.json
    # does not carry it - so the check is that the token is known, not that products.json holds it.
    if 'maktab' not in vocab:
        print('FAIL the vocabulary read from %s plus %s does not carry maktab, so another tree borrowing '
              'MAKTAB\'s key would be invisible' % (PRODUCTS, BASELINE))
        bad += 1
    else:
        print('ok   the vocabulary from %s plus %s names %d product token(s), maktab among them'
              % (PRODUCTS, BASELINE, len(vocab)))
    if 'ah' not in vocab or vocab['ah'] != 'alhayat':
        print('FAIL %s does not carry the ah -> alhayat exception' % BASELINE)
        bad += 1
    try:
        load_vocabulary('/nonexistent/products.json', UNLISTED, BASELINE)
        print('FAIL an unreadable vocabulary was accepted')
        bad += 1
    except VocabularyError:
        print('ok   an unreadable vocabulary is COULD-NOT-RUN, not a pass')
    if bad:
        print('self-test: FAILED on %d case(s)' % bad)
        return 1
    print('self-test: all cases behaved - a tree that borrows another product\'s key is refused, the product '
          'that owns the key is not, a neutral path is left to the release build\'s own refusal, the '
          'vocabulary is read from the fleet files, and a name it has never heard of is not guessed')
    return 0


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default='.')
    ap.add_argument('--products', default=None)
    ap.add_argument('--unlisted', default=None)
    ap.add_argument('--baseline', default=None)
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args(argv)
    if a.self_test:
        return self_test()
    if not os.path.isdir(a.root):
        print('COULD-NOT-RUN: %s is not a directory this can read' % a.root)
        return 3
    try:
        vocab = load_vocabulary(a.products or os.path.join(a.root, PRODUCTS),
                                a.unlisted or os.path.join(a.root, UNLISTED),
                                a.baseline or os.path.join(a.root, BASELINE))
    except VocabularyError as e:
        print('COULD-NOT-RUN: %s' % e)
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
            for line_no, borrowed, line in findings_in(text, path, vocab):
                total += 1
                print('FAIL %s:%d - %s names %s, and this tree is %s'
                      % (path, line_no, line, ', '.join(borrowed), product_of(path)))
    print('%d borrowed key reference(s)' % total)
    return 1 if total else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))

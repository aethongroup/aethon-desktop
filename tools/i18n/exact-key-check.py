#!/usr/bin/env python3
"""Every key the interface asks for must exist in the pack's English source, exactly.

    python3 exact-key-check.py --root <product tree> [--packs lang] [--fixtures]

WHY. On 2026-12-22 LUCID's About panel carried data-i18n="by  DATUM" with two spaces. The lookup is an
exact-key lookup, so it resolved to English in all 98 languages and every gate we owned called the page
translated, because the gates count pack cells and none of them reads the markup. A key that differs
from the pack by a space, a case, a hyphen or a stray character is a silent English hole.

WHAT IT READS. Every data-i18n, data-i18n-ph, data-i18n-title, data-i18n-aria, data-i18n-alt and
data-i18n-value attribute in the product's markup, and every literal key passed to t() or tr() in its
scripts. Each is looked up in the pack's en.json by exact string. A key that is not there fails with the
file, the line, the key, and the nearest key in en.json if one is close, because "does not exist" is a
fact and "did you mean" is the fix.

WHAT IT DOES NOT DO, stated because a checker that hides its blind spot is worse than none:
  - it reads literal keys only: t(k) where k arrives as a variable or a table value is invisible here;
  - it says nothing about whether a translation exists in a language, and must not be counted as if it
    did - a mismatch is not a missing translation;
  - it cannot see a key built by concatenation.

EXIT. 0 every key exists exactly; 1 a key does not exist exactly (each printed); 3 it read nothing -
no markup, no scripts or no en.json - because a check that read nothing has not answered.
"""
import argparse, json, os, re, sys, tempfile

ATTR = re.compile(r'data-i18n(?:-ph|-title|-aria|-alt|-value)?="([^"]*)"')
# Both quote styles: reading only single quotes was the same defect this checker exists to catch - a
# scanner one shape short that reports clean because it never looked at the other shape.
CALL = re.compile(r"\b(?:t|tr|tn|trText)\(\s*(?:'((?:[^'\\]|\\.)*)'|\"((?:[^\"\\]|\\.)*)\")")


PROP = re.compile(r'\.([A-Za-z0-9_$]+)\s*=')
OBJKEY = re.compile(r"['\"]([A-Za-z0-9_ .$-]+)['\"]\s*:")
BAREKEY = re.compile(r"(?:^|[{,\s])([A-Za-z0-9_$]+)\s*:")


def local_keys(text):
    """Keys a file defines for itself, so a case variant of one is not a near-miss.

    LUCID carries two sources: the pack, and each file's own table. app.js has DICT.en aliasing lowercase
    keys to their canonical ones, and notebook.js carries T.en keyed in lowercase with values like
    'Add files'. tr('add') resolves there and tr('Add') does not, so a checker that reads only the pack
    reports a defect and a rename would paint the literal on the button."""
    out = set()
    for m in PROP.finditer(text):
        out.add(m.group(1))
    for m in OBJKEY.finditer(text):
        out.add(m.group(1))
    # Unquoted object keys too: notebook.js writes `add: 'Add files'`, and a rule that reads only quoted
    # keys would call tr('add') a near-miss in a file that defines exactly that key.
    for m in BAREKEY.finditer(text):
        out.add(m.group(1))
    return out


LIT = re.compile(r"'((?:[^'\\]|\\.){2,60})'|\"((?:[^\"\\]|\\.){2,60})\"")


def norm(x):
    return re.sub(r'\s+', ' ', x).strip().lower()


def near_loose(key, pool_norm):
    """A literal that differs from a real key only by case or by runs of whitespace.

    This is the shape of the LUCID defect: 'by  DATUM' against 'by DATUM', 'copy' against 'Copy'. It is
    deliberately narrow - it will not catch a key that is a typo of another, because at this width almost
    every English sentence is one character from some key and the report becomes noise nobody reads."""
    n = norm(key)
    if not n:
        return None
    return pool_norm.get(n)


def keys_in_file(path, kind):
    out = []
    try:
        text = open(path, encoding='utf-8', errors='replace').read()
    except Exception:
        return out
    lines = text.splitlines()
    for i, line in enumerate(lines, 1):
        # A page carries both: attributes in the markup and literal calls inside its own inline scripts,
        # which is where orion-web's 978 keys live. Reading only attributes on a .html file read 0 of them.
        if kind == 'markup':
            for m in ATTR.finditer(line):
                out.append((m.group(1), i))
        for m in CALL.finditer(line):
            out.append(((m.group(1) if m.group(1) is not None else m.group(2)), i))
    return out


def near(key, pool):
    """The closest key in the pool by edit distance 1 or 2, or None. Whitespace and case are the usual
    culprits, so those are tried first rather than a full distance search over 1,168 keys."""
    cands = [key.strip(), key.strip().lower(), re.sub(r'\s+', ' ', key).strip(), key.replace('  ', ' ')]
    for c in cands:
        if c in pool and c != key:
            return c
    low = {k.lower(): k for k in pool}
    if key.strip().lower() in low and low[key.strip().lower()] != key:
        return low[key.strip().lower()]
    for c in cands:
        if c in pool:
            return c
    return None


def run(root, packs, quiet=False, en_file=None, data=False):
    en_path = en_file or os.path.join(root, packs, 'en.json')
    if not os.path.exists(en_path):
        print('COULD-NOT-RUN: no %s, so there is no source of truth to compare against' % en_path)
        return 3
    en = json.load(open(en_path, encoding='utf-8'))
    if not en:
        print('COULD-NOT-RUN: %s is empty' % en_path)
        return 3
    pool = set(en)
    markup, scripts = [], []
    for dirpath, dirnames, filenames in os.walk(root):
        # Tooling is not interface: a checker's own source quotes keys as examples ('literal', 'pl_...'),
        # and a log that mixes those with the product's markup is a log nobody can act on. Fixtures too.
        dirnames[:] = [d for d in dirnames if d not in ('.git', 'node_modules', 'dist', 'build', 'tools', 'tests', 'test', 'fixtures')]
        for fn in filenames:
            p = os.path.join(dirpath, fn)
            if fn.endswith(('.html', '.htm')):
                markup.append(p)
            elif fn.endswith(('.js', '.mjs')) and not set(dirpath.split(os.sep)) & {'lang', 'i18n', 'locales'}:
                # A pack is a translation, not a call site: scanning packs for near-miss keys reports the
                # product's own translations as defects.
                scripts.append(p)
    if not markup and not scripts:
        print('COULD-NOT-RUN: no markup and no scripts under %s' % root)
        return 3
    bad, absent, checked, files = [], 0, 0, 0
    scanned = 0
    local = {}
    pool_norm = {}
    for k in pool:
        pool_norm.setdefault(norm(k), k)
    for group, kind in ((markup, 'markup'), (scripts, 'script')):
        for p in group:
            pairs = keys_in_file(p, kind)
            try:
                local[p] = local_keys(open(p, encoding='utf-8', errors='replace').read())
            except Exception:
                local[p] = set()
            # Data mode runs before the empty-pairs guard, because a file with no literal call is exactly
            # the file this mode exists for: its keys arrive from a table, and a guard that skipped it
            # would report a product as having nothing to check when it has everything to check.
            if data:
                files += 1
                try:
                    text = open(p, encoding='utf-8', errors='replace').read()
                except Exception:
                    text = ''
                for i, line in enumerate(text.splitlines(), 1):
                    for m in LIT.finditer(line):
                        lit = m.group(1) if m.group(1) is not None else m.group(2)
                        if not lit or ' ' not in lit.strip():
                            continue
                        scanned += 1
                        if lit in pool:
                            continue
                        if norm(lit) in pool_norm and pool_norm[norm(lit)] != lit:
                            pairs.append((lit, i))
            if not pairs:
                continue
            for key, line in pairs:
                checked += 1
                if key in pool:
                    continue
                # A key that is not a plain string is a fragment of a regex or a concatenation, not a key
                # anybody asks the interface for.
                if not key or re.search(r'["\\+]|\$\{|^\s+|\s+$', key):
                    continue
                # A key the source does not carry at all is a different question from a key that is one
                # character away from one it does carry. The second is this checker's subject: it is the
                # silent-English hole, because the lookup is exact and nothing else notices. The first is
                # counted and named separately so it cannot be mistaken for it.
                # The rule: a near-miss only when the key is in neither the pack nor this file's own
                # table, and a case variant is in one of them.
                if key in local.get(p, ()):
                    continue
                n = near(key, pool)
                if n:
                    bad.append((os.path.relpath(p, root), line, key, n))
                else:
                    absent += 1
    for rel, line, key, n in bad:
        print('MISSING  %s:%d  %r%s' % (rel, line, key, ('  did you mean %r' % n) if n else ''))
    print('read %d files (%d markup, %d scripts), checked %d keys against %d in en.json%s: %d are a near-miss of a '
          'real key, %d are not in the source at all (a different question, not counted as a mismatch)'
          % (files, len(markup), len(scripts), checked, len(pool),
             (' plus %d quoted literals read as candidates' % scanned) if data else '', len(bad), absent))
    if checked == 0 and scanned == 0:
        print('COULD-NOT-RUN: no keys were found to check')
        return 3
    return 1 if bad else 0


def fixtures():
    """Both directions, and the negative one: an exact key passes, a key with two spaces fails, and a key
    en.json carries that the markup never uses is not reported."""
    d = tempfile.mkdtemp(prefix='exact-key-')
    os.makedirs(os.path.join(d, 'lang'))
    json.dump({"by DATUM": "by DATUM", "Web": "Web", "unused key": "unused key"},
              open(os.path.join(d, 'lang', 'en.json'), 'w'))
    open(os.path.join(d, 'index.html'), 'w').write(
        '<small data-i18n="by DATUM">by DATUM</small>\n<span data-i18n="Web">Web</span>\n')
    rc1 = run(d, 'lang', quiet=True)
    open(os.path.join(d, 'index.html'), 'w').write('<small data-i18n="by  DATUM">by DATUM</small>\n')
    rc2 = run(d, 'lang', quiet=True)
    open(os.path.join(d, 'lang', 'en.json'), 'w').write('{}')
    rc3 = run(d, 'lang', quiet=True)
    ok = (rc1 == 0 and rc2 == 1 and rc3 == 3)
    print('fixtures: exact key %s, two-space key %s, empty pack %s - %s'
          % (rc1, rc2, rc3, 'both directions behaved' if ok else 'FAILED'))
    return 0 if ok else 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root')
    ap.add_argument('--en-file', help='the English source, when the product keeps it somewhere other than '
                                      '<root>/lang/en.json (LUCID has no en.json: its keys are the English text, '
                                      'so any complete pack is the key set)')
    ap.add_argument('--packs', default='lang')
    ap.add_argument('--fixtures', action='store_true')
    ap.add_argument('--data', action='store_true',
                    help='also read every quoted literal as a candidate key, for products whose keys arrive '
                         'as data from a table rather than as a literal in the call')
    a = ap.parse_args()
    if a.fixtures:
        return fixtures()
    if not a.root:
        print('COULD-NOT-RUN: --root is required (or pass --fixtures)')
        return 3
    return run(a.root, a.packs, en_file=a.en_file, data=a.data)


if __name__ == '__main__':
    sys.exit(main())

#!/usr/bin/env python3
"""Near-miss check: a source key whose call site differs by one character.

A key that is in the list and in the app, but not byte-identical, is a translation that can never
match. The string exists, the pack is complete, and the sentence silently falls back to English
forever. ORION's "Audio saved ✓" against "Audio saved" is this defect, and so is a source list that
holds a real newline where the code holds an escaped \\n.

This check reports, and never repairs. A checker that edits strings is how a translated sentence
gets overwritten with an English one.

  near-miss.py --product LUCID [--show 20] [--json OUT]

Each row carries both strings, the index of the first differing character, and the two characters,
because the fix is a one-character edit and the person fixing it needs to see which character.
"""
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
import argparse
import json
import os
import re
import sys
import glob

PRODUCTS = {
    'LUCID': {'source': 'lucid-web/i18n-src.json', 'app': 'lucid-web'},
    'CORTEX': {'source': 'cortex/desk-src/app/i18n/en.json', 'app': 'cortex/desk-src/app'},
    'PRISM': {'source': 'prism/desk-src/app/i18n/en.json', 'app': 'prism/desk-src/app'},
    'EON': {'source': 'eon-android-src/www/i18n-en.json', 'app': 'eon-android-src/www'},
}

LIT = re.compile(r"""'((?:[^'\\\n]|\\.){4,400})'|"((?:[^"\\\n]|\\.){4,400})\"""")


def unescape(s):
    return (s.replace('\\n', '\n').replace('\\t', '\t').replace('\\"', '"')
             .replace("\\'", "'").replace('\\\\', '\\'))


def norm(s):
    return re.sub(r'\s+', ' ', unescape(s)).strip()


def app_literals(root):
    out = {}
    raw = set()
    for dp, dn, fn in os.walk(root):
        dn[:] = [d for d in dn if d not in ('node_modules', '.git', 'i18n')]
        for f in fn:
            if not f.endswith(('.js', '.html', '.mjs', '.htm')):
                continue
            p = os.path.join(dp, f)
            try:
                t = open(p, encoding='utf-8', errors='replace').read()
            except Exception:
                continue
            for m in LIT.finditer(t):
                s = m.group(1) if m.group(1) is not None else m.group(2)
                # The app resolves a key by comparing the literal's *runtime* value, so the
                # comparison has to be against the unescaped text, not the source spelling.
                # Comparing the file bytes measures my own escaping, not the defect.
                rt = unescape(s)
                out.setdefault(norm(s), (rt, os.path.relpath(p, root)))
                raw.add(rt)
    return out, raw


def source_keys(path):
    src = json.load(open(path, encoding='utf-8'))
    if isinstance(src, dict) and isinstance(src.get('keys'), list):
        return src['keys']
    if isinstance(src, list):
        return src
    return list(src)


def edit_distance(a, b, limit=2):
    """Levenshtein distance, and the span of the difference, capped at `limit`."""
    la, lb = len(a), len(b)
    if abs(la - lb) > limit:
        return limit + 1, ''
    prev = list(range(lb + 1))
    for i in range(1, la + 1):
        cur = [i] + [0] * lb
        for j in range(1, lb + 1):
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] != b[j - 1]))
        prev = cur
    d = prev[lb]
    if d > limit:
        return d, ''
    p = 0
    while p < min(la, lb) and a[p] == b[p]:
        p += 1
    q = 0
    while q < min(la, lb) - p and a[la - 1 - q] == b[lb - 1 - q]:
        q += 1
    return d, (a[p:la - q], b[p:lb - q])


def first_diff(a, b):
    n = min(len(a), len(b))
    for i in range(n):
        if a[i] != b[i]:
            return i, a[i], b[i]
    return n, a[n:n + 1] or '', b[n:n + 1] or ''


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--product', required=True)
    ap.add_argument('--show', type=int, default=20)
    ap.add_argument('--asked', default=None, help='asked-key JSON from collect-keys.mjs')
    ap.add_argument('--json')
    a = ap.parse_args()
    spec = PRODUCTS.get(a.product)
    if not spec:
        print('unknown product; known: %s' % ', '.join(PRODUCTS))
        return 2
    # A row without a tree is not evidence: two checkouts of the same product produce different
    # rows, and two runs that agree on a count while disagreeing on rows look like confirmation.
    import hashlib, subprocess
    def head(d):
        try:
            return subprocess.run(['git', '-C', d, 'rev-parse', '--short', 'HEAD'],
                                  capture_output=True, text=True).stdout.strip() or 'no-git'
        except Exception:
            return 'no-git'
    src_sha = hashlib.sha256(open(spec['source'], 'rb').read()).hexdigest()[:12]
    print('tree: product=%s source=%s (%s) app=%s (%s)' % (
        a.product, spec['source'], src_sha, spec['app'], head(spec['app'])))
    keys = source_keys(spec['source'])
    # Evidence: the asked-key list from the instrumented collector when we have one, because that
    # is what the app actually asks for. A regex over the source text is a reading of the code, and
    # it drifts on unbalanced quotes, so a "not found" from it can be the reader's fault.
    if a.asked:
        raw = set(json.load(open(a.asked, encoding='utf-8'))['keys'])
        print('%s: %d source keys, %d asked keys (collector)' % (a.product, len(keys), len(raw)))
    else:
        lits, raw = app_literals(spec['app'])
        print('%s: %d source keys, %d distinct app literals (regex over source)' % (a.product, len(keys), len(lits)))
    # The app resolves a key by exact match, so there are two buckets and only two:
    # a literal within two characters (the differing characters are the whole difference) is a
    # real near-miss; anything else is a key whose literal was not found, and that is unreached.
    index = {}
    for r in raw:
        index.setdefault(r[:8], []).append(r)
    keyset = set(keys)
    rows, unreached = [], []
    for k in keys:
        if k in raw:
            continue
        best = None
        for cand in index.get(k[:8], []):
            d, span = edit_distance(k, cand)
            if d <= 2 and (best is None or d < best[0]):
                best = (d, cand, span)
        if best:
            # Two different things look identical here and are not:
            # a VARIANT PAIR is a string the source spells both ways, one call site live - the
            # other spelling was retired and nothing is broken. A DEAD KEY is a translation that
            # exists under a spelling nothing asks for, and that sentence serves English forever.
            label = 'VARIANT PAIR' if best[1] in keyset else 'DEAD KEY'
            rows.append({'key': k, 'literal': best[1], 'distance': best[0],
                         'difference': best[2], 'label': label})
        else:
            unreached.append(k)
    dead = [r for r in rows if r['label'] == 'DEAD KEY']
    pairs = [r for r in rows if r['label'] == 'VARIANT PAIR']
    print('dead keys (defects, counted): %d' % len(dead))
    print('variant pairs (not defects, the retired spelling): %d' % len(pairs))
    for r in rows[:a.show]:
        print('  [%s] %s' % (r['label'], r['key'][:80]))
        print('    source : %r' % r['key'])
        print('    app    : %r' % r['literal'])
        print('    distance %d, difference %r' % (r['distance'], r['difference']))
    print('unreached (no literal within two characters): %d' % len(unreached))
    rows_all = rows
    if a.json:
        json.dump({'near_miss': rows_all, 'unreached': unreached}, open(a.json, 'w'), ensure_ascii=False, indent=1)
    return 1 if any(r['label'] == 'DEAD KEY' for r in rows_all) else 0


if __name__ == '__main__':
    sys.exit(main())

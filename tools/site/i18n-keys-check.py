#!/usr/bin/env python3
"""The gate for redline-site's translations.

The page is English. An element carrying data-i="<id>" is translated from i18n/<lang>.json by that id; an
element with no id falls back to a lookup by its own text, so the page converts one sentence at a time.

Three things can go wrong, and each one is silent on the page, which is why this exists:
  * the page uses an id that i18n/ids.json does not declare (an id invented on the page),
  * i18n/ids.json declares an id the page no longer uses (a sentence changed and its id went with it),
  * a dictionary is missing an id the page uses (that sentence stays English while the rest turns Arabic).

It also lists the page's sentences that have neither an id nor an entry, so the remaining English is a
number in a check rather than a surprise in the browser.

    python3 tools/site/i18n-keys-check.py [site ...]     # default: redline-site
Exit 0 clean, 1 a real gap, 2 a file it could not read.
"""
import json
import os
import re
import sys
import html as H


def page_texts(path):
    with open(path, encoding='utf-8', errors='replace') as f:
        s = f.read()
    s = re.sub(r'<(script|style)\b.*?</\1>', ' ', s, flags=re.S | re.I)
    out = set()
    for chunk in re.split(r'<[^>]+>', s):
        t = re.sub(r'\s+', ' ', H.unescape(chunk)).strip()
        if t:
            out.add(t)
    for m in re.finditer(r'\b(?:placeholder|aria-label|title|alt)="([^"]*)"', s):
        t = re.sub(r'\s+', ' ', H.unescape(m.group(1))).strip()
        if t:
            out.add(t)
    return out


def check(site):
    index = os.path.join(site, 'index.html')
    folder = os.path.join(site, 'i18n')
    ids_path = os.path.join(folder, 'ids.json')
    if not os.path.exists(index) or not os.path.isdir(folder):
        print('COULD-NOT-RUN: %s has no index.html or no i18n/' % site)
        return 2
    try:
        page = open(index, encoding='utf-8', errors='replace').read()
        registry = json.load(open(ids_path, encoding='utf-8'))
    except Exception as e:
        print('COULD-NOT-RUN: %s (%s)' % (ids_path, e))
        return 2
    declared = {k for k in registry if not k.startswith('_')}
    used = set(re.findall(r'data-i="([^"]+)"', page))
    texts = page_texts(index)
    worst = 0

    for i in sorted(used - declared):
        print('UNDECLARED  the page uses data-i="%s" and i18n/ids.json does not declare it' % i)
        worst = 1
    for i in sorted(declared - used):
        print('STALE ID    i18n/ids.json declares "%s" and no element on the page carries it' % i)
        worst = 1
    for i in sorted(declared & used):
        want = re.sub(r'\s+', ' ', registry[i]).strip()
        if want and want not in texts:
            print('CHANGED     "%s" no longer carries the English ids.json records: %r' % (i, want[:80]))
            worst = 1

    dicts = [n for n in sorted(os.listdir(folder)) if n.endswith('.json') and n not in ('index.json', 'ids.json')]
    if not dicts:
        print('COULD-NOT-RUN: %s ships no dictionary' % folder)
        return 2
    for name in dicts:
        path = os.path.join(folder, name)
        try:
            d = json.load(open(path, encoding='utf-8'))
        except Exception as e:
            print('COULD-NOT-RUN: %s is not JSON (%s)' % (path, e))
            return 2
        have = {k for k in d if not k.startswith('_')}
        missing = sorted(declared - have)
        extra = sorted(have - declared)
        print('%s: %d id(s), %d missing, %d not declared' % (path, len(have), len(missing), len(extra)))
        for i in missing:
            print('  MISSING   "%s" has no entry here, so that sentence stays English' % i)
        for i in extra:
            print('  EXTRA     "%s" is not an id the page uses' % i)
        if missing or extra:
            worst = 1

    idless = sorted(t for t in texts
                    if len(t) > 24 and re.search(r'[A-Za-z]{3,}', t) and t not in set(registry.values()))
    print('page sentences with neither an id nor an entry (they stay English): %d' % len(idless))
    for t in idless[:8]:
        print('  ENGLISH   %r' % t[:88])
    return worst


if __name__ == '__main__':
    sites = sys.argv[1:] or ['redline-site']
    rc = 0
    for s in sites:
        rc = max(rc, check(s))
    sys.exit(rc)

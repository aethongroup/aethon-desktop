# -*- coding: utf-8 -*-
"""data/qsearch-en.js: one row per verse, n:a:english text, taken from the same data/q files the reader loads."""
import re, json, glob, io, os
root = os.path.dirname(os.path.abspath(__file__))
rows = []
for f in glob.glob(os.path.join(root, 'data', 'q', 'q-*.js')):
    raw = io.open(f, encoding='utf-8').read()
    d = json.loads(re.search(r'\]\s*=\s*(\{.*\})\s*;?\s*$', raw, re.S).group(1))
    for a in d['ayahs']:
        rows.append((d['n'], a['a'], a['en']))
rows.sort()
io.open(os.path.join(root, 'data', 'qsearch-en.js'), 'w', encoding='utf-8').write(
    'window.MK_QSEARCH_EN=' + json.dumps(['%d:%d:%s' % r for r in rows], ensure_ascii=False, separators=(',', ':')) + ';')
print(len(rows))

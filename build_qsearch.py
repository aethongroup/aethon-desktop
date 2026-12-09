# -*- coding: utf-8 -*-
"""Rebuild data/qsearch.js so each row carries the verse's own text beside the
normalised one: k:a:norm<TAB>display.

The normalised form exists to be matched against, never to be read; the display
form is the vocalised verse exactly as the reader shows it. Both are written in
one pass from the same source, so they cannot drift apart.
"""
import io, json, os, re, sys

root = os.path.dirname(os.path.abspath(__file__))
idx_path = os.path.join(root, 'data', 'qsearch.js')
src = io.open(idx_path, encoding='utf-8').read()
m = re.match(r'window\.MK_QSEARCH\s*=\s*(\[.*\])\s*;?\s*$', src, re.S)
if not m:
    sys.exit('qsearch.js: cannot find the array')
rows = json.loads(m.group(1))

# the verse text, from the same files the reader loads
qdir = os.path.join(root, 'data', 'q')
display = {}
for name in sorted(os.listdir(qdir)):
    if not name.endswith('.js'):
        continue
    raw = io.open(os.path.join(qdir, name), encoding='utf-8').read()
    mm = re.search(r'window\.MK_Q\[\d+\]\s*=\s*(\{.*\})\s*;?\s*$', raw, re.S)
    if not mm:
        continue
    j = mm.group(1)
    doc = json.loads(j)
    for a in doc.get('ayahs', []):
        display['%d:%d' % (doc['n'], a['a'])] = a['ar']

out, missing = [], 0
for r in rows:
    p1 = r.index(':')
    p2 = r.index(':', p1 + 1)
    key = r[:p2]
    norm = r[p2 + 1:]
    disp = display.get(key)
    if disp is None:
        missing += 1
        disp = norm
    out.append('%s\t%s' % (r[:p2 + 1] + norm, disp))

body = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
io.open(idx_path, 'w', encoding='utf-8').write('window.MK_QSEARCH=' + body + ';\n')
print('qsearch: %d rows, %d missing display text, %d bytes -> %d bytes'
      % (len(out), missing, len(src.encode('utf-8')), len(body.encode('utf-8'))))

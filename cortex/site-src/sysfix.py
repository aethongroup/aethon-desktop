# The six CORTEX system names are brand names and stay uppercase Latin in every language.
# A mechanical pass lowercased some of them (ur "Identity, creator", sd "IdentITY").
import json, glob, os, re

NAMES = ('WORLD', 'NETWORK', 'IDENTITY', 'CREATOR', 'MARKET')
changed = []
for f in sorted(glob.glob('public/i18n/*.json')):
    l = os.path.basename(f)[:-5]
    if l in ('index', 'notice'):
        continue
    d = json.load(open(f))
    dirty = False
    for k, v in d.items():
        if not isinstance(v, str) or 'CORTEX OS' not in v:
            continue
        nv = v
        for name in NAMES:
            nv = re.sub(r'\b' + name + r'\b', name, nv, flags=re.I)
        if nv != v:
            d[k] = nv
            dirty = True
            changed.append((l, k[:50]))
    if dirty:
        open(f, 'w').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
print('values repaired:', len(changed))
for c in changed:
    print(' ', c[0], c[1])

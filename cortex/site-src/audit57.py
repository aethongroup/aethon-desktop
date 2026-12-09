import json, glob, re, os

# 1) dynamic label sweep across all source files
keys = set(json.load(open('/tmp/merge/i18n-src.json')))
missing = {}
for f in glob.glob('/tmp/merge/src/**/*.js', recursive=True):
    s = open(f).read()
    # pairs ['id', 'Label'] and arrays mapped with t(n)
    for m in re.finditer(r"\[\s*'([^']*)'\s*,\s*'([^']{2,70})'\s*\]", s):
        label = m.group(2)
        if label in keys: continue
        if re.fullmatch(r'[\d#.,%\-]+', label): continue
        if label.startswith('#'): continue
        missing.setdefault(f.split('/src/')[-1], []).append(label)
print('== labels missing dictionary keys ==')
for f, ls in sorted(missing.items()):
    print(f, sorted(set(ls)))

# 2) AETHON brand pass: translations that drop the Latin brand
print('\n== AETHON Campus translations without the Latin brand ==')
bad = []
for path in sorted(glob.glob('/tmp/merge/public/i18n/*.json')):
    lang = os.path.basename(path)[:-5]
    if lang == 'en': continue
    d = json.load(open(path))
    v = d.get('AETHON Campus')
    if v and 'AETHON' not in v:
        bad.append((lang, v))
print(len(bad), 'languages')
for lang, v in bad[:12]: print(' ', lang, '->', v)

# 3) identity translations per language (value == English key)
print('\n== identity translations (value equals English) ==')
rows = []
for path in sorted(glob.glob('/tmp/merge/public/i18n/*.json')):
    lang = os.path.basename(path)[:-5]
    if lang == 'en': continue
    d = json.load(open(path))
    same = [k for k, v in d.items() if v == k and len(k) > 3 and re.search(r'[A-Za-z]', k)]
    rows.append((len(same), lang, len(d)))
rows.sort(reverse=True)
print('worst 12:', [(l, n, t) for n, l, t in rows[:12]])
print('best 5:', [(l, n, t) for n, l, t in rows[-5:]])
tot = sum(r[0] for r in rows)
print('total identity translations across 97 languages:', tot)

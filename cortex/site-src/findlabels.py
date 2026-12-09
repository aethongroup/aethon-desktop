import re, json

src = open('/tmp/merge/src/apps/settings.js').read()
# pairs like ['id', 'Label'] inside arrays that are rendered through t(n)
pairs = re.findall(r"\[\s*'[^']*'\s*,\s*'([^']{2,60})'\s*\]", src)
# also chips arrays of plain labels: ['auto','desktop','phone','tv'] style handled above
keys = json.load(open('/tmp/merge/i18n-src.json'))
missing = []
for p in dict.fromkeys(pairs):
    if p not in keys and not re.fullmatch(r'[\d#.,%-]+', p):
        missing.append(p)
print(len(pairs), 'pairs,', len(missing), 'missing:')
print(missing)

# also scan other files for the same pattern (home, pager, iconmove, sitepins...)
import glob
for f in glob.glob('/tmp/merge/src/**/*.js', recursive=True):
    s = open(f).read()
    for p in re.findall(r"\[\s*'[^']*'\s*,\s*'([^']{2,60})'\s*\]", s):
        if p not in keys and p not in missing and not re.fullmatch(r'[\d#.,%-]+', p):
            missing.append(p)
            print('other file:', f.split('/src/')[-1], p)
json.dump(missing, open('/tmp/missing_labels.json', 'w'), ensure_ascii=False)

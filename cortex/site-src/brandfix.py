import json, glob, os

# Rebuild "AETHON Campus" so the brand stays Latin in every language.
fixed = 0
for path in sorted(glob.glob('/tmp/merge/public/i18n/*.json')):
    lang = os.path.basename(path)[:-5]
    if lang == 'en':
        continue
    d = json.load(open(path))
    cur = d.get('AETHON Campus')
    campus = d.get('Campus')
    if not cur or 'AETHON' in cur:
        continue
    if not campus:
        print('no Campus word for', lang)
        continue
    d['AETHON Campus'] = 'AETHON ' + campus
    json.dump(d, open(path, 'w'), ensure_ascii=False, indent=0)
    fixed += 1
print('languages fixed:', fixed)

# verify
bad = []
for path in sorted(glob.glob('/tmp/merge/public/i18n/*.json')):
    lang = os.path.basename(path)[:-5]
    if lang == 'en':
        continue
    v = json.load(open(path)).get('AETHON Campus')
    if v and 'AETHON' not in v:
        bad.append((lang, v))
print('remaining without Latin brand:', bad)
print('samples:', [(l, json.load(open(f'/tmp/merge/public/i18n/{l}.json')).get('AETHON Campus'))
                   for l in ['ar', 'ja', 'hi', 'ru', 'fa', 'de']])

import json, glob, os
# Invisible characters that have no legitimate place inside a UI string.
# U+200B zero-width space, U+200C ZWNJ, U+200D ZWJ, U+FEFF BOM, U+00AD soft hyphen,
# U+00A0 no-break space, U+2028 line separator, U+2060 word joiner.
BAD = {
    '\u200b': 'zero-width space', '\u200c': 'zero-width non-joiner', '\u200d': 'zero-width joiner',
    '\ufeff': 'byte-order mark', '\u00ad': 'soft hyphen', '\u00a0': 'no-break space',
    '\u2028': 'line separator', '\u2060': 'word joiner',
}
hits = []
for f in sorted(glob.glob('/tmp/merge/public/i18n/*.json')):
    l = os.path.basename(f)[:-5]
    if l in ('index', 'notice'):
        continue
    d = json.load(open(f))
    for k, v in d.items():
        if not isinstance(v, str):
            continue
        for ch, name in BAD.items():
            if ch in v:
                hits.append((l, name, v[:80]))
                break
print('invisible characters inside UI strings:', len(hits))
for h in hits[:25]:
    print('  %-6s %-22s %s' % (h[0], h[1], h[2]))
json.dump(hits, open('/tmp/merge/invisible.json', 'w'), ensure_ascii=False, indent=1)

import json, re, os
LRI, PDI = '\u2066', '\u2069'
RTL = ['ar','he','fa','ur','ug','sd','ps','yi']
# the literal protocol/URL token: scheme, colon-slash-slash, then path chars.
TOK = re.compile(r'(?:cortex|omni|https?|mailto|ftp)://[A-Za-z0-9\-._~:/?#\[\]@!$&\'()*+,;=%]*')
TRIM = '.,;:!?)]'
total = 0
for l in RTL:
    p = f'public/i18n/{l}.json'
    d = json.load(open(p)); n = 0
    for k, v in d.items():
        if not isinstance(v, str) or '://' not in v: continue
        def wrap(m):
            s = m.group(0)
            body = s.rstrip(TRIM); tail = s[len(body):]
            if body.startswith(LRI): return s
            return LRI + body + PDI + tail
        nv = TOK.sub(wrap, v)
        if nv != v:
            d[k] = nv; n += 1
    if n:
        json.dump(d, open(p, 'w'), ensure_ascii=False, indent=1, sort_keys=True)
    print(l, n); total += n
print('total values isolated:', total)

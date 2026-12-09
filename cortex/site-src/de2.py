import json
d = json.load(open('public/i18n/de.json'))

def toks(v):
    out = []
    cur = ''
    for ch in v:
        if ch.isalnum():
            cur += ch
        else:
            if cur:
                out.append(cur)
                cur = ''
    if cur:
        out.append(cur)
    return out

FORMAL = ['Sie', 'Ihnen', 'Ihr', 'Ihre', 'Ihren', 'Ihrem', 'Ihres']
INFORM = ['du', 'dich', 'dir', 'dein', 'deine', 'deinen', 'deinem', 'deiner']
fs = []
ins = []
for k, v in d.items():
    if not isinstance(v, str):
        continue
    t = toks(v)
    f = sum(1 for w in t if w in FORMAL)
    i = sum(1 for w in t if w in INFORM)
    if f and not i:
        fs.append((k, v[:60]))
    if i and not f:
        ins.append((k, v[:60]))
print('formal-only strings:', len(fs), ' du-only strings:', len(ins))
for k, v in fs[:10]:
    print('  F', k[:42], '|', v)

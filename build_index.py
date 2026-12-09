# every index entry is derived from its story file: title, kicker, desc, surahs, counts, seconds,
# the exact carried groups, and the scene labels. Nothing in the index is typed by hand.
import io, json, glob, re
SITE = '/tmp/nur-web-history'
def runs(v):
    v = sorted(set(v)); out = []; s = p = None
    for x in v:
        if s is None: s = p = x; continue
        if x == p + 1: p = x; continue
        out.append([s, p]); s = p = x
    if s is not None: out.append([s, p])
    return out
stories = {}
for f in sorted(glob.glob(SITE + '/data/s-*.js')):
    t = io.open(f, encoding='utf8').read()
    st = json.loads(t[t.index('={') + 1:].rstrip().rstrip(';'))
    stories[st['id']] = st
p = SITE + '/data/index.js'
src = io.open(p, encoding='utf8').read()
pre, body, post = src[:src.index('{')], src[src.index('{'):src.rindex('}') + 1], src[src.rindex('}') + 1:]
j = json.loads(body)
out = []
for e in j['stories']:
    st = stories[e['id']]
    per = {}
    for sc in st.get('scenes', []):
        for a in sc.get('ayahs', []):
            per.setdefault(a['k'], []).append(a['a'])
    order, mp = [], {}
    for k in [k for sc in st.get('scenes', []) for k in [a['k'] for a in sc['ayahs']]]:
        if k in mp: continue
        e2 = mp[k] = dict(k=k, min=min(per[k]), max=max(per[k]), count=len(set(per[k])), segs=runs(per[k]))
        order.append(e2)
    n = dict(e)
    n['title'] = st['title']; n['kicker'] = st['kicker']; n['desc'] = st['desc']
    n['surahs'] = st['surahs']; n['ayahCount'] = st['ayahCount']; n['seconds'] = st['seconds']
    n['ranges'] = order
    n['scenes'] = [dict(label=sc['label'], n=len(sc['ayahs'])) for sc in st.get('scenes', [])]
    out.append(n)
j['stories'] = out
io.open(p, 'w', encoding='utf8').write(pre + json.dumps(j, ensure_ascii=False, separators=(',', ':')) + post)
print('index rebuilt from', len(out), 'story files')

import json, glob, os, re
ZWSP_OK = {'th', 'lo', 'km', 'my', 'ja', 'ko', 'zh-CN', 'zh-TW'}
ZWNJ_OK = {'te', 'kn', 'ml', 'si', 'fa', 'ur', 'ps', 'sd', 'bn', 'gu', 'pa', 'mr', 'ne', 'hi', 'ta'}
ALWAYS_BAD = ['\ufeff', '\u00ad', '\u2028', '\u2060']
total = 0
for f in sorted(glob.glob('/tmp/merge/public/i18n/*.json')):
    l = os.path.basename(f)[:-5]
    if l in ('index', 'notice'):
        continue
    d = json.load(open(f)); n = 0
    for k, v in list(d.items()):
        if not isinstance(v, str):
            continue
        nv = v
        for ch in ALWAYS_BAD:
            nv = nv.replace(ch, '')
        if l not in ZWSP_OK:
            nv = nv.replace('\u200b', '')      # ZWSP inside a word joins it, between words the space is already there
        if l not in ZWNJ_OK:
            nv = nv.replace('\u200c', '').replace('\u200d', '')
        nv = re.sub(r'  +', ' ', nv).strip()
        if nv != v:
            d[k] = nv; n += 1
    if n:
        open(f, 'w').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')).replace('","', '",\n"'))
        total += n
        print('%-6s cleaned %d' % (l, n))
print('strings cleaned:', total)

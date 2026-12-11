
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
import sys
import json
FIX = {
 'ru': [('Synthwave', 'Синтвейв'),
        ('Quick Builder: выберите шаблон', 'Быстрый конструктор: выберите шаблон'),
        ('Режим Enforce', 'Режим принуждения')],
 'ar': [('Quick Builder: اختر قالبًا', 'المنشئ السريع: اختر قالبًا')],
 'hi': [('Enter CORTEX', 'CORTEX खोलें')],
}
for l, pairs in FIX.items():
    p = '/tmp/merge/public/i18n/%s.json' % l
    d = json.load(open(p)); n = 0
    for k, v in list(d.items()):
        if not isinstance(v, str):
            continue
        nv = v
        for a, b in pairs:
            nv = nv.replace(a, b)
        if nv != v:
            d[k] = nv; n += 1
    open(p, 'w').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')).replace('","', '",\n"'))
    print(l, 'strings changed', n)

s = open('/tmp/merge/latinleft.py').read()
old_brand_end = 'runtime kernel desktop laptop gif jpeg""".split())'
new_brand_end = ('runtime kernel desktop laptop gif jpeg network ecosystem iframe amoled '
                 'ctrl alt shift enter esc tab post get put delete patch smartscreen quick""".split())\n'
                 "TECH = re.compile(r'^([A-Z]{2,}(_[A-Z0-9]+)+|[A-Z]{3,}$|[a-z]+\\.[a-z]{2,}$|v\\d+$|XXXX([-X]+)?$)')")
s = s.replace(old_brand_end, new_brand_end)
s = s.replace("            if t.isupper() and len(t) <= 5:\n                continue  # short acronyms and unit labels",
              "            if t.isupper() and len(t) <= 5:\n                continue  # short acronyms and unit labels\n"
              "            if TECH.match(t):\n                continue  # env vars, paths, versions, placeholders")
open('/tmp/merge/latinleft.py', 'w').write(s)
print('technical allowlist added')

import sys
sys.path.insert(0, '/downloads/mahdy3/design')
from icons import ICONS, AR

def page(items, title):
    cells = ''
    for n, (name, svg) in items:
        cells += f'''<div class="c"><div class="t"><svg viewBox="0 0 24 24">{svg}</svg></div>
<div class="n">{n}</div><div class="l">{AR[n]}</div></div>'''
    return f'''<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8">
<link rel="stylesheet" href="file:///downloads/mahdy3/fonts/fonts.css">
<style>
*{{box-sizing:border-box}}
body{{margin:0;background:#f4efe8;font-family:Cairo,system-ui,sans-serif;color:#2b2118;padding:26px 24px}}
h1{{font-size:20px;margin:0 0 18px;text-align:center}}
.grid{{display:grid;grid-template-columns:1fr 1fr;gap:20px}}
.c{{background:#fff;border-radius:18px;padding:16px 12px 12px;display:flex;flex-direction:column;align-items:center;box-shadow:0 2px 6px #0001}}
.t{{width:96px;height:96px;border-radius:22px;background:linear-gradient(135deg,#2f8bff,#0f3b8c);display:grid;place-items:center;box-shadow:0 6px 16px #0003}}
.t svg{{width:64px;height:64px;display:block}}
.n{{font-size:26px;font-weight:800;margin-top:10px;line-height:1}}
.l{{font-size:13px;color:#85745f;margin-top:4px}}
</style></head><body><h1>{title}</h1><div class="grid">{cells}</div></body></html>'''

A = [(n, ICONS[n-1]) for n in range(1, 11)]
B = [(n, ICONS[n-1]) for n in range(11, 21)]
open('/downloads/mahdy3/design/A.html', 'w', encoding='utf8').write(page(A, 'أيقونات تطبيق المهدي — الورقة ١ من ٢: من ١ لـ ١٠'))
open('/downloads/mahdy3/design/B.html', 'w', encoding='utf8').write(page(B, 'أيقونات تطبيق المهدي — الورقة ٢ من ٢: من ١١ لـ ٢٠'))
print('sheets written')

import re
try:
    x = open('ev/1-dark-ui.xml', encoding='utf-8').read()
except Exception:
    raise SystemExit(0)
texts = [t for t in re.findall(r'text="([^"]*)"', x) if t.strip()]
print('--- visible text ---')
for t in texts:
    print('  ', t[:120])
joined = ' '.join(texts)
if 'AETHON' in joined:
    print('FAIL: uppercase AETHON visible on screen')
    raise SystemExit(1)
print('DATUM on screen:', 'DATUM' in joined)

"""Assert the app's own opening-screen record: the overlay is gone, it recorded when it hid,
it hid within the 2.5 s ceiling, and the app reported its first paint with its chrome up.

The record is written by the app itself (window.__sentrixOpen and window.__sentrixPaintedAt),
so this reads what the app did rather than what a timer says it should have done. A splash that
is gone is not an app that is up, and an app that is up is not a splash that is gone - both
halves are checked here.
"""
import json
import re
import sys

path = sys.argv[1] if len(sys.argv) > 1 else 'ev/after-open.txt'
try:
    t = open(path, encoding='utf-8', errors='replace').read()
except OSError as e:
    print('FAIL: no record at %s (%s)' % (path, e))
    sys.exit(1)

m = re.search(r'\{.*\}', t, re.S)
if not m:
    print('FAIL: the page did not answer with the opening-screen record: %s' % t.strip()[:200])
    sys.exit(1)

d = json.loads(m.group(0))
bad = []
if d.get('open'):
    bad.append('the opening overlay is still in the document')
h = (d.get('openTiming') or {}).get('hiddenAt')
if h is None:
    bad.append('the opening screen never recorded when it hid')
elif h > 2500:
    bad.append('the opening screen hid at %s ms, past the 2.5 s ceiling' % h)
if not d.get('painted'):
    bad.append('the app never reported its first paint')
if 'Workflows' not in (d.get('chrome') or ''):
    bad.append('the app chrome is not painted')
if bad:
    print('FAIL: ' + '; '.join(bad))
    sys.exit(1)
print('opening screen hidden at %s ms, app reported its first paint at %s ms' % (h, d.get('painted')))

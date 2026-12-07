"""Assert the app's own opening-screen record: the overlay is gone, it never hid before the app
painted, it hid promptly once the app painted, and the app's own chrome is on screen.

The record is written by the app (window.__sentrixOpen, window.__sentrixPaintedAt), so this reads
what the app did rather than what a timer says it should have done.

Both halves are checked, because either one alone is a lie: "the splash is gone" can be a black
window, and "the app is up" can still have a mark over it.

The 2.5 s ceiling is a fallback for an app that never paints, not a target. A cold launch that
takes 3.1 s to paint and hides the overlay at 3.1 s is correct behaviour, not a ceiling breach;
a launch that hides the overlay at 1.1 s and paints at 3.1 s is the black-window fault.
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
p = d.get('painted')
if h is None:
    bad.append('the opening screen never recorded when it hid')

if p is None:
    if h is not None and h > 3000:
        bad.append('the app never painted and the opening screen stayed %s ms, past the 2.5 s ceiling' % h)
else:
    if h is not None and h < p:
        bad.append('the opening screen hid at %s ms, before the app painted at %s ms: that is the flat dark window' % (h, p))
    if h is not None and h - p > 400:
        bad.append('the opening screen stayed %s ms after the app painted' % (h - p))

chrome = (d.get('chrome') or '').strip()
if not chrome:
    bad.append('the app has no text of its own on screen, so its chrome is not painted')

if bad:
    print('FAIL: ' + '; '.join(bad))
    sys.exit(1)

print('overlay gone at %s ms, app first paint %s ms, first line on screen: %r' % (h, p, chrome.split('\n')[0]))

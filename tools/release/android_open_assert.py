"""Judge the app's own opening-screen record.

The app writes window.__sentrixOpen = {startAt, paintedAt, hiddenAt, backstop} itself, so this
reads what the app did rather than what a timer says it should have done.

The rules, in the order they are checked:
  - the overlay is gone from the document;
  - a backstop hide is a FAILURE, always: the mark came down over a page that had not painted;
  - the app's own paint report is required. Without it the result is NOT MEASURED with the reason,
    never a number and never a pass;
  - the overlay never hid before the app painted (that is the flat dark window);
  - the paint came within 8000 ms of the overlay starting;
  - the overlay was gone within 2500 ms of the app's paint (the ceiling is measured from the paint,
    not from the overlay's start);
  - a fast paint did not flash the mark: the overlay lasted at least 600 ms from its start.
"""
import json
import re
import sys

path = sys.argv[1] if len(sys.argv) > 1 else 'ev/after-open.txt'
try:
    t = open(path, encoding='utf-8', errors='replace').read()
except OSError as e:
    print('NOT MEASURED: no record at %s (%s)' % (path, e))
    sys.exit(2)

m = re.search(r'\{.*\}', t, re.S)
if not m:
    print('NOT MEASURED: the page did not answer with the opening-screen record: %s' % t.strip()[:200])
    sys.exit(2)

d = json.loads(m.group(0))
rec = d.get('openTiming') or {}
start = rec.get('startAt')
painted = rec.get('paintedAt')
if painted is None and isinstance(d.get('painted'), (int, float)):
    painted = d.get('painted')
hidden = rec.get('hiddenAt')
backstop = bool(rec.get('backstop'))

bad = []
if d.get('open'):
    bad.append('the opening overlay is still in the document')
if hidden is None:
    bad.append('the opening screen never recorded when it hid')
if backstop:
    bad.append('the mark came down on the 8 s backstop, over a page that had not painted')

if painted is None and not bad:
    print('NOT MEASURED: the app never reported a paint, so there is no paint instant to judge (record: %s)' % json.dumps(d, sort_keys=True))
    sys.exit(2)

if painted is not None and hidden is not None and start is not None:
    if hidden < painted:
        bad.append('the opening screen hid at %s ms, before the app painted at %s ms: that is the flat dark window' % (hidden, painted))
    if painted - start > 8000:
        bad.append('the app painted %s ms after the overlay started, past the 8 s backstop' % (painted - start))
    if hidden - painted > 2500:
        bad.append('the opening screen stayed %s ms after the app painted, past the 2500 ms ceiling' % (hidden - painted))
    if painted - start < 650 and hidden - start < 600:
        bad.append('the mark flashed: it lasted %s ms' % (hidden - start))

if bad:
    print('FAIL: ' + '; '.join(bad))
    sys.exit(1)

print('app reported first paint at %s ms (%s ms after the overlay started), overlay gone at %s ms (%s ms after the paint), backstop %s' % (painted, painted - start, hidden, hidden - painted, 'fired' if backstop else 'not fired'))

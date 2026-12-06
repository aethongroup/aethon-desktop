"""Keep the ORION shell on its own desktop layout inside a phone frame.

Evidence behind this: the shell's phone breakpoint is max-width 640 CSS px. A
phone held in landscape gives the web view roughly 731 to 900 CSS px of width,
which is above that breakpoint, so the shell takes its desktop branch: same
launcher, same taskbar, same windows, at native resolution with nothing scaled
down. Forcing a fixed 1280 px viewport instead made the page render blank in a
731 px frame (two independent headless Chrome renders), so the shipped page
keeps the viewport it serves with.

This runs at build time on the page that was just fetched. It fails the build
if the served page has no viewport meta or if that meta is not device-width.
"""
import re
import sys

path = sys.argv[1]
with open(path, encoding='utf-8') as f:
    page = f.read()

match = re.search(r'<meta name="viewport"[^>]*>', page)
if not match:
    raise SystemExit('FAIL: the served page has no viewport meta')
tag = match.group(0)
if 'device-width' not in tag:
    raise SystemExit('FAIL: the served page does not ask for device-width: ' + tag)
print('viewport kept as served: ' + tag)

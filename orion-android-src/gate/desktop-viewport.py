"""Lay the ORION shell out at a desktop width on a phone.

The served page asks for width=device-width, which on a phone means the phone
layout. The app carries the same page with the viewport set to 1280 CSS pixels,
so every media query in the shell takes its desktop branch and the web view
scales that desktop layout down to the screen. This runs at build time, on the
page that was just fetched, and the build fails if the change did not land.
"""
import re
import sys

DESKTOP = ('<meta name="viewport" '
           'content="width=1280, user-scalable=no, viewport-fit=cover">')

path = sys.argv[1]
with open(path, encoding='utf-8') as f:
    page = f.read()

match = re.search(r'<meta name="viewport"[^>]*>', page)
if not match:
    raise SystemExit('FAIL: the served page has no viewport meta to set')

page = page.replace(match.group(0), DESKTOP, 1)
with open(path, 'w', encoding='utf-8') as f:
    f.write(page)

if DESKTOP not in page:
    raise SystemExit('FAIL: the desktop viewport did not land in the page')
print('viewport set to desktop width 1280')

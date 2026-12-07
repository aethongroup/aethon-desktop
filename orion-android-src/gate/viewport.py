"""Keep the ORION shell in its own phone layout, inside a phone-width viewport.

The shell's phone breakpoint is max-width 640 CSS px. He asked on 2026-12-07 for
the phone app upright and phone-shaped rather than the desktop shell in a narrow
window, so the APK is portrait-locked and the page is given a phone width: the
width comes from the page's own viewport meta, which has to be device-width for
the device's width to reach the page at all. (Forcing a fixed 1280 px viewport
instead made the page render blank in a 731 px frame, two independent headless
Chrome renders, so the shipped page keeps the meta it serves with and the wrapper
stops zooming it out.)

This runs at build time on the page that was just fetched. It fails the build if
the served page has no viewport meta or if that meta is not device-width.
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

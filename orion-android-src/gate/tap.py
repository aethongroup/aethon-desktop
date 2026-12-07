#!/usr/bin/env python3
"""Tap the first view whose text or content-desc matches the pattern.

    python3 gate/tap.py 'While using the app|Allow'

Exits 0 when it tapped something, 1 when nothing on screen matched.
"""
import re
import subprocess
import sys
import xml.etree.ElementTree as ET

pat = re.compile(sys.argv[1])
xml = ''
for attempt in range(3):
    subprocess.run(['adb', 'shell', 'uiautomator', 'dump', '/sdcard/tap.xml'],
                   capture_output=True)
    out = subprocess.run(['adb', 'shell', 'cat', '/sdcard/tap.xml'],
                         capture_output=True, text=True).stdout
    if '<?xml' in out:
        xml = out[out.index('<?xml'):]
        break
if not xml:
    sys.exit(1)
try:
    root = ET.fromstring(xml)
except Exception:
    sys.exit(1)

for node in root.iter('node'):
    if node.get('clickable') != 'true':
        continue
    for attr in ('text', 'content-desc'):
        value = (node.get(attr) or '').strip()
        if value and pat.search(value):
            m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', node.get('bounds', ''))
            if not m:
                continue
            x1, y1, x2, y2 = map(int, m.groups())
            x, y = (x1 + x2) // 2, (y1 + y2) // 2
            subprocess.run(['adb', 'shell', 'input', 'tap', str(x), str(y)])
            print('tapped %r at %d,%d' % (value, x, y))
            sys.exit(0)
sys.exit(1)

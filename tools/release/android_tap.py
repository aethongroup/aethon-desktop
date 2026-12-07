#!/usr/bin/env python3
"""Tap the first on-screen node whose text or content-desc contains a string, using uiautomator.
Usage: android_tap.py 'Got it'   (exits 0 when tapped, 1 when not found; never hangs past ~40s)"""
import re, subprocess, sys, time
import xml.etree.ElementTree as ET
want = sys.argv[1]
def dump():
    subprocess.run(['adb', 'shell', 'uiautomator', 'dump', '/sdcard/t.xml'], capture_output=True)
    subprocess.run(['adb', 'pull', '/sdcard/t.xml', 't.xml'], capture_output=True)
    return ET.parse('t.xml').getroot()
for _ in range(20):
    try:
        for n in dump().iter('node'):
            s = (n.get('text') or n.get('content-desc') or '').strip()
            if want.lower() in s.lower():
                x1, y1, x2, y2 = map(int, re.findall(r'\d+', n.get('bounds')))
                subprocess.run(['adb', 'shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2)])
                print('tapped ' + s)
                sys.exit(0)
    except Exception:
        pass
    time.sleep(2)
print('not found: ' + want)
sys.exit(1)

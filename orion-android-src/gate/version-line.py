#!/usr/bin/env python3
"""Print the ORION version line from a uiautomator dump, or nothing.

Output is "x y|the text", so a caller can tap the middle of the node and read
what it says. Kept in one file because the gate reads the line twice: once
before the update check and once after, and the two reads must agree on what a
version line is.
"""
import re
import sys

try:
    xml = open(sys.argv[1], encoding='utf-8', errors='ignore').read()
except Exception:
    sys.exit(0)

for tag in re.findall(r'<node[^>]*>', xml):
    if 'orion-version-line' not in tag and not re.search(r'text="[^"]*ORION [0-9]+\.[0-9]+', tag):
        continue
    m = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
    t = re.search(r'text="([^"]*)"', tag)
    if not m:
        continue
    a = list(map(int, m.groups()))
    print('%d %d|%s' % ((a[0] + a[2]) // 2, (a[1] + a[3]) // 2, t.group(1) if t else ''))
    break

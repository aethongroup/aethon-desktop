#!/usr/bin/env python3
"""Where a bottom-bar tab is, from the screen's own bounds, when the dump carries no label for it.

A WebView does not always expose its DOM to uiautomator, so a label that is plainly on screen can be
absent from the dump. This computes the centre of tab <index> of <count> in the bottom bar of the
screen the dump describes, and prints "x y". It is a position derived from the device's own reported
size, not a number typed here, and the caller still has to find the content it expects after tapping:
a coordinate that exists is not a screen that arrived.
"""
import re
import sys
import xml.etree.ElementTree as ET

if len(sys.argv) < 4:
    sys.exit(2)
path, index, count = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
try:
    root = ET.parse(path).getroot()
except Exception:
    sys.exit(3)

w = h = 0
for node in root.iter("node"):
    m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.get("bounds") or "")
    if not m:
        continue
    x2, y2 = int(m.group(3)), int(m.group(4))
    w, h = max(w, x2), max(h, y2)
if w <= 0 or h <= 0:
    sys.exit(3)

# The bar sits at the bottom; the app draws five tabs and the About tab is the last one. Half a tab
# inset from the edge, and a quarter of a bar-height up from the bottom edge.
x = int(w * (index - 0.5) / count)
y = int(h - h * 0.035)
print(x, y)

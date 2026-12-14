#!/usr/bin/env python3
"""Find a node whose text or content-desc matches a pattern, and print the centre of its bounds.

Used by perms.sh to walk to the About screen and the notification row, so the gate can prove the
dialog appears at the moment of use rather than reading the source and assuming it does.
"""
import re
import sys
import xml.etree.ElementTree as ET

if len(sys.argv) < 3:
    sys.exit(2)
path, pattern = sys.argv[1], sys.argv[2]
try:
    root = ET.parse(path).getroot()
except Exception:
    sys.exit(3)
rx = re.compile(pattern, re.I)
for node in root.iter("node"):
    label = ((node.get("text") or "") + " " + (node.get("content-desc") or "")).strip()
    if not label or not rx.search(label):
        continue
    bounds = node.get("bounds") or ""
    m = re.match(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]", bounds)
    if not m:
        continue
    x1, y1, x2, y2 = (int(v) for v in m.groups())
    if x2 <= x1 or y2 <= y1:
        continue
    print((x1 + x2) // 2, (y1 + y2) // 2)
    sys.exit(0)
sys.exit(1)

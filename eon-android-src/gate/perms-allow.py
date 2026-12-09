#!/usr/bin/env python3
"""The centre of the Allow button in a uiautomator dump, or nothing.

Answering the dialog is part of the proof: a dialog that was never answered is a dialog still on
screen when the next check photographs the app.
"""
import re
import sys
import xml.etree.ElementTree as ET

WANT = ("allow", "allow all", "while using the app", "turn on")
path = sys.argv[1]
try:
    root = ET.parse(path).getroot()
except Exception:
    raise SystemExit(1)
for node in root.iter():
    label = ((node.get("text") or "") + " " + (node.get("content-desc") or "")).strip().lower()
    if label in WANT:
        b = node.get("bounds") or ""
        m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", b)
        if not m:
            continue
        x1, y1, x2, y2 = map(int, m.groups())
        print("%d %d" % ((x1 + x2) // 2, (y1 + y2) // 2))
        raise SystemExit(0)
raise SystemExit(1)

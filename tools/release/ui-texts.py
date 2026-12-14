#!/usr/bin/env python3
"""Print what a uiautomator dump actually carries, so a failed lookup can say what the screen held.

  ui-texts.py /tmp/u.xml [limit]

A verdict of "the control was not there" is unreadable on its own: on 2026-12-14 the dump was 52 KB of real
page content whose labels simply were not the ones the drive expected, and the only record of that was a file
in /tmp that died with the runner.
"""
import sys
import xml.etree.ElementTree as ET

path = sys.argv[1]
limit = int(sys.argv[2]) if len(sys.argv) > 2 else 40
try:
    root = ET.parse(path).getroot()
except Exception as err:
    print(f"  (the dump could not be parsed: {err})")
    raise SystemExit(0)

shown = 0
for node in root.iter("node"):
    text = (node.get("text") or "").strip() or (node.get("content-desc") or "").strip()
    if not text:
        continue
    print(f"  [{node.get('class')}] {text[:100]}")
    shown += 1
    if shown >= limit:
        break
if not shown:
    print("  (no node in the dump carries text or a description)")

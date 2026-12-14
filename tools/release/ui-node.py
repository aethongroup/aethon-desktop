#!/usr/bin/env python3
"""Find a node in a uiautomator dump by its text, and optionally tap it.

Why by text and not by coordinate: a tap at a fixed point that lands on the wrong control and a control that
did nothing look identical in a screenshot. A node found by the words it carries, with its bounds read out of
the hierarchy, is a measurement of what the screen actually contains.

  ui-node.py --dump /tmp/u.xml --text "Delete entity and its keys"        -> prints "found <x> <y>", exit 0
  ui-node.py --dump /tmp/u.xml --text "Press again to delete" --prefix    -> matches a node whose text starts with it
  ui-node.py --dump /tmp/u.xml --text "Scout" --absent                    -> exit 0 only if NO node carries it
  add --tap to tap the centre of the match
"""
import argparse
import re
import subprocess
import sys
import xml.etree.ElementTree as ET

ap = argparse.ArgumentParser()
ap.add_argument("--dump", required=True)
ap.add_argument("--text", required=True)
ap.add_argument("--prefix", action="store_true")
ap.add_argument("--absent", action="store_true")
ap.add_argument("--tap", action="store_true")
a = ap.parse_args()

try:
    root = ET.parse(a.dump).getroot()
except Exception as err:  # a dump that cannot be read is not an absence
    print(f"COULD-NOT-RUN: {a.dump} could not be parsed: {err}")
    sys.exit(3)

hit = None
for node in root.iter("node"):
    text = (node.get("text") or "").strip()
    label = (node.get("content-desc") or "").strip()
    for value in (text, label):
        if not value:
            continue
        if (a.prefix and value.startswith(a.text)) or (not a.prefix and value == a.text):
            hit = node
            break
    if hit is not None:
        break

if a.absent:
    if hit is None:
        print(f"absent: no node carries '{a.text}'")
        sys.exit(0)
    print(f"present: a node carries '{(hit.get('text') or hit.get('content-desc') or '').strip()}'")
    sys.exit(1)

if hit is None:
    print(f"not found: no node carries '{a.text}'")
    sys.exit(1)

nums = [int(n) for n in re.findall(r"-?\d+", hit.get("bounds") or "")]
if len(nums) != 4:
    print(f"COULD-NOT-RUN: the node for '{a.text}' has no usable bounds: {hit.get('bounds')}")
    sys.exit(3)
x = (nums[0] + nums[2]) // 2
y = (nums[1] + nums[3]) // 2
label = (hit.get("text") or hit.get("content-desc") or "").strip()
print(f"found '{label}' at {x},{y}")
if a.tap:
    subprocess.run(["adb", "shell", "input", "tap", str(x), str(y)], check=False)
    print(f"tapped {x},{y}")
sys.exit(0)

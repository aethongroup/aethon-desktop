#!/usr/bin/env python3
"""Where to tap to open the first room card, read out of a uiautomator dump.

A cut that wants a picture of the screen behind a room card has to tap the card the way a person would, and hardcoded
coordinates break the moment the list changes. So the tap point is read from the view hierarchy: find the node whose text
is the section heading, then take the first clickable node below it and print the centre of its bounds.

Usage:
  first-room-card-tap.py <dump.xml> [anchor text]     - the first clickable node below that heading
  first-room-card-tap.py <dump.xml> --exact <text>    - the centre of the node whose text is exactly that

Prints "x y" on one line, or nothing when there is no such node.
"""
import re
import sys

path = sys.argv[1] if len(sys.argv) > 1 else "/tmp/home.xml"
exact = None
if len(sys.argv) > 3 and sys.argv[2] == "--exact":
    exact = sys.argv[3]
anchor_text = "Open rooms" if exact is not None else (sys.argv[2] if len(sys.argv) > 2 else "Open rooms")

try:
    xml = open(path, encoding="utf-8").read()
except Exception:
    sys.exit(0)

nodes = re.findall(r"<node[^>]*>", xml)


def bounds(node):
    m = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    return tuple(int(x) for x in m.groups()) if m else None


def text(node):
    m = re.search(r'text="([^"]*)"', node)
    return m.group(1) if m else ""


if exact is not None:
    for node in nodes:
        if text(node) == exact:
            b = bounds(node)
            if b:
                print((b[0] + b[2]) // 2, (b[1] + b[3]) // 2)
                sys.exit(0)
    sys.exit(0)

anchor = None
for node in nodes:
    if text(node) == anchor_text:
        anchor = bounds(node)
        break
if not anchor:
    sys.exit(0)

for node in nodes:
    b = bounds(node)
    if not b or b[1] <= anchor[1]:
        continue
    if 'clickable="true"' in node:
        print((b[0] + b[2]) // 2, (b[1] + b[3]) // 2)
        break

#!/usr/bin/env python3
"""Find the tap target for one row of a list, by the row's label and the row's own action.

Usage: rowtap.py DUMP.xml LABEL[,LABEL...] [ACTION[,ACTION...]]

Prints "x y text" and exits 0 when it finds a target, exits 1 when it does not.

Why this exists: the permission rows in the CORTEX page carry a label ("Camera"), a state
("off"/"on") and an action of their own. Tapping the label alone is a guess about which element
the page wired the action to, and run 48013268947 showed what a guess looks like: it tapped the
launcher's Camera icon underneath the app. This picks the action element that sits on the same row
as the label, so the tap lands on the control the row actually offers.
"""
import re
import sys

try:
    xml = open(sys.argv[1], encoding="utf-8", errors="replace").read()
except OSError:
    sys.exit(1)

labels = [s.strip().lower() for s in sys.argv[2].split(",") if s.strip()] if len(sys.argv) > 2 else []
actions = [s.strip().lower() for s in sys.argv[3].split(",") if s.strip()] if len(sys.argv) > 3 else []


def attr(node, name):
    m = re.search(name + r'="([^"]*)"', node)
    return m.group(1) if m else ""


nodes = []
for node in re.findall(r"<node[^>]*>", xml):
    b = re.search(r'bounds="\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]"', node)
    if not b:
        continue
    x1, y1, x2, y2 = map(int, b.groups())
    if x2 - x1 < 2 or y2 - y1 < 2:
        continue
    nodes.append(
        {
            "text": attr(node, "text"),
            "desc": attr(node, "content-desc"),
            "class": attr(node, "class"),
            "clickable": attr(node, "clickable") == "true",
            "cx": (x1 + x2) // 2,
            "cy": (y1 + y2) // 2,
            "x1": x1,
            "y1": y1,
            "x2": x2,
            "y2": y2,
        }
    )


def hay(n):
    return (n["text"] + " " + n["desc"]).lower().strip()


label_nodes = [n for n in nodes if hay(n) and any(s in hay(n) for s in labels)]
if not label_nodes:
    sys.exit(1)

for lab in label_nodes:
    row = [n for n in nodes if n is not lab and abs(n["cy"] - lab["cy"]) <= 80]
    if actions:
        hits = [n for n in row if hay(n) and any(s in hay(n) for s in actions)]
    else:
        hits = []
    if not hits:
        hits = [n for n in row if n["clickable"]]
    if not hits:
        continue
    # the action sits to the right of the label when the row is laid out left to right
    right = [n for n in hits if n["cx"] >= lab["cx"]]
    pick = (right or hits)[0]
    text = pick["text"] or pick["desc"] or pick["class"]
    print(f'{pick["cx"]} {pick["cy"]} {text} (row "{lab["text"] or lab["desc"]}")')
    sys.exit(0)

sys.exit(1)

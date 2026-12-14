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
ap.add_argument("--index", type=int, default=None,
                help="which match to use when several carry the text; without it, several is a refusal")
ap.add_argument("--any", action="store_true",
                help="presence check: exit 0 when at least one node carries the text, 1 when none does. "
                     "Several nodes is not the same as none - a page can repeat a label and the caller only "
                     "asked whether it is there")
ap.add_argument("--min-side", type=int, default=0,
                help="only count a node whose box is at least this many pixels on each side; a control that "
                     "is peeking in at the bottom edge has area and still cannot be pressed reliably")
ap.add_argument("--max-bottom", type=int, default=0,
                help="only count a node whose bottom edge is at or above this y; 0 means no limit")
ap.add_argument("--area-index", type=int, default=None,
                help="like --index, but counting only nodes with area on the screen, so a zero-sized "
                     "duplicate cannot be the one tapped")
ap.add_argument("--case", action="store_true",
                help="match case exactly; the default folds case, because the page renders these labels in "
                     "uppercase and the accessibility text follows what is rendered")
a = ap.parse_args()

try:
    root = ET.parse(a.dump).getroot()
except Exception as err:  # a dump that cannot be read is not an absence
    print(f"COULD-NOT-RUN: {a.dump} could not be parsed: {err}")
    sys.exit(3)

def fold(v):
    return v if a.case else v.casefold()

want = fold(a.text)
hits = []
for node in root.iter("node"):
    text = (node.get("text") or "").strip()
    label = (node.get("content-desc") or "").strip()
    for value in (text, label):
        if not value:
            continue
        if (a.prefix and fold(value).startswith(want)) or (not a.prefix and fold(value) == want):
            hits.append(node)
            break

if a.absent:
    if not hits:
        print(f"absent: no node carries '{a.text}'")
        sys.exit(0)
    print(f"present: {len(hits)} node(s) carry '{(hits[0].get('text') or hits[0].get('content-desc') or '').strip()}'")
    sys.exit(1)

if not hits:
    print(f"not found: no node carries '{a.text}'")
    sys.exit(1)

if len(hits) > 1 and a.index is None and a.area_index is None and not a.any:
    # Several nodes carry these words. Picking one would be a guess dressed as a measurement, so say how
    # many and let the caller choose with --index or --area-index.
    print(f"ambiguous: {len(hits)} nodes carry '{a.text}' and no --index was given")
    for i, node in enumerate(hits[:8]):
        print(f"  #{i} {node.get('bounds')} '{(node.get('text') or node.get('content-desc') or '').strip()[:60]}'")
    sys.exit(3)

def box(node):
    n = [int(v) for v in re.findall(r"-?\d+", node.get("bounds") or "")]
    return n if len(n) == 4 else [0, 0, 0, 0]

def area(node):
    n = box(node)
    return max(0, n[2] - n[0]) * max(0, n[3] - n[1])

def usable(node):
    """Present is not the same as pressable: a control can be in the hierarchy with area and still sit half
    off the bottom of the screen, where a tap at its centre lands on the navigation bar."""
    n = box(node)
    if area(node) == 0:
        return False
    if a.min_side and (n[2] - n[0] < a.min_side or n[3] - n[1] < a.min_side):
        return False
    if a.max_bottom and n[3] > a.max_bottom:
        return False
    return True

if a.any:
    witharea = [n for n in hits if usable(n)]
    print(f"present: {len(hits)} node(s) carry '{a.text}', {len(witharea)} pressable")
    sys.exit(0 if hits else 1)

if a.area_index is not None:
    witharea = [n for n in hits if usable(n)]
    if a.area_index >= len(witharea):
        print(f"COULD-NOT-RUN: {len(witharea)} pressable node(s) carry '{a.text}', "
              f"--area-index {a.area_index} asks for more")
        sys.exit(3)
    hit = witharea[a.area_index]
else:
    hit = hits[a.index] if a.index is not None else hits[0]

nums = [int(n) for n in re.findall(r"-?\d+", hit.get("bounds") or "")]
if len(nums) != 4:
    print(f"COULD-NOT-RUN: the node for '{a.text}' has no usable bounds: {hit.get('bounds')}")
    sys.exit(3)
x = (nums[0] + nums[2]) // 2
y = (nums[1] + nums[3]) // 2
label = (hit.get("text") or hit.get("content-desc") or "").strip()
extra = f" (1 of {len(hits)} carrying these words)" if len(hits) > 1 else ""
print(f"found '{label}' at {x},{y}{extra}")
if a.tap and not usable(hit):
    # A node with no area is a duplicate the page keeps off-screen; tapping its centre taps the page behind it.
    print(f"COULD-NOT-RUN: the node for '{a.text}' at {hit.get('bounds')} is not pressable "
          f"(min-side {a.min_side}, max-bottom {a.max_bottom or 'none'}), so a tap there would land elsewhere")
    sys.exit(3)
if a.tap:
    subprocess.run(["adb", "shell", "input", "tap", str(x), str(y)], check=False)
    print(f"tapped {x},{y}")
sys.exit(0)

#!/usr/bin/env python3
"""Read the four bottom tabs out of a UI dump: their own bounds, the centre to tap, and the gap
between the bar's bottom edge and the bottom of the screen.

A tap is taken from the tab's own bounds in the tree it is about to press, never from a coordinate
written down earlier: a layout change must not leave a stale tap behind, and the gap under the bar
is the number the gesture-inset fix has to be judged on. Prints one line per tab:

    <name> <cx> <cy> <left> <top> <right> <bottom> <gap>

or `<name> MISS` when the tab is not in the tree, so a missing tab reads as missing rather than as
a zero somewhere.
"""
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
import sys
import xml.etree.ElementTree as ET

TABS = [("Code", "الكود"), ("Class", "الفصل"), ("Chat", "الشات"), ("Explain", "اشرح")]


def screen_height(root):
    """The screen height, from the dump's own bounds rather than a constant. The <hierarchy>
    element carries no bounds, so this is the lowest bottom edge any node reports, which is the
    root frame."""
    height = 0
    for n in root.iter("node"):
        box = bounds(n)
        if box:
            height = max(height, box[3])
    return height


def bounds(node):
    b = node.get("bounds") or ""
    try:
        l, t = b.split("][")[0].strip("[").split(",")
        r, bo = b.split("][")[1].strip("]").split(",")
        return int(l), int(t), int(r), int(bo)
    except Exception:
        return None


def find(root, names, height):
    """The bottom-most match, so a word that also appears in the page body cannot win."""
    best = None
    for n in root.iter("node"):
        text = (n.get("text") or "").strip()
        if text not in names:
            continue
        box = bounds(n)
        if not box:
            continue
        # The tab bar is the last row: anything above the bottom eighth is page content.
        if box[1] < height - max(300, height // 8):
            continue
        if best is None or box[1] > best[1]:
            best = box
    return best


def main():
    try:
        root = ET.parse(sys.argv[1]).getroot()
    except Exception as exc:  # an unreadable dump must say so, not print nothing
        for en, _ in TABS:
            print(f"{en} MISS")
        print(f"# unreadable dump: {exc}", file=sys.stderr)
        return
    height = screen_height(root)
    for en, ar in TABS:
        box = find(root, (en, ar), height)
        if not box:
            print(f"{en} MISS")
            continue
        l, t, r, b = box
        print(f"{en} {(l + r) // 2} {(t + b) // 2} {l} {t} {r} {b} {height - b}")


if __name__ == "__main__":
    main()

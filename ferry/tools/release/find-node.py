#!/usr/bin/env python3
"""The centre of the first on-screen node whose text or description contains a string.

    python3 ferry/tools/release/find-node.py ev/ui.xml "use this folder"   ->  "540 812"

Used by the gate to press the system file picker's own buttons: WebView content is not in the
accessibility tree, but the picker is a normal app and is. Prints nothing and exits 1 when the
string is not on screen, so the caller can retry rather than tap blind.
"""
import re
import sys


def main():
    if len(sys.argv) < 3:
        print("usage: find-node.py <ui.xml> <text>", file=sys.stderr)
        return 2
    path, want = sys.argv[1], sys.argv[2].lower()
    try:
        with open(path, encoding="utf-8", errors="replace") as handle:
            xml = handle.read()
    except OSError:
        return 1
    # The smallest match wins. A folder row in the system picker is a container whose label lives on
    # a child node, and both contain the same word; taking the first in document order took the
    # container, whose centre is the gap between two folders, so the tap landed on nothing and the
    # screen did not change. The smallest node with the label is the label itself, which is inside
    # the row that has to be pressed.
    best = None
    for match in re.finditer(r"<node[^>]*>", xml):
        tag = match.group(0)
        text = re.search(r'text="([^"]*)"', tag)
        desc = re.search(r'content-desc="([^"]*)"', tag)
        label = ((text.group(1) if text else "") + " " + (desc.group(1) if desc else "")).strip().lower()
        if want not in label:
            continue
        bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
        if not bounds:
            continue
        x1, y1, x2, y2 = map(int, bounds.groups())
        if x2 <= x1 or y2 <= y1:
            continue
        area = (x2 - x1) * (y2 - y1)
        if best is None or area < best[0]:
            best = (area, (x1 + x2) // 2, (y1 + y2) // 2)
    if best is None:
        return 1
    print(best[1], best[2])
    return 0


if __name__ == "__main__":
    sys.exit(main())

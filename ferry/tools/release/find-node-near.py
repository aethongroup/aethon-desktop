#!/usr/bin/env python3
"""The centre of the node matching <target> that sits nearest, vertically, to <anchor>.

    python3 ferry/tools/release/find-node-near.py ev/ui-shade.xml "ferry" "expand"   ->  "632 633"

API 33 opens the notification shade on the quick-settings tiles, so more than one notification is
on screen and each has its own expand chevron. find-node.py returns the first match, which is
whichever notification happens to be highest - in that run it was the system's, so the chevron of
a system notification was pressed, FERRY's stayed collapsed, and the stop action was reported
missing when it had simply never been revealed. This returns the chevron that belongs to the
notification named by the anchor: the one closest to it on screen.

Prints nothing and exits 1 when either string is not on screen.
"""
import re
import sys


def nodes(xml):
    out = []
    for match in re.finditer(r"<node[^>]*>", xml):
        tag = match.group(0)
        text = re.search(r'text="([^"]*)"', tag)
        desc = re.search(r'content-desc="([^"]*)"', tag)
        label = ((text.group(1) if text else "") + " " + (desc.group(1) if desc else "")).strip().lower()
        bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
        if not label or not bounds:
            continue
        x1, y1, x2, y2 = map(int, bounds.groups())
        if x2 <= x1 or y2 <= y1:
            continue
        area = (x2 - x1) * (y2 - y1)
        out.append((label, (x1 + x2) // 2, (y1 + y2) // 2, area))
    return out


def main():
    if len(sys.argv) < 4:
        print("usage: find-node-near.py <ui.xml> <anchor> <target>", file=sys.stderr)
        return 2
    path, anchor, target = sys.argv[1], sys.argv[2].lower(), sys.argv[3].lower()
    try:
        with open(path, encoding="utf-8", errors="replace") as handle:
            xml = handle.read()
    except OSError:
        return 1
    found = nodes(xml)
    hits = [n for n in found if anchor in n[0]]
    if not hits:
        return 1
    # the smallest node carrying the anchor is its label, not the card around it
    ax, ay = min(hits, key=lambda n: n[3])[1], min(hits, key=lambda n: n[3])[2]
    near = [n for n in found if target in n[0]]
    if not near:
        return 1
    best = min(near, key=lambda n: abs(n[2] - ay))
    print(best[1], best[2])
    return 0


if __name__ == "__main__":
    sys.exit(main())

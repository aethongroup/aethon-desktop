#!/usr/bin/env python3
"""Find a control on the panel by its own label and print the centre of its bounds.

The panel is native Android, so uiautomator can see it - unlike the WebView, whose tree this app
deliberately leaves empty. A tap is computed from the element's own rect, never from a percentage of
the screen: a percentage tap is what put a previous gate's text into the launcher's search box.
"""
import re
import sys
import xml.etree.ElementTree as ET


def main():
    if len(sys.argv) < 3:
        print("usage: panel-tap.py <dump.xml> <label>", file=sys.stderr)
        return 2
    path, label = sys.argv[1], sys.argv[2]
    want = label.strip().lower()
    try:
        tree = ET.parse(path)
    except Exception as e:
        print("FAIL: the UI dump could not be parsed (%s), so no control was found" % e, file=sys.stderr)
        return 3
    best = None
    for node in tree.iter("node"):
        text = (node.get("text") or "").strip().lower()
        desc = (node.get("content-desc") or "").strip().lower()
        if text == want or desc == want:
            best = node
            break
        if best is None and (want in text or want in desc):
            best = node
    if best is None:
        print("FAIL: no control on the panel says %r, so the step that needs it cannot run" % label,
              file=sys.stderr)
        return 4
    bounds = best.get("bounds") or ""
    m = re.match(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]", bounds)
    if not m:
        print("FAIL: the control %r has no usable bounds (%r)" % (label, bounds), file=sys.stderr)
        return 5
    x1, y1, x2, y2 = (int(v) for v in m.groups())
    if x2 <= x1 or y2 <= y1:
        print("FAIL: the control %r has an empty rect %s" % (label, bounds), file=sys.stderr)
        return 6
    print("%d %d" % ((x1 + x2) // 2, (y1 + y2) // 2))
    return 0


if __name__ == "__main__":
    sys.exit(main())

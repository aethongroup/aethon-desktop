#!/usr/bin/env python3
"""Print the centre of the Nth editable box on screen, so a harness taps a field and not a coordinate.

    python3 tools/android/edit-field.py ui.xml 1      -> "360 737", or nothing and exit 3

Why this exists: the room's entry screen names its PIN box only by a placeholder ("ادخل بسمك والـ PIN"),
so a text search for the field finds the sentence, not the box, and a fixed coordinate is a tap that
survives only until the layout moves. uiautomator exposes the page's <input> elements as EditText nodes,
which is a fact about the screen rather than about a version of the page.

Exit 3 when there is no such box: COULD-NOT-RUN, never a verdict about the app.
"""
import json
import sys
import xml.etree.ElementTree as ET


def boxes(xml):
    try:
        root = ET.fromstring(xml)
    except Exception:
        return None
    out = []
    for n in root.iter("node"):
        cls = n.get("class") or ""
        if "EditText" in cls or (n.get("focusable") == "true" and n.get("clickable") == "true" and n.get("text")):
            b = n.get("bounds") or ""
            if b.startswith("[") and "][" in b:
                try:
                    a, c = b[1:-1].split("][")
                    x1, y1 = [int(v) for v in a.split(",")]
                    x2, y2 = [int(v) for v in c.split(",")]
                except ValueError:
                    continue
                out.append((((x1 + x2) // 2, (y1 + y2) // 2), n.get("text") or "", n.get("focused") == "true"))
    # THE ORDER A PERSON SEES, NOT THE ORDER THE TREE HAPPENS TO CARRY. The entry screen's two boxes were
    # taken in dump order, and on 2026-12-26 the PIN was typed into the box above it: the tree listed them in
    # an order the screen does not show. Top to bottom, and at the same height the right-hand box first, is
    # the same rule the page's own reading direction follows.
    out.sort(key=lambda b: (b[0][1], -b[0][0]))
    return out


def main():
    if sys.argv[1] == "--read":
        # python3 edit-field.py --read ui.xml      -> one JSON row per box: {"i":1,"t":"...","f":true}
        if len(sys.argv) < 3:
            print("usage: edit-field.py --read ui.xml", file=sys.stderr)
            return 2
        try:
            xml = open(sys.argv[2], encoding="utf-8", errors="replace").read()
        except OSError:
            print("edit-field: no dump to read", file=sys.stderr)
            return 3
        found = boxes(xml)
        if found is None:
            print("edit-field: the dump is not XML", file=sys.stderr)
            return 3
        rows = [{"i": i + 1, "t": t, "f": f} for i, (_, t, f) in enumerate(found)]
        print(json.dumps(rows, ensure_ascii=False))
        return 0

    if len(sys.argv) < 3:
        print("usage: edit-field.py ui.xml N", file=sys.stderr)
        return 2
    try:
        xml = open(sys.argv[1], encoding="utf-8", errors="replace").read()
    except OSError:
        print("edit-field: no dump to read", file=sys.stderr)
        return 3
    found = boxes(xml)
    if found is None:
        print("edit-field: the dump is not XML", file=sys.stderr)
        return 3
    want = int(sys.argv[2])
    if len(found) < want:
        print("edit-field: the dump has %d editable box(es), %d was asked for" % (len(found), want), file=sys.stderr)
        return 3
    print("%d %d" % found[want - 1][0])
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Read a uiautomator dump and say where a control is, by its label, instead of guessing a fraction.

Why: the device pass tapped fractions of the display. On 24 December that put "36" into the field the
screen labels "PIN, 4 to 8 digits" and left the name field holding "AethonPass", so the app answered
"The PIN must be 4 to 8 digits" and never moved - and blind taps are why earlier passes measured a
screen they were not looking at. A dump names the fields and the control; a fraction does not.

Usage:
  ui-node.py DUMP --list                     every node worth seeing, in tree order
  ui-node.py DUMP --edit N                   centre of the Nth editable field (1-based, top to bottom)
  ui-node.py DUMP --button 'enter the room'  centre of the first clickable node whose label matches
Prints "<cx> <cy>\t<label>" and exits 0, prints nothing and exits 1 when there is no match,
or prints "COULD-NOT-RUN: ..." and exits 3 when the dump cannot be read.
"""
import re
import sys
import xml.etree.ElementTree as ET


def bounds(node):
    b = node.get("bounds") or ""
    m = re.match(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]", b)
    if not m:
        return None
    x1, y1, x2, y2 = (int(v) for v in m.groups())
    if x2 <= x1 or y2 <= y1:
        return None
    return ((x1 + x2) // 2, (y1 + y2) // 2, x2 - x1, y2 - y1)


def label(node):
    for k in ("text", "content-desc", "hint", "resource-id"):
        v = (node.get(k) or "").strip()
        if v:
            return v
    return ""


def walk(root):
    # Document order is layout order in a uiautomator dump, so top to bottom is the order here.
    for n in root.iter("node"):
        yield n


def main():
    if len(sys.argv) < 3:
        print("COULD-NOT-RUN: usage: ui-node.py DUMP --list|--edit N|--button REGEX")
        return 3
    path, mode, arg = sys.argv[1], sys.argv[2], (sys.argv[3] if len(sys.argv) > 3 else "")
    try:
        root = ET.parse(path).getroot()
    except Exception as e:
        print("COULD-NOT-RUN: the dump could not be parsed: %s" % e)
        return 3

    if mode == "--list":
        for n in walk(root):
            b = bounds(n)
            if not b:
                continue
            cls = (n.get("class") or "").split(".")[-1]
            flags = "".join(
                c for c, k in (("c", "clickable"), ("e", "enabled"), ("f", "focused")) if n.get(k) == "true"
            )
            print("%4d %4d %-14s %-4s %s" % (b[0], b[1], cls[:14], flags, label(n)[:70]))
        return 0

    if mode == "--edit":
        try:
            want = int(arg)
        except ValueError:
            print("COULD-NOT-RUN: --edit needs a field number, got %r" % arg)
            return 3
        fields = [n for n in walk(root) if (n.get("class") or "").lower().endswith("edittext")]
        if len(fields) < want:
            return 1
        b = bounds(fields[want - 1])
        if not b:
            return 1
        print("%d %d\t%s" % (b[0], b[1], label(fields[want - 1])))
        return 0

    if mode == "--reconcile":
        # Two accounts of one screen. The dump can be incomplete - on 24 December it listed one editable
        # field on a screen whose frame shows a second one labelled "PIN, 4 to 8 digits" - so when the
        # frame names a field the dump does not expose, the pair disagrees and the caller must stop
        # rather than improvise a different flow.
        ocr = arg
        n = sum(1 for x in walk(root) if (x.get("class") or "").lower().endswith("edittext"))
        try:
            lines = open(ocr, encoding="utf-8", errors="replace").read()
        except OSError as e:
            print("COULD-NOT-RUN: the frame's text could not be read: %s" % e)
            return 3
        hint = re.search(r"pin|[0-9] to [0-9] digits|\u0627\u0644\u0631\u0642\u0645 \u0627\u0644\u0633\u0631\u064a", lines, re.I)
        if hint and n < 2:
            print("the frame reads '%s' and the dump exposes %d editable field(s)" % (hint.group(0), n))
            return 1
        print("the dump exposes %d editable field(s) and the frame names %s" % (n, "a field" if hint else "none"))
        return 0

    if mode == "--count":
        n = sum(1 for x in walk(root) if (x.get("class") or "").lower().endswith("edittext"))
        print(n)
        return 0

    if mode == "--button":
        try:
            rx = re.compile(arg, re.I)
        except re.error as e:
            print("COULD-NOT-RUN: bad pattern %r: %s" % (arg, e))
            return 3
        for n in walk(root):
            if n.get("clickable") != "true":
                continue
            lab = label(n)
            if not lab or not rx.search(lab):
                continue
            b = bounds(n)
            if not b:
                continue
            print("%d %d\t%s" % (b[0], b[1], lab))
            return 0
        return 1

    print("COULD-NOT-RUN: unknown mode %r" % mode)
    return 3


if __name__ == "__main__":
    sys.exit(main())

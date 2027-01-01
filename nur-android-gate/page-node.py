#!/usr/bin/env python3
"""What is on the glass, read from the page's own accessibility dump.

The dump is the only instrument that sees the page's text on the emulator: run 53178663464's home dump
carries 28 labelled nodes, including the header's Settings button ("الإعدادات", bounds [65,107][186,228]).
These four readings are what the Settings walk needs - find a control by its label, list the direction
numbers in the Settings row, aim at one of them, and fingerprint a home so eleven homes can be told apart.

usage:
  page-node.py find   <dump.xml> <label> [<label> ...]   -> "x y" of the first node with that text or desc
  page-node.py numbers <dump.xml>                       -> the bare-number buttons, one integer per line
  page-node.py tap    <dump.xml> <number>               -> "x y" of the direction button with that number
  page-node.py hash   <dump.xml>                        -> "<sha256 12> <labelled node count>"
exit 0 when the reading exists, 1 when it does not.
"""

import hashlib
import re
import sys
import xml.etree.ElementTree as ET

BOX = re.compile(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]")
DIGITS = {"\u0660": 0, "\u0661": 1, "\u0662": 2, "\u0663": 3, "\u0664": 4,
          "\u0665": 5, "\u0666": 6, "\u0667": 7, "\u0668": 8, "\u0669": 9}
NUMBER = re.compile(r"^[\u0660-\u06690-9]{1,2}$")


def nodes(dump):
    try:
        root = ET.parse(dump).getroot()
    except Exception:
        return []
    out = []
    for n in root.iter("node"):
        m = BOX.match(n.get("bounds") or "")
        if not m:
            continue
        x1, y1, x2, y2 = (int(v) for v in m.groups())
        out.append({
            "text": (n.get("text") or "").strip(),
            "desc": (n.get("content-desc") or "").strip(),
            "class": n.get("class") or "",
            "x": (x1 + x2) // 2,
            "y": (y1 + y2) // 2,
            "w": x2 - x1,
            "h": y2 - y1,
        })
    return out


def as_int(text):
    digits = "".join(str(DIGITS.get(c, c)) for c in text)
    return int(digits)


def direction_numbers(ns):
    out = []
    for n in ns:
        if "Button" not in n["class"]:
            continue
        if not NUMBER.match(n["text"]):
            continue
        if n["w"] <= 0 or n["h"] <= 0:
            continue
        try:
            v = as_int(n["text"])
        except ValueError:
            continue
        if 1 <= v <= 20 and v not in out:
            out.append(v)
    return sorted(out)


def main(argv):
    if len(argv) < 3:
        print(__doc__.split("usage:", 1)[1].split("exit", 1)[0].strip(), file=sys.stderr)
        return 2
    cmd, dump = argv[1], argv[2]
    ns = nodes(dump)

    if cmd == "find":
        labels = [a.strip().lower() for a in argv[3:]]
        for n in ns:
            for v in (n["text"], n["desc"]):
                if v and v.strip().lower() in labels:
                    print(n["x"], n["y"])
                    return 0
        return 1

    if cmd == "numbers":
        got = direction_numbers(ns)
        if not got:
            return 1
        print("\n".join(str(v) for v in got))
        return 0

    if cmd == "tap":
        want = as_int(argv[3]) if len(argv) > 3 else None
        for n in ns:
            if "Button" not in n["class"] or not NUMBER.match(n["text"]):
                continue
            try:
                if as_int(n["text"]) == want:
                    print(n["x"], n["y"])
                    return 0
            except ValueError:
                continue
        return 1

    if cmd == "hash":
        seen = sorted({v for n in ns for v in (n["text"], n["desc"]) if v})
        if not seen:
            return 1
        digest = hashlib.sha256("\n".join(seen).encode("utf-8")).hexdigest()[:12]
        print(digest, len(seen))
        return 0

    print("unknown reading: %s" % cmd, file=sys.stderr)
    return 2


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))

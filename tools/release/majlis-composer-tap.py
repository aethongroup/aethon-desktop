#!/usr/bin/env python3
"""Where to tap to type a message, and where to tap to send it, read out of a uiautomator dump.

WHY THIS EXISTS AS A FILE. The beat looked for the composer three times and found nothing, and the
reason was a bug in the lookup rather than in the screen: bounds are written "[42,1645][897,1760]",
and stripping the brackets and splitting on commas glues the two pairs together -
"42,1645897,1760" - so the four numbers become three and the index raises. Three runs of
IndexError, three runs of "<none>", and each one looked like a dump that held no composer.

The composer is the EditText at the bottom of the screen; the send button is the node beside it in
the same row, on the end side (right in a left-to-right layout, left in a right-to-left one). Both
are found by their position in the row, not by a content description the view may not carry.

Usage:
  majlis-composer-tap.py <dump.xml>        -> "inputX inputY sendX sendY" on one line, or nothing
  majlis-composer-tap.py --selftest
"""
import re
import sys
import xml.etree.ElementTree as ET

BOX = re.compile(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]")


def box(node):
    m = BOX.search(node.get("bounds") or "")
    if not m:
        return None
    return tuple(int(v) for v in m.groups())


def centre(b):
    return ((b[0] + b[2]) // 2, (b[1] + b[3]) // 2)


def find(path):
    root = ET.parse(path).getroot()
    nodes = [n for n in root.iter() if n.get("bounds")]
    boxes = [(n, box(n)) for n in nodes]
    boxes = [(n, b) for (n, b) in boxes if b]
    if not boxes:
        return None
    # the composer: the EditText nearest the bottom
    edits = [(n, b) for (n, b) in boxes if "EditText" in (n.get("class") or "")]
    if edits:
        composer = max(edits, key=lambda nb: nb[1][1])
    else:
        # a screen that draws its own input has no EditText node; take the lowest node that carries text
        texts = [(n, b) for (n, b) in boxes if (n.get("text") or "").strip()]
        if not texts:
            return None
        composer = max(texts, key=lambda nb: nb[1][1])
    cb = composer[1]
    # the send button: the node in the composer's row that starts after the composer ends
    row = [(n, b) for (n, b) in boxes
           if b is not composer[1] and abs(b[1] - cb[1]) < 200 and b[0] >= cb[2] - 4]
    if not row:
        row = [(n, b) for (n, b) in boxes
               if b is not composer[1] and abs(b[1] - cb[1]) < 200 and b[2] <= cb[0] + 4]
    if not row:
        return None
    send = min(row, key=lambda nb: nb[1][0])[1]
    return centre(cb), centre(send)


def selftest():
    import os
    import tempfile
    ok = lambda c, m: (sys.exit("FAIL: " + m) if not c else print("ok: " + m))
    dump = """<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0"><node index="0" text="" class="android.widget.FrameLayout" bounds="[0,0][1080,1920]">
<node index="0" text="No messages yet. Start it." class="android.widget.TextView" bounds="[42,660][1038,887]" />
<node index="1" text="" class="android.widget.LinearLayout" bounds="[0,1617][1080,1794]">
<node index="0" text="Write a message…" class="android.widget.EditText" bounds="[42,1645][897,1760]" />
<node index="1" text="" class="android.view.View" bounds="[918,1643][1038,1763]" />
</node></node></hierarchy>"""
    f = tempfile.NamedTemporaryFile("w", suffix=".xml", delete=False, encoding="utf-8")
    f.write(dump); f.close()
    got = find(f.name)
    ok(got is not None, "the composer and the send button are both found in a real room dump")
    ok(got[0] == (469, 1702), "the composer's centre is the middle of its own box, from the four numbers read as four")
    ok(got[1] == (978, 1703), "the send button is the node beside the composer on the end side")
    os.unlink(f.name)
    empty = tempfile.NamedTemporaryFile("w", suffix=".xml", delete=False)
    empty.write("<hierarchy rotation='0'><node bounds='[0,0][10,10]'/></hierarchy>"); empty.close()
    ok(find(empty.name) is None, "a screen with no composer answers nothing rather than a wrong point")
    os.unlink(empty.name)
    print("self-test passed: bounds are read as four numbers, the composer is the lowest EditText, and the send button is the node beside it")


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        selftest()
    else:
        r = find(sys.argv[1] if len(sys.argv) > 1 else "/tmp/room1.xml")
        if r:
            print(r[0][0], r[0][1], r[1][0], r[1][1])

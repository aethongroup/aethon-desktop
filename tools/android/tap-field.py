#!/usr/bin/env python3
"""Tap the nth text field on screen, by its own bounds.

    python3 tools/android/tap-field.py [--index 0 | --desc field:name] [--timeout 20] [--dump]

--desc finds the field by its own content description, which is better than counting when the screen says
which field is which: the Al-Hayat room's door names its two inputs "field:name" and "field:pin".

A field has no label to tap. tools/android/tap-text.py finds a control by the words on it, and that is the
right way to press a button - but a text input carries a placeholder, and a WebView does not expose a
placeholder as text or as a content description. Run 50541438227 on the Al-Hayat room's door found every
word on the screen (ادخل, نسيت الـ PIN؟, the credit line) and neither placeholder, so the walk stopped one
tap short of the room it was there to photograph.

So this reads the same accessibility tree and taps the nth node whose class is an EditText, at the centre of
its own bounds. Exit 3 when there is no such node: that is COULD-NOT-RUN - the harness could not find its
target - and never a verdict about the app.
"""
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET


def dump():
    subprocess.run(["adb", "shell", "uiautomator", "dump", "/sdcard/ui.xml"],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
    out = subprocess.run(["adb", "shell", "cat", "/sdcard/ui.xml"], capture_output=True, text=True)
    return out.stdout


def fields(xml, desc=None):
    try:
        root = ET.fromstring(xml)
    except Exception:
        return None
    nodes = [n for n in root.iter("node") if "EditText" in (n.get("class") or "")]
    if desc:
        named = [n for n in nodes if desc in (n.get("content-desc") or "")]
        return named
    return nodes


def main():
    args = sys.argv[1:]
    idx = 0
    if "--index" in args:
        idx = int(args[args.index("--index") + 1])
    desc = None
    if "--desc" in args:
        desc = args[args.index("--desc") + 1]
    timeout = 20
    if "--timeout" in args:
        timeout = int(args[args.index("--timeout") + 1])
    deadline = time.time() + timeout
    while True:
        nodes = fields(dump(), desc)
        if nodes is None:
            print("COULD-NOT-RUN: the accessibility dump could not be parsed, so no field was tapped")
            return 3
        if desc:
            if nodes:
                idx = 0
            else:
                if time.time() >= deadline:
                    print("COULD-NOT-RUN: no text field carries the description %r after %ds" % (desc, timeout))
                    return 3
                time.sleep(1)
                continue
        if len(nodes) > idx:
            b = nodes[idx].get("bounds") or ""
            m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", b)
            if not m:
                print("COULD-NOT-RUN: text field %d carries bounds %r" % (idx + 1, b))
                return 3
            x = (int(m.group(1)) + int(m.group(3))) // 2
            y = (int(m.group(2)) + int(m.group(4))) // 2
            subprocess.run(["adb", "shell", "input", "tap", str(x), str(y)],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
            if "--dump" in args:
                print("tapped field %d at %d,%d" % (idx + 1, x, y))
            return 0
        if time.time() >= deadline:
            print("COULD-NOT-RUN: the screen carries %d text field(s) after %ds and the walk wanted number %d"
                  % (len(nodes), timeout, idx + 1))
            return 3
        time.sleep(1)


if __name__ == "__main__":
    sys.exit(main())

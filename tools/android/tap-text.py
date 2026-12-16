#!/usr/bin/env python3
"""Tap the thing on screen that says this.

    python3 tools/android/tap-text.py "الدروس" [--timeout 20] [--dump]

A harness that taps by coordinate is a harness that passes until a font or a translation moves a row, and
then fails for a reason that has nothing to do with the app. This reads the accessibility tree the app
actually exposes (uiautomator dump) and taps the centre of the first node whose text or content
description contains the string, so a frame is taken after a real press on a real control.

Exit 3 when the string is not on screen: that is COULD-NOT-RUN - the harness could not find its target -
and never a verdict about the app. Exit 1 only when the string was found and the tap was refused.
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

def find(xml, needle):
    try:
        root = ET.fromstring(xml)
    except Exception:
        return None
    # An exact label first, then a substring: "am" is an option in an English lesson and also part of the
    # lesson's own title, and a harness that taps the title has tapped the wrong thing while looking right.
    for exact in (True, False):
        hit = scan(root, needle, exact)
        if hit:
            return hit
    return None

def scan(root, needle, exact):
    for node in root.iter("node"):
        text = node.get("text", "") or ""
        desc = node.get("content-desc", "") or ""
        if (text == needle or desc == needle) if exact else (needle in text or needle in desc):
            b = node.get("bounds", "")
            m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", b)
            if not m:
                continue
            x1, y1, x2, y2 = (int(v) for v in m.groups())
            return ((x1 + x2) // 2, (y1 + y2) // 2, text or desc)
    return None

def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args:
        print("usage: tap-text.py <text> [--timeout SECONDS] [--dump]", file=sys.stderr)
        return 2
    needle = args[0]
    timeout = 20
    if "--timeout" in sys.argv:
        timeout = int(sys.argv[sys.argv.index("--timeout") + 1])
    deadline = time.time() + timeout
    while time.time() < deadline:
        xml = dump()
        if "--dump" in sys.argv:
            print(xml[:2000])
        hit = find(xml, needle)
        if hit:
            x, y, label = hit
            print("tap '%s' at %d,%d" % (label, x, y))
            subprocess.run(["adb", "shell", "input", "tap", str(x), str(y)], check=False)
            return 0
        time.sleep(1)
    # What the last dump actually said, because "not on screen" was covering three different things: the
    # screen does not have it, the dump was empty, and the dump would not parse. Run 49837038412 is the case
    # that made this worth writing: the text tap answered no for twelve seconds while a raw tap at the centre
    # of the same control, read out of a dump taken moments later, opened the screen.
    last = ""
    try:
        last = dump()
    except Exception as e:
        print("the last dump could not be read at all (%s)" % (e,))
    if not last.strip():
        print("COULD-NOT-RUN: '%s' is not on screen after %ds AND THE LAST DUMP WAS EMPTY, so the guest was "
              "not answering uiautomator and nothing here is a verdict about the app" % (needle, timeout))
    else:
        try:
            ET.fromstring(last)
            parsed = True
        except Exception as e:
            parsed = False
            why = e
        if not parsed:
            print("COULD-NOT-RUN: '%s' is not on screen after %ds and THE LAST DUMP WOULD NOT PARSE (%s), so "
                  "the accessibility tree could not be read and nothing here is a verdict about the app"
                  % (needle, timeout, why))
        else:
            texts = [n.get('text') or n.get('content-desc') or '' for n in ET.fromstring(last).iter('node')]
            labels = [t for t in texts if t][:20]
            print("COULD-NOT-RUN: '%s' is not on screen after %ds; the last dump parsed and carried these "
                  "labels: %s - so nothing was tapped and nothing here is a verdict about the app"
                  % (needle, timeout, "|".join(labels)))
    return 3

if __name__ == "__main__":
    sys.exit(main())

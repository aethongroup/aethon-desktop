#!/usr/bin/env python3
"""Dismiss any system education panel that is sitting over the app.

On a cold start in immersive mode Android puts up "Viewing full screen / Got
it". That panel holds focus, so a back press answers the panel instead of the
app, which is not the back button being tested. This clears it and says what it
found.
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
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

OVERLAY = ["Got it", "OK", "تمام", "فهمت", "حسنا"]


def adb(*args):
    return subprocess.run(["adb", *args], capture_output=True, text=True).stdout


def nodes():
    adb("shell", "uiautomator", "dump", "/sdcard/overlay.xml")
    xml = adb("shell", "cat", "/sdcard/overlay.xml")
    if "<hierarchy" not in xml:
        return []
    root = ET.fromstring(xml[xml.index("<hierarchy"):])
    out = []
    for node in root.iter("node"):
        text = (node.get("text") or "").strip()
        if text:
            out.append((text, node.get("bounds") or ""))
    return out


def main():
    for _ in range(4):
        on_screen = nodes()
        texts = [t for t, _ in on_screen]
        for text, bounds in on_screen:
            if text in OVERLAY:
                m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", bounds)
                if not m:
                    continue
                x = (int(m.group(1)) + int(m.group(3))) // 2
                y = (int(m.group(2)) + int(m.group(4))) // 2
                print("dismissing the system panel %r at %d,%d" % (text, x, y))
                adb("shell", "input", "tap", str(x), str(y))
                time.sleep(3)
                break
        else:
            print("no system panel on screen: %s" % texts[:6])
            return 0
    print("no system panel left to dismiss")
    return 0


if __name__ == "__main__":
    sys.exit(main())

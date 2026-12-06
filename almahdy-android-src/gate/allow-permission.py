#!/usr/bin/env python3
"""Answer the Android permission dialog the app raises.

The gate's job here is to prove the dialog really appears when the page asks
for the microphone, so this script does not dismiss it blindly: it reads the
current window through uiautomator, prints every button it found, and taps the
allow button. If there is no dialog it says so and exits non-zero, which fails
the gate - a page that never raises the dialog is exactly the bug being fixed.
"""
import re
import subprocess
import sys
import xml.etree.ElementTree as ET

ALLOW = [
    "While using the app",
    "Only this time",
    "Allow",
    "Allow all the time",
    "أثناء استخدام التطبيق",
    "هذه المرة فقط",
    "السماح",
]


def adb(*args):
    return subprocess.run(["adb", *args], capture_output=True, text=True).stdout


def main():
    adb("shell", "uiautomator", "dump", "/sdcard/window.xml")
    xml = adb("shell", "cat", "/sdcard/window.xml")
    if "<hierarchy" not in xml:
        print("FAIL: could not read the window dump")
        print(xml[:500])
        return 1
    root = ET.fromstring(xml[xml.index("<hierarchy"):])
    nodes = []
    for node in root.iter("node"):
        text = (node.get("text") or "").strip()
        if text:
            nodes.append((text, node.get("bounds") or ""))
    print("buttons and labels on screen:")
    for text, bounds in nodes:
        print("   %-40s %s" % (text, bounds))
    for text, bounds in nodes:
        if text in ALLOW:
            m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", bounds)
            if not m:
                continue
            x = (int(m.group(1)) + int(m.group(3))) // 2
            y = (int(m.group(2)) + int(m.group(4))) // 2
            print("tapping %r at %d,%d" % (text, x, y))
            adb("shell", "input", "tap", str(x), str(y))
            return 0
    print("FAIL: no permission dialog on screen (nothing to allow)")
    return 1


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Print what the nth text field on screen carries.

    python3 tools/android/field-text.py [--index 0 | --desc field:name]

The companion of tap-field.py: a walk that types into a field needs to know whether the text arrived, because
a tap and a keystroke are two separate events and the second one can land before the WebView has taken focus.
Run 50543735065 typed a name into the Al-Hayat room's door and the field stayed empty; the door then refused
with "type your full name" and the walk stopped at the door with every other step working.

Reads the same accessibility tree, prints the field's text (empty when the field is empty or missing), and
exits 0 either way: an empty field is an answer, not a failure to measure.
"""
import subprocess
import sys
import xml.etree.ElementTree as ET


def main():
    args = sys.argv[1:]
    idx = int(args[args.index("--index") + 1]) if "--index" in args else 0
    desc = args[args.index("--desc") + 1] if "--desc" in args else None
    subprocess.run(["adb", "shell", "uiautomator", "dump", "/sdcard/ui.xml"],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
    xml = subprocess.run(["adb", "shell", "cat", "/sdcard/ui.xml"], capture_output=True, text=True).stdout
    try:
        root = ET.fromstring(xml)
    except Exception:
        print("")
        return 0
    nodes = [n for n in root.iter("node") if "EditText" in (n.get("class") or "")]
    if desc:
        nodes = [n for n in nodes if desc in (n.get("content-desc") or "")]
    print((nodes[idx].get("text") or "").strip() if len(nodes) > idx else "")
    return 0


if __name__ == "__main__":
    sys.exit(main())

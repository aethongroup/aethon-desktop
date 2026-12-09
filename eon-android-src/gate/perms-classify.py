#!/usr/bin/env python3
"""What the screen is asking for, from a uiautomator dump.

Prints one line: "none", "notif", "forbidden:<word>" or "other:<first words>". The point is to name
the dialog a person is looking at, not to count nodes: a camera dialog and a notification dialog are
both "a permission dialog" to dumpsys, and only the words on screen tell them apart.
"""
import re
import sys
import xml.etree.ElementTree as ET

FORBIDDEN = {
    "camera": ("camera",),
    "microphone": ("microphone", "record audio", "audio recording"),
    "location": ("location", "precise location", "approximate location"),
    "photos": ("photos and videos", "photos", "media"),
    "contacts": ("contacts",),
    "files": ("files and media", "all files"),
    "phone": ("phone", "call logs", "phone calls"),
}

path = sys.argv[1]
try:
    root = ET.parse(path).getroot()
except Exception as e:  # a truncated or empty dump is not evidence of anything
    print("unreadable:%s" % e)
    raise SystemExit(0)

texts = []
for node in root.iter():
    for attr in ("text", "content-desc"):
        v = (node.get(attr) or "").strip()
        if v:
            texts.append(v)
blob = " ".join(texts).lower()

if not texts:
    print("none")
    raise SystemExit(0)

for name, words in FORBIDDEN.items():
    for w in words:
        if w in blob:
            print("forbidden:%s" % name)
            raise SystemExit(0)

if "notification" in blob:
    print("notif")
    raise SystemExit(0)

# A permission controller screen that is not one of the above: name it so the log says what it was.
print("other:%s" % re.sub(r"\s+", " ", " ".join(texts))[:80])

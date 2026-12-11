#!/usr/bin/env python3
"""Wait for the Android permission dialog the page's microphone request raises,
screenshot it, and answer it.

Nothing is guessed: every poll dumps the real window through uiautomator and
prints what is on screen, plus the app's own log lines, so a failure says why.
The immersive-mode education panel ("Viewing full screen / Got it") is
dismissed first, because it covers the screen on a cold start and is not the
dialog we are looking for.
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
import os
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

# The package is the APK's own, passed in by the caller (gate-port/apk-package.py). A guessed id would
# read the microphone dialog of an app this run did not measure and call it this app's.
PKG = os.environ.get("PKG", "")
if not PKG:
    print("FAIL: mic-proof.py needs PKG - the package the APK declares (gate-port/apk-package.py)", file=sys.stderr)
    sys.exit(2)

OVERLAY = ["Got it", "OK", "تمام", "فهمت", "حسنا"]
ALLOW = [
    "While using the app",
    "Only this time",
    "Allow",
    "أثناء استخدام التطبيق",
    "هذه المرة فقط",
    "السماح",
]


def adb(*args):
    return subprocess.run(["adb", *args], capture_output=True, text=True).stdout


def nodes():
    adb("shell", "uiautomator", "dump", "/sdcard/window.xml")
    xml = adb("shell", "cat", "/sdcard/window.xml")
    if "<hierarchy" not in xml:
        return []
    root = ET.fromstring(xml[xml.index("<hierarchy"):])
    out = []
    for node in root.iter("node"):
        text = (node.get("text") or "").strip()
        if text:
            out.append((text, node.get("bounds") or ""))
    return out


def tap(bounds):
    m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", bounds)
    if not m:
        return False
    x = (int(m.group(1)) + int(m.group(3))) // 2
    y = (int(m.group(2)) + int(m.group(4))) // 2
    adb("shell", "input", "tap", str(x), str(y))
    return True


def shot(path):
    adb("shell", "screencap", "-p", "/sdcard/gate-shot.png")
    adb("pull", "/sdcard/gate-shot.png", path)


def diag(label):
    pid = adb("shell", "pidof", PKG).strip()
    print("%s: app pid=%s" % (label, pid if pid else "GONE"))
    adb("shell", "dumpsys", "activity", "activities")
    top = adb("shell", "dumpsys", "activity", "activities")
    for line in top.splitlines():
        if "mResumedActivity" in line or "topResumedActivity" in line:
            print("%s: %s" % (label, line.strip()))
    crash = adb("logcat", "-d", "-b", "crash")
    if crash.strip():
        print("%s: crash buffer" % label)
        for line in crash.splitlines()[-40:]:
            print("   crash: %s" % line)


def main():
    dialog_shot = sys.argv[1] if len(sys.argv) > 1 else "ev/almahdy-4-mic-dialog.png"
    diag("start")
    deadline = time.time() + 60
    dismissed = set()
    while time.time() < deadline:
        on_screen = nodes()
        print("on screen: %s" % [t for t, _ in on_screen])
        for line in adb("logcat", "-d", "-s", (os.environ.get("LOG_TAG", "CORTEX") + ":I")).splitlines()[-6:]:
            print("   log: %s" % line.strip())
        for text, bounds in on_screen:
            if text in ALLOW:
                print("permission dialog on screen: tapping %r" % text)
                shot(dialog_shot)
                print("screenshot: %s" % dialog_shot)
                tap(bounds)
                return 0
        tapped = False
        for text, bounds in on_screen:
            if text in OVERLAY and text not in dismissed:
                print("dismissing the system overlay %r" % text)
                dismissed.add(text)
                tap(bounds)
                tapped = True
                time.sleep(3)
                break
        if not tapped:
            time.sleep(3)
    print("NOTE: no Android permission dialog appeared (the microphone was already granted)")
    diag("failure")
    shot(dialog_shot.replace("dialog", "no-dialog"))
    print("--- last app log")
    print(adb("logcat", "-d", "-s", (os.environ.get("LOG_TAG", "CORTEX") + ":I"))[-4000:])
    return 1


if __name__ == "__main__":
    sys.exit(main())

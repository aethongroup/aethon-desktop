#!/usr/bin/env python3
"""Capture IDENT's own screens from the installed package, on the emulator.

Why this exists: the build gate proves the app opens. It does not prove what the screens look
like, and "it opens" has already been true of a package whose screens were missing. So this
drives the real package - the published APK, installed as a user installs it - taps the app's
own navigation by the text it renders, and captures each screen.

It taps by accessibility text first and falls back to geometry only when the text is not in the
tree, and it says which one it used, because a frame taken at the wrong place is worse than no
frame.

  python3 ident-screen-frames.py <apk> <outdir> [--locale ar-EG]
"""
import os
import re
import subprocess
import sys
import time

PKG = "app.sentrix"


def sh(cmd, check=True, binary=False):
    r = subprocess.run(cmd, shell=True, capture_output=True)
    if check and r.returncode != 0:
        sys.stderr.write("FAIL: %s\n%s\n" % (cmd, r.stderr.decode("utf-8", "replace")[-800:]))
        raise SystemExit(1)
    return r.stdout if binary else r.stdout.decode("utf-8", "replace")


def screen_size():
    out = sh("adb shell wm size")
    m = re.search(r"(\d+)x(\d+)", out)
    return int(m.group(1)), int(m.group(2))


def dump():
    sh("adb shell uiautomator dump /sdcard/ui.xml", check=False)
    return sh("adb shell cat /sdcard/ui.xml", check=False)


def find_text(xml, want):
    """Return the centre of the first node whose text is exactly want."""
    for m in re.finditer(r'text="([^"]*)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', xml):
        if m.group(1).strip() == want:
            a, b, c, d = map(int, m.groups()[1:])
            return (a + c) // 2, (b + d) // 2
    return None


def tap(x, y):
    sh("adb shell input tap %d %d" % (x, y))
    time.sleep(2.0)


def shot(path):
    with open(path, "wb") as f:
        f.write(sh("adb exec-out screencap -p", binary=True))
    size = os.path.getsize(path)
    if size < 20000:
        sys.stderr.write("WARN: %s is only %d bytes - probably a blank frame\n" % (path, size))
    return size


def main():
    if len(sys.argv) < 3:
        sys.stderr.write(__doc__)
        return 2
    apk, outdir = sys.argv[1].strip(), sys.argv[2]
    # Refuse an empty or missing path here, in this program's own words. Left to adb, an empty
    # argument makes the install line read "adb install -r -g " and adb answers
    # "filename doesn't end .apk or .apex: -g", which names the wrong problem and sends whoever
    # reads the log looking for a bad APK instead of a bad argument.
    if not apk:
        sys.stderr.write("FAIL: no APK path was given (argument 1 is empty). Nothing was installed and no frame was taken.\n")
        return 1
    if not apk.endswith(".apk"):
        sys.stderr.write("FAIL: the APK path does not end .apk: %r\n" % apk)
        return 1
    if not os.path.isfile(apk):
        sys.stderr.write("FAIL: the APK path does not exist on this runner: %r (cwd %s)\n" % (apk, os.getcwd()))
        return 1
    os.makedirs(outdir, exist_ok=True)
    print("installing %s (%d bytes) from %s" % (apk, os.path.getsize(apk), os.getcwd()))

    sh("adb install -r -g %s" % apk)
    sh("adb shell am force-stop %s" % PKG, check=False)
    sh("adb shell am start -n %s/.MainActivity" % PKG)
    time.sleep(8)

    w, h = screen_size()
    print("screen %dx%d" % (w, h))

    # The nav is a row of buttons under the header. Geometry is the fallback only: the buttons
    # are evenly spaced, so index n of N sits at (n + 0.5) * w / N.
    tabs = ["Templates", "Nodes", "Runs", "Approvals", "Dashboard", "Audit", "Data", "Settings"]
    nav_n, nav_y = 10, int(h * 0.085)
    xml = dump()
    used = {}
    for i, name in enumerate(tabs):
        hit = find_text(xml, name)
        if hit:
            used[name] = "text"
            tap(*hit)
        else:
            used[name] = "geometry"
            tap(int(w * (i + 0.5) / nav_n), nav_y)
        shot(os.path.join(outdir, "%s.png" % name.lower()))
        xml = dump()

    # Dark: the header button flips data-theme. Its label is a glyph, so it is found by geometry
    # at the header's trailing edge.
    tap(int(w * 0.94), int(h * 0.045))
    time.sleep(1.5)
    for i, name in enumerate(["Templates", "Nodes", "Dashboard", "Settings"]):
        hit = find_text(xml, name)
        if hit:
            tap(*hit)
        else:
            tap(int(w * (i + 0.5) / nav_n), nav_y)
        shot(os.path.join(outdir, "%s-dark.png" % name.lower()))
        xml = dump()

    print("tapped by: %s" % ", ".join("%s=%s" % (k, v) for k, v in used.items()))
    return 0


if __name__ == "__main__":
    sys.exit(main())

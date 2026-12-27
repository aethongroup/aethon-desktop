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
import os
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

# ---- A DUMP IS ONLY A READ OF THE APP IF IT CAME FROM THE APP ------------------------------------------
# Run 11 (52034708134) dumped three times while dumpsys said com.alhayat.room was the focused window AND the
# resumed activity with pid 2930 alive, and the frames taken at the same two moments show the entry form with
# "اكتب اسمك" plainly on it - yet the dumps carried the launcher's labels (Search|Gallery|Home|Phone|Messaging|
# WebView Browser Tester|Camera) and the tap refused. The app's own log says why: "a client arrived after the
# paint" then "tree published at 150ms / 800ms / 2500ms after a client arrived". uiautomator attaches as an
# accessibility client and dumps immediately; a window with no nodes yet is skipped, and the window behind it -
# the launcher - is what comes back. A dump from another package is not a read of the app, so it is retried
# rather than believed, and a run that never gets one says so instead of reporting the launcher as the app's
# screen.
APP_PACKAGE = os.environ.get("APP_PACKAGE", "com.alhayat.room")

def dump_package(xml):
    """The package of the window this dump came from.

    uiautomator writes <hierarchy rotation="N"> with no package of its own, and the package lives on the nodes
    inside it - so reading the root's attribute found nothing and every dump counted as the app's, which is how run
    12 (52035743401) still listed the launcher's labels after the check was added. The first node that names a
    package is the window's.
    """
    try:
        root = ET.fromstring(xml)
    except Exception:
        return ""
    pkg = root.get("package")
    if pkg:
        return pkg
    for node in root.iter("node"):
        p = node.get("package")
        if p:
            return p
    return ""

def not_the_app(xml, app=None):
    """True when this dump belongs to some other window. A dump with no package at all is left to the other
    checks: they own empty and unparseable, and a synthetic tree in the self-test has no package."""
    pkg = dump_package(xml)
    return bool(pkg) and pkg != (app or APP_PACKAGE)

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


# ---- ASK THE PAGE WHERE THE FIELD IS -------------------------------------------------------------------
# A tap coordinate is a measurement with an expiry date. The entry boxes in the six-behaviour harness were
# right when they were written and went stale when a notice card appeared above the field, so every behaviour
# after the sign-in was photographed on the entry screen - run 52016302130, whose "file created" frame is the
# entry screen with an empty name field seven minutes after the sign-in was supposed to have happened.
#
# A WebView's text inputs arrive in the accessibility tree as EditText nodes, in page order, carrying their
# current value. So the harness asks for the nth edit field, taps its own centre, and then reads the value
# back out of the same node. Nothing here knows a y coordinate, so a card above the field cannot move it.
def edit_fields(xml):
    try:
        root = ET.fromstring(xml)
    except Exception:
        return None
    out = []
    for node in root.iter("node"):
        cls = node.get("class", "") or ""
        if "EditText" in cls:
            m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.get("bounds", "") or "")
            if not m:
                continue
            x1, y1, x2, y2 = (int(v) for v in m.groups())
            out.append({"cx": (x1 + x2) // 2, "cy": (y1 + y2) // 2,
                        "x1": x1, "y1": y1, "x2": x2, "y2": y2,
                        "value": node.get("text", "") or ""})
    return out


def edit_main(argv):
    want_tap = "--tap" in argv
    want_value = "--value" in argv
    idx = 0
    for i, a in enumerate(argv):
        if a == "--edit":
            idx = int(argv[i + 1])
    timeout = 20
    if "--timeout" in argv:
        timeout = int(argv[argv.index("--timeout") + 1])
    deadline = time.time() + timeout
    fields = None
    while time.time() < deadline:
        fields = edit_fields(dump())
        if fields is not None and len(fields) > idx:
            break
        time.sleep(1)
    if fields is None:
        print("COULD-NOT-RUN: the accessibility tree would not parse, so no field could be located")
        return 3
    if len(fields) <= idx:
        print("COULD-NOT-RUN: the screen exposes %d edit field(s) and field %d was asked for, so nothing was tapped"
              % (len(fields), idx))
        return 3
    f = fields[idx]
    if want_value:
        print(f["value"])
        return 0
    print("box %d,%d (bounds [%d,%d][%d,%d])" % (f["cx"], f["cy"], f["x1"], f["y1"], f["x2"], f["y2"]))
    if want_tap:
        subprocess.run(["adb", "shell", "input", "tap", str(f["cx"]), str(f["cy"])], check=False)
    return 0


# ---- IS THIS TEXT IN THE TREE? -----------------------------------------------------------
# The WebView's inputs do not arrive as EditText nodes: uiautomator reports 0 edit fields on the entry screen
# (run 52023435320, "the screen exposes 0 edit field(s) and field 0 was asked for"), because the page draws its
# own fields. So the value is proved the way a person would prove it - the text is in the tree or it is not -
# instead of by the widget class the page never claimed to use.
def tree_has(xml, needle):
    """Is this text anywhere in the tree? False for a tree that will not parse - an unreadable tree is not a hit."""
    try:
        root = ET.fromstring(xml)
    except Exception:
        return False
    for node in root.iter("node"):
        text = node.get("text", "") or ""
        desc = node.get("content-desc", "") or ""
        if needle in text or needle in desc:
            return True
    return False


def has_main(argv):
    needle = argv[0]
    timeout = 15
    if "--timeout" in argv:
        timeout = int(argv[argv.index("--timeout") + 1])
    deadline = time.time() + timeout
    foreign = ""
    while time.time() < deadline:
        xml = dump()
        if not_the_app(xml):
            foreign = dump_package(xml)
            time.sleep(0.6)
            continue
        foreign = ""
        if tree_has(xml, needle):
            print("found: " + needle)
            return 0
        time.sleep(1)
    if foreign:
        print("COULD-NOT-RUN: the accessibility tree never came from the app - the last dump was package '%s', "
              "not %s - so whether '%s' is on screen was not measured" % (foreign, APP_PACKAGE, needle))
        return 3
    print("not found: " + needle)
    return 1

# ---- THE PLANTED CASES ------------------------------------------------------------------------------------
# A gate whose failing side has never been seen to fail is a plan. These run with no device: they drive the same
# parsers the taps use, against synthetic trees, and one case in each family is one that MUST come back empty -
# because the way this harness has gone wrong tonight is not "found the wrong thing", it is "found nothing and
# carried on". Run: python3 tools/android/tap-text.py --selftest
TREE = ('<?xml version="1.0" encoding="UTF-8"?><hierarchy>'
        '<node class="android.widget.EditText" text="" content-desc="" bounds="[100,200][500,260]"/>'
        '<node class="android.widget.Button" text="ادخل" content-desc="" bounds="[120,900][600,960]"/>'
        '</hierarchy>')
EMPTY_TREE = ('<?xml version="1.0" encoding="UTF-8"?><hierarchy>'
              '<node class="android.widget.TextView" text="Search" content-desc="" bounds="[0,0][100,50]"/>'
              '</hierarchy>')
# The tree run 11 actually got back while the app was the focused, resumed activity: the launcher's home screen,
# in uiautomator's own shape - <hierarchy rotation="0"> carries no package and the first node inside it does. The
# first version of this fixture put the package on <hierarchy>, which is not what uiautomator writes, and the case
# passed while the check it was testing could not fire on a real dump (run 12, 52035743401).
LAUNCHER_TREE = ('<?xml version="1.0" encoding="UTF-8"?><hierarchy rotation="0">'
                 '<node index="0" text="" resource-id="" class="android.widget.FrameLayout" '
                 'package="com.android.launcher3" content-desc="" bounds="[0,0][720,1600]"/>'
                 '<node index="1" text="Search" resource-id="" class="android.widget.TextView" '
                 'package="com.android.launcher3" content-desc="" bounds="[0,1400][360,1440]"/>'
                 '</hierarchy>')
APP_TREE = ('<?xml version="1.0" encoding="UTF-8"?><hierarchy rotation="0">'
            '<node index="0" text="" resource-id="" class="android.widget.FrameLayout" '
            'package="com.alhayat.room" content-desc="" bounds="[0,0][720,1600]"/>'
            '<node index="1" text="اكتب اسمك" resource-id="" class="android.widget.TextView" '
            'package="com.alhayat.room" content-desc="" bounds="[100,200][500,260]"/>'
            '</hierarchy>')


def selftest():
    cases = []
    def case(name, got, want):
        cases.append((name, got, want))

    hit = find(TREE, "ادخل")
    case('an exact label is found at its own centre', hit[0:2] if hit else None, (360, 930))
    case('a label that is not there is not found', find(TREE, "مش موجود"), None)
    case('a tree that will not parse is not a hit', find("<hierarchy", "ادخل"), None)
    case('a tree with no edit field yields none', len(edit_fields(EMPTY_TREE) or []), 0)
    fields = edit_fields(TREE) or []
    case('a tree with one edit field yields its box', (fields[0]['cx'], fields[0]['cy']) if fields else None, (300, 230))
    case('an edit field carries the value it holds', fields[0]['value'] if fields else 'MISSING', '')
    # The entry read-back uses tree_has: the typed name is in the tree or the tap did not land. Both directions,
    # because "found everything" and "found nothing" are the same failure from a run's point of view.
    case('a value that was typed is in the tree', tree_has(TREE.replace('class="android.widget.Button" text="ادخل"',
         'class="android.widget.Button" text="ikhtibar2631"'), 'ikhtibar2631'), True)
    case('a value that was never typed is not', tree_has(TREE, 'ikhtibar2631'), False)
    case('a tree that will not parse holds nothing', tree_has("<hierarchy", 'ikhtibar2631'), False)

    # A dump from another package is not a read of the app, and the app's own is.
    case('a launcher tree is not a read of the app', not_the_app(LAUNCHER_TREE), True)
    case("the app's own tree is a read of the app", not_the_app(APP_TREE), False)
    case('a tree with no package at all is not called foreign', not_the_app(TREE), False)
    case('the launcher tree names the package it came from', dump_package(LAUNCHER_TREE), 'com.android.launcher3')
    # the shape uiautomator writes: no package on <hierarchy>, the package on the first node inside it
    case("a uiautomator-shaped launcher dump is still foreign", not_the_app(LAUNCHER_TREE), True)
    case("a uiautomator-shaped app dump is the app's", not_the_app(APP_TREE), False)

    bad = 0
    for name, got, want in cases:
        if got != want:
            bad += 1
            print("FAIL selftest: %s -> wanted %r, got %r" % (name, want, got))
        else:
            print("ok   selftest: %s" % name)
    print("CASES RUN: %d" % len(cases))
    if bad:
        print("FAIL: tap-text self-test: %d of %d cases did not behave" % (bad, len(cases)))
        return 1
    print("PASS: tap-text self-test")
    return 0

def main_entry():
    argv = sys.argv[1:]
    if "--selftest" in argv:
        return selftest()
    if "--has" in argv:
        return has_main([a for a in argv if a != "--has"])
    if "--edit" in argv:
        return edit_main(argv)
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
    foreign = ""
    while time.time() < deadline:
        xml = dump()
        if "--dump" in sys.argv:
            print(xml[:2000])
        if not_the_app(xml):
            foreign = dump_package(xml)
            time.sleep(0.6)
            continue
        foreign = ""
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
        if not_the_app(last):
            print("COULD-NOT-RUN: '%s' is not on screen after %ds AND EVERY DUMP CAME FROM ANOTHER WINDOW - the "
                  "last one was package '%s', not %s - so uiautomator never read the app's own tree and nothing "
                  "here is a verdict about the app" % (needle, timeout, dump_package(last), APP_PACKAGE))
            return 3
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
    _e = main_entry()
    sys.exit(main() if _e is None else _e)

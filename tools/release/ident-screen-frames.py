#!/usr/bin/env python3
"""Capture IDENT's own screens from the installed package, on the emulator.

Why this exists: the build gate proves the app opens. It does not prove what the screens look
like, and "it opens" has already been true of a package whose screens were missing. So this
drives the real package - the published APK, installed as a user installs it - taps the app's
own navigation by the text it renders, and captures each screen.

Two sets, in this order:

  at-rest/  the app as it arrives: every screen with nothing in it. True, and kept for the
            record, but a dashboard of zeros shows an app that has not been used rather than one
            that works.
  frames/   the app in use. The harness adds two templates from the built-in library and runs the
            approval one twice: the first run is taken to a decision, the second is left waiting so
            the queue is photographed with a real decision in it and the dashboard is photographed
            with a real count against Waiting for approval. Then it takes that decision and
            photographs what it left behind - real counts on the dashboard, real rows in the audit
            log, real numbers in Data.

  Only "Approval gate" is driven to a run, because in this package it is the only template the
  device engine can carry to the end: "Filter, sort and total a list" stops at its first node
  (data.filter is not implemented on device) and "Lead router (hot or cold)" starts on a webhook,
  which needs the server. All three are labelled "Runs on this device" on the Templates screen.

It taps by accessibility text first and falls back to geometry only when the text is not in the
tree, and it says which one it used, because a frame taken at the wrong place is worse than no
frame. Every step that must have happened is read back off the screen before the next one runs:
a frame of the wrong screen is worse than a red run.
"""

import os
import re
import subprocess
import sys
import time

PKG = "app.sentrix"

# The emulator's own screen size, filled in by main().
W = 0
H = 0
# How each nav button was reached, for the closing line of the log.
USED = {}


def sh(cmd, check=True, binary=False):
    r = subprocess.run(cmd, shell=True, capture_output=True)
    if check and r.returncode != 0:
        sys.stderr.write("FAIL: %s\n%s\n" % (cmd, r.stderr.decode("utf-8", "replace")[-800:]))
        raise SystemExit(1)
    return r.stdout if binary else r.stdout.decode("utf-8", "replace")


NODE = re.compile(r"<node\b[^>]*>")
ATTR = re.compile(r'([\w-]+)="([^"]*)"')
BOUNDS = re.compile(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]")


def nodes(xml):
    """Every node in a uiautomator dump, with its centre."""
    out = []
    for m in NODE.finditer(xml):
        d = dict(ATTR.findall(m.group(0)))
        b = BOUNDS.search(d.get("bounds", ""))
        if not b:
            continue
        x1, y1, x2, y2 = map(int, b.groups())
        d["cx"], d["cy"] = (x1 + x2) // 2, (y1 + y2) // 2
        out.append(d)
    return out


def hits(xml, want):
    """Centres of every node whose visible text or accessibility label is exactly `want`."""
    out = []
    for d in nodes(xml):
        if (d.get("text") or "").strip() == want or (d.get("content-desc") or "").strip() == want:
            out.append((d["cx"], d["cy"]))
    return out


def labels(xml):
    """Everything on the screen a person could read, one string, for substring checks."""
    out = []
    for d in nodes(xml):
        for key in ("text", "content-desc"):
            v = (d.get(key) or "").strip()
            if v:
                out.append(v)
    return out


def screen_size():
    out = sh("adb shell wm size")
    m = re.search(r"(\d+)x(\d+)", out)
    return int(m.group(1)), int(m.group(2))


def dump():
    sh("adb shell uiautomator dump /sdcard/ui.xml", check=False)
    return sh("adb shell cat /sdcard/ui.xml", check=False)


def tap(x, y, settle=1.3):
    sh("adb shell input tap %d %d" % (x, y))
    time.sleep(settle)


def shot(path):
    with open(path, "wb") as f:
        f.write(sh("adb exec-out screencap -p", binary=True))
    size = os.path.getsize(path)
    if size < 20000:
        fail("frame %s is only %d bytes - a blank frame is not a frame" % (path, size))
    return size


def fail(msg, outdir=None):
    """Stop with this program's own words, and leave the evidence that shows why."""
    sys.stderr.write("FAIL: %s\n" % msg)
    if outdir:
        try:
            sh("adb exec-out screencap -p > %s/_fail.png" % outdir, check=False)
            with open(os.path.join(outdir, "_fail.xml"), "w") as f:
                f.write(dump())
        except Exception:
            pass
    raise SystemExit(1)


def expect(xml, needle, why, outdir):
    if not any(needle in v for v in labels(xml)):
        fail("%s (looked for %r on the screen)" % (why, needle), outdir)


def count_of(xml, needle):
    return sum(1 for v in labels(xml) if needle in v)


def nav(name, outdir):
    """Tap a nav button by its own text, or by its place in the row if the text is not exposed."""
    xml = dump()
    h = hits(xml, name)
    if h:
        USED[name] = "text"
        tap(*h[0])
        return dump()
    tabs = ["Workflows", "Templates", "Nodes", "Runs", "Approvals", "Dashboard", "Audit", "Data",
            "Settings", "Sync", "Backup"]
    if name not in tabs:
        fail("no nav button called %r and it has no known position" % name, outdir)
    USED[name] = "geometry"
    tap(int(W * (tabs.index(name) + 0.5) / 10), int(H * 0.085))
    return dump()


def add_template(query, name, outdir):
    """Add one template from the library, through the library's own search box and button."""
    xml = nav("Templates", outdir)
    box = hits(xml, "Search templates")
    if box:
        tap(*box[0], settle=0.9)
        sh('adb shell input text "%s"' % query.replace(" ", "%s"))
        time.sleep(1.4)
        # The IME is up; ESC closes it on this WebView without navigating back out of the app.
        sh("adb shell input keyevent 111", check=False)
        time.sleep(0.8)
        xml = dump()
    if not hits(xml, name):
        for _ in range(14):
            sh("adb shell input swipe %d %d %d %d 300" % (W // 2, int(H * 0.72), W // 2, int(H * 0.30)))
            time.sleep(0.9)
            xml = dump()
            if hits(xml, name):
                break
        else:
            fail("the template %r is not in this package's library" % name, outdir)
    buttons = hits(xml, "Use this template")
    if not buttons:
        fail("the %r card has no 'Use this template' button" % name, outdir)
    # The card's own button is the first one below its title; without the title's y, the first.
    title_y = hits(xml, name)[0][1]
    below = [p for p in buttons if p[1] > title_y]
    tap(*(below[0] if below else buttons[0]))
    xml = dump()
    expect(xml, "Your workflows", "using %r did not land on the workflow list" % name, outdir)
    # Read back what was actually added. On 2026-12-13 this step added "Webhook to Slack" while it
    # was asked for "Approval gate" - the tap landed on the neighbouring card - and the run only
    # found out three steps later, when a template that needs the server came back 'status: failed'.
    # The added workflow carries the template's own name, so the list says which one it got.
    expect(xml, name, "the workflow list does not carry %r, so the tap added the wrong template" % name, outdir)
    return xml


def run_first_workflow(outdir, what, expected, known):
    """Tap Run on the first workflow card, after checking that card is the one meant.

    The newest workflow is listed first, and the first Run button belongs to the title nearest above
    it. Reading that title back is the difference between running the workflow this harness asked
    for and running whichever card the tap happened to land in.
    """
    xml = dump()
    runs = hits(xml, "Run")
    if not runs:
        fail("no Run button on the workflow list, so %s could not be started" % what, outdir)
    first_y = runs[0][1]
    above = [(n, hits(xml, n)[0][1]) for n in known if hits(xml, n) and hits(xml, n)[0][1] < first_y]
    if not above:
        fail("the first Run button has no workflow title above it, so %s cannot be named" % what, outdir)
    top = max(above, key=lambda t: t[1])[0]
    if top != expected:
        fail("the first Run button belongs to %r, not %r, so %s would have run the wrong workflow" % (top, expected, what), outdir)
    tap(*runs[0], settle=2.2)
    return dump()


def take_decision(outdir):
    """Press Approve and continue, and read back that the queue is empty."""
    xml = nav("Approvals", outdir)
    buttons = hits(xml, "Approve and continue")
    if not buttons:
        fail("no waiting decision to take, so nothing was approved", outdir)
    tap(*buttons[0], settle=2.6)
    xml = dump()
    expect(xml, "No pending approvals", "the decision was not taken: the queue still has an item", outdir)
    return xml


def capture(outdir, name, sub=""):
    path = os.path.join(outdir, sub, name.lower() + ".png") if sub else os.path.join(outdir, name.lower() + ".png")
    size = shot(path)
    print("frame %-28s %7d bytes" % (os.path.relpath(path, outdir), size))
    return path


def main():
    global W, H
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
    at_rest = os.path.join(outdir, "at-rest")
    os.makedirs(at_rest, exist_ok=True)
    print("installing %s (%d bytes) from %s" % (apk, os.path.getsize(apk), os.getcwd()))

    # No -g: this platform-tools' adb treats -g as the filename and refuses with "filename doesn't end
    # .apk". IDENT asks for no runtime permission it needs granted ahead of time.
    sh("adb install -r %s" % apk)
    sh("adb shell am force-stop %s" % PKG, check=False)
    sh("adb shell am start -n %s/.MainActivity" % PKG)
    time.sleep(8)

    W, H = screen_size()
    print("screen %dx%d" % (W, H))

    # 1. The app as it arrives, for the record.
    for name in ["Workflows", "Templates", "Nodes", "Runs", "Approvals", "Dashboard", "Audit",
                 "Data", "Settings"]:
        nav(name, at_rest)
        capture(at_rest, name)

    # 2. Drive it. A second workflow is saved and left unrun so the list is not one row, then the
    #    approval template is run, taken to a decision, and run again so that a decision is really
    #    waiting when the queue and the dashboard are photographed.
    add_template("Lead router", "Lead router (hot or cold)", outdir)
    add_template("Approval gate", "Approval gate", outdir)
    known = ["Approval gate", "Lead router (hot or cold)"]
    xml = run_first_workflow(outdir, "the approval workflow", "Approval gate", known)
    expect(xml, "status: waiting_approval", "the approval workflow did not stop at its approval", outdir)
    take_decision(outdir)
    xml = nav("Runs", outdir)
    if count_of(xml, "status: success") != 1:
        fail("the approved run did not finish: expected one finished run, saw %d" % count_of(xml, "status: success"), outdir)

    xml = nav("Workflows", outdir)
    xml = run_first_workflow(outdir, "the second approval run", "Approval gate", known)
    expect(xml, "status: waiting_approval", "the second approval run did not stop at its approval", outdir)

    # 3. The app in use, with that second decision still waiting.
    xml = nav("Approvals", outdir)
    expect(xml, "Approve and continue", "the approval queue is not showing the waiting decision", outdir)
    capture(outdir, "Approvals")
    xml = nav("Dashboard", outdir)
    capture(outdir, "Dashboard")

    # Take the decision, then photograph what it left behind.
    take_decision(outdir)

    xml = nav("Runs", outdir)
    if count_of(xml, "status: success") != 2:
        fail("expected two finished runs on the Runs screen, saw %d" % count_of(xml, "status: success"), outdir)
    capture(outdir, "Runs")
    xml = nav("Audit", outdir)
    expect(xml, "Run finished", "the audit log has no finished run in it", outdir)
    capture(outdir, "Audit")
    xml = nav("Data", outdir)
    if count_of(xml, "2 stored on this device") < 2:
        fail("Data does not show two workflows and two runs stored on the device", outdir)
    capture(outdir, "Data")
    xml = nav("Workflows", outdir)
    expect(xml, "Approval gate", "the workflow list does not carry the added template", outdir)
    expect(xml, "Filter, sort and total a list", "the workflow list does not carry the added template", outdir)
    capture(outdir, "Workflows")
    # Navigating away and back rebuilds the screen, so the library is whole again, not filtered.
    xml = nav("Templates", outdir)
    expect(xml, "Webhook to Slack", "the template library came back filtered", outdir)
    capture(outdir, "Templates")
    nav("Nodes", outdir)
    capture(outdir, "Nodes")
    nav("Settings", outdir)
    capture(outdir, "Settings")

    # 4. The same screens in the other theme. The emulator's phone theme is dark, so the frames
    #    above are dark; these are the light ones. The theme is set from Settings, which is the
    #    control that exists in this package.
    xml = nav("Settings", outdir)
    light = hits(xml, "Light")
    if not light:
        fail("the Settings screen has no Light button, so the light frames were not taken", outdir)
    tap(*light[0], settle=1.6)
    nav("Dashboard", outdir)
    capture(outdir, "Dashboard-light")
    nav("Templates", outdir)
    capture(outdir, "Templates-light")
    xml = nav("Settings", outdir)
    dark = hits(xml, "Dark")
    if dark:
        tap(*dark[0], settle=1.6)

    print("tapped by: %s" % ", ".join("%s=%s" % (k, v) for k, v in USED.items()))
    frames = sorted(os.listdir(at_rest)) + sorted(f for f in os.listdir(outdir) if f.endswith(".png"))
    print("captured %d frames" % len(frames))
    return 0


if __name__ == "__main__":
    sys.exit(main())

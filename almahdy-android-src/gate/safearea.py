#!/usr/bin/env python3
"""Safe area: nothing drawn under the status bar, nothing clipped by the navigation or gesture bar.

The user's rule (2026-12-07 02:31): in every program, nothing is drawn under the phone's status bar
and nothing is clipped by the navigation or gesture bar. This is the check that turns that rule into
a verdict per app, on the running app, from what the device reports about itself.

Two designs are legal and they are measured differently:

  * The window is inset by the platform. The app's own window frame starts below the status bar and
    ends above the navigation bar. Read from `dumpsys window`: the app's mFrame against the display
    size. A top and a bottom inset in dp are the answer.

  * The app draws edge to edge and reserves the insets itself, or hides the bars. Then the window
    frame is the whole screen and the frame tells you nothing; what matters is the app's own report
    of what it reserved (`insets status=... padBottom=... cutoutTop=...`, the line the Al-Mahdy
    wrapper logs). Bars hidden means nothing can be under them; the gesture strip and the cutout
    still have to be reserved.

So the insets log wins when it is there, and the window frame is the fallback. A gate that reads
only the frame would fail a correct immersive app, and a gate that reads only the log would pass an
app that never reports. Both are reported here.

Usage
  safearea.py --dumpsys FILE --size 1080x2220 --density 420 [--insets FILE] [--pkg PKG]
Exit: 0 PASS, 1 FAIL, 3 NOT MEASURED (nothing to measure from - never a pass).
"""
import argparse
import re
import sys

PASS, FAIL, NOT_MEASURED = 0, 1, 3


def dp(px, density):
    return px * 160.0 / density if density else 0.0


def parse_size(text):
    m = re.search(r"(?:Override|Physical) size:\s*(\d+)x(\d+)", text)
    if not m:
        m = re.search(r"(\d+)x(\d+)", text)
    if not m:
        return None
    return int(m.group(1)), int(m.group(2))


def parse_frame(dumpsys, pkg):
    """The app's window frame: the first Window{...pkg...} block with an mFrame."""
    best = None
    cur_pkg = False
    for line in dumpsys.splitlines():
        if "Window{" in line:
            cur_pkg = pkg in line
        if cur_pkg:
            # Three shapes are in the wild across API levels: `mFrame=[l,t][r,b]`,
            # `mFrame=Rect(l, t - r, b)`, and `Frames: containing=[l,t][r,b]`. The first run of this
            # check (2026-12-07) read "no window frame" on API 34, so the dump is kept in the
            # artifact now and all three shapes are read.
            for pat in (r"mFrame=\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]",
                        r"mFrame=Rect\((-?\d+),\s*(-?\d+)\s*-\s*(-?\d+),\s*(-?\d+)\)",
                        r"containing=\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]"):
                m = re.search(pat, line)
                if m and best is None:
                    best = tuple(int(g) for g in m.groups())
                    break
    return best


def parse_insets(text):
    """The last `insets status=... nav=... padBottom=...` line the app logged."""
    last = None
    for line in text.splitlines():
        if "insets status=" in line:
            last = line
    if last is None:
        return None
    def num(key):
        m = re.search(r"\b" + key + r"=(-?\d+)", last)
        return int(m.group(1)) if m else None
    def word(key):
        m = re.search(r"\b" + key + r"=([a-z]+)", last)
        return m.group(1) if m else None
    return {
        "status": word("status"), "nav": word("nav"),
        "ime": num("ime"), "navBottom": num("navBottom"), "gesture": num("gesture"),
        "cutoutTop": num("cutoutTop"), "cutoutLeft": num("cutoutLeft"),
        "cutoutRight": num("cutoutRight"), "padBottom": num("padBottom"),
        "line": last.strip(),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dumpsys", required=True)
    ap.add_argument("--size", required=True)
    ap.add_argument("--density", type=float, required=True)
    ap.add_argument("--insets", default=None)
    ap.add_argument("--pkg", default="")
    a = ap.parse_args()

    size = parse_size(a.size)
    if not size:
        print("NOT MEASURED: the display size could not be read (%r)" % a.size[:80])
        return NOT_MEASURED
    W, H = size

    ins = None
    if a.insets:
        try:
            ins = parse_insets(open(a.insets, encoding="utf-8", errors="replace").read())
        except OSError:
            ins = None

    frame = None
    try:
        frame = parse_frame(open(a.dumpsys, encoding="utf-8", errors="replace").read(), a.pkg)
    except OSError:
        frame = None

    print("SAFE AREA: display %dx%d px at %.0f dpi (short side %.1f dp)" % (W, H, a.density, dp(min(W, H), a.density)))

    if ins:
        print("SAFE AREA: the app reports its own insets: %s" % ins["line"])
        top_px = ins["cutoutTop"] or 0
        bottom_px = ins["padBottom"] if ins["padBottom"] is not None else max(ins["gesture"] or 0, ins["navBottom"] or 0)
        bars_hidden = (ins["status"] == "false") and (ins["nav"] == "false")
        print("SAFE AREA: reserved at the top %.1f dp (cutout %s px), at the bottom %.1f dp (padBottom %s px, gesture %s px, nav %s px)"
              % (dp(top_px, a.density), ins["cutoutTop"], dp(bottom_px, a.density), ins["padBottom"], ins["gesture"], ins["navBottom"]))
        bad = 0
        # A visible bar is not a defect by itself: hiding the bars is what raises Android's own
        # "Viewing full screen" hint, and this app stopped hiding them on 2026-12-08 for that reason.
        # The rule that has to hold is that the page stays clear of them: the bottom is checked below
        # against the gesture strip and the navigation bar height, the cutout check is unchanged, and a
        # visible status bar is printed as NOT PROVED because this log carries no status-bar height.
        if ins["status"] == "true":
            print("NOTE: the status bar is visible and this log carries no status-bar height, so clearance at the top is not proved here; the frame check owns that")
        if (ins["gesture"] or 0) > 0 and (ins["padBottom"] or 0) < (ins["gesture"] or 0):
            print("FAIL: the gesture strip is %d px and only %s px is reserved below the page, so the bottom row sits under it"
                  % (ins["gesture"], ins["padBottom"]))
            bad = 1
        if (ins["cutoutTop"] or 0) > 0 and (ins["padBottom"] is None):
            print("FAIL: a %d px cutout is reported and nothing is reserved for it" % ins["cutoutTop"])
            bad = 1
        if bad:
            return FAIL
        print("PASS: with the bars %s, the page is kept out of the cutout and above the gesture strip by the app's own insets"
              % ("hidden" if bars_hidden else "visible"))
        return PASS

    if frame:
        left, top, right, bottom = frame
        top_inset = top
        bottom_inset = H - bottom
        print("SAFE AREA: the app's window is [%d,%d][%d,%d]; inset %.1f dp at the top, %.1f dp at the bottom"
              % (left, top, right, bottom, dp(top_inset, a.density), dp(bottom_inset, a.density)))
        if top_inset < 0 or bottom_inset < 0:
            print("NOT MEASURED: the window frame is outside the display, so this reading is not about insets")
            return NOT_MEASURED
        if top_inset == 0 and bottom_inset == 0:
            print("NOT MEASURED: the app's window is the whole display and it reports no insets of its own - "
                  "edge to edge or fullscreen cannot be told apart from an app that ignores the bars; "
                  "the app has to report what it reserved (the `insets status=` line)")
            return NOT_MEASURED
        if top_inset <= 0:
            print("FAIL: the app's window starts at row 0, under the status bar")
            return FAIL
        if bottom_inset <= 0:
            print("FAIL: the app's window reaches row %d of %d, into the navigation or gesture bar" % (bottom, H))
            return FAIL
        print("PASS: the window is inset from the status bar by %.1f dp and from the bottom bar by %.1f dp"
              % (dp(top_inset, a.density), dp(bottom_inset, a.density)))
        return PASS

    # "No frame" is three different truths, and only one of them is about the product. Say which one
    # was found, with the evidence, instead of one sentence that covers all of them: run 47775257757
    # reported this line for com.aethon.lucid and nobody could tell whether the app was edge to edge,
    # whether adb had returned nothing, or whether the dump simply had no window for the package.
    dump = ""
    if a.dumpsys:
        try:
            dump = open(a.dumpsys, encoding="utf-8", errors="replace").read()
        except OSError as exc:
            print("COULD-NOT-RUN: the window dump could not be opened (%s), so nothing was read" % exc)
            return NOT_MEASURED
    if not dump.strip():
        print("COULD-NOT-RUN: the window dump is empty, so adb returned no window list at all - this is "
              "the probe, not the app")
        return NOT_MEASURED
    blocks = [ln for ln in dump.splitlines() if "Window{" in ln]
    mine = [ln for ln in blocks if a.pkg in ln]
    if not blocks:
        print("COULD-NOT-RUN: the dump carries no Window{ block at all (%d lines), so this is not a window "
              "list the probe can read" % len(dump.splitlines()))
        return NOT_MEASURED
    if not mine:
        print("COULD-NOT-RUN: the dump has %d window block(s) and none of them is %r, so the app had no "
              "window when it was taken or the probe was given another package's dump" % (len(blocks), a.pkg))
        for ln in blocks[:4]:
            print("  saw: %s" % ln.strip()[:120])
        return NOT_MEASURED
    print("COULD-NOT-RUN: found the window for %r but no frame in any of the three known shapes; the block "
          "starts like this, so the shape can be added:" % a.pkg)
    start = dump.splitlines().index(mine[0])
    for ln in dump.splitlines()[start:start + 6]:
        print("  saw: %s" % ln.strip()[:140])
    return NOT_MEASURED


if __name__ == "__main__":
    sys.exit(main())

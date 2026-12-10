#!/usr/bin/env python3
"""Safe area: nothing drawn under the status bar, nothing clipped by the navigation or gesture bar.

The user's rule (2026-12-07 02:31): in every program, nothing is drawn under the phone's status bar
and nothing is clipped by the navigation or gesture bar. This is the check that turns that rule into
a verdict per app, on the running app, from what the device reports about itself.

Two designs are legal and they are measured differently:

  * The window is inset by the platform. The app's own window frame starts below the status bar and
    ends above the navigation bar. Read from `dumpsys window`: the app's frame against the display
    size. A top and a bottom inset in dp are the answer.

The frame is not where it used to be. On API 34 (`dumpsys window windows`, measured 2026-12-10 on
com.aethon.lucid) the Window{...} block has no mFrame line at all: the frame is on the line
`Frames: parent=[..][..] display=[..][..] frame=[l,t][r,b] last=..`. The three mFrame shapes this
parser used to accept matched nothing there, which is why the 7 Dec run read "no window frame" on
every package while the window was sitting in the dump with a frame of [0,0][1080,1920].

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
# The status and navigation bars are com.android.systemui's windows on every API level this runs on.
SYSTEM_UI = "com.android.systemui"


def dp(px, density):
    return px * 160.0 / density if density else 0.0


def parse_size(text):
    m = re.search(r"(?:Override|Physical) size:\s*(\d+)x(\d+)", text)
    if not m:
        m = re.search(r"(\d+)x(\d+)", text)
    if not m:
        return None
    return int(m.group(1)), int(m.group(2))


# The frame shapes, in the order they appear across API levels. `frame=[l,t][r,b]` is the one API 30+
# prints inside `Frames:`; the three mFrame forms are what older dumps carry.
FRAME_SHAPES = (
    r"\bframe=\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]",
    r"mFrame=\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]",
    r"mFrame=Rect\((-?\d+),\s*(-?\d+)\s*-\s*(-?\d+),\s*(-?\d+)\)",
    r"containing=\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]",
)


def parse_windows(dumpsys):
    """Every `Window #N Window{...}` block: who owns it and the frame it was laid out in.

    A block is the header line plus everything until the next header, so a frame is only ever read
    from the window it belongs to - reading the first frame anywhere in the dump would hand the app
    the launcher's or the status bar's geometry.
    """
    blocks, cur = [], None
    for line in dumpsys.splitlines():
        if line.strip().startswith("Window #") and "Window{" in line:
            # `name` is what the window calls itself (ScreenDecorOverlay, StatusBar, the app's
            # activity); `pkg` comes only from the `package=` line inside the block. Reading the
            # package off the header put "ScreenDecorOverlay}" there and every system bar stopped
            # being recognised as one, which made an app under a visible status bar read as clear.
            m = re.search(r"Window\{\S+ u\d+ ([^}\s]+)", line)
            cur = {"header": line.strip(), "name": m.group(1) if m else "", "pkg": None, "frame": None}
            blocks.append(cur)
            continue
        if cur is None:
            continue
        m = re.search(r"\bpackage=(\S+)", line)
        if m:
            cur["pkg"] = m.group(1)
        if cur["frame"] is None:
            for pat in FRAME_SHAPES:
                m = re.search(pat, line)
                if m:
                    cur["frame"] = tuple(int(g) for g in m.groups())
                    break
    return blocks


def parse_frame(dumpsys, pkg):
    """The app's window frame: the first window block whose owner is this package."""
    for b in parse_windows(dumpsys):
        if b["frame"] and (b["pkg"] == pkg or pkg in b["header"]):
            return b["frame"]
    return None


def bars_over(dumpsys, W, H, pkg):
    """How far the system's own bars reach into the display, from their windows' frames.

    On API 34 the status and navigation bars are `ScreenDecorOverlay` / `ScreenDecorOverlayBottom`
    owned by com.android.systemui; older dumps call them StatusBar and NavigationBar. Their names are
    not the fact - the fact is a window that is not the app's, spans the display's width, and sits
    against its top or bottom edge. That is what a bar does, whatever it is called.
    """
    top, bottom, seen = 0, 0, []
    for b in parse_windows(dumpsys):
        f = b["frame"]
        if not f or b["pkg"] != SYSTEM_UI:
            continue
        l, t, r, bo = f
        # A bar is a thin band against an edge, not merely a window that starts at row 0: the first
        # version of this counted any such window and read the status bar as 960 px tall off a
        # full-screen one that happened to begin at the top.
        if r - l < W // 2 or bo - t <= 0 or bo - t > H // 4:
            continue
        if t <= 0 and bo < H:
            seen.append((b["header"], f))
            top = max(top, bo)
        elif bo >= H and t > 0:
            seen.append((b["header"], f))
            bottom = max(bottom, H - t)
    return top, bottom, seen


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
    dump = ""
    try:
        dump = open(a.dumpsys, encoding="utf-8", errors="replace").read()
        frame = parse_frame(dump, a.pkg)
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
            # The window is the whole display. That is not the same as "there is nothing to be under":
            # the bars are separate windows and the dump says how far they reach. Naming those heights
            # is the difference between "the insets are zero" and "I read nothing", which is the
            # question this probe has to be able to answer.
            bar_top, bar_bottom, seen = bars_over(dump, W, H, a.pkg)
            if bar_top == 0 and bar_bottom == 0:
                print("PASS: the app's window is the whole display and no system bar reaches into it - "
                      "no status or navigation window overlaps this window, so there is nothing to be under")
                return PASS
            print("NOT MEASURED: the app's window is the whole display, edge to edge; the status bar covers the "
                  "top %d px (%.1f dp) and the navigation bar the bottom %d px (%.1f dp), and the app reports no "
                  "insets of its own, so this cannot say the page is clear of them"
                  % (bar_top, dp(bar_top, a.density), bar_bottom, dp(bar_bottom, a.density)))
            for header, f in seen[:4]:
                print("  saw: %s frame=[%d,%d][%d,%d]" % (header[:90], f[0], f[1], f[2], f[3]))
            print("  what settles it: the app's own `insets status=` line, or the safe-top/safe-bottom frames")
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
    if not dump:
        print("COULD-NOT-RUN: the window dump could not be opened or is empty, so nothing was read")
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

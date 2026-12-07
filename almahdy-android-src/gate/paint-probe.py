#!/usr/bin/env python3
"""Two numbers behind one cold start: the WebView's first frame, and the page's own first paint.

"The app is slow" and "the app is fine but the phone took four seconds to start a
WebView" are the same number today - the time until the page is on screen - and
they need completely different fixes. LUCID's page paints in under a second at
20x CPU in every profile it can build, yet the same app on the gate emulator
takes nine seconds, so the nine seconds is not one thing.

The app logs the halves (MainActivity: oncreate start, webviewfirstframe,
pagepaint). Both wall-clock values are the device's own epoch clock, so they
subtract:

  webview first frame   the WebView has put a frame on the screen at all
  page first paint      navwall + fp: the page's navigation start plus the
                        page's own first-paint time, read out of the page

The overlay's own clock, when the app reports it:
  "overlay start nav=<ms>"  the page's performance.now() when its opening screen appears
  "overlay hide nav=<ms>"   the page's performance.now() when it hides

The rule for the opening screen (2026-12-07, every program): the mark stays until the app has
painted. A slow launch keeps its mark - that is the mark doing its job. What is checked is that it
did not hide before the app's first paint, that it came down within PAINT_CEILING_MS (2500) of
that paint, that a page which never painted was covered no longer than PAINT_BACKSTOP_MS (8000)
from the overlay's start, and that a fast launch did not flash it away inside PAINT_FLOOR_MS (650).
Those two are device-independent: on this emulator the capture writes a frame every
1.2-1.5 s, so a 2.5 s ceiling spans two frames and the hand-over falls between
them - counting frames there measures the emulator. The frames still prove the
appearance (a number cannot say the mark was drawn); the clock proves the timing.

Nothing here is inferred from the frame strip. If a marker is missing this
prints NOT MEASURED with the reason and exits 3 - a gate that did not obtain
the evidence does not pass.

Usage: paint-probe.py /tmp/opening-log.txt
"""
import os
import re
import sys

MEASURED, NOT_MEASURED = 0, 3


def parse_overlay(text):
    start = None
    hide = None
    for line in text.splitlines():
        m = re.search(r"overlay start nav=(\d+)", line)
        if m:
            start = int(m.group(1))
        m = re.search(r"overlay hide nav=(\d+)", line)
        if m:
            hide = int(m.group(1))
    return start, hide


def parse(text):
    """create, first, page, used_fcp - with page as (paint_ms, navwall, reported_ms).

    reported_ms is the instant the app said it was up, when its line carries one (`now=`): that is
    what the overlay hides on. used_fcp is True when the page gave no first paint of its own and only
    an fcp - the overlay's own fill satisfies first-contentful-paint, so an fcp is the splash painting
    itself, not the app being up. The caller refuses that instead of substituting it."""
    create = None
    first = None
    page = None
    used_fcp = False
    for line in text.splitlines():
        if "oncreate start wall=" in line:
            m = re.search(r"oncreate start wall=(\d+)", line)
            if m:
                create = int(m.group(1))
        if "webviewfirstframe" in line:
            m = re.search(r"webviewfirstframe ms=(-?\d+) wall=(\d+)", line)
            if m and int(m.group(1)) >= 0:
                first = (int(m.group(1)), int(m.group(2)))
        if "pagepaint" in line:
            m = re.search(
                r"pagepaint ms=(-?\d+) wall=(\d+) fp=(-?\d+) fcp=(-?\d+) navwall=(\d+)", line)
            if m:
                fp, fcp, navwall = int(m.group(3)), int(m.group(4)), int(m.group(5))
                rep = re.search(r"\bnow=(-?\d+)", line)
                reported = int(rep.group(1)) if rep else None
                if fp >= 0:
                    start, used_fcp = fp, False
                elif fcp >= 0:
                    start, used_fcp = fcp, True
                else:
                    start = -1
                if reported is not None and start >= 0 and not (start <= reported <= start + 5000):
                    reported = None
                if start >= 0 and navwall > 0:
                    page = (start, navwall, reported)
    return create, first, page, used_fcp


def main(argv):
    if len(argv) != 2:
        print("usage: paint-probe.py <logcat dump>")
        return NOT_MEASURED
    try:
        text = open(argv[1], encoding="utf-8", errors="replace").read()
    except OSError as e:
        print("NOT MEASURED: cannot read %s: %s" % (argv[1], e))
        return NOT_MEASURED

    create, first, page, used_fcp = parse(text)
    ov_start, ov_hide = parse_overlay(text)
    backstop = float(os.environ.get("PAINT_BACKSTOP_MS", "8000"))

    # The backstop firing is a failure, not a missing measurement, and it is decided before the
    # markers are: a mark that lived to the 8 s backstop came down over a page that had not painted,
    # which is the fault this gate exists to catch. A build that logs no pagepaint at all would
    # otherwise be NOT MEASURED and could still pass on the strip alone.
    if page is None and ov_start is not None and ov_hide is not None:
        held = ov_hide - ov_start
        if held >= backstop - 1000:
            print("FAIL: the mark was up %d ms and the app never reported a first paint: the %.0f ms "
                  "backstop took the mark down over a page that had not painted" % (held, backstop))
            return 1

    missing = []
    if first is None:
        missing.append("no webviewfirstframe marker (the app did not report the WebView's first drawn frame)")
    if page is None:
        missing.append("no pagepaint marker with a page-reported first paint (the page never reported one)")
    if used_fcp:
        missing.append("the page reported no first paint of its own (fp=-1) and only an fcp, which the "
                       "overlay's own fill satisfies - the splash painting itself is not the app being up")
    if missing:
        for m in missing:
            print("NOT MEASURED: " + m)
        print("NOT MEASURED: the two clocks this probe needs were not both in the log; "
              "nothing is claimed about where the cold start goes")
        return NOT_MEASURED

    first_ms, first_wall = first
    page_ms, navwall, reported = page
    # The app is up when the later of its own signals says so: the page's first paint is the earliest
    # it could be, `now=` is the instant the app reported itself up, and the overlay hides on that.
    # Taking the earlier one would be reading a friendlier number than production uses.
    if reported is not None and reported > page_ms:
        print("PAINT: the app reported itself up at %d ms, %d ms after the page's own first paint - the "
              "later of the two is used" % (reported, reported - page_ms))
        page_ms = reported
    page_wall = navwall + page_ms
    if create is not None:
        page_after_create = page_wall - create
        base = "onCreate"
    else:
        page_after_create = None
        base = "the page's navigation start"
    gap = first_wall - page_wall

    print("PAINT: WebView first frame drawn at +%d ms after onCreate (wall %d)" % (first_ms, first_wall))
    if page_after_create is not None:
        print("PAINT: page first paint at +%d ms after onCreate (page's own first paint %d ms into its navigation)"
              % (page_after_create, page_ms))
    else:
        print("PAINT: page first paint %d ms into its navigation (no onCreate marker to measure from)" % page_ms)

    if gap > 0:
        print("PAINT: the page had already painted %d ms before the WebView put a frame on screen" % gap)
    else:
        print("PAINT: the page painted %d ms after the WebView's first drawn frame" % (-gap))

    if gap >= 1000:
        print("PAINT: reading: the page was ready and the screen was not - this time is WebView and "
              "process startup, and no web change will move it")
    elif gap <= -1000:
        print("PAINT: reading: the WebView was drawing while the page had still not painted - the page's "
              "own first paint is the late number")
    else:
        print("PAINT: reading: the two land within a second of each other, so this split does not explain "
              "the start; the frame strip is the evidence to read")

    # The rule, from 2026-12-07 and for every program: the mark stays until the app has painted.
    # The ceiling is not a limit on how long the mark may be up - a 3.5 s cold launch keeps its
    # mark for 3.5 s, because the mark is what tells the person the app is coming and a blank fill
    # tells them it is broken. What is bounded is the time AFTER the app's own first paint, plus
    # one absolute backstop from the overlay's start for a page that never paints at all.
    after_paint_ceiling = float(os.environ.get("PAINT_CEILING_MS", "2500"))
    floor = float(os.environ.get("PAINT_FLOOR_MS", "650"))
    if ov_start is None or ov_hide is None:
        # The frames cannot stand in for this: at 1.2-1.5 s a frame they span any of these numbers
        # twice over. A build that carries the clock lines and does not report them is a fault, and
        # a gate that passes on the two halves alone would be passing on evidence it never got.
        print("NOT MEASURED: the app did not report the overlay's own start and hide times, so the "
              "ceiling was not checked by the app's clock; the frame strip cannot check it at this "
              "capture rate")
        return NOT_MEASURED
    held = ov_hide - ov_start
    paint_delay = page_ms - ov_start          # how long after the overlay appeared the app painted
    after_paint = ov_hide - page_ms           # how long the mark stayed after the app was up
    print("PAINT: overlay start at %d ms, app painted at %d ms (%+d ms), hidden at %d ms: up for %d ms, "
          "%+d ms after the paint" % (ov_start, page_ms, paint_delay, ov_hide, held, after_paint))
    bad = 0
    if paint_delay > backstop:
        # The app missed the backstop, so the mark had to come down over a page that had not
        # painted. That is the backstop doing its job, and the fault is the app's.
        print("FAIL: the app painted %d ms after the overlay appeared, past the %.0f ms backstop: the "
              "mark had to come down over a page that had not painted" % (paint_delay, backstop))
        if ov_hide > ov_start + backstop + 1000:
            print("FAIL: and the backstop did not fire either - the mark was still up at %d ms, %d ms "
                  "past the overlay's start" % (ov_hide, held))
        bad = 1
    else:
        if ov_hide < page_ms:
            print("FAIL: the overlay hid at %d ms but the page's own first paint is at %d ms: it hid "
                  "before the app was up, leaving a blank fill" % (ov_hide, page_ms))
            bad = 1
        if after_paint > after_paint_ceiling:
            print("FAIL: the mark stayed %d ms after the app painted, past the %.0f ms ceiling "
                  "(measured from the app's own first paint, not from the overlay's start)"
                  % (after_paint, after_paint_ceiling))
            bad = 1
        if paint_delay < floor and held < floor:
            print("FAIL: the mark flashed - up for %d ms on a launch whose app painted %d ms in "
                  "(floor %.0f ms)" % (held, paint_delay, floor))
            bad = 1
    if bad:
        return 1
    print("PAINT: the mark held %d ms, the app painted %d ms into it, and it came down %d ms after "
          "that (ceiling %.0f ms after the paint, backstop %.0f ms, floor %.0f ms)"
          % (held, paint_delay, after_paint, after_paint_ceiling, backstop, floor))
    return MEASURED


if __name__ == "__main__":
    sys.exit(main(sys.argv))

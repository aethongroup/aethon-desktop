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
    create = None
    first = None
    page = None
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
                start = fp if fp >= 0 else fcp
                if start >= 0 and navwall > 0:
                    page = (start, navwall)
    return create, first, page


def main(argv):
    if len(argv) != 2:
        print("usage: paint-probe.py <logcat dump>")
        return NOT_MEASURED
    try:
        text = open(argv[1], encoding="utf-8", errors="replace").read()
    except OSError as e:
        print("NOT MEASURED: cannot read %s: %s" % (argv[1], e))
        return NOT_MEASURED

    create, first, page = parse(text)
    missing = []
    if first is None:
        missing.append("no webviewfirstframe marker (the app did not report the WebView's first drawn frame)")
    if page is None:
        missing.append("no pagepaint marker with a page-reported first paint (the page never reported one)")
    if missing:
        for m in missing:
            print("NOT MEASURED: " + m)
        print("NOT MEASURED: the two clocks this probe needs were not both in the log; "
              "nothing is claimed about where the cold start goes")
        return NOT_MEASURED

    first_ms, first_wall = first
    page_ms, navwall = page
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

    ceiling = float(os.environ.get("PAINT_CEILING_MS", "2500"))
    ov_start, ov_hide = parse_overlay(text)
    if ov_start is None or ov_hide is None:
        # The frames cannot stand in for this: at 1.2-1.5 s a frame they span the ceiling twice
        # over. A build that carries the clock lines and does not report them is a fault, and a
        # gate that passes on the two halves alone would be passing on evidence it never got.
        print("NOT MEASURED: the app did not report the overlay's own start and hide times, so the "
              "ceiling was not checked by the app's clock; the frame strip cannot check it at this "
              "capture rate")
        return NOT_MEASURED
    held = ov_hide - ov_start
    print("PAINT: overlay start at %d ms, hidden at %d ms: it was up for %d ms" % (ov_start, ov_hide, held))
    bad = 0
    if held > ceiling:
        print("FAIL: the overlay was up for %d ms, past the %.0f ms ceiling (the app's own clock, not "
              "frame indices)" % (held, ceiling))
        bad = 1
    if ov_hide < page_ms:
        print("FAIL: the overlay hid at %d ms but the page's own first paint is at %d ms: it hid before "
              "the app was up" % (ov_hide, page_ms))
        bad = 1
    if bad:
        return 1
    print("PAINT: the overlay held %d ms (within the %.0f ms ceiling) and hid after the page painted"
          % (held, ceiling))
    return MEASURED


if __name__ == "__main__":
    sys.exit(main(sys.argv))

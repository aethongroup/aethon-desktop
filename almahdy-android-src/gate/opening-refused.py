#!/usr/bin/env python3
"""Why an opening row has no mark-to-reveal gap: the page dropped its mark, or the launch wrote no marker.

Run 50838216243 printed "the app wrote no opening mark line on this launch (mark at=none, release at=none)" while
the same log carried

  probe=openmark dropped at=1131 reason=wrapper-visual-state since_write=351 since_paint=344 delay=0

The page drops its own opening mark when the wrapper is already visual - it would be a second cover over a page that
is already on screen - and when it drops it, the bridge's markPainted is never called, so no "mark:" line exists. The
row then said "a build without the marker cannot answer this row", which is wrong twice: the marker is in the build,
and the reason it is absent is a decision the page made and logged. A reader of that row cannot tell a launch that
never drew a mark from one that deliberately did not.

  dropped <at> <reason>  the page dropped its own opening mark, and says when and why   (exit 3)
  absent                 no mark line and no drop line: nothing to read                (exit 3)
  COULD-NOT-RUN          the log could not be read                                      (exit 3)

Both states are could-not-measure. What changes is that the row says which one it met.
"""
import re, sys

DROP = re.compile(r'probe=openmark dropped at=(\d+) reason=([A-Za-z-]+)')

def main(path):
    try:
        text = open(path, encoding='utf-8', errors='replace').read()
    except OSError as e:
        print("COULD-NOT-RUN: %s could not be read (%s), so why the opening was not measured is unknown" % (path, e))
        return 3
    m = None
    for m2 in DROP.finditer(text):
        m = m2
    if m:
        print("dropped %s %s" % (m.group(1), m.group(2)))
        return 3
    print("absent")
    return 3

if __name__ == '__main__':
    if len(sys.argv) != 2:
        print("usage: opening-refused.py COLD_LOG", file=sys.stderr)
        sys.exit(2)
    sys.exit(main(sys.argv[1]))

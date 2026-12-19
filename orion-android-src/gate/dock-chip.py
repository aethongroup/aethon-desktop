#!/usr/bin/env python3
"""Judge the dock's +N chip, which is what a person uses to reach the pins that do not fit.

The chevron row used to seed pins to make the GRID scroll and then assert the grid's chevron. Since
2026-12-19 the grid is the app list (index.html: HOME_APPS, eight apps) and pinning does not make it scroll,
so that row could no longer reach the screen it was about: run 50541446209 printed "NOT MEASURED: the seed
pinned 24 app(s) but the grid holds 8, so the full launcher was never on screen" at both sizes.

The dock is the row that grows. Its control is the +N chip: it appears when the pins do not fit, it carries
the number of pins that are not drawn, and pressing it opens the app list where the rest are.

Reads one JSON object on stdin, from bridges.py dock-more:
  {"present":bool,"text":"+N","visible":bool,"hit":bool,"dock":<ids drawn>,"pins":<pins stored>,
   "overflow":{"sw":..,"cw":..}}
Exit 0 pass, 1 fail, 3 could-not-run.
"""
import json
import re
import sys


def die(msg):
    print("COULD-NOT-RUN: " + msg)
    sys.exit(3)


raw = sys.stdin.read().strip()
if not raw:
    die("no dock reading was passed, so the +N chip was not judged")
try:
    d = json.loads(raw)
except Exception as e:
    die("the dock reading is not JSON (%s): %r" % (e, raw[:200]))
if not isinstance(d, dict):
    die("the dock reading is a %s, not an object" % type(d).__name__)
if d.get("err"):
    die("the page could not read its own dock (%s)" % d["err"])

pins = d.get("pins")
dock = d.get("dock")
ov = d.get("overflow") or {}
if not isinstance(pins, int) or isinstance(pins, bool):
    die("the reading carries no pin count (pins is %r), so whether the dock overflows was not measured" % (pins,))
if not isinstance(dock, int):
    die("the reading carries no count of the ids the dock drew (dock is %r)" % (dock,))
sw, cw = ov.get("sw"), ov.get("cw")
if not isinstance(sw, int) or not isinstance(cw, int):
    die("the reading carries no dock row measurements (overflow is %r), so whether it overflows was not measured"
        % (ov,))

overflows = sw > cw + 1
hidden = pins - dock

if not overflows:
    # The control case: a dock that fits must not offer a way to see more.
    if d.get("present") and d.get("visible"):
        print("FAIL: the dock holds all %d pins (%d of %d px) and still draws a %s chip, so it offers a way to"
              % (pins, cw, sw, d.get("text")))
        print("      see pins that are already on screen.")
        sys.exit(1)
    print("PASS: the dock holds all %d pins in %d of %d px and draws no chip, which is what a dock that fits"
          % (pins, cw, sw))
    print("      should do.")
    sys.exit(0)

if not d.get("present"):
    print("FAIL: the dock overflows (%d of %d px) with %d pins and draws no +N chip, so the pins that do not fit"
          % (sw, cw, pins))
    print("      cannot be reached from the dock at all.")
    sys.exit(1)
if not d.get("visible"):
    print("FAIL: the +N chip is in the dock but not drawn (visible=%r), so a person cannot see that there are"
          % (d.get("visible"),))
    print("      %d more pins." % max(hidden, 0))
    sys.exit(1)

m = re.match(r"^\+(\d+)$", str(d.get("text") or ""))
if not m:
    print("FAIL: the chip says %r, and the number of pins that do not fit is what it has to carry"
          % (d.get("text"),))
    sys.exit(1)
claimed = int(m.group(1))
if claimed != hidden:
    print("FAIL: the chip says +%d and %d of the %d pins are not drawn on the dock, so the number a person reads"
          % (claimed, hidden, pins))
    print("      is not the number they are missing.")
    sys.exit(1)
if not d.get("hit"):
    print("FAIL: the +N chip is drawn at %r but a press at its centre lands on something else, so the way to the"
          % ((d.get("cx"), d.get("cy")),))
    print("      rest of the pins is not reachable.")
    sys.exit(1)

print("PASS: the dock overflows (%d of %d px) with %d pins, draws %d of them, and offers +%d for the rest -"
      % (sw, cw, pins, dock, claimed))
print("      visible, and a press at its centre lands on the chip itself.")
sys.exit(0)

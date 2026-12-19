#!/usr/bin/env python3
"""Decide whether the pins a person set survived the app being killed.

The subject is the pins, not the tiles. Until 2026-12-19 this row counted the
tiles the launcher came back with and called anything at or above a floor "the
pins came back". That was wrong in both directions once the grid became the app
list: index.html builds the grid from HOME_APPS, eight apps, so a restarted app
carries eight tiles whether or not anyone's pins survived. Run 50532587544 read
"8 of 24 tiles" and reported lost pins; the ORION lane read the page and found
the store still held all 24 and the dock carried six plus a +18 chip. The tile
count cannot answer this question in either direction.

So the assertion is made where the pins actually live:
  * the store (S.settings.mx.pins) still holds the ids that were seeded, and
  * the dock draws them - the ids it carries, plus the +N chip for the rest.

The two are reported apart because they have different owners: a store that lost
its pins is the WebView's storage failing to persist, and a store that held them
while the dock came back short is the dock failing to draw what it was given.

The default tile count is still read every run and reported with the reading,
because the reading should say what the launcher looked like: a restart that
comes back with the default set is the app list, and saying so is what stops the
next reader from calling eight tiles a lost pin again. It decides nothing.

Reads one JSON object on stdin:
  {"seeded": [ids the row pinned], "late": {<after 10s>}, "soon": {<after 3s>},
   "default": <tiles a launcher nobody pinned carries>}
where each restart reading is {"tiles": N, "store": [ids] or null, "dock": [ids], "chip": "+N" or null}
Exit 0 pass, 1 fail, 3 could-not-run.
"""
import json
import sys


def die(msg):
    print("COULD-NOT-RUN: " + msg)
    sys.exit(3)


def chip_count(chip):
    if not chip:
        return 0
    digits = "".join(c for c in str(chip) if c.isdigit())
    return int(digits) if digits else 0


raw = sys.stdin.read().strip()
if not raw:
    die("the row passed no reading to the pin judge, so whether pins survive a kill was not measured")
try:
    d = json.loads(raw)
except Exception as e:
    die("the reading the row passed is not JSON (%s): %r" % (e, raw[:200]))
if not isinstance(d, dict):
    die("the reading is a %s, not an object" % type(d).__name__)

seeded = d.get("seeded")
if not isinstance(seeded, list) or not seeded:
    die("the row seeded no pins (%r), so a restart could not have lost any and nothing was measured" % (seeded,))

late = d.get("late")
soon = d.get("soon")
if not isinstance(late, dict) or "tiles" not in late:
    die("the 10s restart gave no reading (%r), and that is the one with the write already landed" % (late,))
if not isinstance(soon, dict) or "tiles" not in soon:
    die("the 3s restart gave no reading (%r), and this row reads both so it can tell a save window from lost pins"
        % (soon,))
if late.get("err"):
    die("the page raised while the row read the pins after the 10s restart (%s)" % late["err"])

default = d.get("default")
if not isinstance(default, int) or isinstance(default, bool) or default < 1:
    die("the launcher reported %r tiles with no pins on it, so there is no default count to read the restart against"
        % (default,))

store = late.get("store")
dock = late.get("dock") or []
chip = late.get("chip")
held = isinstance(store, list)
missing = [i for i in seeded if not held or i not in store]
on_dock = [i for i in seeded if i in dock]
carried = len(on_dock) + chip_count(chip)

context = ("the 10s restart came back with %d tiles against a default launcher of %d, and the store holds %s"
           % (late["tiles"], default,
              "%d of the %d seeded pins" % (len(store), len(seeded)) if held else "no pins at all"))

if missing:
    print("FAIL: the pins a person set did not survive the app being killed: %d of %d seeded ids are gone from"
          % (len(missing), len(seeded)))
    print("      the shell's store after the restart (missing: %s). The dock drew %d of them plus %s."
          % (", ".join(missing[:8]) + ("..." if len(missing) > 8 else ""), len(on_dock), chip or "no chip"))
    print("      A store that loses its pins across a force-stop is the WebView's storage not persisting, not the")
    print("      dock. %s." % context)
    sys.exit(1)

if carried < len(seeded):
    print("FAIL: the store held every one of the %d seeded pins after the restart, and the dock drew %d of them"
          % (len(seeded), len(on_dock)))
    print("      plus %s, so %d of the pins a person set are not reachable from the dock."
          % (chip or "no chip", len(seeded) - carried))
    print("      The pins survived; what did not is the dock drawing them. %s." % context)
    sys.exit(1)

print("PASS: a pinned launcher survives the app being killed - the store still holds all %d seeded ids, and the"
      % len(seeded))
print("      dock draws %d of them plus %s. %s." % (len(on_dock), chip or "no chip", context))
sys.exit(0)

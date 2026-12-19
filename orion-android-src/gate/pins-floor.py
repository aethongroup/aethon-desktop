#!/usr/bin/env python3
"""Decide whether the pins a person set survived the app being killed.

The floor this row passes against is not a constant. A launcher nobody has
pinned carries the apps the build pins by default, and that set changes: it was
five apps until 2026-12-19, when the grid became the app list and the default
became eight. This row used to carry the floor as the literal 9 (five, plus
four), and on run 50532587544 a launcher that came back with its default eight
tiles read as 8 against that 9 - one tile of margin. Had the default set grown
to nine, the same lost-pin regression would have read as PASS, which is the
failure this file exists to prevent: the floor is derived from the default
count the app itself reports, every run.

The default count is a required input. A row that cannot read it stops and says
so rather than judging against a number written down here, because a default
that cannot arrive would decide the row instead of measuring it.

Reads one JSON object on stdin:
  {"late_tiles": <tiles after the 10s wait>, "soon_tiles": <tiles after the 3s wait>,
   "pinned": <how many pins were seeded>, "default": <tiles a launcher nobody pinned carries>}
Exit 0 pass, 1 fail, 3 could-not-run.
"""
import json
import sys


def die(msg):
    print("COULD-NOT-RUN: " + msg)
    sys.exit(3)


raw = sys.stdin.read().strip()
if not raw:
    die("the row passed no reading to the pin judge, so whether pins survive a kill was not measured")
try:
    d = json.loads(raw)
except Exception as e:
    die("the reading the row passed is not JSON (%s): %r" % (e, raw[:200]))
if not isinstance(d, dict):
    die("the reading is a %s, not an object" % type(d).__name__)


def count(key, what):
    v = d.get(key)
    if not isinstance(v, int) or isinstance(v, bool):
        die("the reading carries no %s (%s is %r), so the floor cannot be derived and nothing about pins was measured"
            % (what, key, v))
    return v


late = count("late_tiles", "tile count after the 10s wait")
soon = count("soon_tiles", "tile count after the 3s wait")
pinned = count("pinned", "count of seeded pins")
default = count("default", "default tile count")

if pinned < 1:
    die("the row seeded no pins (%d), so a restart could not have lost any and nothing was measured" % pinned)
if default < 1:
    die("the launcher reported %d tiles with no pins on it, so there is no default count to derive a floor from" % default)

floor = default + 1
reading = "%d of %d tiles" % (late, pinned)

if late >= floor:
    if soon < floor:
        print("PASS with a caveat: a pinned launcher survives a 10s wait and a kill (%s), and does not" % reading)
        print("                   survive a 3s one (%d of %d tiles) - the shell's own save window, named rather than"
              % (soon, pinned))
        print("                   called a defect, because it comes back once the write has landed.")
    else:
        print("PASS: a pinned launcher survives the app being killed (%s after 10s, floor %d on a %d-tile default)"
              % (reading, floor, default))
    sys.exit(0)

print("FAIL: a pinned launcher does not survive the app being killed: after a 10s wait and a force-stop the")
print("      restarted app carries %s, and a launcher nobody pinned carries %d, so what came back is the" % (reading, default))
print("      default set and not the pins (a 3s wait gave %d of %d tiles). The pins a person set are lost when"
      % (soon, pinned))
print("      the app is killed.")
sys.exit(1)

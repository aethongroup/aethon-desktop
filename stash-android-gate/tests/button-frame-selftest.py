#!/usr/bin/env python3
"""Proves button-frame.py measures what it says, and refuses what it cannot read.

The gate's job is to not let a harness's claim stand in for evidence. So the instrument that turns a
gesture into a verdict gets the same treatment as the app: a press that changed nothing must read as
changed nothing, a screen with no button must say so, and a frame that cannot be parsed must be its own
outcome rather than a quiet zero.

Usage: button-frame-selftest.py
Exit 0 = every case behaved, 1 = one did not.
"""
import os
import struct
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.join(os.path.dirname(HERE), "button-frame.py")
FAILS = 0


def check(name, ok, detail=""):
    global FAILS
    if ok:
        print("PASS %s" % name)
    else:
        print("FAIL %s%s" % (name, (" - " + detail) if detail else ""))
        FAILS += 1


def run(args):
    p = subprocess.run([sys.executable, TOOL] + args, capture_output=True, text=True)
    return p.returncode, p.stdout + p.stderr


def raw(path, w, h, pixel):
    """A screencap-shaped file: 12-byte header then w*h RGBA pixels from a function."""
    with open(path, "wb") as f:
        f.write(struct.pack("<III", w, h, 1))
        for y in range(h):
            for x in range(w):
                r, g, b = pixel(x, y)
                f.write(bytes((r, g, b, 255)))


def main():
    with tempfile.TemporaryDirectory() as tmp:
        dump = os.path.join(tmp, "ui.xml")
        with open(dump, "w", encoding="utf-8") as f:
            f.write('<hierarchy><node text="Paste" bounds="[10,10][20,20]"/>'
                    '<node text="Get formats" bounds="[40,100][400,200]"/>'
                    '<node text="" bounds="[0,0][1,1]"/></hierarchy>')
        code, out = run(["bounds", dump])
        check("bounds finds the primary button by its own label",
              code == 0 and out.strip() == "40 100 400 200 Get formats", "got %r" % out.strip())

        with open(dump, "w", encoding="utf-8") as f:
            f.write('<hierarchy><node text="Paste" bounds="[10,10][20,20]"/></hierarchy>')
        code, out = run(["bounds", dump])
        check("a screen with no primary button says so instead of guessing",
              out.strip() == "0 0 0 0 none", "got %r" % out.strip())

        code, out = run(["bounds", os.path.join(tmp, "missing.xml")])
        check("a dump that never landed is its own outcome", "nodump" in out, "got %r" % out.strip())

        # Two frames of the same 60x40 screen; inside the box [10,10][50,30] the second is darker.
        rest = os.path.join(tmp, "rest.raw")
        down = os.path.join(tmp, "down.raw")
        raw(rest, 60, 40, lambda x, y: (200, 220, 210))
        raw(down, 60, 40, lambda x, y: (120, 140, 130) if (10 <= x < 50 and 10 <= y < 30) else (200, 220, 210))
        code, out = run([rest, down, "10", "10", "50", "30"])
        changed = [l for l in out.splitlines() if l.startswith("CHANGED")]
        darkened = [l for l in out.splitlines() if l.startswith("DARKENED")]
        frac = float(changed[0].split()[1]) if changed else -1
        check("a press that darkened the face reads as changed", code == 0 and frac > 0.99, "changed=%r out=%r" % (frac, out))
        if darkened:
            a, b = [float(v) for v in darkened[0].split()[1:3]]
            check("and the measurement says it darkened", b < a, "rest %.4f down %.4f" % (a, b))
        else:
            check("and the measurement says it darkened", False, "no DARKENED line")

        same = os.path.join(tmp, "same.raw")
        raw(same, 60, 40, lambda x, y: (200, 220, 210))
        code, out = run([rest, same, "10", "10", "50", "30"])
        frac = float([l for l in out.splitlines() if l.startswith("CHANGED")][0].split()[1])
        check("two identical frames read as unchanged, not as a press", code == 0 and frac == 0.0, "changed=%r" % frac)

        # A press outside the box must not be counted as a press on the button.
        outside = os.path.join(tmp, "outside.raw")
        raw(outside, 60, 40, lambda x, y: (120, 140, 130) if (y >= 30) else (200, 220, 210))
        code, out = run([rest, outside, "10", "10", "50", "30"])
        frac = float([l for l in out.splitlines() if l.startswith("CHANGED")][0].split()[1])
        check("a change outside the button's rectangle is not counted", code == 0 and frac == 0.0, "changed=%r" % frac)

        truncated = os.path.join(tmp, "short.raw")
        with open(truncated, "wb") as f:
            f.write(struct.pack("<III", 60, 40, 1) + b"\x00" * 100)
        code, out = run([rest, truncated, "10", "10", "50", "30"])
        check("a frame that cannot be parsed is NOT MEASURED, not a zero",
              code == 2 and "COULD-NOT-MEASURE" in out, "code=%d out=%r" % (code, out))

        code, out = run([rest, down, "50", "10", "50", "30"])
        check("an empty rectangle is refused rather than scored", code == 2, "code=%d out=%r" % (code, out))

    print("SELFTEST RESULT %d case(s) failed" % FAILS)
    return 1 if FAILS else 0


if __name__ == "__main__":
    sys.exit(main())

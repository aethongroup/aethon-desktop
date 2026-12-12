#!/usr/bin/env python3
"""Is this layout line a portrait reading, and may a portrait row judge it?

Why this exists. On run 48911928535 the ORION portrait row asked for a 390x844 override and then judged a
window that laid out 798x390 - landscape, and 798 is 844 minus the 46 px notch inset the same file documents
elsewhere, so the display had not finished rotating when wm size changed, or the line it judged was printed
before the change. It reported FAIL, which is indistinguishable from a real defect in the shell: the lane had
to work out from the numbers that the shell was not implicated, and its own clipping checks were 0 failing at
both phone sizes in both themes.

So this is a measurement rule rather than a special case: a row may only judge a line whose height is greater
than its width. A landscape line offered to a portrait row is NOT MEASURED, with the rotation that was read
and the line that was seen, and it is never a pass and never a FAIL. The verdict about the product - the
desktop grid at a phone width - is a different question, asked by the caller once it has a portrait line to
ask it about.

Three endings, and they are not the same news:
  0  the line is portrait: the row may judge it
  3  the line is not portrait, or carries no readable width and height, so nothing was measured
  1  is never returned. A landscape reading is a fact about the display, not about the app, and a tool that
     can only say "not measured" for it cannot be quoted as evidence that the app is broken.

Usage:
  portrait-verdict.py --size 390x844 --layout "layout= w=390 h=844 sw=390" --rotation portrait
  portrait-verdict.py --self-test
"""
import argparse
import re
import sys


def field(line, name):
    """The value of name= in a layout line, or None.

    The line the app prints has no space after `layout=`: it reads `layout=w=798 sw=798 h=390 sh=390 ua=desktop`,
    which is why run.sh's own lf() strips that prefix and then matches at a token boundary. A bare w= also
    matches inside sw=390, so the match is on whole tokens - the first version of this used a whitespace
    boundary and reported a real 798x390 line as "no readable width and height", which was wrong in the one
    message that exists to say what was seen."""
    s = line or ''
    if s.startswith('layout='):
        s = s[len('layout='):]
    for tok in s.split():
        if tok.startswith(name + '='):
            v = tok[len(name) + 1:]
            return int(v) if v.isdigit() else None
    return None


def verdict(size, line, rotation):
    """(exit_code, message). The only place the rule lives, so the self-test drives the same path the run does."""
    if not line:
        return 3, (f"NOT MEASURED: no layout line arrived at {size}, so the rotation reads {rotation or 'unknown'} "
                   f"and nothing at this size was judged")
    w, h = field(line, 'w'), field(line, 'h')
    if w is None or h is None:
        return 3, (f"NOT MEASURED: the layout line at {size} carries no readable width and height ({line}), and "
                   f"the rotation reads {rotation or 'unknown'}, so nothing at this size was judged")
    if h <= w:
        # 798x390 at a 390x844 request is the case that produced a false FAIL: the display had not finished
        # rotating. Saying so by name is the whole point, because the numbers alone read as a shell defect.
        return 3, (f"NOT MEASURED: the only layout line at {size} is {w}x{h}, which is not portrait, and the "
                   f"rotation reads {rotation or 'unknown'}. A landscape reading is not a verdict about a "
                   f"portrait row, so nothing at this size was judged - if the display is still turning, run "
                   f"this row again rather than reading this as a pass or a failure")
    return 0, f"PASS: the page laid out {w}x{h} CSS px at {size}, which is portrait"


def self_test():
    """Every case drives verdict(), the function the run calls: a fixture for a function the production path
    never calls is not a fixture for the production path."""
    cases = [
        # (label, size, line, rotation, want_code)
        # The exact shape the app prints, no space after layout=: the first fixture used a space and hid a
        # parser bug that reported a real landscape line as unreadable.
        ("a landscape reading offered to a portrait row", '390x844', 'layout=w=798 sw=798 h=390 sh=390 ua=desktop', 'landscape', 3),
        ("a portrait reading", '390x844', 'layout=w=390 sw=390 h=844 sh=844 ua=mobile', 'portrait', 0),
        ("no line at all", '390x844', '', 'landscape', 3),
        ("a line with no height", '390x844', 'layout= w=390', 'portrait', 3),
        ("the notch width on a turned display", '390x844', 'layout=w=798 sw=798 h=390 sh=390 ua=desktop', 'portrait', 3),
        ("a square line is not portrait either", '360x800', 'layout= w=400 h=400', 'portrait', 3),
    ]
    bad = 0
    for label, size, line, rot, want in cases:
        code, msg = verdict(size, line, rot)
        if code != want:
            print(f"FAIL: {label} returned {code}, expected {want} ({msg})")
            bad = 1
        elif code == 3 and 'NOT MEASURED' not in msg:
            print(f"FAIL: {label} exited 3 without saying NOT MEASURED ({msg})")
            bad = 1
        elif code == 3 and rot and rot not in msg:
            print(f"FAIL: {label} did not print the rotation it read ({msg})")
            bad = 1
        elif code == 1:
            print(f"FAIL: {label} returned 1 - a landscape reading must never be a verdict about the app")
            bad = 1
        else:
            print(f"PASS {label} -> {code}")
    if bad:
        return 1
    print("portrait-verdict self-test: a landscape line, a missing line, an unreadable line and a square line are "
          "all NOT MEASURED with the rotation named, and a portrait line is the only thing that may be judged")
    return 0


def main(argv):
    ap = argparse.ArgumentParser(add_help=True)
    ap.add_argument('--size')
    ap.add_argument('--layout', default='')
    ap.add_argument('--rotation', default='')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args(argv)
    if a.self_test:
        return self_test()
    if not a.size:
        print("COULD-NOT-RUN: --size is required, so no row was judged")
        return 3
    code, msg = verdict(a.size, a.layout, a.rotation)
    print(msg)
    return code


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))

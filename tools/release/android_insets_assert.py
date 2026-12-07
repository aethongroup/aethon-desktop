#!/usr/bin/env python3
"""Assert the wrapper's own safe-area line.

The Android wrapper logs exactly one line from SentrixInsets:

  insets status=<bool> nav=<bool> ime=<n> navBottom=<n> gesture=<n> cutoutTop=<n> cutoutLeft=<n> cutoutRight=<n> padBottom=<n>

This checks the line exists, carries every field, and that the bottom padding the app applied is the
largest of the keyboard, the navigation bar and the gesture area - the rule the app is meant to
follow. Exit 0 pass, 1 fail, 2 NOT MEASURED (no line at all).

Optional second argument: the display density in dpi, used only to print the insets in dp.
"""
import re
import sys

FIELDS = ["status", "nav", "ime", "navBottom", "gesture", "cutoutTop", "cutoutLeft", "cutoutRight", "padBottom"]


def main():
    if len(sys.argv) < 2:
        print("usage: android_insets_assert.py <insets log> [density_dpi]")
        return 2
    raw = open(sys.argv[1], encoding="utf-8", errors="replace").read()
    lines = [ln for ln in raw.splitlines() if "insets status=" in ln]
    if not lines:
        print("NOT MEASURED: the app never logged a safe-area line, so the insets were not measured at all")
        return 2
    if len(lines) > 1:
        print("FAIL: the app logged " + str(len(lines)) + " safe-area lines; the gate needs exactly one")
        return 1
    line = lines[0][lines[0].index("insets status="):].strip()
    print("line " + line)
    vals = {}
    for f in FIELDS:
        m = re.search(r"\b" + f + r"=(\S+)", line)
        if not m:
            print("FAIL: the safe-area line has no " + f + " field")
            return 1
        vals[f] = m.group(1)
    try:
        ime, navb, gest, pad = int(vals["ime"]), int(vals["navBottom"]), int(vals["gesture"]), int(vals["padBottom"])
        cut = int(vals["cutoutTop"])
    except ValueError:
        print("FAIL: the safe-area line does not carry numbers where it must: " + line)
        return 1
    want = max(ime, navb, gest)
    if pad != want:
        print("FAIL: padBottom is " + str(pad) + " but the largest of ime/navBottom/gesture is " + str(want))
        return 1
    if cut < 0 or ime < 0 or navb < 0 or gest < 0:
        print("FAIL: a negative inset appeared: " + line)
        return 1
    if len(sys.argv) > 2:
        try:
            dpi = float(sys.argv[2])
            if dpi > 0:
                k = 160.0 / dpi
                print("dp top=" + str(round(cut * k, 2)) + " bottom=" + str(round(pad * k, 2)) + " (density " + str(int(dpi)) + " dpi)")
        except ValueError:
            pass
    print("INSETS PASS: padBottom=" + str(pad) + " is the largest of ime=" + str(ime) + " navBottom=" + str(navb) + " gesture=" + str(gest) + ", cutoutTop=" + str(cut))
    return 0


if __name__ == "__main__":
    sys.exit(main())

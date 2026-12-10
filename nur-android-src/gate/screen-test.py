#!/usr/bin/env python3
"""Planted proof for screen.py's chooser, because the chooser has now been wrong twice.

First it picked a node labelled "Close" as the first story card, so the audio row tapped its way out of
the page. Then the fix - accept an unlabelled clickable node - would have picked that same Close control
the first time an overlay was up, this time without a label to give it away. So the rule is a card has to
clear a floor on its own area, and the drive closes an overlay before it looks for a card.

Every case below is a dump, and the last one is the case that broke it: a Close control and a story card
on the same screen, where the answer has to be the card.

    python3 nur-android-src/gate/screen-test.py     exit 0 only if every planted dump reads right
"""
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SCREEN = os.path.join(HERE, "screen.py")

# A real dump always carries the window's own full-screen container, and screen.py measures the body
# from the tallest node it sees. Without it these planted dumps would be a 900-pixel-tall "screen" and
# every card would look like it ran off the bottom - which is a fault in the fixture, not in the chooser.
ROOT = ('<node class="android.widget.FrameLayout" text="" clickable="false" '
        'bounds="[0,0][1080,1920]" />')
CARD = ('<node class="android.view.View" text="" clickable="true" '
        'bounds="[40,300][1040,900]" />')
CLOSE = ('<node class="android.widget.Button" text="Close" clickable="true" '
         'bounds="[900,60][1060,180]" />')
SCRIM = ('<node class="android.view.View" text="" clickable="true" '
         'bounds="[0,0][1080,1920]" />')
LABELLED = ('<node class="android.view.View" text="قصة آدم" clickable="true" '
            'bounds="[40,300][1040,900]" />')
TAB = ('<node class="android.widget.Button" text="Home" clickable="true" '
       'bounds="[0,1800][360,1920]" />')

CASES = [
    # name, nodes, mode, expected substring ("" means the chooser must print nothing)
    ("a card behind a Close control", CARD + CLOSE, "--first-card", "540 600"),
    ("the Close control on its own", CLOSE, "--first-card", ""),
    ("a labelled card", LABELLED, "--first-card", "540 600"),
    ("a card and a bottom tab", CARD + TAB, "--first-card", "540 600"),
    ("an overlay's scrim over the page", SCRIM + CLOSE + CARD, "--dismiss", "Close"),
    ("no text and no clickable region", TAB, "--first-card", ""),
]


def run(nodes, mode):
    with tempfile.NamedTemporaryFile("w", suffix=".xml", delete=False, encoding="utf-8") as f:
        f.write('<hierarchy rotation="0">' + ROOT + nodes + "</hierarchy>")
        path = f.name
    try:
        out = subprocess.run([sys.executable, SCREEN, mode, path],
                             capture_output=True, text=True).stdout.strip()
    finally:
        os.unlink(path)
    return out


def main():
    bad = 0
    for name, nodes, mode, want in CASES:
        got = run(nodes, mode)
        if want == "":
            ok = got == ""
            why = "printed %r and should have printed nothing" % got if not ok else ""
        else:
            ok = want in got
            why = "printed %r and should have named %r" % (got, want) if not ok else ""
        print("  %-42s %-14s %s%s" % (name, mode, "ok" if ok else "FAIL", "" if ok else " - " + why))
        if not ok:
            bad += 1
    print("--- %d planted dump(s), %d wrong" % (len(CASES), bad))
    if bad:
        print("VERDICT FAIL [screen chooser] %d of %d planted dumps read wrong" % (bad, len(CASES)))
        return 1
    print("VERDICT PASS [screen chooser] every planted dump read right: a card is a region, and a "
          "dismissive control is never one")
    return 0


if __name__ == "__main__":
    sys.exit(main())

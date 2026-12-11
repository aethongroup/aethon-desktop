#!/usr/bin/env python3
"""Planted proof for screen.py's chooser, because the chooser has now been wrong three times.

First it picked a node labelled "Close" as the first story card, so the audio row tapped its way out of
the page. Then the fix - accept an unlabelled clickable node - would have picked that same Close control
the first time an overlay was up, this time without a label to give it away. So the rule is a card has to
clear a floor on its own area, and the drive closes an overlay before it looks for a card.

Third, on run 48513232697, the play chooser took a clickable node with no area at the top-left corner,
tapped 0,0, and the row reported a press that never happened. So a tap target has to clear a fingertip
floor, and the two cases at the end are that failure: a zero-area skip control above a real play button,
and the same control alone.

    python3 nur-android-src/gate/screen-test.py     exit 0 only if every planted dump reads right
"""
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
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
# The failure on run 48513232697: a clickable node with no area at the top-left corner, labelled with a
# skip control, and the play chooser tapped it and reported a press at 0,0 that never happened.
ZERO_SKIP = ('<node class="android.view.View" text="\u062a\u062e\u0637\u064e\u0651" clickable="true" '
             'bounds="[0,0][0,0]" />')
PLAY_BTN = ('<node class="android.widget.Button" text="\u062a\u0634\u063a\u064a\u0644" clickable="true" '
            'bounds="[400,900][700,1000]" />')
# Android's own "isn't responding" dialog, which the chooser read as a page on 10 Dec: it took the
# dialog's "Close app" button for a story card, tapped it, and killed the app in the middle of the audio
# row. Its button is labelled "Close app", not "Close", which is how it got past an exact-match rule.
ANR_TITLE = ('<node class="android.widget.TextView" text="\u0646\u0648\u0631 isn\'t responding" '
             'clickable="false" bounds="[133,759][947,832]" />')
ANR_CLOSE = ('<node class="android.widget.Button" text="Close app" clickable="true" '
             'bounds="[70,871][1010,997]" />')
ANR_WAIT = ('<node class="android.widget.Button" text="Wait" clickable="true" '
            'bounds="[70,997][1010,1123]" />')
# Run 48579307522: the audio row's card chooser took a nav label - "القرآن" at 542,1233 - for a story
# card, opened it, and then reported about audio on a screen that was never a story. A label is not a
# card however high it sits, so the story-card rule has no text fallback at all.
NAV_LABEL = ('<node class="android.widget.TextView" text="\u0627\u0644\u0642\u0631\u0622\u0646" '
             'clickable="false" bounds="[40,300][1040,400]" />')
STORY_REGION = ('<node class="android.widget.Button" text="\u0642\u0635\u0629 \u0622\u062f\u0645" '
                'clickable="true" resource-id="app/story-card-1" bounds="[40,300][1040,900]" />')
# The same run's other miss: with no play control named on the screen, the fallback pressed "English"
# at 381,171 - the language toggle. On the audio row an unnamed control is not pressed at all.
GENERIC_UPPER = ('<node class="android.view.View" text="" clickable="true" '
                 'bounds="[200,300][800,500]" />')
PLAY_ALL = ('<node class="android.widget.Button" text="\u0627\u0633\u062a\u0645\u0639 '
            '\u0644\u0644\u0642\u0635\u0629 \u00b7 04:12" clickable="true" '
            'resource-id="app/playAll" bounds="[400,900][700,1000]" />')

# Run 48663065620: the card chooser took the largest clickable region on the unscrolled home screen -
# the Quran feature tile at 542,1233 - opened the surah index, found no play control there and reported
# NOT MEASURED. The tile is a real region; it is just not a story. The stories list is below the fold,
# so the route is to scroll to it, and the rule is that only a node the page names as a story card is
# pressed.
TILE = ('<node class="android.widget.Button" text="\u0627\u0644\u0642\u0631\u0622\u0646 '
        '\u0627\u0644\u0643\u0631\u064a\u0645" clickable="true" resource-id="app/tile-quran" '
        'bounds="[40,1100][1040,1400]" />')
STORY_LOW = ('<node class="android.widget.Button" text="\u0642\u0635\u0629 \u0646\u0648\u062d" '
             'clickable="true" resource-id="app/story-card-7" bounds="[40,1400][1040,1600]" />')

# The Quran route the story row never took: run 48663065620 tapped the tile at 542,1233, reached the
# surah index and stopped, so no ayah was ever pressed. These are the three targets that route needs,
# taken from that run's own dumps (audio-home.xml, audio-story.xml).
QURAN_TILE_FX = ('<node class="android.widget.Button" text="\u0627\u0644\u0642\u0631\u0622\u0646 '
                 '\u0627\u0644\u0643\u0631\u064a\u0645 \u0661\u0661\u0664 \u0633\u0648\u0631\u0629" '
                 'clickable="true" bounds="[42,1131][1042,1336]" />')
QURAN_LABEL = ('<node class="android.widget.TextView" text="\u0627\u0644\u0642\u0631\u0622\u0646 '
               '\u0627\u0644\u0643\u0631\u064a\u0645" clickable="false" bounds="[42,286][1042,391]" />')
SURAH_1 = ('<node class="android.widget.Button" text="1 \u0633\u064f\u0648\u0631\u064e\u0629\u064f '
           '\u0671\u0644\u0652\u0641\u064e\u0627\u062a\u0650\u062d\u064e\u0629\u0650 7 \u0622\u064a\u0629" '
           'clickable="true" bounds="[42,813][1042,1002]" />')
SURAH_2 = ('<node class="android.widget.Button" text="2 \u0633\u064f\u0648\u0631\u064e\u0629\u064f '
           '\u0627\u0644\u0628\u064e\u0642\u064e\u0631\u064e\u0629\u0650 286 \u0622\u064a\u0629" '
           'clickable="true" bounds="[42,1013][1042,1202]" />')
AYAH_BTN = ('<node class="android.widget.Button" text="00:12" clickable="true" '
            'bounds="[860,700][1040,780]" />')
AYAH_TEXT = ('<node class="android.widget.TextView" text="\u0628\u0650\u0633\u0652\u0645\u0650 '
             '\u0627\u0644\u0644\u0647\u0650" clickable="false" bounds="[42,300][1040,700]" />')

# Rebuilt from run 48663065620's own dump (audio-home.xml), not from the page's source. The tile and the
# heading below are that dump's nodes verbatim - same class, same text, same empty resource-id - with only
# the bounds rewritten to place them on the glass. This matters because the first version of this rule was
# built from app.js, where a story card is `<button class="story-card">`, and planted a fixture carrying
# resource-id="app/story-card-7": a shape uiautomator never produces, since it exposes a web element's HTML
# id in resource-id and its HTML class never. Run 48673859422 then found 33 text nodes of a real home page
# and matched none of them. The card below is the one shape I could not take from a dump - no run has ever
# dumped a scrolled home page - so it is built to the markup's real shape: a Button, no resource-id.
TILE_REAL = ('<node class="android.widget.Button" text="\u0627\u0644\u0642\u0631\u0622\u0646 '
             '\u0627\u0644\u0643\u0631\u064a\u0645 \u0661\u0661\u0664 \u0633\u0648\u0631\u0629" '
             'clickable="true" resource-id="" bounds="[42,1131][1042,1336]" />')
HEAD_REAL = ('<node class="android.widget.TextView" text="\u0627\u0644\u0642\u0635\u0635" '
             'clickable="false" resource-id="" bounds="[0,0][0,0]" />')
HEAD_GLASS = HEAD_REAL.replace('[0,0][0,0]', '[42,300][1042,380]')
HEAD_MID = HEAD_REAL.replace('[0,0][0,0]', '[42,900][1042,980]')
CARD_REAL = ('<node class="android.widget.Button" text="\u0622\u062f\u0645 \u0623\u0628\u0648 '
             '\u0627\u0644\u0628\u0634\u0631" clickable="true" resource-id="" '
             'bounds="[42,600][1042,900]" />')
CARD_LOW = CARD_REAL.replace('[42,600][1042,900]', '[42,1100][1042,1400]')
TILE_MID = TILE_REAL.replace('[42,1131][1042,1336]', '[42,400][1042,700]')

# Safe area: the window reserves a band for the status bar and the navigation bar, and the page's own
# text has to stay inside what is left. These three carry the shapes that matter - inside, above, below.
INSIDE_TEXT = ('<node class="android.widget.TextView" text="\u0627\u0644\u0642\u0635\u0635" '
               'clickable="false" resource-id="" bounds="[42,400][1042,480]" />')
ABOVE_TEXT = INSIDE_TEXT.replace('[42,400][1042,480]', '[42,10][1042,60]')
BELOW_TEXT = INSIDE_TEXT.replace('[42,400][1042,480]', '[42,1880][1042,1910]')
LEFT_TEXT = INSIDE_TEXT.replace('[42,400][1042,480]', '[-40,400][300,480]')

THEME_BTN = ('<node class="android.widget.Button" text="\u0627\u0644\u0645\u0638\u0647\u0631" '
             'clickable="true" resource-id="themeBtn" bounds="[63,112][181,231]" />')
AR_PAGE = ('<node class="android.widget.TextView" text="\u0627\u0644\u0642\u0635\u0635" '
           'clickable="false" resource-id="" bounds="[42,400][1042,480]" />'
           '<node class="android.widget.Button" text="\u0627\u0644\u0645\u0638\u0647\u0631" '
           'clickable="true" resource-id="themeBtn" bounds="[63,112][181,231]" />')
EN_PAGE = ('<node class="android.widget.TextView" text="Stories" clickable="false" resource-id="" '
           'bounds="[42,400][1042,480]" />'
           '<node class="android.widget.Button" text="Theme" clickable="true" resource-id="themeBtn" '
           'bounds="[63,112][181,231]" />')

CASES = [
    # name, nodes, mode, expected substring ("" means the chooser must print nothing)
    ("a card behind a Close control", CARD + CLOSE, "--first-card", "540 600"),
    ("the Close control on its own", CLOSE, "--first-card", ""),
    ("a labelled card", LABELLED, "--first-card", "540 600"),
    ("a card and a bottom tab", CARD + TAB, "--first-card", "540 600"),
    ("an overlay's scrim over the page", SCRIM + CLOSE + CARD, "--dismiss", "Close"),
    ("no text and no clickable region", TAB, "--first-card", ""),
    ("a zero-area skip control above a real play button", ZERO_SKIP + PLAY_BTN, "--play", "550 950 \u062a\u0634\u063a\u064a\u0644 named"),
    ("only a zero-area control on the story screen", ZERO_SKIP, "--play", ""),
    # The ANR dialog: answered with Wait, never read as a page, and never answered by pressing the button
    # that ends the app.
    ("the not-responding dialog: Wait is the control", ANR_TITLE + ANR_CLOSE + ANR_WAIT, "--anr", "Wait"),
    ("the not-responding dialog is not a page", ANR_TITLE + ANR_CLOSE + ANR_WAIT, "--first-card", ""),
    ("a not-responding dialog with no Wait control", ANR_TITLE + ANR_CLOSE, "--anr", "0 0 none"),
    ("a dialog with no Wait control is not a page", ANR_TITLE + ANR_CLOSE, "--first-card", ""),
    ("a real page is not a not-responding dialog", CARD, "--anr", ""),
    # The audio row's two misses on 48579307522, planted so the rule that fixes them has to hold.
    ("a nav label where a story card should be", NAV_LABEL, "--story-card", ""),
    ("a story card region", STORY_REGION, "--story-card",
     "540 600 \u0642\u0635\u0629 \u0622\u062f\u0645 story-card"),
    ("a story screen that names no play control", GENERIC_UPPER, "--play-strict", ""),
    ("a story screen naming playAll", PLAY_ALL, "--play-strict", "550 950"),
    # The unscrolled home screen: a tile is the biggest region on the glass, so the strict rule refuses
    # it and the loose one takes it - which is the defect, planted, so the difference stays visible.
    ("feature tiles only, no stories on the glass", TILE, "--story-card-strict", ""),
    ("the loose rule takes a feature tile", TILE, "--story-card", "540 1250"),
    # The theme and language buttons, named on purpose, and the language counts a switch has to move.
    ("the theme button by its own label", AR_PAGE, "--labelled", "122 171 \u0627\u0644\u0645\u0638\u0647\u0631"),
    ("a label that is not on the page", EN_PAGE, "--labelled", ""),
    ("an Arabic page", AR_PAGE, "--script-count", "arabic=2 latin=0"),
    ("an English page", EN_PAGE, "--script-count", "arabic=0 latin=2"),
    # Safe area geometry, run through screen.py so the row's arithmetic is planted and proved.
    ("text inside the reserved area", INSIDE_TEXT, "--content-box", "violations=0"),
    ("text under the status bar", ABOVE_TEXT, "--content-box", "violations=1"),
    ("text under the navigation bar", BELOW_TEXT, "--content-box", "violations=1"),
    ("text into the left cutout", LEFT_TEXT, "--content-box", "violations=1"),
    # The stories heading is the anchor, because the dump cannot see the class the cards are named by.
    ("the stories heading is below the fold", TILE_REAL + HEAD_REAL, "--story-card-below-heading", ""),
    ("the heading is on the glass and a card is under it", HEAD_GLASS + CARD_REAL,
     "--story-card-below-heading", "542 750"),
    ("a bigger region above the heading is not a card", TILE_MID + HEAD_MID + CARD_LOW,
     "--story-card-below-heading", "542 1250"),
    ("the heading is on the glass with nothing under it", HEAD_GLASS,
     "--story-card-below-heading", ""),
    # The Quran route: a tile is a target when the row names it, a surah row is a numbered region, and
    # an ayah's listen button is the only node whose whole label is a duration.
    ("the Quran tile on the home screen", QURAN_TILE_FX, "--quran-tile", "542 1233"),
    ("the Quran heading is not the tile", QURAN_LABEL, "--quran-tile", ""),
    ("the first surah row on the index", SURAH_1 + SURAH_2, "--surah-row", "542 907 1 "),
    ("an ayah's listen button", AYAH_TEXT + AYAH_BTN, "--ayah-play", "950 740 00:12"),
    ("ayah text is not a listen button", AYAH_TEXT, "--ayah-play", ""),
    ("a story card below the tiles", TILE + STORY_LOW, "--story-card-strict",
     "540 1500 \u0642\u0635\u0629 \u0646\u0648\u062d story-card"),
]


def run(nodes, mode):
    with tempfile.NamedTemporaryFile("w", suffix=".xml", delete=False, encoding="utf-8") as f:
        f.write('<hierarchy rotation="0">' + ROOT + nodes + "</hierarchy>")
        path = f.name
    try:
        extra = ["24", "48", "0", "0"] if mode == "--content-box" else (
            ["\u0627\u0644\u0645\u0638\u0647\u0631"] if mode == "--labelled" else [])
        out = subprocess.run([sys.executable, SCREEN, mode, path] + extra,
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

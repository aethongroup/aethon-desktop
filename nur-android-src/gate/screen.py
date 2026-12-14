#!/usr/bin/env python3
"""Read a UI dump the way a driver needs it: what the screen is, what to tap, and what changed.

Three questions, three modes, one parser:

  --signature <dump>   a stable fingerprint of the text on screen, so "did back return to the home
                       page" is a comparison rather than a guess. Prints `n=<texts> sha=<8 hex>`.
  --first-card <dump>  the topmost thing worth tapping in the body of the page, as `x y text`.
                       The header and the bottom bar are excluded by geometry, not by name.
  --story-card <dump>  a story card and nothing else: a large clickable region in the body, with one
                       whose class or id names a story card winning over any other. No text fallback -
                       a nav label is not a card, and a row that opened one measured nothing.
  --story-card-below-heading <dump>
                       the first story card under the stories heading ("القصص"), on the glass. The dump
                       exposes a web element's HTML id but never its HTML class, so a card whose only
                       name is class="story-card" is invisible to a class rule - run 48673859422's look
                       1 saw 33 text nodes of a real home page and matched none. The heading is real
                       text, the cards sit under it, and the feature tiles sit above it, so the tile
                       that won on 48663065620 cannot win here.
  --story-card-strict <dump>
                       only a node the page itself names as a story card, on the glass with real bounds.
                       The home screen's feature tiles are large clickable regions too, so on an
                       unscrolled page the loose rule takes the Quran tile - which is exactly what
                       run 48663065620 did before it reported about audio on a surah index.
  --play <dump>        a play control if the page names one, otherwise the first tappable control in
                       the upper third, as `x y text`.
  --labelled <dump> <text>
                       the first clickable node whose whole label is the text given, with real bounds.
                       For a control the row names on purpose (the theme button, the language button),
                       where a text match is the point rather than a guess at what a card is.
  --script-count <dump>
                       how many text nodes are Arabic and how many are Latin, as `arabic=N latin=M`. A
                       language switch has to move both numbers, and a page that only swapped one label
                       would move neither.
  --content-box <dump> <top> <bottom> <left> <right>
                       every text node that reaches into the area the window reserved for the system
                       bars and the cutout, as `violations=N` and the offenders. The reserved numbers
                       are the app's own (its insets line), and the bounds are screen pixels, so this
                       compares the page's content with the space it said it left - not with a guess
                       about where the bars are.
  --quran-tile <dump>  the Quran feature tile on the home screen: the one node whose text opens with
                       "القرآن الكريم" and has real bounds. Run 48663065620's audio row took it for a
                       story card, which is why the story rule is strict; this is the row that wants it.
  --surah-row <dump>   the first surah row on the index, a numbered clickable region on the glass.
  --ayah-play <dump>   an ayah's own listen button: the only node on a surah screen whose whole text
                       is a duration (mm:ss), with real bounds. Nothing else is pressed.
  --play-strict <dump> a control the page itself names as play, and nothing else. No fallback: on a
                       story page the controls are #playAll ("استمع للقصة · mm:ss") and #playBtn
                       (aria-label "تشغيل" or "إيقاف"), and if neither is there nothing is pressed.

Nothing here decides a verdict. It reports what is on screen so the gate can assert on it, and it
prints nothing (and exits 0) when it cannot answer, so the caller says NOT MEASURED rather than
reading an empty string as a result.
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
import hashlib
import re
import sys
import xml.etree.ElementTree as ET

PLAY_WORDS = ("play", "استمع", "تشغيل", "سماع", "▶", "ابدأ")
# A dismissive control is never the thing to open. On 10 Dec the drive tapped a node labelled "Close"
# as the first story card, so nothing opened, the audio probe never fired and the row reported NOT
# MEASURED for a page that was fine - a chooser that picks the way out of the page is not a chooser.
DISMISS_WORDS = ("close", "إغلاق", "اغلاق", "cancel", "إلغاء", "الغاء", "×", "✕")
# Android's own "isn't responding" dialog is not a page. On 10 Dec the card chooser took its "Close app"
# button for a story card, tapped it, and killed the app in the middle of the audio row - the row then
# reported NOT MEASURED for a page that had been fine, and the process restart it caused confused every
# reading after it. The dialog is recognised by its own sentence and answered with Wait, which is what a
# person does; "Close app" is never a control this drive presses.
ANR_WORDS = ("isn't responding", "is not responding", "لا يستجيب", "لا تستجيب")
WAIT_WORDS = ("wait", "انتظار", "انتظر")


def parse(path):
    root = ET.parse(path).getroot()
    nodes = []
    height = 0
    for n in root.iter("node"):
        box = bounds(n)
        if not box:
            continue
        height = max(height, box[3])
        text = (n.get("text") or "").strip() or (n.get("content-desc") or "").strip()
        nodes.append(
            {
                "text": text,
                "id": (n.get("resource-id") or "").split("/")[-1],
                "class": n.get("class") or "",
                "clickable": (n.get("clickable") or "") == "true",
                "box": box,
            }
        )
    return nodes, height


def bounds(n):
    b = n.get("bounds") or ""
    try:
        l, t = b.split("][")[0].strip("[").split(",")
        r, bo = b.split("][")[1].strip("]").split(",")
        return int(l), int(t), int(r), int(bo)
    except Exception:
        return None


def centre(box):
    l, t, r, bo = box
    return (l + r) // 2, (t + bo) // 2


def signature(nodes):
    texts = sorted({n["text"] for n in nodes if n["text"]})
    digest = hashlib.sha1("\n".join(texts).encode("utf-8")).hexdigest()[:8]
    return f"n={len(texts)} sha={digest}"


def in_body(node, height):
    """Below the header and above the bottom bar, so a card is not the title and not a tab."""
    top = node["box"][1]
    bottom = node["box"][3]
    return top >= height * 0.12 and bottom <= height * 0.88


def area_of(n):
    l, t, r, b = n["box"]
    return max(0, r - l) * max(0, b - t)


# A tap target smaller than a fingertip is not a control: a node whose box is [0,0][0,0] is an overlay
# with no area, and its centre is the top-left corner of the screen. The card chooser learned this on
# 10 Dec ("a card is a region, not a label"); the play chooser learned it the same day, by tapping one
# at 0,0 and reporting a press that never happened.
MIN_TAP_AREA = 24 * 24


def first_card(nodes, height):
    """The thing worth opening, chosen by a signal a dialog's Close control cannot satisfy.

    "Unlabelled and clickable" alone is not a signal: on 10 Dec the chooser picked a node labelled
    "Close" as the first story card, and the one-line fix for that - accept an unlabelled clickable
    node - would pick the same control again the first time an overlay is up, this time without even
    a label to give it away. So a card has to clear a floor on its own area as well: a story card
    takes a real part of the screen, a dialog's corner button never does.
    """
    if not nodes:
        return None
    # A screen showing Android's "isn't responding" dialog has no card on it, whatever its text says:
    # the dialog's own title was being handed back as the card on 10 Dec.
    if any(any(w in (n["text"] or "").lower() for w in ANR_WORDS) for n in nodes):
        return None
    width = max(n["box"][2] for n in nodes) or 1
    screen = float(max(width, 1) * max(height, 1))
    big = [
        n
        for n in nodes
        if n["clickable"]
        and in_body(n, height)
        and not n["class"].endswith("EditText")
        and not says_dismiss(n["text"])
        and area_of(n) >= screen * 0.03
    ]
    if big:
        # Largest first, then highest on the page: the card is the region, not the word inside it.
        big.sort(key=lambda n: (-area_of(n), n["box"][1]))
        return big[0]
    # Nothing large and clickable - a page that draws its cards as plain text still has to answer, so
    # the old rule stands as the fallback, with the dismissive labels still excluded.
    labelled = [
        n
        for n in nodes
        if n["text"]
        and in_body(n, height)
        and not n["class"].endswith("EditText")
        and not says_dismiss(n["text"])
    ]
    if not labelled:
        return None
    labelled.sort(key=lambda n: (0 if n["clickable"] else 1, n["box"][1]))
    return labelled[0]


STORY_CARD_NAMES = ("story-card", "storycard", "story_card", "storycarditem")
STOP_WORDS = ("إيقاف", "ايقاف", "pause", "stop")


def story_card(nodes, height, strict=False):
    """The story card itself, or nothing.

    On run 48579307522 the audio row opened "القرآن" at 542,1233 - a nav or label node, not a card -
    then went on to press something and report about audio on a screen that was never a story. The
    nearest word is not a card, so this mode has one rule and no text fallback: a card is a large
    clickable region in the body of the page, and one whose class or id names a story card wins over
    any other region on the screen. When there is none it prints nothing and the row says so.
    """
    if not nodes:
        return None
    if any(any(w in (n["text"] or "").lower() for w in ANR_WORDS) for n in nodes):
        return None
    width = max(n["box"][2] for n in nodes) or 1
    screen = float(max(width, 1) * max(height, 1))
    big = [
        n
        for n in nodes
        if n["clickable"]
        and in_body(n, height)
        and not n["class"].endswith("EditText")
        and not says_dismiss(n["text"])
        and area_of(n) >= screen * 0.03
    ]
    if not big:
        return None
    named = [
        n
        for n in big
        if any(w in (n["class"] or "").lower() or w in (n.get("id") or "").lower()
               for w in STORY_CARD_NAMES)
    ]
    if strict:
        # Nothing but a node the page names as a story card. The home screen draws its feature tiles as
        # large clickable regions as well - on run 48663065620 the largest one was the Quran tile at
        # 542,1233 - so on a page that has not been scrolled to the stories list, "the biggest region"
        # is a tile that leads away from the stories. When no named card is on the glass the answer is
        # nothing, and the row says NOT MEASURED instead of pressing a tile.
        if not named:
            return None
        named.sort(key=lambda n: (-area_of(n), n["box"][1]))
        return named[0]
    pool = named or big
    pool.sort(key=lambda n: (-area_of(n), n["box"][1]))
    return pool[0]


ARABIC = re.compile(r"[\u0600-\u06ff]")
LATIN = re.compile(r"[A-Za-z]")


def labelled(nodes, text):
    """The first clickable node whose whole label is `text`, on the glass."""
    want = (text or "").strip()
    for n in nodes:
        if (n["clickable"] and area_of(n) >= MIN_TAP_AREA
                and (n["text"] or "").strip() == want):
            return n
    return None


def script_count(nodes):
    """How many text nodes carry Arabic script and how many carry Latin, for a language row."""
    ar = la = 0
    for n in nodes:
        t = n["text"] or ""
        if ARABIC.search(t):
            ar += 1
        if LATIN.search(t):
            la += 1
    return ar, la


def content_violations(nodes, height, top, bottom, left, right, screen_height=0):
    """Text that reaches into the space the window reserved for the bars and the cutout.

    Only nodes that carry text are judged: the page's own container is as tall as the window and would
    always cross every edge. A node that is entirely inside the reserved band is as wrong as one that
    crosses into it, so the test is overlap, not containment.
    """
    width = max((n["box"][2] for n in nodes), default=0) or 1
    # A uiautomator dump is in the coordinates of the app's window, and on API 34 that window already
    # ends where the navigation bar begins: page-native.xml reads [0,0][1080,1794] on a 1080x1920
    # screen with a 126 px nav bar. Subtracting padBottom from that height takes the nav bar out twice,
    # so on run 48889920231 a tile that ends exactly at the window's bottom edge - the correct place
    # for it - was reported as two violations, and the same on the tall screen. The bar is subtracted
    # only when the window really does run under it.
    edge_to_edge = (not screen_height) or height >= screen_height
    floor = height - (bottom if edge_to_edge else 0)
    out = []
    for n in nodes:
        if not (n["text"] or "").strip():
            continue
        l, t, r, b = n["box"]
        if r <= l or b <= t:
            continue
        if t < top or b > floor or l < left or r > width - right:
            out.append(n)
    return out


STORIES_HEADING = "\u0627\u0644\u0642\u0635\u0635"   # "القصص", the stories section heading


def story_card_below_heading(nodes, height):
    """The first story card under the stories heading, when the heading itself is on the glass.

    A dump from uiautomator gives a web element its HTML id in resource-id and the Android class in
    class, so an element named only by class="story-card" cannot be found by name. What the tree does
    carry is the section heading as its own text, and the order of the page: the feature tiles (the
    Quran tile among them) are above that heading and the story cards are below it. So the heading is
    the anchor, and the card is the first clickable region under it that clears the area floor.

    Nothing is returned until the heading is actually on the glass: a heading at [0,0][0,0] means the
    section is below the fold, and the caller's job then is to scroll, not to tap something above it.
    """
    heading = None
    for n in nodes:
        if (not n["clickable"] and (n["text"] or "").strip() == STORIES_HEADING
                and n["box"][3] > n["box"][1] and n["box"][1] >= 0):
            heading = n
            break
    if heading is None:
        return None
    if any(any(w in (n["text"] or "").lower() for w in ANR_WORDS) for n in nodes):
        return None
    width = max(n["box"][2] for n in nodes) or 1
    screen = float(max(width, 1) * max(height, 1))
    under = [
        n
        for n in nodes
        if n["clickable"]
        and in_body(n, height)
        and n["box"][1] >= heading["box"][3]
        and not n["class"].endswith("EditText")
        and not says_dismiss(n["text"])
        and area_of(n) >= screen * 0.03
    ]
    if not under:
        return None
    under.sort(key=lambda n: (-area_of(n), n["box"][1]))
    return under[0]


QURAN_TILE_TEXT = "\u0627\u0644\u0642\u0631\u0622\u0646 \u0627\u0644\u0643\u0631\u064a\u0645"


def quran_tile(nodes, height):
    """The Quran feature tile: the one control whose label opens with its name and which has real bounds.

    This is a target the row names on purpose, not a chooser guessing at what is a story, so a text
    match is the right rule here - and it is what the story row must not do, which is why the two rules
    live side by side.
    """
    for n in nodes:
        if (n["clickable"] and area_of(n) >= MIN_TAP_AREA
                and (n["text"] or "").strip().startswith(QURAN_TILE_TEXT)):
            return n
    return None


def surah_row(nodes, height):
    """The first surah row: a numbered clickable region in the body, on the glass."""
    rows = [
        n
        for n in nodes
        if n["clickable"]
        and in_body(n, height)
        and area_of(n) >= MIN_TAP_AREA
        and re.match(r"^\d+\s", (n["text"] or "").strip())
    ]
    if not rows:
        return None
    rows.sort(key=lambda n: n["box"][1])
    return rows[0]


def ayah_play(nodes, height):
    """An ayah's listen button: a real control whose whole label is the ayah's duration.

    The surah screen draws one per ayah, `<button class="mini-btn js-play" data-i="i">mm:ss</button>`.
    A node whose entire text is mm:ss is that button and nothing else on the screen, so the row presses
    a control a person would press rather than a coordinate that happens to be over the text.
    """
    hits = [
        n
        for n in nodes
        if n["clickable"]
        and in_body(n, height)
        and area_of(n) >= MIN_TAP_AREA
        and re.match(r"^\d{1,3}:\d{2}$", (n["text"] or "").strip())
    ]
    if not hits:
        return None
    hits.sort(key=lambda n: n["box"][1])
    return hits[0]


def says_dismiss(text):
    """A label that is a way out of what is over the page, not a way into the page.

    Exact equality was not enough: the ANR dialog's button is labelled "Close app", which is not the
    string "close", so the chooser that refused a bare "Close" walked straight into it.
    """
    t = (text or "").strip().lower()
    if not t:
        return False
    return any(t == w or t.startswith(w + " ") or t.endswith(" " + w) or (w in t and len(w) > 2)
               for w in DISMISS_WORDS)


def anr_dialog(nodes, height):
    """The Wait control of Android's "isn't responding" dialog, if that is what is on the screen."""
    texts = [(n["text"] or "").lower() for n in nodes if n["text"]]
    if not any(any(w in t for w in ANR_WORDS) for t in texts):
        return None
    waits = [n for n in nodes
             if n["clickable"] and any(w in (n["text"] or "").lower() for w in WAIT_WORDS)]
    return waits[0] if waits else None


def dismiss_control(nodes, height):
    """A control that closes what is over the page, if one is on it. The drive taps this first."""
    for n in nodes:
        if n["text"].strip().lower() in DISMISS_WORDS:
            return n
    return None


def play_control(nodes, height, strict=False):
    """A control that starts the recitation, and which rule found it.

    Run 48513232697 tapped `تخطّى` at 0,0 and reported "pressing play": a node with a zero-area box is
    not a control a person can hit, and a coordinate of zero is not a tap, so the row's tap landed
    nowhere and the page never printed its probe. The chooser now refuses a zero-area node the way the
    card chooser already refuses a zero-area card, and it says which rule it used, because "the first
    tappable thing in the top half" and "the control named play" are different claims.
    """
    named = [
        n
        for n in nodes
        if n["text"]
        and any(w.lower() in n["text"].lower() for w in PLAY_WORDS)
        and area_of(n) >= MIN_TAP_AREA
    ]
    if named:
        # A player bar whose button already reads "إيقاف" is one that is playing: pressing it would
        # pause the recitation the row is trying to start. It is still the control the page named, so
        # it is returned, but a label that starts playback wins over one that stops it.
        named.sort(key=lambda n: (1 if any(w in (n["text"] or "").lower() for w in STOP_WORDS) else 0,
                                  n["box"][1]))
        return named[0], "named"
    if strict:
        # On the audio row the fallback is how "English" at 381,171 - the language toggle - got
        # pressed and reported as play. A control this row cannot name is not a control it presses.
        return None, "none"
    upper = [
        n
        for n in nodes
        if n["clickable"] and area_of(n) >= MIN_TAP_AREA and n["box"][3] <= height * 0.45
    ]
    upper.sort(key=lambda n: n["box"][1])
    if upper:
        return upper[0], "fallback"
    return None, "none"


def main():
    mode, path = sys.argv[1], sys.argv[2]
    try:
        nodes, height = parse(path)
    except Exception as exc:  # an unreadable dump must say so, not look like an empty screen
        print(f"# unreadable dump: {exc}", file=sys.stderr)
        return
    if mode == "--labelled":
        n = labelled(nodes, sys.argv[3] if len(sys.argv) > 3 else "")
        if n:
            x, y = centre(n["box"])
            print(f"{x} {y} {n['text']} labelled")
        return
    if mode == "--script-count":
        ar, la = script_count(nodes)
        print(f"arabic={ar} latin={la}")
        return
    if mode == "--content-box":
        top, bottom, left, right = (int(x) for x in sys.argv[3:7])
        screen_h = int(sys.argv[7]) if len(sys.argv) > 7 else 0
        v = content_violations(nodes, height, top, bottom, left, right, screen_h)
        print(f"violations={len(v)}")
        for n in v[:5]:
            print(f"  {n['box']} {(n['text'] or '')[:40]!r}")
        return
    if mode == "--signature":
        print(signature(nodes))
        return
    if mode == "--dismiss":
        d = dismiss_control(nodes, height)
        if d:
            x, y = centre(d["box"])
            print(f"{x} {y} {d['text']}")
        return
    if mode == "--anr":
        # Nothing on the screen means no dialog. "0 0 none" means a dialog with no Wait control, which
        # the caller must not answer by tapping anything.
        texts = [(n["text"] or "").lower() for n in nodes if n["text"]]
        if not any(any(w in t for w in ANR_WORDS) for t in texts):
            return
        d = anr_dialog(nodes, height)
        if not d:
            print("0 0 none")
            return
        x, y = centre(d["box"])
        print(f"{x} {y} {d['text']}")
        return
    if mode == "--first-card":
        found = first_card(nodes, height)
        why = "card"
    elif mode == "--story-card":
        found = story_card(nodes, height)
        why = "story-card"
    elif mode == "--quran-tile":
        found = quran_tile(nodes, height)
        why = "quran-tile"
    elif mode == "--surah-row":
        found = surah_row(nodes, height)
        why = "surah-row"
    elif mode == "--ayah-play":
        found = ayah_play(nodes, height)
        why = "ayah-play"
    elif mode == "--story-card-below-heading":
        found = story_card_below_heading(nodes, height)
        why = "story-card"
    elif mode == "--story-card-strict":
        found = story_card(nodes, height, strict=True)
        why = "story-card"
    elif mode == "--play-strict":
        found, why = play_control(nodes, height, strict=True)
    else:
        found, why = play_control(nodes, height)
    if not found:
        return
    x, y = centre(found["box"])
    print(f"{x} {y} {found['text']} {why}")


if __name__ == "__main__":
    main()

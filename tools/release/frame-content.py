#!/usr/bin/env python3
"""Is this captured window the app's own content, or a surface that merely is not blank?

A frame that is not blank is not evidence that an app painted: FERRY's splash is a wordmark on a dark
field, and a "not empty" test passes it. On 13 December the Android open check did exactly that and
photographed the splash while reporting PASS. What separates the two is a fact about the app's own page,
and for FERRY that fact is its accent colour: the dial, the plus button and the live rows are drawn in it,
and the splash has none of it.

Measured on the two frames from that night, the same commit:
  a Windows desktop  1024x768, a wallpaper with the accent in it and a terminal full of colour: it passed
                     this rule and FERRY was nowhere in the picture - which is why the frame has to be the
                     app's own window rectangle and why the check now requires the app's own handover line
                     before a frame counts at all
  the app's page   1080x1920, 4450 distinct colours, 2117 sampled pixels near the accent
  the splash       1080x1920,  395 distinct colours,    0 sampled pixels near the accent
  (distinct colours sampled every second pixel, which is the same separation at a quarter of the work)

So the rule is two numbers, and they are far apart: an accent pixel count above --min-accent and a
distinct-colour count above --min-colours. Neither alone is enough - a photo of a dark room has thousands
of colours, and a flat teal rectangle has accent pixels - and this says so rather than pretending one
number decides.

  0 the frame looks like a page: it draws in the product's accent and it is not one flat field.
    That is what the two numbers say. Neither of them reads the page, so neither this line nor the
    pass line below claims the frame 'carries the content' - a claim that travels further in a
    green than in a red, because a green is quoted without being checked.
  1 it does not, and the line says which count failed and by how much
  3 the frame could not be read, so nothing about it was measured
"""
import argparse
import contextlib
import io
import sys

# FERRY's accent is not one colour: the page ships twenty palettes and the app picks one, so a check
# that knows only the base theme's teal reports "the frame has no content" for a window that is
# drawing perfectly well in amber. On 15 Dec that is exactly what happened to the packaged Linux
# build: 0 accent pixels against a frame that carried the whole page. The accents are read from the
# page's own palette file, so the list tracks the product instead of a snapshot of it.
BASE_ACCENTS = ["#3fe0c6", "#12a894", "#35cbb4", "#7df0dd"]


def palette_accents():
    import os
    import re
    here = os.path.dirname(os.path.abspath(__file__))
    themes = os.path.join(here, '..', '..', 'ferry', 'page', 'themes.css')
    found = []
    try:
        text = open(themes, encoding='utf-8', errors='ignore').read()
    except OSError:
        return found
    for m in re.finditer(r'--accent(?:-hi)?:\s*(#[0-9a-fA-F]{6})', text):
        if m.group(1).lower() not in found:
            found.append(m.group(1).lower())
    return found


ACCENTS = BASE_ACCENTS + [a for a in palette_accents() if a not in BASE_ACCENTS]


def palette_themes():
    """The product's themes as whole sets, read from the page's own stylesheet: each block's ground
    (--bg-1) with the accent and accent-hi that belong to it.

    A colour count cannot tell the product's window from a window of something else: an error page
    styled in the product's accent carries accent pixels by the thousand. What a wrong window does not
    carry is the product's own ground under most of its pixels paired with that ground's own accent.
    So the frame has to match one theme the product actually ships, ground and accent together, and
    neither number is written down here - both are read from ferry/page/themes.css."""
    import os
    import re
    here = os.path.dirname(os.path.abspath(__file__))
    themes = os.path.join(here, '..', '..', 'ferry', 'page', 'themes.css')
    out = []
    try:
        text = open(themes, encoding='utf-8', errors='ignore').read()
    except OSError:
        return out
    for block in re.findall(r'\{([^{}]*)\}', text):
        bg = re.search(r'--bg-1:\s*(#[0-9a-fA-F]{6})', block)
        ac = re.search(r'--accent:\s*(#[0-9a-fA-F]{6})', block)
        if not (bg and ac):
            continue
        pair = (bg.group(1).lower(), ac.group(1).lower())
        if pair not in out:
            out.append(pair)
    return out


THEMES = palette_themes()


GROUND_TOLERANCE = 8  # a flat field is exact; the light themes differ by less than forty
TOLERANCE = 40          # per channel, so the dial's antialiased edges count and a photograph does not
SAMPLE_STEP = 2         # every second pixel: the same separation at a quarter of the work


def hex_rgb(value):
    v = value.strip().lstrip("#")
    return tuple(int(v[i:i + 2], 16) for i in (0, 2, 4))


def measure(path, accents, step=SAMPLE_STEP, themes=None):
    from PIL import Image
    im = Image.open(path).convert("RGB")
    w, h = im.size
    px = im.load()
    themes = THEMES if themes is None else themes
    wanted = [hex_rgb(a) for a in accents]
    seen = {}          # pixel colour -> (carries an accent, ground themes it matches)
    hits = 0
    colours = set()
    ground = [0] * len(themes)
    for y in range(0, h, step):
        for x in range(0, w, step):
            p = px[x, y]
            colours.add(p)
            got = seen.get(p)
            if got is None:
                is_accent = any(abs(p[0] - q[0]) <= TOLERANCE and abs(p[1] - q[1]) <= TOLERANCE
                                and abs(p[2] - q[2]) <= TOLERANCE for q in wanted)
                # A flat ground is a flat field: it is compared tightly, because the light themes sit
                # within forty of one another and a loose ground match pairs a frame with a theme it
                # does not belong to.
                on = tuple(i for i, (b, _a) in enumerate(themes)
                           if abs(p[0] - hex_rgb(b)[0]) <= GROUND_TOLERANCE
                           and abs(p[1] - hex_rgb(b)[1]) <= GROUND_TOLERANCE
                           and abs(p[2] - hex_rgb(b)[2]) <= GROUND_TOLERANCE)
                got = seen[p] = (is_accent, on)
            if got[0]:
                hits += 1
            for i in got[1]:
                ground[i] += 1
    sampled = len(range(0, h, step)) * len(range(0, w, step)) or 1
    return {"width": w, "height": h, "accent": hits, "colours": len(colours),
            "themes": themes, "ground": ground, "sampled": sampled}


def judge(facts, min_accent, min_colours, min_ground=0.25, expect_theme=True):
    if facts["accent"] < min_accent:
        print("FAIL: %d sampled pixels carry the page's accent and this needs %d, so the window is a "
              "surface and not the app's own content" % (facts["accent"], min_accent))
        return 1
    if facts["colours"] < min_colours:
        print("FAIL: the frame holds %d distinct colours and this needs %d, so it is too flat to be the "
              "page" % (facts["colours"], min_colours))
        return 1
    themes = (facts.get("themes") or []) if expect_theme else []
    if themes:
        sampled = facts.get("sampled") or 1
        shares = [facts["ground"][i] / sampled for i in range(len(themes))]
        best = max(shares)
        if best < min_ground:
            print("FAIL: the accent is there (%d sampled pixels) but no theme the product ships is under "
                  "this window - the best is %s at %.0f%% of the frame and this needs %.0f%% - so this is a "
                  "window of something else (an error page styled in the product's colours, another app, a "
                  "file manager), not the page"
                  % (facts["accent"], themes[shares.index(best)][0], best * 100, min_ground * 100))
            return 1
    else:
        best = None
    print("PASS: the frame looks like a page - %d sampled accent pixels (needs %d), "
          "%d distinct colours (needs %d)%s, %dx%d"
          % (facts["accent"], min_accent, facts["colours"], min_colours,
             ("" if best is None else
              ", and its ground is %s at %.0f%% - a theme the page ships (needs %.0f%%)"
              % (themes[shares.index(best)][0], best * 100, min_ground * 100)),
             facts["width"], facts["height"]))
    return 0


def self_test():
    from PIL import Image, ImageDraw
    import tempfile
    import os
    ok = total = 0

    def case(name, build, want, min_accent=100, min_colours=800):  # the gate's own floor, not a stricter one
        # A CASE MUST NOT SPEAK IN THE VERDICT'S VOICE. These cases exist to make the checker reject
        # something, so judge() prints "FAIL: 0 sampled pixels carry the page's accent ..." as its expected
        # behaviour - and on 2026-12-14 a lane grepped a job log for FAIL and reported those expected
        # rejections as the finding. The case line now never begins with PASS or FAIL, and the checker's own
        # words are captured and shown behind "the checker said:", so the two can be told apart by shape
        # before anyone reads the meaning.
        nonlocal ok, total
        total += 1
        fd, path = tempfile.mkstemp(suffix=".png")
        os.close(fd)
        said = io.StringIO()
        try:
            build(path)
            with contextlib.redirect_stdout(said):
                got = judge(measure(path, ACCENTS), min_accent, min_colours)
        finally:
            os.unlink(path)
        if got == want:
            ok += 1
            print("case ok      %-56s expected exit %d, got %d" % (name, want, got))
        else:
            print("case WRONG   %-56s expected exit %d, got %d" % (name, want, got))
        for line in said.getvalue().strip().splitlines():
            # The verdict's own leading word is stripped, so a reader grepping this output for FAIL or PASS
            # cannot match a self-test case at all. What the checker would have said is still here, as a
            # quotation under "the checker said (on the fixture):", and the case line above already carries
            # the expected outcome and the actual one.
            for lead in ("PASS: ", "FAIL: ", "COULD-NOT-RUN: "):
                if line.startswith(lead):
                    line = line[len(lead):]
                    break
            print("             the checker said (on the fixture): " + line)

    def splash(path):
        im = Image.new("RGB", (400, 700), (7, 16, 24))
        ImageDraw.Draw(im).text((150, 340), "FERRY", fill=(120, 130, 134))
        im.save(path)

    def page(path):
        # The page is built out of the product's own theme: its ground, then text and accent drawn on
        # it. A random-noise frame would now be refused, and rightly - no window of this product looks
        # like that.
        import random
        rnd = random.Random(7)
        ground = hex_rgb((THEMES or [("#f4ece0", "#b4661f")])[0][0])
        accent = hex_rgb((THEMES or [("#f4ece0", "#b4661f")])[0][1])
        im = Image.new("RGB", (400, 700), ground)
        d = ImageDraw.Draw(im)
        for i in range(0, 700, 3):
            # text and rules on the ground, each line a slightly different tone: a real page is a few
            # thousand colours over a flat field, not a flat field alone
            d.line((20, i, 380 - rnd.randrange(0, 200), i),
                   fill=tuple(max(0, min(255, c + rnd.randrange(-40, 40))) for c in ground))
        for i in range(2500):   # text: many small marks in many tones, as a page of words is
            x0 = 30 + rnd.randrange(340); y0 = 20 + rnd.randrange(660)
            tone = tuple(max(0, min(255, c + rnd.randrange(-120, 120))) for c in ground)
            d.rectangle((x0, y0, x0 + rnd.randrange(2, 7), y0 + rnd.randrange(2, 5)), fill=tone)
        d.rectangle((40, 300, 140, 400), fill=accent)
        d.rectangle((250, 500, 350, 600), fill=accent)
        im.save(path)

    def wrong_window(path):
        # An error page styled in the product's accent: plenty of accent pixels, thousands of colours,
        # and not one pixel of any ground the product ships. This is the frame that used to pass.
        import random
        rnd = random.Random(11)
        im = Image.new("RGB", (400, 700), (27, 34, 51))
        px = im.load()
        for y in range(0, 700, 3):
            for x in range(0, 400, 3):
                px[x, y] = (rnd.randrange(256), rnd.randrange(256), rnd.randrange(256))
        d = ImageDraw.Draw(im)
        d.rectangle((30, 240, 370, 300), fill=(63, 224, 198))
        d.rectangle((30, 320, 370, 380), fill=(63, 224, 198))
        im.save(path)

    def flat_teal(path):
        Image.new("RGB", (400, 700), (63, 224, 198)).save(path)

    case("a page in the product's own theme", page, 0)
    case("an error page in the product's accent, wrong ground", wrong_window, 1)
    case("a splash: a wordmark on a dark field", splash, 1)
    case("a flat accent rectangle: accent, no content", flat_teal, 1)
    print("self-test: %d/%d cases behaved as they must (no line above is a verdict on any frame)" % (ok, total))
    return 0 if ok == total else 1


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--frame")
    ap.add_argument("--accent", action="append", default=[])
    ap.add_argument("--min-accent", type=int, default=100)
    # The theme rule is this product's, so it is asked for by name. Another product's lane that runs
    # this checker on its own window (orion-android.yml does, at --min-accent 0) is not held to FERRY's
    # ground and must not be: a gate that fails a good frame is worse than no gate.
    ap.add_argument("--expect-theme", action="store_true",
                    help="also require the frame to sit on a ground ferry/page/themes.css ships")
    ap.add_argument("--min-ground", type=float, default=0.25)
    # THE FLOOR IS CALIBRATED, AND THE NUMBERS ARE HERE SO IT CAN BE CHECKED RATHER THAN TRUSTED.
    #   395  a splash, 1080x1920 - a wordmark on a dark field, the highest "not a page" this has measured
    #   800  the floor: about a factor of two above the splash and below the flattest real page
    #  1315  EON's own page, 1280x800 - a deliberately flat dark design, and the reason 2000 was wrong:
    #          that number was set from FERRY's and IDENT's pages and refused a real product's real page
    #  4379  IDENT's page, 390x844
    #  4892  a FERRY page, 1600x813
    # The accent rule is the other half and it is unchanged: a page carries its own accent, a splash and a
    # flat rectangle carry none (630 sampled accent pixels on EON's page, 0 on a splash).
    ap.add_argument("--min-colours", type=int, default=800)
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args(argv)
    if a.self_test:
        return self_test()
    if not a.frame:
        print("COULD-NOT-RUN: no --frame was given, so nothing was read")
        return 3
    try:
        facts = measure(a.frame, a.accent or ACCENTS)
    except Exception as e:  # noqa: BLE001 - any failure to read is "not measured"
        print("COULD-NOT-RUN: %s could not be read as an image: %s" % (a.frame, e))
        return 3
    print("frame %s: %dx%d, %d distinct colours, %d sampled accent pixels"
          % (a.frame, facts["width"], facts["height"], facts["colours"], facts["accent"]))
    return judge(facts, a.min_accent, a.min_colours, a.min_ground, a.expect_theme)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

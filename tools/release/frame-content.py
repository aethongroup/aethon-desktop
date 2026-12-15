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
TOLERANCE = 40          # per channel, so the dial's antialiased edges count and a photograph does not
SAMPLE_STEP = 2         # every second pixel: the same separation at a quarter of the work


def hex_rgb(value):
    v = value.strip().lstrip("#")
    return tuple(int(v[i:i + 2], 16) for i in (0, 2, 4))


def measure(path, accents, step=SAMPLE_STEP):
    from PIL import Image
    im = Image.open(path).convert("RGB")
    w, h = im.size
    px = im.load()
    wanted = [hex_rgb(a) for a in accents]
    hits = 0
    colours = set()
    for y in range(0, h, step):
        for x in range(0, w, step):
            p = px[x, y]
            colours.add(p)
            for q in wanted:
                if (abs(p[0] - q[0]) <= TOLERANCE and abs(p[1] - q[1]) <= TOLERANCE
                        and abs(p[2] - q[2]) <= TOLERANCE):
                    hits += 1
                    break
    return {"width": w, "height": h, "accent": hits, "colours": len(colours)}


def judge(facts, min_accent, min_colours):
    if facts["accent"] < min_accent:
        print("FAIL: %d sampled pixels carry the page's accent and this needs %d, so the window is a "
              "surface and not the app's own content" % (facts["accent"], min_accent))
        return 1
    if facts["colours"] < min_colours:
        print("FAIL: the frame holds %d distinct colours and this needs %d, so it is too flat to be the "
              "page" % (facts["colours"], min_colours))
        return 1
    print("PASS: the frame looks like a page - %d sampled accent pixels (needs %d), "
          "%d distinct colours (needs %d), %dx%d"
          % (facts["accent"], min_accent, facts["colours"], min_colours, facts["width"], facts["height"]))
    return 0


def self_test():
    from PIL import Image, ImageDraw
    import tempfile
    import os
    ok = total = 0

    def case(name, build, want, min_accent=100, min_colours=2000):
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
        import random
        rnd = random.Random(7)
        im = Image.new("RGB", (400, 700))
        px = im.load()
        for y in range(700):
            for x in range(400):
                px[x, y] = (rnd.randrange(256), rnd.randrange(256), rnd.randrange(256))
        d = ImageDraw.Draw(im)
        d.rectangle((40, 300, 140, 400), fill=(63, 224, 198))
        d.rectangle((250, 500, 350, 600), fill=(18, 168, 148))
        im.save(path)

    def flat_teal(path):
        Image.new("RGB", (400, 700), (63, 224, 198)).save(path)

    case("a page with its accent drawn on it", page, 0)
    case("a splash: a wordmark on a dark field", splash, 1)
    case("a flat accent rectangle: accent, no content", flat_teal, 1)
    print("self-test: %d/%d cases behaved as they must (no line above is a verdict on any frame)" % (ok, total))
    return 0 if ok == total else 1


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--frame")
    ap.add_argument("--accent", action="append", default=[])
    ap.add_argument("--min-accent", type=int, default=100)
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
    return judge(facts, a.min_accent, a.min_colours)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

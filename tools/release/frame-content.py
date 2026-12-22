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

ACCENTS = ["#3fe0c6", "#12a894", "#35cbb4", "#7df0dd"]
# How much sharp structure a frame needs before its own pixels say "drawn content". Measured on the two
# frames that produced this rule: FERRY's 1.6% of sampled pixel pairs and NUR's 4.2%, against a splash's
# handful of edges around a wordmark on a flat field.
EDGE_DELTA = 60
# THIS FLOOR IS TOO CLOSE TO THE LINE TO BE RELIED ON, AND THAT IS MEASURED RATHER THAN FELT. On
# 2026-12-21 Al-Hayat Room's own frames measured 0.0092 (its AppImage), 0.0092 (its deb) and 0.0095
# (the sandbox run's frame-first) against this 1.0% floor - every one of them a fully drawn page, every
# one below the line. The structure signal is the fallback for a page whose accent cannot be read, and
# on a dark page with thin Arabic text it does not fire at all. A product that needs it needs its floor
# measured from its own frames; the number here is not a universal floor.
MIN_EDGE_RATIO = 0.010
HUE_TOLERANCE = 15      # degrees; a runtime accent is a hue, and the page draws it in tints and shades
MIN_SATURATION = 0.25   # a grey has no hue to compare, so it can never be an accent pixel
MIN_LIGHTNESS = 0.12
MAX_LIGHTNESS = 0.94
TOLERANCE = 40          # per channel, so the dial's antialiased edges count and a photograph does not
SAMPLE_STEP = 2         # every second pixel: the same separation at a quarter of the work


def accents_from_theme(path, style):
    """The accents a product's own stylesheet declares for one look: every --accent and --accent-hi in
    every `html[data-style="<style>"]` rule (the dark one and the .theme-light one). Read from the file the
    package was built from, so a theme change moves the expected colours with it and nobody types a list.
    Returns [] when the file or the look is not there, and the caller must treat that as not measured."""
    import re
    try:
        css = open(path, encoding="utf-8", errors="replace").read()
    except OSError:
        return []
    out = []
    if not style:
        # A stylesheet with no data-style look: every --accent it declares, in file order. NUR's app.css is
        # this shape - 17 accents across its themes and no html[data-style] selector anywhere - so the
        # checker read nothing, fell back to the shared teal default, and refused a frame that was the app
        # drawn in its own amber. Measured 2026-12-17 on NUR 0.1.9's linux leg (run 50017996315): the frame
        # carries 1601 sampled pixels of #9cc08a and 971 of #a8741f; the teal default scores 0, 1, 0, 0.
        for h in re.findall(r'--accent(?:-hi)?:\s*(#[0-9a-fA-F]{6})\b', css):
            if h.lower() not in [x.lower() for x in out]:
                out.append(h)
        return out
    for m in re.finditer(r'html\[data-style="%s"\][^{]*\{(.*?)\}' % re.escape(style), css, re.S):
        for h in re.findall(r'--accent(?:-hi)?:\s*(#[0-9a-fA-F]{6})\b', m.group(1)):
            if h.lower() not in [x.lower() for x in out]:
                out.append(h)
    return out


def hues_from_theme(path, style):
    """The HUES a product declares for one look, in degrees.

    A product whose accent is computed cannot be read as hex: Al-Hayat Room declares
    `--accent:hsl(var(--h) var(--s) var(--l))` and sets `--h` at runtime, so its page draws in whatever
    hue it chose at that launch. On 2026-12-21 that produced two frames of ONE version, both fully
    drawn - the deb's in mint (165) and the AppImage's in purple (285) - and the checker, holding one
    hex list, called the second one a surface. The accent was not missing; the reader could not see a
    colour that is not written as a literal.

    A product that ROTATES its accent declares the hues in a palette rather than a stylesheet: a `.js`
    path is read as a palette, every `h: <number>` entry in it (Al-Hayat Room walks mint 165, green
    142, teal 190, sky 214, gunmetal 210, purple 285 and resumes where it stopped).

    Returns [] when the file or the look is not there, and the caller must treat that as not measured.
    """
    import re
    try:
        text = open(path, encoding="utf-8", errors="replace").read()
    except OSError:
        return []
    out = []
    if path.endswith(".js"):
        for m in re.finditer(r'\bh\s*:\s*(\d+(?:\.\d+)?)', text):
            h = float(m.group(1)) % 360.0
            if h not in out:
                out.append(h)
        return out
    css = text
    if style:
        blocks = [m.group(1) for m in re.finditer(r'html\[data-style="%s"\][^{]*\{(.*?)\}' % re.escape(style), css, re.S)]
        if not blocks:
            return []
        css = "\n".join(blocks)
    for m in re.finditer(r'--h\s*:\s*(\d+(?:\.\d+)?)\s*(?:deg)?\s*[;}]', css):
        h = float(m.group(1)) % 360.0
        if h not in out:
            out.append(h)
    for m in re.finditer(r'--accent(?:-hi)?\s*:\s*hsl\(\s*(\d+(?:\.\d+)?)', css):
        h = float(m.group(1)) % 360.0
        if h not in out:
            out.append(h)
    return out


def hue_hit(rgb, hues, tolerance=HUE_TOLERANCE):
    """Is this pixel drawn in one of the declared hues, at a saturation that means a hue at all?"""
    import colorsys
    r, g, b = [v / 255.0 for v in rgb]
    h, l, sat = colorsys.rgb_to_hls(r, g, b)
    if sat < MIN_SATURATION or not (MIN_LIGHTNESS <= l <= MAX_LIGHTNESS):
        return False
    deg = h * 360.0
    for want in hues:
        d = abs(deg - want) % 360.0
        if d <= tolerance or d >= 360.0 - tolerance:
            return True
    return False


def _require_pillow():
    """Say what is missing instead of dying in a traceback.

    Measured 2026-12-20 on Hygiene run 50599723177: the sweep reported this suite as
    "Traceback (most recent call last): ... ModuleNotFoundError: No module named 'PIL'" - a red that
    names a library rather than a defect, and one a reader has to decode. A check that cannot look must
    not borrow the words of a failure (the same rule tools/brand/make-desktop-ico.py follows), so this
    says COULD-NOT-RUN and exits 3 when Pillow is absent."""
    try:
        from PIL import Image  # noqa: F401
    except ImportError as e:
        print("COULD-NOT-RUN: Pillow is not installed (%s), so no frame was measured. Install it with "
              "`python3 -m pip install pillow`; this script needs nothing else." % e)
        raise SystemExit(3)


def hex_rgb(value):
    v = value.strip().lstrip("#")
    return tuple(int(v[i:i + 2], 16) for i in (0, 2, 4))


def measure(path, accents, hues=None, step=SAMPLE_STEP):
    _require_pillow()
    from PIL import Image
    im = Image.open(path).convert("RGB")
    w, h = im.size
    px = im.load()
    wanted = [hex_rgb(a) for a in accents]
    hues = list(hues or [])
    hits = 0
    colours = set()
    edges = 0
    pairs = 0
    for y in range(0, h, step):
        prev = None
        for x in range(0, w, step):
            p = px[x, y]
            colours.add(p)
            if any(abs(p[0] - q[0]) <= TOLERANCE and abs(p[1] - q[1]) <= TOLERANCE
                   and abs(p[2] - q[2]) <= TOLERANCE for q in wanted) or (hues and hue_hit(p, hues)):
                hits += 1
            # Structure, not colour: a page is text, cards, rules and icons, so neighbouring pixels
            # differ sharply all over it. A surface does not. This is the second signal, and it does not
            # depend on knowing which colour a product draws in.
            if prev is not None:
                pairs += 1
                if abs(p[0] - prev[0]) + abs(p[1] - prev[1]) + abs(p[2] - prev[2]) > EDGE_DELTA:
                    edges += 1
            prev = p
    return {"width": w, "height": h, "accent": hits, "colours": len(colours),
            "edges": edges, "edge_ratio": (edges / pairs) if pairs else 0.0}


def judge(facts, min_accent, min_colours, min_edge_ratio=MIN_EDGE_RATIO):
    # TWO SIGNALS, AND EITHER ONE IS ENOUGH TO SAY "THIS IS DRAWN CONTENT".
    #
    # The accent count came first, and on 2026-12-19 it failed two working apps in one night: FERRY
    # 0.1.18's linux frame scored 6 accent pixels and NUR 0.1.10's scored 1, while both frames were the
    # products' own pages, fully drawn - the screenshots are the evidence against the verdict. The accent
    # list is read from a stylesheet, and a page whose look moved, or whose accent lives in a file the
    # reader did not open, scores zero while being perfectly painted.
    #
    # So structure is the second signal, and it asks nothing about colour: a page is text, cards, rules
    # and icons, and neighbouring pixels differ sharply all over it. The colour floor stays, because it is
    # what keeps a splash out - a wordmark on a flat field has a few hundred colours at most, and every
    # frame measured here has thousands.
    if facts["accent"] >= min_accent and facts["colours"] >= min_colours:
        print("PASS: the frame looks like a page - %d sampled accent pixels (needs %d), "
              "%d distinct colours (needs %d), %dx%d"
              % (facts["accent"], min_accent, facts["colours"], min_colours, facts["width"], facts["height"]))
        return 0
    if facts["colours"] >= min_colours and facts.get("edge_ratio", 0.0) >= min_edge_ratio:
        print("PASS: the frame is drawn content, read by structure rather than by the accent list - "
              "%d distinct colours (needs %d) and %.1f%% of sampled pixel pairs differ sharply (needs "
              "%.1f%%), while the accent count was %d of %d. The accent list is read from a stylesheet and "
              "a page whose look moved can miss it; the structure cannot. %dx%d"
              % (facts["colours"], min_colours, 100.0 * facts["edge_ratio"], 100.0 * min_edge_ratio,
                 facts["accent"], min_accent, facts["width"], facts["height"]))
        return 0
    if facts["accent"] < min_accent:
        print("FAIL: %d sampled pixels carry the page's accent and this needs %d, so the window is a "
              "surface and not the app's own content" % (facts["accent"], min_accent))
        return 1
    if facts["colours"] < min_colours:
        print("FAIL: the frame holds %d distinct colours and this needs %d, so it is too flat to be the "
              "page" % (facts["colours"], min_colours))
        return 1
    return 0


def self_test():
    _require_pillow()
    from PIL import Image, ImageDraw
    import tempfile
    import os
    ok = total = 0

    def case(name, build, want, min_accent=100, min_colours=2000, accents=None, hues=None):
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
                got = judge(measure(path, accents or ACCENTS, hues), min_accent, min_colours)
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
    # A theme-derived accent: a stylesheet is planted, the accents are read from it, and the same rule judges.
    import textwrap
    css_fd, css = tempfile.mkstemp(suffix=".css")
    os.close(css_fd)
    open(css, "w").write(textwrap.dedent("""
        html[data-style="mix"] { --accent: #d9a75a; --accent-hi: #ecc182; --accent-2: #7fb069; }
        html[data-style="mix"].theme-light { --accent: #8f5c12; --accent-hi: #a9741f; }
        html[data-style="03"] { --accent: #b4661f; }
    """))
    derived = accents_from_theme(css, "mix")
    total += 1
    if sorted(x.lower() for x in derived) == ["#8f5c12", "#a9741f", "#d9a75a", "#ecc182"]:
        ok += 1; print("case ok      %-56s read %s" % ("accents come from the named look only", ",".join(derived)))
    else:
        print("case WRONG   %-56s read %s" % ("accents come from the named look only", derived))
    total += 1
    if accents_from_theme(css, "nope") == [] and accents_from_theme(css + ".missing", "mix") == []:
        ok += 1; print("case ok      %-56s empty, so the caller says not measured" % "an absent look or file yields no accents")
    else:
        print("case WRONG   %-56s" % "an absent look or file yields no accents")

    def amber_page(path):
        import random
        rnd = random.Random(11)
        im = Image.new("RGB", (400, 700))
        px = im.load()
        # Blue held under 100: the shared teals all need blue above 108, so this page cannot reach them by
        # chance. The first draft used full noise, which brushed a teal within tolerance and made the
        # negative case pass for the wrong reason - the fixture was wrong, not the rule.
        for y in range(700):
            for x in range(400):
                px[x, y] = (rnd.randrange(256), rnd.randrange(256), rnd.randrange(100))
        ImageDraw.Draw(im).rectangle((40, 300, 240, 400), fill=(143, 92, 18))
        im.save(path)

    def flat_amber(path):
        Image.new("RGB", (400, 700), (143, 92, 18)).save(path)

    case("an amber page, judged by the amber accents", amber_page, 0, accents=derived)
    # THIS EXPECTATION MOVED ON 2026-12-19, and that is the fix, not a case being bent to fit it. A page
    # drawn in a colour the theme does not declare used to be refused; two real pages were refused that way
    # in one night while their frames showed them fully painted. The case now expects a pass BY STRUCTURE,
    # and the case below it proves the colour floor still keeps a surface out.
    case("the same amber page, judged by the shared teal default", amber_page, 0)
    case("a flat field in an allowed accent still fails", flat_amber, 1, accents=derived)
    case("a splash still fails against the derived accents", splash, 1, accents=derived)
    # FERRY's own floors (see ferry-desktop-open-check.sh): accent 1000, colours 300.
    def splash_logo(path):
        # a wordmark and a small amber logo on a near-flat field: ~100 accent pixels, a few hundred colours
        im = Image.new("RGB", (400, 700), (244, 244, 244))
        d = ImageDraw.Draw(im)
        for i in range(150):
            d.point((190 + i % 20, 330 + i // 20), fill=(143 + i % 3, 92, 18))
        for i in range(400):
            d.point((i, 0), fill=(240 + i % 5, 240 + i % 7, 240 + i % 3))
            d.ellipse((i % 300, 600, i % 300 + 2, 602), fill=(100 + i % 150, 100 + i % 90, 100 + i % 40))
        im.save(path)
    case("FERRY floors: a splash with a small amber logo fails", splash_logo, 1, 1000, 300, derived)
    case("FERRY floors: a flat amber field fails on colours", flat_amber, 1, 1000, 300, derived)
    case("FERRY floors: an amber page passes", amber_page, 0, 1000, 300, derived)
    # A COMPUTED ACCENT: the stylesheet declares a hue, not a hex, and the page draws in it.
    hue_css_fd, hue_css = tempfile.mkstemp(suffix=".css")
    os.close(hue_css_fd)
    open(hue_css, "w").write(textwrap.dedent("""
        html[data-style="plum"] { --h: 300; --s: 70%; --l: 58%; --accent: hsl(var(--h) var(--s) var(--l)); }
        html[data-style="moss"] { --h: 120; --accent: hsl(var(--h) 60% 50%); }
        html[data-style="literal"] { --accent: hsl(210 80% 55%); }
    """))
    read_hues = hues_from_theme(hue_css, "plum")
    total += 1
    if read_hues == [300.0] and hues_from_theme(hue_css, "moss") == [120.0] \
            and hues_from_theme(hue_css, "literal") == [210.0] and hues_from_theme(hue_css, "nope") == []:
        ok += 1; print("case ok      %-56s read %s" % ("a computed accent is read as its hue", read_hues))
    else:
        print("case WRONG   %-56s read %s" % ("a computed accent is read as its hue", read_hues))

    def plum_flat(path):
        # A SMOOTH FIELD AND ONE BLOCK, because a noisy fixture passes by structure whatever its hue -
        # the first draft of this pair expected a failure and got a pass, which was the fixture speaking
        # rather than the rule. Structure here stays under the floor, so the accent count decides.
        im = Image.new("RGB", (400, 700))
        px = im.load()
        for y in range(700):
            for x in range(400):
                v = 18 + (y * 30) // 700
                px[x, y] = (v, v, v + 4)
        ImageDraw.Draw(im).rectangle((40, 300, 300, 400), fill=(203, 89, 203))
        im.save(path)

    def grey_page(path):
        # SMOOTH, so structure cannot pass it: a noisy grey page passes by structure and would prove
        # nothing about saturation. This one has a grey block where an accent block would be.
        im = Image.new("RGB", (400, 700))
        px = im.load()
        for y in range(700):
            for x in range(400):
                v = 18 + (y * 30) // 700
                px[x, y] = (v, v, v)
        ImageDraw.Draw(im).rectangle((40, 300, 300, 400), fill=(128, 128, 128))
        im.save(path)

    # A ROTATING ACCENT: the hues live in a palette file, not in the stylesheet.
    js_fd, js_path = tempfile.mkstemp(suffix=".js")
    os.close(js_fd)
    open(js_path, "w").write(textwrap.dedent("""
        const PALETTE = [
          { id: "mint",  h: 165, s: 65, l: 70.0 },
          { id: "teal",  h: 190, s: 65, l: 70.0 },
          { id: "purple", h: 285, s: 58, l: 78.0 }
        ];
        function paint(c) { root.style.setProperty("--h", c.h.toFixed(2)); }
    """))
    palette = hues_from_theme(js_path, "")
    total += 1
    if palette == [165.0, 190.0, 285.0]:
        ok += 1; print("case ok      %-56s read %s" % ("a rotating accent is read as its palette", palette))
    else:
        print("case WRONG   %-56s read %s" % ("a rotating accent is read as its palette", palette))
    case("a page drawn at the end of its palette", plum_flat, 0, 100, 30, [], palette)
    case("a page drawn in its declared hue", plum_flat, 0, 100, 30, [], [300.0])
    case("the same page against a hue it does not draw", plum_flat, 1, 100, 30, ["#3fe0c6"], [120.0])
    case("a grey page is never an accent pixel", grey_page, 1, 100, 30, [], [300.0])
    os.unlink(js_path)
    os.unlink(hue_css)
    os.unlink(css)
    print("self-test: %d/%d cases behaved as they must (no line above is a verdict on any frame)" % (ok, total))
    return 0 if ok == total else 1


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--frame")
    ap.add_argument("--accent", action="append", default=[])
    ap.add_argument("--profile", choices=["ferry"], help="one product's own accent source and floors, so every caller shares one definition")
    ap.add_argument("--accents-from", help="a stylesheet to read the accents from, with --style")
    ap.add_argument("--hue", action="append", type=float, default=[], help="a hue in degrees the page may be drawn in (repeatable), for a product whose accent is computed")
    ap.add_argument("--hues-from", help="a file that declares the hues: a stylesheet's --h/--accent, or a palette .js with h: entries")
    ap.add_argument("--style", default="", help="the data-style look whose accents --accents-from reads")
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
    ap.set_defaults(min_accent_set=False)
    a = ap.parse_args(argv)
    if a.profile == "ferry":
        # FERRY: accents read from the committed page's own stylesheet, floors measured on its 1280x800 frames
        # (see tools/release/ferry-desktop-open-check.sh for the numbers). A flag given alongside still wins.
        a.accents_from = a.accents_from or "ferry/page/themes.css"
        a.style = a.style or "mix"
        if "--min-accent" not in argv:
            a.min_accent = 1000
        if "--min-colours" not in argv:
            a.min_colours = 300
    if a.self_test:
        return self_test()
    if not a.frame:
        print("COULD-NOT-RUN: no --frame was given, so nothing was read")
        return 3
    try:
        accents = list(a.accent)
        if a.accents_from:
            found = accents_from_theme(a.accents_from, a.style)
            if not found:
                print("COULD-NOT-RUN: %s declares no accent for data-style=%r, so the expected accent was not "
                      "measured and the shared teal default would be judging a page it was never calibrated on"
                      % (a.accents_from, a.style))
                return 3
            accents += found
        hues = list(a.hue)
        if a.hues_from:
            hues += hues_from_theme(a.hues_from, a.style)
        facts = measure(a.frame, accents or ACCENTS, hues)
    except Exception as e:  # noqa: BLE001 - any failure to read is "not measured"
        print("COULD-NOT-RUN: %s could not be read as an image: %s" % (a.frame, e))
        return 3
    print("frame %s: %dx%d, %d distinct colours, %d sampled accent pixels"
          % (a.frame, facts["width"], facts["height"], facts["colours"], facts["accent"]))
    return judge(facts, a.min_accent, a.min_colours)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

#!/usr/bin/env python3
"""Judge a launcher label's contrast against the pixels actually behind it.

The ORION shell agent's rule, 2026-12-08: no label's contrast against the pixels behind it
may fall below 4.5:1 at 360 and 390. Then, when the faint plate landed behind each label,
TWO ROWS, NAMED, AND NEITHER STANDS IN FOR THE OTHER (2026-12-14).

  * "glyph core" answers "did the ink change". It reads the pixels that are the glyph itself, and it is the
    row the committed baseline records. When the mask finds no glyph pixel it reports COULD-NOT-MEASURE and
    exits 3; it never falls back to the box.
  * "label box" answers "can a person read this". It reads the text together with its shadow against what is
    behind it, under its own keys and its own baseline, and it is not comparable to the core figure.

On this page the core row may legitimately be could-not-measure for good: a label's glyph is thin and its
five-layer black text shadow covers the middle of the box, so the centre is dark while the text colour is
near-white, and a 32-unit tolerance around the text colour finds nothing. The mask is not broken; it is asking
a question this design does not answer. That is why the fallback was removed rather than tuned - until
2026-12-14 a row called "core" silently judged the box, which is a measurement that changes what it measures
while keeping its name.

the rule became a baseline: record the ratios the plate produces and go red only on a
regression. Both halves live here.

Moving this baseline is a deliberate act, not a repair. On 2026-12-14 the file gained the 844x364 and
800x336 android rows it had never had (424 keys -> 484, 60 added, 0 removed, 0 changed), and that diff is
how we decided the recorder was honest: a recorder reproducing a bug cannot leave every existing
measurement byte-identical while adding the missing frames. Two rules follow, and --record enforces the
first of them:
  * a recording run must say why it is recording (--reason, or CONTRAST_RECORD_REASON), because the
    easiest way to make a regression disappear is to regenerate the baseline on a day the row is red;
  * the reason belongs in the commit that carries the new file, and a commit that moves this baseline
    should not also change the labels it judges - if both moved, nobody can tell a re-record from a
    regression being absorbed.

What is measured, and why it changed on 12 December 2026: the glyph core, not the blend.
A label drawn with a text shadow has a ring of antialiased pixels around every stroke, and
those pixels are a blend of the glyph and the wallpaper behind it, so their ratio tends to
1:1 for any font on any background. The first version of this judge took the fifth
percentile over the label's whole box, which is inside that ring: it reported 1.228 for
Settings in the dark theme, a number that says nothing about whether a person can read the
label. The core is what a person reads.

How it is measured:
  * the same frame is captured twice, once with the labels painted (lit) and once with
    their colour set to transparent by bridges.py labels-off (bare), so the wallpaper
    behind each glyph is known rather than inferred;
  * the core is every pixel in the label's box whose colour is within a small distance of
    the composited text colour, eroded by two pixels so the fringe is excluded from the
    statistics and from the minimum;
  * the reading is the median ratio over those core pixels, with the 90th percentile
    reported beside it, and the minimum taken over the eroded core only;
  * the whole-box fifth percentile is still printed, labelled as the fringe reading, so a
    reader can see what the old number was and that it is not the verdict.

The text colour comes from the fit probe's computed style, composited over each background
pixel, because a colour with alpha is not the colour anyone sees.

usage:
  contrast.py --labels reading.json --bare bare1.png [bare2.png ...]
              [--lit lit1.png ...] [--flat flat1.png ...]
              [--scale 1] [--baseline file.json] [--record] [--record-missing]
              [--where 390x844/dark]

Exit 0 pass (or recorded), 1 red, 3 nothing measured or nothing to compare.
"""
import argparse
import json
import os
import sys

try:
    from PIL import Image
except Exception:
    print('NOT MEASURED: no image library here, so no pixels were read')
    sys.exit(3)

# How close a pixel's colour has to be to the composited text colour to count as glyph core.
CORE_DISTANCE = 32.0
# Pixels within this many pixels of the box edge, or of a non-core pixel, are the fringe.
FRINGE_PX = 2
# A GLYPH CORE SMALLER THAN THIS IS NOT A GLYPH, and the number is a proportion of the panel rather than a
# constant, because the glyph is. Twelve device pixels at 1080 is about 1.1% of the width, and the same rule
# at 720 gives eight. Measured 2026-12-14 on the frames of run 49296987896 at 844x390: the five dock labels
# carry between 264 and 888 px of box, and their extreme decile is 26 to 89 px, so the rule sits well below
# the glyph and well above the handful of stray pixels a flat box produces.
#
# A PROOF'S THRESHOLDS ARE CALIBRATED TO THE MACHINE IT WAS WRITTEN ON, AND CHANGING THE MACHINE IS A CHANGE TO
# THE PROOF. On 2026-12-17 the panel moved from pixel_2's 1080x1920@420 to 720x1280@280 so the renderer had
# room to draw (chromium's tile budget is not guest RAM, measured 2026-12-12), and every contrast row came
# back NOT MEASURED - "the extreme held only 4 px, fewer than the 12 a glyph core needs" - because the floor
# was still twelve device pixels while the glyph core legitimately held four to ten. The labels were drawn.
MIN_CORE_FRACTION = 0.011
# pixel_2's own width in dp, used only when the caller does not name the panel it measured.
PROFILE_WIDTH_DP = 411


def min_core_px(panel_width_px):
    """The floor for a panel that wide: enough device pixels at the glyph core to read a colour off it."""
    return max(3, int(round(MIN_CORE_FRACTION * float(panel_width_px))))


def parse_color(s):
    s = (s or '').strip()
    if s.startswith('rgb'):
        body = s[s.find('(') + 1:s.rfind(')')]
        parts = [p.strip() for p in body.replace('/', ',').split(',') if p.strip()]
        vals = []
        for p in parts[:4]:
            if p.endswith('%'):
                vals.append(float(p[:-1]) / 100.0)
            else:
                vals.append(float(p))
        while len(vals) < 3:
            vals.append(0.0)
        r, g, b = vals[0], vals[1], vals[2]
        a = vals[3] if len(vals) > 3 else 1.0
        return r, g, b, a
    return None


def lin(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4


def lum(r, g, b):
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)


def ratio(fg, bg):
    l1, l2 = lum(*fg), lum(*bg)
    if l1 < l2:
        l1, l2 = l2, l1
    return (l1 + 0.05) / (l2 + 0.05)


def percentile(sorted_vals, p):
    if not sorted_vals:
        return None
    i = int(len(sorted_vals) * p)
    if i >= len(sorted_vals):
        i = len(sorted_vals) - 1
    return sorted_vals[i]


def core_mask(lit_px, bare_px, x0, y0, x1, y1):
    """Which pixels in the box are the glyph: the ones the label painted.

    Three attempts, and the third is the one the frames support. Until 2026-12-14 this kept a pixel only if it
    was within CORE_DISTANCE of the declared text colour, an absolute test that found nothing on this page. Then
    it kept the extreme decile of the lit box - the darkest tenth, or the brightest tenth, with the end chosen
    by the declared colour - and that found the wallpaper instead of the ink: on 2026-12-17 the Files box at
    844x390/dark holds 40 painted pixels and the row reported 1, because the darkest tenth of that box is pure
    (0,0,0) wall and shadow that never moved, while the ink sits a few levels up at (39,32,48). The same at the
    bright end, where the wall out-shines the ink. A decile that finds the wallpaper and then reports that the
    wallpaper did not move is an instrument measuring the wrong pixels and calling the answer empty.

    So there is no decile and no declared colour. The mask is every pixel the label painted: the ones that
    differ between the lit frame and the bare one, which is the only thing in the box that can be the label by
    definition. The three guards in plausible_core are what keep this honest - an empty mask refuses, one under
    the floor refuses, and one covering the whole box refuses, which is what stops a moving wall from being
    scored as a glyph.
    """
    mask = set()
    for y in range(y0, y1):
        for x in range(x0, x1):
            pr, pg, pb = lit_px[x, y]
            br, bg_, bb = bare_px[x, y]
            if ((pr - br) ** 2 + (pg - bg_) ** 2 + (pb - bb) ** 2) ** 0.5 > 8:
                mask.add((x, y))
    return mask


def thin_margins(rows, floor, margin):
    """Labels that clear the floor by less than `margin`.

    A floor is a cliff if the only question it answers is "is this above 4.5". Terminal's label passed at
    4.661 on 2026-12-19 and read as green, which is true and useless: the next font or wallpaper change puts
    it under, and the first anyone hears of it is a red. So a label inside the margin is reported as THIN,
    with the number and the room it has left, and it is still a pass - the floor is the standard, and this
    row does not raise it.
    """
    out = []
    for r in rows:
        value = r.get('whole_p05')
        if value is None:
            continue
        if floor <= value < floor + margin:
            out.append((r.get('label'), value))
    return out


def plausible_core(mask, x0, y0, x1, y1, floor=12, raw=None):
    """Whether a mask is a glyph at all. Returns (ok, why) - the guards that stop the relative mask from
    becoming the next thing that measures something else and keeps its name.

    A mask that selects everything is as bad as one that selects nothing: the ratio would describe the box,
    which is the row next door, under the name of the core. And a handful of stray pixels is not a glyph.
    """
    if not mask:
        return False, 'no pixel in the box was at its extreme and drawn by the label'
    xs = [p[0] for p in mask]
    ys = [p[1] for p in mask]
    bw, bh = max(xs) - min(xs) + 1, max(ys) - min(ys) + 1
    box = float((x1 - x0) * (y1 - y0))
    # THE WHOLE-BOX GUARD IS MEASURED ON WHAT THE LABEL PAINTED, NOT ON THE ERODED SET. Erosion takes two
    # pixels off every edge, so a mask covering the entire box erodes to 0.72 of it and slips past a guard
    # that only ever saw the eroded copy - which is how a moving wall would be read as a glyph. `raw` is the
    # mask before erosion, and the guard uses it when it is given.
    if raw is not None:
        rxs = [p[0] for p in raw]
        rys = [p[1] for p in raw]
        if rxs:
            rbw, rbh = max(rxs) - min(rxs) + 1, max(rys) - min(rys) + 1
            if (rbw * rbh) >= 0.9 * box:
                return False, ('the extreme covered %d of %d px of the box, which is the whole box and not a glyph'
                               % (rbw * rbh, int(box)))
    if len(mask) < floor:
        return False, ('the extreme held only %d px, fewer than the %d a glyph core needs on this panel'
                       % (len(mask), floor))
    if (bw * bh) >= 0.9 * box:
        return False, ('the extreme covered %d of %d px of the box, which is the whole box and not a glyph'
                       % (bw * bh, int(box)))
    return True, ''


def erode(mask, px):
    """Drop every core pixel within `px` of a non-core pixel, so the fringe cannot set the minimum."""
    if not mask:
        return mask
    keep = set()
    for (x, y) in mask:
        ok = True
        for dy in range(-px, px + 1):
            if not ok:
                break
            for dx in range(-px, px + 1):
                if (x + dx, y + dy) not in mask:
                    ok = False
                    break
        if ok:
            keep.add((x, y))
    return keep


def record_reason(reason, env_reason):
    """The reason a recording run must give. Pure, so the rule can be proved without a device.

    Empty means the run did not say why it is moving the baseline, and the caller refuses. Both spellings
    are accepted because the gate passes a flag and a person may export the variable by hand."""
    return (reason or env_reason or '').strip()


def outside_scrolling_grid(L, d):
    """Why this label cannot be judged from these frames, or '' when it can be.

    A LABEL BELOW THE FOLD OF A GRID THAT SCROLLS IS NOT A LABEL THAT FAILED TO PAINT. Its box is
    inside the window, so the frame has pixels there, but the grid's own overflow has not drawn it:
    the lit frame and the bare frame are identical in that box for that reason alone, and this judge
    used to read that identity as "not painted in any of the 5 frames" - a sentence that accuses the
    product of something the frame cannot show. Measured on the live v915 page at 844x390/dark on
    2026-12-29: #homegrid is a scroll container showing 66..276 with 316 px of content, "Terminal"
    sits at 114..132 inside that box and moves 190 pixels between the lit and bare frames, while
    "About ORBIT" sits at 330..354, outside the box, and moves 0. Same frame, same page, two
    different readings - so a zero delta says nothing about the label until the box is known to be
    inside the container that scrolls it.

    Only a grid the reading itself calls scrollable is judged this way: on a grid that does not
    scroll, a label outside the grid box is a layout defect for fit.py to name, not a capture fact.
    """
    if not d.get('scrollable'):
        return ''
    top, bottom = d.get('gridTop'), d.get('gridBottom')
    if top is None or bottom is None:
        return ''
    y0 = L.get('y')
    if y0 is None:
        return ''
    y1 = y0 + (L.get('h') or 0)
    if y1 <= top + 1 or y0 >= bottom - 1:
        return ('its box is %s..%s and the grid that scrolls it shows %s..%s, so the label is outside '
                'the grid\'s own box: no frame carries it until the grid is scrolled to it, and a lit '
                'frame identical to the bare one in that box is the clip, not a failed paint'
                % (y0, y1, top, bottom))
    return ''


def inside_grid_box(L, d):
    """A sentence placing this label inside the box of the grid that scrolls it, or ''.

    The companion to outside_scrolling_grid(): that one answers "is this box outside the container",
    this one answers "is it inside, so that a zero delta in the frames is a draw that did not happen".
    Both need the reading to say the grid scrolls and to carry its box; without those the judge has no
    ground to say either thing and says so.
    """
    if not d.get('scrollable'):
        return ''
    top, bottom = d.get('gridTop'), d.get('gridBottom')
    y0 = L.get('y')
    if top is None or bottom is None or y0 is None:
        return ''
    y1 = y0 + (L.get('h') or 0)
    if y0 >= top - 1 and y1 <= bottom + 1:
        return 'y %s..%s inside %s..%s' % (y0, y1, top, bottom)
    return ''


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--panel-width', type=int, default=0,
                    help='the device pixel width of the panel this run measured, so the glyph-core floor is '
                         'a proportion of it rather than a number calibrated on another panel')
    ap.add_argument('--labels', required=True)
    ap.add_argument('--bare', required=True, nargs='+',
                    help='the frame with the labels hidden: the wallpaper behind the text, one file per frame')
    ap.add_argument('--lit', default=[], nargs='*',
                    help='the same frames with the labels painted; without these the core cannot be found '
                         'and the row says it judged the whole box, fringe and all')
    ap.add_argument('--flat', default=[], nargs='*',
                    help='optional: the same frames with the shadow gone too')
    ap.add_argument('--scale', type=float, default=0.0,
                    help='pixels per CSS px; 0 reads it from the fit reading (dpr)')
    ap.add_argument('--baseline', default='')
    ap.add_argument('--record', action='store_true')
    ap.add_argument('--reason', default='',
                    help='why this run is recording the baseline. Required with --record: a baseline'
                         ' that moves without a stated reason is how a regression gets absorbed.')
    ap.add_argument('--record-missing', action='store_true',
                    help='record labels this baseline has never seen, and judge the rest. Off by default: a '
                         'baseline written from the capture in front of it can never catch a regression')
    ap.add_argument('--where', default='')
    ap.add_argument('--wall', default='',
                    help='which wallpaper these frames were taken over, as "<file>@<sha256 prefix of the '
                         'image bytes>". Recorded with the baseline and compared on every judging run: a '
                         'wallpaper that changed moves the ink figure because the glyph is antialiased '
                         'against it, and that is content, not a change of instrument')
    ap.add_argument('--guest', default='',
                    help='what guest this reading came from (sdk, memory, image). Recorded with the '
                         'baseline and compared on every judging run: a reading from a different guest '
                         'is not comparable, and on 2026-12-14 the harness retried one gate on a 6144 MB '
                         'guest after a 4096 MB one and the same labels moved by 2.04.')
    # THE TOLERANCE IS TIED TO A RUNNER IMAGE, NOT TO A NUMBER. Re-derived 2026-12-14, after the backdrop
    # became the deterministic fill: two recording runs on the fill (49312033233 and 49321493423) agreed to
    # the hundredth on every dark label at both viewports, core and box, which is a drift of 0.00 - and they
    # did not share a runner instance, they shared an image (20261129.15.1, swiftshader_indirect software GL,
    # so the pixels do not depend on the host's GPU). The figure that replaced 2.9 is therefore not a spread:
    # it is the smallest real ink change worth firing on. 1.5 fires on a 1.5-point ink change, which is four
    # times the worst drift measured on this image and leaves room for a font-stack change.
    #
    # An image rollover re-opens the figure: the baseline records the image it was taken on, and a judging
    # run on a different image is a could-not-run rather than drift, so a rollover costs one honest
    # re-baseline instead of a red nobody can explain.
    #
    # The conditions, because a tolerance quoted after the thing it measured has gone is worse than none:
    # the guest must match (the baseline records it and refuses a mismatch), the frame count must stay at
    # five, the backdrop must be the fill this number was measured on, and the image must be the one the
    # baseline names.
    #
    # The dark figure is PROVISIONAL until a run puts five painted frames behind it. Every reading it rests on
    # came from a block where four of the five frames carried no label, so the "worst frame" had one candidate:
    # that is one sample, not a spread, and a second painted frame may move it. The row now prints and records
    # the frame count so the next reader can see which kind of number they have.
    #
    # The light figure is still the moving-wall measurement and is not on the same footing, and no valid light
    # reading exists yet on the fill at all - the one run that produced a figure had label-free frames.
    ap.add_argument('--image', default='',
                    help='the runner image this reading came from, recorded beside the guest and refused when '
                         'it differs from the one the baseline names: the tolerance is tied to an image')
    ap.add_argument('--tolerance', type=float, default=None,
                    help='how far a label may drop before it is a regression. Default: the theme\'s measured '
                         'repeat spread, dark 1.5 / light 1.3, from the runs named beside TOLERANCE.')
    # WHAT BACKDROP THIS READING WAS TAKEN ON, and therefore what the number means. Two different questions
    # share this judge and they must not be read as one:
    #   fill  - the canvas was filled with one colour before the capture. Stable, so it is the REGRESSION
    #           number: it answers "did the ink change" and nothing else. Neutral grey is close to the best
    #           case for both the dark and the light ink, so a label that fails over a bright wallpaper
    #           passes here every time, and this number must never be quoted as "the labels are readable".
    #   wall  - the real wallpaper, which is the PRODUCT number. It is what a person sees, and it is not
    #           stable enough to gate on: two runs on the same guest and build disagreed by 2.85.
    # A row in wall mode still prints every ratio and still refuses a structural defect (a moved label, an
    # unbaselined one), but a drop is reported as a measurement with no verdict, because calling it a
    # regression would be calling the wallpaper a defect and calling it a pass would be worse.
    ap.add_argument('--backdrop', choices=['fill', 'wall'], default='fill',
                    help='what was behind the labels: "fill" for the deterministic backdrop (the regression '
                         'number, gates on its tolerance) or "wall" for the real wallpaper (the product '
                         'number, printed with no verdict).')
    ap.add_argument('--floor', type=float, default=4.5)
    # How close to the floor counts as thin. A pass inside this margin is still a pass and still
    # exit 0: the floor is the standard, and this row exists so a label sitting on it is seen
    # before a font or a wallpaper change puts it under.
    ap.add_argument('--margin', type=float, default=0.5)
    a = ap.parse_args()

    # The reason is checked before any device work, on purpose: a refusal that sits after the fit reading
    # can only be tested with an emulator, a user agent and matched frames, and a rule that expensive to
    # test is a rule that gets tested once. Here it is the cheapest case in the file - --record with no
    # reason must refuse on a tree with nothing in it.
    if a.record or a.record_missing:
        reason = record_reason(a.reason, os.environ.get('CONTRAST_RECORD_REASON'))
        if not reason:
            # Exit 3, not 1. Nothing was recorded and no label was judged, so this is "could not measure" in
            # the repo's own spelling; as a 1 the wrapper in run.sh read it as "a tile label's contrast
            # regressed against the baseline" and stopped the gate after the first block. Run 49391913544 on
            # 2026-12-14 printed exactly that: a refused recording reported as a regression, and the three
            # blocks that never ran looked like three blocks that passed.
            print('COULD-NOT-RUN: %s needs a reason (--reason, or CONTRAST_RECORD_REASON), because the easiest '
                  'way to make a contrast regression disappear is to regenerate the baseline on a day the row '
                  'is red. Say why this baseline is moving, and put the same sentence in the commit that '
                  'carries the new file. Nothing was recorded and no label was judged.'
                  % ('--record' if a.record else '--record-missing'))
            return 3
        print('  recording because: %s' % reason)

    try:
        d = json.load(open(a.labels))
    except Exception as e:
        try:
            size = os.path.getsize(a.labels)
        except OSError:
            size = -1
        if size == 0:
            print('NOT MEASURED: the fit probe wrote an empty reading to %s, so no label was measured' % a.labels)
        elif size < 0:
            print('NOT MEASURED: there is no fit reading at %s, so no label was measured' % a.labels)
        else:
            print('NOT MEASURED: the fit reading at %s did not parse (%s), so no label was measured'
                  % (a.labels, e))
        return 3
    # THE FLOOR FOR THIS PANEL. The caller names the panel it measured; when it does not, the scale it read
    # off the labels stands in for it (the profile's own 411dp wide), so a run that says nothing keeps the
    # number this file was calibrated on instead of silently getting a different rule.
    CORE_FLOOR = min_core_px(a.panel_width if a.panel_width else PROFILE_WIDTH_DP * (a.scale or 1))
    if not a.scale:
        try:
            a.scale = float(d.get('dpr') or 1)
        except Exception:
            a.scale = 1.0
    # THE READING, UNDER ITS OWN NAME. `d` is reused further down as a pixel distance between two
    # frames, so a guard that read the reading back out of `d` on a later label would be handed an int.
    reading = d
    labels = d.get('labels') or []
    if not labels:
        print('NOT MEASURED: the fit probe reported no labels, so contrast was not measured')
        return 3

    frames = []
    for p in a.bare:
        if not os.path.exists(p):
            print('NOT MEASURED: no screenshot of the wallpaper behind the labels (%s)' % p)
            return 3
        frames.append(Image.open(p).convert('RGB'))
    img = frames[0]
    W, H = img.size
    bare_px = [f.load() for f in frames]

    lits = []
    for p in (a.lit or []):
        if not os.path.exists(p):
            print('NOT MEASURED: the painted frame (%s) is missing, so the glyph core cannot be found' % p)
            return 3
        fi = Image.open(p).convert('RGB')
        if fi.size != (W, H):
            print('NOT MEASURED: the painted and hidden frames are different sizes (%s and %s)'
                  % (fi.size, (W, H)))
            return 3
        lits.append(fi.load())

    flats = []
    for p in (a.flat or []):
        if not os.path.exists(p):
            print('NOT MEASURED: the flat screenshot (shadow removed) is missing (%s)' % p)
            return 3
        fi = Image.open(p).convert('RGB')
        if fi.size != (W, H):
            print('NOT MEASURED: the flat and hidden frames are different sizes (%s and %s)'
                  % (fi.size, (W, H)))
            return 3
        flats.append(fi.load())

    ua = (d.get('ua') or '')
    if not ua:
        print('NOT MEASURED: the reading carries no user agent, so the renderer behind these '
              'rects is unknown and a rect baseline could not be trusted')
        return 3
    tag = 'android' if ('Android' in ua or ' wv' in ua) else 'chrome'
    key_prefix = '%sx%s-%s-%s-%s' % (d.get('vw'), d.get('vh'), d.get('theme'),
                                     d.get('lang') or 'x', tag)
    where = a.where or key_prefix

    rows = []
    skipped = []
    for L in labels:
        col = parse_color(L.get('c'))
        if not col:
            print('NOT MEASURED: label %r has a colour this judge cannot read: %r'
                  % (L.get('t'), L.get('c')))
            return 3
        x0 = int(round(L['x'] * a.scale))
        y0 = int(round(L['y'] * a.scale))
        x1 = int(round((L['x'] + L['w']) * a.scale))
        y1 = int(round((L['y'] + L['h']) * a.scale))
        x0, y0 = max(0, x0), max(0, y0)
        x1, y1 = min(W, x1), min(H, y1)
        if x1 - x0 < 2 or y1 - y0 < 2:
            print('NOT MEASURED: label %r falls outside the screenshot' % (L.get('t'),))
            return 3
        why_out = outside_scrolling_grid(L, reading)
        if why_out:
            # Not judged, and not returned on: one label below the fold must not throw away the
            # readings of the twenty that are on the glass. The row prints what it did not judge.
            print('NOT MEASURED: label %r was not judged: %s' % (L.get('t'), why_out))
            skipped.append({'label': L.get('t'), 'why': why_out,
                            'rect': [L.get('x'), L.get('y'), L.get('w'), L.get('h')]})
            continue
        r, g, b, al = col

        per_frame = []
        unpainted = []
        for i, bpx in enumerate(bare_px):
            def fg_at(x, y):
                br, bg_, bb = bpx[x, y]
                return (r * al + br * (1 - al), g * al + bg_ * (1 - al), b * al + bb * (1 - al)), (br, bg_, bb)

            whole = []
            for y in range(y0, y1):
                for x in range(x0, x1):
                    fg, bgc = fg_at(x, y)
                    whole.append(ratio(fg, bgc))
            whole.sort()

            core = set()
            if lits:
                lpx = lits[min(i, len(lits) - 1)]
                # Is the label in this frame at all? A painted label moves its box by hundreds; a label-free
                # frame moves it by zero. Only a frame that carries the label can be the frame this row reads.
                paint = 0
                for y in range(y0, y1):
                    for x in range(x0, x1):
                        p1, p2, p3 = lpx[x, y]
                        q1, q2, q3 = bpx[x, y]
                        d = abs(p1 - q1) + abs(p2 - q2) + abs(p3 - q3)
                        if d > paint:
                            paint = d
                if paint < PAINT_MIN:
                    unpainted.append((i + 1, paint))
                    continue
                core = core_mask(lpx, bpx, x0, y0, x1, y1)
                interior = erode(core, FRINGE_PX) or core
                good, why = plausible_core(interior, x0, y0, x1, y1, CORE_FLOOR, raw=core)
                if not good:
                    stat_why = why
                    interior = set()
            else:
                interior = set()

            if interior:
                vals = []
                for (x, y) in interior:
                    fg, bgc = fg_at(x, y)
                    vals.append(ratio(fg, bgc))
                vals.sort()
                stat = {'median': percentile(vals, 0.5), 'p90': percentile(vals, 0.9),
                        'min': vals[0], 'core': len(interior), 'found': len(core)}
            else:
                # NO FALLBACK TO THE BOX. Until 2026-12-14 this branch quietly judged the whole box when the
                # core mask found nothing, and the row kept the name "core". On this page that happened on
                # every label: a label's glyph is thin and its five-layer black text shadow covers the middle
                # of the box, so the centre is dark while the text colour is near-white and a 32-unit
                # tolerance around the text colour finds nothing. The mask was not broken - it was asking a
                # question this design does not answer - so the core row now says it could not measure, and
                # the box row carries the readability number under its own name and its own baseline.
                stat = {'median': None, 'p90': None, 'min': None, 'core': 0, 'found': len(core),
                        'why': locals().get('stat_why') or 'no painted frame was given'}
            stat['box_median'] = percentile(whole, 0.5)
            stat['whole_p05'] = percentile(whole, 0.05)
            stat['px'] = len(whole)
            per_frame.append(stat)

        if lits and not per_frame:
            # WHAT A ZERO DELTA MEANS DEPENDS ON WHERE THE BOX IS, AND THE TWO ARE NOT THE SAME FINDING.
            # This sentence used to read "was not painted in any of the 5 frames" for both cases, which
            # accuses the shell of having no label where it placed one. Measured on the 0.6.90 run of
            # 2026-12-29 at 844x390/dark: the fit reading put "Terminal" at 226,114 (inside a grid of
            # 66..168, colour rgb(255,255,255), shadow in the DOM) and all five frames were identical to
            # the bare ones inside that box - a correctly placed label the renderer did not draw. A label
            # outside its container reads differently and is handled above by outside_scrolling_grid().
            inside = inside_grid_box(L, reading)
            if inside:
                print('NOT MEASURED: the renderer did not paint the label %r. The page placed it inside '
                      'the grid (%s) and inside the window with a colour this judge read, so the frames had '
                      'the pixels to show it - and in all %d painted frame(s) that box is identical to the '
                      'bare frame (largest change %s). That is a draw that did not happen, not a label the '
                      'shell failed to place: do not read it as the product having no label here, and do '
                      'not close it as a pass either.'
                      % (L.get('t'), inside, len(lits),
                         ', '.join('%d (frame %d)' % (v, i) for i, v in unpainted)))
            else:
                print('NOT MEASURED: no painted frame carries the label %r - the largest change inside its '
                      'box was %s against the bare frame - and the reading does not place that box inside '
                      'a grid box this judge can read, so whether the shell put a label there is not '
                      'established by these frames'
                      % (L.get('t'), ', '.join('%d (frame %d)' % (v, i) for i, v in unpainted)))
            return 3
        if lits and any(f['median'] is not None for f in per_frame):
            worst = min(range(len(per_frame)),
                        key=lambda i: (per_frame[i]['median'] if per_frame[i]['median'] is not None
                                       else float('inf')))
        else:
            worst = min(range(len(per_frame)), key=lambda i: per_frame[i]['whole_p05'])
        s = per_frame[worst]
        # The instrument's own noise on this label, from the frames this run actually judged: the gap
        # between the best and the worst frame. A regression smaller than this is not a finding about the
        # label - on 2026-12-14 a 0.25 drop was reported while two attempts of the same gate disagreed by
        # 2.04 on the same label at the same viewport and theme, which is why every row now carries it.
        medians = [f['median'] for f in per_frame if f['median'] is not None]
        spread = round(max(medians) - min(medians), 3) if len(medians) > 1 else None
        rows.append({'label': L.get('t'), 'median': s['median'], 'p90': s['p90'], 'min': s['min'],
                     'spread': spread, 'box_median': s['box_median'], 'why': s.get('why', ''),
                     'whole_p05': s['whole_p05'], 'core': s['core'], 'found': s['found'],
                     'px': s['px'], 'frame': worst + 1, 'frames': len(bare_px),
                     'color': L.get('c'), 'rect': [L.get('x'), L.get('y'), L.get('w'), L.get('h')],
                     'sh': L.get('sh'), 'bg': L.get('bg'), 'bgi': L.get('bgi'),
                     'painted': len(per_frame), 'lit': bool(lits)})

    if skipped:
        print('  not judged at %s: %d label(s) outside the box of the grid that scrolls them (%s)'
              % (where, len(skipped), ', '.join(s['label'] for s in skipped)))
    if not rows:
        print('NOT MEASURED: every label in this reading sits outside the box of the grid that '
              'scrolls it, so no label at %s was judged and this is not a contrast reading' % (where,))
        return 3
    rows.sort(key=lambda r: (r['median'] if r['median'] is not None else r['box_median'] or 0))
    if len(frames) > 1:
        print('contrast at %s: %d frame(s) of the wall judged one at a time, the worst kept'
              % (where, len(frames)))
        if lits:
            print('  painted frames carrying each label: %s'
                  % ', '.join('%s %d of %d' % (r['label'], r.get('painted', 0), len(frames)) for r in rows))
    else:
        print('contrast at %s (the label against the pixels behind it)%s'
              % (where, ' - REGRESSION number on a deterministic %s fill, NOT the product number'
                 % 'canvas' if a.backdrop == 'fill' else
                 ' - PRODUCT number on the real wallpaper, printed with no verdict: it is not stable enough to gate on'))
    if not lits:
        print('  NO PAINTED FRAME: the glyph core could not be found, so these are whole-box readings, '
              'fringe and all - the number this judge was changed to stop reporting')
    # TWO ROWS, NAMED, AND NEITHER STANDS IN FOR THE OTHER. "glyph core" answers "did the ink change" and is
    # the row the committed baseline recorded; "label box" answers "can a person read this" and carries the
    # text plus its shadow against what is behind it. A row that silently changes which of those it reports
    # while keeping its name is worse than no row, because the artifact is what a release reader trusts.
    print('  %-22s %-46s | %s' % ('label', 'glyph core: did the ink change',
                                   'label box: can a person read it'))
    for r in rows:
        core_txt = ('NOT MEASURED: %s' % (r.get('why') or 'no glyph core was found')) \
                   if r['median'] is None else \
                   ('median %5.2f  p90 %5.2f  min %5.2f  (%d core px of %d)'
                    % (r['median'], r['p90'], r['min'], r['core'], r['px']))
        print('  %-22s %-46s | %5.2f  p05 %5.2f'
              % (r['label'], core_txt, r['box_median'] if r['box_median'] is not None else float('nan'),
                 r['whole_p05'] if r['whole_p05'] is not None else float('nan')))
    with_shadow = [r for r in rows if (r.get('sh') or 'none') != 'none']
    print('  labels carrying a text shadow: %d of %d' % (len(with_shadow), len(rows)))
    with_bg = [r for r in rows
               if (r.get('bg') or '').replace(' ', '') not in ('', 'rgba(0,0,0,0)', 'transparent')
               or (r.get('bgi') or 'none') != 'none']
    if with_bg:
        print('  labels painting their own background: %s'
              % ', '.join('%s %s' % (r['label'], r.get('bg')) for r in with_bg[:4]))
    else:
        print('  no label paints its own background')

    baseline = {}
    if a.baseline and os.path.exists(a.baseline):
        try:
            baseline = json.load(open(a.baseline))
        except Exception:
            baseline = {}

    guest = (a.guest or '').strip()
    recorded_guest = baseline.get('_guest') if isinstance(baseline, dict) else None
    image = (a.image or '').strip()
    recorded_image = baseline.get('_image') if isinstance(baseline, dict) else None
    # THE PLATE IS PART OF THE MEASUREMENT. Every ratio here is ink against whatever is behind it, so a new
    # wallpaper moves the figures without anything about the app changing. Before this, that arrived as "a
    # change of instrument rather than a change in the app", which is right about ink and wrong about the
    # plate - measured 2026-12-23, when the window series brought a new dark wallpaper and one geometry read
    # 2.73 better on the glyph core. Naming the wallpaper turns that into what it is: content changed.
    wall = (a.wall or '').strip()
    recorded_wall = baseline.get('_wallpaper|' + key_prefix) if isinstance(baseline, dict) else None
    if not (a.record or a.record_missing):
        if other_machine(recorded_image, image, 'runner image'):
            print('COULD-NOT-RUN: this baseline was recorded on runner image %r and this run is on %r. The '
                  'tolerance this judge applies was measured on one image, and a different image can move a '
                  'label through its font stack alone, so a difference here is not a finding about the label. '
                  'Record a new baseline on this image and say why in the commit.' % (recorded_image, image))
            return 3
        if not recorded_image:
            print('  NOTE: this baseline records no runner image, so whether its tolerance was measured on this '
                  'one is unknown. A recording run from now on writes the image beside the ratios.')
        if recorded_guest and guest and guest != recorded_guest:
            print('COULD-NOT-RUN: this baseline was recorded on %r and this run is on %r, so the two readings '
                  'are from different guests and a difference between them is not a finding about the label. '
                  'Judge on the guest the baseline names, or record a new baseline on this one and say why in '
                  'the commit.' % (recorded_guest, guest))
            return 3
        if not recorded_guest:
            print('  NOTE: this baseline records no guest, so whether it was read on this one is unknown. A '
                  'recording run from now on writes the guest beside the ratios.')
        moved = wallpaper_verdict(recorded_wall, wall)
        if moved:
            print(moved)
            return 3
        if wall and not recorded_wall:
            print('  NOTE: this baseline records no wallpaper, so whether it was measured over this one is '
                  'unknown. A recording run from now on writes the wallpaper beside the ratios.')

    def key(name, label):
        return '%s|%s|%s' % (key_prefix, name, label)

    if a.record_missing and a.baseline and not a.record:
        added = 0
        for r in rows:
            if r['median'] is None:
                continue
            k = key('core', r['label'])
            if k not in baseline:
                baseline[k] = round(r['median'], 3)
                baseline[key('corep90', r['label'])] = round(r['p90'], 3)
                # NOT the rect. A label's first sighting is the one read that can happen before the
                # layout settles, and a rect recorded then is a number nobody can clear later: run
                # 49214303349 failed on 844x364/dark with "Notes [140, 114, 28, 12] was [140, 122, 28, 12]"
                # for five labels, and the 122 came from exactly this line in run 48956439954, the run
                # that first saw them. The contrast reading is safe to record first - it is a property
                # of the pixels - but the geometry is taken on the next run, when the label is already
                # known and this file no longer reports it as having no baseline yet.
                print('  not recording a rect for %s: this run is the first to see it, so its geometry '
                      'may be a pre-layout read. It is recorded on the next run.' % r['label'])
                added += 1
        if added:
            json.dump(baseline, open(a.baseline, 'w'), indent=1, sort_keys=True)
            print('  recorded %d label(s) this baseline had never seen, under %s' % (added, key_prefix))

    if a.record:
        if a.baseline:
            before_keys = set(baseline.keys())
            keys = []
            for r in rows:
                if r['box_median'] is not None:
                    baseline[key('box', r['label'])] = round(r['box_median'], 3)
                    baseline[key('boxp05', r['label'])] = round(r['whole_p05'], 3)
                    keys.append('%s %.2f' % (key('box', r['label']), r['box_median']))
                if r['median'] is None:
                    # A CORE FIGURE THIS RUN DID NOT MEASURE MUST NOT SURVIVE IN THE FILE. On 2026-12-14 a
                    # recording run found no glyph core on one viewport and left the previous run's core
                    # values in place, so the committed baseline would have carried two instruments in one
                    # file - new box figures beside core figures from the old mask, indistinguishable to a
                    # reader. The entry is dropped, and the next judging run says the label has no baseline.
                    for stale in (key('core', r['label']), key('corep90', r['label'])):
                        if stale in baseline:
                            del baseline[stale]
                            print('  dropped %s: this run found no glyph core for that label, so the old '
                                  'figure is not this instrument\'s' % stale)
                    continue
                k = key('core', r['label'])
                known = k in baseline
                baseline[k] = round(r['median'], 3)
                baseline[key('corep90', r['label'])] = round(r['p90'], 3)
                if known:
                    baseline[key('rect', r['label'])] = r['rect']
                else:
                    # Same rule as --record-missing: a first sighting's geometry is not a baseline.
                    # The core ratio is recorded either way, because it does not depend on layout.
                    print('  not recording a rect for %s: this run is the first to see it, so its '
                          'geometry may be a pre-layout read. It is recorded on the next run.'
                          % r['label'])
                keys.append('%s %.2f (%d of %d painted frames)' % (k, r['median'], r.get('painted', 0), r.get('frames', 0)))
                # HOW MANY FRAMES STOOD BEHIND THE NUMBER, recorded beside it. On 2026-12-14 the dark block
                # judged on 1 of 5 frames because the other four carried no label, and the baseline that
                # followed would have looked exactly like one measured five times. A tolerance resting on a
                # single frame moves when a second frame arrives, and the next reader calls that drift.
                if r.get('median') is not None:
                    baseline[key('frames', r['label'])] = r.get('painted', 0)
            if wall:
                baseline['_wallpaper|' + key_prefix] = wall
            if guest:
                baseline['_guest'] = guest
            if image:
                baseline['_image'] = image
            # A RECORDING MUST NOT MEASURE LESS THAN THE FILE IT REPLACES. On 2026-12-21 run 50776133055
            # recorded a baseline that had lost the six 800x336-dark-en-android|box| rows the committed file
            # carried, and nothing in the file said so: a smaller baseline passes more and looks like a
            # repair. A key that was measured before and is not measured now is a COULD-NOT-MEASURE, not a
            # deletion, so the file is left untouched and this exits 3 with the keys named. If a key really
            # should go, it goes in a commit that says which and why - not as a side effect of a record run.
            removed = sorted(k for k in before_keys if k not in baseline)
            if removed:
                print('COULD-NOT-RUN: this recording measured %d key(s) the committed baseline carries and '
                      'this run did not: %s' % (len(removed), ', '.join(removed)))
                print('              The baseline file is unchanged. A smaller baseline guards less and '
                      'passes more, so a key may only leave it in a commit that names it and says why.')
                return 3
            json.dump(baseline, open(a.baseline, 'w'), indent=1, sort_keys=True)
            print('recorded %d label(s) into %s, under %s:' % (len(keys), a.baseline, key_prefix))
            for k in keys:
                print('  %s' % k)
        else:
            print('nothing recorded: no --baseline file was given')
        return 0

    theme = (where.rsplit('/', 1)[-1] or '').strip().lower()
    tol, tol_why = tolerance_for(theme, a.tolerance)
    if tol is None:
        print('COULD-NOT-RUN: %s' % tol_why)
        return 3
    print('  tolerance: %.2f (%s)' % (tol, tol_why))
    thin = [r['label'] for r in rows if r.get('painted', 0) < len(frames)]
    if thin:
        print('  THIN: %s judged on fewer than %d frame(s) - a row that saw the label in one frame is one '
              'sample, not a worst over five, and a baseline recorded from it will move when a second frame '
              'arrives' % (', '.join(thin), len(frames)))
    under = [r for r in rows if r['median'] is not None and r['median'] < a.floor]
    regressions = []
    unbaselined = []
    moved = []
    # The ink-change row could not be measured on a label this baseline has a core figure for. That is a
    # could-not-run about the instrument, never a pass and never a fallback to the box.
    nocore = [r for r in rows if r['median'] is None and key('core', r['label']) in baseline]
    # The readability row is judged against its own baseline, and only when one exists.
    box_regressions = []
    for r in rows:
        bk = key('box', r['label'])
        if bk in baseline and r['box_median'] is not None and r['box_median'] < baseline[bk] - tol:
            box_regressions.append((r, baseline[bk]))
    box_unbaselined = [r for r in rows if key('box', r['label']) not in baseline]
    # A READING THAT JUMPED UP IS A CHANGE OF INSTRUMENT, NOT AN IMPROVEMENT. The mask became relative and the
    # frame roles were corrected on 2026-12-14, so a core figure can legitimately differ from the baseline by
    # more than the tolerance without anything about the app changing. That is a re-record, said out loud,
    # never a quiet change of scale: a rise is reported exactly like a drop, and neither is a verdict.
    mask_moved = []
    for r in rows:
        k = key('core', r['label'])
        if r['median'] is None or k not in baseline:
            continue
        was = baseline[k]
        if abs(r['median'] - was) > tol:
            mask_moved.append((r, was))
    for r in rows:
        if r['median'] is None:
            continue
        k = key('core', r['label'])
        if k in baseline:
            was = baseline[k]
            if r['median'] < was - tol:
                regressions.append((r, was))
        else:
            unbaselined.append(r)
        rk = key('rect', r['label'])
        if rk in baseline and baseline[rk] and r['rect']:
            was = baseline[rk]
            now = r['rect']
            if any(abs(int(now[i]) - int(was[i])) > 1 for i in range(4)):
                moved.append((r['label'], was, now))

    if mask_moved:
        print('COULD-NOT-RUN: at %s the glyph-core reading differs from the committed baseline by more than '
              'the tolerance on %d label(s), which is a change of instrument rather than a change in the app: '
              '%s' % (where, len(mask_moved),
                      '; '.join('%s %.2f was %.2f (%+.2f)' % (r['label'], r['median'], was, r['median'] - was)
                                for r, was in mask_moved)))
        print('              The mask is relative now and the painted frame is the painted one (2026-12-14). '
              'Re-record the core baseline with --record and a stated reason, and do not read this row as a '
              'verdict until that baseline exists.')
        return 3
    for r in under:
        print('under %s:1 - %s at %.2f (core median)' % (a.floor, r['label'], r['median']))
    thin_margin = thin_margins(rows, a.floor, a.margin)
    if thin_margin:
        print('  THIN MARGIN: %s - each clears the %.2f:1 floor by less than %.2f, so a font or a background '
              'change puts it under and the next red is the first anyone hears of it'
              % (', '.join('%s %.3f (%.3f of room)' % (label, value, value - a.floor)
                           for label, value in thin_margin), a.floor, a.margin))
    if unbaselined:
        print('%d label(s) have no baseline yet: %s'
              % (len(unbaselined), ', '.join(r['label'] for r in unbaselined)))
    if moved:
        print('FAIL: at %s %d label(s) moved, which a text shadow must not do: %s'
              % (where, len(moved), '; '.join('%s %s was %s' % (t, n, w) for t, w, n in moved)))
        return 1
    if regressions and a.backdrop == 'wall':
        print('NOT A GATE: at %s %d label(s) are below the baseline on the real wallpaper: %s'
              % (where, len(regressions),
                 '; '.join('%s %.2f was %.2f%s' % (r['label'], r['median'], was,
                                                  '' if r.get('spread') is None
                                                  else ' (spread %.2f)' % r['spread'])
                           for r, was in regressions)))
        print('      Printed as a measurement, not a verdict: the real wall is what a person sees and it is not'
              ' stable enough to call a drop a regression. The gating number is the fill row.')
        regressions = []
    if regressions:
        print('FAIL: at %s %d label(s) regressed against the baseline: %s'
              % (where, len(regressions),
                 '; '.join('%s %.2f was %.2f%s' % (r['label'], r['median'], was,
                                                  '' if r.get('spread') is None
                                                  else ' (spread %.2f)' % r['spread'])
                           for r, was in regressions)))
        return 1
    if box_regressions:
        print('FAIL: at %s %d label(s) read worse on the label box row than its own baseline: %s'
              % (where, len(box_regressions),
                 '; '.join('%s %.2f was %.2f' % (r['label'], r['box_median'], was)
                           for r, was in box_regressions)))
        return 1
    if box_unbaselined:
        print('  label box: %d label(s) have no box baseline yet, so that row reports the number and no '
              'verdict: %s' % (len(box_unbaselined), ', '.join(r['label'] for r in box_unbaselined)))
        print('              It is recorded by the next --record run on a guest you trust; it has never had '
              'a baseline of its own, and this run does not invent one.')
    if nocore:
        print('COULD-NOT-RUN: at %s the glyph core could not be found for %d label(s) this baseline has a '
              'core figure for: %s'
              % (where, len(nocore), ', '.join(r['label'] for r in nocore)))
        print('              The ink-change row was not measured. The label box row above is the readability '
              'number and it is not a substitute: it measures the text with its shadow, which on this page '
              'covers the middle of the label.')
        return 3
    if unbaselined:
        print('COULD-NOT-RUN: %d label(s) at %s have no committed baseline, so this row compared '
              'nothing: %s'
              % (len(unbaselined), where,
                 ', '.join('%s|core|%s' % (key_prefix, r['label']) for r in unbaselined)))
        print('              To create one on purpose, run with --record-missing (or --record) and '
              'commit %s.' % (a.baseline or 'the baseline file'))
        return 3
    spread_note = ''
    if rows and rows[0].get('spread') is not None:
        spread_note = ', spread across frames %.2f' % rows[0]['spread']
    core_worst = min((r for r in rows if r['median'] is not None),
                     key=lambda r: r['median'], default=None)
    box_worst = min((r for r in rows if r['box_median'] is not None),
                    key=lambda r: r['box_median'], default=None)
    # THE COUNT TRAVELS WITH THE NUMBER. A row that saw the label in one frame of five is one sample, not a
    # worst over five, and the sentence that quotes it has to say which - otherwise the next reader compares a
    # one-sample figure with a five-sample one and calls the difference drift.
    def with_frames(r, v):
        if not r:
            return 'not measured'
        n, m = r.get('painted', 0), r.get('frames', 0)
        return 'worst %.2f (%s, %d of %d frames)' % (v, r['label'], n, m)

    print('PASS: at %s no label regressed on either row - glyph core: %s%s; label box: %s'
          % (where,
             with_frames(core_worst, core_worst['median']) if core_worst else 'not measured on any label',
             spread_note,
             with_frames(box_worst, box_worst['box_median']) if box_worst else 'not measured'))
    return 0



# A FRAME WITH NO LABEL IN IT IS NOT A READING OF THE LABEL. Measured 2026-12-14 on run 49330945378's own
# frames: a painted label changes its box by 631-711 in summed RGB against the same box in the bare frame, and
# a frame with the labels off changes it by 0. The light block's five "painted" frames were all 0 - the labels
# were never on screen - and the label box row reported 4.15-4.61 for them, a number about the wallpaper
# behind a label that was not there. Every frame is now checked for the label before it can be the frame this
# row reports, and a block whose frames carry no label is a could-not-measure.
PAINT_MIN = 24


def other_machine(recorded, current, what):
    """True when a baseline names a different machine than this run, for a field that makes two readings
    incomparable. Pure, so it can be proved without a device, and used for both the guest and the runner
    image: a reading from another machine is not a finding about the label."""
    return bool(recorded and current and recorded != current)


# THE FIGURE AND WHY IT IS THAT FIGURE, per theme, because "measured repeat spread" was no longer true of
# the dark one once the drift came back 0.00: it is now chosen, not measured, and a reason that misdescribes
# where a number came from is the defect this row was rebuilt to remove.
TOLERANCE = {'dark': (1.5, 'the smallest ink change worth firing on, four times the 0.00 drift two fill runs '
                             'showed on runner image 20261129.15.1'),
             'light': (1.3, 'the moving-wall repeat spread, not yet re-derived on the fill')}


def wallpaper_verdict(recorded, current):
    """Did the plate change? None when it did not, or when either side is unknown; a sentence when it did.

    Pure, so the rule can be proved without a device. The figures this file judges are ink against whatever is
    behind it, so a new wallpaper moves them with nothing about the app changing - and until 2026-12-23 that
    arrived as "a change of instrument rather than a change in the app", which sent a reader to re-record a
    measurement that had not moved. The plate is content, and it is named as content."""
    if not recorded or not current or recorded == current:
        return None
    return ('CONTENT CHANGED: these rows were measured over wallpaper %r and this run is over %r - the plate '
            'behind the ink moved, not the ink. Re-record with --record and a reason that names the change.'
            % (recorded, current))


def tolerance_for(theme, override):
    """How far a label may drop before it is a regression, and why. Pure, so it can be proved without a device.

    Returns (tolerance, reason). A theme with no measured spread and no override is (None, why): the honest
    answer is that nobody has measured how much this instrument moves on that theme, and a default there
    would be a number nothing supports."""
    if override is not None:
        return float(override), 'given on the command line'
    if theme in TOLERANCE:
        return TOLERANCE[theme][0], 'the %s theme: %s' % (theme, TOLERANCE[theme][1])
    return None, ('the theme %r has no measured repeat spread, so how far a label may drop before it is a '
                  'regression was not established. Pass --tolerance, or add the theme to TOLERANCE with the '
                  'runs that measured it.' % theme)


def self_test():
    ok = 0
    total = 8
    t, why = tolerance_for('dark', None)
    if t == 1.5 and 'ink change' in why:
        ok += 1; print('ok   the dark theme takes its chosen figure and says it was chosen')
    else:
        print('FAIL dark theme gave %r (%s)' % (t, why))
    if (wallpaper_verdict('411-organic-bloom-dark.jpg@a1b2c3', '411-organic-bloom-dark.jpg@d4e5f6')
            and 'CONTENT CHANGED' in wallpaper_verdict('411@a1', '411@d4')
            and wallpaper_verdict('411@a1', '411@a1') is None
            and wallpaper_verdict('', '411@a1') is None
            and wallpaper_verdict('411@a1', '') is None):
        ok += 1; print('ok   a changed wallpaper is content, and an unknown one on either side is not a verdict')
    else:
        print('FAIL the wallpaper rule did not tell a changed plate from an unchanged or unknown one')
    t, why = tolerance_for('sepia', None)
    if t is None and 'no measured repeat spread' in why:
        ok += 1; print('ok   a theme nobody measured is a could-not-run rather than a number')
    else:
        print('FAIL an unmeasured theme returned %r (%s)' % (t, why))
    t, why = tolerance_for('sepia', 0.4)
    if t == 0.4 and 'command line' in why:
        ok += 1; print('ok   an explicit tolerance is used and says it came from the caller')
    else:
        print('FAIL an override returned %r (%s)' % (t, why))
    if other_machine('ubuntu24 20261129.15.1', 'ubuntu24 20261210.2', 'runner image'):
        ok += 1; print('ok   a baseline recorded on another runner image is not a finding about the label')
    else:
        print('FAIL a different runner image was treated as comparable')
    if not other_machine('ubuntu24 20261129.15.1', 'ubuntu24 20261129.15.1', 'runner image'):
        ok += 1; print('ok   the same runner image is comparable')
    else:
        print('FAIL the same runner image was treated as a different machine')
    if not other_machine(None, 'ubuntu24 20261129.15.1', 'runner image') and \
            not other_machine('ubuntu24 20261129.15.1', '', 'runner image'):
        ok += 1; print('ok   an unrecorded or unread machine is not called a mismatch, it is called unknown')
    else:
        print('FAIL a missing machine name was called a mismatch')
    # --record with no reason must be a could-not-run, not a regression: it records nothing and judges
    # nothing, and a 1 here is what made the gate report a refused recording as a contrast failure.
    argv, saved = sys.argv, os.environ.pop('CONTRAST_RECORD_REASON', None)
    try:
        sys.argv = ['contrast.py', '--labels', os.devnull, '--bare', os.devnull, '--record']
        rc = main()
    finally:
        sys.argv = argv
        if saved is not None:
            os.environ['CONTRAST_RECORD_REASON'] = saved
    if rc == 3:
        ok += 1; print('ok   --record with no reason is a could-not-run, not a regression')
    else:
        print('FAIL --record with no reason returned %r, and a refusal is not a verdict on the label' % (rc,))
    # THE FLOOR SCALES WITH THE PANEL, and it must not be so low that a box with nothing drawn in it passes.
    total += 4
    if min_core_px(1080) == 12 and min_core_px(720) == 8:
        ok += 1; print('ok   the glyph-core floor is a proportion of the panel: 12 at 1080, 8 at 720')
    else:
        print('FAIL the floor is %r at 1080 and %r at 720, and it is meant to be 12 and 8'
              % (min_core_px(1080), min_core_px(720)))
    # A label that is not drawn: an empty mask is not a glyph at any floor.
    good, why = plausible_core(set(), 0, 0, 40, 20, min_core_px(720))
    if not good and 'no pixel in the box' in why:
        ok += 1; print('ok   a box with nothing drawn in it is NOT MEASURED at the 720 floor')
    else:
        print('FAIL an empty mask came back %r (%s) at the 720 floor' % (good, why))
    # The floor in both directions: one pixel under it is not a glyph, and exactly the floor is.
    below = {(i, 0) for i in range(min_core_px(720) - 1)}
    at = {(i, 0) for i in range(min_core_px(720))}
    g1, w1 = plausible_core(below, 0, 0, 40, 20, min_core_px(720))
    g2, w2 = plausible_core(at, 0, 0, 40, 20, min_core_px(720))
    if (not g1) and g2:
        ok += 1; print('ok   one pixel under the floor is not a glyph and exactly the floor is')
    else:
        print('FAIL the floor does not bite: %r (%s) below, %r (%s) at it' % (g1, w1, g2, w2))
    # A box filled edge to edge is not a glyph either, whatever the floor: that is the guard that stops a
    # lowered floor from turning "the whole box is one colour" into a reading of a label.
    full = {(x, y) for x in range(40) for y in range(20)}
    g3, w3 = plausible_core(full, 0, 0, 40, 20, min_core_px(720))
    if (not g3) and 'the whole box' in w3:
        ok += 1; print('ok   a box painted edge to edge is refused at the 720 floor as it was at 1080')
    else:
        print('FAIL a filled box came back %r (%s)' % (g3, w3))
    # A WRONG COLOUR MUST STILL FAIL AT THE LOWER FLOOR. The floor decides whether there is a reading at all;
    # the comparison decides whether the reading is right, and both halves need a case that can fail. This
    # plants them on a synthetic frame pair: a nine-pixel glyph - a size that only clears the 720 floor -
    # drawn first in the ink and then in a wrong colour, put through the same mask -> median -> ratio path the
    # gate uses. On the old build the nine-pixel core was rejected by the twelve-pixel floor, so this case
    # could not produce a reading at all and fails loudly rather than passing quietly.
    total += 2

    def _median_for(ink):
        W, H = 40, 20
        bare = {(x, y): (255, 255, 255) for x in range(W) for y in range(H)}
        lit = dict(bare)
        for dx in range(3):
            for dy in range(3):
                lit[(10 + dx, 8 + dy)] = ink
        core = core_mask(lit, bare, 0, 0, W, H)
        interior = erode(core, FRINGE_PX) or core
        good, why = plausible_core(interior, 0, 0, W, H, min_core_px(720))
        if not good:
            return None, why, len(core)
        vals = sorted(ratio(lit[p], bare[p]) for p in interior)
        return percentile(vals, 0.5), '', len(interior)

    # A MOVING WALL MUST NOT BE READ AS A GLYPH. With the decile gone, the mask is every pixel that changed, so
    # the whole-box guard is the only thing between a real measurement and a wallpaper that moved between the
    # two captures being scored as ink. This plants exactly that: a box whose every pixel differs by more than
    # the threshold, which must come back refused as the whole box and not as a reading.
    total += 1
    W, H = 40, 20
    _bare = {(x, y): (40, 40, 40) for x in range(W) for y in range(H)}
    _moved = {(x, y): (90, 90, 90) for x in range(W) for y in range(H)}
    _whole = core_mask(_moved, _bare, 0, 0, W, H)
    _g, _w = plausible_core(erode(_whole, FRINGE_PX) or _whole, 0, 0, W, H, min_core_px(720), raw=_whole)
    if (not _g) and 'the whole box' in _w:
        ok += 1; print('ok   a box where every pixel moved is refused as the whole box, not read as ink')
    else:
        print('FAIL a wholly-moved box came back %r (%s)' % (_g, _w))

    # THE END IS MEASURED, NOT DECLARED. The regression this replaced: the mask was told the ink's colour and
    # pointed at the opposite end of the box, so a page whose ink was right read "no pixel in the box was at
    # its extreme". These two cases plant a box whose ink is at the dark end and pass a colour at the light
    # end, which is exactly what a stale declared value did on 2026-12-17.
    total += 2

    def _end_case(ink, wall):
        W, H = 40, 20
        bare = {(x, y): wall for x in range(W) for y in range(H)}
        lit = dict(bare)
        for dx in range(3):
            for dy in range(3):
                lit[(10 + dx, 8 + dy)] = ink
        core = core_mask(lit, bare, 0, 0, W, H)
        interior = erode(core, FRINGE_PX) or core
        good, why = plausible_core(interior, 0, 0, W, H, min_core_px(720))
        if not good:
            return None, why
        vals = sorted(ratio(lit[p], bare[p]) for p in interior)
        return percentile(vals, 0.5), ''

    dark_ink, why_dark = _end_case((20, 20, 20), (250, 250, 250))
    if dark_ink is not None and dark_ink >= 15:
        ok += 1
        print('ok   a dark glyph on a light box is found with no declared colour, at %.1f:1' % dark_ink)
    else:
        print('FAIL a dark glyph on a light box was not found without a declared colour (%s)' % (why_dark,))
    # AND A LABEL THAT IS GENUINELY UNREADABLE STILL MEASURES AND STILL FAILS. A mask that stops refusing is
    # not a fix: this ink is a few levels from its wall, so the row must produce a real reading - not
    # NOT MEASURED - and that reading must be far below what a person can read.
    weak_ink, why_weak = _end_case((232, 232, 232), (250, 250, 250))
    if weak_ink is not None and weak_ink < 3.0:
        ok += 1
        print('ok   a white-on-white glyph measures %.2f:1 and fails, rather than not measuring' % weak_ink)
    else:
        print('FAIL a white-on-white glyph gave %r (%s) instead of a failing measurement'
              % (weak_ink, why_weak))

    right, why_right, n_right = _median_for((0, 0, 0))
    wrong, why_wrong, n_wrong = _median_for((150, 150, 150))
    if right is not None and right >= 15:
        ok += 1
        print('ok   a glyph in the ink reads %.1f:1 from a %d-pixel core at the 720 floor' % (right, n_right))
    else:
        print('FAIL the ink gave %r from %d px at the 720 floor (%s)' % (right, n_right, why_right))
    if wrong is not None and right is not None and wrong < 4.5 and wrong < right - 5:
        ok += 1
        print('ok   the same glyph in a wrong colour reads %.1f:1 against %.1f:1, which the comparison fails'
              % (wrong, right))
    else:
        print("FAIL a wrong ink read %r (%s) against the ink's %r, and it must read far worse"
              % (wrong, why_wrong, right))
    # THE MARGIN ROW: a label inside the margin is thin, one with room is not, and one under the floor is
    # reported by the row that already exists rather than by this one.
    total += 3
    planted = [{'label': 'on the floor', 'whole_p05': 4.661},
               {'label': 'with room', 'whole_p05': 9.606},
               {'label': 'under it', 'whole_p05': 4.2},
               {'label': 'not measured', 'whole_p05': None}]
    thin = dict(thin_margins(planted, 4.5, 0.5))
    if thin == {'on the floor': 4.661}:
        ok += 1; print('ok   a label 0.161 over the floor is thin, one with room is not, and one under it '
                       'is left to the under row')
    else:
        print('FAIL the margin row reported %r, and only the label inside the margin is thin' % (thin,))
    if thin_margins([{'label': 'exactly the floor', 'whole_p05': 4.5}], 4.5, 0.5):
        ok += 1; print('ok   a label exactly on the floor is thin, not green')
    else:
        print('FAIL a label exactly on the floor was not reported as thin')
    if thin_margins([{'label': 'with room', 'whole_p05': 5.0}], 4.5, 0.5) == []:
        ok += 1; print('ok   a label exactly at the margin edge has room and is not thin')
    else:
        print('FAIL a label at the margin edge was called thin, and the margin is the boundary it clears')
    print('contrast self-test: %d of %d' % (ok, total))
    return 0 if ok == total else 1


if __name__ == '__main__':
    if '--self-test' in sys.argv[1:]:
        sys.exit(self_test())
    sys.exit(main())

#!/usr/bin/env python3
"""Judge the event-triggered burst that photographs the app's opening cover fade.

The question is narrow: when the app hands the screen over from its own cover to the page, does the
cover fade or is it cut?

It is answered here from the pictures, but not by looking for ink. Trimming a frame down to "the ink
that is not the fill colour" measures the page's own header and edges - on real frames from run
48286513165 that came back as 310 dp and 317 dp against an 83 dp mark - and a check like that cannot
tell "the cover is over the page" from "the page has dark pixels there".

What it can do is compare two frames of the same burst, pixel for pixel, with the fill known:
  a frame taken while the cover is fading is the page blended with the cover's fill, so it differs
  from the bare page by part of the fill-to-page distance;
  a cut is either the cover at full opacity (the fill, and the mark on it) or the bare page, never
  something in between;
  and a frame that is the bare page, taken inside the app's own fade window, is a cut - that is the
  case this check exists for.
The end action that removes the cover from the view tree runs on the main thread and is late by
however busy that thread is, so it is not used as the verdict. It stays in the log, named for what it
is: the animation's start plus the queue delay of its end action.

What can be answered exactly is arithmetic on one clock. The app logs the fade's start and end in
SystemClock.elapsedRealtime milliseconds; the burst stamps each frame's screencap with the device's
/proc/uptime in milliseconds, taken before and after the capture. Both count from boot and both
include suspend, so they are comparable, and a frame whose capture began inside [start, end] proves
the cover was on screen at that moment. The app's uptimeMillis, which its firstframe and pagepaint
numbers use, stops during deep sleep: it is a different clock and is not compared here.

The 0 end of the coordinate is the fill the app itself painted, passed in as COVER_FILL from the
firstframe line the app logs (bg=#rrggbb). The app takes that value from res/values/colors.xml
splash_bg, which the starting window's layer-list also references and values-night overrides, so the
judge holds no copy of the colour: a copy here would keep measuring the old one after a theme change.
No COVER_FILL and this refuses to judge, because it would not know where 0 is.

Exit: 0 a frame inside the fade window shows the cover blended with the page.
      1 the fade lasted 0 ms or less, or a frame inside the window shows the bare page: a cut.
      2 the fade existed but no frame began its capture inside it, or the only frame inside it shows
        the cover at full opacity: the instrument could not see the fade, which is not a pass.
      3 the app never logged both ends of the fade: nothing to time.
"""
import os
import re
import subprocess
import sys

# The gate exit codes come from one file, so this judge cannot invent its own: 1 is a measured failure,
# 3 is could-not-run. Every "return COULD_NOT_RUN" below was a could-not-run wearing the argument-error code, which
# also meant eight distinct reasons all arrived at the caller as the same row.
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..', '..', 'tools', 'gate'))
from verdict import COULD_NOT_RUN  # noqa: E402


DENSITY = float(os.environ.get('FRAME_DENSITY', '2.625'))
LOG = os.environ.get('FADE_LOG', '/tmp/almahdy-fade-log.txt')


def read_fade(path):
    """The app's own lines: the fade's start, the duration it asked for, and when the cover left."""
    start = end = dur = None
    try:
        with open(path, errors='replace') as fh:
            for line in fh:
                m = re.search(r'\bat=(\d+)', line)
                if not m:
                    continue
                if 'cover fade starts' in line:
                    start = int(m.group(1))
                    end = None      # an end from an earlier launch is not this launch's end
                    d = re.search(r'\bduration=(\d+)', line)
                    dur = int(d.group(1)) if d else None
                elif 'cover gone' in line and start is not None:
                    end = int(m.group(1))
    except OSError:
        pass
    return start, end, dur


# The cover's own fill, as the app painted it. Not a literal: the app logs the fill it used on its
# firstframe line, and that value comes from res/values/colors.xml splash_bg, so the judge and the app
# read one definition. An empty or malformed value means this judge does not know where 0 is, and it
# refuses rather than measuring from a colour it made up.
def cover_colour():
    raw = (os.environ.get('COVER_FILL') or '').strip()
    m = re.match(r'^#([0-9a-fA-F]{6})$', raw)
    if not m:
        return None, raw
    v = m.group(1)
    return (float(int(v[0:2], 16)), float(int(v[2:4], 16)), float(int(v[4:6], 16))), raw


def patch_mean(path, geom):
    """Mean colour of a small patch of a frame, as three 0-255 floats, or None."""
    r = subprocess.run(['magick', path, '-crop', geom, '+repage',
                        '-format', '%[fx:mean.r*255] %[fx:mean.g*255] %[fx:mean.b*255]', 'info:'],
                       capture_output=True, text=True)
    parts = (r.stdout or '').split()
    if len(parts) != 3:
        return None
    try:
        return tuple(float(x) for x in parts)
    except ValueError:
        return None


def dist(a, b):
    """Straight-line distance between two RGB triples, on the 0-255 scale."""
    return sum((x - y) ** 2 for x, y in zip(a, b)) ** 0.5


# The patch is chosen from the frames, not pinned in this file. A patch chosen once is a guess about a
# page that changes: run 48352706547 measured its top-left 40x40 at rgb(246,241,235) on the page and
# rgb(244,239,232) on the cover - 4.3 apart, the same cream - while the rest of that page was #11161d,
# and two bare-page frames differed by 330.8 in that corner because the page's own header was moving
# through it. The judge refused, correctly, and the run went unmeasured for a choice nobody re-checked.
GRID_W, GRID_H = 18, 40     # cells; 60x60 px each on a 1080x2400 device


def grid(path):
    """One frame as a coarse grid of mean colours: {(col, row): (r, g, b)}, or None."""
    r = subprocess.run(['magick', path, '-resize', '%dx%d!' % (GRID_W, GRID_H), '-depth', '8', 'txt:-'],
                       capture_output=True, text=True)
    cells = {}
    for line in (r.stdout or '').splitlines():
        m = re.match(r'^(\d+),(\d+):\s*\((\d+),(\d+),(\d+)', line)
        if m:
            cells[(int(m.group(1)), int(m.group(2)))] = (
                float(m.group(3)), float(m.group(4)), float(m.group(5)))
    if len(cells) != GRID_W * GRID_H:
        return None
    return cells


def choose_cell(grids, after_ids, first_id, cover_rgb, w, h):
    """The cell where the cover and the page are furthest apart and the page is steadiest.

    The cover is one flat fill, so almost every cell starts at the fill; the cell that is worth reading
    is the one the page fills with something else and leaves alone between frames. A cell that shows
    the fill in the first frame inside the window is preferred, because there 0 is a fact rather than an
    assumption - and when the app cut, no cell can show the fill and the preference simply does not
    apply.
    """
    best = None
    for col in range(w):
        for row in range(h):
            page_vals = [grids[j][(col, row)] for j in after_ids if (col, row) in grids[j]]
            if len(page_vals) < 2:
                continue
            page = tuple(sum(v[i] for v in page_vals) / len(page_vals) for i in range(3))
            span = dist(page, cover_rgb)
            noise = max([dist(a, b) for a in page_vals for b in page_vals] or [0.0])
            first = grids[first_id].get((col, row))
            cover_like = first is not None and dist(first, cover_rgb) <= 25.0
            score = span - 2.0 * noise + (1000.0 if cover_like else 0.0)
            if best is None or score > best[0]:
                best = (score, (col, row), page, span, noise, cover_like)
    return best


# The thresholds are measured, not chosen. Two frames that are both known to be the bare page - the
# first taken after the app logged the cover gone and a later one from the same burst - give the
# instrument's own noise floor for this run, on this emulator, at this cadence. Everything else is
# that floor plus a margin. A fixed number would be a guess about the capture pipeline: it holds for
# a lossless PNG and quietly turns a real page into "not the page" the day anything in the chain
# resizes, converts colour or compresses. A judge that measures its own noise cannot be defeated that
# way, and it prints the floor it used so a drift is visible instead of being absorbed.
PAGE_MARGIN = 2.0    # levels of 255 above the measured noise floor that still counts as the page
FULL_MARGIN = 10.0   # levels above the floor that counts as the cover at full opacity
MIN_SPAN = 20.0      # the cover and the page must be this far apart on the patch, or there is nothing to read
MARGIN = 0.05        # of the coordinate, at each end, that the page's own variation is not allowed to fill


def read_frames(d):
    frames = []
    try:
        with open(os.path.join(d, 'ts.txt')) as fh:
            for line in fh:
                p = line.split()
                if len(p) == 3:
                    frames.append((int(p[0]), int(p[1]), int(p[2])))
    except OSError:
        pass
    return frames


def main():
    d = sys.argv[1] if len(sys.argv) > 1 else '/tmp/frames-fade-pull'
    frames = read_frames(d)
    start, end, dur = read_fade(LOG)

    print('burst: %d frame(s) stamped with /proc/uptime ms since boot (includes suspend)' % len(frames))
    for i, ub, ua in frames:
        cost = ua - ub
        if start is None:
            print('  f%02d capture %d ms, began at %d ms' % (i, cost, ub))
        else:
            print('  f%02d capture %d ms, began %+d ms from the app\'s fade start, ended %+d ms'
                  % (i, cost, ub - start, ua - start))
    costs = [ua - ub for _, ub, ua in frames]
    if costs:
        print('burst: screencap costs %d-%d ms here, so a fade shorter than that can only be in the '
              'first frame of the burst, and only if its capture began inside the fade' % (min(costs), max(costs)))

    # The window is the duration the app asked its animation for. The removal line is a main-thread
    # post that can run late by a second, and on run 48348089743 it did not appear at all inside the
    # burst's dump - which refused a run whose four frames were all inside the window the app had
    # logged. So a logged duration is enough to judge: the removal is reported when it is there and
    # named as missing when it is not, and neither is used as the window.
    if start is None or (end is None and dur is None):
        print('NOT MEASURED: the app logged %s, so there is no fade window to time'
              % ('neither end' if start is None and end is None
                 else 'a fade start but neither a duration nor a removal'))
        return 3

    span = (end - start) if end is not None else dur
    if end is None:
        print('fade: starts %d, no removal line in this dump; the window comes from the %d ms the app '
              'asked its animation for' % (start, dur))
    else:
        print('fade: starts %d, gone %d on clock=elapsedRealtime, span %d ms' % (start, end, span))
    # The gate asserts on these rather than parsing the sentences above: a run that measures the
    # fade's length has to be able to fail on it, and a sentence is not something a shell can compare.
    print('FADE_START_MS=%d' % start)
    if end is not None:
        print('FADE_GONE_MS=%d' % end)
    print('FADE_SPAN_MS=%d' % span)
    if frames:
        print('FADE_FIRST_OFFSET_MS=%d' % (frames[0][1] - start))
        print('FADE_FIRST_CAPTURE_MS=%d' % (frames[0][2] - frames[0][1]))
    if span <= 0:
        print('FAIL: the fade lasted %d ms on the app\'s own clock - a start and an end on the same '
              'millisecond is a cut, and this is the regression the burst exists to catch' % span)
        return 1

    # The window the fade actually occupies: from the app's own fade line to the moment the
    # animation it asked for ends. NOT [start, cover gone]: the cover is removed by a main-thread
    # post that ran 1071 ms late on run 48325767078, and a frame in that gap is the bare page with a
    # finished fade behind it. Judging that as a cut would be a false failure on the one check that
    # exists to catch a real one.
    if dur:
        win_end = start + dur
        if end is None:
            print('fade window: %d..%d on the app\'s own clock - the fade line plus the %d ms the app '
                  'asked the animation for; this dump carries no removal line, so the end action is '
                  'not reported and not used' % (start, win_end, dur))
        else:
            print('fade window: %d..%d on the app\'s own clock - the fade line plus the %d ms the app '
                  'asked the animation for (the cover was removed at %d, %d ms later, by a main-thread '
                  'post and that is not the fade)' % (start, win_end, dur, end, end - win_end))
    else:
        win_end = end
        print('fade window: %d..%d on the app\'s own clock - the app did not log a duration, so the '
              'removal is the only end it gives; a frame in the gap before the removal is the bare '
              'page and cannot be told from a cut' % (start, win_end))
    inside = [(i, ub, ua) for i, ub, ua in frames if start <= ub <= win_end]
    if not inside:
        print('NOT MEASURED: the fade lasted %d ms and no frame of the burst began its capture '
              'inside it; the burst is slower than the fade, so whether the cover was visible is '
              'unproven rather than failed' % (win_end - start))
        print('FADE_BLEND=none')
        return COULD_NOT_RUN

    # The bare page, from the same burst: the frames that began after the app logged the cover gone.
    after = [(j, u) for j, u, _ in frames if u > win_end]
    if not after:
        print('NOT MEASURED: no frame of this burst was taken after the cover was gone, so there is no '
              'bare page from the same launch to measure against')
        print('FADE_BLEND=none')
        return COULD_NOT_RUN

    # The patch judge. One corner of the screen is one colour on the cover and another on the page,
    # and it is the same 40x40 pixels in every frame of the burst, so the page's own moving content
    # cannot reach the number. Each frame then has a single coordinate: how far its patch has travelled
    # from the cover's colour towards the page's - 0 at the cover, 1 at the page. A fade is a run of
    # values in between; a cut is 0 and then 1 with nothing between them.
    #
    # This replaces comparing a whole frame against a flat fill, which measured how much the mark
    # stands out from the fill and could not tell a full cover from one at eighty percent: run
    # 48344368870 read 19.89 from the fill at 128 ms into a 1200 ms fade, and that is what the full
    # cover reads too. It also replaces the two-threshold noise floor taken from two moving page
    # frames, which came to 81 of 255 in that run and swamped every blend it was meant to detect.
    cover_rgb, cover_raw = cover_colour()
    if cover_rgb is None:
        print('NOT MEASURED: the cover colour was not passed in as COVER_FILL (got %r), so this judge '
              'does not know where 0 on its coordinate is. The app logs it on its firstframe line '
              '(bg=#rrggbb) from res/values/colors.xml splash_bg; a literal here would be a second copy '
              'that kept measuring the old colour after a theme change' % cover_raw)
        print('FADE_BLEND=none')
        return COULD_NOT_RUN
    print('cover fill: %s, from the app\'s own firstframe line' % cover_raw)

    # Every frame once, as a grid, and then the patch is chosen from what the frames actually show.
    grids = {}
    for i, _ub, _ua in frames:
        g = grid(os.path.join(d, 'f%02d.png' % i))
        if g:
            grids[i] = g
    after_ids = [j for j, _u in after if j in grids]
    if len(after_ids) < 2:
        print('NOT MEASURED: %d frame(s) taken after the cover was gone could be read as a grid, and '
              'the page needs two to be told from its own movement' % len(after_ids))
        print('FADE_BLEND=none')
        return COULD_NOT_RUN
    first_id = inside[0][0]
    if first_id not in grids:
        print('NOT MEASURED: the first frame inside the window could not be read, so there is no frame '
              'at the cover end to anchor the coordinate')
        print('FADE_BLEND=none')
        return COULD_NOT_RUN
    pinned = os.environ.get('FADE_PATCH')
    if pinned:
        m = re.match(r'^(\d+)x(\d+)\+([0-9]+)\+([0-9]+)$', pinned)
        if not m:
            print('NOT MEASURED: FADE_PATCH %r is not a WxH+X+Y patch' % pinned)
            print('FADE_BLEND=none')
            return COULD_NOT_RUN
        cell = None
        px, py = int(m.group(3)), int(m.group(4))
        print('patch: pinned to %s by FADE_PATCH' % pinned)
        def value_of(i):
            return patch_mean(os.path.join(d, 'f%02d.png' % i), pinned)
        page_vals = [v for v in (value_of(j) for j in after_ids) if v]
        if len(page_vals) < 1:
            print('NOT MEASURED: the pinned patch could not be read from the frames after the cover')
            print('FADE_BLEND=none')
            return COULD_NOT_RUN
        page_rgb = tuple(sum(v[i] for v in page_vals) / len(page_vals) for i in range(3))
        span = dist(page_rgb, cover_rgb)
        noise = max([dist(a, b) for a in page_vals for b in page_vals] or [0.0])
        where = pinned
    else:
        best = choose_cell(grids, after_ids, first_id, cover_rgb, GRID_W, GRID_H)
        if best is None:
            print('NOT MEASURED: no cell of the grid could be read from the frames')
            print('FADE_BLEND=none')
            return COULD_NOT_RUN
        _score, cell, page_rgb, span, noise, cover_like = best
        col, row = cell
        where = 'cell %d,%d of an %dx%d grid' % (col, row, GRID_W, GRID_H)
        first = grids[first_id][cell]
        print('patch: chosen from the frames - %s, which on this page is rgb(%.0f,%.0f,%.0f) against '
              'the cover\'s rgb(%.0f,%.0f,%.0f), %.1f apart; the first frame inside the window reads '
              'rgb(%.0f,%.0f,%.0f) there%s'
              % (where, page_rgb[0], page_rgb[1], page_rgb[2], cover_rgb[0], cover_rgb[1], cover_rgb[2],
                 span, first[0], first[1], first[2],
                 '' if cover_like else ', which is not the cover - this page may have cut'))

    # The coordinate's two ends have to be far enough apart for the coordinate to mean anything. If the
    # page's colour there matched the cover's, every frame would read the same value, a cut would read
    # as a stall at worst, and the judge would have quietly stopped measuring.
    print('patch %s: page rgb(%.0f,%.0f,%.0f) against the cover rgb(%.0f,%.0f,%.0f), %.1f apart on this '
          'run; two bare-page frames differ by %.1f'
          % (where, page_rgb[0], page_rgb[1], page_rgb[2], cover_rgb[0], cover_rgb[1], cover_rgb[2],
             span, noise))
    if span < MIN_SPAN:
        print('NOT MEASURED: the cover and the page are only %.1f apart on %s, under the %.0f this judge '
              'needs to tell them apart - every frame would read the same value there, so a cut could '
              'not be seen either' % (span, where, MIN_SPAN))
        print('FADE_BLEND=none')
        return COULD_NOT_RUN
    band = 1.0 - 2.0 * (noise / span) - 2.0 * MARGIN
    print('band: the page varies %.1f of the %.1f between the ends, leaving %.2f of the coordinate in '
          'which a blend can be told from either end' % (noise, span, band))
    if band < 0.5:
        print('NOT MEASURED: two bare-page frames of this burst differ by %.1f on %s, which is %.0f%% of '
              'the %.1f between the cover and the page - the band left for a blend is %.2f of the '
              'coordinate, so nothing in these frames could be told from either end'
              % (noise, where, 100.0 * noise / span, span, band))
        print('FADE_BLEND=none')
        return COULD_NOT_RUN

    seen = []
    for k, ub, _ua in inside:
        if k not in grids:
            continue
        if pinned:
            m = patch_mean(os.path.join(d, 'f%02d.png' % k), pinned)
        else:
            m = grids[k].get(cell)
        if m:
            seen.append((k, ub - start, dist(m, cover_rgb) / span, m))
    for k, at, frac, m in seen:
        print('  f%02d began its capture +%d ms into the window, patch rgb(%.0f,%.0f,%.0f): %.2f of the '
              'way from the cover to the page' % (k, at, m[0], m[1], m[2], frac))
    low = noise / span + MARGIN
    high = 1.0 - noise / span - MARGIN
    at_page = [s for s in seen if s[2] >= high]
    if at_page:
        k, at, frac, _m = at_page[0]
        print('FAIL: f%02d was taken %d ms into the app\'s own %d ms fade window and its patch is the '
              'page (%.2f of the way from the cover): the cover was gone before the window closed, '
              'which is a cut' % (k, at, win_end - start, frac))
        print('FADE_BLEND=page')
        return 1
    mid = [s for s in seen if low <= s[2] <= high]
    if mid:
        k, at, frac, _m = mid[0]
        print('FADE_BLEND_AT_MS=%d' % at)
        print('PASS: f%02d was taken %d ms into the app\'s own %d ms fade window and its patch is '
              '%.2f of the way from the cover to the page - the cover is drawn part way over the page, '
              'which a cut cannot produce. This is a blend at the duration the app logged, not at the '
              'shipping one.'
              % (k, at, win_end - start, frac))
        print('FADE_BLEND=blend')
        return 0
    k, at, frac, _m = seen[-1]
    print('NOT MEASURED: every frame inside the %d ms window is still the cover - the last, f%02d at '
          '+%d ms, is %.2f of the way to the page - so the fade had not begun, or had not advanced, '
          'when those frames were taken. That is not a pass.' % (win_end - start, k, at, frac))
    print('FADE_BLEND=full')
    return COULD_NOT_RUN


if __name__ == '__main__':
    sys.exit(main())

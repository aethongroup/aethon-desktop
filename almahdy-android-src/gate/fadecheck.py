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


# The cover's own fill, from the app's launch package: the light fill of #f4efe8. A blended frame is
# the page mixed with this colour, so the further a frame is from the page and the closer it is to
# this, the more cover is on it.
FILL = os.environ.get('COVER_FILL', '#f4efe8')


def rmse(a, b):
    """Root-mean-square difference between two images, on the 0-255 scale, or None."""
    r = subprocess.run(['magick', 'compare', '-metric', 'RMSE', a, b, 'null:'],
                       capture_output=True, text=True)
    m = re.search(r'\(([0-9.]+)\)', r.stderr or '')
    if not m:
        return None
    return float(m.group(1)) * 255.0


def fill_image(path, out):
    """A flat image in the cover's fill, the same size as the frame."""
    r = subprocess.run(['magick', 'identify', '-format', '%wx%h', path],
                       capture_output=True, text=True)
    size = (r.stdout or '').strip()
    if not size:
        return None
    r = subprocess.run(['magick', '-size', size, 'xc:' + FILL, out], capture_output=True, text=True)
    return out if r.returncode == 0 else None


# The thresholds are measured, not chosen. Two frames that are both known to be the bare page - the
# first taken after the app logged the cover gone and a later one from the same burst - give the
# instrument's own noise floor for this run, on this emulator, at this cadence. Everything else is
# that floor plus a margin. A fixed number would be a guess about the capture pipeline: it holds for
# a lossless PNG and quietly turns a real page into "not the page" the day anything in the chain
# resizes, converts colour or compresses. A judge that measures its own noise cannot be defeated that
# way, and it prints the floor it used so a drift is visible instead of being absorbed.
PAGE_MARGIN = 2.0    # levels of 255 above the measured noise floor that still counts as the page
FULL_MARGIN = 10.0   # levels above the floor that counts as the cover at full opacity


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

    if start is None or end is None:
        print('NOT MEASURED: the app logged %s, so there is no fade window to time'
              % ('neither end' if start is None and end is None else 'only one end'))
        return 3

    span = end - start
    print('fade: starts %d, gone %d on clock=elapsedRealtime, span %d ms' % (start, end, span))
    # The gate asserts on these rather than parsing the sentences above: a run that measures the
    # fade's length has to be able to fail on it, and a sentence is not something a shell can compare.
    print('FADE_START_MS=%d' % start)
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
        return 2

    i, ub, _ua = inside[0]
    at = ub - start
    print('FADE_BLEND_AT_MS=%d' % at)
    print('frame f%02d began its capture %d ms into the %d ms fade window'
          % (i, at, win_end - start))

    # The page, from the same burst: the first frame that began after the app logged the cover gone.
    after = [(j, u) for j, u, _ in frames if u > win_end]
    if not after:
        print('NOT MEASURED: no frame of this burst was taken after the cover was gone, so there is '
              'no bare page from the same launch to compare the fade against')
        print('FADE_BLEND=none')
        return 2
    pj, pub = after[0]
    fpath = os.path.join(d, 'f%02d.png' % i)
    ppath = os.path.join(d, 'f%02d.png' % pj)
    if not (os.path.exists(fpath) and os.path.exists(ppath)):
        print('NOT MEASURED: the burst frames f%02d.png and f%02d.png are not both on disk, so the '
              'pixels were not compared' % (i, pj))
        print('FADE_BLEND=none')
        return 2

    # The instrument's noise floor, measured on this run: two frames that are both bare page.
    if len(after) < 2:
        print('NOT MEASURED: this burst has only %d frame after the cover was gone, and two are '
              'needed to measure the instrument\'s own noise floor - the comparison would rest on a '
              'threshold nobody calibrated' % len(after))
        print('FADE_BLEND=none')
        return 2
    qj, qub = after[1]
    qpath = os.path.join(d, 'f%02d.png' % qj)
    floor = rmse(ppath, qpath) if os.path.exists(qpath) else None
    if floor is None:
        print('NOT MEASURED: the noise floor could not be measured from f%02d and f%02d'
              % (pj, qj))
        print('FADE_BLEND=none')
        return 2
    page_thr = floor + PAGE_MARGIN
    full_thr = floor + FULL_MARGIN
    print('noise floor: two bare-page frames (f%02d, f%02d) differ by RMSE %.2f of 255, so this run '
          'calls the page at %.2f and the full cover at %.2f'
          % (pj, qj, floor, page_thr, full_thr))
    print('FADE_NOISE_FLOOR=%.2f' % floor)
    print('FADE_PAGE_THR=%.2f' % page_thr)
    print('FADE_FULL_THR=%.2f' % full_thr)

    d_page = rmse(fpath, ppath)
    fpath_fill = fill_image(fpath, os.path.join(d, 'fill-%02d.png' % i))
    d_fill = rmse(fpath, fpath_fill) if fpath_fill else None
    print('blend: f%02d against the bare page (f%02d) differs by RMSE %.2f of 255; against the '
          'cover\'s flat fill by %s'
          % (i, pj, d_page if d_page is not None else -1.0,
             ('%.2f' % d_fill) if d_fill is not None else 'unreadable'))
    if d_page is None:
        print('NOT MEASURED: the two frames could not be compared (ImageMagick returned no metric)')
        print('FADE_BLEND=none')
        return 2
    print('FADE_BLEND_RMSE_PAGE=%.2f' % d_page)
    if d_fill is not None:
        print('FADE_BLEND_RMSE_FILL=%.2f' % d_fill)

    if d_page <= page_thr:
        print('FAIL: f%02d was taken %d ms into the app\'s own fade window and it is the bare page '
              '(%d ms from the frame it is compared with, RMSE %.2f): the cover was gone before the '
              'fade window closed, which is a cut' % (i, at, pub - ub, d_page))
        print('FADE_BLEND=page')
        return 1
    if d_fill is not None and d_fill <= full_thr:
        print('NOT MEASURED: f%02d was taken %d ms into the fade window and it is the cover at full '
              'opacity (RMSE %.2f from the flat fill): the window moved under the stamp, or the fade '
              'had not begun. That is not a pass.'
              % (i, at, d_fill))
        print('FADE_BLEND=full')
        return 2

    # The fade ended somewhere between the last frame that still showed the cover blended and the
    # first that showed the bare page. That gap bounds the fade from above at this cadence; it is not
    # the fade's duration, and with a 320 ms screencap it can only ever be a bound.
    bound = pub - ub
    print('FADE_BLEND_WINDOW_MS=%d' % bound)
    print('PASS: f%02d was taken %d ms into the fade and it is the page blended with the cover '
          '(RMSE %.2f from the bare page, %.2f from the flat fill): the cover was drawn part way '
          'over the page, which a cut cannot produce. The fade ended inside the %d ms before f%02d '
          'showed the bare page, so that bounds it from above at this cadence'
          % (i, at, d_page, d_fill if d_fill is not None else -1.0, bound, pj))
    print('FADE_BLEND=blend')
    return 0


if __name__ == '__main__':
    sys.exit(main())

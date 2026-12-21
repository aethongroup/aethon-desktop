#!/usr/bin/env python3
"""Measure a launch from the device's own recording.

    python3 gate/launch-record.py /tmp/rec /tmp/rec/pts.txt /tmp/almahdy-cold-log.txt

The strip's screencap loop costs 300 to 1200 ms a frame on this emulator, and a launch is shorter
than that, so a strip can only ever call a launch UNMEASURED: run 48436861578 sampled at 1187
ms/frame and could not resolve one. This reads a screenrecord of the same launch instead, at the
device's own frame rate, and every frame carries its own time from the container.

What it measures, and how each number could be wrong:

  the launch surface   the app's cover is one flat colour outside its centred mark, so the top strip
                       of the frame - where the page has its own header and the cover has nothing -
                       is flat while the cover is up. The first frame with a flat top strip after the
                       launcher is the app's first frame.
  the page             the first frame whose top strip carries content. The span between the two is
                       the launch surface to the page, in the recording's own time.
  the hand-over        during the cover's fade the top strip is a blend of the cover's fill and the
                       page under it, so its luminance gives the cover's opacity frame by frame. The
                       span from the last frame at full opacity to the first at zero is the fade as a
                       person could see it, which is not the same number as the app's log lines: the
                       app's removal runs on a main-thread post that can land a second later (run
                       48436861578 logged a 180 ms fade and removed the cover 1236 ms after it began).
  the anchor           the app dates its own first frame in elapsedRealtime. Putting that instant on
                       the recording's timeline is what lets the app's log and the pixels be compared;
                       the app's pagepaint line is then a second, independent event to check the
                       anchor against, and its residual is printed.

Exits 3 when the recording cannot settle any of it, and says which part it could not settle.
"""
import os
import subprocess
import sys

FILLS = os.environ.get('FRAME_FILL', '#f4efe8,#12161b').split(',')
FILL = tuple(int(FILLS[0].lstrip('#')[i:i + 2], 16) for i in (0, 2, 4))
TOP = float(os.environ.get('RECORD_TOP_FRACTION', '0.12'))
FLAT_STD = float(os.environ.get('RECORD_FLAT_STD', '3.0'))
# The property that says the cover is drawn, independent of where the cover's mark sits or how tall the
# header is: the frame is dominated by one fill colour. The top-strip test above encodes one layout at one
# size - it was written against what the author saw - and on 2026-12-21 it reported COULD-NOT-RUN on a launch
# where the app had reported its own first frame and the screen had changed, because the strip it reads was
# not the strip that frame had. A frame is the launch surface when one declared fill covers it: its own
# deviation is small, and its mean is within tolerance of that fill.
COVER_STD = float(os.environ.get('RECORD_COVER_STD', '14.0'))
EDGE = float(os.environ.get('RECORD_EDGE_FRACTION', '0.06'))
COVER_TOL = float(os.environ.get('RECORD_COVER_TOL', '26.0'))
PAINT_CEILING = float(os.environ.get('RECORD_PAINT_CEILING', '2000'))
FADE_LO = float(os.environ.get('RECORD_FADE_LO', '120'))
FADE_HI = float(os.environ.get('RECORD_FADE_HI', '400'))


def lum(rgb):
    return 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]


def frame_stats(path):
    """The top strip's mean colour and deviation, and the border ring's, from two magick calls.

    The ring is the frame cropped to its central 80% and inverted in meaning: what is left outside that crop
    is the band the centred mark cannot reach. A cover fills it with one colour; a page does not.
    """
    h = int(subprocess.run(['magick', 'identify', '-format', '%h', path],
                           capture_output=True, text=True).stdout.strip() or 0)
    crop_h = max(8, int(h * TOP))
    r = subprocess.run(
        ['magick', path, '-crop', 'x%d+0+0' % crop_h, '+repage',
         '-format', '%[fx:mean.r],%[fx:mean.g],%[fx:mean.b],%[fx:standard_deviation]', 'info:'],
        capture_output=True, text=True)
    if r.returncode != 0 or not r.stdout.strip():
        return None
    a, b, c, s = (float(v) for v in r.stdout.strip().split(','))
    # The whole frame, for the property below: a cover is one fill outside a small centred mark, so the
    # frame's own deviation stays low however the header is laid out.
    # The border, not the whole frame and not one strip: a cover is one fill outside a centred mark, so the
    # four edges are where that shows and where a mark cannot reach. The whole frame's deviation was the
    # first attempt and it could not settle a cover with a mark in it (gate run 50815266704) - the mark is
    # exactly what moves a frame-wide statistic, which is a fact about the mark's size, not about whether the
    # cover is drawn. A single strip was the attempt before that, and it encodes one layout at one size.
    # Each edge is measured, and the frame is a cover only when every edge is the same single colour.
    band = max(4, int(h * EDGE))
    means, stds = [], []
    for grav in ('North', 'South', 'West', 'East'):
        crop = ('x%d+0+0' % band) if grav in ('North', 'South') else ('%dx%d+0+0' % (band, 0))
        r = subprocess.run(
            ['magick', path, '-gravity', grav, '-crop', crop, '+repage',
             '-format', '%[fx:mean.r],%[fx:mean.g],%[fx:mean.b],%[fx:standard_deviation]', 'info:'],
            capture_output=True, text=True)
        if r.returncode != 0 or not r.stdout.strip():
            return None
        er, eg, eb, es = (float(v) for v in r.stdout.strip().split(','))
        means.append((er * 255.0, eg * 255.0, eb * 255.0))
        stds.append(es * 255.0)
    fs = max(stds)
    fa = sum(m[0] for m in means) / 4.0
    fb = sum(m[1] for m in means) / 4.0
    fc = sum(m[2] for m in means) / 4.0
    return (a * 255.0, b * 255.0, c * 255.0, s * 255.0,
            fa, fb, fc, fs)


def log_has_first_frame(log_file):
    """Did the app itself report a first frame? That is what separates "the app never came to the front"
    from "it came to the front and this criterion could not see its cover"."""
    try:
        with open(log_file) as fh:
            for line in fh:
                if 'firstframe ms=' in line or 'pagepaint ms=' in line:
                    return True
    except OSError:
        pass
    return False


def classify(stats, flat, log_has_ff):
    """None when the recording shows a launch surface; otherwise the line that names which of the three
    findings this is. Before this, a broken recorder, an app that never came to the front, and a cover
    that is not drawn on this device all printed the same sentence, so the reader could not tell a
    broken instrument from a broken launch."""
    if len({tuple(round(v, 1) for v in s[:3]) for s in stats}) == 1:
        return ('COULD-NOT-RUN - all %d frames carry the same top strip, so nothing on screen changed '
                'during the recording. This is the recorder, not the app: an empty or frozen capture '
                'cannot say whether the launch surface appeared' % len(stats))
    app = None
    for i in range(len(flat) - 1):
        if flat[i] and flat[i + 1]:
            app = i
            break
    if app is not None:
        return None
    first, last = stats[0][:3], stats[-1][:3]
    same_ends = all(abs(first[k] - last[k]) < 6 for k in range(3))
    changed = len({tuple(round(v, 1) for v in s[:3]) for s in stats}) > 2
    if log_has_ff and changed:
        return ('COULD-NOT-RUN - the app reported its own first frame in the log and the screen changed, '
                'but no frame is either a flat top strip or one declared fill across the whole frame, which '
                'are the two ways this reads a cover. The cover is not being drawn on this device; the '
                'launch itself did happen')
    if same_ends or not changed:
        return ('COULD-NOT-RUN - the first and last frames carry the same top strip, so the screen never '
                'settled anywhere else: the app never came to the front and nothing about a launch was '
                'measured. This names the launch, not the cover')
    return ('COULD-NOT-RUN - the screen changed but never showed a run of frames with a flat top strip, '
            'so which frame is the launch surface could not be settled')


def main(frames_dir, pts_file, log_file, evidence=None):
    pts = []
    with open(pts_file) as fh:
        for line in fh:
            line = line.strip().strip(',').split(',')[0]
            if line:
                pts.append(float(line))
    frames = sorted(f for f in os.listdir(frames_dir) if f.endswith('.png'))
    if len(frames) < 8:
        print('record: COULD-NOT-RUN - the recording produced %d frame(s); a launch cannot be read '
              'from that' % len(frames))
        print('RESULT paint_ms=-1 hand_ms=-1 frames=%d step_ms=0' % len(frames))
        return 3
    n = min(len(frames), len(pts))
    stats = []
    for i in range(n):
        s = frame_stats(os.path.join(frames_dir, frames[i]))
        if s is None:
            print('record: COULD-NOT-RUN - frame %s could not be read' % frames[i])
            return 3
        stats.append(s)
    t0 = pts[0]
    times = [(p - t0) * 1000.0 for p in pts[:n]]
    gaps = [times[i + 1] - times[i] for i in range(n - 1)]
    step = sorted(gaps)[len(gaps) // 2] if gaps else 0.0
    print('record: %d frames over %.0f ms, median %.0f ms/frame (%.1f fps) from the device\'s own '
          'recorder' % (n, times[-1] - times[0], step, 1000.0 / step if step else 0.0))

    fill_lums = [lum(tuple(int(f.lstrip('#')[i:i + 2], 16) for i in (0, 2, 4))) for f in FILLS]

    def is_surface(st):
        """A frame shows the cover when the strip is flat, or when the whole frame is one declared fill."""
        if st[3] < FLAT_STD:
            return True
        if len(st) < 8:
            return False
        frame_l = lum(st[4:7])
        return st[7] < COVER_STD and min(abs(frame_l - f) for f in fill_lums) < COVER_TOL

    flat = [is_surface(s) for s in stats]
    # The app's first frame: the first flat top strip that is followed by another one. The launcher
    # and its transition are not flat there, and a single flat frame between them is not a surface.
    why = classify(stats, flat, log_has_first_frame(log_file))
    if why is not None:
        print('record: ' + why)
        return 3
    app = None
    for i in range(n - 1):
        if flat[i] and flat[i + 1]:
            app = i
            break
    page = None
    for i in range(app, n):
        if not flat[i]:
            page = i
            break
    if page is None:
        print('record: COULD-NOT-RUN - the launch surface is in the recording but the page never '
              'arrived in it, so there is nothing to measure the launch against')
        return 3

    l_fill = lum(stats[app][:3])
    # The page's own luminance, from the settled frames after it arrives.
    tail = [lum(s[:3]) for s in stats[min(page + 2, n - 1):]]
    l_page = sum(tail) / len(tail) if tail else lum(stats[page][:3])
    span = l_fill - l_page
    print('record: the launch surface first appears at +%.0f ms (frame %d of %d); the page\'s content '
          'at +%.0f ms (frame %d); launch surface to page %.0f ms over %d frame(s)'
          % (times[app], app + 1, n, times[page], page + 1, times[page] - times[app], page - app))

    alphas = []
    for i in range(app, n):
        a = (lum(stats[i][:3]) - l_page) / span if span else 1.0
        alphas.append(max(0.0, min(1.0, a)))
    ramp = ['%d:%.2f' % (app + i + 1, alphas[i]) for i in range(len(alphas))]
    print('record: cover opacity per frame, frame:alpha - ' + ' '.join(ramp))

    full = None
    for i in range(len(alphas)):
        if alphas[i] >= 0.95:
            full = i
    zero = None
    if full is not None:
        for i in range(full, len(alphas)):
            if alphas[i] <= 0.05:
                zero = i
                break
    if full is None or zero is None or zero <= full:
        print('record: COULD-NOT-RUN - the cover never showed a run from full opacity to none, so its '
              'hand-over could not be timed')
        return 3
    hand = times[app + zero] - times[app + full]
    print('record: the cover is at full opacity on frame %d (+%.0f ms) and gone by frame %d (+%.0f ms): '
          'the hand-over a person could see is %.0f ms over %d frame(s)'
          % (app + full + 1, times[app + full], app + zero + 1, times[app + zero], hand, zero - full))
    if evidence:
        # Four frames, kept as the record of what the numbers were read from: the app's first frame,
        # the first frame with the page's content, and the two ends of the cover's fade.
        try:
            os.makedirs(evidence, exist_ok=True)
            for name, idx in (('almahdy-17-record-first', app), ('almahdy-18-record-page', page),
                              ('almahdy-19-record-cover-full', app + full),
                              ('almahdy-20-record-cover-gone', app + zero)):
                src = os.path.join(frames_dir, frames[idx])
                dst = os.path.join(evidence, name + '.png')
                with open(src, 'rb') as a, open(dst, 'wb') as b:
                    b.write(a.read())
            print('record: four frames kept in %s (first, page, cover at full opacity, cover gone)'
                  % evidence)
        except OSError as e:
            print('record: the evidence frames could not be kept (%s)' % e)

    # The app's own clock, put on the recording's timeline at its first frame.
    log = {}
    try:
        with open(log_file) as fh:
            for line in fh:
                for key in ('firstframe ms=', 'pagepaint ms=', 'cover fade starts', 'cover gone ms='):
                    if key in line:
                        log.setdefault(key, line.strip())
    except OSError:
        pass

    def stamp(key):
        line = log.get(key)
        if not line:
            return None
        for tok in line.split():
            if tok.startswith('ms='):
                try:
                    return float(tok[3:])
                except ValueError:
                    return None
        return None

    ff, pp = stamp('firstframe ms='), stamp('pagepaint ms=')
    if ff is not None:
        offset = ff - times[app]
        if pp is not None:
            mapped = pp - offset
            print('record: the app dates its first frame at %s ms and its page paint at %s ms; on the '
                  'recording those are +%.0f ms and +%.0f ms, and the page\'s pixels arrive at +%.0f ms '
                  '- the anchor is out by %.0f ms' % (ff, pp, times[app], mapped, times[page],
                                                     times[page] - mapped))
        else:
            print('record: the app dated its first frame at %s ms; the recording puts it at +%.0f ms'
                  % (ff, times[app]))
    else:
        print('record: the app did not date its first frame, so the recording and the app\'s own log '
              'were not put on one timeline')

    bad = 0
    if times[page] - times[app] > PAINT_CEILING:
        print('FAIL: the launch surface to the page measured %.0f ms, over the %.0f ms ceiling'
              % (times[page] - times[app], PAINT_CEILING))
        bad = 1
    else:
        print('PASS: the launch surface to the page measured %.0f ms over %d frame(s), within the '
              '%.0f ms ceiling' % (times[page] - times[app], page - app, PAINT_CEILING))
    print('RESULT paint_ms=%d hand_ms=%d frames=%d step_ms=%.0f' % (times[page] - times[app], hand, n, step))
    if hand < FADE_LO or hand > FADE_HI:
        print('FAIL: the cover\'s hand-over measured %.0f ms in the pixels; a %.0f ms fade is what the '
              'app asks for, and a span outside %.0f to %.0f ms is a cut or a stall'
              % (hand, 180, FADE_LO, FADE_HI))
        bad = 1
    else:
        print('PASS: the cover\'s hand-over measured %.0f ms in the pixels, inside the %.0f to %.0f ms '
              'window' % (hand, FADE_LO, FADE_HI))
    return 1 if bad else 0


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    ev = None
    for i, a in enumerate(sys.argv):
        if a == '--evidence' and i + 1 < len(sys.argv):
            ev = sys.argv[i + 1]
    args = [a for a in args if a != ev]
    if len(args) < 3:
        raise SystemExit('usage: launch-record.py FRAMES_DIR PTS_FILE APP_LOG [--evidence DIR]')
    sys.exit(main(args[0], args[1], args[2], ev))

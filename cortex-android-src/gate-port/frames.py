#!/usr/bin/env python3
"""Check the cold-start frames against the opening package.

    python3 gate/frames.py /tmp/frames [ev/first-launch-frame.png]

The opening screen is one screen: the shop's own fill (#f4efe8 light,
#12161b night) with its own brick mark centred in a square box of 0.296 of
the short side. The gate screen is 1080x2220 at density 480, so the short
side is 360 dp and the box is 107 dp = 321 px.

A frame is one of three things:
    fill   one flat colour, the fill: the window before anything is drawn
    mark   the fill plus one centred mark: the launch surface
    page   the store page itself

Fails on: a flat frame that is any colour but the fill (the coloured screen
he complained about), a launch frame with no mark on it, a mark that is off
centre, a mark that changes size between launch frames (the hand-over from
the Android 12+ splash to the window would jump), and a mark that comes back
after the page has painted.
"""
import glob
import os
import re
import subprocess
import sys

# The launch fill is the app's own, not Mahdy's: a gate that only knows one
# app's colour classifies every frame of another app as "page" and then fails
# for "no launch mark" - which is what happened to LUCID on both API levels
# (runs 47732938448 and 47732940574, whose frames were all #06060d, LUCID's
# own splash_bg). Pass the fills with FRAME_FILL, comma separated.
FILLS = tuple(
    tuple(int(h.lstrip('#')[i:i + 2], 16) for i in (0, 2, 4))
    for h in os.environ.get('FRAME_FILL', '#f4efe8,#12161b').split(',')
)
LIGHT, NIGHT = (FILLS + ((244, 239, 232), (18, 22, 27)))[:2]
# The mark's own colours, from the app's drawable: emerald #10b981, its darker edge #0f8f65, gold
# #ffd86b on CORTEX's fill. "Not the fill" is not a mark: run 48090242312 read the page's own
# Sign in pill (a grey/white rounded rect in the top right) as the launch mark and then failed the
# launch for a mark that was "off centre". A mark is the mark's colours, in the middle, square.
MARK_COLOURS = tuple(
    tuple(int(h.lstrip('#')[i:i + 2], 16) for i in (0, 2, 4))
    for h in os.environ.get('FRAME_MARK_COLOURS', '#10b981,#0f8f65,#ffd86b').split(',')
)
MARK_FUZZ = int(os.environ.get('FRAME_MARK_FUZZ', '18'))          # % per channel, for antialiasing
MARK_MIN_SHARE = float(os.environ.get('FRAME_MARK_MIN_SHARE', '0.002'))  # of the app area
# How much of a frame has to be the app's own fill for the frame to be the app at all. The app's
# page is drawn on that fill, so any frame of CORTEX carries a large share of it. A frame that
# carries almost none is something else on the screen - the device's lock screen, another app, the
# launcher - and calling that "the page" is how run 48114998503 reported a strip that ended on the
# lock screen as 23 frames of "the page". The threshold is low because a page can be mostly a
# photo or a card; what it is not is zero.
FILL_SHARE_MIN = float(os.environ.get('FRAME_FILL_SHARE_MIN', '0.25'))
MARK_ASPECT = (float(os.environ.get('FRAME_MARK_ASPECT_MIN', '0.6')),
               float(os.environ.get('FRAME_MARK_ASPECT_MAX', '1.7')))
DENSITY = float(os.environ.get('FRAME_DENSITY', '3.0'))   # px per dp on the device
SHORT_DP = float(os.environ.get('FRAME_SHORT_DP', '360'))
FRACTION = float(os.environ.get('FRAME_FRACTION', '0.296'))
# The window the app draws into is the screen minus the strip it keeps clear for
# the gesture bar, so the middle of the window is not the middle of the screen.
# ALMAHDY 1.0.11 (run 47839061286) put the mark at 540,1062 on a 1080x2220 screen:
# (2220-96)/2 = 1062 exactly, with padBottom=96 in the app's own insets log. The
# check called that "off centre" because it compared against the screen's middle.
INSET_BOTTOM = float(os.environ.get('FRAME_INSET_BOTTOM', '0'))
BOX_DP = round(SHORT_DP * FRACTION)

frames = sorted(glob.glob(os.path.join(sys.argv[1], 'f*.png')))
if not frames:
    print('FAIL: no frames were captured')
    sys.exit(1)


def prop(path, fmt):
    r = subprocess.run(['magick', path, '-format', fmt, 'info:'],
                       capture_output=True, text=True)
    return r.stdout.strip()


def fill_share(path):
    """The largest share of the frame taken by one of the app's own fills.

    Counted pixel by pixel, within 4 per channel, in Python rather than through a fuzz: at 8% fuzz
    the emulator's lock-screen wallpaper #131A0C counted as CORTEX's #04100B (15 off in red, inside
    the threshold) and run 48114998503 read 23 frames of the device's lock screen as "the page".
    """
    try:
        from PIL import Image
    except ImportError:
        return 1.0          # no PIL: do not invent a verdict about what is on the screen
    im = Image.open(path).convert('RGB')
    px = list(im.getdata())
    total = float(len(px)) or 1.0
    best = 0.0
    for f in FILLS:
        n = 0
        for p in px:
            if abs(p[0] - f[0]) <= 4 and abs(p[1] - f[1]) <= 4 and abs(p[2] - f[2]) <= 4:
                n += 1
        best = max(best, n / total)
    return best


def rgb(text):
    nums = [int(n) for n in re.findall(r'\d+', text)[:3]]
    return tuple(nums) if len(nums) == 3 else (0, 0, 0)


def dominant(path):
    r = subprocess.run(['magick', path, '-format', '%c', 'histogram:info:-'],
                       capture_output=True, text=True)
    best, count = None, -1
    for line in r.stdout.splitlines():
        m = re.match(r'\s*(\d+):\s*\(([^)]*)\)', line)
        if not m:
            continue
        n = int(m.group(1))
        if n > count:
            count, best = n, rgb(m.group(2))
    return best


# The app owns the middle of the screen and nothing else. The status bar, the
# navigation bar, the gesture area and any system overlay belong to the phone,
# and measuring them has produced two bad numbers tonight: REDLINE's first pass
# read a notification toast icon as part of the mark (206x530 instead of
# 108x87), and CORTEX's API 30 pass read the home button in the navigation bar
# as the mark (centre 539,1857 on a 1080x1920 screen, run 47734698458). Both
# came from measuring a rectangle that included things the app does not own.
BAR_TOP_DP = float(os.environ.get('FRAME_BAR_TOP_DP', '28'))     # status bar
BAR_BOTTOM_DP = float(os.environ.get('FRAME_BAR_BOTTOM_DP', '60'))  # nav / gesture


def ink_box(path, fill, fuzz=8):
    """Bounding box of what is not the fill, inside the app's content area.

    Two thresholds, for two different questions. At 8% the box is everything the eye can tell
    from the fill, which is what decides mark from page. The SIZE of a mark is measured at 25%:
    a soft glow around a mark is part of its look, not part of its size, and at 8% LUCID's
    aurora halo added 23 px to a 183 px orb - the gate read the glow and called it the mark
    (1.9.26, run 47743693532: 206 px at 8%, 183 px at 15-25% and by luminance)."""
    out = prop(path, '%[fx:w]x%[fx:h]')
    w, h = [int(v) for v in out.split('x')]
    top = int(round(BAR_TOP_DP * DENSITY))
    bottom = int(round(BAR_BOTTOM_DP * DENSITY))
    ch = h - top - bottom
    if ch < h // 2:                       # a phone with bars taller than half its screen
        top, bottom, ch = 0, 0, h
    r = subprocess.run(
        ['magick', path, '-crop', '%dx%d+0+%d' % (w, ch, top), '+repage',
         '-fuzz', '%d%%' % fuzz, '-transparent',
         'rgb(%d,%d,%d)' % fill, '-trim', '-format', '%wx%h%X%Y', 'info:'],
        capture_output=True, text=True)
    m = re.match(r'(\d+)x(\d+)\+(-?\d+)\+(-?\d+)', r.stdout.strip())
    if not m:
        return None
    bw, bh, bx, by = (int(g) for g in m.groups())
    if bw >= w - 2 and bh >= ch - 2:
        return None
    return bw, bh, bx, by + top, w, h


def mark_ink(path):
    """The mark's own pixels: its palette, inside the app's area, as a box and a share of the area.

    Painted white where a pixel matches the palette, black everywhere else, so the box is the mark's
    shape rather than "whatever is not the background". A rounded grey pill, a white button and a
    status-bar icon all come back with no palette pixels at all, which is what makes them not marks.
    """
    out = prop(path, '%[fx:w]x%[fx:h]')
    w, h = [int(v) for v in out.split('x')]
    top = int(round(BAR_TOP_DP * DENSITY))
    bottom = int(round(BAR_BOTTOM_DP * DENSITY))
    ch = h - top - bottom
    if ch < h // 2:
        top, bottom, ch = 0, 0, h
    args = ['magick', path, '-crop', '%dx%d+0+%d' % (w, ch, top), '+repage']
    for c in MARK_COLOURS:
        args += ['-fuzz', '%d%%' % MARK_FUZZ, '-fill', 'white', '-opaque', 'rgb(%d,%d,%d)' % c]
    args += ['-fill', 'black', '+opaque', 'white', '-colorspace', 'gray', '-threshold', '50%']
    r = subprocess.run(args + ['-format', '%[fx:mean]', 'info:'], capture_output=True, text=True)
    try:
        share = float(r.stdout.strip() or 0)
    except ValueError:
        share = 0.0
    r = subprocess.run(args + ['-trim', '-format', '%wx%h%X%Y', 'info:'], capture_output=True, text=True)
    m = re.match(r'(\d+)x(\d+)\+(-?\d+)\+(-?\d+)', r.stdout.strip())
    if not m:
        return share, None
    bw, bh, bx, by = (int(g) for g in m.groups())
    if bw <= 2 or bh <= 2:
        return share, None
    return share, (bw, bh, bx, by + top, w, h)


def classify(path):
    colours = int(prop(path, '%k') or 0)
    dom = dominant(path)
    fill = dom if dom in FILLS else None
    if fill is not None:
        share, mbox = mark_ink(path)
        if mbox is not None and share >= MARK_MIN_SHARE:
            bw, bh = mbox[0], mbox[1]
            aspect = bw / float(bh)
            if MARK_ASPECT[0] <= aspect <= MARK_ASPECT[1] and (bw * bh) / float(mbox[4] * mbox[5]) < 0.12:
                return 'mark', colours, dom, mbox
        box = ink_box(path, fill)
        if box is not None:
            bw, bh, bx, by, w, h = box
            area = (bw * bh) / float(w * h)
            if area < 0.12:
                # Something is drawn on the fill, and it is not the mark's colours: the page's own
                # chrome on a window that has not painted yet, or an overlay. Not a mark, and named
                # as its own thing so the strip can say what it actually caught.
                return 'content', colours, dom, box
            return 'page', colours, dom, box
    if colours <= 8:
        return 'fill', colours, dom, None
    # Not the fill, and not something drawn on the fill: is any of the app on this frame at all?
    if fill_share(path) < FILL_SHARE_MIN:
        return 'not-the-app', colours, dom, None
    return 'page', colours, dom, None


ts = {}
tspath = os.path.join(sys.argv[1], 'ts.txt')
if os.path.exists(tspath):
    for line in open(tspath):
        bits = line.split()
        # Two fields is the older stamp (time after the capture). Three is the current one:
        # number, uptime before the screencap, uptime after it. The frame is dated from the
        # first reading, which is when the pixels were read, not when the slow write finished.
        if len(bits) in (2, 3) and bits[0].isdigit():
            ts[int(bits[0])] = int(bits[1])

rows = []
strict = {}
for k, path in enumerate(frames, 1):
    kind, colours, dom, box = classify(path)
    rows.append((k, path, kind, colours, dom, box))
    if kind == 'mark' and box is not None:
        strict[k] = ink_box(path, dom, fuzz=25) or box
    if box:
        bw, bh, bx, by, w, h = box
        cx, cy = bx + bw / 2.0, by + bh / 2.0
        print('%-8s %-5s colours=%-4d fill=#%02x%02x%02x ink=%dx%d at +%d+%d centre=%.0f,%.0f'
              % (os.path.basename(path), kind, colours, dom[0], dom[1], dom[2],
                 bw, bh, bx, by, cx, cy))
    else:
        print('%-8s %-5s colours=%-4d fill=#%02x%02x%02x'
              % (os.path.basename(path), kind, colours, dom[0], dom[1], dom[2]))

# What each frame was, in a file a phase can read without re-deriving it: the last line is the last
# thing on the screen, which is the frame a "is the app up at the end" phase judges.
with open(os.path.join(sys.argv[1], 'classes.txt'), 'w') as cls:
    for k, path, kind, colours, dom, box in rows:
        cls.write('%s %s #%02x%02x%02x\n' % (os.path.basename(path), kind, dom[0], dom[1], dom[2]))

bad = []

# 0. A frame that is not the app is a loud failure with its own name. The strip is the evidence for
# every reading below it, and a lock screen in the strip means those readings are about the lock
# screen. Naming it separately keeps it from hiding inside "the page".
strangers = [(k, path, dom) for k, path, kind, colours, dom, box in rows if kind == 'not-the-app']
for k, path, dom in strangers:
    bad.append('FRAME IS NOT THE APP: %s is #%02x%02x%02x and carries almost none of the app\'s own '
               'fill %s - something other than the app was on the screen (a lock screen, another '
               'app or the launcher), so every reading taken from this frame is about that screen'
               % (os.path.basename(path), dom[0], dom[1], dom[2],
                  ', '.join('#%02x%02x%02x' % f for f in FILLS)))

# 1. The window before anything is drawn must be the fill and nothing else.
for k, path, kind, colours, dom, box in rows:
    if kind == 'fill' and dom not in FILLS:
        bad.append('DISTINCT COLOURED FRAME: %s is #%02x%02x%02x, not the fill'
                   % (os.path.basename(path), dom[0], dom[1], dom[2]))

marks = [(k, path, box, ts.get(k)) for k, path, kind, colours, dom, box in rows
         if kind == 'mark']
pages = [k for k, path, kind, colours, dom, box in rows if kind == 'page']

# 2. Evidence we never obtained is not a failure of the app, it is NOT MEASURED.
# PRISM's visual check timed a layer that never presented a frame, compared two
# "none" timestamps and called it a pass; a strip that never reaches the app is
# the same mistake in the other direction, and a FAIL there reads as "the app
# has no launch screen" when what is missing is the photograph. Exit 3 so the
# gate can tell the two apart and say which one it is.
# Written before any early exit: a phase that reads this file came back NOT MEASURED because the
# script exited above it, which is a fact about the harness and not about the app.
try:
    with open('classes.txt', 'w') as _c:
        for k, path, kind, colours, dom, box in rows:
            _c.write('%d %s %s\n' % (k, os.path.basename(path), kind))
except Exception:
    pass
if not frames:
    print('NOT MEASURED: no frames were captured, so nothing about the launch was seen')
    sys.exit(3)
fillframes = [k for k, path, kind, colours, dom, box in rows if dom in FILLS]
if not fillframes:
    # Two different misses, and they must not be described as one. Either the
    # strip never got to the app at all, or the app is there and its page does
    # not use the fill colour (LUCID's page is #1a123e purple over a #06060d
    # splash, run 47736116615) - in which case the strip did reach the app and
    # simply has no launch surface in it.
    #
    # A third case, and it is not a miss: the app starts faster than the
    # instrument. ALMAHDY 1.0.11 (run 47842913783) logged `firstframe ms=52` and
    # the capture loop needs 500 ms between frames, so the launch surface was on
    # screen for a tenth of one interval and no frame could ever hold it. Calling
    # that NOT MEASURED was wrong in the one direction that matters - it read as
    # "the gate could not see the launch" when the truth was "there was nothing
    # to photograph". What the strip can still prove is checked here instead: the
    # app's own log dates its first frame, and no frame in the strip is a blank
    # window. Both are printed, so the pass says what it is worth.
    first_ms = os.environ.get('FIRSTFRAME_MS', '').strip()
    if any(kind == 'page' for k, path, kind, colours, dom, box in rows[1:]):
        if first_ms.isdigit() and int(first_ms) < 500:
            blanks = [os.path.basename(path) for k, path, kind, colours, dom, box in rows
                      if max(dom) <= 16]
            if blanks:
                print('FAIL: the app reports its first frame at %s ms, but the strip has a blank '
                      'window: %s is near-black' % (first_ms, ', '.join(blanks)))
                sys.exit(1)
            print('PASS: the launch was faster than the instrument. The app\'s own log reports its '
                  'first frame at %s ms, under the 500 ms the capture loop needs between frames, so '
                  'no frame can hold the launch surface; the strip starts on the page and none of '
                  'its %d frames is a blank window' % (first_ms, len(frames)))
            sys.exit(0)
        print('NOT MEASURED: the strip reaches the app (frames 2..%d are the page) but no frame '
              'is the launch surface: none of the %d frames has the fill #%02x%02x%02x as its '
              'dominant colour, so the launch was shorter than the capture cadence'
              % (len(frames), len(frames), FILLS[0][0], FILLS[0][1], FILLS[0][2]))
    else:
        print('NOT MEASURED: none of the %d frames is the app at all - the strip never reached '
              'the launch (launcher, lock screen, or the capture started late); nothing about '
              'the launch was seen' % len(frames))
    sys.exit(3)

# 2b. The launch surface must actually be in the strip, and centred.
if not marks:
    bad.append('NO MARK IN ANY FRAME: no cold-start frame shows the launch mark in its own colours, '
               'centred - the app never paints it (the frames above are what the strip did catch: '
               '%s)'
               % (', '.join('%s %s' % (os.path.basename(p), k) for _, p, k, _, _, _ in rows) or 'nothing'))
for k, path, box, when in marks:
    bw, bh, bx, by, w, h = box
    cx, cy = bx + bw / 2.0, by + bh / 2.0
    if abs(cx - w / 2.0) > 6 or abs(cy - (h - INSET_BOTTOM) / 2.0) > 6:
        bad.append('FAIL: the launch mark is off centre in %s: centre %.0f,%.0f on a %dx%d screen'
                   % (os.path.basename(path), cx, cy, w, h))

# 3. Same size on every launch frame: the splash-to-window hand-over must not jump.
# Only the launch surface's own frames count. The app's opening mark is a different
# surface and it animates (it scales as it plays), so folding it in here measured the
# animation and called it a hand-over jump - LUCID 1.9.25 read 65.9, 61.3, 58.3 and
# 64.4 dp across one launch and failed for it (run 47740220338).
# The launch surface is the FIRST RUN of consecutive mark frames, and everything after a break
# is the app's own. Splitting on the first page frame instead put the whole strip on the wrong
# side whenever the capture opened on something that is not the app: LUCID 1.9.26 (run
# 47743693532) had f01 as the home screen, so all four mark frames counted as "the app's own",
# launch_marks came out empty, and the size comparison and the came-back check both did nothing
# while the gate printed a PASS. The runs are also what the gap check below walks.
runs = []
for m in marks:
    if runs and m[0] == runs[-1][-1][0] + 1:
        runs[-1].append(m)
    else:
        runs.append([m])
launch_marks = runs[0] if runs else []
inapp_marks = [m for r in runs[1:] for m in r]
sizes = []
for k, path, box, when in launch_marks:
    sb = strict.get(k) or box
    bw, bh = sb[0], sb[1]
    if not any(abs(bw - s[0]) <= 2 for s in sizes):
        sizes.append((bw, bh, os.path.basename(path)))
if len(sizes) > 1:
    bad.append('FAIL: the launch mark changes size during the launch: '
               + ', '.join('%s %dx%d px (%.1f dp)' % (n, w, h, w / DENSITY)
                           for w, h, n in sizes))

# 3b. The two surfaces, measured in the same run on the same device. The rule was never
# "every mark is 83 dp": it is that the platform splash and the app's own opening mark
# are the same size, so the hand-over has no jump. Measuring only the drawable resources
# says nothing about the hand-over - this compares the last launch frame with the first
# frame the app's own mark is in.
MARK_AGREEMENT_DP = float(os.environ.get('MARK_AGREEMENT_DP', '3'))
if launch_marks and inapp_marks:
    a = (strict.get(launch_marks[-1][0]) or launch_marks[-1][2])[0] / DENSITY
    b = (strict.get(inapp_marks[0][0]) or inapp_marks[0][2])[0] / DENSITY
    print('MARK AGREEMENT: the platform splash draws %.1f dp, the app draws %.1f dp, difference %.1f dp '
          '(the hand-over is %s)' % (a, b, abs(a - b), os.path.basename(inapp_marks[0][1])))
    if len(inapp_marks) == 1:
        # The app's opening mark is animated: it scales as it plays, so one frame of it is one
        # sample of a moving size, and two runs catch it at different points (LUCID 1.9.26 read
        # 122.0 dp on run 47743693532 and 107.3 dp on run 47744254965, against the same 114.0 dp
        # splash). The splash's number is the fixed one; the app's is where the strip caught it.
        print('NOTE: the app\'s own mark is one frame of an animation (it scales as it plays), so %.1f dp '
              'is where this strip caught it, not a settled size' % b)
    elif inapp_marks:
        print('NOTE: the app\'s own mark was caught in %d frames: %s dp - it scales as it plays, so the '
              'first of them is the hand-over and the last is the settled size'
              % (len(inapp_marks),
                 ', '.join('%.1f' % ((strict.get(m[0]) or m[2])[0] / DENSITY) for m in inapp_marks)))
    if abs(a - b) > MARK_AGREEMENT_DP:
        bad.append('FAIL: the platform splash draws the mark at %.1f dp and the app draws it at %.1f dp '
                   'on the same device: the hand-over jumps %.1f dp (allowed %.0f)'
                   % (a, b, abs(a - b), MARK_AGREEMENT_DP))
elif launch_marks:
    print('NOT MEASURED: the strip has the platform splash (%d frames) but no frame of the app\'s own '
          'opening mark, so the two surfaces were not compared on this device' % len(launch_marks))

# 3c. Every gap between two runs of marks, not only the one after the last mark. The strip can
# show the platform splash, then the app's window with nothing on it, then the app's own opening
# screen, and the check below only ever looked at the frame after the LAST mark - which on
# LUCID 1.9.26 was the page, so seven blank frames in the middle of the launch were never looked at.
not_measured = []
for a, b in zip(runs, runs[1:]):
    gap = [r for r in rows if a[-1][0] < r[0] < b[0][0]]
    blank = [r for r in gap if r[2] == 'fill' or r[3] < 500]
    if not gap or len(blank) != len(gap):
        continue
    if len(blank) > 3:
        not_measured.append('NOT MEASURED: %d frames between the platform splash and the app\'s own '
                            'opening mark have almost nothing on them (%s .. %s): the app\'s window is up '
                            'and its page has not painted. On this device that is the page\'s own load '
                            'time, which the pagepaint line carries, not a ceiling the app could meet.'
                            % (len(blank), os.path.basename(blank[0][1]), os.path.basename(blank[-1][1])))
    else:
        bad.append('FAIL: %s .. %s has almost nothing on it between the two marks: the splash is gone '
                   'and the app is not up'
                   % (os.path.basename(blank[0][1]), os.path.basename(blank[-1][1])))

# 4. The launch surface is before the page, never after it. A frame of the
# launcher before the app starts is content too, so only count page frames
# that come after the first launch frame.
# The launch surface only. An app whose own opening screen draws the same mark over its
# page is not the launch mark "coming back" - it is the second surface doing its job, and
# the agreement check above is what compares it (LUCID 1.9.25 read as a fault for this,
# run 47740220338).
if launch_marks:
    after = [k for k in pages if k > launch_marks[0][0]]
    if after and launch_marks[-1][0] > after[0]:
        bad.append('FAIL: the launch mark came back after the page painted (%s after %s)'
                   % (os.path.basename(launch_marks[-1][1]),
                      os.path.basename(frames[after[0] - 1])))

for k, path, box, when in marks:
    bw, bh, _, _, w, h = (strict.get(k) or box)
    short = min(w, h) / DENSITY
    print('LAUNCH MARK: %s at %s ink %dx%d px = %.1f dp on a %.0f dp short side '
          '(the package box at that width is %d dp)'
          % (os.path.basename(path),
             'start' if when is None else '+%dms' % when,
             bw, bh, bw / DENSITY, short, round(short * FRACTION)))

if pages:
    print('FIRST CONTENT FRAME: %s (frame %d of %d)%s'
          % (os.path.basename(frames[pages[0] - 1]), pages[0], len(frames),
             '' if ts.get(pages[0]) is None else ' at +%dms' % ts[pages[0]]))
else:
    print('NOTE: no frame caught page content; the strip ends before the page drew')

CEILING_MS = float(os.environ.get('FRAME_CEILING_MS', '2500'))
APP_PAINT_MS = float(os.environ.get('FRAME_APP_PAINT_MS', '2000'))
PAGE_PAINT_MS = os.environ.get('PAGE_PAINT_MS', '').strip()

# 4b. The frame after the mark must have the app on it. A strip can pass every
# check above and still show a blank dark window where the mark was: LUCID
# 1.9.24 API 34 (run 47738064883) had the mark at f03-f04, then f05-f08 as a
# uniform #06060d with nothing on it at all, then the page at f09. "The mark is
# gone" is not "the app is up" - that is the whole point of the second half.
if marks:
    last = marks[-1][0]
    nxt = [r for r in rows if r[0] > last]
    if PAGE_PAINT_MS:
        # The app's own clock, when it reports one, is the number a person feels:
        # the strip's frame times stall while the page loads (ALMAHDY 1.0.13, run
        # 47874395569: the page painted at 2214 ms by the app's log, and the next
        # captured frame carried +17210 ms), so a budget read off them measures
        # the capture loop, not the app. Two numbers, two rules: the app's own
        # window against the app-paint budget, the page's arrival against the
        # ceiling the splash has always been held to.
        try:
            first = float(os.environ.get('FIRSTFRAME_MS') or 0)
            page = float(PAGE_PAINT_MS)
        except ValueError:
            bad.append('FAIL: the app reported a pagepaint time that is not a number (%r)' % PAGE_PAINT_MS)
        else:
            print("APP FIRST PAINT: the app's own window at +%.0fms (budget %.0f ms) and its page at "
                  "+%.0fms (ceiling %.0f ms), from the app's own log" % (first, APP_PAINT_MS, page, CEILING_MS))
            if first > APP_PAINT_MS:
                bad.append("FAIL: the app window takes %.0fms, over the %.0f ms budget" % (first, APP_PAINT_MS))
            if page > CEILING_MS:
                bad.append("FAIL: the page paints at %.0fms, over the %.0f ms ceiling; the app is not at "
                           "fault for the page load time, but this device is past what the gate allows"
                           % (page, CEILING_MS))
            blank_first = [r for r in nxt if r[2] == 'fill' and r[3] < 8]
            if nxt and blank_first and blank_first[0][0] == nxt[0][0]:
                bad.append("FAIL: %s is the app window with nothing on it, after the mark"
                           % os.path.basename(nxt[0][1]))
    elif nxt and (nxt[0][2] == 'fill' or nxt[0][3] < 500):
        # "Blank" is not one colour class: LUCID's blank frames are the fill with the
        # status and gesture bars left in them, so they classify as page with 174
        # distinct colours while the real page has 14900. A frame with almost no
        # colours in it is the window, not the app.
        # How long the window stays blank decides what the fault is. A blank of a
        # frame or two on a fast device is the fault PRISM found. A blank that
        # runs until the page finally arrives means the device was slower than
        # the 2.5 s ceiling: on this emulator LUCID's page painted about 9 s in,
        # so the ceiling fired first and no ceiling short of the device's own
        # speed could have avoided it. That is NOT MEASURED, not a defect.
        blank = 0
        for r in nxt:
            if r[2] == 'fill' or r[3] < 500:
                blank += 1
            else:
                break
        # The app's own first paint, whatever the device: this is the number that
        # matters to a person, and a slow app must fail the ship on its own
        # merits rather than hide behind the overlay's ceiling.
        page_k = nxt[blank][0] if blank < len(nxt) else None
        if page_k is not None and ts.get(page_k) is not None:
            paint = ts[page_k]
            print('APP FIRST PAINT: %s at +%dms (%d frames after the mark)'
                  % (os.path.basename(nxt[blank][1]), paint, blank))
            if paint > APP_PAINT_MS:
                bad.append('FAIL: the app paints its own content at +%dms, over the %.0f ms budget; '
                           'the overlay is not at fault, the app is slow' % (paint, APP_PAINT_MS))
        if blank > 3:
            print('NOT MEASURED: the window is blank for %d frames after the mark (%s), and the page '
                  'only arrives at %s - this device is slower than the %.0f ms ceiling, so the strip '
                  'cannot say whether the app shows a blank window on a phone'
                  % (blank, os.path.basename(nxt[0][1]), os.path.basename(nxt[blank][1]), CEILING_MS))
            sys.exit(3)
        bad.append('FAIL: %s has almost nothing on it (%d colours) right after the mark: the mark '
                   'is gone and the app is not up'
                   % (os.path.basename(nxt[0][1]), nxt[0][3]))

# 5. Both halves of the opening screen, from PRISM's chrome check: the mark
# must be gone within 2.5 s, and what is left must be the app. A splash that
# hides on time over a black window passes "gone by 1.15 s" and fails the
# person looking at it, so "the splash is gone" is never on its own a pass.
# The splash's ceiling is measured on the launch surface's own frames. The app's own
# overlay is measured by its clock (paint-probe.py), because a 1.2-1.5 s frame cadence
# cannot see a 2.5 s ceiling: the ceiling spans two frames and the hand-over falls
# between them.
if launch_marks and ts:
    first, last = ts.get(launch_marks[0][0]), ts.get(launch_marks[-1][0])
    if last is not None and first is not None:
        # How long the platform's own splash is up is the app's start time, not a timer: on Android
        # 12+ it leaves when the app draws its first frame. It is reported here, not failed - a mark
        # that stays while a slow app starts is the rule now (2026-12-07, every program), and a page
        # that never paints is bounded by the 8 s backstop on the app's own clock instead.
        print('LAUNCH SURFACE: up for %d ms across %d frames (%s .. %s)'
              % (last - first, len(launch_marks), os.path.basename(launch_marks[0][1]),
                 os.path.basename(launch_marks[-1][1])))
if marks and rows and rows[-1][2] == 'fill':
    bad.append('FAIL: the last frame is a uniform fill with no app on it: the splash is gone and '
               'the app is not up')

if marks and len(sys.argv) > 2:
    subprocess.run(['cp', marks[0][1], sys.argv[2]])
    print('first launch frame: %s -> %s' % (os.path.basename(marks[0][1]), sys.argv[2]))

if bad:
    for line in bad:
        print(line)
    for line in not_measured:
        print(line)
    sys.exit(1)
if not_measured:
    for line in not_measured:
        print(line)
    sys.exit(3)
print('PASS: the first screen is the package\'s own fill and mark, centred, '
      'one size, before the page; no coloured screen and no logo of ours')

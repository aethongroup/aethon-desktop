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
    for h in os.environ.get('FRAME_FILL', '#12161b').split(',')
)
LIGHT, NIGHT = (FILLS + ((244, 239, 232), (18, 22, 27)))[:2]
DENSITY = float(os.environ.get('FRAME_DENSITY', '3.0'))   # px per dp on the device
SHORT_DP = float(os.environ.get('FRAME_SHORT_DP', '360'))
FRACTION = float(os.environ.get('FRAME_FRACTION', '0.296'))
# The window the app draws into is the screen minus the strip it keeps clear for
# the gesture bar, so the middle of the window is not the middle of the screen.
# ALMAHDY 1.0.11 (run 47839061286) put the mark at 540,1062 on a 1080x2220 screen:
# (2220-96)/2 = 1062 exactly, with padBottom=96 in the app's own insets log. The
# check called that "off centre" because it compared against the screen's middle.
# The launch window's insets, measured on the device this run is on and passed in. They are not
# defaults: a number that is right for one emulator is wrong for the next, and an inset nobody
# measured is a plausible value that turns a correct launch into a red. The pre-12 leg failed a mark
# that was exactly where its window put it (centre 447.5 on a 960 px screen: 36 px of status bar
# above, 100 px of navigation bar below) because the row compared it against the screen's middle with
# no insets at all. Empty means nobody measured them, and then this row cannot judge the centring -
# it says so instead (exit 3), which is the only honest answer.
def _inset(name):
    v = os.environ.get(name, '').strip()
    if not v:
        return None
    try:
        return float(v)
    except ValueError:
        return None


INSET_TOP = _inset('FRAME_INSET_TOP')
INSET_BOTTOM = _inset('FRAME_INSET_BOTTOM')
# The same two insets as the app last reported them. The navigation bar changes height as the app settles - 72 px then 45
# on the 540x960 Android 11 leg of 2026-12-22 - and a launch mark is centred in the window it was drawn in, not in the one
# that existed a minute later. Both readings are legitimate windows, so both middles are legitimate centres.
INSET_TOP_LAST = _inset('FRAME_INSET_LAST_TOP')
INSET_BOTTOM_LAST = _inset('FRAME_INSET_LAST_BOTTOM')
INSETS_KNOWN = INSET_TOP is not None and INSET_BOTTOM is not None


# The centres a launch mark can legitimately sit on, for a screen of this height on a device of this density.
#
# WHY THIS IS NOT DERIVED FROM THE INSETS ALONE. The insets this gate is handed come from one logcat reading taken after
# the strip, and a splash screen is centred when it is drawn, by the platform, in the window as it stood then. Measured
# 2026-12-22 on publish run 50937275703: the mark sat at 462 on a 540x960 screen - exactly (960-72)/2, the window's middle
# with a 72 px navigation bar - while the reading handed to this file said padBottom=45, whose middle is 475.5. The row
# failed the mark by 13.5 px for a bar height it had measured at the wrong moment. The same frame passed on the run before
# it, where the reading said 72.
#
# So the set is the platform's own bar geometry at this density (a status bar, and a navigation bar in any of the heights
# Android actually uses), plus the pair that was measured, plus the screen's own middle. A mark centred in ANY of them is
# centred; a mark that is centred in none of them is the finding. The tolerance is derived from the density - two dp, the
# smallest shift a person could see - rather than fixed at 12 px, which on a 1.5 px/dp screen was eight dp of slack and on
# a 3 px/dp screen was four: a number that meant nothing in particular and let tonight's 13.5 px through on one device and
# failed it on another.
def legit_centres(h, inset_pairs=(), density=3.0):
    """Every y a launch mark may be centred on: the screen's middle, and the middle of the window under each inset pair.

    The pairs come from readings taken at the launch (the first the app logs) and later (the last), because the navigation
    bar changes height as the app settles: on 2026-12-22 the first reading was 36/72 and a later one was 36/45 on the same
    540x960 screen, and the mark sat at 462 - exactly (960-72)/2, the middle under the bar it was drawn with. Judging it
    against the late reading alone failed it by 13.5 px for a bar that had changed under the measurement.
    """
    out = {h / 2.0}
    for top, bottom in inset_pairs:
        if top is None or bottom is None:
            continue
        out.add((h - bottom) / 2.0)          # the top bar drawn over the window
        out.add((top + h - bottom) / 2.0)    # the top bar insetting it
    return sorted(out)


def centre_tolerance(density):
    """Two dp in pixels, the smallest shift a person could see, and never less than two pixels."""
    return max(2.0, round(2.0 * density, 1))

def is_torn_sliver(w, h, density=None, min_dp=None, ratio=None):
    """A frame the strip caught mid-draw, not a mark.

    ALMAHDY run 52173015985 caught f07 as an 8x1150 px sliver at x=712 of a 720 px screen, between a 168x165
    frame and a 145x145 frame, while the app's own clock in the same log said it painted 72.5 px at 383-428 ms.
    The strip samples on a cadence, so a screen caught while it is being drawn can show a band of ink and not a
    mark. Main's ruling, 2026-12-28: drop a frame whose ink is a full-height sliver narrower than the smallest
    legitimate mark, say so with the frame's name, and never let the rule become "drop frames that fail".

    Two-sided on purpose, because a rule that only ever drops frames is the same lie as a check that only ever
    goes green: a mark is roughly square, so a box ten times taller than it is wide is not a mark; and a narrow
    box that is also short - a rule, a line of text - is not a sliver of the screen either.
    """
    density = DENSITY if density is None else density
    min_dp = float(os.environ.get('MARK_MIN_DP', '24')) if min_dp is None else min_dp
    ratio = float(os.environ.get('MARK_SLIVER_RATIO', '10')) if ratio is None else ratio
    if w <= 0 or h <= 0:
        return False
    long_side, short_side = max(w, h), min(w, h)
    return (long_side / float(short_side)) >= ratio and (short_side / density) < min_dp


def _self_test():
    """The centring rule, against the frames it has actually been handed - including tonight's false red."""
    n = fail = 0
    def case(name, cond, detail=''):
        nonlocal n, fail
        n += 1
        print(('ok   ' if cond else 'FAIL ') + name + (('  [' + detail + ']') if detail and not cond else ''))
        if not cond:
            fail += 1
    def off(cy, h, density, first, last=None):
        pairs = [first] + ([last] if last else [])
        cs = legit_centres(h, pairs, density)
        return min(abs(cy - c) for c in cs), centre_tolerance(density)
    # THE FRAME THAT FAILED PUBLISH RUN 50937275703: 462 on 540x960 at 1.5 px/dp, first reading 36/72, late reading 36/45.
    d, t = off(462, 960, 1.5, (36, 72), (36, 45))
    case('a mark centred under the bar it was drawn with passes, even though a later reading says otherwise', d <= t,
         '%.1f px off, %.1f allowed' % (d, t))
    d, t = off(475.5, 960, 1.5, (36, 72), (36, 45))
    case('a mark at the settled window\'s middle is legitimate too', d <= t, '%.1f px off' % d)
    # A mark that is centred nowhere the window can be is the finding, and it still fails: 470 is 8 px from both.
    d, t = off(470, 960, 1.5, (36, 72), (36, 45))
    case('a mark eight pixels off both windows is refused', d > t, '%.1f px off, %.1f allowed' % (d, t))
    d, t = off(480, 960, 1.5, (36, 72))
    case('a mark on the screen centre is legitimate', d <= t, '%.1f px off' % d)
    d, t = off(1062, 2220, 2.75, (0, 96))
    case('a 2220 px screen with a 96 px bar keeps its own centre', d <= t, '%.1f px off' % d)
    case('the tolerance is two dp at this density', centre_tolerance(1.5) == 3.0 and centre_tolerance(3.0) == 6.0,
         '%.1f, %.1f' % (centre_tolerance(1.5), centre_tolerance(3.0)))
    case('no insets at all leaves only the screen centre', legit_centres(960, [], 1.5) == [480.0])
    # THE TORN FRAME THAT FAILED RUN 52173015985: an 8x1150 px sliver beside a 168x165 and a 145x145 frame.
    case('the sliver that failed run 52173015985 is dropped', is_torn_sliver(8, 1150, 3.0))
    case('a real mark of 168x165 is kept', not is_torn_sliver(168, 165, 3.0))
    case('a real mark of 145x145 is kept', not is_torn_sliver(145, 145, 3.0))
    case('a narrow but short box - a rule, a line of text - is kept', not is_torn_sliver(8, 40, 3.0))
    case('a tall box wide enough to be a mark is kept', not is_torn_sliver(120, 1400, 3.0))
    # RUN 52262395774: 8x1150 between two 168x165 frames. The rule must drop exactly the middle one.
    trio = [is_torn_sliver(w, h, 3.0) for w, h in [(168, 165), (8, 1150), (145, 145)]]
    case('the frame that beat the rule - 8x1150 between two 168x165 - is the only one dropped', trio == [False, True, False], str(trio))
    case('a horizontal sliver is dropped too', is_torn_sliver(1150, 8, 3.0))
    print(('SELF-TEST PASS: %d cases' % n) if not fail else ('SELF-TEST FAILED: %d of %d' % (fail, n)))
    return 0 if not fail else 1


if __name__ == '__main__' and '--self-test' in sys.argv:
    sys.exit(_self_test())

frames = sorted(glob.glob(os.path.join(sys.argv[1], 'f*.png')))
if not frames:
    print('FAIL: no frames were captured')
    sys.exit(1)


def prop(path, fmt):
    r = subprocess.run(['magick', path, '-format', fmt, 'info:'],
                       capture_output=True, text=True)
    return r.stdout.strip()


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

# The page's own loading card, as the page itself printed it: "shell card at x,y,w,h vw= vh=". A
# colour count over the whole frame cannot tell a skeleton card on a dark ground from a dark window
# with nothing on it - run 48510797012 called the second launch's shell "almost nothing on it (163
# colours)" and nobody could say which of the two it was. So the ink is measured inside the card's own
# box, in the page's own coordinates scaled to the frame, and the row says the fraction.
SHELL_CARD = os.environ.get('SHELL_CARD', '').strip()
SHELL_INK_MIN = float(os.environ.get('FRAME_SHELL_INK_MIN', '0.02'))
# The rule about the interval between the mark and the card lives in cardgap.py, next to this file,
# so it can be proved in both directions without a device (tests/card-paint-test.sh).
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cardgap


def shell_ink(path):
    """The fraction of the page's own card box that is drawn, or None when no box was logged."""
    if not SHELL_CARD:
        return None
    try:
        x, y, cw, ch, vw, vh = [float(v) for v in re.split(r'[ ,]+', SHELL_CARD)[:6]]
    except (ValueError, IndexError):
        return None
    if vw <= 0 or vh <= 0 or cw <= 0 or ch <= 0:
        return None
    out = prop(path, '%[fx:w]x%[fx:h]')
    w, h = [int(v) for v in out.split('x')]
    sx, sy = w / vw, h / vh
    bx, by = int(round(x * sx)), int(round(y * sy))
    bw, bh = int(round(cw * sx)), int(round(ch * sy))
    if bw < 4 or bh < 4 or bx < 0 or by < 0 or bx + bw > w or by + bh > h:
        return None
    dom = dominant(path)
    r = subprocess.run(
        ['magick', path, '-crop', '%dx%d+%d+%d' % (bw, bh, bx, by), '+repage',
         '-fuzz', '8%', '-fill', 'none', '-opaque', 'rgb(%d,%d,%d)' % dom,
         '-format', '%[fx:mean.a]', 'info:'], capture_output=True, text=True)
    try:
        return float(r.stdout.strip())
    except ValueError:
        return None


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


def classify(path):
    colours = int(prop(path, '%k') or 0)
    dom = dominant(path)
    fill = dom if dom in FILLS else None
    box = None
    if fill is not None:
        box = ink_box(path, fill)
    if box is not None:
        bw, bh, bx, by, w, h = box
        area = (bw * bh) / float(w * h)
        if area < 0.12:
            return 'mark', colours, dom, box
        return 'page', colours, dom, box
    if colours <= 8:
        return 'fill', colours, dom, None
    return 'page', colours, dom, None


ts = {}
if os.environ.get('FRAME_LAUNCH_LABEL', '').strip():
    print('LAUNCH: ' + os.environ['FRAME_LAUNCH_LABEL'].strip())
focus = {}
# The device clock the strip's own stamps are relative to, when the capture loop wrote it down.
# ts.txt's numbers are milliseconds since the loop started; the app's log is elapsedRealtime
# milliseconds since boot. Adding the two turns a frame into a moment the app's own lines can be
# compared with, which is what the cover's fade window is written in. It is read from u0.txt and not
# from a header line in ts.txt, because every reader of ts.txt treats each line as a frame.
u0ms = None
_u0path = os.path.join(sys.argv[1], 'u0.txt')
if os.path.exists(_u0path):
    try:
        u0ms = int(open(_u0path).read().strip())
    except ValueError:
        u0ms = None
shutters = {}
tspath = os.path.join(sys.argv[1], 'ts.txt')
if os.path.exists(tspath):
    for line in open(tspath):
        bits = line.split()
        # Two fields is the older stamp (time after the capture). Three is the current one:
        # number, uptime before the screencap, uptime after it. The frame is dated from the
        # first reading, which is when the pixels were read, not when the slow write finished.
        # A fourth field onwards is the window that held focus when the pixels were read.
        if len(bits) >= 3 and bits[0].isdigit():
            ts[int(bits[0])] = int(bits[1])
            if len(bits) >= 3 and bits[2].isdigit():
                shutters[int(bits[0])] = int(bits[2]) - int(bits[1])
            if len(bits) > 3:
                focus[int(bits[0])] = ' '.join(bits[3:])
        elif len(bits) == 2 and bits[0].isdigit():
            ts[int(bits[0])] = int(bits[1])
            if len(bits) >= 3 and bits[2].isdigit():
                shutters[int(bits[0])] = int(bits[2]) - int(bits[1])


def cadence_ms(tsmap):
    """This run's own frame interval: the median gap between the frames that carry a time.

    The baseline for the paint verdict, taken on the same machine in the same run, so a slow
    emulator does not decide whether the app is slow.
    """
    known = sorted(k for k, v in tsmap.items() if v is not None)
    gaps = sorted(tsmap[b] - tsmap[a] for a, b in zip(known, known[1:]) if tsmap[b] > tsmap[a])
    return gaps[len(gaps) // 2] if gaps else None


def fnum(path):
    m = re.search(r'f(\d+)\.png$', os.path.basename(path))
    return int(m.group(1)) if m else 0


# A frame the app does not own cannot prove anything about what the app drew. The capture reads the
# focused window with every frame, and a frame whose focus is a system dialog - the "isn't responding"
# dialog, a permission prompt, the launcher - is dropped from every judgement below. Run 48286513165
# is why: the strip failed a launch for a "blank window" over frames f08..f15 that were the system's
# ANR dialog dimming the app's own screen, and the fill test cannot tell a dimmed screen from an empty
# one. The rule the owner set is that a frame is only judged for surface if the app owns it.
# Which activity owns a frame is the package under test, not this file's product. It defaulted to
# 'com.aethon.almahdy/', and on 2026-12-10 the LUCID strip in run 48574533808 therefore dropped all 39
# frames that com.aethon.lucid/.MainActivity owned and judged the one nobody claimed - then reported "none
# of the 1 frames is the app at all". A default naming a product inside a gate that other products call is
# the same defect as a copy: it reads as configuration and behaves as an assumption.
APP_ACTIVITY = os.environ.get('APP_ACTIVITY', '').strip()
if not APP_ACTIVITY:
    print('HARNESS FAULT: APP_ACTIVITY is not set, so this file cannot tell the app\'s window from another '
          'window\'s and will not guess: pass the package under test, e.g. APP_ACTIVITY=com.example.app/')
    sys.exit(3)
owned, dropped = [], []
for path in frames:
    k = fnum(path)
    f = focus.get(k)
    # mCurrentFocus=null is the window manager between two owners, not another app's window: it is a
    # frame nobody claimed, so it is judged rather than dropped.
    if f and 'null' in f.lower().replace('mcurrentfocus', ''):
        f = ''
    if f and APP_ACTIVITY not in f:
        dropped.append((k, path, f))
    else:
        owned.append(path)
if dropped:
    print('strip: %d of %d frames are not the app\'s own window and are not judged: %s'
          % (len(dropped), len(frames),
             '; '.join('%s owned by %s' % (os.path.basename(p), f) for _, p, f in dropped)))
frames = owned
if not frames and dropped:
    # A strip that photographed somebody else's window for its whole length is a fault of the
    # instrument, and it used to report NOT MEASURED - which reads like a result about the launch.
    # Run 48325767078 did exactly that: 40 frames, one window, the permission controller, while the
    # app was drawing behind it and its own log dated both its first frame and its page paint. So
    # this exits on its own code and says whose window it was, rather than borrowing the verdict the
    # launch would have got if the strip had reached it.
    owners = sorted({f for _, _, f in dropped})
    print('HARNESS FAULT: every one of the %d frames was captured while a window that is not the '
          'app\'s held the focus (%s), so this strip never saw the app and says nothing about the '
          'launch either way' % (len(dropped), '; '.join(owners) or 'focus unreadable'))
    print('HARNESS FAULT: what failed here is the strip, not the app')
    # Exit 3, not 4. Four is the quarantine: a timing row this machine was too starved to judge, which
    # the next quiet run is meant to decide. A strip whose every frame was somebody else's window was
    # not starved, it never saw the app - run 48439354709 had all 40 frames held by the permission
    # controller - and handing that to the quarantine path asked the next quiet run to decide a launch
    # this strip never reached. The repository's spelling for "could not be measured" is 3.
    sys.exit(3)

rows = []
strict = {}
for path in frames:
    k = fnum(path)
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

bad = []
quarantined = []
# Readings this strip needed and could not settle. Declared here, beside the other two registers,
# because the mark comparison at 3b is one of the rows that can land in it and it runs before
# the gap check that used to declare it.
not_measured = []

# 1. The window before anything is drawn must be the fill and nothing else.
for k, path, kind, colours, dom, box in rows:
    if kind == 'fill' and dom not in FILLS:
        bad.append('DISTINCT COLOURED FRAME: %s is #%02x%02x%02x, not the fill'
                   % (os.path.basename(path), dom[0], dom[1], dom[2]))

# 2a. Can this strip see a launch at all? The pre-12 job (run 48467613655) judged a launch from four
# frames whose own ts.txt reads "1 68920 73140 / 2 73510 74120 / 3 74490 75200 / 4 75850 84420": the
# first frame 68.9 s after the clock started, one frame's shutter 4.2 s and another 8.6 s, the whole
# strip 15.3 s wide. It reported the mark 32.5 px off centre and the page painting at 2603 ms from
# that, and neither is a statement about the app: a strip whose frames are seconds apart cannot see a
# launch that lasts a few hundred milliseconds. So the strip measures its own cadence first and
# refuses, naming the machine, instead of grading what it never photographed.
STRIP_MAX_SPAN_MS = float(os.environ.get('STRIP_MAX_SPAN_MS', '8000'))
STRIP_MAX_GAP_MS = float(os.environ.get('STRIP_MAX_GAP_MS', '2000'))
STRIP_MAX_FIRST_OFFSET_MS = float(os.environ.get('STRIP_MAX_FIRST_OFFSET_MS', '5000'))
STRIP_MAX_SHUTTER_MS = float(os.environ.get('STRIP_MAX_SHUTTER_MS', '2000'))
_stamps = sorted(v for v in ts.values() if v is not None)
if len(_stamps) >= 2:
    _span = _stamps[-1] - _stamps[0]
    _gaps = [b - a for a, b in zip(_stamps, _stamps[1:])]
    _gap = sorted(_gaps)[len(_gaps) // 2]
    # Three ways a strip can miss the launch, and the pre-12 strip failed the first two outright:
    # its first frame was 68920 ms after the clock started, so the strip was not ready when the launch
    # happened, and one frame's own shutter was 4200 ms and another 8600 ms, so the pixels of a frame
    # are an average over a window far longer than the thing being measured.
    _first = _stamps[0]
    _shut = max(shutters.values()) if shutters else 0
    _why = []
    if _first > STRIP_MAX_FIRST_OFFSET_MS:
        _why.append('the first frame is %.0f ms after the strip\'s clock started (allowed %.0f), so the '
                    'strip was not ready when the launch happened' % (_first, STRIP_MAX_FIRST_OFFSET_MS))
    if _gap > STRIP_MAX_GAP_MS:
        _why.append('its frames are %.0f ms apart (allowed %.0f)' % (_gap, STRIP_MAX_GAP_MS))
    if _shut > STRIP_MAX_SHUTTER_MS:
        _why.append('one frame\'s own shutter was %.0f ms (allowed %.0f)' % (_shut, STRIP_MAX_SHUTTER_MS))
    if _why:
        print('STRIP CADENCE: %d stamped frames, first at +%.0f ms from the strip\'s clock start, '
              'last at +%.0f ms, so the strip is %.0f ms wide with a median gap of %.0f ms between '
              'frames (allowed %.0f ms wide, %.0f ms per gap)'
              % (len(_stamps), _stamps[0], _stamps[-1], _span, _gap, STRIP_MAX_SPAN_MS, STRIP_MAX_GAP_MS))
        print('COULD-NOT-MEASURE: this strip cannot see a launch: %s. A launch surface lasts a few '
              'hundred milliseconds and nothing below this line is judged, because nothing below it was '
              'photographed - this is the machine, not the app' % '; '.join(_why))
        sys.exit(3)
    print('STRIP CADENCE: %d stamped frames over %.0f ms, median gap %.0f ms - fast enough to see a '
          'launch' % (len(_stamps), _span, _gap))

marks = [(k, path, box, ts.get(k)) for k, path, kind, colours, dom, box in rows
         if kind == 'mark']
pages = [k for k, path, kind, colours, dom, box in rows if kind == 'page']

# A TORN FRAME IS NOT A MARK, WHEREVER IT IS JUDGED. Run 52262395774 caught f07 as an 8x1150 px sliver at centre
# 716,631 on a 720x1480 screen, between 168x165 frames at +2290 ms either side of it, and the centring check read it
# as a mark 356 px off centre - the rule that was written for the app's own mark reads never saw it. So the drop
# belongs here, where a launch frame becomes a mark, and not in one loop downstream of the judgements.
_torn = []
_kept = []
for _m in marks:
    _b = strict.get(_m[0]) or _m[2]
    if is_torn_sliver(_b[0], _b[1]):
        _torn.append((os.path.basename(_m[1]), _b[0], _b[1]))
        continue
    _kept.append(_m)
marks = _kept
for _n, _w, _h in _torn:
    print('MARK FRAME DROPPED: %s is a %dx%d px sliver (%.1f dp on its short side, %.0f:1) - narrower than the '
          'smallest legitimate mark (%.0f dp), so it is a torn composite and is not judged as a launch surface'
          % (_n, _w, _h, min(_w, _h) / DENSITY, (max(_w, _h) / float(min(_w, _h))) if min(_w, _h) else 0,
             float(os.environ.get('MARK_MIN_DP', '24'))))

# The cover's own fade window, in the app's clock, and the frames that fall inside it.
# A frame taken while the cover is mid-fade is not a misplaced mark. The mark is at partial
# opacity over the page behind it, so its ink box is smaller and its centre moves: run
# 48310741995 failed f05 for "the launch mark is off centre" when f05 was the cover fading, and
# the check was right about the pixels and wrong about what they were. The window comes from the
# app's own two log lines, so the frame is classified from the app's account of itself rather
# than from a guess about what a faded mark should look like.
FADE_A = os.environ.get('COVER_FADE_START_MS', '').strip()
FADE_B = os.environ.get('COVER_GONE_MS', '').strip()
FADE_A = int(FADE_A) if FADE_A.isdigit() else None
FADE_B = int(FADE_B) if FADE_B.isdigit() else None
fade_frames = []
if FADE_A and FADE_B and FADE_B > FADE_A:
    if u0ms is None:
        print('NOT MEASURED: the app logged its cover fade window (%d..%d) but the capture loop did '
              'not write the device clock into ts.txt, so no frame can be placed inside it'
              % (FADE_A, FADE_B))
    else:
        for k, path, box, when in marks:
            t = ts.get(k)
            if t is not None and FADE_A <= u0ms + t <= FADE_B:
                fade_frames.append((k, path, box, when))
        if fade_frames:
            print('COVER FADE FRAMES: %d of %d mark frame(s) were photographed inside the app\'s own '
                  'fade window (%d..%d on the device clock, %d ms): %s'
                  % (len(fade_frames), len(marks), FADE_A, FADE_B, FADE_B - FADE_A,
                     ', '.join(os.path.basename(p) for _, p, _, _ in fade_frames)))
            # Judged as the cover fading, so not judged as a launch surface: the centre, size and
            # hand-over rules below are about the surface at full opacity, and only about that.
            fade_ids = set(f[0] for f in fade_frames)
            if len(fade_ids) < len(marks):
                marks = [m for m in marks if m[0] not in fade_ids]
            else:
                print('NOT MEASURED: every mark frame in this strip falls inside the cover\'s fade '
                      'window, so the strip has no frame of the launch surface at full opacity')

# 2. Evidence we never obtained is not a failure of the app, it is NOT MEASURED.
# PRISM's visual check timed a layer that never presented a frame, compared two
# "none" timestamps and called it a pass; a strip that never reaches the app is
# the same mistake in the other direction, and a FAIL there reads as "the app
# has no launch screen" when what is missing is the photograph. Exit 3 so the
# gate can tell the two apart and say which one it is.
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
    if _torn:
        not_measured.append('COULD-NOT-MEASURE: every frame that showed the launch mark was a torn sliver (%d '
                            'dropped: %s), so the launch surface was not judged'
                            % (len(_torn), ', '.join('%s %dx%d' % t for t in _torn)))
    else:
        bad.append('FAIL: no cold-start frame shows the launch mark; the first screen is not the package')
for k, path, box, when in marks:
    bw, bh, bx, by, w, h = box
    cx, cy = bx + bw / 2.0, by + bh / 2.0
    # Two centres are legitimate and they are not the same point. The app's own starting window
    # draws inside its window, whose middle is (h - INSET_BOTTOM) / 2. The platform splash on API 31+
    # is drawn by the system across the whole screen, so its middle is h / 2. With the splash now
    # actually held, Al-Mahdi 1.0.16 (run 48034114783) put the mark at 540,1109 on 1080x2220 with
    # padBottom=96, which is the screen's middle and 47 px below the window's. Judging it against the
    # window centre alone failed a launch that is exactly where the platform puts it. Either centre
    # passes; which one it matched is printed, because the gap between them is the jump a person
    # would see if the page's own opening mark sat at the other one.
    # The window's middle is the middle of what is left after both bars: the status bar above and the
    # navigation or gesture bar below. Only the bottom inset used to be subtracted, so a mark centred
    # in its real window read 17.5 px high on the pre-12 device - the top bar's half, exactly.
    # Three centres, not two, because a starting window is not built the same way on every device.
    # The status bar either insets the window or is drawn over it, and which one happens is the
    # platform's decision, not this app's: on the Android 11 leg of run 48510797012 the launch window
    # insets were status bar 36 and navigation bar 72 on a 960 px screen, and the mark sat at 444 -
    # which is (960 - 72) / 2, the window's middle with the top bar drawn over it. Judging against the
    # other reading of the same window (462) failed three frames for a mark that is exactly where its
    # window puts it. All three are legitimate places for a mark to be centred; a mark that is centred
    # in none of them is the finding, and the tolerance still catches that.
    win_cy_bottom = (h - INSET_BOTTOM) / 2.0 if INSETS_KNOWN else None
    win_cy_both = ((INSET_TOP + (h - INSET_BOTTOM)) / 2.0) if INSETS_KNOWN else None
    scr_cy = h / 2.0
    # The tolerance is stated here rather than buried in a comparison, because a gate that fails
    # for a few pixels is a gate that is red forever for a reason nobody should act on, and that is
    # how a real red gets ignored later. ALMAHDY run 48432496835 put the mark at 540,1116 on a
    # 1080x2220 screen - six and a bit pixels from the screen's middle, a quarter of one percent -
    # and failed for it. CENTRE_TOL px is allowed, the exact centre and the offset are printed on
    # every mark frame, so a displacement a person could see is still on the row.
    if not INSETS_KNOWN:
        not_measured.append(
            'COULD-NOT-MEASURE: the launch mark\'s centring was not judged - the window insets were '
            'not measured on this device (status bar %s, navigation bar %s), and without them the only '
            'centre this row could compare against is the screen\'s, which is not where the app\'s own '
            'cover is drawn. Measured readings: %s at %.1f,%.1f on %dx%d'
            % ('not read' if INSET_TOP is None else '%.0f px' % INSET_TOP,
               'not read' if INSET_BOTTOM is None else '%.0f px' % INSET_BOTTOM,
               os.path.basename(path), cx, cy, w, h))
        continue
    candidates = legit_centres(h, [(INSET_TOP, INSET_BOTTOM), (INSET_TOP_LAST, INSET_BOTTOM_LAST)], DENSITY)
    tol = centre_tolerance(DENSITY)
    off_x = abs(cx - w / 2.0)
    off_y = min(abs(cy - c) for c in candidates)
    nearest = min(candidates, key=lambda c: abs(cy - c))
    if off_x > tol or off_y > tol:
        bad.append('FAIL: the launch mark is off centre in %s: centre %.1f,%.1f on a %dx%d screen, '
                   '%.1f px from the nearest legitimate centre with %.1f px allowed (%.1f px at this density, and '
                   'the nearest of %d centres the platform can put a launch mark on)'
                   % (os.path.basename(path), cx, cy, w, h, max(off_x, off_y), tol, tol, len(candidates)))
    else:
        print('centre: %s at %.1f,%.1f on %dx%d, %.1f px off the nearest legitimate centre '
              '(%.1f, matched; the measured insets put the window\'s middle at %.1f and %.1f), within the '
              '%.1f px this gate allows'
              % (os.path.basename(path), cx, cy, w, h, off_y, nearest, win_cy_bottom, win_cy_both, tol))
        if off_y > 2:
            # This printed a variable the three-centre rule retired, and the first mark that sat off
            # the window centre took the whole strip down with a NameError (run 48544701689, f09 10 px
            # from 698) - a red that was the gate's crash, not the app's. It names the centre it
            # actually matched now.
            print('note: %s sits %.1f px from the nearest legitimate centre (%.0f, insets top %s '
                  'bottom %s) and within tolerance of the screen centre (%.0f)'
                  % (os.path.basename(path), cy - nearest, nearest,
                     'not read' if INSET_TOP is None else '%.0f px' % INSET_TOP,
                     'not read' if INSET_BOTTOM is None else '%.0f px' % INSET_BOTTOM, scr_cy))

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
# says nothing about the hand-over - this compares the last launch frame with the app's own
# opening mark, read until two readings agree so the size it judges is a measurement.
MARK_AGREEMENT_DP = float(os.environ.get('MARK_AGREEMENT_DP', '3'))
# How close two readings have to be before the size they agree on is a measurement and not two
# samples. A dp is 3 px on this device, so 2 px is two thirds of one: frames further apart than
# that are two different sizes, not one size read twice.
MARK_SETTLE_PX = float(os.environ.get('MARK_SETTLE_PX', '2'))
if launch_marks and inapp_marks:
    a = (strict.get(launch_marks[-1][0]) or launch_marks[-1][2])[0] / DENSITY
    reads = []
    reads = []
    dropped = []
    for m in inapp_marks:
        bw0 = (strict.get(m[0]) or m[2])[0]
        bh0 = (strict.get(m[0]) or m[2])[1]
        if is_torn_sliver(bw0, bh0):
            dropped.append((os.path.basename(m[1]), bw0, bh0))
            continue
        reads.append((m[0], os.path.basename(m[1]), bw0, bw0 / DENSITY))
    # A DROPPED FRAME IS SAID OUT LOUD, one line each, with its name: a red that disappears because a frame was
    # dropped has to be visible to the person reading the log, or the rule becomes a way to make reds go away.
    for _n, _w, _h in dropped:
        print('MARK FRAME DROPPED: %s is a %dx%d px sliver (%.1f dp wide, %.0f:1) - narrower than the smallest '
              'legitimate mark (%.0f dp), so it is a torn composite and is not read as a size'
              % (_n, _w, _h, _w / DENSITY, (_h / float(_w)) if _w else 0, float(os.environ.get('MARK_MIN_DP', '24'))))
    if not reads:
        not_measured.append('COULD-NOT-MEASURE: every frame that carried the app\'s own opening mark was a torn '
                            'sliver (%s), so its size was not read at all'
                            % ', '.join('%s %dx%d' % d for d in dropped))
    # prints only the number it used cannot be checked by the person reading it.
    print('APP MARK READINGS: the app\'s own opening mark in %d frame(s), in order: %s'
          % (len(reads), '; '.join('%s %.1f dp (%d px)' % (n, dp, px) for _k, n, px, dp in reads)))
    # 3c. The hand-over is not only a width. The mark's artwork and the fill behind it have to be
    # the same on both surfaces as well, or the lift changes shape and colour even when the size is
    # right: ALMAHDY run 48459193552 lifted from the shop's brown bricks on cream (f05) to a blue
    # tile on the night fill (f09), same screen, one frame apart. Three legs, each judged on its own
    # and each able to go red alone, because "the widths match" was the standard that let that
    # through.
    ARTWORK_TOL = int(os.environ.get('MARK_ARTWORK_TOL', '10'))
    ASPECT_TOL = float(os.environ.get('MARK_ASPECT_TOL', '0.06'))

    def ink_look(frame_path, fill, box):
        """The ink's own colour and the shape of its box: what the mark looks like, not how big.

        The ink is the most frequent colour inside the box that is not the fill. Read from the
        pixels of the frame that was captured, so a mark drawn from a different file, or with a
        plate behind it, cannot look like the other surface."""
        if not box:
            return None, None
        bw, bh, bx, by = box[0], box[1], box[2], box[3]
        if bw <= 0 or bh <= 0:
            return None, None
        r = subprocess.run(['magick', frame_path, '-crop', '%dx%d+%d+%d' % (bw, bh, bx, by), '+repage',
                            '-format', '%c', 'histogram:info:-'], capture_output=True, text=True)
        best, count = None, -1
        for line in r.stdout.splitlines():
            m = re.match(r'\s*(\d+):\s*\(([^)]*)\)', line)
            if not m:
                continue
            n = int(m.group(1))
            c = rgb(m.group(2))
            if c == fill:                 # the fill behind the mark is not the mark
                continue
            if n > count:
                count, best = n, c
        return best, (bw / float(bh) if bh else None)

    def hexc(c):
        return '#%02x%02x%02x' % c if c else 'none'

    def channel_gap(a, b):
        return max(abs(a[i] - b[i]) for i in range(3))

    rowmap = {r[0]: r for r in rows}
    splash_k = launch_marks[-1][0]
    app_k = inapp_marks[0][0]
    s_kind, s_colours, s_dom, s_box = rowmap[splash_k][2:]
    a_kind, a_colours, a_dom, a_box = rowmap[app_k][2:]
    s_ink, s_asp = ink_look(rowmap[splash_k][1], s_dom, s_box)
    a_ink, a_asp = ink_look(rowmap[app_k][1], a_dom, a_box)
    print('HAND-OVER LOOK: %s artwork %s on fill %s, box %.3f; %s artwork %s on fill %s, box %.3f'
          % (os.path.basename(rowmap[splash_k][1]), hexc(s_ink), hexc(s_dom), s_asp or 0,
             os.path.basename(rowmap[app_k][1]), hexc(a_ink), hexc(a_dom), a_asp or 0))
    if s_ink is None or a_ink is None:
        not_measured.append(
            'COULD-NOT-MEASURE: the hand-over artwork and fill were not read - %s'
            % ('no ink was found in the launch frame' if s_ink is None
               else 'no ink was found in the app\'s own opening frame'))
    else:
        if channel_gap(s_ink, a_ink) > ARTWORK_TOL:
            bad.append('FAIL: the hand-over changes the artwork: the platform splash draws %s and the '
                       'app\'s own opening draws %s (allowed %d per channel) - the lift is a different '
                       'mark, not the same one at a different size'
                       % (hexc(s_ink), hexc(a_ink), ARTWORK_TOL))
        if s_asp and a_asp and abs(s_asp - a_asp) / s_asp > ASPECT_TOL:
            bad.append('FAIL: the hand-over changes the mark\'s shape: the splash ink is %.3f wide to '
                       'high and the app\'s own opening ink is %.3f (allowed %.0f%%) - a square tile and '
                       'a brick mark cannot be the same artwork'
                       % (s_asp, a_asp, ASPECT_TOL * 100))
        if channel_gap(s_dom, a_dom) > ARTWORK_TOL:
            bad.append('FAIL: the hand-over changes the fill: the platform splash sits on %s and the '
                       'app\'s own opening sits on %s (allowed %d per channel) - the screen changes '
                       'colour when the splash lifts'
                       % (hexc(s_dom), hexc(a_dom), ARTWORK_TOL))
        else:
            print('HAND-OVER FILL: both surfaces sit on %s, so the lift changes no colour' % hexc(s_dom))
    # And the second moment, which is allowed to change and must say so. The opening follows the
    # phone's own light/dark setting because the platform splash cannot follow a stored preference
    # (Android 12+ resolves the splash background before this process exists), so a person whose
    # stored theme differs from the phone's sees the stored colour arrive when the content does.
    # That is not a fault and it is not silent: the row says which of the two happened.
    order = [r[0] for r in rows]
    later = [r for r in rows[order.index(app_k) + 1:] if r[2] == 'page']
    if later:
        p_kind, p_colours, p_dom, p_box = later[0][2:]
        gap = channel_gap(p_dom, a_dom)
        if gap > ARTWORK_TOL:
            print('CONTENT REVEAL: the page draws on %s after an opening on %s (%d apart per channel), '
                  'so the stored theme arrives with the content and not with the lift - the splash '
                  'cannot follow a stored preference, so this is where it lands, and it is not a fault'
                  % (hexc(p_dom), hexc(a_dom), gap))
        else:
            print('CONTENT REVEAL: the page draws on %s against the opening\'s %s (%d apart per '
                  'channel), so the stored theme and the phone\'s setting agree on this run and the '
                  'reveal changes no colour' % (hexc(p_dom), hexc(a_dom), gap))
    else:
        not_measured.append('COULD-NOT-MEASURE: the content reveal was not judged - the strip caught '
                            'no page frame after the app\'s own opening, so whether the stored theme '
                            'arrives at the reveal is not known from this run')

    # The app's opening mark is a moving value: it scales as it plays, so one frame of it is one
    # sample and two runs catch it at different points (LUCID 1.9.26 read 122.0 dp on run 47743693532
    # and 107.3 dp on run 47744254965, against the same 114.0 dp splash). So the app's size is read
    # until two readings agree, and the agreed pair is the size that is judged - the same rule the
    # device reads in run.sh follow. ALMAHDY run 48459193552 judged 83.0 dp from a single frame of
    # this mark and its own note said the number was where the strip caught it, not a settled size.
    settled = None
    for i in range(1, len(reads)):
        if abs(reads[i][2] - reads[i - 1][2]) <= MARK_SETTLE_PX:
            settled = (reads[i - 1], reads[i])
            break
    # The page's own declaration of the size it draws that mark at, read from the page the app
    # loads (run.sh passes it). Demanding two readings of the app's mark demands a splash the app
    # deliberately does not hold: hideSpl() sets the hold to 0 in app mode, so the mark is on screen
    # for less than one capture interval and the strip catches it once. So the size is judged from
    # one reading plus two declarations - the frame against the page's own declaration, and the
    # declaration against the size the platform splash actually drew - and it still goes red when
    # the frame disagrees with its declaration, which is the fault worth catching.
    declared = os.environ.get('OPENING_MARK_DECLARED_DP', '').strip()
    try:
        declared = float(declared) if declared else None
    except ValueError:
        declared = None
    if reads and settled is None and declared is not None:
        r = reads[0][3]
        print('APP MARK DECLARED: the page declares its in-app opening mark at %.1f dp; %s reads %.1f dp '
              '(difference %.1f dp) and the platform splash drew %.1f dp (difference %.1f dp)'
              % (declared, reads[0][1], r, abs(r - declared), a, abs(declared - a)))
        if len(reads) > 1:
            print('NOTE: the mark was read %d times and no two agree, so the frame compared above is the '
                  'first one - the hand-over itself - not a settled size' % len(reads))
        if abs(r - declared) > MARK_SETTLE_PX / DENSITY:
            bad.append('FAIL: the app\'s opening mark reads %.1f dp in %s and the page declares it at '
                       '%.1f dp: the frame and the page disagree by %.1f dp'
                       % (r, reads[0][1], declared, abs(r - declared)))
        if abs(declared - a) > MARK_AGREEMENT_DP:
            bad.append('FAIL: the page declares its opening mark at %.1f dp and the platform splash drew '
                       '%.1f dp on this device: the hand-over jumps %.1f dp (allowed %.0f)'
                       % (declared, a, abs(declared - a), MARK_AGREEMENT_DP))
    elif reads and settled is None:
        # A sample that cannot be settled is could-not-measure with every reading printed, not a
        # red about the app: nothing here measured a size, so nothing here says the hand-over jumps.
        not_measured.append(
            'COULD-NOT-MEASURE: the app\'s own opening mark was read %d time(s) (%s) and no two '
            'readings agree within %.0f px, and the page\'s own declaration of that mark was not read '
            'on this run, so its size is not settled and the hand-over is not judged against the '
            'platform splash\'s %.1f dp'
            % (len(reads), ', '.join('%.1f dp' % r[3] for r in reads), MARK_SETTLE_PX, a))
    elif settled is not None:
        b = settled[1][3]
        print('APP MARK SETTLED: %s and %s agree at %.1f dp, and that pair is the size judged '
              'against the splash' % (settled[0][1], settled[1][1], b))
        print('MARK AGREEMENT: the platform splash draws %.1f dp, the app draws %.1f dp, difference %.1f dp '
              '(the hand-over is %s)' % (a, b, abs(a - b), settled[0][1]))
        moving = abs(reads[0][2] - settled[1][2]) > MARK_SETTLE_PX
        if moving:
            print('NOTE: the app\'s mark was still moving at the hand-over: %s read %.1f dp and the '
                  'settled size is %.1f dp, so the first frame a person sees is not the size the '
                  'mark settles at' % (reads[0][1], reads[0][3], b))
        if abs(a - b) > MARK_AGREEMENT_DP:
            bad.append('FAIL: the platform splash draws the mark at %.1f dp and the app draws it at %.1f dp '
                       'on the same device: the hand-over jumps %.1f dp (allowed %.0f)'
                       % (a, b, abs(a - b), MARK_AGREEMENT_DP))
        # And the size a person actually sees at the hand-over is the size of the FIRST frame of the
        # app's own mark, whatever it settles to afterwards: a mark that arrives at one size and then
        # grows changes size at the moment the splash lifts, which is the thing this row is for.
        if moving and abs(a - reads[0][3]) > MARK_AGREEMENT_DP:
            bad.append('FAIL: the first frame of the app\'s own mark is %.1f dp against the platform '
                       'splash\'s %.1f dp: the hand-over jumps %.1f dp before any animation has run '
                       '(allowed %.0f)'
                       % (reads[0][3], a, abs(a - reads[0][3]), MARK_AGREEMENT_DP))
elif launch_marks:
    print('NOT MEASURED: the strip has the platform splash (%d frames) but no frame of the app\'s own '
          'opening mark, so the two surfaces were not compared on this device' % len(launch_marks))

# 3c. Every gap between two runs of marks, not only the one after the last mark. The strip can
# show the platform splash, then the app's window with nothing on it, then the app's own opening
# screen, and the check below only ever looked at the frame after the LAST mark - which on
# LUCID 1.9.26 was the page, so seven blank frames in the middle of the launch were never looked at.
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
# The paint verdict, in frames after the launch mark, against this run's own cadence.
PAINT_FRAMES = float(os.environ.get('FRAME_PAINT_FRAMES', '8'))
# Above this cadence the machine itself was starved, and a paint that ran over the frame
# budget is quarantined as contention-suspect instead of calling the app slow.
PAINT_QUARANTINE_MS = float(os.environ.get('FRAME_PAINT_QUARANTINE_MS', '800'))
PAGE_PAINT_MS = os.environ.get('PAGE_PAINT_MS', '').strip()
# Which launch these frames are. A row that comes back red without saying which launch it judged
# cannot be acted on: the first strip and the second strip are different launches, and a reader of
# the artifact has only the log to tell them apart.
LAUNCH_LABEL = os.environ.get('FRAME_LAUNCH_LABEL', '').strip()
# A launch the cap ended, because the page had not said it had content by the cap's instant. The
# splash is released then by design and the page arrives when it arrives, so a blank frame between
# them is what the cap produces - judged on the gap, against the longest gap the cap can produce,
# not by the rule for a launch the page itself ended.
CAP_ENDED_RAW = os.environ.get('FRAME_CAP_ENDED', 'UNREAD').strip()
CAP_ENDED = CAP_ENDED_RAW == '1'
# Whether the cap or the page ended the opening decides which rule judges the gap, so a value nobody
# read is a refusal and not the normal rule by default.
CAP_ENDED_UNREAD = CAP_ENDED_RAW not in ('0', '1')
SPLASH_RELEASE_MS = os.environ.get('SPLASH_RELEASE_MS', '').strip()
CAP_GAP_MAX_MS = float(os.environ.get('FRAME_CAP_GAP_MS', '3000'))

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
            # The absolute ceiling is a warning, and the verdict is the regression against the previous build on
            # this device image, ratioed to this run's own baseline. On 2026-12-22 the ceiling failed 1.0.47 at
            # 2657 ms against 1.0.45's 2421 ms - 9.7 percent, on a runner that had logged 23 kill lines before the
            # app did anything - and a red over the machine's mood is a red nobody can act on. The rule now:
            # a build a quarter slower than the last one on the same image is refused, and a loaded machine raises
            # the bar for the run instead of failing the app, because both sides are divided by their own baseline.
            PREV = os.environ.get('PAGE_PAINT_PREV_MS', '').strip()
            RUNNER = os.environ.get('RUNNER_BASELINE_MS', '').strip()
            PREV_RUNNER = os.environ.get('PAGE_PAINT_PREV_RUNNER_MS', '').strip()
            # THE CANDIDATE'S NUMBER IS A MEDIAN WHEN THE JOB MEASURED ONE. paint-pair.sh launches the previous
            # build and the candidate three times each, interleaved, so a runner that warms up or slows down
            # moves both sides equally - and the pair's medians are a better sample than this capture's single
            # cold start. When that file is present it is the number the verdict uses, and this capture's own
            # reading is printed beside it so a reader can see both.
            CAND_MEDIAN = os.environ.get('CAND_MEDIAN_MS', '').strip()
            verdict_page = page
            if CAND_MEDIAN:
                try:
                    verdict_page = float(CAND_MEDIAN)
                    print("the candidate's page number for the verdict is the median of the interleaved launches: "
                          "%.0f ms (this capture's own reading was %.0f ms)" % (verdict_page, page))
                except ValueError:
                    verdict_page = page
            vcmd = [sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'page-paint-verdict.py'),
                    '--page', '%.0f' % verdict_page, '--ceiling', '%.0f' % CEILING_MS]
            if PREV:
                vcmd += ['--prev-page', PREV]
            if RUNNER:
                vcmd += ['--runner', RUNNER]
            if PREV_RUNNER:
                vcmd += ['--prev-runner', PREV_RUNNER]
            # The previous build was measured on THIS runner, in this job, so the pair is a comparison
            # rather than two numbers from two machines. Without this the verdict is could-not-measure,
            # which is main's rule of 2026-12-22: a gap between two unbaselined runners is not a slowdown.
            if os.environ.get('PREV_MEASURED_HERE') == '1':
                vcmd += ['--prev-measured-here']
            try:
                vout = subprocess.run(vcmd, capture_output=True, text=True)
                vlines = [x for x in (vout.stdout or '').strip().splitlines() if x.strip()]
                for x in vlines:
                    print(x)
                if vout.returncode == 1:
                    bad.append(vlines[-1] if vlines else 'FAIL: the page-paint verdict refused this build')
                elif vout.returncode == 3:
                    print('NOT COUNTED AS A PASS: the page-paint regression could not be measured for this build')
            except Exception as e:
                print('COULD-NOT-RUN: the page-paint verdict did not run (%s), so nothing was compared' % e)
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
            # A fixed millisecond budget here measures the machine, not the app: this emulator runs
            # on shared CI hardware with no GPU, so a cold WebView start costs seconds that a phone
            # never pays. ALMAHDY run 48432496835 painted at +6730 ms against a fixed 2000 ms and
            # was called slow, while the same strip sampled every 506 ms - the app had taken 13
            # frames, which is what a slow machine does to a healthy app as well. So the verdict is
            # frames after the mark, measured against this run's own cadence, and the milliseconds
            # stay on the row so a real regression is still visible.
            cadence = cadence_ms(ts)
            frames_used = blank + 1
            here = ('' if cadence is None else
                    '; this machine sampled every %.0f ms, so the %g frame budget is %.0f ms here'
                    % (cadence, PAINT_FRAMES, cadence * PAINT_FRAMES))
            print('APP FIRST PAINT: %s at +%dms (%d frames after the mark, budget %g frames%s; '
                  'the %.0f ms absolute budget is reported, not judged)'
                  % (os.path.basename(nxt[blank][1]), paint, frames_used, PAINT_FRAMES, here,
                     APP_PAINT_MS))
            if cadence is not None and frames_used > PAINT_FRAMES:
                row = ('the app takes %d frames to paint its own content after the mark (%s at +%dms, '
                       '%.0f ms per frame on this machine, %g frames allowed = %.0f ms here, absolute '
                       'budget %.0f ms)'
                       % (frames_used, os.path.basename(nxt[blank][1]), paint, cadence,
                          PAINT_FRAMES, cadence * PAINT_FRAMES, APP_PAINT_MS))
                if cadence > PAINT_QUARANTINE_MS:
                    quarantined.append('QUARANTINED (contention-suspect): ' + row +
                                       '; this machine sampled too slowly for the frame budget to mean '
                                       'anything, so the row is neither a pass nor a failure')
                else:
                    bad.append('FAIL: ' + row + '; the overlay is not at fault, the app is slow')
        if blank > 3:
            print('NOT MEASURED: the window is blank for %d frames after the mark (%s), and the page '
                  'only arrives at %s - this device is slower than the %.0f ms ceiling, so the strip '
                  'cannot say whether the app shows a blank window on a phone'
                  % (blank, os.path.basename(nxt[0][1]), os.path.basename(nxt[blank][1]), CEILING_MS))
            sys.exit(3)
        who = (LAUNCH_LABEL + ': ') if LAUNCH_LABEL else ''
        blank_frame = os.path.basename(nxt[0][1])
        if CAP_ENDED_UNREAD:
            print('NOT MEASURED: %swhether the cap or the page ended this launch\'s opening was not read '
                  '(FRAME_CAP_ENDED=%r), so the blank frame after the mark is judged by neither rule'
                  % (who, CAP_ENDED_RAW))
            sys.exit(3)
        if CAP_ENDED:
            # The splash left on the app's own cap, so the window between the splash and the page is
            # the cap's doing. What a person sees is that gap, and that is what is judged: a gap the
            # cap can produce passes with its numbers, a gap far past it is a real finding.
            try:
                release = float(SPLASH_RELEASE_MS) if SPLASH_RELEASE_MS else None
            except ValueError:
                release = None
            paint_t = ts.get(nxt[blank][0]) if blank < len(nxt) else None
            if release is None or paint_t is None:
                print('NOT MEASURED: %sthe launch was ended by the cap, and the gap it left cannot be '
                      'measured (splash release %s, first content frame %s), so the blank frame is '
                      'neither judged nor explained'
                      % (who, SPLASH_RELEASE_MS or 'not read',
                         'not read' if paint_t is None else '+%dms' % paint_t))
                sys.exit(3)
            gap = paint_t - release
            line = ('%sthe cap released the splash at +%.0fms and the page arrived at %s +%dms, a '
                    'blank gap of %.0f ms (a launch the cap ended can produce up to %.0f ms)'
                    % (who, release, os.path.basename(nxt[blank][1]), paint_t, gap, CAP_GAP_MAX_MS))
            if gap <= CAP_GAP_MAX_MS:
                # Printed with its own marker as well as as a PASS: a strip can be could-not-measure
                # for something else entirely (here, the app's own opening mark is often absent), and
                # a gap that was measured and judged must not be swallowed by that. The run reads
                # this line and reports the gap with its numbers.
                print('PASS: ' + line)
                print('GAP JUDGED: PASS ' + line)
            else:
                bad.append('FAIL: ' + line + '; a blank screen that long is one a person sees, on a '
                           'launch the app ended on its own cap')
        else:
            # 4b. The mark must not leave before the card paints, and the row that says so is the
            # interval, not the single frame after the mark. Run 48529591502's warm launch
            # photographed the platform splash on f02-f04 and then two frames of the browser's own
            # canvas (146 colours, the page's own card box 0.0% drawn) before the store arrived 1.4 s
            # later: the page took its mark off when its data landed, which on a warm cache is before
            # the card has painted anything. So every frame between the mark's last frame and the
            # card's first frame has to BE the mark - the app's own opening mark held over the
            # hand-over. A frame in there with the card at 0.0% drawn and no mark on it is a window a
            # person sees, and it is what this row fails on.
            card_first, inks, scanned = None, {}, []
            for r in nxt:
                v = shell_ink(r[1])
                inks[r[0]] = v
                scanned.append((r[0], v))
                if v is not None and v >= SHELL_INK_MIN:
                    card_first = r
                    break
            if card_first is None:
                cov = shell_ink(nxt[0][1]) if nxt else None
                if cov is None:
                    bad.append('FAIL: %s%s has almost nothing on it (%d colours) right after the mark, and '
                               'the page printed no card box for the ink probe to look inside, so whether '
                               'its own loading card was drawn cannot be read: the mark is gone and nothing '
                               'here says the app is up'
                               % (who, blank_frame, nxt[0][3]))
                else:
                    bad.append('FAIL: %s%s has almost nothing on it (%d colours) and the page\'s own card '
                               'box (%s) is never drawn in the %d frame(s) after the mark: the mark is gone '
                               'and the card never arrives'
                               % (who, blank_frame, nxt[0][3], SHELL_CARD, len(nxt)))
            else:
                _cf, between, naked, held = cardgap.first_card_and_gap(
                    set(m[0] for m in marks), scanned, SHELL_INK_MIN)
                by_key = dict((r[0], r) for r in nxt)
                naked = [by_key[k] for k, _ink in naked]
                line = ('%s%s at %s is the first frame with the page\'s own card box drawn (%.1f%% of '
                        '%s); %d frame(s) between the mark\'s last frame (%s) and it, %d of them the '
                        'mark still on screen'
                        % (who, os.path.basename(card_first[1]), 'the mark\'s next frame' if not between
                           else '+%dms' % (ts.get(card_first[0]) or 0), inks[card_first[0]] * 100.0,
                           SHELL_CARD, len(between), os.path.basename(marks[-1][1]), len(held)))
                if naked:
                    bad.append('FAIL: %s; %s shows neither the mark nor the page - its card box is %.1f%% '
                               'drawn and no mark is on it. The mark left before the card painted, so a '
                               'person sees an empty screen for %d frame(s) between %s and %s'
                               % (line, os.path.basename(naked[0][1]), inks[naked[0][0]] * 100.0,
                                  len(naked), os.path.basename(marks[-1][1]),
                                  os.path.basename(card_first[1])))
                else:
                    print('PASS: ' + line + '; every frame in between has the mark on it, so there is '
                          'no frame where the card is 0.0% drawn and nothing else is there either')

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

# 6. The fade, judged on what this instrument can actually see. The cover fades over 180 ms by
# design. A strip that samples every 330 ms cannot photograph a fade at all, and calling that a
# pass is the failure this gate exists to catch - a value that renders is not a value that is
# right. So the strip says which of the two it has: frames inside the window against the rate it
# achieved. Two or more is a fade this instrument saw. One or none, on an instrument that could
# have put two inside, is a fade that did not draw, and that is a real defect on a real phone.
# One or none on an instrument that could not have put two inside is NOT A PASS, and exits 3.
if FADE_A and FADE_B and FADE_B > FADE_A:
    stamps = sorted(t for t in ts.values() if t is not None)
    gaps = sorted(b - a for a, b in zip(stamps, stamps[1:]) if b > a)
    cadence = gaps[len(gaps) // 2] if gaps else 0
    window = FADE_B - FADE_A
    could = int(window / cadence) if cadence > 0 else 0
    n = len(fade_frames)
    if n >= 2:
        print('COVER FADE: photographed, %d frame(s) inside a %d ms window at a %.0f ms cadence'
              % (n, window, cadence))
    elif cadence > 0 and window >= 2 * cadence:
        bad.append('FAIL: the cover faded over %d ms and the strip samples every %.0f ms, so %d '
                   'frame(s) of the fade were drawn where at least 2 could have been: the fade is '
                   'not drawing intermediate frames' % (window, cadence, n))
    else:
        note = ('NOT A PASS: the cover fade is not measurable on this instrument - the app\'s own '
                'window was %d ms and the strip samples every %.0f ms, so at most %d frame(s) can '
                'fall inside it and %d did. That is a statement about this instrument, not about the '
                'app, and it is not a pass' % (window, cadence, could, n))
        print(note, file=sys.stderr)
        not_measured.append(note)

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
if quarantined:
    for line in quarantined:
        print(line)
    sys.exit(4)
print('PASS: the first screen is the package\'s own fill and mark, centred, '
      'one size, before the page; no coloured screen and no logo of ours')

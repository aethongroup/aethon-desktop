#!/usr/bin/env python3
"""The launcher icon is the mark, not a filled tile.

On 2026-12-09 the audit that reads each APK measured ORION's launcher icon at 49
percent fully opaque against EON 2, LUCID 12 and PRISM 6. ORION's legacy icons were
generated full bleed from the mark, so the shape filled the whole canvas and read as
a filled tile with a mark on it. The adaptive icon was always right - transparent
background, mark in the safe zone - so the two carriers of one icon disagreed.

The rule: at every density the legacy icon carries the same mark at the same scale as
the adaptive foreground, which is what every other launcher in the family does. This
judges that, and it proves itself before it judges a build: a copy of the foreground
flattened onto an opaque plate is the defect, and it must be rejected.

  icon-shape.py <res dir>              judge the build's icons
  icon-shape.py --selftest <res dir>   prove the judge first
"""
import os
import sys

from PIL import Image

DENS = [('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)]
# The same mark at the same scale gives the same coverage. A little slack for the
# resize, not enough for a plate: full bleed measured 49 percent against 29.
SLACK = 6


def opaque_pct(path):
    im = Image.open(path).convert('RGBA')
    alpha = im.getchannel('A')
    px = list(alpha.getdata())
    return 100.0 * sum(1 for v in px if v > 250) / len(px)


def ring_pct(path):
    """Coverage in the outer tenth of the canvas.

    This is the assertion a plate cannot pass and a full-bleed mark does not pass
    either: a mark at the adaptive scale leaves that border empty. Comparing the
    launcher with the foreground alone was not enough - a generator that plated both
    would still have matched itself, which is exactly how the defect got in.
    """
    im = Image.open(path).convert('RGBA')
    w, h = im.size
    alpha = im.getchannel('A')
    edge = max(1, int(min(w, h) * 0.10))
    px = alpha.load()
    total = 0
    lit = 0
    for y in range(h):
        for x in range(w):
            if x < edge or y < edge or x >= w - edge or y >= h - edge:
                total += 1
                if px[x, y] > 250:
                    lit += 1
    return 100.0 * lit / total


def judge(res):
    bad = []
    for d, px in DENS:
        leg = os.path.join(res, 'mipmap-%s' % d, 'ic_launcher.png')
        fg = os.path.join(res, 'mipmap-%s' % d, 'ic_launcher_foreground.png')
        if not os.path.exists(leg):
            bad.append('mipmap-%s has no legacy ic_launcher.png' % d)
            continue
        if not os.path.exists(fg):
            bad.append('mipmap-%s has no ic_launcher_foreground.png to compare with' % d)
            continue
        a = opaque_pct(leg)
        b = opaque_pct(fg)
        r = ring_pct(leg)
        ok = abs(a - b) <= SLACK and r < 2.0
        print('  %s %-8s %3d px: launcher %2.0f%% fully opaque, foreground %2.0f%%, '
              'border %2.0f%% opaque' % ('PASS' if ok else 'FAIL', d, px, a, b, r))
        if abs(a - b) > SLACK:
            bad.append('mipmap-%s: the launcher icon is %2.0f%% opaque against the '
                       'foreground\'s %2.0f%%, so it is not the mark at the adaptive scale'
                       % (d, a, b))
        if r >= 2.0:
            bad.append('mipmap-%s: the launcher icon fills its border (%2.0f%% of the outer '
                       'tenth is opaque), so it is a filled tile rather than a mark' % (d, r))
    return bad


def selftest(res):
    """Prove the judge, then judge the tree.

    Two different faults can stop a build here and they need different answers, so this
    reports them separately instead of collapsing both into "gate broken":
      - the tree's icons disagree with each other  -> a build fault, name the files
      - the judge accepts a plated control          -> a gate fault, the judge is not judging
    The plate control is always run, because a judge that is never exercised against a bad
    input is not proven even when the tree happens to be right.
    """
    problems = judge(res)
    tmp = '/tmp/icon-shape-selftest'
    os.makedirs(tmp, exist_ok=True)
    for d, px in DENS:
        os.makedirs(os.path.join(tmp, 'mipmap-%s' % d), exist_ok=True)
        fg = Image.open(os.path.join(res, 'mipmap-%s' % d, 'ic_launcher_foreground.png')).convert('RGBA')
        for name in ('ic_launcher_foreground.png', 'ic_launcher.png'):
            plated = Image.new('RGBA', fg.size, (26, 92, 192, 255))
            plated.alpha_composite(fg)
            plated.save(os.path.join(tmp, 'mipmap-%s' % d, name))
    control = judge(tmp)
    plate_rejected = any('fills its border' in c for c in control)
    if not plate_rejected:
        print('GATE BROKEN: icon-shape accepts a mark flattened onto a plate, so it is not')
        print('             judging the shape. The build is not at fault.')
        return 1
    print('GATE OK: the judge rejects a plated copy of the same mark.')
    if problems:
        # The tree's own icons are this script's input, so a rejection here is a statement
        # about the build. Saying "GATE BROKEN" sent a lane hunting the judge when the fault
        # was that the adaptive foreground had been cut to the safe scale and the legacy
        # launcher had not moved with it (ORION 0.6.9, 2026-12-23).
        print("THE TREE'S ICONS DISAGREE WITH EACH OTHER - a build fault, not a gate fault:")
        for p in problems:
            print('  ' + p)
        return 1
    print('SELFTEST PASS: the judge accepts the mark at the adaptive scale and rejects a plate.')
    return 0


if __name__ == '__main__':
    if len(sys.argv) == 3 and sys.argv[1] == '--selftest':
        sys.exit(selftest(sys.argv[2]))
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    problems = judge(sys.argv[1])
    if problems:
        for p in problems:
            print('FAIL: ' + p)
        sys.exit(1)
    print('PASS: the launcher icon is the mark at the adaptive scale at every density')

#!/usr/bin/env python3
"""Judge the fit probe against the rule the ORION shell agent set on 2026-12-08.

A Chrome reading is a check of the instrument, and only the emulator reading is a
check of the page. #homegrid is the DESKTOP ICON GRID, built by the page's own JS, and a plain browser does not
build it: in Chrome at both phone sizes the probe reports no #homegrid at all, while the same
probe on the emulator measures it.

#homegrid carries the pinned set - four tiles on a phone, five at desktop width, because pins()
drops System Monitor below 430 px. The launcher, the full app list, is #shelf .lgrid2 .lapp, and
the probe now counts it as launcherTiles (39 apps at both sizes when this was written). The tile
floor below used to be eight against #homegrid, which is a launcher's floor applied to a desktop
that correctly carries its own icons, so it failed a correct tree.

Two ways a probe can look like it is working while measuring nothing, both seen on
2026-12-08: an id that no longer matches an element (reported as not measured, which
is correct), and an id that matches a <style> block ('hgridphone' is a stylesheet, not
the grid), which returns an element of 0x0 and 0 tiles. Never accept a zero-size grid
as a reading, and never add a fallback selector that could land on a style block.

Reads bridges.py fit's JSON on stdin. The rule: no tile may be partly painted at the
grid's edge; the chevron must be visible whenever the grid can scroll; no label may be
clipped at any scroll position; at 412x700 passing means a visible chevron over a
scrollable grid, not a shorter row.

"Partly painted" means what a person sees: the icon or the label cut at the grid's edge.
A tile BOX that runs past the edge with its icon and label both inside is not a cut - the
box carries padding under the label - so it is reported as a note, not a failure. That
distinction is the difference between failing a page that is right and passing one that
is wrong: v242's tiles are 100 px boxes whose content ends at 84, and a box test called
four of them cut at every size while the pixels showed them whole.

An empty answer is a FAIL. The absence of the probe's own input is not a clean screen.
"""
import json
import sys

raw = sys.stdin.read().strip()
if not raw:
    print('FAIL: the page did not answer the fit probe, so nothing was measured')
    sys.exit(1)
d = None
try:
    d = json.loads(raw)
except Exception:
    # The probe's JSON shares its stream with the lines the launch wait prints before it, and run
    # 48246874790 failed a real reading because of that: "the app process was running after 0.0 s
    # (pidof 8046)" arrived first, json.loads refused the whole stream, and the verdict said the
    # probe never answered while its complete reading sat on the next line. Take the last line that
    # parses, and if none does, print everything that arrived instead of the first 200 characters.
    for line in reversed(raw.splitlines()):
        line = line.strip()
        if not line.startswith('{'):
            continue
        try:
            d = json.loads(line)
            break
        except Exception:
            continue
if not isinstance(d, dict):
    print('FAIL: the fit probe did not return a reading; what arrived was: %s'
          % raw[:300].replace('\n', ' | '))
    sys.exit(1)

where = '%sx%s' % (d.get('vw'), d.get('vh'))
bad = []
notes = []

# THE FOUR FACTS A HEIGHT, FOLD OR BOUNDARY VERDICT BELONGS TO. A launcher row's height, the number of
# rows that fold and whether the last tile can be reached are decided by the renderer that laid the row
# out, the pinned app set, the dock's size and the dock skin - and by nothing else this reading can
# name. Two honest measurements of this page disagreed twice on 2026-12-15 for exactly this reason:
# 12 px because one did not say which renderer it used (System Monitor is 64 px tall in the Android
# WebView and 76 in Chrome), and 8 px against 39 px because one compared 32 pinned apps with sweep rows
# measured on the 5 default pins. A reading that omits one of the four cannot be compared with another
# reading, so it is refused rather than judged - the same shape as refusing a reachability verdict
# whose scroll was never confirmed.
_missing = []
if not (d.get('ua') or '').strip():
    _missing.append('which renderer laid it out (ua)')
if d.get('tiles') is None:
    _missing.append('which pinned app set it carried (tiles)')
if not (d.get('dockRow') or d.get('dockPins')):
    _missing.append('which dock size it carried (dockRow or dockPins)')
if not d.get('theme') or d.get('look') is None:
    _missing.append('which dock skin it carried (theme and look)')
if _missing:
    print('COULD-NOT-RUN: at %s the reading does not say %s, so a row height, a fold count or a '
          'reachability boundary measured here cannot be compared with any other reading of this page '
          'and is not reported as a verdict on it.' % (where, '; '.join(_missing)))
    sys.exit(3)

# What surface this reading came from, printed on every run. Two harnesses disagreed at 1280x740 -
# one measured 770 px of scroll in 462 px of grid with the chevron hidden, the other 554 of 462 with
# it shown, on the same alias - and neither report named the viewport, the pixel ratio or the user
# agent it was measuring, so the two could not be compared. Now each reading says where it came from.
_chev = d.get('chevronSettled') or {}
print('measured: viewport %sx%s, dpr %s, lang %s' % (d.get('vw'), d.get('vh'), d.get('dpr'), d.get('lang') or '?'))
print('measured: grid #%s, clientHeight %s, scrollHeight %s' % (d.get('gridId') or '?', d.get('gridClientH'), d.get('gridScrollH')))
print('measured: #gmore %s (display %s, opacity %s, rect %s, in screen %s)'
      % (d.get('chevron'), _chev.get('display'), _chev.get('opacity'), _chev.get('rect'), d.get('chevronInScreen')))
print('measured: ua %s' % (d.get('ua') or '?'))
print('measured: layout viewport %sx%s, visual viewport %s, host insets %s'
      % (d.get('cssVw'), d.get('cssVh'), d.get('visualViewport'), d.get('hostInsets')))

if not d.get('gridFound'):
    bad.append('no #homegrid on the screen, so no launcher grid was measured')
else:
    if not d.get('gridId'):
        bad.append('the probe found a grid but did not record which element it measured')
    # The desktop icon grid carries its pinned set, so its floor is that set and not a launcher's.
    if d.get('tiles', 0) < 4:
        bad.append('only %s tile(s) in #homegrid, so the desktop icon grid is not carrying its pinned set'
                   % d.get('tiles'))
    # The app list is a separate element and a separate question: a launcher that lost most of its apps
    # still shows a full desktop, so it needs its own floor. 20 is well under the 39 measured on a
    # correct tree and well over what a short or half-built list produces.
    lt = d.get('launcherTiles')
    if lt is None:
        bad.append('the probe did not report the launcher app count, so whether the app list is whole '
                   'was not measured')
    elif lt >= 0 and lt < 20:
        bad.append('the launcher carries %s app(s), so the app list is short (%s)'
                   % (lt, d.get('launcherWhy') or 'measured from #shelf .lgrid2 .lapp'))
    # The top scan must have been taken at scroll top, and at scroll top the first row
    # must be whole. A reading taken mid-scroll measures the fold and calls it a cut.
    if d.get('scrollTopAtTop') is None:
        bad.append('the probe did not report the scroll position it measured the top at, '
                   'so the top reading cannot be trusted')
    elif d.get('scrollTopAtTop') != 0:
        bad.append('the top scan was taken at scrollTop %s, not at the top of the grid'
                   % (d.get('scrollTopAtTop'),))
    if d.get('firstRowWhole') is not True:
        bad.append('at scroll top the first row is not wholly inside the grid box (%r)'
                   % (d.get('firstRowWhole'),))
    judged = d.get('top_judged') or 0
    # The floor is what this grid actually carries, capped at eight. #homegrid is the desktop icon
    # grid and it carries the pinned set - five at desktop width, because pins() drops System Monitor
    # below 430 px - so a flat floor of eight demanded tiles the desktop never has. On run 48911928535
    # that failed a correct page at 1280x747 and 1440x841, where all five tiles were wholly inside a
    # grid that does not scroll (clientHeight 595 = scrollHeight 595): a launcher's floor applied to a
    # desktop grid, the same fault this file already had once at the #homegrid tile count.
    floor = min(8, d.get('tiles') or 0)
    # TWO WAYS A LAUNCHER IS WHOLE, and this line says which one it took. Main's rule, 2026-12-19:
    #   all-inside      - every tile the grid carries is wholly inside the box at scroll top. The tall
    #                     sizes take this branch.
    #   scrolls+chevron - the grid scrolls (scrollHeight > clientHeight + 2), the chevron is shown
    #                     (display not none, opacity > 0.9) and it is on the screen at its own rect.
    #                     This is the short landscape branch, and 844x364 is a correct launcher under it.
    # Everything else fails. This check used to demand all-inside at every size, so a launcher that
    # scrolls with a visible chevron - which is what the design promises and what the page does - was
    # called broken, and the ORBIT 0.6.4 Android cut was refused twice by it (run 50528585149: 6 of 8
    # wholly inside a 138 px box carrying 208 px of content, chevron visible and on screen). The
    # chevron-hidden-while-scrolling assertion below and the empty-state assertion above are unchanged;
    # they are what still catch a launcher that lies.
    scrolls = (d.get('gridScrollH') or 0) > (d.get('gridClientH') or 0) + 2
    try:
        _op = float(_chev.get('opacity') or 0)
    except Exception:
        _op = 0.0
    chevron_shown = _chev.get('display') not in (None, 'none') and _op > 0.9
    # WHAT "HIT-TESTABLE" MEANS HERE, so nobody later reads this as a true hit test: the probe reports the
    # chevron's own rect and whether it is on the screen, not the element that would receive a tap at its
    # centre. Rect inside the viewport plus painted is the evidence this gate has, and main accepted it for
    # the 0.6.4 cut on 2026-12-19. A real hit field belongs in the probe (a page change); when it lands,
    # this line should require it rather than treat rect-plus-visible as equivalent.
    chevron_in_screen = d.get('chevronInScreen') is True and bool(_chev.get('rect'))
    if judged >= floor:
        fit_branch = 'all-inside'
    elif scrolls and chevron_shown and chevron_in_screen:
        fit_branch = 'scrolls+chevron'
        notes.append('branch scrolls+chevron: %s of %s tile(s) are wholly inside at scroll top, the grid '
                     'scrolls (%s px of %s) and the chevron is shown (display %s, opacity %s) on screen '
                     'at %s - a launcher that scrolls with its chevron is whole'
                     % (judged, d.get('tiles'), d.get('gridScrollH'), d.get('gridClientH'),
                        _chev.get('display'), _chev.get('opacity'), _chev.get('rect')))
    else:
        fit_branch = None
        bad.append('only %s of the %s tile(s) this grid carries were wholly inside the grid box at '
                   'scroll top, and it is not a scrolling launcher either: scrolls=%s (scrollHeight %s '
                   'vs clientHeight %s), chevron shown=%s (display %s, opacity %s), chevron on screen=%s '
                   '- so the probe did not measure a resting launcher'
                   % (judged, d.get('tiles'), scrolls, d.get('gridScrollH'), d.get('gridClientH'),
                      chevron_shown, _chev.get('display'), _chev.get('opacity'), chevron_in_screen))
    if d.get('top_partialN'):
        # "partial" is an icon or a label outside its own tile, which is a cut however the tile sits.
        # It is NOT a tile that straddles the grid edge - that is the fold, reported below by edge, so
        # a reading says which edge and the two cannot share a sentence. The message used to say "cut
        # at the grid edge" for this, and on 15 Dec that read as a claim about the fold while the fold
        # list held the tile at -4..60 and this count was zero.
        bad.append('%d tile(s) carry an icon or label outside their own tile: %s'
                   % (d['top_partialN'], '; '.join(d.get('top_partial') or [])))
    clipped = (d.get('top_labelsClippedN') or 0) + (d.get('bottom_labelsClippedN') or 0)
    if clipped:
        bad.append('%d label(s) clipped: %s %s'
                   % (clipped, '; '.join(d.get('top_labelsClipped') or []),
                      '; '.join(d.get('bottom_labelsClipped') or [])))
    if d.get('top_labelCoveredN'):
        bad.append('%d label(s) are covered by something else while their tile is not: %s'
                   % (d['top_labelCoveredN'], '; '.join(d.get('top_labelCovered') or [])))
    if d.get('top_coveredN'):
        bad.append('%d tile(s) under a card: %s'
                   % (d['top_coveredN'], '; '.join(d.get('top_covered') or [])))
    if d.get('chevronSettled') is None:
        bad.append('the probe reported no settled chevron reading, so the chevron was not measured')
    elif (d.get('chevronFirst') or {}).get('state') != d['chevronSettled'].get('state'):
        notes.append('the chevron read crossed the fade: %s at the first read (opacity %s), %s at the '
                     'settled read %sms later (opacity %s)'
                     % ((d.get('chevronFirst') or {}).get('state'),
                        (d.get('chevronFirst') or {}).get('opacity'),
                        d['chevronSettled'].get('state'), d.get('chevronWaitMs'),
                        d['chevronSettled'].get('opacity')))
    # The groups this grid holds, by name: the count alone answers "is there a fifth" and not
    # "which one", which is the question a layout diff has to answer.
    heads = d.get('catHeads') or []
    counts = d.get('catCounts') or {}
    if heads or counts:
        notes.append('groups: %d heading(s) %s; tiles per group %s'
                     % (len(heads),
                        ', '.join(heads) if heads else '(none in the DOM)',
                        ', '.join('%s=%s' % (k, counts[k]) for k in sorted(counts))))
    else:
        notes.append('groups: the probe reported neither group headings nor tile categories, so '
                     'which groups this grid holds was not measured')
    # Which page this judgement is about, in the page's own words. On 9 Dec this gate reported 770 px
    # of 462 at 1280x740 with the chevron hidden while the shell owner read 554 of 462 with the
    # chevron shown on the same alias, and neither report named the build it had loaded - so a stale
    # copy and a broken shell were indistinguishable. Now every failure carries the page's build.
    page_build = (d.get('pageBuild') or '').strip() or '(the page names no build)'
    if d.get('scrollable'):
        if d.get('chevron') != 'visible':
            bad.append('the grid scrolls (%s px of %s) but the chevron is %s at viewport %s dpr %s, '
                       '#gmore display %s; page build %s; groups: %s'
                       % (d.get('gridScrollH'), d.get('gridClientH'), d.get('chevron'),
                          where, d.get('dpr'), _chev.get('display'), page_build,
                          ', '.join(heads) if heads else 'not measured'))
        # A REACHABILITY VERDICT IS ONLY AN ANSWER WHEN IT COMES FROM A RECT READ AFTER THE SCROLL
        # LANDED. On 15 Dec the reading said false while its own numbers said the last row was
        # reachable - 352 px of content in a 210 px box is exactly the 142 px it had scrolled - and the
        # rect behind the false was the tile's position BEFORE the scroll (354..418 against a box
        # ending at 276). A gate that answers false on its own arithmetic is worse than one that says
        # nothing, so a reading that cannot show the tiles moved is refused rather than judged.
        reach = d.get('lastTileReachable')
        if d.get('scrollConfirmed') is None:
            print('COULD-NOT-RUN: at %s the grid scrolls (%s px of %s) but the reading carries no '
                  'evidence that the tiles moved when it was scrolled, so whether the last tile can be '
                  'brought into view was not measured. This reading predates the probe that records the '
                  'rects on both sides of the scroll: re-read it rather than judge it.'
                  % (where, d.get('gridScrollH'), d.get('gridClientH')))
            sys.exit(3)
        if reach is None:
            print('COULD-NOT-RUN: at %s the grid scrolls and whether its last tile can be brought into '
                  'view was not measured: %s'
                  % (where, d.get('lastTileWhy') or 'the probe gave no reason'))
            sys.exit(3)
        if reach is not True:
            # Reachability is about the grid, not about one element: the grid orders its groups in CSS, so
            # the last tile in DOM order is not the last in visual order - on 2026-12-15 that element was
            # REDLINE, sitting at the top of the scrolled view, and a verdict read from it said the grid
            # could not be scrolled to its end while the grid was fine.
            bad.append('the grid scrolls but %s tile(s) cannot be brought into view: with the grid scrolled '
                       'to its end (%s px of a %s px scroll, content moved %s px) they still sit below the '
                       'box ending at %s: %s'
                       % (d.get('bottom_foldBottomN'), d.get('gridScrollTopAfter'),
                          d.get('gridScrollHAfter') or d.get('gridScrollH'), d.get('scrollMovedPx'),
                          d.get('gridBottomAfter'), '; '.join(d.get('bottom_foldBottom') or [])
                          or (d.get('lastTileWhy') or 'the reading names no tile')))
    elif d.get('chevron') == 'visible':
        notes.append('the grid does not scroll but the chevron is visible')
    if d.get('chevron') == 'visible' and not d.get('chevronInScreen'):
        bad.append('the chevron is outside the screen: %s' % (d.get('chevronRect'),))
    if d.get('top_foldN'):
        notes.append('%d tile(s) sit past the grid edge at scroll top, which is the fold of '
                     'a scroll container and not a cut: %s'
                     % (d['top_foldN'], '; '.join(d.get('top_fold') or [])))
    if d.get('bottom_foldN'):
        notes.append('%d tile(s) sit past the grid edge at the bottom scroll position, which '
                     'is the fold and not a cut: %s'
                     % (d['bottom_foldN'], '; '.join(d.get('bottom_fold') or [])))
    # Which edge a folded tile crossed, now that the probe says. At scroll top, tiles past the BOTTOM
    # edge are the fold; at the bottom scroll position, tiles past the TOP edge are. A tile past the
    # other edge is content no scroll position can reach, and that is a defect rather than a fold -
    # until 15 Dec the reading kept both in one list, so a tile above the top edge and a tile below the
    # bottom edge read the same, and the sentence said neither.
    if d.get('top_foldTopN'):
        bad.append('%d tile(s) sit above the grid box at scroll top, where no scroll position reaches '
                   'them: %s' % (d['top_foldTopN'], '; '.join(d.get('top_foldTop') or [])))
    if d.get('bottom_foldBottomN'):
        bad.append('%d tile(s) sit below the grid box with the grid scrolled to its end, so the scroll '
                   'cannot reach them: %s'
                   % (d['bottom_foldBottomN'], '; '.join(d.get('bottom_foldBottom') or [])))
    if d.get('bottom_labelCoveredN'):
        notes.append('%d label(s) are covered by something else at the bottom scroll position: %s'
                     % (d['bottom_labelCoveredN'], '; '.join(d.get('bottom_labelCovered') or [])))
    if d.get('bottom_coveredN'):
        notes.append('%d tile(s) sit under the desktop toolbar when scrolled to the very '
                     'bottom, which is a scroll position, not the resting screen: %s'
                     % (d['bottom_coveredN'], '; '.join(d.get('bottom_covered') or [])))

# The wallpaper has to be the one this theme asks for, and there are two kinds of wallpaper now.
# Each is judged on what it can prove about itself.
#
# A file: the app picks it in CSS from the `light` class on <html>, so a page that renders the dark
# file in the light theme is telling us the theme did not reach the wallpaper.
#
# A motion layer: since orion-web-v363 the default wall is a canvas design, and #wall then carries
# no background-image at all. Naming a file would prove nothing there, so the layer is read instead
# - the mean luma of the pixels it painted. The palette follows the theme (measured on the shipped
# v363 page: dark 24, light 230), and a class name cannot fake a canvas, which is the whole point.
# The bounds are wide because the ten designs differ: nothing dark is above 96, nothing light is
# below 150, so a layer painted with the other theme's palette fails by a mile rather than by a
# hair. A layer that is present but does not cover the screen is not a wallpaper, and the file
# rule is applied to whatever else the page resolved.
DARK_LUMA_MAX = 96
LIGHT_LUMA_MIN = 150
wp = d.get('wallpaper')
if d.get('gridFound'):
    theme = d.get('theme')
    motion = d.get('motion') or None
    if theme not in ('dark', 'light'):
        bad.append('the page reported no theme (%r), so the wallpaper could not be matched'
                   % (theme,))
    elif motion and motion.get('visible'):
        lum = motion.get('luma')
        if lum is None:
            bad.append('the motion wallpaper layer is on screen but answered no pixels, so the '
                       '%s wallpaper was not checked: %s' % (theme, motion.get('why') or 'no reason given'))
        elif theme == 'dark' and lum > DARK_LUMA_MAX:
            bad.append('the dark theme is showing a motion wallpaper with mean luma %s, which is '
                       'not a dark wallpaper (dark must be %d or lower)' % (lum, DARK_LUMA_MAX))
        elif theme == 'light' and lum < LIGHT_LUMA_MIN:
            bad.append('the light theme is showing a motion wallpaper with mean luma %s, which is '
                       'not a light wallpaper (light must be %d or higher)' % (lum, LIGHT_LUMA_MIN))
        else:
            notes.append('wallpaper: motion layer %s at %s, mean luma %s over %s sample(s) in the '
                         '%s theme' % (motion.get('bitmap'), motion.get('rect'), lum,
                                       motion.get('samples'), theme))
    elif not wp or not (wp.get('url') or ''):
        bad.append('the page resolved no wallpaper, so the %s wallpaper was not checked'
                   % theme)
    else:
        url = wp['url']
        if ('-%s' % theme) not in url:
            bad.append('the %s theme resolved a wallpaper that is not the %s one: %s'
                       % (theme, theme, url))
        else:
            notes.append('wallpaper: file %s in the %s theme' % (url, theme))

# The dock: a pin has to be reachable, which is a different question from whether the
# row overflows. The row is overflow-x:auto by design - when there are more pins than
# fit it scrolls inside itself - so measuring its content width against its box failed
# every narrow viewport on a shell that was working, and it measured the wrong element
# to do it (.tray, falling back to .tb-pins when .tray was not found, which compared the
# pins' right edge with the dock's). The probe now scrolls the row to its end and
# hit-tests each pin there; the rule is that the last pin can be seen and takes the tap
# at its own centre. A pin that is cut with no way to scroll to it, or one with
# something lying over it, is the defect.
pins = d.get('dockPins') or []
row = d.get('dockRow')
if d.get('gridFound'):
    if not pins:
        bad.append('the dock exposed no pins, so the pins were not measured')
    if not row:
        bad.append('the dock reported no pins row, so reachability was not measured')
    elif row.get('missing'):
        bad.append('the dock has no .tb-pins row, so the pins row was not measured')
    elif pins:
        last = pins[-1]
        if not last.get('visible'):
            bad.append('the last dock pin (%s) is still cut with the row scrolled to its '
                       'end (%s of %s px shown), so it cannot be reached'
                       % (last.get('t'), row.get('clientWidth'), row.get('scrollWidth')))
        if last.get('hit') is False:
            bad.append('the last dock pin (%s) does not take the tap at its own centre, '
                       'so something is lying over it' % (last.get('t'),))
        off = [p.get('t') for p in pins if not p.get('visible')]
        notes.append('dock: %d pins in a row that scrolls %s of %s px; the last pin "%s" '
                     'is reachable at its centre%s'
                     % (len(pins), row.get('scrollWidth'), row.get('clientWidth'),
                        last.get('t'),
                        ('; off screen until scrolled back: ' + ', '.join(off)) if off else ''))

# The version chip: the rule is that it must not sit on top of a control. The phone layout
# of v249 has no version element in the DOM at all - the probe says so explicitly with
# chipPresent=false - and no chip cannot overlap anything. Absent is a note; a chip that
# is there and overlaps is still a FAIL.
if d.get('chipPresent'):
    if d.get('chip') != 'clear':
        bad.append('the version chip %s' % d.get('chip'))
else:
    notes.append('no version element in the DOM, so the chip overlaps nothing: %s'
                 % (d.get('chip'),))

for n in notes:
    print('note: ' + n)

if bad:
    print('FAIL: at %s %s' % (where, ' | '.join(bad)))
    sys.exit(1)

# The chevron state is read, not assumed: this line used to say "the chevron is visible"
# whatever the probe returned, which is the same defect the judge exists to catch - a check
# whose output claims a reading it never took.
print('PASS: at %s the %s holds %s tiles in %s px (%s px of content), %s, the chevron reads %s, '
      'no icon or label sits outside its own tile, no label is clipped top or bottom, no card covers a '
      'tile, nothing sits where the scroll cannot reach it, and the version chip is clear - branch %s'
      % (where, d.get('gridId'), d.get('tiles'), d.get('gridClientH'), d.get('gridScrollH'),
         'scrollable' if d.get('scrollable') else 'not scrollable', d.get('chevron'), fit_branch))

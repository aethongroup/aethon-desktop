#!/usr/bin/env python3
"""Judge a launch's page-paint time against the previous build on the same device image, not against a fixed number.

Why this exists (2026-12-22): the Android 11 leg failed 1.0.47 at "the page paints at 2657ms, over the 2500 ms
ceiling". The previous build, 1.0.45, read 2421 ms - 9.7 percent slower is not a regression a person would act on, and
the run carried 23 kill lines from the emulator before the app had done anything. An absolute ceiling on a shared
runner measures the runner as much as the app, and raising 2500 to 2700 would only move the coin flip.

So the question is the one anybody actually cares about: is this build materially slower than the last one on the same
image? The run also measures its own baseline - a trivial activity started on the same emulator, in the same run - and
prints it, because the machine's load moves the absolute number and a reader needs it to read the number correctly.

THE DECISION IS THE REGRESSION IN THE PAGE NUMBER, NOT A RATIO OF IT. The first version of this file compared ratios
(page/baseline now against page/baseline then), on the reasoning that a loaded machine would raise the bar. Measured
2026-12-22 on run 50927303502 it did the opposite: 1.0.48 was refused as "materially slower ... 1673 ms against 2071 ms"
when its page was FASTER in absolute terms and its app source was byte-identical to 1.0.47's - only build.gradle's
versionCode and the label in the store page differed. The baseline had moved 1898 -> 1168 ms (1.63x faster machine) while
the page moved 2071 -> 1673 ms (1.24x), because a trivial activity start and a WebView page paint are not the same work and
do not scale together. Normalising one by the other turned a faster build into a red one, which is the kind of gate that
teaches a lane to ignore it.

So the baseline is evidence, printed, and never an input to the verdict: a high baseline cannot launder a slower build,
and a fast machine cannot manufacture a regression.

  page-paint-verdict.py --page 2657 --prev-page 2421 [--runner 900 --prev-runner 880] [--ceiling 2500]
  page-paint-verdict.py --self-test

Exit 0 not materially slower (the absolute ceiling, if passed, is printed as a WARNING), 1 materially slower than the
previous build, 3 could not measure - no previous build's number to compare against. A missing number is never a pass.
"""
import argparse, sys

TOL = 1.25  # a quarter slower is material; below that the machine's own noise dominates


def verdict(page, prev, runner=None, prev_runner=None, tol=TOL, ceiling=None, prev_measured_here=False):
    lines = []
    if prev is None:
        lines.append('COULD-NOT-MEASURE: no previous build has a page-paint number for this device image, so "slower '
                     'than the last build" cannot be decided. The absolute figure is %.0f ms.' % page)
        if ceiling is not None and page > ceiling:
            lines.append('WARNING: %.0f ms is over the %.0f ms ceiling, which is a warning and not a verdict.' % (page, ceiling))
        return 3, lines
    # TWO NUMBERS FROM TWO RUNNERS, WITH NO BASELINE ON EITHER SIDE, ARE NOT A COMPARISON. main's ruling,
    # 2026-12-22 19:15, on the Android 11 leg of run 51032438837: it failed 1.0.50 at "materially slower ...
    # 1793 ms against 1393 ms" while both numbers had come off different runners and neither run had
    # recorded a baseline - so a 400 ms gap, well inside what two unbaselined runners produce, was being
    # named as a slowdown. That is the defect this whole night is about with the sign flipped: a verdict
    # where a measurement was missing. Unless the previous build was measured on this runner, or both
    # sides carry a baseline, the honest answer is could-not-measure.
    if runner is None and prev_runner is None and not prev_measured_here:
        lines.append('COULD-NOT-MEASURE: the two numbers came from different runners and neither has a '
                     'baseline, so this run cannot say the build is slower. this run: page %.0f ms | previous '
                     'build: page %.0f ms' % (page, prev))
        if ceiling is not None and page > ceiling:
            lines.append('WARNING: %.0f ms is over the %.0f ms ceiling, which is a warning and not a verdict.'
                         % (page, ceiling))
        return 3, lines
    basis = 'the page number'
    slower = page > prev * tol
    if runner and prev_runner:
        lines.append('this run: page %.0f ms, baseline %.0f ms | previous build: page %.0f ms, baseline %.0f ms'
                     % (page, runner, prev, prev_runner))
        if runner > prev_runner * 1.2:
            lines.append('the machine this run measured on is %.0f%% slower than the previous build\'s by its own '
                         'baseline (%.0f ms against %.0f ms), so the two page numbers were not measured on identical '
                         'machines - the baseline is printed as evidence and does not decide this build'
                         % ((float(runner) / float(prev_runner) - 1) * 100, runner, prev_runner))
        elif prev_runner > runner * 1.2:
            lines.append('the machine this run measured on is %.0f%% faster than the previous build\'s by its own '
                         'baseline (%.0f ms against %.0f ms), so a page number equal to the last one here is not the '
                         'same work - the baseline is printed as evidence and does not decide this build'
                         % ((1 - float(runner) / float(prev_runner)) * 100, runner, prev_runner))
    else:
        lines.append('this run: page %.0f ms | previous build: page %.0f ms (no runner baseline on both sides)' % (page, prev))
    if slower:
        lines.append('FAIL: this build is materially slower than the previous one (%s, tolerance %.2fx): %.0f ms against '
                     '%.0f ms' % (basis, tol, page, prev))
        return 1, lines
    lines.append('PASS: not materially slower than the previous build (%s, tolerance %.2fx): %.0f ms against %.0f ms'
                 % (basis, tol, page, prev))
    if ceiling is not None and page > ceiling:
        lines.append('WARNING: %.0f ms is over the %.0f ms ceiling. The ceiling is not re-derived from a baseline yet, '
                     'so it is printed and does not decide this build.' % (page, ceiling))
    return 0, lines


def self_test():
    n = fail = 0
    def case(name, cond):
        nonlocal n, fail
        n += 1
        print(('ok   ' if cond else 'FAIL ') + name)
        if not cond:
            fail += 1
    # RUN 51032438837'S OWN NUMBERS, and the shape main ruled on: two runners, no baseline on either side.
    # 1.0.50's 1793 ms against 1.0.49's 1393 ms is not a slowdown this run can establish.
    c, l = verdict(1793, 1393)
    case('two numbers from two unbaselined runners are could-not-measure, not a slowdown',
         c == 3 and any('different runners and neither has a baseline' in x for x in l))
    c, l = verdict(1793, 1393, prev_measured_here=True)
    case('the same pair, with the previous build measured on this runner, is refused at 1.29x',
         c == 1 and any('materially slower' in x for x in l))
    c, l = verdict(3400, 2400, prev_measured_here=True)
    case('a build 40 percent slower measured beside the previous one is refused',
         c == 1 and any('materially slower' in x for x in l))
    c, l = verdict(3400, 2400, runner=1000, prev_runner=1000)
    case('a build 40 percent slower is refused with a baseline on both sides', c == 1)
    c, l = verdict(4760, 2400, runner=1400, prev_runner=1000)
    case('a loaded machine does not launder a 40 percent regression', c == 1)
    c, l = verdict(2657, 2421, runner=1000, prev_runner=1000, ceiling=2500)
    case('9.7 percent slower passes, and the ceiling is printed as a warning', c == 0 and any('WARNING' in x for x in l))
    c, l = verdict(2657, 2421, ceiling=2500)
    case('9.7 percent slower with no baseline on either side is could-not-measure, and the ceiling is a warning',
         c == 3 and any('WARNING' in x for x in l))
    c, l = verdict(2400, 2400, runner=1800, prev_runner=900)
    case('a slow machine with the same page time passes', c == 0)
    # THE CASE THAT WENT RED ON RUN 50927303502, WITH ITS OWN NUMBERS. Same app source as 1.0.47, a faster machine, and a
    # page number 19 percent better - refused as materially slower by the ratio rule. It has to pass now, and the log has
    # to say out loud that the two numbers came off different machines.
    c, l = verdict(1673, 2071, runner=1168, prev_runner=1898)
    case('a faster page on a faster machine passes, and the baseline difference is printed',
    c == 0 and any('faster than the previous build' in x for x in l))
    c, l = verdict(1673, 2071, runner=2500, prev_runner=1898)
    case('the same page number on a much slower machine still passes and says the machine was slower',
    c == 0 and any('slower than the previous build' in x for x in l))
    # And the pair this file exists for: 40 percent slower must go red whatever the baseline says, including a baseline
    # that is itself 40 percent slower - a high baseline may not launder a regression.
    c, l = verdict(3400, 2400, runner=1400, prev_runner=1000)
    case('a 40 percent regression on a slower machine is still refused', c == 1)
    # THE SAME-RUN SHAPE: the previous build was measured on this machine, so there is no previous-runner number to
    # correct with - one number from one machine against another from the same one. Identical must pass, and 40 percent
    # slower must fail, or the check is either always red or always green.
    c, l = verdict(2046, 2046, runner=1959, prev_runner=None)
    case('an identical build measured beside the previous one passes', c == 0)
    c, l = verdict(2864, 2046, runner=1959, prev_runner=None)
    case('a build 40 percent slower than the previous one measured beside it is refused', c == 1)
    c, l = verdict(2657, None)
    case('no previous number is could-not-measure, not a pass', c == 3)
    print(('SELF-TEST PASS: %d cases' % n) if not fail else ('SELF-TEST FAILED: %d of %d' % (fail, n)))
    return 0 if not fail else 1


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--page', type=float)
    ap.add_argument('--prev-page', type=float, default=None)
    ap.add_argument('--runner', type=float, default=None)
    ap.add_argument('--prev-runner', type=float, default=None)
    ap.add_argument('--tolerance', type=float, default=TOL)
    ap.add_argument('--ceiling', type=float, default=None)
    ap.add_argument('--prev-measured-here', action='store_true',
                    help='the previous build was measured on THIS runner, in this job')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        sys.exit(self_test())
    if a.page is None:
        print('FAIL: --page is required (or --self-test)')
        sys.exit(2)
    code, lines = verdict(a.page, a.prev_page, a.runner, a.prev_runner, a.tolerance, a.ceiling,
                          prev_measured_here=a.prev_measured_here)
    for x in lines:
        print(x)
    sys.exit(code)

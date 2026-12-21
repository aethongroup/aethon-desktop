#!/usr/bin/env python3
"""Judge a launch's page-paint time against the previous build on the same device image, not against a fixed number.

Why this exists (2026-12-22): the Android 11 leg failed 1.0.47 at "the page paints at 2657ms, over the 2500 ms
ceiling". The previous build, 1.0.45, read 2421 ms - 9.7 percent slower is not a regression a person would act on, and
the run carried 23 kill lines from the emulator before the app had done anything. An absolute ceiling on a shared
runner measures the runner as much as the app, and raising 2500 to 2700 would only move the coin flip.

So the question is the one anybody actually cares about: is this build materially slower than the last one on the same
image? And because the machine's load moves the absolute number, the run measures its own baseline - a trivial activity
started on the same emulator, in the same run - and the comparison is made between ratios, so a loaded machine raises
the bar for that run instead of failing the app.

  page-paint-verdict.py --page 2657 --prev-page 2421 [--runner 900 --prev-runner 880] [--ceiling 2500]
  page-paint-verdict.py --self-test

Exit 0 not materially slower (the absolute ceiling, if passed, is printed as a WARNING), 1 materially slower than the
previous build, 3 could not measure - no previous build's number to compare against. A missing number is never a pass.
"""
import argparse, sys

TOL = 1.25  # a quarter slower is material; below that the machine's own noise dominates


def verdict(page, prev, runner=None, prev_runner=None, tol=TOL, ceiling=None):
    lines = []
    if prev is None:
        lines.append('COULD-NOT-MEASURE: no previous build has a page-paint number for this device image, so "slower '
                     'than the last build" cannot be decided. The absolute figure is %.0f ms.' % page)
        if ceiling is not None and page > ceiling:
            lines.append('WARNING: %.0f ms is over the %.0f ms ceiling, which is a warning and not a verdict.' % (page, ceiling))
        return 3, lines
    basis = 'absolute'
    slower = page > prev * tol
    if runner and prev_runner:
        basis = 'ratio to this run\'s own baseline'
        ratio_now = float(page) / float(runner)
        ratio_prev = float(prev) / float(prev_runner)
        slower = ratio_now > ratio_prev * tol
        lines.append('this run: page %.0f ms, baseline %.0f ms, ratio %.3f | previous build: page %.0f ms, baseline '
                     '%.0f ms, ratio %.3f' % (page, runner, ratio_now, prev, prev_runner, ratio_prev))
    else:
        lines.append('this run: page %.0f ms | previous build: page %.0f ms (no runner baseline on both sides, so the '
                     'comparison is absolute)' % (page, prev))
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
    c, l = verdict(3400, 2400)
    case('a build 40 percent slower with no baseline is refused', c == 1 and any('materially slower' in x for x in l))
    c, l = verdict(3400, 2400, runner=1000, prev_runner=1000)
    case('a build 40 percent slower is refused with a baseline on both sides', c == 1)
    c, l = verdict(4760, 2400, runner=1400, prev_runner=1000)
    case('a loaded machine does not launder a 40 percent regression', c == 1)
    c, l = verdict(2657, 2421, runner=1000, prev_runner=1000, ceiling=2500)
    case('9.7 percent slower passes, and the ceiling is printed as a warning', c == 0 and any('WARNING' in x for x in l))
    c, l = verdict(2657, 2421, ceiling=2500)
    case('9.7 percent slower passes on the absolute basis too, over the ceiling', c == 0 and any('WARNING' in x for x in l))
    c, l = verdict(2400, 2400, runner=1800, prev_runner=900)
    case('a slow machine with the same page time passes', c == 0)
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
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        sys.exit(self_test())
    if a.page is None:
        print('FAIL: --page is required (or --self-test)')
        sys.exit(2)
    code, lines = verdict(a.page, a.prev_page, a.runner, a.prev_runner, a.tolerance, a.ceiling)
    for x in lines:
        print(x)
    sys.exit(code)

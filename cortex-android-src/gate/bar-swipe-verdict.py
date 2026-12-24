#!/usr/bin/env python3
"""Contract 14: a swipe from the bottom edge brings the navigation bar back, and it goes again.

The decision was a loop inside fullscreen.sh reading bar_visible every 0.2 s for 2.5 s, so only a device could
exercise it. What it has to keep apart: a bar that came back (true at some sample), a bar that never came back
(false at every sample, which is the defect), and a bar the device never reported a window for (absent or
unread, which is unmeasured - a pass there would be the gate inventing a working gesture).

Usage: bar-swipe-verdict.py <bar-name> <sample> [sample...]
Exit: 0 the bar came back, 1 it never did, 3 not measured.
"""
import sys


def main(argv):
    if len(argv) < 3:
        print('usage: bar-swipe-verdict.py <bar-name> <sample> [sample...]')
        return 2
    bar, samples = argv[1], [s.strip().lower() for s in argv[2:]]
    if any(s == 'true' for s in samples):
        print('%s came back on a swipe, as Android expects' % bar)
        return 0
    if any(s == 'false' for s in samples):
        print('a swipe from the bottom edge did not bring the %s back' % bar)
        return 1
    if all(s in ('absent', 'unread', '') for s in samples):
        print('no %s window appeared after the swipe, so the gesture was not measured' % bar)
        return 3
    other = sorted({s for s in samples if s not in ('absent', 'unread', '')})
    print('the %s reported %s after the swipe, which this gate cannot read as either state' % (bar, ', '.join(other)))
    return 3


if __name__ == '__main__':
    sys.exit(main(sys.argv))

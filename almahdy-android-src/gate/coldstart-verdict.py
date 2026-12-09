#!/usr/bin/env python3
"""The cold-start verdict: what the strip could resolve, and what the main thread actually did.

Two instruments measure the same launch and answer different questions. The frame strip is the record
of what was on screen, but it samples at whatever rate the device can screencap at, and on a
software-rendered emulator that is about 1.4 s a frame, which cannot resolve a launch at all. The
main-thread probe measures how long the app's own main thread was blocked, and that number is
trustworthy on the same device. So the verdict comes from the main thread, and the strip is reported
next to it, kept as evidence.

Exit 0: the main thread stayed within the ceiling. The strip may still be unresolved; that is printed
        and it does not pass anything on its own.
Exit 1: the main thread went over the ceiling. This is the branch that goes red for a real reason.
Exit 3: there was no main-thread number, so nothing was judged.
"""
import argparse
import sys

p = argparse.ArgumentParser()
p.add_argument('--mainthread-ms', default='')
p.add_argument('--ceiling-ms', type=float, default=4000.0)
p.add_argument('--strip-ms-per-frame', default='')
p.add_argument('--strip-frames', type=int, default=0)
p.add_argument('--resolve-ms', type=float, default=500.0)
a = p.parse_args()

rate = None
try:
    rate = float(a.strip_ms_per_frame)
except (TypeError, ValueError):
    rate = None

if rate is None or a.strip_frames < 2:
    print('strip: no sampling rate could be read from the frames (%d frame(s))' % a.strip_frames)
    print('strip: UNMEASURED - the strip cannot say anything about the launch on this device')
else:
    print('strip: %d frames at %.0f ms/frame' % (a.strip_frames, rate))
    if rate > a.resolve_ms:
        print('strip: UNMEASURED - sampling at %.0f ms/frame cannot resolve a launch, because a '
              'launch is shorter than one frame; the frames stay as the record of what was on '
              'screen, and the cold-start verdict below comes from the main thread' % rate)
    else:
        print('strip: sampling at %.0f ms/frame can resolve a launch' % rate)

try:
    ms = float(a.mainthread_ms)
except (TypeError, ValueError):
    print('main thread: NOT MEASURED - no main-thread wait was read, so nothing was judged')
    sys.exit(3)

if ms > a.ceiling_ms:
    print('main thread: FAIL - a 1000 ms task waited %.0f ms at cold start, over the %.0f ms ceiling'
          % (ms, a.ceiling_ms))
    sys.exit(1)

print('main thread: PASS - a 1000 ms task waited %.0f ms at cold start, within the %.0f ms ceiling'
      % (ms, a.ceiling_ms))
sys.exit(0)

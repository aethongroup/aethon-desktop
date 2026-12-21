#!/usr/bin/env python3
"""Was the platform splash still in SurfaceFlinger's list when the app asked for its reveal?

Run 50861610035 went red with:

  FAIL: the platform splash layer was still in SurfaceFlinger's list 120 ms after the app asked for its reveal
        (none in the SurfaceFlinger list): the reveal is stalled

The value in its own brackets says the layer was gone. The row compared the captured line to the exact string
"none in SurfaceFlinger's list" and the capture carried a carriage return from adb, so the comparison missed and
the else branch fired - the FAIL sentence then asserting the opposite of the evidence it printed.

  gone <ms>          the list said none: the reveal is not stalled                 (exit 0)
  still <layer>      a layer was listed: the reveal is stalled on this machine    (exit 1)
  unmeasured         no value was captured                                        (exit 3)

The comparison is on the trimmed value, and a value that says "none" can never be read as a layer still listed.
"""
import argparse, sys

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--layer', default='')
    ap.add_argument('--ms', default='')
    a = ap.parse_args()
    v = (a.layer or '').replace('\r', '').strip()
    if not v:
        print('unmeasured')
        return 3
    low = v.lower()
    if 'none' in low and 'surfaceflinger' in low:
        print('gone %s' % (a.ms or '?'))
        return 0
    print('still %s' % v)
    return 1

if __name__ == '__main__':
    sys.exit(main())

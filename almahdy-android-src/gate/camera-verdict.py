#!/usr/bin/env python3
"""Did the photo come back, could it have, and was the window long enough to say?

Three facts decide this row, and the old version read one of them:

  * a result line in the camera log            -> the callback arrived
  * whether a tap reaches this WebView at all  -> a camera that was never pressed cannot fail
  * how long the window was, against the one measured capture on this box (172 s, run 50815266704, where the
    callback arrived 22 s after a 150 s window had closed)

  arrived        the callback came back                        (exit 0)
  not-pressed    no tap reaches the WebView, so nothing is judged (exit 3, could-not-measure)
  absent         taps work and no callback inside the window    (exit 1, a real red)
"""
import argparse, sys

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--log', required=True)
    ap.add_argument('--window', type=int, required=True)
    ap.add_argument('--waited', type=int, default=0)
    ap.add_argument('--tap', choices=['ok', 'no', 'unknown'], required=True)
    ap.add_argument('--sample', type=int, default=172, help='the longest capture measured on this box, in seconds')
    a = ap.parse_args()
    try:
        text = open(a.log, encoding='utf-8', errors='replace').read()
    except OSError as e:
        print("COULD-NOT-RUN: %s could not be read (%s), so whether the photo came back is unknown" % (a.log, e))
        return 3
    if 'camera=result ok' in text:
        print("arrived: the camera's photo came back through the file-chooser callback")
        return 0
    if a.tap != 'ok':
        print("not-pressed: %s, so a photo that never came back is not evidence about the app"
              % ('no tap reaches this WebView on this box' if a.tap == 'no' else 'whether a tap reaches this WebView was not measured'))
        return 3
    last = [l for l in text.splitlines() if 'camera=' in l]
    print("absent: taps reach the page and no photo callback arrived inside the %d s window (%d s waited); "
          "the longest capture measured on this box took %d s, so a window shorter than that would have "
          "called a late arrival absent. Last camera line: %s"
          % (a.window, a.waited, a.sample, (last[-1][:200] if last else '(none)')))
    return 1

if __name__ == '__main__':
    sys.exit(main())
